import { useEffect, useRef } from 'react'
import { TransformControls } from '@react-three/drei'
import * as THREE from 'three'
import { useStore } from '../store/useStore'
import { updateItem } from '../store/actions'
import { DEG, round } from '../utils/geometry'

/** Gizmo de mover/girar/escalar do móvel selecionado (TransformControls). */
export function ItemGizmo() {
  const id = useStore((s) => (s.selection.length === 1 && s.doc.items[s.selection[0]] ? s.selection[0] : null))
  const gizmo = useStore((s) => s.gizmo)
  const tool = useStore((s) => s.tool)
  const mode = useStore((s) => s.mode)
  const item = useStore((s) => (id ? s.doc.items[id] : null))
  const ref = useRef<THREE.Group>(null)
  const active = useRef(false)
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
        object={ref as React.RefObject<THREE.Object3D>}
        mode={gizmo}
        size={0.8}
        translationSnap={useStore.getState().doc.settings.snap ? 0.05 : null}
        rotationSnap={Math.PI / 12}
        scaleSnap={0.05}
        space={gizmo === 'translate' ? 'world' : 'local'}
        onMouseDown={() => {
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
