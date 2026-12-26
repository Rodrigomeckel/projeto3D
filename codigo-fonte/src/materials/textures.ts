import * as THREE from 'three'
import { registerShiny } from '../render/realReflect'
import type { MaterialDef, PhotoSpec } from './library'
import { getMaterialDef } from './library'
import type { MatRef } from '../types'
import { drawBoucle, drawFluted, drawRattan, drawTerrazzo, drawVeneer } from './hqTextures'
import { photo } from './photos'
import { artTexture, grilleTexture, leafTexture } from './decorTextures'
import { VEINED, drawChevronPaper, drawDamaskPaper, drawGrains, drawPorcelain, drawQuartzite, drawStripePaper, drawTravertine, drawVeined } from './stone'

// ---------- gerador pseudo-aleatório determinístico ----------
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

const SIZE = 512

function mk(size = SIZE): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = c.height = size
  return [c, c.getContext('2d', { willReadFrequently: true })!]
}

function drawWood(ctx: CanvasRenderingContext2D, pal: string[], r: () => number, planks: boolean) {
  const rows = planks ? 6 : 10
  const h = SIZE / rows
  for (let i = 0; i < rows; i++) {
    const y = i * h
    ctx.fillStyle = pal[Math.floor(r() * pal.length)]
    ctx.fillRect(0, y, SIZE, h)
    // veios
    for (let k = 0; k < 28; k++) {
      const yy = y + r() * h
      ctx.strokeStyle = `rgba(0,0,0,${0.03 + r() * 0.07})`
      ctx.lineWidth = 0.5 + r() * 1.4
      ctx.beginPath()
      ctx.moveTo(0, yy)
      const amp = 1 + r() * 2.2
      const f = 0.01 + r() * 0.02
      for (let x = 0; x <= SIZE; x += 16) ctx.lineTo(x, yy + Math.sin(x * f + k) * amp)
      ctx.stroke()
    }
    for (let k = 0; k < 8; k++) {
      ctx.strokeStyle = `rgba(255,255,255,${0.03 + r() * 0.05})`
      ctx.lineWidth = 0.6
      const yy = y + r() * h
      ctx.beginPath()
      ctx.moveTo(0, yy)
      ctx.lineTo(SIZE, yy + (r() - 0.5) * 3)
      ctx.stroke()
    }
    // junta entre tábuas
    ctx.fillStyle = 'rgba(0,0,0,0.35)'
    ctx.fillRect(0, y, SIZE, 1.5)
    if (planks) {
      const jx = r() * SIZE
      ctx.fillRect(jx, y, 1.5, h)
    }
  }
}

function drawConcrete(ctx: CanvasRenderingContext2D, pal: string[], r: () => number, soft: boolean) {
  ctx.fillStyle = pal[0]
  ctx.fillRect(0, 0, SIZE, SIZE)
  const n = soft ? 160 : 260
  for (let i = 0; i < n; i++) {
    const rad = soft ? 40 + r() * 140 : 10 + r() * 60
    const x = r() * SIZE
    const y = r() * SIZE
    for (const [ox, oy] of [[0, 0], [SIZE, 0], [-SIZE, 0], [0, SIZE], [0, -SIZE]] as const) {
      const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad)
      const c = pal[1 + Math.floor(r() * (pal.length - 1))]
      g.addColorStop(0, c + (soft ? '33' : '40'))
      g.addColorStop(1, c + '00')
      ctx.fillStyle = g
      ctx.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2)
    }
  }
  if (!soft) {
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.15 + r() * 0.3})`
      ctx.fillRect(r() * SIZE, r() * SIZE, 1 + r() * 1.5, 1 + r() * 1.5)
    }
  }
}

function drawBrick(ctx: CanvasRenderingContext2D, pal: string[], r: () => number) {
  ctx.fillStyle = 'rgba(90,90,90,1)'
  ctx.fillRect(0, 0, SIZE, SIZE)
  const rows = 8
  const cols = 3
  const bh = SIZE / rows
  const bw = SIZE / cols
  for (let j = 0; j < rows; j++) {
    const off = j % 2 ? bw / 2 : 0
    for (let i = -1; i <= cols; i++) {
      ctx.fillStyle = pal[Math.floor(r() * pal.length)]
      ctx.fillRect(i * bw + off + 2, j * bh + 2, bw - 4, bh - 4)
    }
  }
}

function drawMetal(ctx: CanvasRenderingContext2D, pal: string[], r: () => number) {
  ctx.fillStyle = pal[0]
  ctx.fillRect(0, 0, SIZE, SIZE)
  for (let i = 0; i < 1400; i++) {
    ctx.strokeStyle = r() > 0.5 ? pal[1] : pal[2]
    ctx.globalAlpha = 0.1 + r() * 0.25
    const y = r() * SIZE
    ctx.lineWidth = 0.5 + r()
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(SIZE, y)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

function drawLinen(ctx: CanvasRenderingContext2D, pal: string[], r: () => number) {
  ctx.fillStyle = pal[0]
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.globalAlpha = 0.09
  for (let i = 0; i < SIZE; i += 3) {
    ctx.fillStyle = r() > 0.5 ? '#000' : '#fff'
    ctx.fillRect(i, 0, 1.4, SIZE)
    ctx.fillStyle = r() > 0.5 ? '#000' : '#fff'
    ctx.fillRect(0, i, SIZE, 1.4)
  }
  ctx.globalAlpha = 1
}

function drawLeather(ctx: CanvasRenderingContext2D, pal: string[], r: () => number) {
  ctx.fillStyle = pal[0]
  ctx.fillRect(0, 0, SIZE, SIZE)
  for (let i = 0; i < 3500; i++) {
    ctx.fillStyle = `rgba(0,0,0,${r() * 0.12})`
    ctx.beginPath()
    ctx.arc(r() * SIZE, r() * SIZE, 1 + r() * 2.4, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawRipple(ctx: CanvasRenderingContext2D, pal: string[], r: () => number) {
  const n = 12
  const w = SIZE / n
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = pal[1]
    ctx.fillRect(i * w, 0, w, SIZE)
    const g = ctx.createLinearGradient(i * w, 0, (i + 1) * w, 0)
    g.addColorStop(0, pal[0])
    g.addColorStop(0.7, pal[2])
    g.addColorStop(1, pal[1])
    ctx.fillStyle = g
    ctx.fillRect(i * w + 1, 0, w * 0.8, SIZE)
    for (let k = 0; k < 40; k++) {
      ctx.strokeStyle = `rgba(0,0,0,${r() * 0.08})`
      ctx.beginPath()
      const x = i * w + r() * w
      ctx.moveTo(x, 0)
      ctx.lineTo(x + (r() - 0.5) * 4, SIZE)
      ctx.stroke()
    }
  }
}

function drawCeiling(ctx: CanvasRenderingContext2D, pal: string[], _r: () => number) {
  ctx.fillStyle = pal[0]
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.strokeStyle = pal[1]
  ctx.lineWidth = 6
  ctx.strokeRect(10, 10, SIZE - 20, SIZE - 20)
  ctx.strokeStyle = pal[2]
  ctx.lineWidth = 3
  ctx.strokeRect(20, 20, SIZE - 40, SIZE - 40)
}

const LARGE = new Set(['marble', 'granite', 'tile', 'damask', 'stripes', 'chevron'])

const GRAINS: Record<string, { cell: number; contrast: number; flecks: number }> = {
  'granite-black': { cell: 9, contrast: 0.85, flecks: 900 },
  'granite-grey': { cell: 9, contrast: 0.8, flecks: 500 },
  'granite-white': { cell: 10, contrast: 0.75, flecks: 450 },
  'granite-ubatuba': { cell: 10, contrast: 0.9, flecks: 700 },
  'granite-amarelo': { cell: 14, contrast: 0.8, flecks: 500 },
  'stone-natural': { cell: 16, contrast: 0.7, flecks: 200 },
  'quartz-white': { cell: 5, contrast: 0.45, flecks: 300 },
  'quartz-grey': { cell: 5, contrast: 0.5, flecks: 500 },
  'quartz-black': { cell: 5, contrast: 0.45, flecks: 800 },
  'quartz-cream': { cell: 6, contrast: 0.45, flecks: 300 },
}

function paintTexture(def: MaterialDef): HTMLCanvasElement {
  const size = LARGE.has(def.tex) ? 1024 : SIZE
  const [c, ctx] = mk(size)
  const r = rng(hash(def.id))
  const pal = def.palette ?? ['#cccccc', '#aaaaaa', '#eeeeee']
  switch (def.tex) {
    case 'wood':
      drawVeneer(ctx, pal, r, size)
      break
    case 'plank':
      drawWood(ctx, pal, r, true)
      break
    case 'marble':
      if (VEINED[def.id]) drawVeined(ctx, VEINED[def.id], r, size)
      else if (def.id === 'marble-travertine') drawTravertine(ctx, pal, r, size)
      else drawQuartzite(ctx, pal, r, size)
      break
    case 'terrazzo':
      drawTerrazzo(ctx, pal, r, size)
      break
    case 'boucle':
      drawBoucle(ctx, pal, r, size)
      break
    case 'rattan':
      drawRattan(ctx, pal, r, size)
      break
    case 'fluted':
      drawFluted(ctx, pal, r, size)
      break
    case 'granite':
      drawGrains(ctx, pal, r, size, GRAINS[def.id] ?? { cell: 8, contrast: 0.7, flecks: 500 })
      break
    case 'tile':
      drawPorcelain(ctx, pal, r, size)
      break
    case 'concrete':
      drawConcrete(ctx, pal, r, false)
      break
    case 'burnt':
      drawConcrete(ctx, pal, r, true)
      break
    case 'brick':
      drawBrick(ctx, pal, r)
      break
    case 'metal':
      drawMetal(ctx, pal, r)
      break
    case 'linen':
      drawLinen(ctx, pal, r)
      break
    case 'leather':
      drawLeather(ctx, pal, r)
      break
    case 'ripple':
      drawRipple(ctx, pal, r)
      break
    case 'stripes':
      drawStripePaper(ctx, pal, r, size)
      break
    case 'damask':
      drawDamaskPaper(ctx, pal, r, size)
      break
    case 'chevron':
      drawChevronPaper(ctx, pal, r, size)
      break
    case 'ceiling':
      drawCeiling(ctx, pal, r)
      break
    default:
      break
  }
  return c
}

// ---------- texturas fotográficas ----------
const hexRGB = (c: string): [number, number, number] => {
  const n = parseInt(c.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Desenha a foto (opcionalmente girada 90° no sentido anti-horário). */
function drawPhoto(im: HTMLImageElement, rot: boolean): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const [c, ctx] = mk(SIZE)
  if (rot) {
    ctx.translate(0, SIZE)
    ctx.rotate(-Math.PI / 2)
  }
  ctx.drawImage(im, 0, 0, SIZE, SIZE)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  return [c, ctx]
}

/** Cor da foto: como está, recolorida pela paleta (mantendo o veio) ou em cinza para tingir. */
function photoColor(def: MaterialDef, spec: PhotoSpec): HTMLCanvasElement | null {
  const im = photo(spec.set + '_c')
  if (!im) return null
  const [c, ctx] = drawPhoto(im, !!spec.rot)
  if (spec.mode === 'color') return c
  const img = ctx.getImageData(0, 0, SIZE, SIZE)
  const d = img.data
  const N = SIZE * SIZE
  let sum = 0
  let sum2 = 0
  const L = new Float32Array(N)
  for (let i = 0; i < N; i++) {
    const v = d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114
    L[i] = v
    sum += v
    sum2 += v * v
  }
  const mean = sum / N
  const sd = Math.max(1, Math.sqrt(Math.max(0, sum2 / N - mean * mean)))
  const k = spec.contrast ?? 0.08
  if (spec.mode === 'gray') {
    for (let i = 0; i < N; i++) {
      const z = Math.max(-2.6, Math.min(2.6, (L[i] - mean) / sd))
      d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = Math.min(255, 232 * (1 + z * k))
    }
  } else {
    const pal = (def.palette ?? ['#a97c48']).map(hexRGB)
    const base = [0, 1, 2].map((ch) => pal.reduce((a, p) => a + p[ch], 0) / pal.length)
    const lum = base[0] * 0.299 + base[1] * 0.587 + base[2] * 0.114
    const chroma = (lum / mean) * 0.5
    for (let i = 0; i < N; i++) {
      const z = Math.max(-2.6, Math.min(2.6, (L[i] - mean) / sd))
      const m = Math.exp(z * k)
      for (let ch = 0; ch < 3; ch++) {
        // veios escuros puxam para o quente, como na lâmina natural
        const warm = z < 0 ? 1 + z * ch * 0.012 : 1
        d[i * 4 + ch] = Math.min(255, Math.max(0, base[ch] * m * warm + (d[i * 4 + ch] - L[i]) * chroma))
      }
    }
  }
  ctx.putImageData(img, 0, 0)
  return c
}

const reliefCache = new Map<string, { normal: THREE.CanvasTexture | null; rough: THREE.CanvasTexture | null; roughMean: number }>()

function dataTex(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.NoColorSpace
  t.anisotropy = maxAniso
  return t
}

/** Mapas de relevo (normal) e rugosidade/oclusão da foto, girados junto com a cor. */
function photoRelief(set: string, rot: boolean) {
  const key = `${set}|${rot ? 1 : 0}`
  let v = reliefCache.get(key)
  if (v) return v
  let normal: THREE.CanvasTexture | null = null
  let rough: THREE.CanvasTexture | null = null
  let roughMean = 1
  const nim = photo(set + '_n')
  if (nim) {
    const [c, ctx] = drawPhoto(nim, rot)
    if (rot) {
      // ao girar a imagem, as componentes X/Y da normal giram junto: x' = -y, y' = x
      const img = ctx.getImageData(0, 0, SIZE, SIZE)
      const d = img.data
      for (let i = 0; i < d.length; i += 4) {
        const r0 = d[i]
        d[i] = 255 - d[i + 1]
        d[i + 1] = r0
      }
      ctx.putImageData(img, 0, 0)
    }
    normal = dataTex(c)
  }
  const rim = photo(set + '_r')
  if (rim) {
    const [c, ctx] = drawPhoto(rim, rot)
    const d = ctx.getImageData(0, 0, SIZE, SIZE).data
    let sum = 0
    for (let i = 1; i < d.length; i += 64) sum += d[i]
    roughMean = Math.max(0.15, sum / (d.length / 64) / 255)
    rough = dataTex(c)
  }
  v = { normal, rough, roughMean }
  reliefCache.set(key, v)
  return v
}

// texturas com relevo (bump derivado da própria textura)
const BUMPY = new Set(['boucle', 'rattan', 'fluted', 'tile', 'brick', 'concrete', 'burnt', 'leather', 'linen', 'wood', 'plank', 'ripple', 'ceiling'])

// ---------- caches ----------
const texCache = new Map<string, THREE.CanvasTexture>()
const matCache = new Map<string, THREE.Material>()
let maxAniso = 4

export function setMaxAnisotropy(n: number) {
  maxAniso = Math.min(8, Math.max(1, n))
}

type Variant = '' | 'floor' | 'wall'

interface MapSet {
  map: THREE.CanvasTexture | null
  normal: THREE.CanvasTexture | null
  nStr: number
  rough: THREE.CanvasTexture | null
  roughMean: number
}

const specFor = (def: MaterialDef, variant: Variant) => (variant === 'floor' && def.floor ? def.floor : def.photo)

/** Repetição da textura: "world" usa UVs em metros; "object" usa UV 0..1 por face. */
function setRepeat(t: THREE.Texture, def: MaterialDef, space: 'world' | 'object', tile: number) {
  if (space === 'world') t.repeat.set(1 / tile, 1 / tile)
  else {
    const k = def.tex === 'wood' || def.tex === 'plank' ? 1 : 1.5
    t.repeat.set(k, k)
  }
}

/** space "world": UVs em metros (paredes, pisos e móveis). "object": UV 0..1 por face. */
function getTexture(def: MaterialDef, space: 'world' | 'object', variant: Variant): THREE.CanvasTexture | null {
  const spec = specFor(def, variant)
  const key = `${def.id}|${space}|${variant}`
  let t = texCache.get(key)
  if (t) return t
  let canvas: HTMLCanvasElement | null = null
  if (spec && spec.mode !== 'relief') canvas = photoColor(def, spec)
  if (!canvas) {
    if (def.tex === 'none') return null
    canvas = paintTexture(def)
  }
  t = new THREE.CanvasTexture(canvas)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = maxAniso
  setRepeat(t, def, space, spec?.tile ?? def.tile)
  texCache.set(key, t)
  return t
}

const mapCache = new Map<string, MapSet>()

/** Conjunto de mapas (cor, relevo, rugosidade) de um acabamento. */
function getMaps(def: MaterialDef, space: 'world' | 'object', variant: Variant): MapSet {
  const key = `${def.id}|${space}|${variant}`
  let m = mapCache.get(key)
  if (m) return m
  m = { map: null, normal: null, nStr: 0, rough: null, roughMean: 1 }
  const spec = specFor(def, variant)
  if (variant === 'wall' && !spec && def.category === 'Pintura' && def.roughness > 0.5) {
    // pintura em parede: textura de reboco bem sutil (só relevo), como numa parede real
    const relief = photoRelief('plaster', false)
    if (relief.normal) {
      m.normal = relief.normal.clone()
      m.normal.needsUpdate = true
      setRepeat(m.normal, def, 'world', 1.6)
      m.nStr = 0.14
    }
  } else {
    m.map = getTexture(def, space, variant)
    if (spec) {
      const relief = photoRelief(spec.set, !!spec.rot)
      const tile = spec.tile ?? def.tile
      if (relief.normal) {
        m.normal = relief.normal.clone()
        m.normal.needsUpdate = true
        setRepeat(m.normal, def, space, tile)
        m.nStr = spec.normal ?? 0.7
      }
      if (relief.rough) {
        m.rough = relief.rough.clone()
        m.rough.needsUpdate = true
        setRepeat(m.rough, def, space, tile)
        m.roughMean = relief.roughMean
      }
    } else if (m.map && (BUMPY.has(def.tex) || (def.tex === 'granite' && def.roughness > 0.5))) {
      m.normal = follow(derivedMap(def, m.map, 'normal'), m.map) as THREE.CanvasTexture
      m.nStr = def.tex === 'tile' || def.tex === 'brick' ? 0.55 : def.tex === 'fluted' ? 1.2 : 0.8
    }
  }
  mapCache.set(key, m)
  return m
}

const derivedCache = new Map<string, THREE.CanvasTexture>()
const AO_DEFAULT = new Set(['tile', 'brick', 'plank', 'concrete', 'burnt', 'ceiling'])

/** Normal map / mapa de oclusão derivados da textura procedural (altura ≈ luminância). */
function derivedMap(def: MaterialDef, base: THREE.CanvasTexture, kind: 'normal' | 'ao'): THREE.CanvasTexture {
  const key = `${def.id}|${kind}`
  let t = derivedCache.get(key)
  if (t) return t
  const src = base.image as HTMLCanvasElement
  const W = Math.min(512, src.width)
  const H = Math.min(512, src.height)
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  g.drawImage(src, 0, 0, W, H)
  const img = g.getImageData(0, 0, W, H)
  const L = new Float32Array(W * H)
  let lo = 1
  let hi = 0
  for (let i = 0; i < W * H; i++) {
    const v = (img.data[i * 4] * 0.2126 + img.data[i * 4 + 1] * 0.7152 + img.data[i * 4 + 2] * 0.0722) / 255
    L[i] = v
    if (v < lo) lo = v
    if (v > hi) hi = v
  }
  const at = (x: number, y: number) => L[((y + H) % H) * W + ((x + W) % W)]
  const out = g.createImageData(W, H)
  const rng = Math.max(0.05, hi - lo)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4
      if (kind === 'normal') {
        const dx = (at(x + 1, y) - at(x - 1, y)) / rng
        const dy = (at(x, y + 1) - at(x, y - 1)) / rng
        const k = 2.2
        let nx = -dx * k
        let ny = dy * k
        let nz = 1
        const l = Math.hypot(nx, ny, nz)
        nx /= l
        ny /= l
        nz /= l
        out.data[o] = (nx * 0.5 + 0.5) * 255
        out.data[o + 1] = (ny * 0.5 + 0.5) * 255
        out.data[o + 2] = (nz * 0.5 + 0.5) * 255
      } else {
        const v = 0.5 + 0.5 * Math.min(1, Math.max(0, (L[y * W + x] - lo) / rng))
        out.data[o] = out.data[o + 1] = out.data[o + 2] = v * 255
      }
      out.data[o + 3] = 255
    }
  }
  g.putImageData(out, 0, 0)
  t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.NoColorSpace
  t.anisotropy = maxAniso
  derivedCache.set(key, t)
  return t
}

/** Clona uma textura copiando repetição e orientação da textura base. */
function follow(d: THREE.Texture, base: THREE.Texture): THREE.Texture {
  const t = d.clone()
  t.needsUpdate = true
  t.repeat.copy(base.repeat)
  t.center.copy(base.center)
  t.rotation = base.rotation
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}


export function getThreeMaterial(
  ref: MatRef,
  space: 'world' | 'object' = 'world',
  extra?: { side?: THREE.Side; floor?: boolean; wall?: boolean },
): THREE.Material {
  const def = getMaterialDef(ref.id)
  const side = extra?.side ?? THREE.FrontSide
  const variant: Variant = extra?.floor && def.floor ? 'floor' : extra?.wall ? 'wall' : ''
  const key = `${ref.id}|${ref.color ?? ''}|${ref.roughness ?? ''}|${ref.metalness ?? ''}|${ref.scale ?? ''}|${ref.rot ?? ''}|${ref.opacity ?? ''}|${ref.normal ?? ''}|${ref.ao ?? ''}|${ref.refl ?? ''}|${ref.bump ?? ''}|${space}|${side}|${variant}`
  let m = matCache.get(key)
  if (m) return m
  const color = new THREE.Color(ref.color ?? def.color)
  const opacity = ref.opacity ?? 1
  if (def.transmissive) {
    m = new THREE.MeshPhysicalMaterial({
      color,
      roughness: ref.roughness ?? def.roughness,
      metalness: ref.metalness ?? def.metalness,
      transparent: true,
      opacity: (def.opacity ?? 0.3) * opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      envMapIntensity: 1.5,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
    })
    registerShiny(m)
    matCache.set(key, m)
    return m
  }
  const maps = getMaps(def, space, variant)
  // escala/rotação escolhidas pelo usuário valem para todos os mapas
  const adjust = (t: THREE.Texture | null) => {
    if (!t || !((ref.scale && ref.scale !== 1) || ref.rot)) return t
    const c = t.clone()
    c.needsUpdate = true
    const k = 1 / (ref.scale && ref.scale > 0 ? ref.scale : 1)
    c.repeat.set(t.repeat.x * k, t.repeat.y * k)
    c.center.set(0.5, 0.5)
    c.rotation = ((ref.rot ?? 0) * Math.PI) / 180
    return c
  }
  const tex = adjust(maps.map)
  const rough = ref.roughness ?? def.roughness
  const nStr = ref.normal ?? maps.nStr
  const rtex = adjust(maps.rough)
  const aoStr = ref.ao ?? (rtex ? 0.55 : AO_DEFAULT.has(def.tex) ? 0.5 : 0)
  const lacquer = def.category === 'Pintura' && rough <= 0.2
  const coat = ref.refl ?? def.clearcoat ?? (lacquer ? 0.5 : rough <= 0.2 && ['Mármore', 'Porcelanato', 'Quartzo', 'Granito'].includes(def.category) ? 0.35 : 0)
  const sheen = def.sheen ?? 0
  const P: THREE.MeshPhysicalMaterialParameters = {
    color,
    map: tex,
    roughness: rtex ? rough / maps.roughMean : rough,
    metalness: ref.metalness ?? def.metalness,
    side,
    transparent: opacity < 0.999,
    opacity,
    depthWrite: opacity >= 0.999,
  }
  if (maps.normal && nStr > 0) {
    P.normalMap = adjust(maps.normal)
    P.normalScale = new THREE.Vector2(nStr, nStr)
  }
  if (rtex) P.roughnessMap = rtex
  if (aoStr > 0 && (rtex || maps.map)) {
    P.aoMap = rtex ?? (follow(derivedMap(def, maps.map!, 'ao'), tex!) as THREE.CanvasTexture)
    P.aoMapIntensity = aoStr
  }
  if ((ref.bump ?? 0) > 0 && tex) {
    P.bumpMap = tex
    P.bumpScale = ref.bump! * 0.6
  }
  if (coat > 0 || sheen > 0) {
    m = new THREE.MeshPhysicalMaterial({ ...P, clearcoat: coat, clearcoatRoughness: Math.min(0.3, 0.03 + rough * 0.4), sheen, sheenRoughness: 0.45, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.35) })
  } else m = new THREE.MeshStandardMaterial(P)
  registerShiny(m)
  matCache.set(key, m)
  return m
}

/** Aplica o tipo de vidro ao material compartilhado (janelas e móveis). Sem refração real: tonalidade, opacidade e reflexo. */
export function setGlassType(t: 'clear' | 'smoke' | 'reflective' | 'frosted') {
  const g = getFixedMaterial('glass') as THREE.MeshPhysicalMaterial
  const P = { clear: ['#4d6f78', 0.11, 0.02, 0, 0.8], smoke: ['#3a4047', 0.55, 0.04, 0, 1.4], reflective: ['#9fb7c4', 0.4, 0.02, 0.6, 2.6], frosted: ['#e8f1f3', 0.6, 0.55, 0, 1.0] }[t] as [string, number, number, number, number]
  g.color.set(P[0])
  g.opacity = P[1]
  g.roughness = P[2]
  g.metalness = P[3]
  g.envMapIntensity = P[4]
}

/** Materiais fixos para peças auxiliares (puxadores, telas, vidros...). */
const fixedCache = new Map<string, THREE.Material>()
const keepFixed = (slot: string, m: THREE.Material) => {
  fixedCache.set(slot, m)
  return m
}
export function getFixedMaterial(slot: string): THREE.Material {
  let m = fixedCache.get(slot)
  if (m) return m
  switch (slot) {
    case 'metal':
      m = new THREE.MeshStandardMaterial({ color: '#b9bcc2', roughness: 0.3, metalness: 1 })
      break
    case 'chrome':
      m = new THREE.MeshStandardMaterial({ color: '#e4e6ea', roughness: 0.12, metalness: 1 })
      break
    case 'dark':
      m = new THREE.MeshStandardMaterial({ color: '#1a1b1e', roughness: 0.5, metalness: 0.2 })
      break
    case 'screen':
      m = new THREE.MeshStandardMaterial({ color: '#07080a', roughness: 0.08, metalness: 0.6 })
      break
    case 'white':
      m = new THREE.MeshStandardMaterial({ color: '#f4f4f2', roughness: 0.12, metalness: 0 })
      break
    case 'glass':
      m = new THREE.MeshPhysicalMaterial({
        color: '#4d6f78',
        roughness: 0.02,
        metalness: 0,
        transparent: true,
        opacity: 0.13,
        depthWrite: false,
        side: THREE.DoubleSide,
        envMapIntensity: 0.8,
      })
      break
    case 'mirror':
      m = new THREE.MeshStandardMaterial({ color: '#dfe5ea', roughness: 0.02, metalness: 1 })
      break
    case 'leaf':
      m = new THREE.MeshStandardMaterial({ color: '#3f7a43', roughness: 0.7, metalness: 0 })
      break
    case 'leaf2':
      m = new THREE.MeshStandardMaterial({ color: '#5a9a4e', roughness: 0.7, metalness: 0 })
      break
    case 'slab':
      m = new THREE.MeshStandardMaterial({ color: '#8d8a84', roughness: 0.93, metalness: 0 })
      break
    case 'soil':
      m = new THREE.MeshStandardMaterial({ color: '#3b2b20', roughness: 1, metalness: 0 })
      break
    // madeiras e pedra com textura real para pés, tampos e detalhes
    case 'wood':
    case 'woodWalnut':
      return keepFixed(slot, getThreeMaterial({ id: 'wood-walnut' }, 'world'))
    case 'woodOak':
      return keepFixed(slot, getThreeMaterial({ id: 'wood-oak' }, 'world'))
    case 'stone':
      return keepFixed(slot, getThreeMaterial({ id: 'marble-carrara' }, 'world'))
    case 'stoneDark':
      return keepFixed(slot, getThreeMaterial({ id: 'marble-marquina' }, 'world'))
    case 'linenShade':
      m = new THREE.MeshStandardMaterial({ color: '#efe3cc', emissive: new THREE.Color('#ffd59a'), emissiveIntensity: 0.55, roughness: 0.9, side: THREE.DoubleSide })
      break
    case 'paper':
      m = new THREE.MeshStandardMaterial({ color: '#ece6d8', roughness: 0.95 })
      break
    case 'ink':
      m = new THREE.MeshStandardMaterial({ color: '#8b9097', roughness: 0.55, metalness: 0.1 })
      break
    case 'leafA':
      m = new THREE.MeshStandardMaterial({ map: leafTexture('#34602f', 'rgba(176,205,128,0.75)', 3), roughness: 0.5, side: THREE.DoubleSide })
      break
    case 'leafB':
      m = new THREE.MeshStandardMaterial({ map: leafTexture('#47753a', 'rgba(198,220,150,0.7)', 11), roughness: 0.55, side: THREE.DoubleSide })
      break
    case 'art1':
    case 'art2':
    case 'art3':
      m = new THREE.MeshStandardMaterial({ map: artTexture(Number(slot.slice(3)) as 1 | 2 | 3), roughness: 0.82 })
      break
    case 'grille':
      m = new THREE.MeshStandardMaterial({ map: grilleTexture(), roughness: 0.95 })
      break
    case 'lemon':
      m = new THREE.MeshStandardMaterial({ color: '#e7c62f', roughness: 0.42 })
      break
    case 'apple':
      m = new THREE.MeshPhysicalMaterial({ color: '#9e2b24', roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.2 })
      break
    case 'tangerine':
      m = new THREE.MeshStandardMaterial({ color: '#dc7a1d', roughness: 0.48 })
      break
    case 'display':
      m = new THREE.MeshStandardMaterial({ color: '#0a1416', emissive: new THREE.Color('#9fdcec'), emissiveIntensity: 0.55, roughness: 0.2 })
      break
    case 'light':
      m = new THREE.MeshStandardMaterial({ color: '#fff4d6', emissive: new THREE.Color('#ffe9b0'), emissiveIntensity: 1.5, roughness: 0.4 })
      break
    case 'ceramic':
      m = new THREE.MeshPhysicalMaterial({ color: '#f6f6f3', roughness: 0.07, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.1 })
      break
    case 'brass':
      m = new THREE.MeshStandardMaterial({ color: '#c9a25e', roughness: 0.26, metalness: 1 })
      break
    case 'bedding':
      m = new THREE.MeshPhysicalMaterial({ color: '#eeebe5', roughness: 0.92, metalness: 0, sheen: 1, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.5 })
      break
    case 'inox':
      m = new THREE.MeshStandardMaterial({ color: '#cfd2d6', roughness: 0.34, metalness: 1 })
      break
    case 'sheer':
      m = new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.9, metalness: 0, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false })
      break
    case 'opal':
      m = new THREE.MeshStandardMaterial({ color: '#fbf6ea', emissive: new THREE.Color('#ffe8bd'), emissiveIntensity: 0.9, roughness: 0.35 })
      break
    case 'rubber':
      m = new THREE.MeshStandardMaterial({ color: '#232427', roughness: 0.85, metalness: 0 })
      break
    case 'blackmetal':
      m = new THREE.MeshStandardMaterial({ color: '#17181b', roughness: 0.42, metalness: 0.9 })
      break
    case 'foliage':
      m = new THREE.MeshStandardMaterial({ color: '#2f6b3a', roughness: 0.55, metalness: 0, side: THREE.DoubleSide })
      break
    case 'stem':
      m = new THREE.MeshStandardMaterial({ color: '#5d7b45', roughness: 0.75, metalness: 0 })
      break
    case 'flame':
      m = new THREE.MeshStandardMaterial({ color: '#2b2b2e', roughness: 0.4, metalness: 0.6 })
      break
    default:
      m = new THREE.MeshStandardMaterial({ color: '#cccccc' })
  }
  registerShiny(m)
  fixedCache.set(slot, m)
  return m
}

/** Libera todas as texturas e materiais (usado ao fechar o editor ou perder o contexto WebGL). */
export function disposeMaterialCaches() {
  texCache.forEach((t) => t.dispose())
  matCache.forEach((m) => m.dispose())
  fixedCache.forEach((m) => m.dispose())
  texCache.clear()
  matCache.clear()
  fixedCache.clear()
  mapCache.clear()
  reliefCache.clear()
  derivedCache.clear()
}

// ---- ambiente atual (usado por materiais com reflexo ajustado manualmente) ----
let currentEnv: THREE.Texture | null = null
export function setEnvForCustom(t: THREE.Texture | null) {
  currentEnv = t
}
export const getCurrentEnv = () => currentEnv
