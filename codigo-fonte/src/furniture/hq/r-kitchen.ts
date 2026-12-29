// Cozinha e lavanderia: eletrodomésticos de inox, armários com gola e puxadores, bancadas com
// cuba de verdade (o armário fica abaixo dela), ilha com cascata, banqueta, máquinas e tanque.
import * as THREE from 'three'
import type { Builder } from '../builders'
import { M, addHole, rrect } from './kit'
import { basin, carcass, cooktop, faucet } from './kitchen'
import { barPull, knob } from './r-common'

export const TOP = 0.036 // espessura do tampo

/** Frente de porta/gaveta com fresta. z = face externa. */
export function front(m: M, x: number, y: number, z: number, w: number, h: number, pull: 'h' | 'vl' | 'vr' | 'none', slot: 'main' | 'accent' = 'main') {
  m.box(slot, w - 0.004, h - 0.004, 0.019, x, y + 0.002, z - 0.0095, { r: 0.0025, grain: 'y' })
  if (pull === 'h') barPull(m, 'inox', x, y + h - 0.045, z, Math.min(0.3, w * 0.45))
  else if (pull !== 'none') barPull(m, 'inox', x + (pull === 'vl' ? -1 : 1) * (w / 2 - 0.035), y + h - Math.min(0.18, h * 0.3), z, Math.min(0.22, h * 0.45), true)
}

/** Coluna de gavetas (gaveta rasa em cima, gavetões embaixo). */
export function drawerStack(m: M, x: number, y0: number, y1: number, z: number, w: number) {
  const h = y1 - y0
  const hs = [h * 0.4, h * 0.37, h * 0.23]
  let y = y0
  for (const hh of hs) {
    front(m, x, y, z, w, hh, 'h')
    y += hh
  }
}

/** Gaveta em cima e porta(s) embaixo. */
export function doorModule(m: M, x: number, y0: number, y1: number, z: number, w: number, side: 'vl' | 'vr') {
  const dh = 0.17
  front(m, x, y1 - dh, z, w, dh, 'h')
  if (w > 0.66) {
    front(m, x - w / 4, y0, z, w / 2, y1 - dh - y0, 'vr')
    front(m, x + w / 4, y0, z, w / 2, y1 - dh - y0, 'vl')
  } else front(m, x, y0, z, w, y1 - dh - y0, side)
}

/** Rodapé recuado + corpo + gola escura sob o tampo. Devolve a face externa das frentes. */
function baseBody(m: M, w: number, h: number, d: number, withCarcass = true) {
  m.box('dark', w - 0.02, 0.1, d - 0.08, 0, 0, -0.02)
  if (withCarcass) m.box('main', w, h - 0.1 - TOP, d - 0.03, 0, 0.1, -0.015, { r: 0.002 })
  m.box('dark', w - 0.004, 0.024, 0.006, 0, h - TOP - 0.024, d / 2 - 0.028)
  return d / 2 - 0.01
}

const cabBase: Builder = (w, h, d, o) => {
  const m = new M()
  if (h > 1.5) {
    // despensa alta: portas embaixo, nicho de madeira no meio e portas em cima
    const z = d / 2 - 0.01
    m.box('dark', w - 0.02, 0.1, d - 0.08, 0, 0, -0.02)
    const n0 = 0.92
    const n1 = 1.36
    m.box('main', w, n0 - 0.1, d - 0.03, 0, 0.1, -0.015, { r: 0.002 })
    m.box('main', w, h - n1, d - 0.03, 0, n1, -0.015, { r: 0.002 })
    for (const s of [-1, 1]) m.box('main', 0.018, n1 - n0, d - 0.01, s * (w / 2 - 0.009), n0, -0.005, { r: 0.002, grain: 'y' })
    m.box('accent', w - 0.036, n1 - n0, 0.012, 0, n0, -d / 2 + 0.008)
    m.box('accent', w - 0.036, 0.018, d - 0.02, 0, n0, -0.008, { r: 0.002 })
    m.box('light', w - 0.14, 0.006, 0.012, 0, n1 - 0.006, d / 2 - 0.09)
    const k = w > 0.66 ? 2 : 1
    for (let i = 0; i < k; i++) {
      const x = -w / 2 + (w / k) * (i + 0.5)
      front(m, x, 0.1, z, w / k, n0 - 0.104, k === 1 || i === 0 ? 'vr' : 'vl')
      front(m, x, n1 + 0.004, z, w / k, h - n1 - 0.006, k === 1 || i === 0 ? 'vr' : 'vl')
    }
    return m.list
  }
  const z = baseBody(m, w, h, d)
  const y1 = h - TOP - 0.026
  if (o.drawers) drawerStack(m, 0, 0.102, y1, z, w)
  else doorModule(m, 0, 0.102, y1, z, w, 'vr')
  m.box('accent', w, TOP, d + 0.008, 0, h - TOP, 0.004, { r: 0.007 })
  return m.list
}

const cabUpper: Builder = (w, h, d) => {
  const m = new M()
  m.box('main', w, h, d - 0.022, 0, 0, -0.011, { r: 0.002 })
  const n = Math.max(1, Math.round(w / 0.42))
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w / n) * (i + 0.5)
    const fw = w / n
    m.box('main', fw - 0.004, h - 0.004, 0.019, x, 0.002, d / 2 - 0.0095, { r: 0.0025, grain: 'y' })
    const side = n === 1 || i % 2 === 0 ? 1 : -1
    barPull(m, 'inox', x + side * (fw / 2 - 0.035), Math.min(0.17, h * 0.25), d / 2, Math.min(0.18, h * 0.3), true)
  }
  m.box('light', w - 0.1, 0.006, 0.014, 0, -0.005, d / 2 - 0.09)
  return m.list
}

const counter: Builder = (w, h, d) => {
  const m = new M()
  const z = baseBody(m, w, h, d)
  const y1 = h - TOP - 0.026
  const n = Math.max(1, Math.round(w / 0.55))
  const mw = w / n
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + mw * (i + 0.5)
    if (i % 3 === 1 || n === 1) drawerStack(m, x, 0.102, y1, z, mw)
    else doorModule(m, x, 0.102, y1, z, mw, i % 2 ? 'vl' : 'vr')
  }
  m.box('accent', w, TOP, d + 0.008, 0, h - TOP, 0.004, { r: 0.007 })
  m.box('accent', w, 0.1, 0.018, 0, h, -d / 2 + 0.009, { r: 0.004 })
  return m.list
}

const sink: Builder = (w, h, d) => {
  const m = new M()
  const bw = Math.min(0.56, w * 0.42)
  const bd = Math.min(0.4, d - 0.18)
  const sx = w > 1.1 ? -w / 2 + 0.16 + bw / 2 : 0
  const z = baseBody(m, w, h, d, false)
  const baseH = h - TOP
  carcass(m, -w / 2, w / 2, baseH, d - 0.012, sx, bw + 0.05, 0.22, -0.015)
  const y1 = baseH - 0.026
  // portas sob a cuba; o restante vira módulos de gaveta/porta
  const under = Math.min(0.8, w)
  const u0 = Math.max(-w / 2, Math.min(w / 2 - under, sx - under / 2))
  front(m, u0 + under / 4, 0.102, z, under / 2, y1 - 0.102, 'vr')
  front(m, u0 + (under * 3) / 4, 0.102, z, under / 2, y1 - 0.102, 'vl')
  const free: [number, number][] = [[-w / 2, u0], [u0 + under, w / 2]]
  for (const [a, b] of free) {
    const s = b - a
    if (s < 0.12) continue
    const n = Math.max(1, Math.round(s / 0.55))
    for (let i = 0; i < n; i++) drawerStack(m, a + (s / n) * (i + 0.5), 0.102, y1, z, s / n)
  }
  // tampo com recorte real da cuba
  const shape = rrect(w, d + 0.008, 0.005, 0, -0.004)
  addHole(shape, bw, bd, 0.03, sx, -0.025)
  m.plan('accent', shape, TOP, 0, baseH, 0, { bevel: 0.005 })
  basin(m, sx, h - 0.003, 0.025, bw + 0.012, bd + 0.012, 0.19)
  faucet(m, sx, h, -d / 2 + 0.072, 'inox', 0.34, 0.2)
  m.box('accent', w, 0.1, 0.018, 0, h, -d / 2 + 0.009, { r: 0.004 })
  // detalhes: dispensador e escorredor
  m.lathe('ceramic', [[0, 0], [0.033, 0], [0.036, 0.02], [0.036, 0.11], [0.012, 0.125], [0.012, 0.15], [0, 0.15]], sx + bw / 2 + 0.08, h, -d / 2 + 0.1, { seg: 24 })
  m.tube('inox', [[sx + bw / 2 + 0.08, h + 0.15, -d / 2 + 0.1], [sx + bw / 2 + 0.08, h + 0.17, -d / 2 + 0.1], [sx + bw / 2 + 0.08, h + 0.17, -d / 2 + 0.14]], 0.004, { seg: 6 })
  if (w > 1.1) {
    const dx = sx + bw / 2 + 0.36
    if (dx + 0.18 < w / 2) for (let i = 0; i < 10; i++) m.box('inox', 0.008, 0.006, 0.3, dx - 0.16 + i * 0.035, h, 0.04, { r: 0.002 })
  }
  return m.list
}

const island: Builder = (w, h, d) => {
  const m = new M()
  const wf = 0.04
  const topT = 0.04
  const over = Math.min(0.34, d * 0.34)
  const cabD = d - over
  const cz = -d / 2 + cabD / 2
  m.box('accent', w, topT, d, 0, h - topT, 0, { r: 0.006 })
  for (const s of [-1, 1]) m.box('accent', wf, h - topT, d, s * (w / 2 - wf / 2), 0, 0, { r: 0.006 })
  const iw = w - 2 * wf
  m.box('dark', iw - 0.02, 0.1, cabD - 0.12, 0, 0, cz)
  m.box('main', iw, h - topT - 0.1, cabD - 0.05, 0, 0.1, cz, { r: 0.002 })
  // frente da cozinha (−Z): gavetas e portas com puxador
  const n = Math.max(2, Math.round(iw / 0.6))
  const mw = iw / n
  const zf = -d / 2 + 0.006
  for (let i = 0; i < n; i++) {
    const x = -iw / 2 + mw * (i + 0.5)
    const y1 = h - topT - 0.022
    const hs = i % 2 ? [y1 - 0.1 - 0.17, 0.17] : [(y1 - 0.1) * 0.4, (y1 - 0.1) * 0.37, (y1 - 0.1) * 0.23]
    let y = 0.1
    for (const hh of hs) {
      m.box('main', mw - 0.004, hh - 0.004, 0.019, x, y + 0.002, zf + 0.0095, { r: 0.0025 })
      const g0 = m.list.length
      barPull(m, 'inox', x, y + hh - 0.045, 0, Math.min(0.3, mw * 0.45))
      const mtx = new THREE.Matrix4().makeRotationY(Math.PI)
      m.list.slice(g0).forEach((p) => {
        p.geo!.translate(-x, 0, 0)
        p.geo!.applyMatrix4(mtx)
        p.geo!.translate(x, 0, zf)
      })
      y += hh
    }
  }
  // lado das banquetas (+Z): ripado em madeira
  const zr = -d / 2 + cabD - 0.025
  const slats = Math.floor(iw / 0.045)
  for (let i = 0; i < slats; i++) m.box('main', (iw / slats) * 0.62, h - topT - 0.12, 0.022, -iw / 2 + (iw / slats) * (i + 0.5), 0.11, zr + 0.011, { r: 0.009, grain: 'y' })
  return m.list
}

const stool: Builder = (w, h) => {
  const m = new M()
  const r = w / 2
  m.lathe('main', [[0.0, h - 0.072], [r - 0.02, h - 0.072], [r - 0.004, h - 0.06], [r, h - 0.04], [r - 0.012, h - 0.012], [r * 0.6, h + 0.004], [0.0, h + 0.006]], 0, 0, 0, { seg: 56, grain: 'x' })
  m.torus('main', r - 0.006, 0.0048, 0, h - 0.052, 0, { seg: 72 })
  m.cyl('blackmetal', r - 0.02, r - 0.02, 0.02, 0, h - 0.092, 0, { seg: 40 })
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    m.strut('blackmetal', [Math.cos(a) * r * 1.0, 0, Math.sin(a) * r * 1.0], [Math.cos(a) * r * 0.62, h - 0.085, Math.sin(a) * r * 0.62], 0.011, 0.015, { seg: 14 })
  }
  m.torus('brass', r * 0.86, 0.0085, 0, h * 0.3, 0, { seg: 64 })
  return m.list
}

const fridge: Builder = (w, h, d, o) => {
  const m = new M()
  const zf = d / 2 - 0.028 // face das portas
  const dt = 0.05
  const bd = d - 0.028 - dt - 0.004
  m.box('main', w, h - 0.02, bd, 0, 0.02, -d / 2 + bd / 2, { r: 0.012 })
  m.box('blackmetal', w - 0.06, 0.04, bd - 0.04, 0, 0, -d / 2 + bd / 2)
  const door = (x: number, y: number, dw: number, dh: number) => m.box('main', dw - 0.005, dh - 0.005, dt, x, y + 0.0025, zf - dt / 2, { r: 0.018 })
  if (o.duplex) {
    const l = w * 0.42
    door(-w / 2 + l / 2, 0.055, l, h - 0.055)
    door(-w / 2 + l + (w - l) / 2, 0.055, w - l, h - 0.055)
    for (const s of [-1, 1]) barPull(m, 'inox', -w / 2 + l + s * 0.04, h * 0.62, zf - 0.002, h * 0.42, true)
    const dx = -w / 2 + l / 2 - 0.02
    m.box('screen', l * 0.56, 0.34, 0.006, dx, h * 0.56, zf + 0.001, { r: 0.012 })
    m.box('dark', l * 0.42, 0.18, 0.004, dx, h * 0.57, zf + 0.0045, { r: 0.008 })
    m.box('display', l * 0.3, 0.05, 0.002, dx, h * 0.57 + 0.22, zf + 0.0048)
    for (const s of [-1, 1]) m.cyl('inox', 0.008, 0.01, 0.035, dx + s * 0.035, h * 0.57 + 0.14, zf + 0.012, { seg: 12 })
  } else {
    const fz = h * 0.3
    door(0, h - fz, w, fz)
    door(0, 0.055, w, h - fz - 0.055)
    barPull(m, 'inox', -w / 2 + 0.06, h - fz + fz * 0.34, zf - 0.002, fz * 0.56, true)
    barPull(m, 'inox', -w / 2 + 0.06, h - fz - 0.33, zf - 0.002, 0.56, true)
  }
  for (const s of [-1, 1]) m.box('blackmetal', 0.06, 0.012, 0.05, s * (w / 2 - 0.06), h, zf - dt / 2, { r: 0.004 })
  m.box('ink', 0.08, 0.008, 0.002, o.duplex ? w * 0.22 : w * 0.18, h - 0.09, zf + 0.001)
  return m.list
}

const stove: Builder = (w, h, d) => {
  const m = new M()
  const top = h - 0.035
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.cyl('blackmetal', 0.02, 0.016, 0.07, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.06), { seg: 16 })
  m.box('main', w, top - 0.065, d - 0.03, 0, 0.065, -0.015, { r: 0.006 })
  m.box('main', w, 0.018, d, 0, top, 0, { r: 0.006 })
  // queimadores e grelhas de ferro fundido
  const gy = top + 0.018
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = sx * w * 0.24
      const z = sz * d * 0.19 - 0.03
      const R = sx === sz ? 0.052 : 0.042
      m.lathe('inox', [[0, 0], [R, 0], [R * 0.92, 0.006], [R * 0.7, 0.008], [0, 0.008]], x, gy, z, { seg: 32 })
      m.lathe('blackmetal', [[0, 0.006], [R * 0.66, 0.006], [R * 0.62, 0.015], [R * 0.3, 0.018], [0, 0.018]], x, gy, z, { seg: 32 })
    }
  for (const sx of [-1, 1]) {
    const x = sx * w * 0.24
    const gw = w * 0.45
    const gd = d * 0.74
    const y = gy + 0.028
    for (const s of [-1, 1]) {
      m.box('blackmetal', 0.012, 0.012, gd, x + (s * (gw - 0.012)) / 2, y, -0.03, { r: 0.004 })
      m.box('blackmetal', gw, 0.012, 0.012, x, y, -0.03 + (s * (gd - 0.012)) / 2, { r: 0.004 })
      for (const s2 of [-1, 1]) m.box('blackmetal', 0.014, 0.03, 0.014, x + (s * (gw - 0.014)) / 2, gy, -0.03 + (s2 * (gd - 0.014)) / 2, { r: 0.004 })
      const z = s * d * 0.19 - 0.03
      for (const a of [0, 1, 2, 3]) {
        const dx = Math.cos((a * Math.PI) / 2)
        const dz = Math.sin((a * Math.PI) / 2)
        m.box('blackmetal', Math.abs(dx) * 0.06 + 0.01, 0.01, Math.abs(dz) * 0.06 + 0.01, x + dx * 0.055, y + 0.002, z + dz * 0.055, { r: 0.003 })
      }
    }
    m.box('blackmetal', gw, 0.012, 0.012, x, y, -0.03, { r: 0.004 })
  }
  // painel de botões
  m.box('main', w, 0.085, 0.03, 0, top - 0.085, d / 2 - 0.028, { r: 0.006 })
  for (let i = 0; i < 5; i++) {
    const x = -w * 0.36 + i * w * 0.18
    knob(m, 'blackmetal', x, top - 0.043, d / 2 - 0.013, 0.019)
    m.box('inox', 0.004, 0.018, 0.003, x, top - 0.036, d / 2 + 0.022)
  }
  // porta do forno e gaveta
  const oy = 0.19
  const oh = top - 0.1 - oy
  m.box('main', w - 0.012, oh, 0.026, 0, oy, d / 2 - 0.026, { r: 0.008 })
  m.box('screen', w - 0.13, oh - 0.12, 0.004, 0, oy + 0.045, d / 2 - 0.012, { r: 0.006 })
  barPull(m, 'inox', 0, oy + oh - 0.04, d / 2 - 0.012, w - 0.12)
  m.box('main', w - 0.012, 0.11, 0.022, 0, 0.072, d / 2 - 0.028, { r: 0.006 })
  m.box('dark', w * 0.5, 0.012, 0.004, 0, 0.162, d / 2 - 0.017)
  return m.list
}

const cooktopB: Builder = (w, _h, d) => {
  const m = new M()
  cooktop(m, 0, 0, 0, w, d)
  return m.list
}

const oven: Builder = (w, h, d) => {
  const m = new M()
  m.box('blackmetal', w - 0.01, h, d - 0.03, 0, 0, -0.015, { r: 0.004 })
  const zf = d / 2 - 0.012
  m.box('main', w, h, 0.018, 0, 0, zf - 0.009, { r: 0.004 })
  m.box('screen', w - 0.04, 0.09, 0.004, 0, h - 0.11, zf + 0.001, { r: 0.004 })
  m.box('display', 0.09, 0.026, 0.001, 0, h - 0.078, zf + 0.004)
  for (const s of [-1, 1]) knob(m, 'inox', s * (w / 2 - 0.09), h - 0.065, zf + 0.002, 0.017)
  m.box('screen', w - 0.075, h - 0.21, 0.005, 0, 0.045, zf + 0.002, { r: 0.008 })
  barPull(m, 'inox', 0, h - 0.145, zf + 0.004, w - 0.11)
  return m.list
}

const microwave: Builder = (w, h, d) => {
  const m = new M()
  const zf = d / 2 - 0.02
  m.box('main', w, h - 0.012, d - 0.03, 0, 0.012, -0.015, { r: 0.012 })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.cyl('rubber', 0.012, 0.012, 0.012, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.06), { seg: 12 })
  const dw = w * 0.72
  const x = -w / 2 + dw / 2 + 0.008
  m.box('screen', dw, h - 0.036, 0.012, x, 0.024, zf - 0.004, { r: 0.008 })
  m.box('dark', dw - 0.09, h - 0.12, 0.002, x - 0.012, 0.066, zf + 0.0026, { r: 0.004 })
  barPull(m, 'inox', x + dw / 2 - 0.024, h / 2 + 0.006, zf - 0.004, h * 0.62, true)
  const px = w / 2 - w * 0.12
  m.box('screen', w * 0.2, h - 0.036, 0.012, px, 0.024, zf - 0.004, { r: 0.006 })
  m.box('display', w * 0.14, 0.036, 0.001, px, h - 0.07, zf + 0.0028)
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) m.box('ink', 0.018, 0.012, 0.001, px - 0.026 + c * 0.026, 0.06 + r * 0.026, zf + 0.0028)
  return m.list
}

/** Corpo comum das máquinas: gabinete, painel e porta redonda de vidro. */
function laundryMachine(m: M, w: number, h: number, d: number, dryer: boolean) {
  const zf = d / 2 - 0.03
  m.box('main', w, h - 0.03, d - 0.05, 0, 0.022, -d / 2 + (d - 0.05) / 2 + 0.02, { r: 0.022 })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.cyl('rubber', 0.022, 0.026, 0.024, sx * (w / 2 - 0.07), 0, sz * (d / 2 - 0.09), { seg: 16 })
  m.box('main', w, 0.13, 0.014, 0, h - 0.145, zf + 0.005, { r: 0.005 })
  m.box('dark', w - 0.01, 0.006, 0.004, 0, h - 0.152, zf + 0.001)
  const py = h - 0.085
  m.box('main', w * 0.28, 0.075, 0.006, -w * 0.31, py - 0.037, zf + 0.014, { r: 0.003 })
  m.cyl('chrome', 0.036, 0.04, 0.024, w * 0.04, py, zf + 0.022, { rot: [Math.PI / 2, 0, 0], seg: 40 })
  m.cyl('main', 0.029, 0.029, 0.012, w * 0.04, py, zf + 0.036, { rot: [Math.PI / 2, 0, 0], seg: 40 })
  m.box('screen', w * 0.24, 0.058, 0.004, w * 0.29, py - 0.029, zf + 0.013, { r: 0.004 })
  m.box('display', w * 0.1, 0.022, 0.001, w * 0.26, py - 0.008, zf + 0.0156)
  for (let i = 0; i < 3; i++) m.cyl('ink', 0.005, 0.005, 0.002, w * 0.34 + i * 0.02, py - 0.016, zf + 0.0158, { rot: [Math.PI / 2, 0, 0], seg: 10 })
  const R = Math.min(w * 0.33, (h - 0.2) * 0.36)
  const cy = (h - 0.16) * 0.52
  m.torus(dryer ? 'main' : 'chrome', R, 0.028, 0, cy, zf + 0.012, { rot: [0, 0, 0], seg: 72 })
  m.torus('chrome', R - 0.03, 0.007, 0, cy, zf + 0.028, { rot: [0, 0, 0], seg: 72 })
  m.cyl('screen', R - 0.026, R - 0.026, 0.01, 0, cy, zf + 0.008, { rot: [Math.PI / 2, 0, 0], seg: 64 })
  const dome = new THREE.SphereGeometry(R - 0.036, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2)
  dome.scale(1, 0.24, 1)
  dome.rotateX(Math.PI / 2)
  dome.translate(0, cy, zf + 0.014)
  m.geo('glass', dome)
  m.box('chrome', 0.022, 0.085, 0.02, R + 0.006, cy - 0.042, zf + 0.032, { r: 0.008 })
}

const washer: Builder = (w, h, d) => {
  const m = new M()
  laundryMachine(m, w, h, d, false)
  return m.list
}

const dryer: Builder = (w, h, d) => {
  const m = new M()
  laundryMachine(m, w, h, d, true)
  for (let i = 0; i < 7; i++) m.box('dark', w * 0.5, 0.006, 0.004, 0, 0.05 + i * 0.014, d / 2 - 0.028)
  return m.list
}

const hood: Builder = (w, h, d) => {
  const m = new M()
  m.box('main', w, 0.055, d, 0, 0.012, 0, { r: 0.008 })
  m.box('screen', w - 0.02, 0.006, d - 0.03, 0, 0.006, 0.006, { r: 0.002 })
  for (const s of [-1, 1]) {
    m.box('inox', w * 0.44, 0.004, d * 0.7, s * w * 0.23, 0.002, -0.02)
    for (let i = 0; i < 12; i++) m.box('dark', 0.006, 0.002, d * 0.66, s * w * 0.23 - w * 0.19 + i * (w * 0.38 / 11), 0.0005, -0.02)
  }
  for (const s of [-1, 1]) m.cyl('light', 0.022, 0.022, 0.003, s * (w / 2 - 0.07), 0.003, d / 2 - 0.07, { seg: 24 })
  const cw = w * 0.36
  const cd = d * 0.5
  m.box('main', cw, h - 0.067, cd, 0, 0.067, -d / 2 + cd / 2, { r: 0.004 })
  m.box('dark', cw + 0.002, 0.004, cd + 0.002, 0, 0.067 + (h - 0.067) * 0.6, -d / 2 + cd / 2)
  for (let i = 0; i < 4; i++) m.cyl('inox', 0.008, 0.008, 0.008, w * 0.14 + i * 0.03, 0.038, d / 2, { rot: [Math.PI / 2, 0, 0], seg: 14 })
  return m.list
}

const tub: Builder = (w, h, d) => {
  const m = new M()
  const bh = 0.3
  const cabH = h - bh
  m.box('dark', w - 0.05, 0.1, d - 0.08, 0, 0, -0.02)
  m.box('main', w - 0.02, cabH - 0.1, d - 0.05, 0, 0.1, -0.02, { r: 0.003 })
  for (const s of [-1, 1]) front(m, s * (w - 0.02) * 0.25, 0.104, d / 2 - 0.026, (w - 0.02) / 2, cabH - 0.11, s < 0 ? 'vr' : 'vl')
  // cuba funda de louça com borda arredondada
  const rim = rrect(w, d, 0.05)
  addHole(rim, w - 0.1, d - 0.17, 0.07, 0, -0.035)
  m.plan('ceramic', rim, bh, 0, cabH, 0, { bevel: 0.012 })
  m.box('ceramic', w - 0.08, 0.035, d - 0.15, 0, cabH, 0.035, { r: 0.006 })
  for (let i = 0; i < 6; i++) m.cyl('ceramic', 0.006, 0.006, w * 0.5, 0, cabH + 0.04, -0.06 + i * 0.038, { rot: [0, 0, Math.PI / 2], seg: 10 })
  m.cyl('inox', 0.026, 0.026, 0.004, w * 0.26, cabH + 0.036, 0.1, { seg: 20 })
  faucet(m, 0, h, -d / 2 + 0.05, 'inox', 0.26, 0.17)
  return m.list
}

export const R_KITCHEN: Record<string, Builder> = { cabBase, cabUpper, counter, sink, island, stool, fridge, stove, cooktop: cooktopB, oven, microwave, washer, dryer, hood, tub }
