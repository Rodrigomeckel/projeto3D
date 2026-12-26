// Sala, jantar, iluminação e decoração de alta qualidade.
import * as THREE from 'three'
import type { Builder } from '../builders'
import { M, blob, bookRow, leafGeometry, prng, rrect, sectorShape } from './kit'

const sofaCurved: Builder = (w, h, d, o) => {
  const m = new M()
  const al = 0.62
  const R = w / 2 / Math.sin(al)
  const cz = R - d / 2
  const a0 = Math.PI - al
  const a1 = Math.PI + al
  const sd = 0.9
  m.plan('dark', sectorShape(R - sd + 0.06, R - 0.14, a0 + 0.03, a1 - 0.03, cz), 0.1, 0, 0, 0)
  m.plan('main', sectorShape(R - sd, R - 0.02, a0, a1, cz), 0.3, 0, 0.1, 0, { bevel: 0.06 })
  m.plan('main', sectorShape(R - 0.3, R, a0, a1, cz), h - 0.12, 0, 0.12, 0, { bevel: 0.08 })
  const n = Math.max(3, Math.round(w / 0.85))
  const span = (a1 - a0) / n
  for (let i = 0; i < n; i++) {
    const sa = a0 + span * i + 0.012
    const ea = a0 + span * (i + 1) - 0.012
    m.plan('main', sectorShape(R - sd + 0.04, R - 0.28, sa + 0.01, ea - 0.01, cz), 0.16, 0, 0.4, 0, { bevel: 0.065 })
    const tc = (sa + ea) / 2
    const r = R - 0.4
    m.pillow('main', R * (ea - sa) * 0.9, 0.46, 0.2, Math.sin(tc) * r, 0.7, cz + Math.cos(tc) * r, { rot: [-0.22, tc - Math.PI, 0], n: 3.4, flat: 0.3, detail: 10 })
  }
  // almofadas decorativas
  const th = [a0 + 0.2, a1 - 0.18, (a0 + a1) / 2 + 0.2]
  th.forEach((t, i) => {
    const r = R - 0.62
    m.pillow('accent', 0.4, 0.4, 0.13, Math.sin(t) * r, 0.7, cz + Math.cos(t) * r, { rot: [-0.3, t - Math.PI + (i - 1) * 0.3, 0.2 * (i - 1)], n: 3.4, flat: 0.34, detail: 8 })
  })
  for (let i = 0; i < 6; i++) {
    const t = a0 + 0.1 + ((a1 - a0 - 0.2) * i) / 5
    m.cyl('brass', 0.016, 0.026, 0.1, Math.sin(t) * (R - 0.5), 0, cz + Math.cos(t) * (R - 0.5), { seg: 16 })
  }
  void o
  return m.list
}

const sofaCloud: Builder = (w, h, d) => {
  const m = new M()
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.cyl('dark', 0.03, 0.04, 0.06, sx * (w / 2 - 0.2), 0, sz * (d / 2 - 0.2), { seg: 14 })
  m.pillow('main', w, 0.34, d, 0, 0.23, 0, { n: 4.5, flat: 0.1, detail: 12 })
  const arm = 0.24
  for (const s of [-1, 1]) m.pillow('main', arm + 0.04, h * 0.78, d, s * (w / 2 - arm / 2 - 0.02), h * 0.48, 0, { n: 3.6, flat: 0.12, detail: 12 })
  const n = 3
  const cw = (w - 2 * arm) / n
  for (let i = 0; i < n; i++) {
    const x = -((n - 1) * cw) / 2 + i * cw
    m.pillow('main', cw + 0.03, 0.22, d * 0.66, x, 0.5, d * 0.14, { n: 3.8, flat: 0.28, detail: 10 })
    m.pillow('main', cw + 0.02, 0.5, 0.28, x, 0.62 + 0.1, -d / 2 + 0.24, { rot: [-0.2, 0, 0], n: 3.8, flat: 0.28, detail: 10 })
  }
  m.pillow('accent', 0.42, 0.42, 0.14, -w * 0.28, 0.68, -d * 0.12, { rot: [-0.35, 0.4, 0.15], n: 3.4, flat: 0.34, detail: 8 })
  m.pillow('accent', 0.38, 0.38, 0.13, w * 0.3, 0.66, -d * 0.1, { rot: [-0.4, -0.5, -0.1], n: 3.4, flat: 0.34, detail: 8 })
  return m.list
}

const armchairEgg: Builder = (w, h, d) => {
  const m = new M()
  const prof: [number, number][] = [[0.001, 0], [0.18, 0.02], [0.34, 0.14], [0.42, 0.32], [0.44, 0.46], [0.41, 0.62], [0.385, 0.6], [0.4, 0.46], [0.38, 0.32], [0.31, 0.16], [0.16, 0.06], [0.001, 0.045]]
  const tilt = Math.PI / 2 - 0.35
  m.lathe('accent', prof, 0, h * 0.54, -d * 0.1, { seg: 64, rot: [tilt, 0, 0], sx: (w / 0.9) * 1.0, sz: 1 })
  // almofada interna + encosto acolchoado
  m.pillow('main', w * 0.68, 0.14, d * 0.5, 0, h * 0.42, d * 0.05, { n: 3, flat: 0.2, detail: 10 })
  m.pillow('main', w * 0.66, 0.62, 0.16, 0, h * 0.68, -d * 0.18, { rot: [-0.45, 0, 0], n: 3, flat: 0.35, detail: 10 })
  // pedestal tulipa giratório
  m.lathe('blackmetal', [[0.0, 0], [0.26, 0], [0.26, 0.012], [0.07, 0.04], [0.045, 0.2], [0.05, h * 0.38], [0.12, h * 0.46], [0.0, h * 0.46]], 0, 0, 0, { seg: 40 })
  return m.list
}

const coffeeOrganic: Builder = (w, h, d) => {
  const m = new M()
  const t = 0.04
  m.plan('main', blob(w * 0.3, d * 0.36, 2), h - t, -w * 0.18, 0, -d * 0.1, { bevel: 0.01 })
  m.plan('accent', blob(w * 0.34, d * 0.4, 2), t, -w * 0.18, h - t, -d * 0.1, { bevel: 0.012 })
  m.plan('main', blob(w * 0.18, d * 0.22, 5), h * 0.7 - t, w * 0.26, 0, d * 0.22, { bevel: 0.01 })
  m.plan('accent', blob(w * 0.21, d * 0.26, 5), t, w * 0.26, h * 0.7 - t, d * 0.22, { bevel: 0.012 })
  return m.list
}

const diningTulip: Builder = (w, h) => {
  const m = new M()
  const R = w / 2
  m.lathe('accent', [[0, h - 0.04], [R - 0.025, h - 0.04], [R, h - 0.028], [R, h - 0.012], [R - 0.025, h], [0, h]], 0, 0, 0, { seg: 96 })
  m.lathe('main', [[0.0, 0], [0.27, 0], [0.275, 0.012], [0.13, 0.03], [0.065, 0.16], [0.055, h * 0.45], [0.09, h * 0.72], [0.17, h - 0.1], [0.24, h - 0.055], [0.26, h - 0.042], [0.0, h - 0.042]], 0, 0, 0, { seg: 64 })
  return m.list
}

const chairCurve: Builder = (w, h, d) => {
  const m = new M()
  const sy = 0.45
  const px = w / 2 - 0.05
  const pz = d / 2 - 0.05
  for (const sx of [-1, 1]) {
    m.cyl('wood', 0.016, 0.012, sy, sx * px, 0, pz, { seg: 14 })
    m.cyl('wood', 0.016, 0.013, h - 0.01, sx * px, 0, -pz, { seg: 14 })
  }
  m.plan('main', rrect(w - 0.02, d - 0.02, 0.07), 0.07, 0, sy - 0.04, 0, { bevel: 0.03 })
  const R = 0.25
  const a = 0.95
  const z0 = -pz + R * Math.cos(a)
  m.plan('wood', sectorShape(R - 0.03, R, Math.PI - a, Math.PI + a, z0), 0.27, 0, h - 0.34, 0, { bevel: 0.008 })
  m.plan('main', sectorShape(R - 0.075, R - 0.03, Math.PI - a + 0.04, Math.PI + a - 0.04, z0), 0.23, 0, h - 0.32, 0, { bevel: 0.015 })
  return m.list
}

const lampArc: Builder = (w, h) => {
  const m = new M()
  const x0 = -w / 2 + 0.2
  m.box('accent', 0.32, 0.08, 0.42, x0, 0, 0, { r: 0.012 })
  const pts: [number, number, number][] = [[x0, 0.08, 0], [x0, 1.1, 0], [x0 + 0.12, 1.75, 0], [x0 + 0.5, h - 0.1, 0], [x0 + 0.95, h - 0.05, 0], [w / 2 - 0.12, h - 0.3, 0]]
  m.tube('brass', pts, 0.012, { seg: 14, tension: 0.5 })
  const sx = w / 2 - 0.12
  const sy = h - 0.58
  m.lathe('opal', [[0.22, 0], [0.2, 0.1], [0.12, 0.2], [0.0, 0.245], [0.0, 0.235], [0.115, 0.195], [0.195, 0.1], [0.212, 0.0]], sx, sy, 0, { seg: 48 })
  m.cyl('brass', 0.006, 0.006, 0.3 - 0.25 + 0.04, sx, sy + 0.24, 0, { seg: 8 })
  m.sph('light', 0.045, 0.045, 0.045, sx, sy + 0.06, 0, { seg: 16 })
  return m.list
}

const pendantCluster: Builder = (w, h) => {
  const m = new M()
  const gl: [number, number, number, number][] = [[-0.2, 0.45, 0.0, 0.17], [0.16, 0.7, 0.05, 0.13], [0.0, 0.2, -0.1, 0.21]]
  m.lathe('brass', [[0.07, h - 0.025], [0.07, h], [0.0, h]], 0, 0, 0, { seg: 24 })
  for (const [x, y, z, r] of gl) {
    m.cyl('blackmetal', 0.003, 0.003, h - y - r - 0.01, x, y + r, z, { seg: 6 })
    m.sph('opal', r, r, r, x, y, z, { seg: 36 })
    m.cyl('brass', 0.02, 0.02, 0.04, x, y + r - 0.012, z, { seg: 16 })
  }
  void w
  return m.list
}

const chandelierSputnik: Builder = (w, h) => {
  const m = new M()
  const cy = h * 0.4
  m.cyl('blackmetal', 0.004, 0.004, h - cy, 0, cy, 0, { seg: 6 })
  m.sph('brass', 0.075, 0.075, 0.075, 0, cy, 0, { seg: 24 })
  const N = 16
  const ga = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2
    const rr = Math.sqrt(1 - y * y)
    const th = ga * i
    const dx = Math.cos(th) * rr
    const dz = Math.sin(th) * rr
    const L = w / 2 - 0.05
    m.tube('brass', [[0, cy, 0], [dx * L * 0.5, cy + y * L * 0.5, dz * L * 0.5], [dx * L, cy + y * L, dz * L]], 0.0045, { seg: 6 })
    m.sph('opal', 0.036, 0.036, 0.036, dx * (L + 0.02), cy + y * (L + 0.02), dz * (L + 0.02), { seg: 14 })
  }
  return m.list
}

const sideboardRipado: Builder = (w, h, d) => {
  const m = new M()
  const legH = 0.2
  const t = 0.03
  for (const sx of [-1, 1]) {
    m.box('brass', 0.03, legH + 0.02, d - 0.1, sx * (w / 2 - 0.1), 0, 0, { r: 0.004 })
  }
  m.box('main', w, h - legH - t, d - 0.02, 0, legH, 0, { r: 0.006, grain: 'y' })
  const n = Math.max(2, Math.round(w / 0.55))
  const dw = w / n
  for (let i = 0; i < n; i++) m.box('brass', 0.006, h - legH - t - 0.1, 0.004, -w / 2 + dw * i + (i === 0 ? 0.05 : 0) , legH + 0.05, d / 2 - 0.008)
  for (let i = 1; i < n; i++) m.box('dark', 0.004, h - legH - t - 0.04, 0.004, -w / 2 + dw * i, legH + 0.02, d / 2 - 0.008)
  m.box('accent', w + 0.03, t, d + 0.02, 0, h - t, 0.0, { r: 0.01 })
  for (let i = 0; i < n; i++) m.cyl('brass', 0.008, 0.008, 0.18, -w / 2 + dw * (i + 0.5) + dw * 0.35, legH + (h - legH - t) / 2, d / 2 + 0.01, { seg: 12 })
  return m.list
}

const pouf: Builder = (w, h) => {
  const m = new M()
  m.pillow('main', w, h, w, 0, h / 2, 0, { n: 2.8, flat: 0.12, detail: 12 })
  m.torus('brass', w * 0.0 + 0.001, 0.001, 0, 0, 0, { seg: 4 })
  return m.list
}

const curtainWave: Builder = (w, h) => {
  const m = new M()
  const pw = Math.min(0.9, w * 0.3)
  m.wave('sheer', w - 0.08, h - 0.14, w * 3, 0.018, 0, 0.02, 0.04, { thick: 0.004 })
  for (const s of [-1, 1]) m.wave('main', pw, h - 0.12, Math.round(pw * 9), 0.04, s * (w / 2 - pw / 2 - 0.04), 0.02, 0.0, { thick: 0.012 })
  m.cyl('brass', 0.013, 0.013, w, 0, h - 0.06, -0.02, { rot: [0, 0, Math.PI / 2], seg: 20 })
  for (const s of [-1, 1]) m.sph('brass', 0.03, 0.03, 0.03, s * (w / 2), h - 0.06, -0.02, { seg: 18 })
  for (let i = 0; i < 16; i++) m.torus('brass', 0.022, 0.003, -w / 2 + 0.1 + (i * (w - 0.2)) / 15, h - 0.06, -0.02, { rot: [0, Math.PI / 2, 0], seg: 18 })
  return m.list
}

const vaseSet: Builder = (w, h) => {
  const m = new M()
  m.lathe('main', [[0.0, 0], [0.07, 0.0], [0.11, 0.1], [0.12, 0.2], [0.085, 0.3], [0.045, 0.36], [0.05, 0.4], [0.042, 0.4], [0.038, 0.36], [0.08, 0.3], [0.108, 0.2], [0.098, 0.1], [0.0, 0.02]], -w * 0.3, 0, 0, { seg: 48 })
  m.lathe('ceramic', [[0.0, 0], [0.06, 0.0], [0.09, 0.08], [0.08, 0.18], [0.04, 0.26], [0.05, 0.3], [0.04, 0.3], [0.03, 0.26], [0.07, 0.18], [0.082, 0.08], [0.0, 0.01]], w * 0.12, 0, 0.05, { seg: 40 })
  m.pillow('accent', 0.2, 0.2, 0.2, w * 0.38, 0.1, -0.03, { n: 2.2, flat: 0, detail: 10 })
  const r = prng(4)
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2
    const lean = 0.12 + r() * 0.16
    const L = 0.5 + r() * 0.4
    const top: [number, number, number] = [-w * 0.3 + Math.cos(a) * lean * L, 0.38 + L, Math.sin(a) * lean * L]
    m.tube('stem', [[-w * 0.3, 0.3, 0], [-w * 0.3 + Math.cos(a) * lean * L * 0.4, 0.38 + L * 0.5, Math.sin(a) * lean * L * 0.4], top], 0.0035, { seg: 6 })
    m.sph('foliage', 0.02, 0.05, 0.02, top[0], top[1], top[2], { seg: 10 })
  }
  void h
  return m.list
}

const artFrame: Builder = (w, h) => {
  const m = new M()
  m.box('wood', w, h, 0.035, 0, 0, 0, { r: 0.004 })
  m.box('bedding', w - 0.1, h - 0.1, 0.012, 0, 0.05, 0.018, { r: 0.001 })
  // arte abstrata: sol, arcos e onda
  m.cyl('brass', w * 0.17, w * 0.17, 0.008, w * 0.12, h * 0.62, 0.026, { rot: [Math.PI / 2, 0, 0], seg: 48 })
  const arc = new THREE.Shape()
  const r0 = w * 0.34
  arc.absarc(0, 0, r0, 0, Math.PI, false)
  arc.lineTo(-r0 + w * 0.14, 0)
  arc.absarc(0, 0, r0 - w * 0.14, Math.PI, 0, true)
  m.prof('foliage', arc, 0.008, -w * 0.12, h * 0.15, 0.026)
  const wave = new THREE.Shape()
  wave.moveTo(-w * 0.38, 0)
  for (let i = 0; i <= 20; i++) wave.lineTo(-w * 0.38 + (i / 20) * w * 0.76, Math.sin((i / 20) * Math.PI * 4) * h * 0.04 + h * 0.08)
  for (let i = 20; i >= 0; i--) wave.lineTo(-w * 0.38 + (i / 20) * w * 0.76, Math.sin((i / 20) * Math.PI * 4) * h * 0.04 + h * 0.015)
  m.prof('dark', wave, 0.008, 0, h * 0.1, 0.0278)
  return m.list
}

const plantMonstera: Builder = (w, h) => {
  const m = new M()
  const r = prng(9)
  const pr = w * 0.3
  m.lathe('ceramic', [[0.0, 0], [pr * 0.8, 0], [pr * 0.9, 0.04], [pr, 0.28], [pr * 1.02, 0.34], [pr * 0.94, 0.34], [pr * 0.92, 0.3]], 0, 0, 0, { seg: 40 })
  m.cyl('soil', pr * 0.92, pr * 0.92, 0.02, 0, 0.3, 0, { seg: 32 })
  const nL = 11
  for (let i = 0; i < nL; i++) {
    const a = (i / nL) * Math.PI * 2 + r() * 0.5
    const len = (0.3 + r() * 0.18) * (h / 1.1)
    const reach = w * 0.22 + r() * w * 0.2
    const top = 0.55 + (i / nL) * (h - 0.75) + r() * 0.12
    const bx = Math.cos(a)
    const bz = Math.sin(a)
    m.tube('stem', [[bx * 0.02, 0.3, bz * 0.02], [bx * reach * 0.3, top * 0.55, bz * reach * 0.3], [bx * reach, top, bz * reach]], 0.0065, { seg: 8 })
    const g = leafGeometry(len, len * 1.05, 6)
    // orienta a folha: pitch para fora/baixo, yaw na direção do caule
    g.rotateX(-1.0 - r() * 0.35)
    g.rotateY(-a - Math.PI / 2)
    g.translate(bx * reach, top, bz * reach)
    m.geo('foliage', g)
  }
  return m.list
}

const booksDecor: Builder = (w) => {
  const m = new M()
  const r = prng(21)
  let y = 0
  const cols = ['dark', 'bedding', 'brass', 'foliage', 'blackmetal'] as const
  for (let i = 0; i < 4; i++) {
    const bw = w * (0.8 - i * 0.08)
    const bh = 0.03 + r() * 0.025
    m.box(cols[Math.floor(r() * cols.length)], bw, bh, bw * 0.72, (r() - 0.5) * 0.03, y, 0, { r: 0.002, rot: [0, (r() - 0.5) * 0.25, 0] })
    y += bh
  }
  m.sph('brass', 0.05, 0.05, 0.05, 0, y + 0.045, 0)
  m.cyl('ceramic', 0.035, 0.035, 0.07, w * 0.45 + 0.04, 0, 0.0, { seg: 24 })
  void bookRow
  return m.list
}

export const LIVING = { sofaCurved, sofaCloud, armchairEgg, coffeeOrganic, diningTulip, chairCurve, lampArc, pendantCluster, chandelierSputnik, sideboardRipado, pouf, curtainWave, vaseSet, artFrame, plantMonstera, booksDecor }
