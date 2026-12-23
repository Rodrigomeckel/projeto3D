import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { withoutProbe } from '../render/realReflect'
import { CATALOG_BY_ID } from './catalog'
import { buildParts, mergeBySlot } from './builders'
import { getFixedMaterial, getThreeMaterial } from '../materials/textures'
import { FURNITURE_MODEL, fitClone, getReadyModel, loadModel } from './models'

// Miniaturas 3D geradas sob demanda por um renderer offscreen único e guardadas em cache.
const cache = new Map<string, string>()
let renderer: THREE.WebGLRenderer | null = null
let failed = false
let envSmall: THREE.Texture | null = null

/** Ambiente de estúdio para que metais e espelhos não saiam pretos nas miniaturas. */
function studioEnv(r: THREE.WebGLRenderer) {
  const pm = new THREE.PMREMGenerator(r)
  const tex = pm.fromScene(new RoomEnvironment(), 0.04).texture
  pm.dispose()
  return tex
}

function getRenderer() {
  if (failed) return null
  if (!renderer) {
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
      renderer.setSize(112, 112, false)
      renderer.setPixelRatio(1)
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.toneMapping = THREE.ACESFilmicToneMapping
    } catch {
      failed = true
      return null
    }
  }
  return renderer
}

export function getThumb(catalogId: string): string | null {
  const hit = cache.get(catalogId)
  if (hit) return hit
  const c = CATALOG_BY_ID[catalogId]
  const fm = FURNITURE_MODEL[catalogId]
  const glbModel = fm ? getReadyModel(fm.key) : null
  if (fm && !glbModel) loadModel(fm.key).catch(() => undefined)
  const r = getRenderer()
  if (!c || !r) return null
  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight('#ffffff', '#8a8f99', 1.6))
  const sun = new THREE.DirectionalLight('#ffffff', 2.4)
  sun.position.set(2, 4, 3)
  scene.add(sun)
  const g = new THREE.Group()
  const geos = glbModel ? new Map() : mergeBySlot(buildParts(c.model, c.w, c.h, c.d, c.opts ?? {}))
  if (glbModel) g.add(fitClone(glbModel, c.w, c.h, c.d, fm.rot ?? 0))
  const main = getThreeMaterial({ id: c.mat }, c.hq ? 'world' : 'object')
  const accent = getThreeMaterial({ id: c.mat2 ?? c.mat }, c.hq ? 'world' : 'object')
  geos.forEach((geo, slot) => {
    const m = slot === 'main' ? main : slot === 'accent' ? accent : getFixedMaterial(slot as string)
    g.add(new THREE.Mesh(geo, m))
  })
  scene.add(g)
  const box = new THREE.Box3().setFromObject(g)
  const center = box.getCenter(new THREE.Vector3())
  const size = box.getSize(new THREE.Vector3())
  const radius = Math.max(size.x, size.y, size.z) * 0.95 + 0.05
  const cam = new THREE.PerspectiveCamera(32, 1, 0.01, 100)
  cam.position.set(center.x + radius * 1.5, center.y + radius * 1.1, center.z + radius * 1.9)
  cam.lookAt(center)
  r.setClearColor(0x000000, 0)
  envSmall ??= studioEnv(r)
  withoutProbe(envSmall, () => r.render(scene, cam))
  const url = r.domElement.toDataURL('image/png')
  geos.forEach((geo) => geo.dispose())
  if (!fm || glbModel) cache.set(catalogId, url)
  return url
}

let bigR: THREE.WebGLRenderer | null = null
let envBig: THREE.Texture | null = null
/** Pré-visualização grande (usada em testes e na inspeção): ângulo az (graus), elevação el (graus). */
export function renderPreview(catalogId: string, size = 480, az = 35, el = 22): string | null {
  const c = CATALOG_BY_ID[catalogId]
  if (!c) return null
  if (!bigR) {
    bigR = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true })
    bigR.outputColorSpace = THREE.SRGBColorSpace
    bigR.toneMapping = THREE.ACESFilmicToneMapping
    bigR.shadowMap.enabled = true
    bigR.shadowMap.type = THREE.PCFSoftShadowMap
  }
  bigR.setSize(size, size, false)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#9aa3ad')
  scene.add(new THREE.HemisphereLight('#ffffff', '#7b7f86', 1.5))
  const sun = new THREE.DirectionalLight('#fff4e6', 2.6)
  sun.position.set(2.5, 4.5, 3)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.camera.left = -3
  sun.shadow.camera.right = 3
  sun.shadow.camera.top = 3
  sun.shadow.camera.bottom = -3
  scene.add(sun)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshStandardMaterial({ color: '#c9c3b8', roughness: 0.9 }))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)
  const g = new THREE.Group()
  const geos = mergeBySlot(buildParts(c.model, c.w, c.h, c.d, c.opts ?? {}))
  const main = getThreeMaterial({ id: c.mat }, c.hq ? 'world' : 'object')
  const accent = getThreeMaterial({ id: c.mat2 ?? c.mat }, c.hq ? 'world' : 'object')
  let tris = 0
  geos.forEach((geo, slot) => {
    const m = slot === 'main' ? main : slot === 'accent' ? accent : getFixedMaterial(slot as string)
    const mesh = new THREE.Mesh(geo, m)
    mesh.castShadow = true
    mesh.receiveShadow = true
    g.add(mesh)
    tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3
  })
  scene.add(g)
  const box = new THREE.Box3().setFromObject(g)
  const center = box.getCenter(new THREE.Vector3())
  const sz = box.getSize(new THREE.Vector3())
  const radius = Math.max(sz.x, sz.y, sz.z) * 1.05 + 0.1
  const cam = new THREE.PerspectiveCamera(34, 1, 0.05, 100)
  const a = (az * Math.PI) / 180
  const e = (el * Math.PI) / 180
  cam.position.set(center.x + Math.sin(a) * Math.cos(e) * radius * 2, center.y + Math.sin(e) * radius * 2, center.z + Math.cos(a) * Math.cos(e) * radius * 2)
  cam.lookAt(center)
  const big = bigR
  envBig ??= studioEnv(big)
  withoutProbe(envBig, () => big.render(scene, cam))
  const url = bigR.domElement.toDataURL('image/png')
  geos.forEach((geo) => geo.dispose())
  ;(window as unknown as { __lastTris?: number }).__lastTris = tris
  return url
}
