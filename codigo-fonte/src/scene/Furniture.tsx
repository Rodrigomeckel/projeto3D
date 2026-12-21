import { memo, useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { useStore } from '../store/useStore'
import type { Item } from '../types'
import { CATALOG_BY_ID } from '../furniture/catalog'
import { buildParts, mergeBySlot, type Slot } from '../furniture/builders'
import { getFixedMaterial, getThreeMaterial } from '../materials/textures'
import { DEG } from '../utils/geometry'
import { beginItemDrag, entityClick } from './interaction'
import { CUSTOM, getCustomScene, isCustom, customId } from '../furniture/custom'
import { checkItem } from '../utils/itemCheck'
import { Html } from '@react-three/drei'
import { fmtLen } from '../utils/units'
import { kelvinToHex } from '../utils/kelvin'
import { FURNITURE_MODEL, fitClone, useModel } from '../furniture/models'

const SEL = '#e0a458'
const FIXED: Slot[] = ['metal', 'chrome', 'dark', 'screen', 'white', 'glass', 'mirror', 'leaf', 'leaf2', 'soil', 'wood', 'light']

function CustomBody({ item }: { item: Item }) {
  const [obj, setObj] = useState<THREE.Object3D | null>(null)
  useEffect(() => {
    let alive = true
    getCustomScene(customId(item.catalogId)).then((g) => alive && setObj(g.clone(true))).catch(() => undefined)
    return () => {
      alive = false
    }
  }, [item.catalogId])
  if (!obj) return null
  return <primitive object={obj} scale={[item.w, item.h, item.d]} />
}

const ItemMesh = memo(function ItemMesh({ item, selected, showDims }: { item: Item; selected: boolean; showDims: boolean }) {
  const doc = useStore((s) => (selected ? s.doc : null))
  const issues = useMemo(() => (doc ? checkItem(doc, item) : []), [doc, item])
  const bad = issues.length > 0
  void FIXED
  const custom = isCustom(item.catalogId)
  const cat = CATALOG_BY_ID[item.catalogId]
  const fm = FURNITURE_MODEL[item.catalogId]
  const model = useModel(fm?.key)
  const glb = useMemo(() => (model ? fitClone(model, item.w, item.h, item.d, fm?.rot ?? 0) : null), [model, item.w, item.h, item.d, fm])
  const geos = useMemo(() => {
    if (custom || model) return new Map<Slot, THREE.BufferGeometry>()
    const parts = buildParts(cat?.model ?? 'block', item.w, item.h, item.d, cat?.opts ?? {})
    return mergeBySlot(parts)
  }, [cat, custom, model, item.w, item.h, item.d])
  useEffect(() => () => geos.forEach((g) => g.dispose()), [geos])
  const main = useMemo(() => getThreeMaterial(item.mat, 'object'), [item.mat])
  const accent = useMemo(() => getThreeMaterial(item.mat2 ?? item.mat, 'object'), [item.mat, item.mat2])
  const dragStart = (e: Parameters<typeof beginItemDrag>[1]) => {
    const s = useStore.getState()
    if (s.tool !== 'select' || e.button !== 0) return
    e.stopPropagation()
    const ids = s.selection.includes(item.id) ? s.selection : [item.id]
    if (!s.selection.includes(item.id)) s.select([item.id], e.shiftKey)
    beginItemDrag(ids, e, item.id)
  }
  const night = useStore((s) => s.night)
  const light = cat?.light
  const showLight = !!light && item.lightOn !== false
  const emissiveScale = showLight ? 1 : 0.1
  void emissiveScale
  return (
    <group position={[item.x, item.elev, item.z]} rotation={[0, item.rot * DEG, 0]}>
      <group onClick={(e) => entityClick(e, item.id, 'item')} onPointerDown={dragStart} userData={{ kind: 'item', id: item.id }}>
        {custom && <CustomBody item={item} />}
        {glb && <primitive object={glb} />}
        {[...geos.entries()].map(([slot, g]) => {
          let m: THREE.Material
          if (slot === 'main') m = main
          else if (slot === 'accent') m = accent
          else m = getFixedMaterial(slot as string)
          return <mesh key={slot} geometry={g} material={m} castShadow receiveShadow />
        })}
      </group>
      {selected && (
        <mesh position={[0, item.h / 2, 0]}>
          <boxGeometry args={[item.w + 0.03, item.h + 0.03, item.d + 0.03]} />
          <meshBasicMaterial color={bad ? '#ff4d4d' : '#3ddc84'} wireframe />
        </mesh>
      )}
      {selected && bad && (
        <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[item.w + 0.1, item.d + 0.1]} />
          <meshBasicMaterial color="#ff3b3b" transparent opacity={0.28} depthWrite={false} />
        </mesh>
      )}
      {selected && !bad && (
        <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[item.w + 0.1, item.d + 0.1]} />
          <meshBasicMaterial color="#3ddc84" transparent opacity={0.18} depthWrite={false} />
        </mesh>
      )}
      {(showDims || selected) && (
        <>
          <Html position={[0, item.h + 0.1, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
            <div className="whitespace-nowrap rounded bg-black/70 px-1.5 py-0.5 text-[10px] text-white/90" data-testid="item-dims">
              {fmtLen(item.w)} × {fmtLen(item.d)} × {fmtLen(item.h)}
            </div>
          </Html>
        </>
      )}
      {showLight && light && (() => {
        const type = item.lightType ?? light.type
        const color = item.lightK ? kelvinToHex(item.lightK) : item.lightColor ?? light.color
        const dist = item.lightRange ?? light.distance
        const boost = night ? 2.2 : 1
        const tilt = (item.lightTilt ?? 0) * DEG
        return type === 'spot' ? (
          <spotLight position={[0, light.y, 0]} color={color} intensity={(item.lightIntensity ?? light.intensity) * 6 * boost} distance={dist} angle={(item.lightAngle ?? 57) * DEG} penumbra={0.6} decay={1.6} target-position={[0, light.y - 3 * Math.cos(tilt), 3 * Math.sin(tilt)]} />
        ) : (
          <pointLight position={[0, light.y, 0]} color={color} intensity={(item.lightIntensity ?? light.intensity) * 3 * boost} distance={dist} decay={1.8} />
        )
      })()}
    </group>
  )
})

export function Furniture() {
  const items = useStore((s) => s.doc.items)
  const selection = useStore((s) => s.selection)
  const sel = useMemo(() => new Set(selection), [selection])
  const cutH = useStore((s) => (s.mode === 'cut' ? s.cutHeight : null))
  const showDims = useStore((s) => s.showItemDims)
  const hidden = useStore((s) => s.hiddenIds)
  const filter = useStore((s) => s.itemFilter)
  return (
    <group>
      {Object.values(items)
        .filter((it) => cutH == null || it.elev < cutH - 0.02)
        .filter((it) => !hidden.includes(it.id) && itemVisible(it, filter))
        .map((it) => (
        <ItemMesh key={it.id} item={it} selected={sel.has(it.id)} showDims={showDims} />
      ))}
    </group>
  )
}

void FIXED

/** Filtro de visualização por tipo de objeto. */
export function itemVisible(it: Item, filter: 'all' | 'furniture' | 'decor' | 'lighting' | 'structure'): boolean {
  if (filter === 'all') return true
  const c = CATALOG_BY_ID[it.catalogId]
  const cust = isCustom(it.catalogId) ? CUSTOM[customId(it.catalogId)]?.category : undefined
  const cat = c?.category ?? (cust === 'Decoração' ? 'decoracao' : cust === 'Iluminação' ? 'iluminacao' : 'sala')
  if (filter === 'structure') return false
  if (filter === 'lighting') return cat === 'iluminacao'
  if (filter === 'decor') return cat === 'decoracao'
  return cat !== 'decoracao' && cat !== 'iluminacao'
}
