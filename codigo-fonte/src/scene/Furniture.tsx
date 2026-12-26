import { memo, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useStore } from '../store/useStore'
import type { Item } from '../types'
import { CATALOG_BY_ID } from '../furniture/catalog'
import { buildParts, mergeBySlot, type Slot } from '../furniture/builders'
import { getFixedMaterial, getThreeMaterial } from '../materials/textures'
import { DEG } from '../utils/geometry'
import { beginItemDrag, entityClick } from './interaction'
import { pickAt } from './picking'
import { isGizmoHot } from './gizmoState'
import { CUSTOM, getCustomScene, isCustom, customId } from '../furniture/custom'
import { checkItem } from '../utils/itemCheck'
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useQuality, useSky } from '../render/hooks'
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

const ItemMesh = memo(function ItemMesh({ item, selected, showDims, shadow }: { item: Item; selected: boolean; showDims: boolean; shadow: boolean }) {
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
  const main = useMemo(() => getThreeMaterial(item.mat, 'world'), [item.mat])
  const accent = useMemo(() => getThreeMaterial(item.mat2 ?? item.mat, 'world'), [item.mat, item.mat2])
  // Só age se ESTE item for o primeiro objeto realmente visível sob o cursor (paredes bloqueiam).
  const mine = (e: { nativeEvent: MouseEvent | PointerEvent }) => {
    const p = pickAt(e.nativeEvent.clientX, e.nativeEvent.clientY)
    return !!p && p.kind === 'item' && p.id === item.id
  }
  const dragStart = (e: Parameters<typeof beginItemDrag>[1]) => {
    const s = useStore.getState()
    if (s.tool !== 'select' || e.button !== 0) return
    if (e.shiftKey || e.ctrlKey || e.metaKey) return // modificadores só alteram a seleção (no clique)
    if (isGizmoHot()) return // o gizmo está sendo usado: não competir com ele
    if (!mine(e)) return
    e.stopPropagation()
    const grouped = s.groupMove && s.selection.length > 1 && s.selection.includes(item.id)
    if (!grouped && !(s.selection.length === 1 && s.selection[0] === item.id)) s.select([item.id])
    beginItemDrag(item.id, e)
  }
  const click = (e: Parameters<typeof entityClick>[0]) => {
    if (!mine(e)) return
    entityClick(e, item.id, 'item')
  }
  const sky = useSky()
  const night = sky.night > 0.5
  const light = cat?.light
  const showLight = !!light && item.lightOn !== false
  return (
    <group position={[item.x, item.elev, item.z]} rotation={[0, item.rot * DEG, 0]}>
      <group onClick={click} onPointerDown={dragStart} userData={{ kind: 'item', id: item.id }}>
        {custom && <CustomBody item={item} />}
        {glb && <primitive object={glb} />}
        {[...geos.entries()].map(([slot, g]) => {
          let m: THREE.Material
          if (slot === 'main') m = main
          else if (slot === 'accent') m = accent
          else m = getFixedMaterial(slot as string)
          const glows = slot === 'light' || slot === 'opal' || slot === 'linenShade'
          // luminária apagada: lâmpada e cúpula deixam de brilhar
          if (light && !showLight && glows) m = getFixedMaterial(slot === 'linenShade' ? 'paper' : 'white')
          // a luz nasce dentro da lâmpada/haste: se a própria luminária fizesse sombra, ela bloquearia a luz
          const casts = !glows && slot !== 'glass' && slot !== 'sheer' && (!light || (cat?.model === 'pendant' && slot === 'main'))
          return <mesh key={slot} geometry={g} material={m} castShadow={casts} receiveShadow />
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
        // de dia a luz natural domina; as lâmpadas ganham força à noite
        const boost = 0.55 + sky.night * 1.65
        const tilt = (item.lightTilt ?? 0) * DEG
        return type === 'spot' ? (
          <spotLight castShadow={shadow} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0008} shadow-normalBias={0.03} position={[0, light.y, 0]} color={color} intensity={(item.lightIntensity ?? light.intensity) * 6 * boost} distance={dist} angle={(item.lightAngle ?? 57) * DEG} penumbra={0.6} decay={1.6} target-position={[0, light.y - 3 * Math.cos(tilt), 3 * Math.sin(tilt)]} />
        ) : (
          <pointLight castShadow={shadow} shadow-mapSize={[512, 512]} shadow-bias={-0.001} shadow-normalBias={0.025} position={[0, light.y, 0]} color={color} intensity={(item.lightIntensity ?? light.intensity) * 3 * boost} distance={dist} decay={1.8} />
        )
      })()}
    </group>
  )
})

export function Furniture() {
  const items = useStore((s) => s.doc.items)
  const selection = useStore((s) => s.selection)
  const mode0 = useStore((s) => s.mode)
  const clean = mode0 === 'render' || mode0 === 'presentation' || mode0 === 'walk'
  const sel = useMemo(() => new Set(clean ? [] : selection), [selection, clean])
  const cutH = useStore((s) => (s.mode === 'cut' ? s.cutHeight : null))
  const showDims = useStore((s) => s.showItemDims)
  const hidden = useStore((s) => s.hiddenIds)
  const filter = useStore((s) => s.itemFilter)
  const q = useQuality()
  const [shadowSet, setShadowSet] = useState<Set<string>>(new Set())
  const lastT = useRef(-9)
  useFrame(({ camera, clock }) => {
    if (clock.elapsedTime - lastT.current < 1) return
    lastT.current = clock.elapsedTime
    const next = new Set<string>()
    if (q.lightShadows > 0) {
      const ls = Object.values(items)
        .filter((it) => CATALOG_BY_ID[it.catalogId]?.light && it.lightOn !== false)
        .map((it) => ({ id: it.id, d: Math.hypot(it.x - camera.position.x, it.z - camera.position.z) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, q.lightShadows)
      ls.forEach((l) => next.add(l.id))
    }
    setShadowSet((old) => (old.size === next.size && [...next].every((i) => old.has(i)) ? old : next))
  })
  return (
    <group>
      {Object.values(items)
        .filter((it) => cutH == null || it.elev < cutH - 0.02)
        .filter((it) => !hidden.includes(it.id) && itemVisible(it, filter))
        .map((it) => (
        <ItemMesh key={it.id} item={it} selected={sel.has(it.id)} showDims={showDims && !clean} shadow={shadowSet.has(it.id)} />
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
