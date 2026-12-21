import * as THREE from 'three'

/** Acesso imperativo à cena 3D (captura de imagem, exportação GLB, raycast fora do React). */
interface SceneApi {
  gl: THREE.WebGLRenderer | null
  scene: THREE.Scene | null
  camera: THREE.Camera | null
  controls: { target: THREE.Vector3; update: () => void; enabled: boolean } | null
  /** grupo que contém somente a arquitetura e os móveis (usado na exportação GLB) */
  modelRoot: THREE.Object3D | null
  pipeline: import('../render/pipeline').Pipeline | null
}

export const sceneApi: SceneApi = { gl: null, scene: null, camera: null, controls: null, modelRoot: null, pipeline: null }

const ray = new THREE.Raycaster()
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)

/** Converte coordenadas de tela em um ponto no plano horizontal y = height. */
export function screenToPlane(clientX: number, clientY: number, height = 0): THREE.Vector3 | null {
  const { gl, camera } = sceneApi
  if (!gl || !camera) return null
  const rect = gl.domElement.getBoundingClientRect()
  const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
  ray.setFromCamera(ndc, camera)
  plane.constant = -height
  const out = new THREE.Vector3()
  return ray.ray.intersectPlane(plane, out) ? out : null
}

export function captureImage(scale = 1): string | null {
  const { gl, scene, camera } = sceneApi
  if (!gl || !scene || !camera) return null
  const prevRatio = gl.getPixelRatio()
  const size = gl.getSize(new THREE.Vector2())
  const maxDim = gl.capabilities.maxTextureSize
  const ratio = Math.min(prevRatio * scale, maxDim / Math.max(size.x, size.y))
  gl.setPixelRatio(ratio)
  gl.render(scene, camera)
  const url = gl.domElement.toDataURL('image/png')
  gl.setPixelRatio(prevRatio)
  gl.render(scene, camera)
  return url
}
