import * as THREE from 'three'
import { useStore } from '../store/useStore'
import { pointInPoly, roomPoly } from '../utils/poly'
import type { Room } from '../types'

const dir = new THREE.Vector3()

/** Ambiente em que a câmera está ou, vista de fora, o ambiente para onde ela está olhando. */
export function focusRoom(camera: THREE.Camera): Room | null {
  const rooms = Object.values(useStore.getState().doc.rooms)
  const at = (x: number, z: number) => rooms.find((r) => pointInPoly({ x, y: z }, roomPoly(r))) ?? null
  const here = camera.position.y < 3.2 ? at(camera.position.x, camera.position.z) : null
  if (here) return here
  camera.getWorldDirection(dir)
  if (dir.y > -0.05) return null
  const t = (camera.position.y - 0.3) / -dir.y
  return at(camera.position.x + dir.x * t, camera.position.z + dir.z * t)
}
