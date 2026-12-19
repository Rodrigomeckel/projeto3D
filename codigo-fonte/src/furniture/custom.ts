import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { allModels, putModel, removeModel, type ModelRecord } from '../projects/db'
import { uid } from '../utils/id'
import { useStore } from '../store/useStore'

// Modelos GLB/GLTF importados pelo usuário. Ficam no IndexedDB (não dentro do JSON do projeto)
// e são referenciados pelos objetos como catalogId "custom:<id>".
export interface CustomModel {
  id: string
  name: string
  w: number
  h: number
  d: number
}

export const CUSTOM: Record<string, CustomModel & { data: ArrayBuffer }> = {}
const sceneCache = new Map<string, Promise<THREE.Group>>()

export const isCustom = (catalogId: string) => catalogId.startsWith('custom:')
export const customId = (catalogId: string) => catalogId.slice(7)

function register(r: ModelRecord) {
  CUSTOM[r.id] = r
}

export async function loadCustomModels() {
  try {
    const list = await allModels()
    list.forEach(register)
    useStore.getState().set({ customModelsVersion: useStore.getState().customModelsVersion + 1 })
  } catch (e) {
    console.error('modelos personalizados', e)
  }
}

export async function importModelFile(file: File): Promise<CustomModel | null> {
  const S = useStore.getState()
  if (!/\.(glb|gltf)$/i.test(file.name)) {
    S.toast('Formato não suportado. Use arquivos .glb (recomendado) ou .gltf com tudo embutido.', 'error')
    return null
  }
  if (file.size > 40 * 1024 * 1024) {
    S.toast('Arquivo muito grande (máx. 40 MB). Otimize o modelo antes de importar.', 'error')
    return null
  }
  try {
    const data = await file.arrayBuffer()
    const gltf = await new GLTFLoader().parseAsync(data, '')
    const box = new THREE.Box3().setFromObject(gltf.scene)
    const size = box.getSize(new THREE.Vector3())
    if (!isFinite(size.x) || size.x + size.y + size.z === 0) throw new Error('vazio')
    // Se o modelo parece estar em centímetros/milímetros, converte para metros
    let k = 1
    const maxDim = Math.max(size.x, size.y, size.z)
    if (maxDim > 50) k = 0.001
    else if (maxDim > 8) k = 0.01
    const rec: ModelRecord = {
      id: uid('m'),
      name: file.name.replace(/\.(glb|gltf)$/i, ''),
      w: Math.max(0.02, size.x * k),
      h: Math.max(0.02, size.y * k),
      d: Math.max(0.02, size.z * k),
      data,
    }
    await putModel(rec)
    register(rec)
    S.set({ customModelsVersion: S.customModelsVersion + 1 })
    S.toast(`Modelo “${rec.name}” importado (${Math.round(rec.w * 100)}×${Math.round(rec.d * 100)}×${Math.round(rec.h * 100)} cm).`, 'success')
    return rec
  } catch (e) {
    console.error(e)
    S.toast('Não foi possível ler este modelo. Verifique se é um GLB/GLTF válido (com texturas embutidas).', 'error')
    return null
  }
}

export async function deleteCustomModel(id: string) {
  await removeModel(id)
  delete CUSTOM[id]
  sceneCache.delete(id)
  const S = useStore.getState()
  S.set({ customModelsVersion: S.customModelsVersion + 1 })
}

/** Cena original do modelo (cacheada). Os objetos fazem clone() para compartilhar geometria. */
export function getCustomScene(id: string): Promise<THREE.Group> {
  let p = sceneCache.get(id)
  if (!p) {
    const rec = CUSTOM[id]
    p = new GLTFLoader().parseAsync(rec.data.slice(0), '').then((g) => {
      const root = new THREE.Group()
      root.add(g.scene)
      // centraliza no plano e apoia a base em y = 0; normaliza para caixa unitária (w=h=d=1)
      const box = new THREE.Box3().setFromObject(g.scene)
      const size = box.getSize(new THREE.Vector3())
      const c = box.getCenter(new THREE.Vector3())
      g.scene.position.set(-c.x, -box.min.y, -c.z)
      root.scale.set(1 / (size.x || 1), 1 / (size.y || 1), 1 / (size.z || 1))
      g.scene.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.isMesh) {
          m.castShadow = true
          m.receiveShadow = true
        }
      })
      return root
    })
    sceneCache.set(id, p)
  }
  return p
}
