import * as THREE from 'three'
import { sceneApi } from './sceneApi'

export interface Pick {
  kind: string
  id: string
  point: THREE.Vector3
  distance: number
}

const ray = new THREE.Raycaster()

const entityOf = (o: THREE.Object3D | null): { kind: string; id: string } | null => {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) {
    const u = p.userData
    if (u && typeof u.kind === 'string' && typeof u.id === 'string') return { kind: u.kind, id: u.id }
  }
  return null
}

const visibleChain = (o: THREE.Object3D) => {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false
  return true
}

/**
 * Raio próprio de seleção: devolve a PRIMEIRA entidade selecionável atingida (item, parede/abertura, piso).
 * Paredes e aberturas são bloqueadores: um móvel atrás delas nunca é o primeiro atingido.
 */
export function pickAt(clientX: number, clientY: number, only?: string[]): Pick | null {
  const { gl, camera, scene } = sceneApi
  if (!gl || !camera || !scene) return null
  const rect = gl.domElement.getBoundingClientRect()
  const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
  ray.setFromCamera(ndc, camera)
  const hits = ray.intersectObjects(scene.children, true)
  for (const h of hits) {
    const o = h.object as THREE.Mesh
    if (!o.isMesh || !visibleChain(o)) continue
    const mat = o.material as THREE.Material | THREE.Material[]
    const m0 = Array.isArray(mat) ? mat[0] : mat
    if (m0 && (m0.visible === false || (m0 as THREE.MeshBasicMaterial).wireframe)) continue
    const ent = entityOf(o)
    if (!ent) continue
    if (only && !only.includes(ent.kind)) continue
    return { ...ent, point: h.point.clone(), distance: h.distance }
  }
  return null
}
