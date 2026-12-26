// Quarto e escritório: camas estofadas com roupa de cama, guarda-roupas, criados, cômodas,
// escrivaninha, cadeira giratória, espelhos e penteadeira.
import * as THREE from 'three'
import type { Builder } from '../builders'
import { M, split } from './kit'
import { dressBed } from './beds'
import { barPull, knob, legs } from './r-common'

/** Cabeceira em gomos verticais estofados. */
function channelBoard(m: M, w: number, y0: number, y1: number, z: number, depth = 0.085) {
  const n = Math.max(3, Math.round(w / 0.22))
  const cw = w / n
  const hh = y1 - y0
  for (let i = 0; i < n; i++) m.cushion('main', cw - 0.002, hh, depth, -w / 2 + cw * (i + 0.5), y0 + hh / 2, z, { r: Math.min(0.038, depth / 2 - 0.004), puff: 0.006, puffSide: 0.012 })
}

const bed: Builder = (w, h, d) => {
  const m = new M()
  const legH = 0.09
  legs(m, 'woodWalnut', w - 0.12, d - 0.14, legH + 0.01, 0.022, 0.036, 0.01)
  channelBoard(m, w, legH, h, -d / 2 + 0.047)
  m.cushion('main', w - 0.01, 0.24, d - 0.095, 0, legH + 0.12, 0.045, { r: 0.035, puff: 0, puffSide: 0.002, welt: true })
  dressBed(m, { mw: w - 0.11, zHead: -d / 2 + 0.095, zFoot: d / 2 - 0.055, y0: legH + 0.22, thick: 0.2, euro: w > 1.2, throwBlanket: true, deco: 'main' })
  return m.list
}

const headboard: Builder = (w, h, d) => {
  const m = new M()
  const y0 = Math.min(0.3, h * 0.25)
  channelBoard(m, w, y0, h, 0, d)
  for (const s of [-1, 1]) m.box('blackmetal', 0.05, y0 + 0.06, 0.03, s * (w / 2 - 0.14), 0, -d / 2 + 0.015, { r: 0.004 })
  return m.list
}

const wardrobe: Builder = (w, h, d) => {
  const m = new M()
  const plinth = 0.08
  const n = Math.max(2, Math.round(w / 0.5))
  const dw = w / n
  m.box('dark', w - 0.05, plinth, d - 0.07, 0, 0, -0.012)
  m.box('main', w, h - plinth, d - 0.024, 0, plinth, -0.012, { r: 0.003, grain: 'y' })
  m.box('dark', w - 0.006, h - plinth - 0.012, 0.004, 0, plinth + 0.006, d / 2 - 0.022)
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + dw * (i + 0.5)
    m.box('main', dw - 0.005, h - plinth - 0.008, 0.02, x, plinth + 0.004, d / 2 - 0.01, { r: 0.0025, grain: 'y' })
    // puxadores aos pares, junto à abertura
    const side = i % 2 === 0 ? 1 : -1
    const hx = x + side * (dw / 2 - 0.038)
    barPull(m, 'inox', hx, Math.min(1.08, h * 0.45), d / 2, Math.min(0.42, h * 0.2), true)
  }
  return m.list
}

/** Gaveta com fresta e puxador. */
function drawer(m: M, x: number, y: number, z: number, w: number, hh: number, pull: 'knob' | 'bar') {
  m.box('main', w - 0.006, hh - 0.006, 0.018, x, y + 0.003, z - 0.009, { r: 0.003 })
  if (pull === 'knob') knob(m, 'brass', x, y + hh / 2, z, 0.014)
  else barPull(m, 'brass', x, y + hh * 0.66, z, Math.min(0.2, w * 0.36))
}

const nightstand: Builder = (w, h, d) => {
  const m = new M()
  const legH = Math.min(0.15, h * 0.3)
  legs(m, 'woodWalnut', w - 0.05, d - 0.06, legH + 0.004, 0.011, 0.02, 0.025)
  const bh = h - legH
  m.box('main', w, 0.022, d, 0, h - 0.022, 0, { r: 0.008 })
  m.box('main', w - 0.012, bh - 0.022, d - 0.028, 0, legH, -0.01, { r: 0.008 })
  const fh = (bh - 0.05) / 2
  for (let i = 0; i < 2; i++) drawer(m, 0, legH + 0.016 + fh * i, d / 2 - 0.004, w - 0.035, fh, 'knob')
  return m.list
}

const dresser: Builder = (w, h, d, o) => {
  const m = new M()
  const rows = (o.rows as number) ?? 3
  const legH = Math.min(0.14, h * 0.18)
  legs(m, 'woodWalnut', w - 0.09, d - 0.08, legH + 0.004, 0.014, 0.026, 0.03)
  const bh = h - legH
  m.box('main', w + 0.008, 0.026, d, 0, h - 0.026, 0, { r: 0.008 })
  m.box('main', w, bh - 0.026, d - 0.03, 0, legH, -0.01, { r: 0.006 })
  const cols = w > 1.3 ? 2 : 1
  const cw = (w - 0.03) / cols
  const fh = (bh - 0.058) / rows
  for (let c = 0; c < cols; c++) for (let i = 0; i < rows; i++) drawer(m, -(w - 0.03) / 2 + cw * (c + 0.5), legH + 0.018 + fh * i, d / 2 - 0.006, cw, fh, 'bar')
  return m.list
}

const desk: Builder = (w, h, d) => {
  const m = new M()
  const topT = 0.03
  m.box('main', w, topT, d, 0, h - topT, 0, { r: 0.008 })
  const pw = Math.min(0.42, w * 0.32)
  const px = w / 2 - pw / 2 - 0.035
  const ph = h - topT - 0.1
  legs(m, 'blackmetal', pw - 0.05, d - 0.14, 0.102, 0.009, 0.015, 0.01)
  m.list.slice(-4).forEach((p) => p.geo!.translate(px, 0, 0))
  m.box('accent', pw, ph, d - 0.07, px, 0.1, -0.012, { r: 0.006 })
  const fh = (ph - 0.02) / 3
  for (let i = 0; i < 3; i++) {
    const y = 0.11 + fh * i
    m.box('accent', pw - 0.02, fh - 0.006, 0.016, px, y, d / 2 - 0.04, { r: 0.003 })
    barPull(m, 'blackmetal', px, y + fh * 0.68, d / 2 - 0.032, pw * 0.4)
  }
  // pés em U de aço no outro lado
  const x = -w / 2 + 0.07
  m.tube('blackmetal', [[x, h - topT - 0.01, -d / 2 + 0.06], [x, 0.016, -d / 2 + 0.05], [x, 0.016, d / 2 - 0.05], [x, h - topT - 0.01, d / 2 - 0.06]], 0.016, { seg: 12, tension: 0.04 })
  m.box('blackmetal', w - pw - 0.14, 0.05, 0.016, (x + px - pw / 2) / 2, h - topT - 0.05, -d / 2 + 0.07, { r: 0.003 })
  // passa-fio
  m.cyl('blackmetal', 0.034, 0.034, 0.004, -w * 0.28, h - 0.001, -d / 2 + 0.09, { seg: 28 })
  return m.list
}

const officeChair: Builder = (w, h, d) => {
  const m = new M()
  const R = Math.min(w, d) * 0.5 - 0.02
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 5
    const cx = Math.sin(a) * R
    const cz = Math.cos(a) * R
    m.strut('blackmetal', [0, 0.1, 0], [cx, 0.066, cz], 0.026, 0.016, { seg: 12 })
    m.cyl('blackmetal', 0.012, 0.012, 0.036, cx, 0.042, cz, { seg: 10 })
    for (const s of [-1, 1]) m.cyl('rubber', 0.027, 0.027, 0.016, cx + Math.cos(a) * 0.013 * s, 0.027, cz - Math.sin(a) * 0.013 * s, { rot: [0, a, Math.PI / 2], seg: 24 })
  }
  m.cyl('blackmetal', 0.05, 0.055, 0.07, 0, 0.08, 0, { seg: 24 })
  m.cyl('dark', 0.032, 0.032, 0.16, 0, 0.14, 0, { seg: 24 })
  m.cyl('chrome', 0.022, 0.022, 0.12, 0, 0.29, 0, { seg: 20 })
  const sy = 0.46
  m.box('blackmetal', 0.2, 0.035, 0.22, 0, sy - 0.07, 0, { r: 0.012 })
  m.cushion('main', w - 0.1, 0.085, d - 0.11, 0, sy + 0.005, 0.02, { r: 0.036, puff: 0.022, puffSide: 0.006, welt: true })
  const bh = h - sy - 0.11
  m.cushion('main', w - 0.15, 0.065, bh, 0, h - bh / 2 - 0.005, -d / 2 + 0.085, { rot: [Math.PI / 2 - 0.09, 0, 0], r: 0.03, puff: 0.022, puffSide: 0.01, welt: true })
  m.tube('blackmetal', [[0, sy - 0.05, -0.08], [0, sy - 0.04, -d / 2 + 0.09], [0, sy + 0.04, -d / 2 + 0.04], [0, sy + 0.24, -d / 2 + 0.05]], 0.019, { seg: 12 })
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.04)
    m.tube('blackmetal', [[s * 0.1, sy - 0.05, -0.02], [x, sy - 0.04, -0.02], [x, sy + 0.04, -0.02], [x, sy + 0.17, -0.02]], 0.014, { seg: 10, tension: 0.15 })
    m.cushion('rubber', 0.058, 0.028, 0.26, x, sy + 0.182, 0.01, { r: 0.013, puff: 0.006 })
  }
  return m.list
}

/** Inclina para trás tudo o que foi criado a partir do índice `from`. */
function lean(m: M, from: number, angle: number, z: number) {
  const mtx = new THREE.Matrix4().makeTranslation(0, 0, z).multiply(new THREE.Matrix4().makeRotationX(-angle))
  m.list.slice(from).forEach((p) => p.geo!.applyMatrix4(mtx))
}

const mirrorFloor: Builder = (w, h, d) => {
  const m = new M()
  const a = 0.085
  const hh = h - 0.01
  const t = 0.045
  for (const s of [-1, 1]) m.box('main', t, hh, 0.032, s * (w / 2 - t / 2), 0, 0, { r: 0.008, grain: 'y' })
  for (const y of [0, hh - t]) m.box('main', w - 2 * t, t, 0.032, 0, y, 0, { r: 0.008 })
  m.box('main', w - 2 * t + 0.01, hh - 2 * t + 0.01, 0.008, 0, t - 0.005, -0.012)
  m.box('mirror', w - 2 * t + 0.002, hh - 2 * t + 0.002, 0.004, 0, t - 0.001, -0.002, { r: 0.0005 })
  lean(m, 0, a, d / 2 + 0.03)
  // apoio traseiro
  m.strut('main', [0, 0, -0.16], [0, h * 0.6, d / 2 + 0.01 - Math.sin(a) * h * 0.6], 0.014, 0.014, { seg: 10 })
  return m.list
}

const vanityTable: Builder = (w, h, d) => {
  const m = new M()
  const top = 0.755
  legs(m, 'woodOak', w - 0.08, d - 0.08, top - 0.14, 0.013, 0.024, 0.035)
  m.box('main', w, 0.028, d, 0, top - 0.028, 0, { r: 0.008 })
  m.box('main', w - 0.08, 0.11, d - 0.06, 0, top - 0.14, -0.01, { r: 0.006 })
  const k = split(w - 0.08, 0.48)
  for (let i = 0; i < k.n; i++) {
    const x = -(w - 0.08) / 2 + k.w * (i + 0.5)
    m.box('main', k.w - 0.008, 0.096, 0.016, x, top - 0.133, d / 2 - 0.032, { r: 0.003 })
    knob(m, 'brass', x, top - 0.085, d / 2 - 0.024, 0.012)
  }
  // espelho redondo com aro de latão em duas hastes
  const R = Math.min(w * 0.3, (h - top - 0.1) / 2)
  const cy = h - R - 0.012
  const z = -d / 2 + 0.05
  for (const s of [-1, 1]) m.cyl('brass', 0.008, 0.008, cy - top, s * R * 0.62, top, z - 0.022, { seg: 12 })
  m.cyl('main', R, R, 0.018, 0, cy, z - 0.012, { rot: [Math.PI / 2, 0, 0], seg: 72 })
  m.cyl('mirror', R - 0.006, R - 0.006, 0.004, 0, cy, z, { rot: [Math.PI / 2, 0, 0], seg: 72 })
  m.torus('brass', R, 0.011, 0, cy, z - 0.001, { rot: [0, 0, 0], seg: 96 })
  // frascos
  m.lathe('ceramic', [[0, 0], [0.03, 0], [0.034, 0.02], [0.034, 0.09], [0.012, 0.1], [0.012, 0.125], [0, 0.125]], w * 0.32, top, -0.02, { seg: 24 })
  m.lathe('glass', [[0, 0], [0.028, 0], [0.03, 0.08], [0.01, 0.092], [0.01, 0.11], [0, 0.11]], w * 0.39, top, 0.04, { seg: 24 })
  m.lathe('brass', [[0, 0], [0.045, 0], [0.048, 0.012], [0, 0.012]], -w * 0.3, top, 0.02, { seg: 32 })
  return m.list
}

export const R_BEDROOM: Record<string, Builder> = { bed, headboard, wardrobe, nightstand, dresser, desk, officeChair, mirrorFloor, vanityTable }
