// Banheiro: bancadas de mármore com cuba esculpida, gabinetes suspensos, lavatório de coluna, vaso suspenso,
// banheira oval, box walk-in com perfil preto, espelhos e toalheiro.
import * as THREE from 'three'
import type { Builder } from '../builders'
import { M, addHole, apron, rrect } from './kit'
import { door, } from './joinery'
import { faucet } from './kitchen'

/** Cuba oval esculpida no tampo (bacia de revolução achatada em z). */
function ovalBowl(m: M, cx: number, topY: number, cz: number, rx: number, rz: number, depth: number, slot: 'accent' | 'ceramic') {
  const R = 1
  const prof: [number, number][] = [[R, 0], [R * 0.98, -depth * 0.25], [R * 0.9, -depth * 0.65], [R * 0.7, -depth * 0.92], [R * 0.4, -depth], [0.03, -depth]]
  m.lathe(slot, prof, cx, topY, cz, { seg: 56, sx: rx, sz: rz })
  m.cyl('inox', 0.024, 0.024, 0.004, cx, topY - depth + 0.001, cz, { seg: 24 })
}

const vanityMarble: Builder = (w, h, d, o) => {
  const m = new M()
  const topT = 0.04
  const gap = 0.28
  const ap = 0.17
  const cabH = h - topT - gap - ap
  const double = !!o.double
  // gabinete suspenso com gola e LED por baixo
  m.box('main', w - 0.02, cabH, d - 0.06, 0, gap, -0.03, { r: 0.006 })
  const n = double ? 4 : Math.max(2, Math.round(w / 0.5))
  for (let i = 0; i < n; i++) {
    const rows = i % 2 === 0 || double ? 2 : 1
    const x = -(w - 0.02) / 2 + ((w - 0.02) / n) * (i + 0.5)
    for (let r = 0; r < rows; r++) door(m, 'main', x, gap + (cabH / rows) * r, d / 2 - 0.03 - 0.018, (w - 0.02) / n, cabH / rows, 't')
  }
  m.box('light', w - 0.2, 0.008, 0.012, 0, gap - 0.01, d / 2 - 0.12)
  // tampo de mármore com bacia esculpida
  const shape = rrect(w + 0.02, d + 0.01, 0.01, 0, 0)
  const nb = double ? 2 : 1
  const bx = (i: number) => (nb === 1 ? 0 : (i === 0 ? -1 : 1) * (w / 4))
  const rx = double ? 0.25 : Math.min(0.28, w * 0.28)
  const rz = 0.19
  for (let i = 0; i < nb; i++) addHole(shape, rx * 2 - 0.0, rz * 2, Math.min(rx, rz) * 0.98, bx(i), -0.0)
  m.plan('accent', shape, topT, 0, h - topT, 0, { bevel: 0.006 })
  apron(m, w + 0.02, d + 0.01, h - topT, ap)
  for (let i = 0; i < nb; i++) {
    ovalBowl(m, bx(i), h - 0.004, 0, rx, rz, 0.13, 'accent')
    faucet(m, bx(i), h, -d / 2 + 0.07, 'brass', 0.22, 0.14)
  }
  m.box('accent', w + 0.02, 0.18, 0.02, 0, h, -d / 2 + 0.0, { r: 0.004 })
  return m.list
}

const vanityVessel: Builder = (w, h, d) => {
  const m = new M()
  const topT = 0.035
  const cabH = h - topT - 0.18
  m.box('main', w, cabH, d, 0, 0.18, 0, { r: 0.006, grain: 'y' })
  m.box('dark', w - 0.06, 0.18, d - 0.06, 0, 0, 0)
  m.box('accent', w + 0.03, topT, d + 0.02, 0, h - topT, 0.0, { r: 0.01 })
  door(m, 'main', -w / 4, 0.18, d / 2 - 0.018, w / 2, cabH, 'r')
  door(m, 'main', w / 4, 0.18, d / 2 - 0.018, w / 2, cabH, 'l')
  // cuba de apoio redonda com borda fina
  m.lathe('ceramic', [[0.0, 0], [0.12, 0.0], [0.17, 0.04], [0.2, 0.11], [0.205, 0.15], [0.198, 0.15], [0.19, 0.12], [0.16, 0.06], [0.1, 0.02], [0.0, 0.015]], 0, h, 0.02, { seg: 60 })
  m.cyl('inox', 0.022, 0.022, 0.003, 0, h + 0.017, 0.02, { seg: 20 })
  faucet(m, 0, h, -d / 2 + 0.06, 'blackmetal', 0.34, 0.2)
  return m.list
}

const pedestalSink: Builder = (w, h, d) => {
  const m = new M()
  // coluna + bacia (revolução, elíptica)
  m.lathe('ceramic', [[0.0, 0], [0.09, 0.0], [0.1, 0.04], [0.07, 0.2], [0.065, 0.5], [0.09, 0.66], [0.0, 0.66]], 0, 0, -d / 2 + 0.13, { seg: 40 })
  const by = h - 0.15
  m.lathe('ceramic', [[0.0, 0], [0.12, 0.0], [0.2, 0.03], [0.26, 0.09], [0.275, 0.15], [0.262, 0.15], [0.25, 0.1], [0.19, 0.06], [0.1, 0.045], [0.0, 0.04]], 0, by, 0.0, { seg: 56, sx: w / 0.56, sz: d / 0.52 })
  m.cyl('inox', 0.024, 0.024, 0.004, 0, by + 0.04, 0.0, { seg: 20 })
  faucet(m, 0, by + 0.14, -d / 2 + 0.09, 'inox', 0.17, 0.13)
  return m.list
}

const toiletWall: Builder = (w, h, d) => {
  const m = new M()
  const sy = 0.38 // altura do assento
  // caixa embutida (carenagem) + placa de acionamento
  m.box('ceramic', w + 0.06, 1.0, 0.16, 0, 0.0, -d / 2 + 0.08, { r: 0.012 })
  m.box('inox', 0.2, 0.12, 0.008, 0, 0.82, -d / 2 + 0.165, { r: 0.004 })
  m.cyl('dark', 0.025, 0.025, 0.004, -0.04, 0.88, -d / 2 + 0.17, { rot: [Math.PI / 2, 0, 0], seg: 20 })
  m.cyl('dark', 0.018, 0.018, 0.004, 0.045, 0.88, -d / 2 + 0.17, { rot: [Math.PI / 2, 0, 0], seg: 20 })
  // bacia: corpo suave suspenso
  m.pillow('ceramic', w, 0.34, d - 0.16, 0, sy - 0.08, 0.06, { n: 2.4, flat: 0.1, detail: 14 })
  m.box('ceramic', w * 0.6, 0.12, 0.2, 0, sy - 0.12, -d / 2 + 0.24, { r: 0.04 })
  // aro/assento e tampa
  const seat = new THREE.Shape()
  const ell = (rx: number, rz: number, steps = 60, rev = false) => {
    const pts: [number, number][] = []
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2 * (rev ? -1 : 1)
      pts.push([Math.cos(a) * rx, Math.sin(a) * rz])
    }
    return pts
  }
  const outer = ell(w / 2 - 0.005, (d - 0.16) / 2 + 0.01)
  seat.moveTo(outer[0][0], outer[0][1])
  outer.forEach(([x, y], i) => i && seat.lineTo(x, y))
  const hole = new THREE.Path()
  const inner = ell(w / 2 - 0.07, (d - 0.16) / 2 - 0.07)
  hole.moveTo(inner[0][0], inner[0][1])
  inner.forEach(([x, y], i) => i && hole.lineTo(x, y))
  seat.holes.push(hole)
  m.plan('white', seat, 0.03, 0, sy, 0.06, { bevel: 0.01 })
  // lâmina de água / interior
  m.cyl('dark', w / 2 - 0.075, w / 2 - 0.09, 0.01, 0, sy - 0.04, 0.06, { seg: 40, rot: undefined }).geo!.scale(1, 1, 1)
  return m.list
}

const tubFree: Builder = (w, h, d, o) => {
  const m = new M()
  const prof: [number, number][] = [[0.28, 0.0], [0.36, 0.015], [0.46, 0.22], [0.5, 0.46], [0.495, h - 0.02], [0.48, h], [0.455, h - 0.02], [0.45, h - 0.1], [0.42, 0.28], [0.3, 0.1], [0.0, 0.08]]
  m.lathe('ceramic', prof, 0, 0, 0, { seg: 72, sx: w, sz: d })
  m.lathe('ceramic', [[0.0, 0.0], [0.29, 0.0], [0.29, 0.012], [0.0, 0.012]], 0, 0.0, 0.0, { seg: 40, sx: w * 0.95, sz: d * 0.95 })
  m.cyl('inox', 0.03, 0.03, 0.005, 0.26 * w, 0.085, 0, { seg: 20 })
  // torneira de piso (bica + chuveirinho)
  const fz = o.noFaucet ? 9 : 0
  if (!fz) {
    const x = w / 2 + 0.16
    m.cyl('inox', 0.022, 0.022, 0.78, x, 0.0, 0.0, { seg: 20 })
    m.tube('inox', [[x, 0.78, 0], [x - 0.04, 0.86, 0], [x - 0.14, 0.88, 0], [x - 0.24, 0.8, 0]], 0.013, { caps: true })
    m.cyl('inox', 0.011, 0.011, 0.14, x + 0.05, 0.58, 0.0, { rot: [0, 0, Math.PI / 2 - 0.3], seg: 12 })
  }
  return m.list
}

const showerWalkin: Builder = (w, h, d) => {
  const m = new M()
  const fh = h - 0.1
  // piso do box (com caimento visual) e ralo linear
  m.box('main', w, 0.012, d, 0, 0, 0, { r: 0.002 })
  m.box('inox', w - 0.2, 0.014, 0.04, 0, 0.0, d / 2 - 0.12, { r: 0.002 })
  // vidro fixo + perfil preto
  m.box('glass', 0.01, fh - 0.012, d * 0.92, w / 2 - 0.03, 0.021, 0.0)
  m.box('blackmetal', 0.03, fh, 0.03, w / 2 - 0.03, 0.01, d * 0.46, { r: 0.004 })
  m.box('blackmetal', 0.03, 0.03, d * 0.92, w / 2 - 0.03, fh - 0.01, 0.0, { r: 0.004 })
  m.box('blackmetal', 0.03, 0.03, d * 0.92, w / 2 - 0.03, 0.01, 0.0, { r: 0.004 })
  m.box('blackmetal', 0.03, 0.03, d * 0.92, w / 2 - 0.03, fh * 0.5, 0.0, { r: 0.004, rot: undefined })
  m.cyl('blackmetal', 0.008, 0.008, w - 0.12, 0.0, fh - 0.06, d * 0.46, { rot: [0, 0, Math.PI / 2], seg: 12 }) // barra de fixação
  // chuveiro de teto/parede (ducha tipo chuva) + ducha manual
  m.tube('blackmetal', [[-w / 2 + 0.03, 1.95, -d / 2 + 0.03], [-w / 2 + 0.03, 2.1, -d / 2 + 0.03], [-w / 2 + 0.2, 2.1, -d / 2 + 0.2], [-w / 2 + 0.4, 2.1, -d / 2 + 0.4]], 0.011, { caps: true })
  m.lathe('blackmetal', [[0.0, 0.0], [0.13, 0.0], [0.14, 0.012], [0.12, 0.02], [0.0, 0.02]], -w / 2 + 0.4, 2.075, -d / 2 + 0.4, { seg: 40 })
  m.cyl('dark', 0.12, 0.12, 0.004, -w / 2 + 0.4, 2.071, -d / 2 + 0.4, { seg: 40 })
  m.cyl('blackmetal', 0.012, 0.012, 0.9, -w / 2 + 0.03, 1.0, -d / 2 + 0.02, { seg: 10 })
  m.cyl('blackmetal', 0.03, 0.03, 0.14, -w / 2 + 0.03, 1.15, -d / 2 + 0.06, { rot: [Math.PI / 2, 0, 0], seg: 14 })
  // nicho embutido
  m.box('dark', 0.5, 0.3, 0.02, 0.0, 1.0, -d / 2 + 0.01)
  m.box('accent', 0.5, 0.015, 0.1, 0.0, 0.99, -d / 2 + 0.06)
  m.box('light', 0.46, 0.006, 0.01, 0.0, 1.29, -d / 2 + 0.05)
  return m.list
}

function arch(wd: number, ht: number): THREE.Shape {
  const s = new THREE.Shape()
  const r = wd / 2
  s.moveTo(-r, 0)
  s.lineTo(r, 0)
  s.lineTo(r, ht - r)
  s.absarc(0, ht - r, r, 0, Math.PI, false)
  s.lineTo(-r, 0)
  return s
}

const mirrorRound: Builder = (w, h, d) => {
  const m = new M()
  m.cyl('mirror', w / 2, w / 2, 0.012, 0, h / 2, 0.0, { rot: [Math.PI / 2, 0, 0], seg: 80 })
  m.torus('blackmetal', w / 2 + 0.006, 0.01, 0, h / 2, 0.003, { rot: [0, 0, 0], seg: 80 })
  m.torus('light', w / 2 + 0.012, 0.008, 0, h / 2, -0.012, { rot: [0, 0, 0], seg: 80 })
  void d
  return m.list
}

const mirrorArch: Builder = (w, h, d) => {
  const m = new M()
  const sh = arch(w, h)
  m.prof('mirror', sh, 0.012, 0, 0, 0.0, { bevel: 0.002 })
  const outer = arch(w + 0.04, h + 0.02)
  const hole = new THREE.Path()
  const r = w / 2
  hole.moveTo(-r, 0.0)
  hole.lineTo(-r, h - r)
  hole.absarc(0, h - r, r, Math.PI, 0, true)
  hole.lineTo(r, 0.0)
  hole.lineTo(-r, 0.0)
  outer.holes.push(hole)
  m.prof('brass', outer, 0.03, 0, -0.01, -0.004, { bevel: 0.004 })
  void d
  return m.list
}

const mirrorOrganic: Builder = (w, h) => {
  const m = new M()
  const pts: THREE.Vector2[] = []
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2
    const k = 1 + 0.07 * Math.sin(a * 2 + 0.6) + 0.04 * Math.sin(a * 3 + 1.3) + 0.03 * Math.cos(a * 5)
    pts.push(new THREE.Vector2(Math.cos(a) * (w / 2) * k, Math.sin(a) * (h / 2) * k + h / 2))
  }
  const sh = new THREE.Shape(pts)
  m.prof('mirror', sh, 0.014, 0, 0, 0.0, { bevel: 0.003 })
  m.prof('light', new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x * 1.04, (p.y - h / 2) * 1.04 + h / 2))), 0.004, 0, 0, -0.012)
  return m.list
}

const towelRail: Builder = (w, h, d) => {
  const m = new M()
  for (const s of [-1, 1]) m.cyl('blackmetal', 0.014, 0.014, h, s * (w / 2 - 0.014), 0, 0, { seg: 14 })
  const n = 9
  for (let i = 0; i < n; i++) m.cyl('blackmetal', 0.009, 0.009, w - 0.028, 0, 0.12 + (i * (h - 0.24)) / (n - 1), 0, { rot: [0, 0, Math.PI / 2], seg: 10 })
  for (const s of [-1, 1]) for (const y of [0.05, h - 0.05]) m.cyl('blackmetal', 0.011, 0.011, d, s * (w / 2 - 0.014), y, -d / 2 + 0.0, { rot: [Math.PI / 2, 0, 0], seg: 10 })
  return m.list
}

const floorMirror: Builder = (w, h, d) => {
  const m = new M()
  const sh = arch(w, h)
  m.prof('mirror', sh, 0.012, 0, 0.0, 0.0, { bevel: 0.002 })
  const outer = arch(w + 0.06, h + 0.03)
  const r = w / 2
  const hole = new THREE.Path()
  hole.moveTo(-r, 0)
  hole.lineTo(-r, h - r)
  hole.absarc(0, h - r, r, Math.PI, 0, true)
  hole.lineTo(r, 0)
  hole.lineTo(-r, 0)
  outer.holes.push(hole)
  m.prof('wood', outer, 0.04, 0, 0, 0.0, { bevel: 0.006 })
  // apoio traseiro inclinado (espelho encostado na parede)
  m.cyl('wood', 0.012, 0.012, h * 0.7, 0, h * 0.35, -0.18, { rot: [0.25, 0, 0], seg: 10 })
  void d
  return m.list
}

export const BATH = { vanityMarble, vanityVessel, pedestalSink, toiletWall, tubFree, showerWalkin, mirrorRound, mirrorArch, mirrorOrganic, towelRail, floorMirror }
