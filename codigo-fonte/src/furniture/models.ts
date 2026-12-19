import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { useEffect, useState } from 'react'

// Modelos 3D reais (GLB) embutidos no programa. Todos CC0 / domínio público:
//  - móveis: Kenney "Furniture Kit" (kenney.nl)
//  - natureza, carros e prédios: Kenney (Nature/Car/City Kit) e Quaternius
// Os arquivos ficam em src/assets/models e são embutidos no index.html (funciona sem internet).
const URLS = import.meta.glob('../assets/models/**/*.glb', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

const BY_KEY: Record<string, string> = {}
for (const [path, url] of Object.entries(URLS)) {
  const m = path.match(/models\/(furniture|exterior)\/(.+)\.glb$/)
  if (m) BY_KEY[`${m[1]}/${m[2]}`] = url
}

export const hasModel = (key: string) => key in BY_KEY

/** catálogo → modelo. `rot` corrige a frente do modelo (graus) para que a frente aponte para +Z. */
export const FURNITURE_MODEL: Record<string, { key: string; rot?: number }> = {
  'sofa-2': { key: 'furniture/loungeSofa' },
  'sofa-3': { key: 'furniture/loungeSofa' },
  'sofa-l': { key: 'furniture/loungeSofaCorner' },
  poltrona: { key: 'furniture/loungeChairRelax' },
  'poltrona-verde': { key: 'furniture/loungeChairRelax' },
  'rack-18': { key: 'furniture/cabinetTelevisionDoors' },
  'tv-55': { key: 'furniture/televisionModern' },
  'cafe-redonda': { key: 'furniture/tableRound' },
  'cafe-retangular': { key: 'furniture/tableCoffee' },
  'estante-aberta': { key: 'furniture/bookcaseOpen' },
  'estante-larga': { key: 'furniture/bookcaseClosedWide' },
  'mesa-jantar-4': { key: 'furniture/table' },
  'mesa-jantar-6': { key: 'furniture/table' },
  'mesa-redonda': { key: 'furniture/tableRound' },
  cadeira: { key: 'furniture/chairModernCushion' },
  'cama-solteiro': { key: 'furniture/bedDouble' },
  'cama-casal': { key: 'furniture/bedDouble' },
  'cama-queen': { key: 'furniture/bedDouble' },
  'cama-king': { key: 'furniture/bedDouble' },
  'criado-mudo': { key: 'furniture/cabinetBedDrawerTable' },
  escrivaninha: { key: 'furniture/desk' },
  'cadeira-escritorio': { key: 'furniture/chairDesk' },
  geladeira: { key: 'furniture/kitchenFridgeBuiltIn' },
  fogao: { key: 'furniture/kitchenStove' },
  coifa: { key: 'furniture/hoodModern' },
  'armario-base': { key: 'furniture/kitchenCabinet' },
  pia: { key: 'furniture/kitchenSink' },
  vaso: { key: 'furniture/toilet' },
  gabinete: { key: 'furniture/bathroomSink' },
  box: { key: 'furniture/shower' },
  'espelho-banheiro': { key: 'furniture/bathroomMirror' },
  'luminaria-chao': { key: 'furniture/lampRoundFloor' },
  abajur: { key: 'furniture/lampRoundTable' },
  'planta-lira': { key: 'furniture/pottedPlant' },
  'planta-palmeira': { key: 'furniture/pottedPlant' },
  'planta-pequena': { key: 'furniture/plantSmall1' },
  'tapete-retangular': { key: 'furniture/rugRectangle' },
  'tapete-redondo': { key: 'furniture/rugRound' },
  livros: { key: 'furniture/books' },
  cafeteira: { key: 'furniture/kitchenCoffeeMachine' },
  monitor: { key: 'furniture/computerScreen' },
  'caixa-som': { key: 'furniture/speaker' },
  radio: { key: 'furniture/radio' },
  'mesa-lateral': { key: 'furniture/lampSquareTable' },
}

const loader = new GLTFLoader()
loader.setMeshoptDecoder(MeshoptDecoder)

export interface LoadedModel {
  /** raiz com a base em y=0 e centrada em x/z, nas dimensões originais (metros do arquivo) */
  root: THREE.Group
  size: THREE.Vector3
}

const cache = new Map<string, Promise<LoadedModel>>()
const ready = new Map<string, LoadedModel>()
let version = 0
const listeners = new Set<() => void>()

/** Paleta realista por nome de material (os arquivos originais usam cores de "brinquedo"). */
const PALETTE: Record<string, { c: string; r?: number; m?: number; a?: number; e?: string }> = {
  wood: { c: '#b58a5d', r: 0.6 },
  woodDark: { c: '#7a553a', r: 0.6 },
  metal: { c: '#b4b7ba', r: 0.35, m: 0.7 },
  metalLight: { c: '#eceeed', r: 0.25 },
  metalMedium: { c: '#8a8d90', r: 0.4, m: 0.5 },
  metalDark: { c: '#464a4d', r: 0.45, m: 0.5 },
  glass: { c: '#bcd7dc', r: 0.05, a: 0.4 },
  carpet: { c: '#938d84', r: 0.95 },
  carpetWhite: { c: '#efebe3', r: 0.95 },
  carpetDarker: { c: '#6c655c', r: 0.95 },
  carpetBlue: { c: '#5b6b78', r: 0.95 },
  plant: { c: '#4d7c38', r: 0.85 },
  lamp: { c: '#f6ead0', r: 0.6, e: '#ffd9a0' },
  grass: { c: '#4b7933', r: 0.9 },
  leafsGreen: { c: '#4e8a3a', r: 0.9 },
  leafsDark: { c: '#2f5d30', r: 0.9 },
  leafsFall: { c: '#c4712a', r: 0.9 },
  woodBark: { c: '#6a4a32', r: 0.95 },
  woodBarkDark: { c: '#503729', r: 0.95 },
  woodBirch: { c: '#e4ded0', r: 0.9 },
  dirt: { c: '#8b8880', r: 0.95 },
  colorRed: { c: '#c5303a', r: 0.8 },
}

function applyPalette(s: THREE.MeshStandardMaterial) {
  const pal = PALETTE[s.name]
  if (!pal) return
  s.color.set(pal.c)
  s.roughness = pal.r ?? 0.7
  s.metalness = pal.m ?? 0
  if (pal.a) {
    s.transparent = true
    s.opacity = pal.a
  }
  if (pal.e) {
    s.emissive.set(pal.e)
    s.emissiveIntensity = 0.25
  }
}

/** Os modelos Kenney vêm com material "unlit" (sem sombra). Troca por material físico para receber luz e sombra. */
function litify(o: THREE.Object3D) {
  o.traverse((n) => {
    const m = n as THREE.Mesh
    if (!m.isMesh) return
    const fix = (mat: THREE.Material): THREE.Material => {
      const b = mat as THREE.MeshBasicMaterial
      if (b.isMeshBasicMaterial) {
        const s = new THREE.MeshStandardMaterial({
          color: b.color,
          map: b.map,
          vertexColors: b.vertexColors,
          transparent: b.transparent,
          opacity: b.opacity,
          alphaTest: b.alphaTest,
          side: b.side,
          roughness: 0.72,
          metalness: 0,
        })
        s.name = b.name
        applyPalette(s)
        return s
      }
      const s = mat as THREE.MeshStandardMaterial
      if (s.isMeshStandardMaterial) {
        s.roughness = Math.max(s.roughness, 0.55)
        s.envMapIntensity = 0.7
        applyPalette(s)
      }
      return mat
    }
    m.material = Array.isArray(m.material) ? m.material.map(fix) : fix(m.material)
    m.castShadow = true
    m.receiveShadow = true
  })
}

export function loadModel(key: string): Promise<LoadedModel> {
  let p = cache.get(key)
  if (!p) {
    const url = BY_KEY[key]
    if (!url) return Promise.reject(new Error('modelo inexistente: ' + key))
    p = loader.loadAsync(url).then((g) => {
      litify(g.scene)
      g.scene.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(g.scene)
      const size = box.getSize(new THREE.Vector3())
      const c = box.getCenter(new THREE.Vector3())
      const inner = new THREE.Group()
      inner.add(g.scene)
      g.scene.position.set(-c.x, -box.min.y, -c.z)
      const root = new THREE.Group()
      root.add(inner)
      const lm: LoadedModel = { root, size }
      ready.set(key, lm)
      version++
      listeners.forEach((f) => f())
      return lm
    })
    cache.set(key, p)
  }
  return p
}

export const getReadyModel = (key: string) => ready.get(key) ?? null
export const modelsVersion = () => version

/** Clona o modelo já carregado ajustando-o a uma caixa w×h×d (metros) com a base em y=0. */
export function fitClone(m: LoadedModel, w: number, h: number, d: number, rotDeg = 0): THREE.Group {
  const g = m.root.clone(true)
  const inner = new THREE.Group()
  inner.add(g)
  const swap = Math.abs(Math.round(rotDeg / 90)) % 2 === 1
  const sx = w / ((swap ? m.size.z : m.size.x) || 1)
  const sy = h / (m.size.y || 1)
  const sz = d / ((swap ? m.size.x : m.size.z) || 1)
  g.rotation.y = (rotDeg * Math.PI) / 180
  inner.scale.set(sx, sy, sz)
  return inner
}

/** Hook: carrega o modelo e re-renderiza quando ficar pronto. */
export function useModel(key: string | null | undefined): LoadedModel | null {
  const [m, setM] = useState<LoadedModel | null>(key ? getReadyModel(key) : null)
  useEffect(() => {
    if (!key || !hasModel(key)) {
      setM(null)
      return
    }
    let alive = true
    const hit = getReadyModel(key)
    if (hit) setM(hit)
    else loadModel(key).then((x) => alive && setM(x)).catch((e) => console.warn(e))
    return () => {
      alive = false
    }
  }, [key])
  return m
}

/** Hook que muda quando algum modelo novo termina de carregar (usado pelas miniaturas). */
export function useModelsVersion(): number {
  const [v, setV] = useState(version)
  useEffect(() => {
    const f = () => setV(version)
    listeners.add(f)
    return () => {
      listeners.delete(f)
    }
  }, [])
  return v
}

export function preloadFurniture() {
  const keys = new Set(Object.values(FURNITURE_MODEL).map((x) => x.key))
  keys.forEach((k) => loadModel(k).catch(() => undefined))
}
