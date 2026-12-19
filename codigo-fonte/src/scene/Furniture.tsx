import { memo, useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { useStore } from '../store/useStore'
import type { Item } from '../types'
import { CATALOG_BY_ID } from '../furniture/catalog'
import { buildParts, mergeBySlot, type Slot } from '../furniture/builders'
import { getFixedMaterial, getThreeMaterial } from '../materials/textures'
import { DEG } from '../utils/geometry'
import { beginItemDrag, entityClick } from './interaction'
import { getCustomScene, isCustom, customId } from '../furniture/custom'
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

const ItemMesh = memo(function ItemMesh({ item, selected }: { item: Item; selected: boolean }) {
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
          <meshBasicMaterial color={SEL} wireframe />
        </mesh>
      )}
      {showLight && light && (
        light.type === 'spot' ? (
          <spotLight position={[0, light.y, 0]} color={item.lightColor ?? light.color} intensity={(item.lightIntensity ?? light.intensity) * 6} distance={light.distance} angle={1.0} penumbra={0.6} decay={1.6} target-position={[0, -3, 0]} />
        ) : (
          <pointLight position={[0, light.y, 0]} color={item.lightColor ?? light.color} intensity={(item.lightIntensity ?? light.intensity) * 3} distance={light.distance} decay={1.8} />
        )
      )}
    </group>
  )
})

export function Furniture() {
  const items = useStore((s) => s.doc.items)
  const selection = useStore((s) => s.selection)
  const sel = useMemo(() => new Set(selection), [selection])
  const cutH = useStore((s) => (s.mode === 'cut' ? s.cutHeight : null))
  return (
    <group>
      {Object.values(items)
        .filter((it) => cutH == null || it.elev < cutH - 0.02)
        .map((it) => (
        <ItemMesh key={it.id} item={it} selected={sel.has(it.id)} />
      ))}
    </group>
  )
}

void FIXED
