// Cozinha planejada: módulos com gola, tampos de mármore com cuba, ilha com cascata, torre de forno, coifa, adega, banquetas.
import * as THREE from 'three'
import type { Builder } from '../builders'
import { M, addHole, apron, rrect, split } from './kit'
import { door } from './joinery'

const T = 0.018

/** Torneira gourmet (pescoço de ganso) – base em (x, y, z), bica avançando em +z. */
export function faucet(m: M, x: number, y: number, z: number, slot: 'inox' | 'brass' | 'blackmetal' = 'inox', hgt = 0.34, reach = 0.2) {
  m.cyl(slot, 0.02, 0.024, 0.06, x, y, z, { seg: 24 })
  m.tube(slot, [[x, y + 0.05, z], [x, y + hgt * 0.7, z], [x, y + hgt, z + reach * 0.35], [x, y + hgt, z + reach * 0.8], [x, y + hgt * 0.82, z + reach]], 0.0105, { seg: 12 })
  m.cyl(slot, 0.017, 0.014, 0.04, x, y + hgt * 0.76, z + reach, { seg: 16 })
  m.cyl(slot, 0.008, 0.008, 0.07, x + 0.04, y + 0.06, z, { rot: [0, 0, Math.PI / 2 - 0.4], seg: 10 })
}

/** Cuba retangular de inox em um furo do tampo: paredes finas + fundo + ralo. */
export function basin(m: M, cx: number, topY: number, cz: number, bw: number, bd: number, depth: number, slot: 'inox' | 'accent' = 'inox') {
  const t = 0.006
  m.box(slot, bw, t, bd, cx, topY - depth, cz, { r: 0.002 })
  m.box(slot, bw, depth, t, cx, topY - depth, cz - bd / 2 + t / 2, { r: 0.002 })
  m.box(slot, bw, depth, t, cx, topY - depth, cz + bd / 2 - t / 2, { r: 0.002 })
  m.box(slot, t, depth, bd, cx - bw / 2 + t / 2, topY - depth, cz, { r: 0.002 })
  m.box(slot, t, depth, bd, cx + bw / 2 - t / 2, topY - depth, cz, { r: 0.002 })
  m.cyl('dark', 0.032, 0.032, 0.004, cx, topY - depth + t, cz, { seg: 24 })
  m.cyl('inox', 0.026, 0.026, 0.004, cx, topY - depth + t + 0.003, cz, { seg: 24 })
}

/** Cooktop de indução: vidro preto com as zonas impressas em traço fino e painel de toque. */
export function cooktop(m: M, cx: number, topY: number, cz: number, w = 0.58, d = 0.5) {
  m.box('screen', w, 0.006, d, cx, topY, cz, { r: 0.003 })
  const y = topY + 0.0067
  const ring = (x: number, z: number, r: number, t = 0.0022) => {
    const g = new THREE.RingGeometry(r - t, r, 72)
    g.rotateX(-Math.PI / 2)
    g.translate(x, y, z)
    m.geo('ink', g)
  }
  const kx = w / 0.58
  const kz = d / 0.5
  for (const [dx, dz, r] of [[-0.14, -0.11, 0.082], [0.14, -0.11, 0.064], [-0.14, 0.085, 0.064], [0.14, 0.085, 0.096]]) {
    const x = cx + dx * kx
    const z = cz + dz * kz
    ring(x, z, r * Math.min(kx, kz))
    m.box('ink', 0.018, 0.0006, 0.002, x, topY + 0.006, z)
    m.box('ink', 0.002, 0.0006, 0.018, x, topY + 0.006, z)
  }
  for (let i = 0; i < 5; i++) m.box('ink', 0.012, 0.0006, i === 0 ? 0.012 : 0.003, cx - 0.1 + i * 0.05, topY + 0.006, cz + d / 2 - 0.03)
  m.box('display', 0.03, 0.0006, 0.012, cx + 0.17, topY + 0.006, cz + d / 2 - 0.03)
}

function oven(m: M, x: number, y: number, z: number, w: number, h: number) {
  m.box('blackmetal', w - 0.02, h, 0.05, x, y, z, { r: 0.004 })
  m.box('screen', w - 0.1, h - 0.16, 0.006, x, y + 0.1, z + 0.026, { r: 0.003 })
  m.cyl('inox', 0.008, 0.008, w - 0.12, x, y + h - 0.06, z + 0.07, { rot: [0, 0, Math.PI / 2], seg: 14 })
  for (const dx of [-0.07, 0.07]) m.cyl('inox', 0.005, 0.005, 0.04, x + dx * 0 + (dx > 0 ? (w - 0.12) / 2 : -(w - 0.12) / 2), y + h - 0.06, z + 0.05, { rot: [Math.PI / 2, 0, 0], seg: 8 })
  m.box('dark', w - 0.2, 0.025, 0.004, x, y + 0.035, z + 0.027)
}

function towerModule(m: M, x: number, w: number, d: number, h: number, z = 0) {
  const pl = 0.1
  m.box('dark', w - 0.04, pl, d - 0.06, x, 0, z - 0.01)
  m.box('main', w, h - pl, d - T, x, pl, z - T / 2, { r: 0.003 })
  door(m, 'main', x, pl, z + d / 2 - T, w, 0.58, 't')
  oven(m, x, 0.74, z + d / 2 - 0.045, w, 0.58)
  oven(m, x, 1.36, z + d / 2 - 0.045, w, 0.36)
  door(m, 'main', x, 1.76, z + d / 2 - T, w, 0.22, 't')
  door(m, 'main', x, 2.0, z + d / 2 - T, w, h - 2.0, 't')
}

const kitchenLinear: Builder = (w, h, d, o) => {
  const m = new M()
  const baseH = 0.86
  const topT = 0.04
  const towerW = 0.62
  const rx0 = -w / 2 + towerW
  const runW = w - towerW
  const xc = rx0 + runW / 2
  towerModule(m, -w / 2 + towerW / 2, towerW, d, h - 0.1)
  // módulos baixos
  const { n, w: mw } = split(runW, 0.66)
  const sinkI = Math.min(1, n - 1)
  const cookI = Math.max(n - 2, sinkI + 1 > n - 1 ? n - 1 : n - 2)
  m.box('dark', runW - 0.04, 0.1, d - 0.06, xc, 0, -0.01)
  const sinkBW = Math.min(0.7, mw - 0.06)
  const sinkBD = Math.min(0.4, d - 0.24)
  carcass(m, rx0, w / 2, baseH, d, rx0 + mw * (sinkI + 0.5), sinkBW + 0.04, 0.24)
  for (let i = 0; i < n; i++) {
    const x = rx0 + mw * (i + 0.5)
    if (i === sinkI) {
      door(m, 'main', x - mw / 4, 0.1, d / 2 - T, mw / 2, baseH - 0.1, 't')
      door(m, 'main', x + mw / 4, 0.1, d / 2 - T, mw / 2, baseH - 0.1, 't')
    } else if (i === cookI) {
      door(m, 'main', x, 0.1, d / 2 - T, mw, 0.22, 't')
      door(m, 'main', x, 0.32, d / 2 - T, mw, baseH - 0.32, 't')
    } else {
      const hs = [0.2, 0.28, baseH - 0.1 - 0.48]
      let y = 0.1
      for (const hh of hs) {
        door(m, 'main', x, y, d / 2 - T, mw, hh, 't')
        y += hh
      }
    }
  }
  // tampo de mármore com furo da cuba e borda chanfrada
  const sx = rx0 + mw * (sinkI + 0.5)
  const cx = rx0 + mw * (cookI + 0.5)
  const shape = rrect(runW + 0.02, d + 0.02, 0.004, xc, -0.01)
  addHole(shape, sinkBW, sinkBD, 0.02, sx, -0.02 - 0.0)
  m.plan('accent', shape, topT, 0, baseH, 0, { bevel: 0.006 })
  basin(m, sx, baseH, 0.02, sinkBW, sinkBD, 0.18)
  faucet(m, sx, baseH + topT, -d / 2 + 0.07, 'inox', 0.36, 0.24)
  cooktop(m, cx, baseH + topT, 0.0, Math.min(0.58, mw - 0.05), Math.min(0.5, d - 0.14))
  // frontão de mármore e aéreos
  m.box('accent', runW, 0.62, 0.02, xc, baseH + topT, -d / 2 + 0.01, { r: 0.004 })
  const upY = baseH + topT + 0.62
  const upH = h - 0.1 - upY - 0.02
  const upD = 0.34
  const hoodW = 0.9
  const hx = cx
  const segs: [number, number][] = [[rx0, hx - hoodW / 2], [hx + hoodW / 2, w / 2]]
  for (const [a, b] of segs) {
    const sw = b - a
    if (sw < 0.2) continue
    const { n: un, w: uw } = split(sw, 0.62)
    m.box('main', sw, upH, upD - T, (a + b) / 2, upY, -d / 2 + (upD - T) / 2, { r: 0.003 })
    for (let i = 0; i < un; i++) door(m, 'main', a + uw * (i + 0.5), upY, -d / 2 + upD - T, uw, upH, 'bar')
    m.box('light', sw - 0.1, 0.008, 0.012, (a + b) / 2, upY - 0.005, -d / 2 + upD - 0.06)
  }
  // coifa slim com chaminé
  m.box('inox', hoodW, 0.09, 0.5, hx, upY + 0.0, -d / 2 + 0.25, { r: 0.012 })
  m.box('inox', 0.34, h - 0.1 - upY - 0.08, 0.3, hx, upY + 0.09, -d / 2 + 0.15, { r: 0.006 })
  m.box('dark', hoodW - 0.1, 0.006, 0.38, hx, upY - 0.004, -d / 2 + 0.28)
  // detalhes de bancada: fruteira, tábua de madeira e potes
  const fx = rx0 + mw * 0.5
  const top = baseH + topT
  m.lathe('ceramic', [[0, 0.004], [0.07, 0], [0.15, 0.04], [0.172, 0.085], [0.163, 0.087], [0.14, 0.048], [0.06, 0.016], [0, 0.015]], fx - 0.05, top, -0.08, { seg: 56 })
  const fruits: [number, number, number, 'lemon' | 'apple' | 'tangerine'][] = [[-0.05, 0.02, 0.0, 'apple'], [0.035, 0.022, 0.035, 'tangerine'], [-0.0, 0.02, -0.065, 'lemon'], [-0.105, 0.028, 0.025, 'tangerine'], [-0.045, 0.072, -0.01, 'apple']]
  for (const [dx, dy, dz, slot] of fruits) {
    const x = fx - 0.05 + dx
    const yy = top + 0.03 + dy
    const z = -0.08 + dz
    if (slot === 'lemon') m.sph(slot, 0.044, 0.031, 0.031, x, yy, z, { seg: 24, rot: [0, 0.7, 0.15] })
    else {
      m.sph(slot, 0.038, 0.035, 0.038, x, yy + 0.003, z, { seg: 24 })
      m.cyl('woodWalnut', 0.0022, 0.0022, 0.012, x, yy + 0.034, z, { seg: 6 })
    }
  }
  const bx = hx + hoodW / 2 + 0.3
  if (bx + 0.2 < w / 2) {
    m.box('woodOak', 0.36, 0.022, 0.25, bx, top, -0.08, { r: 0.008 })
    m.pillow('woodOak', 0.2, 0.09, 0.11, bx - 0.04, top + 0.064, -0.08, { n: 2.4, flat: 0.2, detail: 8 })
    m.lathe('glass', [[0, 0], [0.05, 0], [0.052, 0.13], [0.036, 0.145], [0, 0.145]], bx + 0.11, top + 0.022, -0.12, { seg: 28 })
    m.cyl('woodOak', 0.04, 0.04, 0.022, bx + 0.11, top + 0.167, -0.12, { seg: 28 })
  }
  void o
  return m.list
}

/** Corpo dos armários baixos com um vão livre sob a pia (para a cuba não atravessar a marcenaria). */
export function carcass(m: M, x0: number, x1: number, top: number, d: number, sinkX: number, sinkW: number, depth: number, z = -T / 2) {
  const d0 = d - T
  const a = sinkX - sinkW / 2
  const b = sinkX + sinkW / 2
  const block = (p: number, q: number) => {
    if (q - p > 0.004) m.box('main', q - p, top - 0.1, d0, (p + q) / 2, 0.1, z, { r: 0.003 })
  }
  block(x0, a)
  block(b, x1)
  m.box('main', sinkW, top - 0.1 - depth, d0, sinkX, 0.1, z)
  m.box('main', sinkW, depth, 0.016, sinkX, top - depth, z - d0 / 2 + 0.008)
  m.box('main', sinkW, depth, 0.016, sinkX, top - depth, z + d0 / 2 - 0.008)
}

const counterMarble: Builder = (w, h, d, o) => {
  const m = new M()
  const topT = 0.045
  const baseH = h - topT
  const ap = 0.2
  m.box('dark', w - 0.06, 0.1, d - 0.08, 0, 0, -0.02)
  m.box('main', w, baseH - 0.1 - ap, d - 0.05, 0, 0.1, -0.03, { r: 0.003 })
  const nd = split(w, 0.62).n
  for (let i = 0; i < nd; i++) door(m, 'main', -w / 2 + (w / nd) * (i + 0.5), 0.1, d / 2 - 0.05 - T + 0.0, w / nd, baseH - 0.1 - ap, i % 2 ? 'l' : 'r')
  apron(m, w + 0.02, d + 0.02, baseH, ap)
  const bw = Math.min(0.62, w * 0.45)
  const shape = rrect(w + 0.02, d + 0.02, 0.012, 0, -0.01)
  addHole(shape, bw, 0.38, 0.06, 0, -0.01)
  m.plan('accent', shape, topT, 0, baseH, 0.0, { bevel: 0.008 })
  // cuba esculpida no mesmo mármore: bacia rasa com fundo inclinado
  const depth = 0.17
  const floorY = baseH + topT - depth
  const wallH = baseH - floorY - 0.02
  const inW = bw - 0.016 // vão real do recorte (o chanfro avança 8 mm)
  const inD = 0.364
  m.box('accent', inW + 0.05, 0.02, inD + 0.05, 0, floorY, 0.01, { r: 0.008, grain: 'x' })
  for (const s of [-1, 1]) m.box('accent', 0.02, wallH, inD + 0.04, s * (inW / 2 + 0.01), floorY + 0.02, 0.01, { r: 0.002, grain: 'x' })
  for (const s of [-1, 1]) m.box('accent', inW, wallH, 0.02, 0, floorY + 0.02, 0.01 + s * (inD / 2 + 0.01), { r: 0.002, grain: 'x' })
  m.cyl('brass', 0.03, 0.03, 0.004, 0, floorY + 0.02, 0.01, { seg: 24 })
  if (o.back !== 0) m.box('accent', w + 0.02, 0.4, 0.02, 0, h, -d / 2 + 0.0, { r: 0.004 })
  faucet(m, 0, h, -d / 2 + 0.07, 'brass', 0.3, 0.2)
  return m.list
}

const islandWaterfall: Builder = (w, h, d) => {
  const m = new M()
  const topT = 0.045
  const baseH = h - topT
  const wf = 0.045
  const cabD = d - 0.36
  const cz = d / 2 - cabD / 2
  // cascata nas laterais (peças em esquadro)
  for (const s of [-1, 1]) m.box('accent', wf, h, d, s * (w / 2 - wf / 2), 0, 0, { r: 0.004 })
  m.box('accent', w - 2 * wf + 0.002, topT, d, 0, baseH, 0, { r: 0.004 })
  // corpo em marcenaria entre as cascatas
  m.box('dark', w - 2 * wf - 0.06, 0.1, cabD - 0.06, 0, 0, cz)
  m.box('main', w - 2 * wf, baseH - 0.1, cabD - T, 0, 0.1, cz - T / 2, { r: 0.003 })
  const nd = split(w - 2 * wf, 0.62).n
  const dw = (w - 2 * wf) / nd
  for (let i = 0; i < nd; i++) {
    const x = -(w - 2 * wf) / 2 + dw * (i + 0.5)
    const hs = [0.22, 0.26, baseH - 0.1 - 0.48]
    let y = 0.1
    for (const hh of hs) {
      door(m, 'main', x, y, d / 2 - T, dw, hh, 't')
      y += hh
    }
  }
  // fundo do lado do balcão: painel
  m.box('main', w - 2 * wf, baseH - 0.1, T, 0, 0.1, -d / 2 + 0.36, { r: 0.003 })
  m.box('light', w - 0.3, 0.008, 0.012, 0, baseH - 0.01, -d / 2 + 0.4)
  // cooktop de indução embutido
  cooktop(m, 0, h, cz - 0.0 - 0.0, 0.76, 0.5)
  return m.list
}

const sinkInox: Builder = (w, h, d) => {
  const m = new M()
  const topT = 0.04
  const baseH = h - topT
  m.box('dark', w - 0.06, 0.1, d - 0.08, 0, 0, -0.02)
  const bw = 0.4
  const b1x = -w / 2 + 0.2 + bw / 2 + 0.2
  const bw2 = bw * 0.78
  const span0 = b1x - bw / 2
  const span1 = b1x + bw / 2 + 0.03 + bw2
  carcass(m, -w / 2, w / 2, baseH, d - 0.032, (span0 + span1) / 2, span1 - span0 + 0.04, 0.23, -0.03)
  const nd = split(w, 0.6).n
  for (let i = 0; i < nd; i++) door(m, 'main', -w / 2 + (w / nd) * (i + 0.5), 0.1, d / 2 - 0.05 - T, w / nd, baseH - 0.1, i % 2 ? 'l' : 'r')
  const shape = rrect(w + 0.01, d + 0.01, 0.004, 0, 0)
  addHole(shape, bw, d - 0.2, 0.02, b1x, -0.02)
  addHole(shape, bw * 0.78, d - 0.2, 0.02, b1x + bw / 2 + 0.03 + bw * 0.39, -0.02)
  m.plan('inox', shape, topT, 0, baseH, 0, { bevel: 0.004 })
  basin(m, b1x, baseH, 0.02, bw, d - 0.2, 0.16)
  basin(m, b1x + bw / 2 + 0.03 + bw * 0.39, baseH, 0.02, bw * 0.78, d - 0.2, 0.12)
  // escorredor com sulcos
  const dx0 = -w / 2 + 0.03
  for (let i = 0; i < 9; i++) m.box('dark', 0.34, 0.003, 0.004, dx0 + 0.18, baseH + topT, -d / 2 + 0.1 + i * 0.045 * 0 + (i * (d - 0.2)) / 8, { r: 0.0008 })
  m.box('inox', w, 0.1, 0.018, 0, baseH + topT, -d / 2 + 0.009, { r: 0.004 })
  faucet(m, b1x + bw / 2 + 0.015, baseH + topT, -d / 2 + 0.06, 'inox', 0.34, 0.26)
  return m.list
}

const upperLift: Builder = (w, h, d) => {
  const m = new M()
  const { n, w: uw } = split(w, 0.9)
  m.box('main', w, h, d - T, 0, 0, -T / 2, { r: 0.003 })
  for (let i = 0; i < n; i++) {
    m.box('accent', uw - 0.004, h - 0.004, T, -w / 2 + uw * (i + 0.5), 0.002, d / 2 - T / 2, { r: 0.0025 })
    m.box('blackmetal', uw - 0.02, 0.012, 0.012, -w / 2 + uw * (i + 0.5), 0.0, d / 2 - 0.0, { r: 0.002 })
  }
  m.box('light', w - 0.1, 0.008, 0.012, 0, -0.006, d / 2 - 0.08)
  return m.list
}

const towerOven: Builder = (w, h, d) => {
  const m = new M()
  towerModule(m, 0, w, d, h)
  return m.list
}

const fridgeBuiltIn: Builder = (w, h, d) => {
  const m = new M()
  const fw = 0.92
  const sideW = (w - fw) / 2
  m.box('dark', w - 0.04, 0.1, d - 0.06, 0, 0, -0.02)
  // armários laterais altos e ponte
  for (const s of [-1, 1]) {
    m.box('main', sideW, h - 0.1, d - 0.04, s * (fw / 2 + sideW / 2), 0.1, -0.02, { r: 0.003 })
    door(m, 'main', s * (fw / 2 + sideW / 2), 0.1, d / 2 - 0.04, sideW, h - 0.1, s < 0 ? 'r' : 'l')
  }
  m.box('main', fw, h - 2.0, d - 0.04, 0, 2.0, -0.02, { r: 0.003 })
  const bn = 2
  for (let i = 0; i < bn; i++) door(m, 'main', -fw / 2 + (fw / bn) * (i + 0.5), 2.0, d / 2 - 0.04, fw / bn, h - 2.0, 'none')
  // geladeira inox French door
  const fh = 1.88
  const fd = d - 0.1
  m.box('inox', fw - 0.02, fh - 0.1, fd, 0, 0.1, -0.02, { r: 0.012 })
  m.box('inox', fw / 2 - 0.012, fh * 0.62, 0.04, -fw / 4, 0.1 + fh * 0.36 - 0.1 + 0.1, fd / 2 - 0.0 - 0.02, { r: 0.008 })
  m.box('inox', fw / 2 - 0.012, fh * 0.62, 0.04, fw / 4, 0.1 + fh * 0.36 - 0.1 + 0.1, fd / 2 - 0.0 - 0.02, { r: 0.008 })
  m.box('inox', fw - 0.03, fh * 0.34, 0.04, 0, 0.1, fd / 2 - 0.0 - 0.02, { r: 0.008 })
  for (const s of [-1, 1]) m.cyl('inox', 0.012, 0.012, 0.7, s * 0.04, 1.0, fd / 2 + 0.06, { seg: 14 })
  m.cyl('inox', 0.012, 0.012, 0.5, 0, 0.55, fd / 2 + 0.06, { rot: [0, 0, Math.PI / 2], seg: 14 })
  m.box('dark', 0.02, 0.004, 0.004, 0, 1.55, fd / 2 + 0.003)
  return m.list
}

const wineFridge: Builder = (w, h, d) => {
  const m = new M()
  m.box('blackmetal', w, h, d - 0.04, 0, 0, -0.02, { r: 0.006 })
  m.box('glass', w - 0.06, h - 0.1, 0.01, 0, 0.05, d / 2 - 0.02, { r: 0.003 })
  const rows = 4
  for (let r = 0; r < rows; r++) {
    m.box('main', w - 0.08, 0.012, d - 0.1, 0, 0.1 + r * ((h - 0.2) / rows), -0.02)
    const n = Math.floor((w - 0.12) / 0.085)
    for (let i = 0; i < n; i++) m.cyl(i % 2 ? 'foliage' : 'dark', 0.03, 0.03, d * 0.6, -((n - 1) * 0.085) / 2 + i * 0.085, 0.14 + r * ((h - 0.2) / rows) + 0.03, -0.02, { rot: [Math.PI / 2, 0, 0], seg: 14 })
  }
  m.box('light', w - 0.1, 0.006, 0.012, 0, h - 0.06, d / 2 - 0.06)
  m.cyl('inox', 0.007, 0.007, h * 0.6, w / 2 - 0.03, h * 0.5, d / 2 + 0.01, { seg: 12 })
  return m.list
}

const barStool: Builder = (w, h) => {
  const m = new M()
  const r = w / 2
  const sy = h - 0.02
  m.pillow('main', w, 0.09, w, 0, sy - 0.03, 0, { n: 3.2, flat: 0.25, detail: 10 })
  m.cyl('blackmetal', r * 0.82, r * 0.82, 0.03, 0, sy - 0.1, 0, { seg: 40 })
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    m.tube('blackmetal', [[Math.sin(a) * r * 0.62, sy - 0.1, Math.cos(a) * r * 0.62], [Math.sin(a) * r * 0.8, sy * 0.5, Math.cos(a) * r * 0.8], [Math.sin(a) * r * 1.0, 0.0, Math.cos(a) * r * 1.0]], 0.0125, { caps: true, seg: 10 })
  }
  m.torus('brass', r * 0.86, 0.01, 0, sy * 0.36, 0, { rot: [Math.PI / 2, 0, 0], seg: 48 })
  // encosto curvo baixo
  m.tube('blackmetal', [[-r * 0.8, sy - 0.02, -r * 0.5], [-r * 0.55, sy + 0.1, -r * 0.85], [r * 0.55, sy + 0.1, -r * 0.85], [r * 0.8, sy - 0.02, -r * 0.5]], 0.011, { caps: true })
  void h
  return m.list
}

const woodStool: Builder = (w, h) => {
  const m = new M()
  const r = w / 2
  m.lathe('main', [[0.0, h - 0.045], [r * 0.9, h - 0.045], [r, h - 0.035], [r, h - 0.015], [r * 0.9, h], [0.0, h]], 0, 0, 0, { seg: 48 })
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    const tx = Math.sin(a)
    const tz = Math.cos(a)
    m.lathe('main', [[0.012, 0], [0.018, 0.05], [0.026, 0.14], [0.02, 0.3], [0.028, h * 0.55], [0.02, h - 0.05]], tx * r * 0.62, 0.0, tz * r * 0.62, { seg: 20, rot: [-tz * 0.1, 0, tx * 0.1] })
  }
  m.torus('main', r * 0.7, 0.012, 0, h * 0.3, 0, { rot: [Math.PI / 2, 0, 0], seg: 40 })
  return m.list
}

const hoodIsland: Builder = (w, h) => {
  const m = new M()
  const r = w / 2
  m.lathe('inox', [[r, 0], [r, 0.04], [r * 0.9, 0.12], [r * 0.5, 0.2], [r * 0.38, 0.22], [r * 0.34, 0.24], [r * 0.34, h], [r * 0.3, h], [r * 0.3, 0.26], [r * 0.34, 0.22]], 0, 0, 0, { seg: 64 })
  m.cyl('dark', r * 0.93, r * 0.93, 0.004, 0, -0.002, 0, { seg: 48 })
  m.cyl('light', r * 0.7, r * 0.7, 0.003, 0, -0.004, 0, { seg: 48 })
  return m.list
}

export const KITCHEN = { kitchenLinear, counterMarble, islandWaterfall, sinkInox, upperLift, towerOven, fridgeBuiltIn, wineFridge, barStool, woodStool, hoodIsland }
void THREE
