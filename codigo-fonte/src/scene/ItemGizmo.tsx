import { useEffect, useMemo, useRef } from 'react'
import { TransformControls } from '@react-three/drei'
import * as THREE from 'three'
import { useStore } from '../store/useStore'
import { updateItem } from '../store/actions'
import { DEG, round } from '../utils/geometry'
import { setGizmoHot } from './gizmoState'
import { cancelDrag } from './interaction'

/** Gizmo de mover/girar/escalar do móvel selecionado (TransformControls). */
export function ItemGizmo() {
  const grp = useStore((s) => s.groupMove && s.selection.filter((i) => !!s.doc.items[i]).length > 1)
  return grp ? <GroupGizmo /> : <SingleGizmo />
}

/** Gizmo de grupo: só aparece quando o usuário ativa "Mover grupo" com 2+ móveis selecionados. */
function GroupGizmo() {
  const selection = useStore((s) => s.selection)
  const itemsMap = useStore((s) => s.doc.items)
  const ids = useMemo(() => selection.filter((i) => !!itemsMap[i]), [selection, itemsMap])
  const tool = useStore((s) => s.tool)
  const mode = useStore((s) => s.mode)
  const key = ids.join('|')
  const ref = useRef<THREE.Group>(null)
  const tc = useRef<any>(null)
  const base = useRef<{ items: Record<string, { x: number; z: number; elev: number }>; px: number; py: number; pz: number } | null>(null)
  const centroid = () => {
    const its = ids.map((i) => useStore.getState().doc.items[i]).filter(Boolean)
    const n = its.length || 1
    return { x: its.reduce((a, b) => a + b.x, 0) / n, z: its.reduce((a, b) => a + b.z, 0) / n, y: Math.max(...its.map((i) => i.elev + i.h / 2), 0.1) }
  }
  useEffect(() => {
    if (base.current || !ref.current) return
    const c = centroid()
    ref.current.position.set(c.x, c.y, c.z)
  })
  useEffect(() => {
    const c = tc.current
    if (!c) return
    const f = (e: { value: unknown }) => setGizmoHot(!!e.value)
    c.addEventListener('axis-changed', f)
    return () => {
      c.removeEventListener('axis-changed', f)
      setGizmoHot(false)
    }
  })
  if (tool !== 'select' || !['edit', 'maquete', 'cut'].includes(mode) || ids.length < 2) return null
  const c0 = centroid()
  const apply = () => {
    const o = ref.current
    const b = base.current
    if (!o || !b) return
    const dx = o.position.x - b.px
    const dz = o.position.z - b.pz
    const dy = o.position.y - b.py
    useStore.getState().mutate(
      (d) => {
        const items = { ...d.items }
        for (const id of ids) {
          const o0 = b.items[id]
          if (o0 && items[id]) items[id] = { ...items[id], x: round(o0.x + dx), z: round(o0.z + dz), elev: Math.max(0, round(o0.elev + dy)) }
        }
        return { ...d, items }
      },
      { transient: true },
    )
  }
  return (
    <>
      <group ref={ref} key={key} position={[c0.x, c0.y, c0.z]} />
      <TransformControls
        ref={tc}
        object={ref as React.RefObject<THREE.Object3D>}
        mode="translate"
        size={0.9}
        translationSnap={useStore.getState().doc.settings.snap ? 0.05 : null}
        onMouseDown={() => {
          cancelDrag()
          const d = useStore.getState().doc
          base.current = { items: Object.fromEntries(ids.map((i) => [i, { x: d.items[i].x, z: d.items[i].z, elev: d.items[i].elev }])), px: ref.current!.position.x, py: ref.current!.position.y, pz: ref.current!.position.z }
          useStore.getState().checkpoint()
          useStore.getState().set({ dragging: true })
        }}
        onMouseUp={() => {
          apply()
          base.current = null
          useStore.getState().endGesture()
          useStore.getState().set({ dragging: false })
        }}
        onObjectChange={apply}
      />
    </>
  )
}

function SingleGizmo() {
  const id = useStore((s) => (s.selection.length === 1 && s.doc.items[s.selection[0]] ? s.selection[0] : null))
  const gizmo = useStore((s) => s.gizmo)
  const tool = useStore((s) => s.tool)
  const mode = useStore((s) => s.mode)
  const item = useStore((s) => (id ? s.doc.items[id] : null))
  const ref = useRef<THREE.Group>(null)
  const active = useRef(false)
  const tc = useRef<any>(null)
  useEffect(() => {
    const c = tc.current
    if (!c) return
    const f = (e: { value: unknown }) => setGizmoHot(!!e.value)
    c.addEventListener('axis-changed', f)
    return () => {
      c.removeEventListener('axis-changed', f)
      setGizmoHot(false)
    }
  })
  // sincroniza o alvo com o estado quando não estamos arrastando
  useEffect(() => {
    if (!item || !ref.current || active.current) return
    ref.current.position.set(item.x, item.elev + item.h / 2, item.z)
    ref.current.rotation.set(0, item.rot * DEG, 0)
    ref.current.scale.set(1, 1, 1)
  }, [item])
  if (!item || gizmo === 'off' || tool !== 'select' || !['edit', 'maquete', 'cut'].includes(mode)) return null
  const base = { w: item.w, h: item.h, d: item.d }
  const apply = (final: boolean) => {
    const o = ref.current
    if (!o) return
    const cur = useStore.getState().doc.items[item.id]
    if (!cur) return
    if (gizmo === 'translate') updateItem(item.id, { x: round(o.position.x), z: round(o.position.z), elev: Math.max(0, round(o.position.y - cur.h / 2)) }, 'gz' + item.id, !final)
    else if (gizmo === 'rotate') updateItem(item.id, { rot: (((Math.round(o.rotation.y / DEG) % 360) + 360) % 360) }, 'gz' + item.id, !final)
    else {
      const w = Math.max(0.02, round(base.w * o.scale.x))
      const h = Math.max(0.01, round(base.h * o.scale.y))
      const d = Math.max(0.02, round(base.d * o.scale.z))
      updateItem(item.id, { w, h, d }, 'gz' + item.id, !final)
    }
  }
  return (
    <>
      <group ref={ref} position={[item.x, item.elev + item.h / 2, item.z]} rotation={[0, item.rot * DEG, 0]} />
      <TransformControls
        ref={tc}
        object={ref as React.RefObject<THREE.Object3D>}
        mode={gizmo}
        size={0.8}
        translationSnap={useStore.getState().doc.settings.snap ? 0.05 : null}
        rotationSnap={Math.PI / 12}
        scaleSnap={0.05}
        space={gizmo === 'translate' ? 'world' : 'local'}
        onMouseDown={() => {
          cancelDrag()
          active.current = true
          useStore.getState().checkpoint()
          useStore.getState().set({ dragging: true })
        }}
        onMouseUp={() => {
          apply(true)
          active.current = false
          useStore.getState().endGesture()
          useStore.getState().set({ dragging: false })
          if (ref.current && gizmo === 'scale') ref.current.scale.set(1, 1, 1)
        }}
        onObjectChange={() => apply(false)}
      />
    </>
  )
}
