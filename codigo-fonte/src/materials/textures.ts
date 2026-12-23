import * as THREE from 'three'
import { registerShiny } from '../render/realReflect'
import type { MaterialDef } from './library'
import { getMaterialDef } from './library'
import type { MatRef } from '../types'
import { drawBoucle, drawFluted, drawMarbleHQ, drawRattan, drawTerrazzo, drawVeneer } from './hqTextures'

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

function mk(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = c.height = SIZE
  return [c, c.getContext('2d')!]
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

function drawMarble(ctx: CanvasRenderingContext2D, pal: string[], r: () => number) {
  ctx.fillStyle = pal[0]
  ctx.fillRect(0, 0, SIZE, SIZE)
  // nuvens suaves
  for (let i = 0; i < 40; i++) {
    const g = ctx.createRadialGradient(r() * SIZE, r() * SIZE, 0, r() * SIZE, r() * SIZE, 40 + r() * 120)
    g.addColorStop(0, `rgba(180,180,185,${0.05 + r() * 0.08})`)
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, SIZE, SIZE)
  }
  // veios (caminhada aleatória, repetida nas bordas para a textura emendar)
  for (let i = 0; i < 9; i++) {
    let x = r() * SIZE
    let y = r() * SIZE
    let ang = r() * Math.PI * 2
    const col = pal[1 + (i % (pal.length - 1))]
    ctx.strokeStyle = col
    ctx.globalAlpha = 0.25 + r() * 0.5
    ctx.lineWidth = 0.6 + r() * 2.2
    for (const [ox, oy] of [[0, 0], [SIZE, 0], [-SIZE, 0], [0, SIZE], [0, -SIZE]] as const) {
      let px = x + ox
      let py = y + oy
      let a = ang
      ctx.beginPath()
      ctx.moveTo(px, py)
      const rr = rng(i * 99 + 7)
      for (let s = 0; s < 40; s++) {
        a += (rr() - 0.5) * 0.9
        px += Math.cos(a) * 14
        py += Math.sin(a) * 14
        ctx.lineTo(px, py)
      }
      ctx.stroke()
    }
    void x
    void y
  }
  ctx.globalAlpha = 1
}

function drawGranite(ctx: CanvasRenderingContext2D, pal: string[], r: () => number) {
  ctx.fillStyle = pal[0]
  ctx.fillRect(0, 0, SIZE, SIZE)
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = pal[1 + Math.floor(r() * (pal.length - 1))]
    ctx.globalAlpha = 0.25 + r() * 0.6
    const s = 0.8 + r() * 2.4
    ctx.fillRect(r() * SIZE, r() * SIZE, s, s)
  }
  ctx.globalAlpha = 1
}

function drawTile(ctx: CanvasRenderingContext2D, pal: string[], r: () => number) {
  ctx.fillStyle = pal[Math.floor(r() * pal.length)]
  ctx.fillRect(0, 0, SIZE, SIZE)
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.05})`
    ctx.fillRect(r() * SIZE, r() * SIZE, 2 + r() * 8, 2 + r() * 8)
  }
  // rejunte
  ctx.strokeStyle = 'rgba(40,40,40,0.55)'
  ctx.lineWidth = 3
  ctx.strokeRect(0, 0, SIZE, SIZE)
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

function drawStripes(ctx: CanvasRenderingContext2D, pal: string[], _r: () => number) {
  ctx.fillStyle = pal[0]
  ctx.fillRect(0, 0, SIZE, SIZE)
  const n = 8
  const w = SIZE / n
  for (let i = 0; i < n; i += 2) {
    ctx.fillStyle = pal[1]
    ctx.fillRect(i * w, 0, w * 0.55, SIZE)
    ctx.fillStyle = pal[2]
    ctx.fillRect(i * w + w * 0.55, 0, w * 0.1, SIZE)
  }
}

function drawDamask(ctx: CanvasRenderingContext2D, pal: string[], _r: () => number) {
  ctx.fillStyle = pal[0]
  ctx.fillRect(0, 0, SIZE, SIZE)
  const motif = (cx: number, cy: number) => {
    ctx.fillStyle = pal[1]
    ctx.beginPath()
    ctx.moveTo(cx, cy - 56)
    ctx.bezierCurveTo(cx + 40, cy - 30, cx + 40, cy + 30, cx, cy + 56)
    ctx.bezierCurveTo(cx - 40, cy + 30, cx - 40, cy - 30, cx, cy - 56)
    ctx.fill()
    ctx.fillStyle = pal[2]
    ctx.beginPath()
    ctx.arc(cx, cy, 11, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = pal[1]
    ctx.fillRect(cx - 30, cy - 2, 60, 4)
  }
  motif(SIZE * 0.25, SIZE * 0.25)
  motif(SIZE * 0.75, SIZE * 0.75)
  motif(SIZE * 0.75, SIZE * 0.25 - 0)
  motif(SIZE * 0.25, SIZE * 0.75)
}

function drawChevron(ctx: CanvasRenderingContext2D, pal: string[], _r: () => number) {
  ctx.fillStyle = pal[0]
  ctx.fillRect(0, 0, SIZE, SIZE)
  const h = SIZE / 8
  ctx.lineWidth = h * 0.35
  for (let i = -1; i < 9; i++) {
    ctx.strokeStyle = i % 2 ? pal[1] : pal[2]
    ctx.beginPath()
    ctx.moveTo(0, i * h + h)
    ctx.lineTo(SIZE / 2, i * h)
    ctx.lineTo(SIZE, i * h + h)
    ctx.stroke()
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

function paintTexture(def: MaterialDef): HTMLCanvasElement {
  const [c, ctx] = mk()
  const r = rng(hash(def.id))
  const pal = def.palette ?? ['#cccccc', '#aaaaaa', '#eeeeee']
  switch (def.tex) {
    case 'wood':
      drawVeneer(ctx, pal, r, SIZE)
      break
    case 'plank':
      drawWood(ctx, pal, r, true)
      break
    case 'marble':
      drawMarbleHQ(ctx, pal, r, SIZE)
      break
    case 'terrazzo':
      drawTerrazzo(ctx, pal, r, SIZE)
      break
    case 'boucle':
      drawBoucle(ctx, pal, r, SIZE)
      break
    case 'rattan':
      drawRattan(ctx, pal, r, SIZE)
      break
    case 'fluted':
      drawFluted(ctx, pal, r, SIZE)
      break
    case 'granite':
      drawGranite(ctx, pal, r)
      break
    case 'tile':
      drawTile(ctx, pal, r)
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
      drawStripes(ctx, pal, r)
      break
    case 'damask':
      drawDamask(ctx, pal, r)
      break
    case 'chevron':
      drawChevron(ctx, pal, r)
      break
    case 'ceiling':
      drawCeiling(ctx, pal, r)
      break
    default:
      break
  }
  return c
}

// texturas com relevo (bump derivado da própria textura)
const BUMPY = new Set(['terrazzo', 'boucle', 'rattan', 'fluted', 'tile', 'brick', 'concrete', 'burnt', 'leather', 'linen', 'wood', 'plank', 'granite', 'ripple', 'damask', 'ceiling'])

// ---------- caches ----------
const texCache = new Map<string, THREE.CanvasTexture>()
const matCache = new Map<string, THREE.Material>()
let maxAniso = 4

export function setMaxAnisotropy(n: number) {
  maxAniso = Math.min(8, Math.max(1, n))
}

/** space "world": UVs em metros (paredes/pisos). "object": UV 0..1 por face (móveis). */
function getTexture(def: MaterialDef, space: 'world' | 'object'): THREE.CanvasTexture | null {
  if (def.tex === 'none') return null
  const key = `${def.id}|${space}`
  let t = texCache.get(key)
  if (!t) {
    t = new THREE.CanvasTexture(paintTexture(def))
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = maxAniso
    if (space === 'world') t.repeat.set(1 / def.tile, 1 / def.tile)
    else t.repeat.set(def.tex === 'wood' || def.tex === 'plank' ? 1 : 1.5, def.tex === 'wood' || def.tex === 'plank' ? 1 : 1.5)
    texCache.set(key, t)
  }
  return t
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
  extra?: { side?: THREE.Side },
): THREE.Material {
  const def = getMaterialDef(ref.id)
  const side = extra?.side ?? THREE.FrontSide
  const key = `${ref.id}|${ref.color ?? ''}|${ref.roughness ?? ''}|${ref.metalness ?? ''}|${ref.scale ?? ''}|${ref.rot ?? ''}|${ref.opacity ?? ''}|${ref.normal ?? ''}|${ref.ao ?? ''}|${ref.refl ?? ''}|${ref.bump ?? ''}|${space}|${side}`
  let m = matCache.get(key)
  if (m) return m
  const color = new THREE.Color(ref.color ?? def.color)
  const base = getTexture(def, space)
  let tex: THREE.Texture | null = base
  if (base && ((ref.scale && ref.scale !== 1) || ref.rot)) {
    tex = base.clone()
    tex.needsUpdate = true
    const k = 1 / (ref.scale && ref.scale > 0 ? ref.scale : 1)
    tex.repeat.set(base.repeat.x * k, base.repeat.y * k)
    tex.center.set(0.5, 0.5)
    tex.rotation = ((ref.rot ?? 0) * Math.PI) / 180
  }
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
  } else {
    const bumpy = !!base && BUMPY.has(def.tex)
    const nStr = ref.normal ?? (def.tex === 'leather' || def.tex === 'linen' ? 0.7 : 0.9)
    const aoStr = ref.ao ?? (AO_DEFAULT.has(def.tex) ? 0.6 : 0)
    const coat = ref.refl ?? def.clearcoat ?? (def.roughness <= 0.2 && ['Mármore', 'Porcelanato', 'Quartzo', 'Granito'].includes(def.category) ? 0.6 : 0)
    const sheen = def.sheen ?? 0
    const P: THREE.MeshPhysicalMaterialParameters = {
      color,
      map: tex,
      roughness: ref.roughness ?? def.roughness,
      metalness: ref.metalness ?? def.metalness,
      side,
      transparent: opacity < 0.999,
      opacity,
      depthWrite: opacity >= 0.999,
    }
    if (bumpy && tex && base) {
      if (nStr > 0) {
        P.normalMap = follow(derivedMap(def, base, 'normal'), tex)
        P.normalScale = new THREE.Vector2(nStr, nStr)
      }
      if (aoStr > 0) {
        P.aoMap = follow(derivedMap(def, base, 'ao'), tex)
        P.aoMapIntensity = aoStr
      }
      if ((ref.bump ?? 0) > 0) {
        P.bumpMap = tex
        P.bumpScale = ref.bump! * 0.6
      }
    }
    if (coat > 0 || sheen > 0) {
      m = new THREE.MeshPhysicalMaterial({ ...P, clearcoat: coat, clearcoatRoughness: Math.min(0.3, 0.03 + (ref.roughness ?? def.roughness) * 0.4), sheen, sheenRoughness: 0.5, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.4) })
    } else m = new THREE.MeshStandardMaterial(P)
  }
  registerShiny(m)
  matCache.set(key, m)
  return m
}

/** Aplica o tipo de vidro ao material compartilhado (janelas e móveis). Sem refração real: tonalidade, opacidade e reflexo. */
export function setGlassType(t: 'clear' | 'smoke' | 'reflective' | 'frosted') {
  const g = getFixedMaterial('glass') as THREE.MeshPhysicalMaterial
  const P = { clear: ['#cfe9ef', 0.22, 0.03, 0, 1.6], smoke: ['#3a4047', 0.55, 0.04, 0, 1.4], reflective: ['#9fb7c4', 0.4, 0.02, 0.6, 2.6], frosted: ['#e8f1f3', 0.6, 0.55, 0, 1.0] }[t] as [string, number, number, number, number]
  g.color.set(P[0])
  g.opacity = P[1]
  g.roughness = P[2]
  g.metalness = P[3]
  g.envMapIntensity = P[4]
}

/** Materiais fixos para peças auxiliares (puxadores, telas, vidros...). */
const fixedCache = new Map<string, THREE.Material>()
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
        color: '#cfe9ef',
        roughness: 0.03,
        metalness: 0,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        side: THREE.DoubleSide,
        envMapIntensity: 1.6,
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
    case 'soil':
      m = new THREE.MeshStandardMaterial({ color: '#3b2b20', roughness: 1, metalness: 0 })
      break
    case 'wood':
      m = new THREE.MeshStandardMaterial({ color: '#8a6a47', roughness: 0.6, metalness: 0 })
      break
    case 'light':
      m = new THREE.MeshStandardMaterial({ color: '#fff4d6', emissive: new THREE.Color('#ffe9b0'), emissiveIntensity: 2.2, roughness: 0.4 })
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
}

// ---- ambiente atual (usado por materiais com reflexo ajustado manualmente) ----
let currentEnv: THREE.Texture | null = null
export function setEnvForCustom(t: THREE.Texture | null) {
  currentEnv = t
}
export const getCurrentEnv = () => currentEnv
