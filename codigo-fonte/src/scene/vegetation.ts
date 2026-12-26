import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Vegetação procedural: árvores, arbustos, cercas-vivas e tufos de grama feitos com "cartões" de folhas
// (recorte alfa) e cores por vértice. É geometria comum, sem instâncias, então também aparece nos reflexos
// e no render por path tracing. Tudo é gerado uma vez e reaproveitado.

export type Rand = () => number

export function rng(seed: number): Rand {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const GROUND_Y = -0.13

// ---------------------------------------------------------------- texturas

type Draw = (g: CanvasRenderingContext2D, S: number) => void

/**
 * Textura com recorte desenhada em canvas. Os texels transparentes recebem a cor média (sem franja escura)
 * e os mipmaps preservam a área coberta, para a copa não "sumir" à distância.
 */
function cutoutTexture(S: number, draw: Draw, fill: [number, number, number]): THREE.DataTexture {
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d', { willReadFrequently: true })!
  draw(g, S)
  const src = g.getImageData(0, 0, S, S).data
  const base = new Uint8Array(src.length)
  for (let i = 0; i < src.length; i += 4) {
    const a = src[i + 3]
    const solid = a >= 24
    base[i] = solid ? src[i] : fill[0]
    base[i + 1] = solid ? src[i + 1] : fill[1]
    base[i + 2] = solid ? src[i + 2] : fill[2]
    base[i + 3] = a
  }
  const cut = 0.38 * 255
  const coverage = (d: Uint8Array, k: number) => {
    let n = 0
    for (let i = 3; i < d.length; i += 4) if (d[i] * k > cut) n++
    return n / (d.length / 4)
  }
  const target = coverage(base, 1)
  const mips: { data: Uint8Array; width: number; height: number }[] = [{ data: base, width: S, height: S }]
  let prev = base
  for (let w = S >> 1; w >= 1; w >>= 1) {
    const pw = w * 2
    const d = new Uint8Array(w * w * 4)
    for (let y = 0; y < w; y++)
      for (let x = 0; x < w; x++)
        for (let ch = 0; ch < 4; ch++) {
          const p = (y * 2 * pw + x * 2) * 4 + ch
          d[(y * w + x) * 4 + ch] = (prev[p] + prev[p + 4] + prev[p + pw * 4] + prev[p + pw * 4 + 4]) >> 2
        }
    prev = d.slice()
    let lo = 0.5
    let hi = 4
    for (let it = 0; it < 12; it++) {
      const mid = (lo + hi) / 2
      if (coverage(d, mid) < target) lo = mid
      else hi = mid
    }
    for (let i = 3; i < d.length; i += 4) d[i] = Math.min(255, d[i] * hi)
    mips.push({ data: d, width: w, height: w })
  }
  const t = new THREE.DataTexture(base, S, S, THREE.RGBAFormat)
  t.mipmaps = mips as unknown as THREE.DataTexture['mipmaps']
  t.generateMipmaps = false
  t.colorSpace = THREE.SRGBColorSpace
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

function leaf(g: CanvasRenderingContext2D, x: number, y: number, len: number, wid: number, ang: number, dark: string, light: string) {
  g.save()
  g.translate(x, y)
  g.rotate(ang)
  const gr = g.createLinearGradient(0, -wid, len, wid)
  gr.addColorStop(0, dark)
  gr.addColorStop(1, light)
  g.fillStyle = gr
  g.beginPath()
  g.moveTo(0, 0)
  g.bezierCurveTo(len * 0.22, -wid, len * 0.68, -wid * 0.85, len, 0)
  g.bezierCurveTo(len * 0.68, wid * 0.85, len * 0.22, wid, 0, 0)
  g.fill()
  g.fillStyle = 'rgba(0,0,0,0.13)'
  g.beginPath()
  g.moveTo(0, 0)
  g.bezierCurveTo(len * 0.22, wid, len * 0.68, wid * 0.85, len, 0)
  g.closePath()
  g.fill()
  g.strokeStyle = 'rgba(214,232,160,0.5)'
  g.lineWidth = 1.2
  g.beginPath()
  g.moveTo(1, 0)
  g.lineTo(len * 0.9, 0)
  g.stroke()
  g.restore()
}

const leafCluster = (seed: number, hue: number, sat: number, lum: number): Draw => (g, S) => {
  const r = rng(seed)
  const m = S / 2
  g.strokeStyle = '#4d3c29'
  g.lineCap = 'round'
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + r()
    g.lineWidth = 2.4
    g.beginPath()
    g.moveTo(m, m)
    g.quadraticCurveTo(m + Math.cos(a + 0.4) * 40, m + Math.sin(a + 0.4) * 40, m + Math.cos(a) * (60 + r() * 30), m + Math.sin(a) * (60 + r() * 30))
    g.stroke()
  }
  for (let i = 0; i < 62; i++) {
    const a = r() * Math.PI * 2
    const d = Math.sqrt(r()) * 78
    const len = 30 + r() * 20
    const h = hue + r() * 18 - 9
    const l = lum + r() * 16 - 8
    leaf(g, m + Math.cos(a) * d, m + Math.sin(a) * d, len, len * (0.25 + r() * 0.08), a + (r() - 0.5) * 1.5, `hsl(${h},${sat}%,${l * 0.72}%)`, `hsl(${h + 6},${sat + 4}%,${l + 9}%)`)
  }
}

const flowerCluster: Draw = (g, S) => {
  const r = rng(91)
  leafCluster(5, 100, 42, 28)(g, S)
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2
    const d = Math.sqrt(r()) * 80
    const x = S / 2 + Math.cos(a) * d
    const y = S / 2 + Math.sin(a) * d
    const s = 9 + r() * 7
    const off = r() * 6
    g.fillStyle = `hsl(0,0%,${90 + r() * 8}%)`
    for (let p = 0; p < 5; p++) {
      const pa = off + (p / 5) * Math.PI * 2
      g.beginPath()
      g.ellipse(x + Math.cos(pa) * s * 0.55, y + Math.sin(pa) * s * 0.55, s * 0.55, s * 0.36, pa, 0, Math.PI * 2)
      g.fill()
    }
    g.fillStyle = '#e8b62c'
    g.beginPath()
    g.arc(x, y, s * 0.24, 0, Math.PI * 2)
    g.fill()
  }
}

const grassBlades: Draw = (g, S) => {
  const r = rng(12)
  for (let i = 0; i < 26; i++) {
    const x = S * 0.12 + r() * S * 0.76
    const top = S * (0.04 + r() * 0.55)
    const lean = (r() - 0.5) * S * 0.5
    const w = S * (0.018 + r() * 0.022)
    g.fillStyle = `hsl(${78 + r() * 30},${40 + r() * 20}%,${28 + r() * 24}%)`
    g.beginPath()
    g.moveTo(x - w, S)
    g.quadraticCurveTo(x - w * 0.5 + lean * 0.25, (S + top) / 2, x + lean, top)
    g.quadraticCurveTo(x + w * 0.7 + lean * 0.3, (S + top) / 2, x + w, S)
    g.closePath()
    g.fill()
  }
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

const barkTex = () =>
  canvasTexture(128, 256, (g) => {
    const r = rng(4)
    g.fillStyle = '#6d5d4b'
    g.fillRect(0, 0, 128, 256)
    for (let i = 0; i < 900; i++) {
      const x = r() * 128
      const y = r() * 256
      const l = 18 + r() * 34
      g.strokeStyle = `hsla(${24 + r() * 14},${14 + r() * 12}%,${l}%,${0.45 + r() * 0.45})`
      g.lineWidth = 0.8 + r() * 2.6
      for (const dy of [0, 256, -256]) {
        g.beginPath()
        g.moveTo(x, y + dy)
        g.bezierCurveTo(x + r() * 4 - 2, y + dy + 10, x + r() * 4 - 2, y + dy + 20, x + r() * 6 - 3, y + dy + 14 + r() * 26)
        g.stroke()
      }
    }
  })

/** Gramado: ruído em várias escalas + milhares de fios. Um ladrilho cobre ~3 m. */
const lawnTex = () =>
  canvasTexture(512, 512, (g) => {
    const r = rng(17)
    g.fillStyle = '#5c7c3b'
    g.fillRect(0, 0, 512, 512)
    const wrap = (x: number, y: number, rad: number, f: (x: number, y: number) => void) => {
      for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) if (x + dx > -rad && x + dx < 512 + rad && y + dy > -rad && y + dy < 512 + rad) f(x + dx, y + dy)
    }
    for (let i = 0; i < 240; i++) {
      const x = r() * 512
      const y = r() * 512
      const rad = 16 + r() * 52
      const col = r() > 0.5 ? '120,148,62' : r() > 0.4 ? '63,94,38' : '132,134,70'
      wrap(x, y, rad, (px, py) => {
        const gr = g.createRadialGradient(px, py, 0, px, py, rad)
        gr.addColorStop(0, `rgba(${col},0.3)`)
        gr.addColorStop(1, `rgba(${col},0)`)
        g.fillStyle = gr
        g.fillRect(px - rad, py - rad, rad * 2, rad * 2)
      })
    }
    for (let i = 0; i < 15000; i++) {
      const x = r() * 512
      const y = r() * 512
      const len = 3 + r() * 7
      const a = r() * Math.PI * 2
      g.strokeStyle = `hsla(${74 + r() * 34},${30 + r() * 26}%,${22 + r() * 38}%,${0.35 + r() * 0.5})`
      g.lineWidth = 0.8 + r()
      wrap(x, y, len, (px, py) => {
        g.beginPath()
        g.moveTo(px, py)
        g.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len)
        g.stroke()
      })
    }
  })

// ---------------------------------------------------------------- materiais

/** Folhagem: os dois lados recebem a mesma normal (a da copa), o que dá sombreamento volumétrico suave. */
function foliageMat(map: THREE.Texture, glow: number) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.38, side: THREE.DoubleSide, vertexColors: true, roughness: 0.86, metalness: 0, envMapIntensity: 0.45 })
  m.emissive = new THREE.Color('#ffffff')
  m.emissiveMap = map
  m.emissiveIntensity = glow
  m.userData.glow = glow
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n  normal *= faceDirection;\n#endif')
  }
  m.customProgramCacheKey = () => 'foliage'
  return m
}

export interface VegMats {
  leafA: THREE.MeshStandardMaterial
  leafB: THREE.MeshStandardMaterial
  leafC: THREE.MeshStandardMaterial
  flower: THREE.MeshStandardMaterial
  grass: THREE.MeshStandardMaterial
  bark: THREE.MeshStandardMaterial
  core: THREE.MeshStandardMaterial
  lawn: THREE.MeshStandardMaterial
}

let matsCache: VegMats | null = null
export function vegMaterials(): VegMats {
  if (matsCache) return matsCache
  const lawn = lawnTex()
  lawn.repeat.set(1100 / 3, 1100 / 3)
  matsCache = {
    leafA: foliageMat(cutoutTexture(256, leafCluster(11, 96, 46, 31), [62, 96, 36]), 0.07),
    leafB: foliageMat(cutoutTexture(256, leafCluster(23, 80, 42, 34), [92, 108, 40]), 0.07),
    leafC: foliageMat(cutoutTexture(256, leafCluster(37, 112, 36, 28), [46, 90, 48]), 0.06),
    flower: foliageMat(cutoutTexture(256, flowerCluster, [120, 140, 100]), 0.08),
    grass: foliageMat(cutoutTexture(128, grassBlades, [90, 120, 50]), 0.05),
    bark: new THREE.MeshStandardMaterial({ map: barkTex(), roughness: 1, metalness: 0 }),
    core: new THREE.MeshStandardMaterial({ color: '#2c421e', roughness: 1, metalness: 0 }),
    lawn: new THREE.MeshStandardMaterial({ map: lawn, roughness: 1, metalness: 0, vertexColors: true }),
  }
  return matsCache
}

/** Plano do gramado com variação de tom em manchas grandes (esconde a repetição do ladrilho). */
export function lawnGeometry() {
  const geo = new THREE.PlaneGeometry(1100, 1100, 220, 220)
  geo.rotateX(-Math.PI / 2)
  const p = geo.attributes.position
  const col = new Float32Array(p.count * 3)
  const wave = (x: number, z: number) => Math.sin(x * 0.13 + Math.sin(z * 0.071) * 2.1) * Math.sin(z * 0.11 + Math.sin(x * 0.053) * 1.7) + 0.6 * Math.sin(x * 0.031 + z * 0.043)
  for (let i = 0; i < p.count; i++) {
    const w = wave(p.getX(i), p.getZ(i))
    col[i * 3] = 1 + w * 0.09
    col[i * 3 + 1] = 1 + w * 0.05
    col[i * 3 + 2] = 1 - w * 0.04
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return geo
}

// ---------------------------------------------------------------- geometria

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

/** Acumula cartões (quadriláteros) num único buffer. */
class Cards {
  pos: number[] = []
  nor: number[] = []
  uv: number[] = []
  col: number[] = []
  idx: number[] = []

  add(c: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3, n: THREE.Vector3, rgb: [number, number, number]) {
    const k = this.pos.length / 3
    const q: [number, number, number, number][] = [
      [-1, -1, 0, 1],
      [1, -1, 1, 1],
      [1, 1, 1, 0],
      [-1, 1, 0, 0],
    ]
    for (const [a, b, u, v] of q) {
      this.pos.push(c.x + right.x * a + up.x * b, c.y + right.y * a + up.y * b, c.z + right.z * a + up.z * b)
      this.nor.push(n.x, n.y, n.z)
      this.uv.push(u, v)
      this.col.push(rgb[0], rgb[1], rgb[2])
    }
    this.idx.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }

  geometry(): THREE.BufferGeometry | null {
    if (!this.pos.length) return null
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setIndex(this.idx)
    g.computeBoundingSphere()
    return g
  }
}

const randomUnit = (r: Rand) => {
  const z = r() * 2 - 1
  const a = r() * Math.PI * 2
  const s = Math.sqrt(1 - z * z)
  return V(Math.cos(a) * s, z, Math.sin(a) * s)
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/** Nuvem elipsoidal de cartões: mais densa na casca, mais escura embaixo e por dentro. */
function clump(cards: Cards, r: Rand, c: THREE.Vector3, rx: number, ry: number, n: number, size: number, tint: [number, number, number], floor = GROUND_Y) {
  for (let i = 0; i < n; i++) {
    const dir = randomUnit(r)
    const d = 0.4 + 0.6 * Math.sqrt(r())
    const p = V(c.x + dir.x * rx * d, c.y + dir.y * ry * d, c.z + dir.z * rx * d)
    const s = (size * (0.7 + r() * 0.6)) / 2
    if (p.y < floor + s * 0.6) p.y = floor + s * 0.6
    const face = randomUnit(r).multiplyScalar(0.9).addScaledVector(dir, 0.6).normalize()
    const right = randomUnit(r).cross(face).normalize()
    const up = V().crossVectors(face, right)
    const normal = dir.clone().multiplyScalar(0.85).add(V(0, 0.55, 0)).addScaledVector(randomUnit(r), 0.25).normalize()
    const shade = (0.5 + 0.62 * clamp01((dir.y * d) * 0.5 + 0.55)) * (0.72 + 0.28 * d) * (0.86 + r() * 0.28)
    cards.add(p, right.multiplyScalar(s), up.multiplyScalar(s), normal, [tint[0] * shade, tint[1] * shade, tint[2] * shade])
  }
}

/** Tubo que afina ao longo do caminho (tronco e galhos). */
function limb(points: THREE.Vector3[], r0: number, r1: number, rings = 7, seg = 8): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points)
  const pos: number[] = []
  const nor: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const len = curve.getLength()
  for (let i = 0; i <= rings; i++) {
    const t = i / rings
    const p = curve.getPointAt(t)
    const tg = curve.getTangentAt(t).normalize()
    const ref = Math.abs(tg.x) < 0.9 ? V(1, 0, 0) : V(0, 0, 1)
    const nx = V().crossVectors(ref, tg).normalize()
    const bx = V().crossVectors(tg, nx)
    const flare = i === 0 ? 1.45 : 1
    const rad = (r0 + (r1 - r0) * t) * flare
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2
      const n = V().addScaledVector(nx, Math.cos(a)).addScaledVector(bx, Math.sin(a))
      pos.push(p.x + n.x * rad, p.y + n.y * rad, p.z + n.z * rad)
      nor.push(n.x, n.y, n.z)
      uv.push((j / seg) * 2, (t * len) / 0.9)
    }
  }
  const w = seg + 1
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * w + j
      idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
}

export interface TreeSpec {
  x: number
  z: number
  h: number
}

export interface LineSpec {
  ax: number
  az: number
  bx: number
  bz: number
  h: number
  t: number
}

export interface BushSpec {
  x: number
  z: number
  r: number
  flower?: boolean
}

export interface PlantingSpec {
  seed: number
  /** 1 = passeio em qualidade alta; menor = menos folhas (um pouco maiores) para a edição ficar leve */
  density: number
  /** árvores próximas (detalhadas, com sombra) */
  near: TreeSpec[]
  /** árvores de meia distância */
  mid: TreeSpec[]
  /** arvoredo distante (cartões grandes) */
  far: TreeSpec[]
  bushes: BushSpec[]
  hedges: LineSpec[]
  /** área dos tufos de grama e filtro de onde podem nascer */
  grass: { x0: number; x1: number; z0: number; z1: number; count: number; ok: (x: number, z: number) => boolean }
}

export interface PlantingGeo {
  trunks: THREE.BufferGeometry | null
  nearA: THREE.BufferGeometry | null
  nearB: THREE.BufferGeometry | null
  distA: THREE.BufferGeometry | null
  distB: THREE.BufferGeometry | null
  bush: THREE.BufferGeometry | null
  flower: THREE.BufferGeometry | null
  core: THREE.BufferGeometry | null
  grass: THREE.BufferGeometry | null
}

const TINTS: [number, number, number][] = [
  [1, 1, 1],
  [1.12, 1.08, 0.82],
  [0.86, 0.95, 0.96],
  [1.02, 1.12, 0.9],
  [0.9, 0.9, 0.82],
]

export function buildPlanting(spec: PlantingSpec): PlantingGeo {
  const r = rng(spec.seed)
  const D = spec.density
  const grow = Math.pow(D, -0.4)
  const nearA = new Cards()
  const nearB = new Cards()
  const distA = new Cards()
  const distB = new Cards()
  const bush = new Cards()
  const flower = new Cards()
  const grass = new Cards()
  const trunks: THREE.BufferGeometry[] = []
  const cores: THREE.BufferGeometry[] = []

  const tree = (s: TreeSpec, detail: 'near' | 'mid' | 'far') => {
    const { x, z, h } = s
    const useB = r() > 0.62
    const cards = detail === 'near' ? (useB ? nearB : nearA) : useB ? distB : distA
    const tint = TINTS[Math.floor(r() * TINTS.length)]
    const oval = r() > 0.6 ? 1.3 : 0.95
    const spread = h * (0.3 + r() * 0.08) / Math.sqrt(oval)
    const trunkTop = h * (detail === 'near' ? 0.42 : detail === 'mid' ? 0.36 : 0.24) + h * r() * 0.08
    const lean = V((r() - 0.5) * h * 0.08, 0, (r() - 0.5) * h * 0.08)
    const base = V(x, GROUND_Y - 0.03, z)
    const top = V(x + lean.x, GROUND_Y + trunkTop, z + lean.z)
    const R = 0.03 * h + 0.02
    if (detail !== 'far') trunks.push(limb([base, V(x + lean.x * 0.25, GROUND_Y + trunkTop * 0.5, z + lean.z * 0.25), top], R, R * 0.55, detail === 'near' ? 7 : 4, detail === 'near' ? 9 : 6))
    else trunks.push(limb([base, top], R, R * 0.6, 1, 5))
    const centre = V(top.x, GROUND_Y + h * (detail === 'far' ? 0.56 : detail === 'mid' ? 0.66 : 0.7), top.z)
    const perClump = Math.round((detail === 'near' ? 260 : detail === 'mid' ? 90 : 28) * D)
    const size = (detail === 'near' ? 0.38 : detail === 'mid' ? 0.68 : 1.45) * grow
    const k = 5 + Math.floor(r() * 3)
    for (let i = 0; i < k; i++) {
      const a = (i / k) * Math.PI * 2 + r() * 0.8
      const out = spread * (0.55 + r() * 0.35)
      const end = V(centre.x + Math.cos(a) * out, centre.y + (r() - 0.45) * h * 0.2 * oval, centre.z + Math.sin(a) * out)
      if (detail === 'near') {
        const from = base.clone().lerp(top, 0.72 + r() * 0.28)
        const mid = from.clone().lerp(end, 0.5).add(V(0, h * 0.05, 0))
        trunks.push(limb([from, mid, end], R * 0.42, R * 0.1, 5, 6))
      }
      const rad = spread * (0.5 + r() * 0.16)
      clump(cards, r, end, rad, rad * 0.82 * oval, perClump, size, tint)
    }
    const crown = V(top.x, GROUND_Y + h * 0.84, top.z)
    if (detail === 'near') trunks.push(limb([top, top.clone().lerp(crown, 0.5).add(V(lean.x * 0.4, 0, lean.z * 0.4)), crown], R * 0.55, R * 0.12, 5, 6))
    clump(cards, r, crown, spread * 0.72, h * 0.17 * oval, Math.round(perClump * 1.3), size, tint)
    clump(cards, r, centre, spread * 0.8, spread * 0.6, perClump, size, [tint[0] * 0.8, tint[1] * 0.8, tint[2] * 0.8])
    // sub-bosque: fecha o vão entre os troncos no horizonte
    if (detail === 'far' || (detail === 'mid' && r() > 0.45)) {
      const low = detail === 'far'
      const rad = low ? 1.8 + r() * 1.3 : 0.6 + r() * 0.5
      const c = V(x + (r() - 0.5) * 2.4, GROUND_Y + rad * 0.45, z + (r() - 0.5) * 2.4)
      clump(cards, r, c, rad, rad * 0.62, Math.round((low ? 28 : 70) * D), (low ? 1.3 : 0.46) * grow, [tint[0] * 0.82, tint[1] * 0.86, tint[2] * 0.82])
    }
  }
  for (const s of spec.near) tree(s, 'near')
  for (const s of spec.mid) tree(s, 'mid')
  for (const s of spec.far) tree(s, 'far')

  const core = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    const g = new THREE.IcosahedronGeometry(1, 1)
    g.scale(sx, sy, sz)
    g.translate(x, y, z)
    g.deleteAttribute('uv')
    cores.push(g)
  }

  for (const b of spec.bushes) {
    const c = V(b.x, GROUND_Y + b.r * 0.72, b.z)
    const tint = TINTS[Math.floor(r() * TINTS.length)]
    core(c.x, c.y - b.r * 0.15, c.z, b.r * 0.55, b.r * 0.55, b.r * 0.55)
    clump(bush, r, c, b.r, b.r * 0.82, Math.round((520 * b.r * b.r + 60) * D), 0.17 * grow, tint)
    if (b.flower) clump(flower, r, V(c.x, c.y + b.r * 0.12, c.z), b.r * 1.04, b.r * 0.82, Math.round((60 * b.r + 14) * D), 0.16 * grow, [1, 1, 1])
  }

  for (const l of spec.hedges) {
    const dx = l.bx - l.ax
    const dz = l.bz - l.az
    const L = Math.hypot(dx, dz)
    if (L < 0.2) continue
    const ux = dx / L
    const uz = dz / L
    const box = new THREE.BoxGeometry(L, l.h * 0.84, l.t * 0.62).toNonIndexed()
    box.rotateY(-Math.atan2(dz, dx))
    box.translate((l.ax + l.bx) / 2, GROUND_Y + l.h * 0.42, (l.az + l.bz) / 2)
    box.deleteAttribute('uv')
    cores.push(box)
    const n = Math.round(L * (l.h + l.t) * 85 * D)
    const tint = TINTS[Math.floor(r() * TINTS.length)]
    for (let i = 0; i < n; i++) {
      const along = r() * L
      const face = r() * (2 * l.h + l.t)
      let off: number
      let y: number
      let nx: number
      let ny: number
      let nz: number
      // ondulação suave para a cerca-viva não ficar um bloco perfeito
      const wob = 1 + Math.sin(along * 2.3 + l.ax) * 0.06 + Math.sin(along * 5.1) * 0.04
      if (face < l.h) {
        off = (l.t / 2) * wob
        y = face * wob
        nx = -uz
        nz = ux
        ny = 0.35
      } else if (face < 2 * l.h) {
        off = -(l.t / 2) * wob
        y = (face - l.h) * wob
        nx = uz
        nz = -ux
        ny = 0.35
      } else {
        off = (face - 2 * l.h - l.t / 2) * wob
        y = l.h * wob
        nx = 0
        nz = 0
        ny = 1
      }
      const s = (0.17 * grow * (0.7 + r() * 0.6)) / 2
      const p = V(l.ax + ux * along - uz * off + (r() - 0.5) * 0.08, Math.max(GROUND_Y + s * 0.6, GROUND_Y + y + (r() - 0.5) * 0.08), l.az + uz * along + ux * off + (r() - 0.5) * 0.08)
      const normal = V(nx, ny, nz).addScaledVector(randomUnit(r), 0.3).normalize()
      const fc = randomUnit(r).multiplyScalar(0.7).add(V(nx, ny, nz)).normalize()
      const right = randomUnit(r).cross(fc).normalize()
      const up = V().crossVectors(fc, right)
      const shade = (0.62 + 0.5 * clamp01(y / l.h)) * (0.82 + r() * 0.36)
      bush.add(p, right.multiplyScalar(s), up.multiplyScalar(s), normal, [tint[0] * shade, tint[1] * shade, tint[2] * shade])
    }
  }

  const gr = spec.grass
  const tufts = Math.round(gr.count * D * D)
  for (let i = 0, made = 0; made < tufts && i < tufts * 3; i++) {
    const x = gr.x0 + r() * (gr.x1 - gr.x0)
    const z = gr.z0 + r() * (gr.z1 - gr.z0)
    if (!gr.ok(x, z)) continue
    made++
    const h = 0.04 + r() * r() * 0.09
    const a = r() * Math.PI
    const shade = 1.15 + r() * 0.45
    const rgb: [number, number, number] = [shade * (1.05 + r() * 0.2), shade * 1.04, shade * 0.82]
    for (const da of [0, Math.PI / 2]) {
      const right = V(Math.cos(a + da) * h * 0.75, 0, Math.sin(a + da) * h * 0.75)
      grass.add(V(x, GROUND_Y + h * 0.5 - 0.008, z), right, V(0, h * 0.5, 0), V(0, 1, 0), rgb)
    }
  }

  const merge = (list: THREE.BufferGeometry[]) => {
    if (!list.length) return null
    const flat = list.map((g) => (g.index ? g.toNonIndexed() : g))
    const g = mergeGeometries(flat, false)
    g?.computeBoundingSphere()
    return g
  }
  return {
    trunks: merge(trunks),
    nearA: nearA.geometry(),
    nearB: nearB.geometry(),
    distA: distA.geometry(),
    distB: distB.geometry(),
    bush: bush.geometry(),
    flower: flower.geometry(),
    core: merge(cores),
    grass: grass.geometry(),
  }
}
