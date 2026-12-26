// Decoração: plantas com folhas de verdade, quadros com telas, tapetes com borda sem sobreposição,
// cortinas com pregas, vasos, livros, objetos e eletrônicos de mesa.
import * as THREE from 'three'
import type { Builder, Slot } from '../builders'
import { M, addHole, leafGeometry, prng, rrect, type V3 } from './kit'
import { leaf } from './r-common'

/** Folha que aponta para fora na direção `a` (planta vista de cima) e cai nas pontas. */
function outLeaf(m: M, at: V3, a: number, pitch: number, len: number, wid: number, slot: Slot, roll = 0) {
  leaf(m, at, Math.atan2(-Math.cos(a), -Math.sin(a)), -pitch, len, wid, { slot, roll, nu: 8, nv: 14 })
}

function pot(m: M, slot: Slot, rTop: number, rBottom: number, hg: number) {
  m.lathe(slot, [[0, 0], [rBottom * 0.95, 0], [rBottom, 0.008], [rTop * 0.98, hg - 0.012], [rTop, hg - 0.004], [rTop * 0.97, hg], [rTop * 0.9, hg - 0.004], [rTop * 0.88, hg * 0.86], [0, hg * 0.86]], 0, 0, 0, { seg: 56 })
  m.cyl('soil', rTop * 0.89, rTop * 0.89, 0.006, 0, hg * 0.87, 0, { seg: 32 })
}

function fiddle(m: M, w: number, h: number) {
  const ph = h * 0.2
  pot(m, 'main', w * 0.3, w * 0.22, ph)
  const r = prng(31)
  const trunk: V3[] = [[0, ph * 0.85, 0], [w * 0.035, h * 0.4, -w * 0.02], [-w * 0.02, h * 0.62, w * 0.03], [w * 0.01, h * 0.86, 0]]
  for (let i = 0; i < trunk.length - 1; i++) m.strut('woodOak', trunk[i], trunk[i + 1], 0.017 - i * 0.004, 0.013 - i * 0.004, { seg: 12 })
  const along = (y: number): [number, number] => {
    for (let i = 0; i < trunk.length - 1; i++) {
      const p = trunk[i]
      const q = trunk[i + 1]
      if (y <= q[1]) {
        const t = (y - p[1]) / (q[1] - p[1])
        return [p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t]
      }
    }
    const last = trunk[trunk.length - 1]
    return [last[0], last[2]]
  }
  const n = 36
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1)
    const y = h * (0.36 + 0.53 * f) + (r() - 0.5) * 0.03
    const a = i * 2.39996 + r() * 0.3
    const [tx, tz] = along(y)
    const reach = 0.025 + r() * 0.035 * (1 - f * 0.6)
    const at: V3 = [tx + Math.cos(a) * reach, y + 0.02, tz + Math.sin(a) * reach]
    m.strut('stem', [tx, y, tz], at, 0.0035, 0.0025, { seg: 6 })
    const len = w * (0.3 + r() * 0.12) * (f > 0.92 ? 0.7 : 1)
    outLeaf(m, at, a, f > 0.9 ? 0.25 + r() * 0.3 : 0.75 + r() * 0.55, len, len * 0.74, i % 3 ? 'leafA' : 'leafB', (r() - 0.5) * 0.5)
  }
}

function palm(m: M, w: number, h: number) {
  const ph = h * 0.19
  pot(m, 'main', w * 0.22, w * 0.165, ph)
  const r = prng(77)
  const up = new THREE.Vector3(0, 1, 0)
  const canes: [number, number, number][] = [[-0.05, 0.02, h * 0.5], [0.045, 0.035, h * 0.62], [0.005, -0.05, h * 0.74]]
  canes.forEach(([cx, cz, top], c) => {
    m.strut('stem', [cx * 0.6, ph * 0.85, cz * 0.6], [cx, top, cz], 0.014, 0.009, { seg: 10 })
    for (let k = 0; k < 5; k++) {
      const a = c * 2.1 + k * 1.2566 + r() * 0.5
      const reach = w * (0.24 + r() * 0.12)
      const rise = h * (0.1 + r() * 0.11)
      const d = [Math.cos(a), Math.sin(a)]
      const pts = [
        new THREE.Vector3(cx, top, cz),
        new THREE.Vector3(cx + d[0] * reach * 0.3, top + rise * 0.82, cz + d[1] * reach * 0.3),
        new THREE.Vector3(cx + d[0] * reach * 0.68, top + rise, cz + d[1] * reach * 0.68),
        new THREE.Vector3(cx + d[0] * reach, top + rise * 0.55, cz + d[1] * reach),
      ]
      const curve = new THREE.CatmullRomCurve3(pts)
      m.tube('stem', pts.map((p) => [p.x, p.y, p.z] as V3), 0.0035, { seg: 6 })
      const n = 11
      for (let i = 1; i <= n; i++) {
        const t = 0.18 + (0.82 * i) / (n + 0.4)
        const q = curve.getPoint(t)
        const tan = curve.getTangent(t)
        const side = new THREE.Vector3().crossVectors(tan, up).normalize()
        for (const s of [-1, 1]) {
          const dir = side.clone().multiplyScalar(s * 0.85).addScaledVector(tan, 0.6).addScaledVector(up, -0.18).normalize()
          const nz = up.clone().addScaledVector(dir, -up.dot(dir)).normalize()
          const nx = new THREE.Vector3().crossVectors(dir, nz)
          const len = w * (0.1 + 0.13 * Math.sin(Math.PI * Math.min(0.92, t)))
          const g = leafGeometry(len, len * 0.16, 0, 4, 8)
          g.applyMatrix4(new THREE.Matrix4().makeBasis(nx, dir, nz))
          g.translate(q.x, q.y, q.z)
          m.raw(k % 2 ? 'leafA' : 'leafB', g)
        }
      }
    }
  })
}

function smallPlant(m: M, w: number, h: number) {
  const ph = h * 0.36
  pot(m, 'main', w * 0.34, w * 0.25, ph)
  const r = prng(9)
  const n = 30
  for (let i = 0; i < n; i++) {
    const f = i / n
    const a = i * 2.39996
    const y = ph * 0.9 + (h - ph) * 0.55 * (1 - f) * r()
    const at: V3 = [Math.cos(a) * w * 0.1 * f, y, Math.sin(a) * w * 0.1 * f]
    m.strut('stem', [0, ph * 0.86, 0], at, 0.0025, 0.0016, { seg: 5 })
    const len = (h - ph) * (0.32 + r() * 0.22)
    outLeaf(m, at, a, 0.2 + f * 1.1, len, len * 0.6, i % 3 ? 'leafA' : 'leafB', (r() - 0.5) * 0.6)
  }
}

function succulent(m: M, w: number, h: number) {
  const ph = h * 0.48
  pot(m, 'main', w * 0.42, w * 0.3, ph)
  const rings: [number, number, number, number][] = [[9, 1.25, w * 0.4, 0], [8, 0.82, w * 0.34, 0.35], [6, 0.45, w * 0.27, 0.1], [3, 0.14, w * 0.19, 0.6]]
  for (const [n, pitch, len, off] of rings) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + off
      const yaw = Math.atan2(Math.cos(a), Math.sin(a))
      m.lathe('foliage', [[0, 0], [len * 0.16, len * 0.18], [len * 0.2, len * 0.45], [len * 0.12, len * 0.76], [0, len]], Math.cos(a) * 0.006, ph * 0.9, Math.sin(a) * 0.006, { seg: 14, sz: 0.5, rot: [pitch, yaw, 0] })
    }
  }
}

const plant: Builder = (w, h, _d, o) => {
  const m = new M()
  const variant = (o.variant as string) ?? 'fiddle'
  if (variant === 'palm') palm(m, w, h)
  else if (variant === 'small') smallPlant(m, w, h)
  else if (variant === 'succulent') succulent(m, w, h)
  else fiddle(m, w, h)
  return m.list
}

const painting: Builder = (w, h, d, o) => {
  const m = new M()
  const f = 0.022
  for (const [bw, bh, x, y] of [[w, f, 0, h - f], [w, f, 0, 0], [f, h - 2 * f, -w / 2 + f / 2, f], [f, h - 2 * f, w / 2 - f / 2, f]] as [number, number, number, number][]) m.box('main', bw, bh, d, x, y, 0, { r: 0.003 })
  m.box('paper', w - 2 * f + 0.004, h - 2 * f + 0.004, 0.008, 0, f - 0.002, -d / 2 + 0.008, { r: 0.0005 })
  const mat = Math.min(w, h) * 0.09
  const g = new THREE.PlaneGeometry(w - 2 * f - 2 * mat, h - 2 * f - 2 * mat)
  g.translate(0, h / 2, -d / 2 + 0.0135)
  const art = (o.art as string) ?? (w > h ? 'art2' : 'art1')
  m.raw((['art1', 'art2', 'art3'].includes(art) ? art : 'art1') as Slot, g)
  return m.list
}

/** Retângulo com moldura: borda (accent) e miolo (main) lado a lado, sem faces sobrepostas. */
function framedRug(m: M, w: number, d: number, h: number, border: number, inner: Slot, outer: Slot) {
  const ring = rrect(w, d, 0.015)
  addHole(ring, w - 2 * border, d - 2 * border, 0.006, 0, 0)
  m.plan(outer, ring, h, 0, 0, 0, { bevel: h * 0.3 })
  m.plan(inner, rrect(w - 2 * border, d - 2 * border, 0.006), h, 0, 0, 0)
}

const rug: Builder = (w, h, d, o) => {
  const m = new M()
  if (o.round) {
    const R = w / 2
    const b = 0.07
    const ring = new THREE.Shape()
    ring.absarc(0, 0, R, 0, Math.PI * 2, false)
    const hole = new THREE.Path()
    hole.absarc(0, 0, R - b, 0, Math.PI * 2, true)
    ring.holes.push(hole)
    m.plan('accent', ring, h, 0, 0, 0, { bevel: h * 0.3 })
    const inner = new THREE.Shape()
    inner.absarc(0, 0, R - b, 0, Math.PI * 2, false)
    m.plan('main', inner, h, 0, 0, 0)
  } else framedRug(m, w, d, h, Math.min(0.09, Math.min(w, d) * 0.1), 'main', 'accent')
  return m.list
}

const rugRunner: Builder = (w, h, d) => {
  const m = new M()
  framedRug(m, w, d, h, 0.06, 'main', 'accent')
  const n = Math.max(3, Math.round(d / 0.45))
  for (let i = 0; i < n; i++) {
    const z = -d / 2 + 0.22 + ((d - 0.44) / Math.max(1, n - 1)) * i
    m.box('accent', w - 0.24, 0.0022, 0.045, 0, h - 0.001, z, { r: 0.0008 })
    for (const s of [-1, 1]) m.box('accent', w - 0.3, 0.0022, 0.008, 0, h - 0.001, z + s * 0.042, { r: 0.0008 })
  }
  return m.list
}

const rugCheck: Builder = (w, h, d, o) => {
  const m = new M()
  const nx = Number(o.nx ?? 6)
  const nz = Number(o.nz ?? 4)
  const cw = w / nx
  const cd = d / nz
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) m.box((i + j) % 2 ? 'accent' : 'main', cw, h, cd, -w / 2 + cw * (i + 0.5), 0, -d / 2 + cd * (j + 0.5), { r: 0.0015 })
  return m.list
}

const rugFringe: Builder = (w, h, d) => {
  const m = new M()
  framedRug(m, w, d, h, Math.min(w, d) * 0.2, 'accent', 'main')
  const r = prng(4)
  const n = Math.round(w / 0.018)
  for (let i = 0; i < n; i++)
    for (const s of [-1, 1]) {
      const x = -w / 2 + (w / n) * (i + 0.5)
      m.strut('bedding', [x, h * 0.55, s * (d / 2 - 0.004)], [x + (r() - 0.5) * 0.014, 0.0022, s * (d / 2 + 0.05 + r() * 0.015)], 0.0025, 0.0018, { seg: 5 })
    }
  return m.list
}

const doormat: Builder = (w, h, d) => {
  const m = new M()
  const ring = rrect(w, d, 0.025)
  addHole(ring, w - 0.07, d - 0.07, 0.012, 0, 0)
  m.plan('rubber', ring, h, 0, 0, 0, { bevel: h * 0.35 })
  m.plan('accent', rrect(w - 0.07, d - 0.07, 0.012), h * 0.9, 0, 0, 0)
  const n = Math.round((d - 0.12) / 0.045)
  for (let i = 0; i < n; i++) m.box('main', w - 0.13, h * 0.25, 0.012, 0, h * 0.8, -(d - 0.12) / 2 + ((d - 0.12) / Math.max(1, n - 1)) * i, { r: 0.0015 })
  return m.list
}

const threshold: Builder = (w, h, d) => {
  const m = new M()
  m.box('main', w, h, d, 0, 0, 0, { r: h * 0.45 })
  for (const z of [-0.025, 0, 0.025]) m.box('dark', w - 0.03, 0.001, 0.004, 0, h - 0.0005, z, { r: 0.0003 })
  return m.list
}

const platform: Builder = (w, h, d) => {
  const m = new M()
  m.box('dark', w - 0.05, h - 0.022, d - 0.05, 0, 0, 0, { r: 0.002 })
  const n = Math.max(2, Math.round(d / 0.15))
  for (let i = 0; i < n; i++) m.box('main', w, 0.022, d / n - 0.003, 0, h - 0.022, -d / 2 + (d / n) * (i + 0.5), { r: 0.003, grain: 'x' })
  return m.list
}

const step: Builder = (w, h, d) => {
  const m = new M()
  m.box('main', w, h - 0.02, d - 0.02, 0, 0, -0.01, { r: 0.003 })
  m.box('main', w, 0.02, d, 0, h - 0.02, 0, { r: 0.006 })
  m.box('accent', w + 0.004, 0.016, 0.012, 0, h - 0.017, d / 2, { r: 0.003 })
  return m.list
}

const curtain: Builder = (w, h, d) => {
  const m = new M()
  const y = h - 0.035
  m.cyl('blackmetal', 0.011, 0.011, w + 0.14, 0, y, 0, { rot: [0, 0, Math.PI / 2], seg: 16 })
  for (const s of [-1, 1]) {
    m.sph('blackmetal', 0.022, 0.022, 0.022, s * (w / 2 + 0.085), y, 0, { seg: 20 })
    m.cyl('blackmetal', 0.007, 0.007, d / 2, s * (w / 2 + 0.035), y, -d / 4, { rot: [Math.PI / 2, 0, 0], seg: 10 })
    m.box('blackmetal', 0.045, 0.06, 0.008, s * (w / 2 + 0.035), y - 0.03, -d / 2 + 0.004, { r: 0.002 })
  }
  const pw = w / 2 - 0.012
  const folds = Math.max(3, Math.round(pw / 0.15))
  for (const s of [-1, 1]) {
    const x = s * (pw / 2 + 0.012)
    m.wave('main', pw, h - 0.085, folds, Math.min(0.042, d * 0.42), x, 0.022, 0, { taper: -0.2, thick: 0.004 })
    for (let i = 0; i <= folds; i++) m.torus('blackmetal', 0.017, 0.0028, x - pw / 2 + (pw / folds) * i, y - 0.004, 0, { rot: [0, Math.PI / 2, 0], seg: 20 })
  }
  return m.list
}

const vase: Builder = (w, h) => {
  const m = new M()
  const R = w / 2
  const r = prng(Math.round(h * 100))
  if (h > 0.4) {
    m.lathe('main', [[0, 0], [R * 0.56, 0], [R * 0.66, h * 0.02], [R * 0.98, h * 0.26], [R, h * 0.4], [R * 0.84, h * 0.6], [R * 0.4, h * 0.78], [R * 0.3, h * 0.86], [R * 0.36, h * 0.98], [R * 0.4, h], [R * 0.33, h], [R * 0.24, h * 0.9], [0, h * 0.9]], 0, 0, 0, { seg: 64 })
    // capim-dos-pampas seco
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + r()
      const reach = R * (0.35 + r() * 1.1)
      const top: V3 = [Math.cos(a) * reach, h * (1.45 + r() * 0.55), Math.sin(a) * reach]
      const mid: V3 = [top[0] * 0.35, h * 1.1, top[2] * 0.35]
      m.tube('woodOak', [[0, h * 0.8, 0], mid, top], 0.0022, { seg: 5 })
      const dir = new THREE.Vector3(top[0] - mid[0], top[1] - mid[1], top[2] - mid[2]).normalize()
      for (let k = 0; k < 26; k++) {
        const t = r() * 0.19
        const base: V3 = [top[0] - dir.x * t, top[1] - dir.y * t, top[2] - dir.z * t]
        const ang = r() * Math.PI * 2
        const sp = 0.008 + r() * 0.02
        m.strut('paper', base, [base[0] + Math.cos(ang) * sp + dir.x * 0.045, base[1] + dir.y * 0.04 + r() * 0.014, base[2] + Math.sin(ang) * sp + dir.z * 0.045], 0.0032, 0.0007, { seg: 4 })
      }
    }
  } else {
    m.lathe('main', [[0, 0], [R * 0.5, 0], [R * 0.62, h * 0.03], [R * 0.96, h * 0.3], [R, h * 0.48], [R * 0.86, h * 0.72], [R * 0.45, h * 0.88], [R * 0.34, h * 0.92], [R * 0.4, h], [R * 0.33, h], [R * 0.27, h * 0.92], [0, h * 0.9]], 0, 0, 0, { seg: 64 })
    // ramos de oliveira
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + 0.4
      const top: V3 = [Math.cos(a) * R * (0.6 + r() * 0.5), h * (1.5 + r() * 0.5), Math.sin(a) * R * (0.6 + r() * 0.5)]
      const mid: V3 = [top[0] * 0.3, h * 1.15, top[2] * 0.3]
      const pts: V3[] = [[0, h * 0.85, 0], mid, top]
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
      m.tube('woodOak', pts, 0.0022, { seg: 5 })
      for (let k = 0; k < 14; k++) {
        const q = curve.getPoint(0.3 + (k / 14) * 0.7)
        leaf(m, [q.x, q.y, q.z], k * 2.4 + i, 0.5 + r() * 0.8, 0.045 + r() * 0.015, 0.014, { slot: k % 2 ? 'leafA' : 'leafB', nu: 4, nv: 6 })
      }
    }
  }
  return m.list
}

const books: Builder = (w, h, d, o) => {
  const m = new M()
  const hs = [h * 0.38, h * 0.34, h * 0.28]
  const covers: Slot[] = ['accent', 'main', 'foliage']
  const dims: [number, number, number, number][] = [[w, d, 0, 0], [w * 0.9, d * 0.93, 0.09, 0.008], [w * 0.78, d * 0.86, -0.14, -0.006]]
  let y = 0
  for (let i = 0; i < 3; i++) {
    const [bw, bd, ang, dx] = dims[i]
    const bh = hs[i]
    const t = 0.0045
    const at = (ox: number): [number, number] => [dx + ox * Math.cos(ang), -ox * Math.sin(ang)]
    const part = (slot: Slot, sx: number, sy: number, sz: number, ox: number, yb: number, r = 0.0012) => {
      const [x, z] = at(ox)
      m.box(slot, sx, sy, sz, x, yb + sy / 2, z, { r, rot: [0, ang, 0] })
    }
    part(covers[i], bw, t, bd, 0, y)
    part(covers[i], bw, t, bd, 0, y + bh - t)
    part(covers[i], t * 1.4, bh - 2 * t, bd, -bw / 2 + t * 0.7, y + t, 0.002)
    part('paper', bw - 0.011, bh - 2 * t, bd - 0.008, 0.0015, y + t, 0.001)
    part('brass', 0.0008, bh * 0.14, bd * 0.6, -bw / 2 - 0.0003, y + bh * 0.43, 0.0002)
    y += bh
  }
  void o
  return m.list
}

const sculpture: Builder = (w, h) => {
  const m = new M()
  const k = w / 0.22
  m.box('main', w * 0.58, h * 0.14, w * 0.58, 0, 0, 0, { r: 0.004 })
  m.cyl('accent', 0.006, 0.006, h * 0.22, 0, h * 0.14, 0, { seg: 16 })
  const g = new THREE.TorusKnotGeometry(0.062 * k, 0.015 * k, 180, 20, 2, 3)
  g.rotateX(0.35)
  g.rotateY(0.5)
  g.computeBoundingBox()
  const bb = g.boundingBox!
  g.translate(0, h * 0.34 - bb.min.y, 0)
  m.geo('accent', g)
  return m.list
}

const bowl: Builder = (w, h) => {
  const m = new M()
  const R = w / 2
  m.lathe('main', [[0, 0], [R * 0.4, 0], [R * 0.46, h * 0.06], [R * 0.8, h * 0.45], [R, h * 0.96], [R * 0.985, h], [R * 0.95, h * 0.98], [R * 0.76, h * 0.52], [R * 0.45, h * 0.24], [0, h * 0.2]], 0, 0, 0, { seg: 72 })
  const fr = Math.min(0.038, R * 0.27)
  const fruit: [Slot, number, number, number][] = [['apple', -0.45, 0.1, 0], ['tangerine', 0.42, 0.22, 0], ['apple', 0.1, -0.45, 0], ['lemon', -0.12, 0.46, 0], ['tangerine', 0.02, 0.0, 1]]
  for (const [slot, fx, fz, top] of fruit) {
    const y = h * 0.24 + fr + top * fr * 1.35
    const x = fx * R
    const z = fz * R
    m.sph(slot, slot === 'lemon' ? fr * 1.22 : fr, fr * (slot === 'tangerine' ? 0.86 : 0.95), fr, x, y, z, { seg: 32 })
    if (slot !== 'lemon') m.cyl('stem', 0.0016, 0.0022, 0.012, x, y + fr * 0.82, z, { seg: 6 })
  }
  return m.list
}

const clock: Builder = (w) => {
  const m = new M()
  const R = w / 2
  const cy = R
  m.cyl('main', R - 0.01, R - 0.01, 0.022, 0, cy, -0.008, { rot: [Math.PI / 2, 0, 0], seg: 80 })
  m.torus('main', R - 0.012, 0.012, 0, cy, 0.004, { rot: [0, 0, 0], seg: 80 })
  m.cyl('paper', R - 0.018, R - 0.018, 0.003, 0, cy, 0.0045, { rot: [Math.PI / 2, 0, 0], seg: 80 })
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    const big = i % 3 === 0
    const len = big ? 0.03 : 0.018
    const rr = R - 0.028 - len / 2
    m.box('dark', big ? 0.008 : 0.004, len, 0.0015, Math.sin(a) * rr, cy + Math.cos(a) * rr, 0.0067, { r: 0.0004, rot: [0, 0, -a] })
  }
  const hand = (a: number, len: number, wd: number, z: number, slot: Slot) => m.box(slot, wd, len, 0.002, (Math.sin(a) * len) / 2.6, cy + (Math.cos(a) * len) / 2.6, z, { r: 0.0008, rot: [0, 0, -a] })
  hand((10 / 12) * Math.PI * 2 + 0.08, R * 0.52, 0.01, 0.0095, 'dark')
  hand((10 / 60) * Math.PI * 2, R * 0.76, 0.0065, 0.0122, 'dark')
  hand((35 / 60) * Math.PI * 2, R * 0.82, 0.002, 0.0145, 'brass')
  m.cyl('brass', 0.011, 0.011, 0.01, 0, cy, 0.012, { rot: [Math.PI / 2, 0, 0], seg: 24 })
  return m.list
}

function cup(m: M, x: number, y: number, z: number, r: number, coffee = false) {
  m.lathe('ceramic', [[0, 0], [r * 0.62, 0], [r * 0.82, r * 0.25], [r, r * 1.5], [r * 0.94, r * 1.5], [r * 0.76, r * 0.3], [0, r * 0.26]], x, y, z, { seg: 32 })
  if (coffee) m.cyl('woodWalnut', r * 0.9, r * 0.88, 0.003, x, y + r * 1.12, z, { seg: 24 })
  m.torus('ceramic', r * 0.42, r * 0.11, x + r * 1.12, y + r * 0.82, z, { rot: [0, 0, 0], seg: 24 })
}

const coffeeMaker: Builder = (w, h, d) => {
  const m = new M()
  const zb = -d / 2
  // bandeja coletora com grade
  m.box('inox', w, 0.045, d, 0, 0.004, 0, { r: 0.01 })
  for (const s of [-1, 1]) for (const t of [-1, 1]) m.cyl('rubber', 0.012, 0.012, 0.004, s * (w / 2 - 0.025), 0, t * (d / 2 - 0.025), { seg: 16 })
  for (let i = 0; i < 9; i++) m.box('dark', 0.006, 0.0012, d * 0.42, -w * 0.32 + i * w * 0.08, 0.0488, d * 0.22, { r: 0.0003 })
  // torre e cabeçote
  m.box('main', w, h - 0.16, d * 0.42, 0, 0.049, zb + d * 0.21, { r: 0.018 })
  m.box('main', w, 0.11, d * 0.9, 0, h - 0.115, zb + d * 0.45, { r: 0.022 })
  m.box('inox', w - 0.03, 0.075, 0.006, 0, h - 0.098, zb + d * 0.9 + 0.001, { r: 0.002 })
  for (let i = -1; i <= 1; i++) m.cyl('chrome', 0.012, 0.012, 0.012, i * 0.05, h - 0.06, zb + d * 0.9 + 0.008, { rot: [Math.PI / 2, 0, 0], seg: 20 })
  // grupo, porta-filtro e xícara
  const zg = zb + d * 0.66
  m.cyl('chrome', 0.036, 0.036, 0.03, 0, h - 0.145, zg, { seg: 32 })
  m.cyl('inox', 0.033, 0.026, 0.028, 0, h - 0.172, zg, { seg: 32 })
  m.strut('rubber', [0, h - 0.158, zg + 0.028], [0, h - 0.172, zg + 0.13], 0.009, 0.013, { seg: 16 })
  cup(m, 0, 0.0495, zg, 0.032, true)
  m.tube('chrome', [[w / 2 - 0.03, h - 0.115, zg], [w / 2 - 0.028, h - 0.19, zg + 0.012], [w / 2 - 0.028, 0.11, zg + 0.035]], 0.0055, { seg: 10 })
  for (const s of [-1, 1]) m.lathe('ceramic', [[0, 0.046], [0.02, 0.046], [0.028, 0], [0.0265, 0], [0.019, 0.042], [0, 0.042]], s * w * 0.22, h - 0.005, zb + d * 0.4, { seg: 28 })
  return m.list
}

const monitor: Builder = (w, h, d) => {
  const m = new M()
  m.box('main', w * 0.36, 0.012, d * 0.82, 0, 0, -d * 0.04, { r: 0.005 })
  m.strut('inox', [0, 0.01, -d * 0.24], [0, h * 0.5, -d * 0.14], 0.016, 0.014, { seg: 18 })
  const ph = h * 0.76
  const y0 = h - ph
  m.box('main', w, ph, 0.02, 0, y0, -d * 0.04, { r: 0.006 })
  m.box('main', w * 0.42, ph * 0.5, 0.022, 0, y0 + ph * 0.24, -d * 0.04 - 0.018, { r: 0.01 })
  m.box('screen', w - 0.014, ph - 0.026, 0.002, 0, y0 + 0.019, -d * 0.04 + 0.0105, { r: 0.0006 })
  m.box('inox', 0.03, 0.004, 0.002, 0, y0 + 0.008, -d * 0.04 + 0.0105, { r: 0.0006 })
  return m.list
}

const speaker: Builder = (w, h, d) => {
  const m = new M()
  m.box('main', w, h - 0.012, d, 0, 0.012, 0, { r: 0.012 })
  for (const s of [-1, 1]) for (const t of [-1, 1]) m.cyl('rubber', 0.012, 0.012, 0.012, s * (w / 2 - 0.03), 0, t * (d / 2 - 0.03), { seg: 16 })
  const zf = d / 2
  const driver = (y: number, r: number, cone: Slot) => {
    m.torus('inox', r, r * 0.07, 0, y, zf + 0.001, { rot: [0, 0, 0], seg: 56 })
    m.torus('rubber', r * 0.8, r * 0.11, 0, y, zf + 0.0015, { rot: [0, 0, 0], seg: 56 })
    const g = new THREE.RingGeometry(r * 0.24, r * 0.72, 56)
    g.translate(0, y, zf + 0.0012)
    m.geo(cone, g)
    m.sph(r > 0.04 ? 'dark' : 'chrome', r * 0.27, r * 0.27, r * 0.16, 0, y, zf + 0.002, { seg: 28 })
  }
  driver(h * 0.34, w * 0.33, 'blackmetal')
  driver(h * 0.74, w * 0.16, 'rubber')
  m.cyl('dark', 0.016, 0.016, 0.002, 0, h * 0.91, zf, { rot: [Math.PI / 2, 0, 0], seg: 24 })
  return m.list
}

const radio: Builder = (w, h, d) => {
  const m = new M()
  const zf = d / 2
  m.box('main', w, h - 0.018, d, 0, 0.018, 0, { r: 0.026, grain: 'x' })
  for (const s of [-1, 1]) for (const t of [-1, 1]) m.cyl('brass', 0.008, 0.011, 0.018, s * (w / 2 - 0.035), 0, t * (d / 2 - 0.03), { seg: 16 })
  const gw = w * 0.56
  const gh = h * 0.64
  const yc = 0.018 + (h - 0.018) / 2
  const gx = -w / 2 + 0.022 + gw / 2
  m.box('brass', gw + 0.012, gh + 0.012, 0.004, gx, yc - gh / 2 - 0.006, zf + 0.0005, { r: 0.002 })
  const g = new THREE.PlaneGeometry(gw, gh)
  g.translate(gx, yc, zf + 0.0035)
  m.raw('grille', g)
  const x2 = w / 2 - (w - gw - 0.022) / 2
  m.cyl('brass', h * 0.19, h * 0.19, 0.005, x2, yc + h * 0.14, zf + 0.002, { rot: [Math.PI / 2, 0, 0], seg: 48 })
  m.cyl('paper', h * 0.16, h * 0.16, 0.002, x2, yc + h * 0.14, zf + 0.0048, { rot: [Math.PI / 2, 0, 0], seg: 48 })
  m.box('apple', 0.0022, h * 0.13, 0.001, x2 + 0.012, yc + h * 0.17, zf + 0.0062, { r: 0.0004, rot: [0, 0, -0.55] })
  for (const s of [-1, 1]) m.cyl('brass', 0.014, 0.016, 0.018, x2 + s * 0.028, yc - h * 0.19, zf + 0.008, { rot: [Math.PI / 2, 0, 0], seg: 28 })
  m.strut('chrome', [w * 0.36, h - 0.004, -d * 0.28], [-w * 0.1, h * 1.75, -d * 0.3], 0.0032, 0.0014, { seg: 8 })
  m.sph('chrome', 0.005, 0.005, 0.005, -w * 0.1, h * 1.75, -d * 0.3, { seg: 10 })
  return m.list
}

export const R_DECOR: Record<string, Builder> = { plant, painting, rug, rugRunner, rugCheck, rugFringe, doormat, threshold, platform, step, curtain, vase, books, sculpture, bowl, clock, coffeeMaker, monitor, speaker, radio }
