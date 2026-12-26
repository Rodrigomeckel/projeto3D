// Banheiro: louças com perfil torneado, box com perfis pretos, gabinete suspenso com cuba
// embutida de verdade, espelhos, banheira e nichos.
import * as THREE from 'three'
import type { Builder } from '../builders'
import { M, addHole, prng, rrect } from './kit'
import { faucet } from './kitchen'
import { barPull } from './r-common'

/** Elipse no plano (x, y=-z) centrada em (0, cz). */
function ellipse(rx: number, rz: number, cz = 0): THREE.Shape {
  const s = new THREE.Shape()
  s.absellipse(0, -cz, rx, rz, 0, Math.PI * 2, false, 0)
  return s
}
function ellipseHole(s: THREE.Shape, rx: number, rz: number, cz = 0, cx = 0) {
  const p = new THREE.Path()
  p.absellipse(cx, -cz, rx, rz, 0, Math.PI * 2, true, 0)
  s.holes.push(p)
}

const toilet: Builder = (w, h, d) => {
  const m = new M()
  const tankD = 0.17
  const zb = -d / 2
  // caixa acoplada com tampa e botão duplo
  m.box('ceramic', w - 0.02, h - 0.43, tankD, 0, 0.4, zb + tankD / 2 + 0.005, { r: 0.035 })
  m.box('ceramic', w, 0.03, tankD + 0.015, 0, h - 0.035, zb + tankD / 2 + 0.006, { r: 0.012 })
  m.cyl('chrome', 0.026, 0.028, 0.008, 0, h - 0.008, zb + tankD / 2, { seg: 32 })
  m.box('dark', 0.002, 0.002, 0.045, 0, h - 0.0006, zb + tankD / 2)
  // bacia: pedestal + borda (perfil torneado, alongado para a frente)
  const bd = d - tankD - 0.01
  const cz = d / 2 - bd / 2
  const sx = (w - 0.02) / 2
  const sz = bd / 2
  m.lathe('ceramic', [[0, 0], [0.64, 0], [0.68, 0.015], [0.57, 0.09], [0.58, 0.17], [0.8, 0.27], [0.95, 0.34], [1, 0.385], [0.985, 0.402], [0.93, 0.406], [0.8, 0.4], [0.72, 0.37], [0.64, 0.31], [0.5, 0.26], [0.26, 0.235], [0, 0.23]], 0, 0, cz, { seg: 64, sx, sz })
  m.lathe('glass', [[0.5, 0.262], [0.001, 0.262]], 0, 0, cz, { seg: 40, sx, sz })
  m.box('ceramic', w * 0.58, 0.4, 0.14, 0, 0, zb + tankD + 0.02, { r: 0.045 })
  // assento (anel) e tampa abaulada
  const seat = ellipse(sx + 0.002, sz + 0.002, cz)
  ellipseHole(seat, sx * 0.66, sz * 0.7, cz)
  m.plan('white', seat, 0.022, 0, 0.408, 0, { bevel: 0.008 })
  m.plan('white', ellipse(sx - 0.004, sz - 0.008, cz + 0.004), 0.022, 0, 0.432, 0, { bevel: 0.01 })
  for (const s of [-1, 1]) m.cyl('chrome', 0.012, 0.012, 0.035, s * 0.07, 0.442, cz - sz + 0.015, { rot: [0, 0, Math.PI / 2], seg: 14 })
  // parafusos de fixação no piso
  for (const s of [-1, 1]) m.sph('chrome', 0.009, 0.006, 0.009, s * sx * 0.6, 0.05, cz - sz * 0.25, { seg: 14 })
  return m.list
}

const showerHead: Builder = (w) => {
  const m = new M()
  const d = 0.25
  const zb = -d / 2
  const R = w / 2
  // braço de parede com flange
  m.cyl('inox', 0.036, 0.036, 0.008, 0, 0.29, zb + 0.004, { rot: [Math.PI / 2, 0, 0], seg: 32 })
  m.tube('inox', [[0, 0.29, zb], [0, 0.31, zb + 0.07], [0, 0.3, zb + 0.14], [0, 0.26, zb + 0.17], [0, 0.22, zb + 0.175]], 0.011, { seg: 16 })
  // ducha redonda com bicos
  m.lathe('inox', [[0, 0], [R * 0.93, 0], [R * 0.99, 0.002], [R, 0.008], [R * 0.9, 0.014], [0.02, 0.024], [0.018, 0.038], [0, 0.04]], 0, 0.18, zb + 0.175, { seg: 56 })
  m.cyl('rubber', R * 0.88, R * 0.88, 0.0022, 0, 0.1782, zb + 0.175, { seg: 48 })
  for (let ring = 1; ring <= 3; ring++) {
    const rr = (R * 0.8 * ring) / 3
    const n = ring * 8
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      m.sph('inox', 0.0032, 0.0022, 0.0032, Math.cos(a) * rr, 0.1777, zb + 0.175 + Math.sin(a) * rr, { seg: 8 })
    }
  }
  // misturador monocomando (≈ 1,10 m do piso quando o chuveiro está a 2 m)
  m.cyl('inox', 0.07, 0.07, 0.01, 0, -0.9, zb + 0.005, { rot: [Math.PI / 2, 0, 0], seg: 40 })
  m.cyl('inox', 0.026, 0.028, 0.05, 0, -0.9, zb + 0.035, { rot: [Math.PI / 2, 0, 0], seg: 24 })
  m.box('inox', 0.018, 0.012, 0.085, 0, -0.906, zb + 0.085, { r: 0.005 })
  return m.list
}

const showerBox: Builder = (w, h, d) => {
  const m = new M()
  const x1 = w / 2
  const z1 = d / 2
  // base de louça com caimento, borda e ralo
  const rim = rrect(w, d, 0.02)
  addHole(rim, w - 0.09, d - 0.09, 0.04, 0, 0)
  m.plan('ceramic', rim, 0.075, 0, 0, 0, { bevel: 0.01 })
  m.box('ceramic', w - 0.07, 0.035, d - 0.07, 0, 0, 0, { r: 0.008 })
  m.cyl('inox', 0.052, 0.052, 0.004, -w / 2 + 0.2, 0.0355, -d / 2 + 0.2, { seg: 32 })
  for (let i = -3; i <= 3; i++) m.box('dark', 0.004, 0.001, 0.07 - Math.abs(i) * 0.008, -w / 2 + 0.2 + i * 0.012, 0.0393, -d / 2 + 0.2)
  // vidros (frente e lateral) com perfis pretos
  const zg = z1 - 0.025
  const xg = x1 - 0.025
  const gh = h - 0.1
  const P = 0.022
  const door = (w - 0.06) * 0.56
  m.box('glass', w - door - 0.05, gh - 0.02, 0.008, -w / 2 + (w - door - 0.05) / 2 + 0.02, 0.085, zg - 0.012, { r: 0.002 })
  m.box('glass', door, gh - 0.035, 0.008, xg - door / 2 - 0.004, 0.092, zg + 0.008, { r: 0.002 })
  m.box('glass', 0.008, gh - 0.02, d - 0.05, xg, 0.085, -0.002, { r: 0.002 })
  m.box('blackmetal', w - 0.01, P, 0.05, -0.002, 0.072, zg - 0.002, { r: 0.003 })
  m.box('blackmetal', P, P, d - 0.03, xg, 0.072, -0.008, { r: 0.003 })
  m.box('blackmetal', w - 0.01, P, 0.05, -0.002, 0.075 + gh - 0.01, zg - 0.002, { r: 0.003 })
  m.box('blackmetal', P, P, d - 0.03, xg, 0.075 + gh - 0.01, -0.008, { r: 0.003 })
  for (const [x, z] of [[-w / 2 + 0.012, zg - 0.012], [xg, -d / 2 + 0.012], [xg, zg]] as [number, number][]) m.box('blackmetal', P, gh, P, x, 0.075, z, { r: 0.003 })
  // puxador da porta de correr
  m.cyl('blackmetal', 0.009, 0.009, 0.34, xg - door + 0.09, 0.9, zg + 0.04, { seg: 14 })
  for (const y of [0.94, 1.2]) m.cyl('blackmetal', 0.007, 0.007, 0.036, xg - door + 0.09, y, zg + 0.022, { rot: [Math.PI / 2, 0, 0], seg: 10 })
  // coluna de ducha no canto
  const cx = -w / 2 + 0.2
  const cz = -d / 2 + 0.03
  m.cyl('inox', 0.011, 0.011, 1.1, cx, 0.98, cz, { seg: 14 })
  for (const y of [1.02, 2.02]) m.cyl('inox', 0.008, 0.008, 0.035, cx, y, cz - 0.015, { rot: [Math.PI / 2, 0, 0], seg: 10 })
  m.tube('inox', [[cx, 2.06, cz], [cx, 2.14, cz + 0.05], [cx, 2.12, cz + 0.2], [cx, 2.07, cz + 0.28]], 0.011)
  m.lathe('inox', [[0, 0], [0.102, 0], [0.11, 0.003], [0.105, 0.008], [0.022, 0.016], [0.02, 0.028], [0, 0.03]], cx, 2.045, cz + 0.28, { seg: 48 })
  m.cyl('rubber', 0.098, 0.098, 0.002, cx, 2.0435, cz + 0.28, { seg: 40 })
  m.box('inox', 0.2, 0.05, 0.05, cx, 1.04, cz + 0.015, { r: 0.012 })
  for (const s of [-1, 1]) m.cyl('inox', 0.024, 0.024, 0.04, cx + s * 0.12, 1.065, cz + 0.015, { rot: [0, 0, Math.PI / 2], seg: 24 })
  // ducha manual com mangueira
  m.box('inox', 0.04, 0.05, 0.045, cx, 1.55, cz + 0.015, { r: 0.008 })
  m.strut('inox', [cx, 1.53, cz + 0.05], [cx, 1.68, cz + 0.11], 0.013, 0.016, { seg: 16 })
  m.cyl('inox', 0.04, 0.034, 0.022, cx, 1.7, cz + 0.12, { rot: [1.1, 0, 0], seg: 28 })
  m.tube('chrome', [[cx + 0.06, 1.04, cz + 0.035], [cx + 0.12, 0.7, cz + 0.07], [cx + 0.02, 0.62, cz + 0.11], [cx - 0.08, 0.85, cz + 0.09], [cx - 0.05, 1.3, cz + 0.07], [cx, 1.52, cz + 0.05]], 0.0065, { seg: 8, tension: 0.6 })
  return m.list
}

const vessel: Builder = (w, h, d) => {
  const m = new M()
  const sx = w / 2
  const sz = (d * 0.82) / 2
  const cz = d / 2 - sz
  // cuba de louça de parede fina
  m.lathe('ceramic', [[0, 0], [0.52, 0], [0.74, h * 0.12], [0.91, h * 0.45], [1, h * 0.93], [0.99, h], [0.95, h], [0.93, h * 0.93], [0.86, h * 0.52], [0.68, h * 0.24], [0.4, h * 0.15], [0, h * 0.13]], 0, 0, cz, { seg: 72, sx, sz })
  m.cyl('inox', 0.022, 0.022, 0.004, 0, h * 0.135, cz, { seg: 24 })
  // torneira alta atrás da cuba
  const fz = -d / 2 + 0.025
  m.cyl('inox', 0.022, 0.024, 0.012, 0, 0, fz, { seg: 24 })
  m.cyl('inox', 0.017, 0.017, 0.27, 0, 0, fz, { seg: 24 })
  m.tube('inox', [[0, 0.245, fz], [0, 0.262, fz + 0.04], [0, 0.262, cz - sz * 0.2]], 0.0115, { caps: true, tension: 0.1 })
  m.box('inox', 0.012, 0.012, 0.07, 0, 0.272, fz + 0.015, { r: 0.004 })
  return m.list
}

const vanity: Builder = (w, h, d) => {
  const m = new M()
  const topT = 0.03
  const y0 = 0.3
  const gola = 0.035
  const boxTop = h - topT
  const zf = d / 2 - 0.02
  const rx = Math.min(0.21, w * 0.3)
  const rz = Math.min(0.15, d * 0.32)
  // corpo suspenso oco (a cuba precisa de espaço dentro dele)
  m.box('main', w, 0.02, d - 0.03, 0, y0, -0.015, { r: 0.002 })
  for (const s of [-1, 1]) m.box('main', 0.02, boxTop - y0 - 0.02, d - 0.03, s * (w / 2 - 0.01), y0 + 0.02, -0.015, { r: 0.002 })
  m.box('main', w - 0.04, boxTop - y0 - 0.02, 0.016, 0, y0 + 0.02, -d / 2 + 0.008)
  m.box('dark', w - 0.04, gola, 0.008, 0, boxTop - gola, zf - 0.035)
  // duas gavetas
  const hz = (boxTop - gola - y0) / 2
  for (let i = 0; i < 2; i++) {
    m.box('main', w - 0.005, hz - 0.004, 0.02, 0, y0 + i * hz + 0.002, zf - 0.01, { r: 0.003, grain: 'x' })
    barPull(m, 'blackmetal', 0, y0 + i * hz + hz - 0.04, zf, Math.min(0.32, w * 0.4))
  }
  m.box('light', w - 0.14, 0.005, 0.012, 0, y0 - 0.005, d / 2 - 0.12)
  // tampo de mármore com cuba oval embutida
  const top = rrect(w + 0.015, d + 0.008, 0.006, 0, 0)
  ellipseHole(top, rx, rz, 0.015)
  m.plan('stone', top, topT, 0, boxTop, 0, { bevel: 0.004 })
  m.lathe('ceramic', [[1.02, 0.006], [0.99, -0.02], [0.92, -0.07], [0.74, -0.11], [0.45, -0.125], [0, -0.128]], 0, h - 0.008, 0.015, { seg: 64, sx: rx, sz: rz })
  m.cyl('inox', 0.022, 0.022, 0.004, 0, h - 0.134, 0.015, { seg: 24 })
  m.box('stone', w + 0.015, 0.1, 0.018, 0, h, -d / 2 + 0.009, { r: 0.003 })
  faucet(m, 0, h, -d / 2 + 0.065, 'inox', 0.2, Math.max(0.1, d * 0.22))
  return m.list
}

const mirrorWall: Builder = (w, h) => {
  const m = new M()
  const f = 0.016
  for (const [bw, bh, x, y] of [[w, f, 0, h - f], [w, f, 0, 0], [f, h - 2 * f, -w / 2 + f / 2, f], [f, h - 2 * f, w / 2 - f / 2, f]] as [number, number, number, number][]) m.box('main', bw, bh, 0.028, x, y, 0, { r: 0.003 })
  m.box('dark', w - 0.01, h - 0.01, 0.006, 0, 0.005, -0.012)
  m.box('mirror', w - 2 * f, h - 2 * f, 0.006, 0, f, -0.002, { r: 0.0005 })
  return m.list
}

const bathCab: Builder = (w, h, d) => {
  const m = new M()
  m.box('main', w, h, d - 0.022, 0, 0, -0.011, { r: 0.003 })
  for (const s of [-1, 1]) {
    m.box('main', w / 2 - 0.005, h - 0.004, 0.018, (s * w) / 4, 0.002, d / 2 - 0.013, { r: 0.002 })
    m.box('mirror', w / 2 - 0.009, h - 0.008, 0.004, (s * w) / 4, 0.004, d / 2 - 0.002, { r: 0.0005 })
    m.box('inox', 0.008, 0.07, 0.012, s * 0.02, 0.05, d / 2 + 0.003, { r: 0.003 })
  }
  m.box('light', w - 0.08, 0.005, 0.014, 0, -0.005, 0.02)
  return m.list
}

const bathtub: Builder = (w, h, d) => {
  const m = new M()
  const rx = w / 2 - 0.09
  const rz = d / 2 - 0.085
  const deck = 0.045
  // avental (saia) com rodapé recuado
  const skirt = rrect(w, d, 0.05)
  addHole(skirt, w - 0.06, d - 0.06, 0.035, 0, 0)
  m.plan('ceramic', skirt, h - deck - 0.05, 0, 0.05, 0, { bevel: 0.006 })
  m.box('dark', w - 0.08, 0.05, d - 0.08, 0, 0, 0)
  // borda (deck) com recorte oval
  const top = rrect(w + 0.005, d + 0.005, 0.06)
  ellipseHole(top, rx, rz)
  m.plan('ceramic', top, deck, 0, h - deck, 0, { bevel: 0.016 })
  // interior curvo
  const dp = h - 0.11
  m.lathe('ceramic', [[1.015, 0.004], [0.99, -0.05], [0.93, -dp * 0.55], [0.84, -dp * 0.86], [0.68, -dp * 0.98], [0, -dp]], 0, h - deck + 0.004, 0, { seg: 72, sx: rx, sz: rz })
  m.cyl('inox', 0.03, 0.03, 0.005, -rx * 0.55, h - deck - dp + 0.005, 0, { seg: 24 })
  m.cyl('inox', 0.028, 0.028, 0.01, -rx * 0.93, h - deck - dp * 0.35, 0, { rot: [0, 0, Math.PI / 2], seg: 24 })
  // misturador de borda com bica
  const fx = w / 2 - 0.055
  m.cyl('inox', 0.019, 0.022, 0.05, fx, h, -0.06, { seg: 20 })
  m.tube('inox', [[fx, h + 0.04, -0.06], [fx, h + 0.15, -0.06], [fx - 0.05, h + 0.17, -0.06], [fx - 0.14, h + 0.13, -0.06]], 0.013, { caps: true })
  for (const z of [0.05, 0.14]) {
    m.cyl('inox', 0.018, 0.02, 0.045, fx, h, z, { seg: 20 })
    m.box('inox', 0.055, 0.01, 0.012, fx, h + 0.048, z, { r: 0.004 })
  }
  return m.list
}

/** Frasco de banheiro (corpo torneado + tampa). */
function bottle(m: M, x: number, y: number, z: number, r: number, h: number, kind: number) {
  const slot = (['ceramic', 'blackmetal', 'woodOak', 'white'] as const)[kind % 4]
  m.lathe(slot, [[0, 0], [r * 0.95, 0], [r, h * 0.06], [r, h * 0.7], [r * 0.55, h * 0.8], [r * 0.36, h * 0.82], [r * 0.36, h * 0.86], [0, h * 0.86]], x, y, z, { seg: 24 })
  m.cyl(kind % 2 ? 'inox' : 'dark', r * 0.34, r * 0.4, h * 0.14, x, y + h * 0.86, z, { seg: 16 })
}

const niche: Builder = (w, h, d) => {
  const m = new M()
  const f = 0.025
  m.box('main', w, h, 0.012, 0, 0, -d / 2 + 0.006, { r: 0.002 })
  m.box('main', w, f, d - 0.012, 0, 0, 0.006, { r: 0.002 })
  m.box('main', w, f, d - 0.012, 0, h - f, 0.006, { r: 0.002 })
  for (const s of [-1, 1]) m.box('main', f, h - 2 * f, d - 0.012, s * (w / 2 - f / 2), f, 0.006, { r: 0.002 })
  // moldura em perfil de metal
  for (const y of [0, h - 0.005]) m.box('inox', w + 0.008, 0.006, 0.006, 0, y, d / 2 - 0.001, { r: 0.001 })
  for (const s of [-1, 1]) m.box('inox', 0.006, h - 0.012, 0.006, s * (w / 2 + 0.001), 0.006, d / 2 - 0.001, { r: 0.001 })
  const shelfY = h > 0.4 ? h * 0.52 : -1
  if (shelfY > 0) m.box('accent', w - 2 * f, 0.008, d - 0.02, 0, shelfY, 0.004, { r: 0.002 })
  const r = prng(Math.round(w * 100 + h * 10))
  const rows = shelfY > 0 ? [f, shelfY + 0.008] : [f]
  const room = shelfY > 0 ? Math.min(shelfY - f, h - f - shelfY - 0.008) : h - 2 * f
  for (const y of rows) {
    let x = -w / 2 + f + 0.015
    let k = Math.floor(r() * 4)
    while (x < w / 2 - f - 0.05) {
      const br = Math.min(0.022 + r() * 0.012, d * 0.3)
      bottle(m, x + br, y, 0, br, Math.min(room - 0.015, 0.11 + r() * 0.08), k++)
      x += br * 2 + 0.014 + r() * 0.03
    }
  }
  return m.list
}

export const R_BATH: Record<string, Builder> = { toilet, showerHead, showerBox, vessel, vanity, mirrorWall, bathCab, bathtub, niche }
