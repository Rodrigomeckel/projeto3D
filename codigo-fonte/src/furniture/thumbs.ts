import * as THREE from 'three'
import { CATALOG_BY_ID } from './catalog'
import { buildParts, mergeBySlot } from './builders'
import { getFixedMaterial, getThreeMaterial } from '../materials/textures'
import { FURNITURE_MODEL, fitClone, getReadyModel, loadModel } from './models'

// Miniaturas 3D geradas sob demanda por um renderer offscreen único e guardadas em cache.
const cache = new Map<string, string>()
let renderer: THREE.WebGLRenderer | null = null
let failed = false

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
  const main = getThreeMaterial({ id: c.mat }, 'object')
  const accent = getThreeMaterial({ id: c.mat2 ?? c.mat }, 'object')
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
  r.render(scene, cam)
  const url = r.domElement.toDataURL('image/png')
  geos.forEach((geo) => geo.dispose())
  if (!fm || glbModel) cache.set(catalogId, url)
  return url
}
