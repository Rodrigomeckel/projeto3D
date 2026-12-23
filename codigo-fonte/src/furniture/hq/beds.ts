// Camas, criados-mudos e peças de quarto de alta qualidade.
// Convenção: a cabeceira fica em -Z (contra a parede), os pés da cama em +Z.
import type { Builder } from '../builders'
import { M, rrect } from './kit'

interface Dress {
  mw: number
  zHead: number
  zFoot: number
  y0: number
  thick?: number
  euro?: boolean
  throwBlanket?: boolean
  /** material da manta e das almofadas decorativas (por padrão o principal; use 'bedding' se o principal for madeira) */
  deco?: 'main' | 'bedding' | 'accent'
}

/** Mattress + roupa de cama: lençol dobrado, edredom com caimento, travesseiros, almofadas e manta. */
function dressBed(m: M, o: Dress) {
  const { mw, zHead, zFoot, y0 } = o
  const th = o.thick ?? 0.26
  const len = zFoot - zHead
  const zc = (zHead + zFoot) / 2
  const top = y0 + th
  m.box('bedding', mw, th, len, 0, y0, zc, { r: 0.075 })
  // lençol dobrado + edredom
  const dc = o.deco ?? 'main'
  const z1 = zHead + 0.52
  m.box('bedding', mw + 0.02, 0.078, 0.26, 0, top - 0.004, z1 - 0.12, { r: 0.03 })
  m.box('accent', mw + 0.05, 0.07, zFoot - z1 + 0.03, 0, top - 0.004, (z1 + zFoot + 0.03) / 2 + 0.0, { r: 0.03 })
  m.cyl('accent', 0.034, 0.034, mw + 0.05, 0, top + 0.036, z1 + 0.02, { rot: [0, 0, Math.PI / 2], seg: 24 })
  // caimento nas laterais e nos pés
  for (const s of [-1, 1]) m.box('accent', 0.03, 0.34, zFoot - z1 + 0.02, s * (mw / 2 + 0.03), top - 0.30, (z1 + zFoot) / 2 + 0.0, { r: 0.012 })
  m.box('accent', mw + 0.08, 0.32, 0.03, 0, top - 0.29, zFoot + 0.03, { r: 0.012 })
  // dobras suaves no edredom
  for (let i = 0; i < 3; i++) m.cyl('accent', 0.02, 0.02, mw * 0.8, (i - 1) * 0.02, top + 0.06, z1 + 0.35 + i * 0.4, { rot: [0, 0, Math.PI / 2], seg: 16 })
  // travesseiros
  const n = Math.max(2, Math.round(mw / 0.72))
  const pw = Math.min(0.72, mw / n - 0.02)
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * (mw / n)
    m.pillow('bedding', pw, 0.2, 0.44, x, top + 0.12, zHead + 0.30, { rot: [-0.28, 0, 0], n: 3.8, flat: 0.32, detail: 10 })
    if (o.euro !== false) m.pillow('accent', Math.min(0.54, pw - 0.1), 0.18, 0.54, x, top + 0.28, zHead + 0.13, { rot: [-0.62, 0, 0], n: 3.8, flat: 0.32, detail: 9 })
  }
  m.pillow(dc, 0.44, 0.15, 0.44, -mw * 0.17, top + 0.15, zHead + 0.78, { rot: [-0.55, 0.3, 0.1], n: 3.6, flat: 0.34, detail: 8 })
  m.pillow(dc, 0.36, 0.13, 0.36, mw * 0.14, top + 0.14, zHead + 0.74, { rot: [-0.6, -0.4, 0], n: 3.6, flat: 0.34, detail: 8 })
  if (o.throwBlanket !== false) {
    const tz = zFoot - 0.34
    m.box(dc, mw * 0.98, 0.014, 0.5, 0, top + 0.064, tz, { r: 0.006 })
    for (const s of [-1, 1]) m.box(dc, 0.014, 0.2, 0.5, s * (mw * 0.49), top - 0.136 + 0.07 - 0.0, tz, { r: 0.006 })
    for (let i = 0; i < 18; i++) m.cyl(dc, 0.004, 0.004, 0.06, (i - 8.5) * (mw / 18.5), top + 0.036, zFoot - 0.04 + 0.04, { rot: [Math.PI / 2, 0, 0], seg: 6 })
  }
}

const bedTufted: Builder = (w, h, d, o) => {
  const m = new M()
  const hb = 0.1
  const legH = 0.11
  const bw = w - 0.1
  const zb = -d / 2 + hb
  // cabeceira capitonê (losangos com botões)
  m.box('main', w, h - 0.06, 0.07, 0, 0.06, -d / 2 + 0.035, { r: 0.03 })
  const rows = Math.max(4, Math.round((h - 0.4) / 0.2))
  const ch = (h - 0.32) / rows
  const cols = Math.max(4, Math.round(w / 0.24))
  const cw = (w - 0.1) / cols
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? cw / 2 : 0
    for (let c = 0; c <= cols; c++) {
      const x = -w / 2 + 0.05 + cw / 2 + c * cw + off
      if (x - cw / 2 < -w / 2 + 0.04 || x + cw / 2 > w / 2 - 0.04) continue
      const y = 0.26 + (r + 0.5) * ch
      m.pillow('main', cw * 1.08, ch * 1.1, 0.09, x, y, -d / 2 + 0.085, { n: 2.6, flat: 0.1, detail: 5 })
      m.sph('brass', 0.011, 0.011, 0.011, x - cw / 2, y - ch / 2 + 0.0, -d / 2 + 0.115, { seg: 12 })
    }
  }
  // base estofada
  m.box('main', bw, 0.3, d - hb, 0, legH, hb / 2, { r: 0.035 })
  m.box('main', bw + 0.02, 0.05, d - hb + 0.02, 0, legH + 0.26, hb / 2, { r: 0.02 })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.cyl('brass', 0.016, 0.026, legH, sx * (bw / 2 - 0.08), 0, zb + 0.14 + (sz > 0 ? d - hb - 0.28 : 0))
  dressBed(m, { mw: bw - 0.05, zHead: zb + 0.0, zFoot: d / 2 - 0.04, y0: legH + 0.30 })
  void o
  return m.list
}

const bedFloat: Builder = (w, h, d, o) => {
  const m = new M()
  const wings = o.wings !== false
  const bw = wings ? w - 0.96 : w
  const zb = -d / 2 + 0.06
  // painel ripado de parede a parede da cabeceira
  m.box('dark', w, h, 0.04, 0, 0.0, -d / 2 + 0.02, { r: 0.004 })
  const sw = 0.028
  const gap = 0.022
  const n = Math.floor((w - 0.04) / (sw + gap))
  for (let i = 0; i < n; i++) m.box('main', sw, h - 0.06, 0.028, -((n - 1) * (sw + gap)) / 2 + i * (sw + gap), 0.03, -d / 2 + 0.054, { r: 0.004, grain: 'y' })
  // base flutuante com LED por baixo
  m.box('dark', bw - 0.16, 0.06, d - 0.28, 0, 0.1, zb + 0.14 + (d - 0.28) / 2 - 0.1)
  m.box('main', bw, 0.22, d - 0.1, 0, 0.18, zb + (d - 0.1) / 2, { r: 0.02, grain: 'x' })
  m.box('light', bw - 0.2, 0.012, 0.014, 0, 0.165, d / 2 - 0.12)
  for (const s of [-1, 1]) m.box('light', 0.014, 0.012, d - 0.4, s * (bw / 2 - 0.1), 0.165, zb + (d - 0.4) / 2 + 0.1)
  dressBed(m, { mw: bw - 0.04, zHead: zb + 0.02, zFoot: d / 2 - 0.03, y0: 0.4, thick: 0.27, deco: 'bedding' })
  if (wings) {
    for (const s of [-1, 1]) {
      const x = s * (bw / 2 + 0.24)
      m.box('main', 0.46, 0.17, 0.42, x, 0.36, -d / 2 + 0.06 + 0.21, { r: 0.012 })
      m.box('dark', 0.4, 0.012, 0.012, x, 0.495, -d / 2 + 0.06 + 0.43)
      m.box('accent', 0.46, 0.024, 0.44, x, 0.53, -d / 2 + 0.06 + 0.22, { r: 0.008 })
      m.box('light', 0.38, 0.01, 0.012, x, 0.352, -d / 2 + 0.06 + 0.4)
    }
  }
  return m.list
}

const bedPlatform: Builder = (w, h, d) => {
  const m = new M()
  const zb = -d / 2
  // estrado baixo japonês com borda recuada
  m.box('dark', w - 0.14, 0.07, d - 0.16, 0, 0.0, 0.0)
  m.box('main', w, 0.16, d, 0, 0.07, 0, { r: 0.012, grain: 'x' })
  m.box('accent', w - 0.1, 0.02, d - 0.1, 0, 0.23, 0, { r: 0.006 })
  // cabeceira baixa com prateleira
  m.box('main', w, h - 0.23, 0.05, 0, 0.23, zb + 0.025, { r: 0.008, grain: 'x' })
  m.box('main', w, 0.03, 0.2, 0, h - 0.1, zb + 0.1, { r: 0.006 })
  dressBed(m, { mw: w - 0.12, zHead: zb + 0.06, zFoot: d / 2 - 0.05, y0: 0.25, thick: 0.19, euro: false, throwBlanket: true, deco: 'accent' })
  return m.list
}

const bedCanopy: Builder = (w, h, d) => {
  const m = new M()
  const px = w / 2 - 0.03
  const pz = d / 2 - 0.03
  const post = (x: number, z: number, top: number) => {
    m.cyl('blackmetal', 0.016, 0.016, top, x, 0, z)
    m.sph('blackmetal', 0.026, 0.026, 0.026, x, top + 0.002, z)
    m.sph('blackmetal', 0.02, 0.02, 0.02, x, 0.2, z)
  }
  post(-px, -pz, h)
  post(px, -pz, h)
  post(-px, pz, h)
  post(px, pz, h)
  // moldura superior
  for (const z of [-pz, pz]) m.cyl('blackmetal', 0.012, 0.012, w - 0.06, 0, h - 0.04, z, { rot: [0, 0, Math.PI / 2] })
  for (const x of [-px, px]) m.cyl('blackmetal', 0.012, 0.012, d - 0.06, x, h - 0.04, 0, { rot: [Math.PI / 2, 0, 0] })
  // cabeceira em barras com arco
  m.cyl('blackmetal', 0.014, 0.014, w - 0.06, 0, 1.15, -pz, { rot: [0, 0, Math.PI / 2] })
  m.cyl('blackmetal', 0.014, 0.014, w - 0.06, 0, 0.3, -pz, { rot: [0, 0, Math.PI / 2] })
  const nb = Math.round((w - 0.1) / 0.09)
  for (let i = 0; i < nb; i++) m.cyl('blackmetal', 0.006, 0.006, 0.85, -((nb - 1) * 0.09) / 2 + i * 0.09, 0.3, -pz)
  m.tube('blackmetal', [[-px, 1.15, -pz], [-px * 0.5, 1.36, -pz], [0, 1.42, -pz], [px * 0.5, 1.36, -pz], [px, 1.15, -pz]], 0.012, { caps: true })
  // pés
  m.cyl('blackmetal', 0.014, 0.014, w - 0.06, 0, 0.4, pz, { rot: [0, 0, Math.PI / 2] })
  m.box('main', w - 0.1, 0.1, d - 0.1, 0, 0.3, 0, { r: 0.02 })
  dressBed(m, { mw: w - 0.14, zHead: -pz + 0.03, zFoot: pz - 0.03, y0: 0.4, thick: 0.25, deco: 'accent' })
  // cortinas translúcidas nos quatro cantos (laterais abertas)
  for (const s of [-1, 1]) {
    m.wave('sheer', 0.5, h - 0.1, 3, 0.03, s * (px - 0.25), 0.06, -pz + 0.04)
    m.wave('sheer', 0.5, h - 0.1, 3, 0.03, s * (px - 0.25), 0.06, pz - 0.04)
    m.wave('sheer', 0.5, h - 0.1, 3, 0.03, s * (px - 0.02), 0.06, -pz + 0.3, { ry: Math.PI / 2 })
    m.wave('sheer', 0.5, h - 0.1, 3, 0.03, s * (px - 0.02), 0.06, pz - 0.3, { ry: Math.PI / 2 })
  }
  return m.list
}

const bunk: Builder = (w, h, d) => {
  const m = new M()
  const pw = 0.06
  const levels = [0.3, 1.25]
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('main', pw, h, pw, sx * (w / 2 - pw / 2), 0, sz * (d / 2 - pw / 2), { r: 0.012, grain: 'y' })
  for (const y of levels) {
    m.box('main', w - 0.02, 0.05, d - 0.02, 0, y, 0, { r: 0.008 })
    m.box('bedding', w - 0.12, 0.15, d - 0.14, 0, y + 0.05, 0.0, { r: 0.05 })
    m.pillow('accent', 0.46, 0.12, 0.3, 0, y + 0.26, -d / 2 + 0.3, { n: 2.6, detail: 8, rot: [-0.2, 0, 0] })
    m.box('accent', w - 0.14, 0.05, d * 0.55, 0, y + 0.17, d * 0.18, { r: 0.02 })
  }
  // guarda-corpo superior e escada
  const gy = levels[1] + 0.2
  m.box('main', 0.03, 0.22, d * 0.7, -(w / 2 - 0.045), gy + 0.0 + 0.1, 0.1, { r: 0.008 })
  m.box('main', w - 0.1, 0.22, 0.03, 0, gy + 0.1, d / 2 - 0.05, { r: 0.008 })
  for (let i = 0; i < 5; i++) m.cyl('main', 0.016, 0.016, w * 0.3, w / 2 - 0.0, 0.25 + i * 0.25, d / 2 - 0.2 - 0.0, { rot: [0, 0, Math.PI / 2], seg: 16 })
  for (const dz of [-0.1, 0.1]) m.box('main', 0.035, 1.3, 0.035, w / 2 + 0.0, 0.75, d / 2 - 0.2 + dz, { r: 0.008, rot: [0.12, 0, 0] })
  return m.list
}

const crib: Builder = (w, h, d) => {
  const m = new M()
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('main', 0.05, h, 0.05, sx * (w / 2 - 0.025), 0, sz * (d / 2 - 0.025), { r: 0.012, grain: 'y' })
  m.box('main', w - 0.1, 0.04, d - 0.1, 0, 0.3, 0, { r: 0.008 })
  m.box('bedding', w - 0.14, 0.12, d - 0.14, 0, 0.34, 0, { r: 0.05 })
  // laterais com barras
  const nb = Math.round((d - 0.1) / 0.075)
  for (const sx of [-1, 1]) {
    m.box('main', 0.03, 0.035, d - 0.05, sx * (w / 2 - 0.025), h - 0.1, 0, { r: 0.01 })
    for (let i = 0; i < nb; i++) m.cyl('main', 0.0095, 0.0095, h - 0.4, sx * (w / 2 - 0.025), 0.4, -d / 2 + 0.07 + i * ((d - 0.14) / (nb - 1)), { seg: 12 })
  }
  // cabeceira e peseira cheias
  for (const sz of [-1, 1]) m.box('main', w - 0.1, h - 0.28, 0.03, 0, 0.26, sz * (d / 2 - 0.025), { r: 0.01, grain: 'y' })
  m.pillow('accent', 0.32, 0.07, 0.24, 0, 0.5, -d / 2 + 0.25, { n: 2.6, detail: 7 })
  return m.list
}

const nightFloat: Builder = (w, h, d) => {
  const m = new M()
  m.box('main', w, h, d, 0, 0, 0, { r: 0.012 })
  m.box('dark', w - 0.06, 0.012, 0.012, 0, h * 0.66, d / 2 - 0.004)
  m.box('dark', w - 0.06, 0.012, 0.012, 0, 0.002, d / 2 - 0.004)
  m.box('accent', w + 0.01, 0.022, d + 0.01, 0, h, 0, { r: 0.008 })
  m.box('light', w - 0.1, 0.008, 0.012, 0, -0.012, 0.0)
  m.cyl('brass', 0.006, 0.006, 0.1, 0, h * 0.32, d / 2 + 0.005, { rot: [0, 0, Math.PI / 2], seg: 12 })
  return m.list
}

const nightRound: Builder = (w, h) => {
  const m = new M()
  const r = w / 2
  m.lathe('main', [[r * 0.78, 0.1], [r * 0.82, 0.1], [r * 0.82, h - 0.03], [r * 0.78, h - 0.03]], 0, 0, 0, { seg: 64 })
  m.cyl('main', r * 0.78, r * 0.78, h - 0.13, 0, 0.1, 0, { seg: 64 })
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2
    m.cyl('main', 0.0075, 0.0075, h - 0.16, Math.sin(a) * r * 0.805, 0.115, Math.cos(a) * r * 0.805, { seg: 8 })
  }
  m.cyl('accent', r, r, 0.03, 0, h - 0.03, 0, { seg: 64 })
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    m.tube('wood', [[Math.sin(a) * r * 0.62, 0.1, Math.cos(a) * r * 0.62], [Math.sin(a) * r * 0.74, 0.04, Math.cos(a) * r * 0.74], [Math.sin(a) * r * 0.9, 0, Math.cos(a) * r * 0.9]], 0.012)
  }
  m.torus('brass', 0.028, 0.004, 0, h * 0.62, r * 0.82, { rot: [0, 0, 0], seg: 28 })
  return m.list
}

const benchEnd: Builder = (w, h, d) => {
  const m = new M()
  const legH = 0.15
  m.box('main', w, h - legH - 0.08, d, 0, legH, 0, { r: 0.03 })
  m.pillow('main', w - 0.02, 0.12, d - 0.02, 0, h - 0.06, 0, { n: 4, flat: 0.25, detail: 10 })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.cyl('brass', 0.014, 0.024, legH, sx * (w / 2 - 0.07), 0, sz * (d / 2 - 0.07))
  m.sph('brass', 0.012, 0.012, 0.012, 0, h - 0.0, 0)
  return m.list
}

export const BEDS = { bedTufted, bedFloat, bedPlatform, bedCanopy, bunk, crib, nightFloat, nightRound, benchEnd }
void rrect
