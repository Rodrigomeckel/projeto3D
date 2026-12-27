import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../store/useStore'
import { HANDLES, handlePoint, startResize } from '../utils/resize'
import { screenToPlane } from './sceneApi'
import { setGizmoHot } from './gizmoState'
import { cancelDrag } from './interaction'

/** Bolinhas nas bordas do móvel selecionado: arraste para mudar largura e profundidade. */
export function ResizeHandles() {
  const item = useStore((s) => (s.selection.length === 1 ? s.doc.items[s.selection[0]] : undefined))
  const show = useStore((s) => s.tool === 'select' && ['edit', 'maquete', 'cut'].includes(s.mode))
  const group = useRef<THREE.Group>(null)
  // mesmo tamanho na tela em qualquer distância
  useFrame(({ camera }) => {
    group.current?.children.forEach((c) => c.scale.setScalar(Math.max(0.025, camera.position.distanceTo(c.position) * 0.008)))
  })
  if (!item || !show) return null
  const y = item.elev + item.h + 0.01
  const hover = (on: boolean, cursor: string) => {
    setGizmoHot(on)
    document.body.style.cursor = on ? cursor : ''
  }
  return (
    <>
      <group ref={group}>
        {HANDLES.map(([hx, hz]) => {
          const p = handlePoint(item, hx, hz)
          return (
            <mesh
              key={`${hx}${hz}`}
              position={[p.x, y, p.z]}
              renderOrder={999}
              userData={{ noPT: true, resize: [hx, hz] }}
              onPointerOver={(e) => { e.stopPropagation(); hover(true, 'grab') }}
              onPointerOut={() => hover(false, '')}
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => {
                if (e.button !== 0) return
                e.stopPropagation()
                cancelDrag()
                startResize(item.id, hx, hz, e.clientX, e.clientY, (cx, cy) => screenToPlane(cx, cy, y))
              }}
            >
              <sphereGeometry args={[1, 16, 12]} />
              <meshBasicMaterial color={hx && hz ? '#ffffff' : '#e0a458'} depthTest={false} depthWrite={false} transparent toneMapped={false} />
            </mesh>
          )
        })}
      </group>
    </>
  )
}
