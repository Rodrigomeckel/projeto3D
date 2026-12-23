// Construtores paramétricos de móveis: cada modelo vira uma lista de peças (caixas, cilindros, esferas)
// que depois são mescladas por material (1 draw call por material em vez de dezenas).
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { HQ_BUILDERS } from './hq'

export type Slot =
  | 'main'
  | 'accent'
  | 'metal'
  | 'chrome'
  | 'dark'
  | 'screen'
  | 'white'
  | 'glass'
  | 'mirror'
  | 'leaf'
  | 'leaf2'
  | 'soil'
  | 'wood'
  | 'light'
  | 'ceramic'
  | 'brass'
  | 'bedding'
  | 'inox'
  | 'sheer'
  | 'opal'
  | 'rubber'
  | 'blackmetal'
  | 'foliage'
  | 'stem'

export interface Part {
  g: 'box' | 'cyl' | 'sph' | 'geo'
  /** geometria pronta (modelos de alta qualidade, já posicionada e com UV) */
  geo?: THREE.BufferGeometry
  slot: Slot
  /** box: [sx,sy,sz]; cyl: [rTop,rBottom,h]; sph: [rx,ry,rz] */
  s: [number, number, number]
  p: [number, number, number]
  r?: [number, number, number]
}

type Opts = Record<string, number | string | boolean>
export type Builder = (w: number, h: number, d: number, o: Opts) => Part[]

// y = base da peça (não o centro)
const B = (slot: Slot, sx: number, sy: number, sz: number, x = 0, y = 0, z = 0, r?: [number, number, number]): Part => ({
  g: 'box',
  slot,
  s: [sx, sy, sz],
  p: [x, y + sy / 2, z],
  r,
})
const C = (slot: Slot, rt: number, rb: number, h: number, x = 0, y = 0, z = 0, r?: [number, number, number]): Part => ({
  g: 'cyl',
  slot,
  s: [rt, rb, h],
  p: [x, y + h / 2, z],
  r,
})
// y = centro da esfera
const S = (slot: Slot, rx: number, ry: number, rz: number, x = 0, yc = 0, z = 0): Part => ({
  g: 'sph',
  slot,
  s: [rx, ry, rz],
  p: [x, yc, z],
})
const shift = (parts: Part[], dx: number, dy: number, dz: number): Part[] =>
  parts.map((p) => ({ ...p, p: [p.p[0] + dx, p.p[1] + dy, p.p[2] + dz] }))

const handle = (x: number, y: number, z: number, vertical = false): Part =>
  vertical ? B('metal', 0.012, 0.16, 0.012, x, y, z) : B('metal', 0.16, 0.012, 0.012, x, y, z)

// ---------------------------------------------------------------- SALA
const sofa: Builder = (w, h, d, o) => {
  const n = (o.seats as number) ?? 3
  const legH = h * 0.1
  const baseH = h * 0.2
  const armW = 0.16
  const backT = d * 0.26
  const seatTop = legH + baseH
  const parts: Part[] = []
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(C('dark', 0.025, 0.02, legH, sx * (w / 2 - 0.12), 0, sz * (d / 2 - 0.12)))
  parts.push(B('main', w, baseH, d, 0, legH, 0))
  const armH = h * 0.66
  parts.push(B('main', armW, armH - legH, d, -(w / 2 - armW / 2), legH, 0))
  parts.push(B('main', armW, armH - legH, d, w / 2 - armW / 2, legH, 0))
  parts.push(B('main', w - 2 * armW, h - legH, backT, 0, legH, -d / 2 + backT / 2))
  const cw = (w - 2 * armW) / n
  for (let i = 0; i < n; i++) {
    const x = -(w - 2 * armW) / 2 + cw * (i + 0.5)
    parts.push(B('main', cw - 0.02, h * 0.14, d - backT - 0.03, x, seatTop, backT / 2))
    parts.push(B('main', cw - 0.04, h * 0.36, 0.16, x, seatTop + h * 0.1, -d / 2 + backT + 0.05, [-0.2, 0, 0]))
  }
  return parts
}

const sofaL: Builder = (w, h, d) => {
  const main = shift(sofa(w, h, 0.95, { seats: 3 }), 0, 0, -d / 2 + 0.475)
  const legH = h * 0.1
  const baseH = h * 0.2
  const cd = d - 0.95
  return [
    ...main,
    B('main', 0.95, baseH, cd, w / 2 - 0.475, legH, d / 2 - cd / 2),
    B('main', 0.91, h * 0.14, cd - 0.02, w / 2 - 0.475, legH + baseH, d / 2 - cd / 2),
    C('dark', 0.025, 0.02, legH, w / 2 - 0.12, 0, d / 2 - 0.1),
    C('dark', 0.025, 0.02, legH, w / 2 - 0.83, 0, d / 2 - 0.1),
  ]
}

const armchair: Builder = (w, h, d) => {
  const legH = h * 0.14
  const parts: Part[] = []
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(C('wood', 0.022, 0.016, legH, sx * (w / 2 - 0.1), 0, sz * (d / 2 - 0.1)))
  parts.push(B('main', w, h * 0.22, d, 0, legH, 0))
  parts.push(B('main', w, h - legH, d * 0.24, 0, legH, -d / 2 + d * 0.12, [-0.08, 0, 0]))
  parts.push(B('main', 0.13, h * 0.55 - legH, d, -(w / 2 - 0.065), legH, 0))
  parts.push(B('main', 0.13, h * 0.55 - legH, d, w / 2 - 0.065, legH, 0))
  parts.push(B('accent', w - 0.3, h * 0.12, d - d * 0.3, 0, legH + h * 0.22, d * 0.1))
  return parts
}

const rack: Builder = (w, h, d, o) => {
  const susp = !!o.susp
  const legH = susp ? 0 : 0.12
  const bodyH = h - legH
  const parts: Part[] = []
  if (!susp) for (const sx of [-1, 1]) parts.push(B('wood', 0.04, legH, d - 0.06, sx * (w / 2 - 0.08), 0, 0))
  parts.push(B('main', w, bodyH, d, 0, legH, 0))
  const cols = 3
  const cw = w / cols
  for (let i = 1; i < cols; i++) parts.push(B('dark', 0.01, bodyH - 0.04, 0.005, -w / 2 + cw * i, legH + 0.02, d / 2 + 0.001))
  for (let i = 0; i < cols; i++) parts.push(handle(-w / 2 + cw * (i + 0.5) - 0.08, legH + bodyH * 0.72, d / 2 + 0.008))
  parts.push(B('accent', w + 0.01, 0.025, d + 0.01, 0, legH + bodyH, 0))
  return parts
}

const tv: Builder = (w, h, d, o) => {
  const stand = o.stand !== false
  const parts: Part[] = []
  const hs = stand ? 0.05 : 0
  parts.push(B('dark', w, h - hs, d, 0, hs, 0))
  parts.push(B('screen', w - 0.02, h - hs - 0.02, 0.004, 0, hs + 0.01, d / 2 + 0.001))
  if (stand) {
    parts.push(B('dark', w * 0.3, 0.012, d * 3, 0, 0, 0))
    parts.push(B('dark', 0.04, hs, d * 0.8, 0, 0, 0))
  }
  return parts
}

const coffeeRound: Builder = (w, h) => [
  C('main', w / 2, w / 2, 0.04, 0, h - 0.04, 0),
  C('wood', 0.03, 0.03, h - 0.04, 0, 0, 0),
  C('wood', w * 0.32, w * 0.32, 0.02, 0, 0.1, 0),
]

const coffeeRect: Builder = (w, h, d) => {
  const parts: Part[] = [B('main', w, 0.04, d, 0, h - 0.04, 0)]
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(B('dark', 0.035, h - 0.04, 0.035, sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06)))
  parts.push(B('accent', w - 0.14, 0.02, d - 0.14, 0, 0.12, 0))
  return parts
}

const shelf: Builder = (w, h, d, o) => {
  const rows = (o.rows as number) ?? 5
  const parts: Part[] = []
  parts.push(B('main', 0.025, h, d, -w / 2 + 0.0125, 0, 0))
  parts.push(B('main', 0.025, h, d, w / 2 - 0.0125, 0, 0))
  for (let i = 0; i <= rows; i++) parts.push(B('main', w, 0.025, d, 0, ((h - 0.025) / rows) * i, 0))
  parts.push(B('accent', w - 0.05, h, 0.01, 0, 0, -d / 2 + 0.005))
  // livros e objetos
  const rowH = (h - 0.025) / rows
  for (let i = 0; i < rows; i++) {
    const y = ((h - 0.025) / rows) * i + 0.025
    if (i % 2 === 0) {
      for (let k = 0; k < 5; k++) parts.push(B(k % 2 ? 'accent' : 'dark', 0.035, rowH * (0.6 + 0.08 * (k % 3)), d * 0.7, -w / 2 + 0.08 + k * 0.04, y, 0))
    } else {
      parts.push(C('white', 0.05, 0.05, rowH * 0.4, w * 0.2, y, 0))
    }
  }
  return parts
}

const tvPanel: Builder = (w, h, d, o) => {
  const slats = !!o.slats
  const parts: Part[] = [B('main', w, h, 0.03, 0, 0, -d / 2 + 0.015)]
  if (slats) {
    const n = Math.floor(w / 0.06)
    for (let i = 0; i < n; i++) parts.push(B('accent', 0.035, h, 0.025, -w / 2 + 0.03 + i * 0.06, 0, -d / 2 + 0.04))
  }
  parts.push(B('dark', w * 0.5, 0.03, 0.025, 0, h * 0.28, -d / 2 + 0.06))
  parts.push(B('dark', w, 0.04, d * 0.6, 0, 0.6, -d / 2 + d * 0.3 + 0.03))
  return parts
}

const diningTable: Builder = (w, h, d, o) => {
  const parts: Part[] = [B('main', w, 0.04, d, 0, h - 0.04, 0)]
  if (o.round) {
    return [C('main', w / 2, w / 2, 0.04, 0, h - 0.04, 0), C('wood', 0.06, 0.2, h - 0.04, 0, 0, 0)]
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(B('wood', 0.06, h - 0.04, 0.06, sx * (w / 2 - 0.1), 0, sz * (d / 2 - 0.1)))
  return parts
}

const chair: Builder = (w, h, d) => {
  const seatH = h * 0.5
  const parts: Part[] = []
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(B('wood', 0.03, seatH, 0.03, sx * (w / 2 - 0.03), 0, sz * (d / 2 - 0.03)))
  parts.push(B('main', w, 0.04, d, 0, seatH, 0))
  parts.push(B('main', w - 0.04, h - seatH - 0.04, 0.025, 0, seatH + 0.04, -d / 2 + 0.02, [-0.1, 0, 0]))
  for (const sx of [-1, 1]) parts.push(B('wood', 0.03, h - seatH - 0.04, 0.03, sx * (w / 2 - 0.03), seatH + 0.04, -d / 2 + 0.03))
  return parts
}

// ---------------------------------------------------------------- QUARTO
const bed: Builder = (w, h, d) => {
  const baseH = 0.28
  const mattH = 0.22
  const parts: Part[] = [
    B('wood', w, baseH, d, 0, 0.08, 0),
    B('white', w - 0.06, mattH, d - 0.14, 0, 0.08 + baseH, 0.04),
    B('main', w + 0.06, h - 0.08, 0.1, 0, 0.08, -d / 2 + 0.05),
    B('accent', w - 0.04, 0.06, d * 0.62, 0, 0.08 + baseH + mattH - 0.01, d * 0.19),
    B('accent', w - 0.04, 0.2, d * 0.32 + 0.0, 0, 0.08 + baseH + mattH - 0.01, d * 0.34, [0, 0, 0]),
  ]
  const pillows = w > 1.2 ? 2 : 1
  for (let i = 0; i < pillows; i++) {
    const px = pillows === 1 ? 0 : (i === 0 ? -1 : 1) * w * 0.22
    parts.push(B('white', Math.min(0.62, w / pillows - 0.1), 0.12, 0.38, px, 0.08 + baseH + mattH, -d / 2 + 0.34, [-0.15, 0, 0]))
  }
  for (const sx of [-1, 1]) parts.push(B('dark', 0.05, 0.08, 0.05, sx * (w / 2 - 0.06), 0, d / 2 - 0.06))
  for (const sx of [-1, 1]) parts.push(B('dark', 0.05, 0.08, 0.05, sx * (w / 2 - 0.06), 0, -d / 2 + 0.06))
  return parts
}

const wardrobe: Builder = (w, h, d, o) => {
  const doors = Math.max(2, Math.round(w / 0.5))
  const parts: Part[] = [B('main', w, h, d, 0, 0, 0)]
  const dw = w / doors
  for (let i = 1; i < doors; i++) parts.push(B('dark', 0.006, h - 0.1, 0.004, -w / 2 + dw * i, 0.05, d / 2 + 0.001))
  parts.push(B('dark', w - 0.02, 0.008, 0.004, 0, 0.05, d / 2 + 0.001))
  for (let i = 0; i < doors; i++) {
    const side = i % 2 === 0 ? 1 : -1
    parts.push(handle(-w / 2 + dw * (i + 0.5) + side * dw * 0.38, h * 0.45, d / 2 + 0.008, true))
  }
  if (o.sliding) parts.push(B('accent', w, 0.02, 0.02, 0, h - 0.02, d / 2 + 0.01))
  return parts
}

const nightstand: Builder = (w, h, d) => {
  const legH = 0.12
  const parts: Part[] = []
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(B('wood', 0.03, legH, 0.03, sx * (w / 2 - 0.04), 0, sz * (d / 2 - 0.04)))
  parts.push(B('main', w, h - legH, d, 0, legH, 0))
  parts.push(B('dark', w - 0.06, 0.005, 0.004, 0, legH + (h - legH) * 0.5, d / 2 + 0.001))
  parts.push(handle(-0.06, legH + (h - legH) * 0.74, d / 2 + 0.008))
  parts.push(handle(-0.06, legH + (h - legH) * 0.26, d / 2 + 0.008))
  return parts
}

const dresser: Builder = (w, h, d, o) => {
  const rows = (o.rows as number) ?? 3
  const legH = 0.12
  const parts: Part[] = []
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(B('wood', 0.035, legH, 0.035, sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06)))
  const bh = h - legH
  parts.push(B('main', w, bh, d, 0, legH, 0))
  for (let i = 1; i < rows; i++) parts.push(B('dark', w - 0.04, 0.005, 0.004, 0, legH + (bh / rows) * i, d / 2 + 0.001))
  for (let i = 0; i < rows; i++) parts.push(handle(-0.08, legH + (bh / rows) * (i + 0.7), d / 2 + 0.008))
  return parts
}

const desk: Builder = (w, h, d) => {
  const parts: Part[] = [B('main', w, 0.035, d, 0, h - 0.035, 0)]
  parts.push(B('metal', 0.04, h - 0.035, d - 0.08, -w / 2 + 0.04, 0, 0))
  parts.push(B('accent', 0.4, h - 0.035 - 0.05, d - 0.08, w / 2 - 0.24, 0.05, 0))
  for (let i = 0; i < 3; i++) parts.push(handle(w / 2 - 0.3, 0.12 + i * ((h - 0.2) / 3), d / 2 - 0.036))
  return parts
}

const officeChair: Builder = (w, h, d) => {
  const parts: Part[] = []
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    parts.push(B('dark', 0.3, 0.025, 0.04, Math.cos(a) * 0.15, 0.04, Math.sin(a) * 0.15, [0, -a, 0]))
    parts.push(S('dark', 0.025, 0.025, 0.025, Math.cos(a) * 0.29, 0.03, Math.sin(a) * 0.29))
  }
  parts.push(C('metal', 0.025, 0.025, h * 0.35, 0, 0.05, 0))
  parts.push(B('main', w, 0.08, d * 0.9, 0, h * 0.42, 0.02))
  parts.push(B('main', w - 0.04, h * 0.42, 0.07, 0, h * 0.5, -d / 2 + 0.03, [-0.12, 0, 0]))
  return parts
}

const mirrorFloor: Builder = (w, h, d) => [
  B('wood', w, h, 0.03, 0, 0, 0, [-0.12, 0, 0]),
  B('mirror', w - 0.08, h - 0.08, 0.005, 0, 0.04, 0.02, [-0.12, 0, 0]),
]

const mirrorRound: Builder = (w) => [
  { ...C('wood', w / 2, w / 2, 0.03, 0, 0, 0), p: [0, w / 2, 0], r: [Math.PI / 2, 0, 0] },
  { ...C('mirror', w / 2 - 0.03, w / 2 - 0.03, 0.005, 0, 0, 0), p: [0, w / 2, 0.018], r: [Math.PI / 2, 0, 0] },
]

// ---------------------------------------------------------------- COZINHA
const fridge: Builder = (w, h, d, o) => {
  const parts: Part[] = [B('metal', w, h, d, 0, 0.02, 0), B('dark', w - 0.04, 0.02, d - 0.06, 0, 0, 0)]
  const split = h * 0.34
  parts.push(B('dark', w - 0.02, 0.006, 0.004, 0, split, d / 2 + 0.002))
  if (o.duplex) parts.push(B('dark', 0.006, h - split - 0.08, 0.004, 0, split + 0.04, d / 2 + 0.002))
  parts.push(B('chrome', 0.025, 0.6, 0.03, -w / 2 + 0.06, h * 0.52, d / 2 + 0.02))
  parts.push(B('chrome', 0.025, 0.3, 0.03, -w / 2 + 0.06, split - 0.35, d / 2 + 0.02))
  return parts
}

const burners = (w: number, y: number, d: number): Part[] => {
  const parts: Part[] = []
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    parts.push(C('dark', 0.065, 0.065, 0.012, sx * w * 0.22, y, sz * d * 0.22))
    parts.push(C('metal', 0.03, 0.03, 0.012, sx * w * 0.22, y + 0.012, sz * d * 0.22))
  }
  return parts
}

const stove: Builder = (w, h, d) => [
  B('white', w, h - 0.05, d, 0, 0.03, 0),
  B('dark', w, 0.03, d, 0, h - 0.03, 0),
  ...burners(w, h, d),
  B('dark', w - 0.1, h * 0.42, 0.005, 0, 0.12, d / 2 + 0.002),
  B('glass', w - 0.14, h * 0.34, 0.006, 0, 0.16, d / 2 + 0.005),
  B('chrome', w - 0.14, 0.015, 0.025, 0, h * 0.62, d / 2 + 0.02),
  ...[-0.2, -0.07, 0.07, 0.2].map((x) => C('chrome', 0.014, 0.014, 0.02, x * (w / 0.6), h * 0.8, d / 2 + 0.01, [Math.PI / 2, 0, 0])),
  B('dark', w, 0.03, 0.03, 0, 0, d / 2 - 0.015),
]

const cooktop: Builder = (w, h, d) => [B('screen', w, h, d, 0, 0, 0), ...burners(w, h, d).map((p) => ({ ...p, slot: p.slot === 'metal' ? 'chrome' : 'dark' }) as Part)]

const oven: Builder = (w, h, d) => [
  B('metal', w, h, d, 0, 0, 0),
  B('dark', w - 0.08, h - 0.2, 0.005, 0, 0.06, d / 2 + 0.002),
  B('glass', w - 0.14, h - 0.28, 0.006, 0, 0.1, d / 2 + 0.005),
  B('chrome', w - 0.14, 0.015, 0.025, 0, h - 0.1, d / 2 + 0.02),
]

const microwave: Builder = (w, h, d) => [
  B('metal', w, h, d, 0, 0, 0),
  B('dark', w * 0.7, h - 0.06, 0.005, -w * 0.12, 0.03, d / 2 + 0.002),
  B('screen', w * 0.68, h - 0.08, 0.006, -w * 0.12, 0.04, d / 2 + 0.005),
  B('dark', w * 0.16, h - 0.08, 0.006, w * 0.37 - 0.02, 0.04, d / 2 + 0.005),
]

const cabBase: Builder = (w, h, d, o) => {
  const parts: Part[] = [B('dark', w - 0.04, 0.1, d - 0.06, 0, 0, -0.01), B('main', w, h - 0.1 - 0.04, d, 0, 0.1, 0), B('accent', w + 0.02, 0.04, d + 0.02, 0, h - 0.04, 0.005)]
  const bh = h - 0.14
  if (o.drawers) {
    for (let i = 1; i < 3; i++) parts.push(B('dark', w - 0.03, 0.004, 0.004, 0, 0.1 + (bh / 3) * i, d / 2 + 0.001))
    for (let i = 0; i < 3; i++) parts.push(handle(0 - 0.08, 0.1 + (bh / 3) * (i + 0.8), d / 2 + 0.008))
  } else {
    const doors = w > 0.7 ? 2 : 1
    for (let i = 1; i < doors; i++) parts.push(B('dark', 0.005, bh, 0.004, 0, 0.1, d / 2 + 0.001))
    for (let i = 0; i < doors; i++) parts.push(handle(-w / 2 + (w / doors) * (i + 0.5) + (i % 2 ? -0.05 : 0.05) * (doors > 1 ? 1 : 0), h - 0.2, d / 2 + 0.008, true))
  }
  return parts
}

const cabUpper: Builder = (w, h, d) => {
  const doors = w > 0.7 ? 2 : 1
  const parts: Part[] = [B('main', w, h, d, 0, 0, 0)]
  for (let i = 1; i < doors; i++) parts.push(B('dark', 0.005, h - 0.04, 0.004, 0, 0.02, d / 2 + 0.001))
  for (let i = 0; i < doors; i++) parts.push(handle(-w / 2 + (w / doors) * (i + 0.5) + (i % 2 ? -0.05 : 0.05) * (doors > 1 ? 1 : 0), 0.1, d / 2 + 0.008, true))
  return parts
}

const counter: Builder = (w, h, d) => {
  const parts: Part[] = [B('dark', w - 0.04, 0.1, d - 0.06, 0, 0, -0.01), B('main', w, h - 0.14, d, 0, 0.1, 0), B('accent', w + 0.02, 0.04, d + 0.02, 0, h - 0.04, 0.005)]
  const n = Math.max(2, Math.round(w / 0.6))
  const cw = w / n
  for (let i = 1; i < n; i++) parts.push(B('dark', 0.005, h - 0.14, 0.004, -w / 2 + cw * i, 0.1, d / 2 + 0.001))
  for (let i = 0; i < n; i++) parts.push(handle(-w / 2 + cw * (i + 0.5) - 0.06, h - 0.22, d / 2 + 0.008))
  return parts
}

const sink: Builder = (w, h, d) => {
  const parts = counter(w, h, d, {})
  const bw = Math.min(0.5, w * 0.45)
  parts.push(B('metal', bw, 0.005, d * 0.62, -w / 2 + bw / 2 + 0.1, h + 0.001, 0.0))
  parts.push(B('dark', bw - 0.04, 0.003, d * 0.62 - 0.04, -w / 2 + bw / 2 + 0.1, h + 0.006, 0))
  parts.push(C('chrome', 0.014, 0.014, 0.22, -w / 2 + bw + 0.14, h, -d / 2 + 0.08))
  parts.push(B('chrome', 0.02, 0.02, 0.15, -w / 2 + bw + 0.14, h + 0.2, -d / 2 + 0.15))
  return parts
}

const island: Builder = (w, h, d) => {
  const parts: Part[] = [B('main', w - 0.1, h - 0.04, d - 0.4, 0, 0, -0.15), B('accent', w + 0.04, 0.04, d, 0, h - 0.04, 0)]
  const n = Math.max(2, Math.round(w / 0.6))
  const cw = (w - 0.1) / n
  for (let i = 1; i < n; i++) parts.push(B('dark', 0.005, h - 0.1, 0.004, -(w - 0.1) / 2 + cw * i, 0.03, (d - 0.4) / 2 - 0.15 + 0.001))
  parts.push(B('dark', w - 0.2, h - 0.04, 0.03, 0, 0, d / 2 - 0.2))
  return parts
}

const stool: Builder = (w, h) => [
  C('main', w / 2, w / 2, 0.05, 0, h - 0.05, 0),
  C('metal', 0.018, 0.018, h - 0.05, 0, 0, 0),
  C('metal', w * 0.42, w * 0.42, 0.015, 0, 0, 0),
  C('metal', w * 0.38, w * 0.38, 0.01, 0, h * 0.36, 0),
]

const washer: Builder = (w, h, d) => [
  B('white', w, h, d, 0, 0, 0),
  { ...C('dark', w * 0.34, w * 0.34, 0.02, 0, 0, 0), p: [0, h * 0.45, d / 2 + 0.005], r: [Math.PI / 2, 0, 0] },
  { ...C('glass', w * 0.28, w * 0.28, 0.02, 0, 0, 0), p: [0, h * 0.45, d / 2 + 0.012], r: [Math.PI / 2, 0, 0] },
  B('dark', w - 0.1, 0.05, 0.005, 0, h - 0.1, d / 2 + 0.002),
]

const hood: Builder = (w, h, d) => [
  B('metal', w, 0.12, d, 0, 0, 0),
  B('metal', w * 0.35, h - 0.12, d * 0.5, 0, 0.12, -d * 0.2),
]

// ---------------------------------------------------------------- BANHEIRO
const toilet: Builder = (w, h, d) => [
  B('white', w - 0.04, h * 0.5, 0.18, 0, h * 0.36, -d / 2 + 0.11),
  S('white', w * 0.5 - 0.02, h * 0.22, d * 0.36, 0, h * 0.28, d * 0.1),
  B('white', w * 0.4, h * 0.3, d * 0.5, 0, 0, -0.02),
  B('white', w - 0.06, 0.03, d * 0.7, 0, h * 0.46, d * 0.1),
  B('chrome', 0.05, 0.012, 0.03, 0, h * 0.86 + 0.01, -d / 2 + 0.1),
]

const showerHead: Builder = (w, h) => [
  B('chrome', 0.02, 0.02, 0.28, 0, h - 0.04, -0.12, [0, 0, 0]),
  C('chrome', w / 2, w / 2 - 0.02, 0.025, 0, h - 0.075, 0.06),
  C('chrome', 0.015, 0.015, h - 0.05, 0, 0, -0.12),
]

const showerBox: Builder = (w, h, d) => {
  const parts: Part[] = [
    B('white', w, 0.06, d, 0, 0, 0),
    B('glass', w - 0.04, h - 0.08, 0.008, 0, 0.07, d / 2 - 0.02),
    B('glass', 0.008, h - 0.08, d * 0.55, w / 2 - 0.02, 0.07, d / 2 - 0.02 - d * 0.275),
    B('metal', w - 0.04, 0.025, 0.015, 0, h - 0.025, d / 2 - 0.02),
    B('metal', 0.015, 0.025, d * 0.55, w / 2 - 0.02, h - 0.025, d / 2 - 0.02 - d * 0.275),
    B('metal', 0.02, h - 0.06, 0.02, -w / 2 + 0.02, 0.06, d / 2 - 0.02),
  ]
  parts.push(B('chrome', 0.02, 0.02, 0.2, -w / 2 + 0.2, h * 0.92 - 0.02, -d / 2 + 0.12))
  parts.push(C('chrome', 0.1, 0.09, 0.02, -w / 2 + 0.2, h * 0.92 - 0.04, -d / 2 + 0.25))
  return parts
}

const vessel: Builder = (w, h, d) => [S('white', w / 2, h * 0.8, d / 2, 0, h * 0.8, 0), C('chrome', 0.012, 0.012, 0.2, 0, 0, -d / 2 + 0.04)]

const vanity: Builder = (w, h, d) => {
  const parts = cabBase(w, h - 0.14, d, { drawers: true }).map((p) => ({ ...p, p: [p.p[0], p.p[1] + 0.0, p.p[2]] as [number, number, number] }))
  parts.push(B('white', w + 0.02, 0.03, d + 0.02, 0, h - 0.17, 0.005))
  parts.push(S('white', Math.min(0.24, w * 0.3), 0.09, d * 0.36, 0, h - 0.1, 0))
  parts.push(C('chrome', 0.012, 0.012, 0.2, 0, h - 0.14, -d / 2 + 0.06))
  return parts
}

const mirrorWall: Builder = (w, h) => [B('wood', w, h, 0.025, 0, 0, 0), B('mirror', w - 0.04, h - 0.04, 0.005, 0, 0.02, 0.014)]

const bathCab: Builder = (w, h, d) => [
  B('white', w, h, d, 0, 0, 0),
  B('mirror', w / 2 - 0.02, h - 0.04, 0.005, -w / 4, 0.02, d / 2 + 0.003),
  B('mirror', w / 2 - 0.02, h - 0.04, 0.005, w / 4, 0.02, d / 2 + 0.003),
]

const bathtub: Builder = (w, h, d) => [
  B('white', w, h, d, 0, 0, 0),
  B('glass', w - 0.2, 0.01, d - 0.2, 0, h - 0.06, 0),
  C('chrome', 0.015, 0.015, 0.2, -w / 2 + 0.2, h, -d / 2 + 0.05),
]

// ---------------------------------------------------------------- ILUMINAÇÃO
const lampFloor: Builder = (w, h) => [
  C('metal', w * 0.35, w * 0.35, 0.025, 0, 0, 0),
  C('metal', 0.012, 0.012, h * 0.78, 0, 0.02, 0),
  C('light', w * 0.4, w / 2, h * 0.2, 0, h * 0.78, 0),
]

const lampTable: Builder = (w, h) => [
  C('white', w * 0.28, w * 0.28, h * 0.5, 0, 0, 0),
  C('light', w * 0.28, w / 2, h * 0.38, 0, h * 0.5, 0),
]

const pendant: Builder = (w, h) => [
  C('dark', 0.004, 0.004, h * 0.55, 0, h * 0.45, 0),
  C('dark', 0.025, 0.025, 0.03, 0, h - 0.03, 0),
  C('accent', w * 0.1, w / 2, h * 0.3, 0, 0.12, 0),
  C('light', w * 0.35, w * 0.35, 0.02, 0, 0.115, 0),
]

const recessed: Builder = (w, h) => [C('white', w / 2, w / 2, h, 0, 0, 0), C('light', w * 0.36, w * 0.36, 0.004, 0, -0.001, 0)]

const plafon: Builder = (w, h, d) => [B('white', w, h, d, 0, 0, 0), B('light', w - 0.06, 0.01, d - 0.06, 0, -0.004, 0)]

const sconce: Builder = (w, h, d) => [
  B('dark', w * 0.5, h * 0.5, 0.025, 0, h * 0.25, -d / 2 + 0.012),
  B('light', w * 0.35, h * 0.5, d * 0.5, 0, h * 0.2, -d / 2 + 0.05),
]

// ---------------------------------------------------------------- DECORAÇÃO
const plant: Builder = (w, h, d, o) => {
  const variant = (o.variant as string) ?? 'fiddle'
  const potH = h * (variant === 'succulent' ? 0.5 : 0.22)
  const parts: Part[] = [C('white', w * 0.3, w * 0.22, potH, 0, 0, 0), C('soil', w * 0.28, w * 0.28, 0.01, 0, potH, 0)]
  if (variant === 'succulent') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      parts.push(S('leaf2', w * 0.09, w * 0.16, w * 0.05, Math.cos(a) * w * 0.14, potH + w * 0.1, Math.sin(a) * w * 0.14))
    }
    parts.push(S('leaf', w * 0.1, w * 0.18, w * 0.1, 0, potH + w * 0.12, 0))
    return parts
  }
  if (variant === 'palm') {
    parts.push(C('wood', 0.03, 0.04, h * 0.55, 0, potH, 0))
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2
      parts.push(S(i % 2 ? 'leaf' : 'leaf2', w * 0.45, h * 0.035, w * 0.09, Math.cos(a) * w * 0.28, h * (0.72 + (i % 3) * 0.05), Math.sin(a) * w * 0.28))
    }
    return parts
  }
  parts.push(C('wood', 0.012, 0.018, h * 0.6, 0, potH, 0))
  const n = variant === 'small' ? 5 : 8
  for (let i = 0; i < n; i++) {
    const a = i * 2.4
    const f = 0.3 + (i / n) * 0.7
    parts.push(S(i % 2 ? 'leaf' : 'leaf2', w * 0.2, h * 0.09, w * 0.14, Math.cos(a) * w * 0.25 * f, potH + h * (0.25 + 0.6 * f) * 0.9, Math.sin(a) * w * 0.25 * f))
  }
  return parts
}

const painting: Builder = (w, h, d, o) => {
  const parts: Part[] = [B('wood', w, h, d, 0, 0, 0), B('white', w - 0.06, h - 0.06, 0.004, 0, 0.03, d / 2 + 0.001)]
  const art = (o.art as string) ?? 'abstract'
  if (art === 'abstract') {
    parts.push(B('main', (w - 0.1) * 0.55, (h - 0.1) * 0.7, 0.005, -w * 0.12, h * 0.2, d / 2 + 0.004))
    parts.push(B('accent', (w - 0.1) * 0.3, (h - 0.1) * 0.4, 0.006, w * 0.16, h * 0.3, d / 2 + 0.006))
    parts.push(S('dark', w * 0.06, w * 0.06, 0.004, w * 0.05, h * 0.25, d / 2 + 0.01))
  } else {
    parts.push(B('main', w - 0.1, h - 0.1, 0.005, 0, 0.05, d / 2 + 0.004))
  }
  return parts
}

const rug: Builder = (w, h, d, o) => (o.round ? [C('main', w / 2, w / 2, h, 0, 0, 0)] : [B('main', w, h, d, 0, 0, 0), B('accent', w - 0.1, h + 0.002, d - 0.1, 0, 0, 0)])


// ---------- objetos de piso ----------
const rugRunner: Builder = (w, h, d) => {
  const parts: Part[] = [B('main', w, h, d, 0, 0, 0), B('accent', w - 0.08, h + 0.002, d - 0.08, 0, 0, 0)]
  const n = Math.max(3, Math.round(d / 0.45))
  for (let i = 0; i < n; i++) parts.push(B('main', w - 0.2, h + 0.004, 0.05, 0, 0, -d / 2 + 0.2 + ((d - 0.4) / Math.max(1, n - 1)) * i))
  return parts
}
const rugCheck: Builder = (w, h, d, o) => {
  const nx = Number(o.nx ?? 6)
  const nz = Number(o.nz ?? 4)
  const cw = w / nx
  const cd = d / nz
  const parts: Part[] = []
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) parts.push(B((i + j) % 2 ? 'accent' : 'main', cw, h, cd, -w / 2 + cw * (i + 0.5), 0, -d / 2 + cd * (j + 0.5)))
  return parts
}
const rugFringe: Builder = (w, h, d) => {
  const parts: Part[] = [B('main', w, h, d, 0, 0, 0), B('accent', w * 0.6, h + 0.002, d * 0.6, 0, 0, 0)]
  const n = Math.round(w / 0.04)
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) parts.push(B('accent', 0.012, h * 0.7, 0.06, -w / 2 + (w / n) * (i + 0.5), 0, s * (d / 2 + 0.03)))
  return parts
}
const doormat: Builder = (w, h, d) => [B('dark', w, h, d, 0, 0, 0), B('accent', w - 0.06, h + 0.003, d - 0.06, 0, 0, 0), B('dark', w - 0.14, h + 0.005, 0.03, 0, 0, 0)]
const threshold: Builder = (w, h, d) => [B('metal', w, h, d, 0, 0, 0), B('dark', w, h * 0.4, d * 0.3, 0, h, 0)]
const platform: Builder = (w, h, d) => {
  const parts: Part[] = [B('dark', w - 0.04, h - 0.01, d - 0.04, 0, 0, 0)]
  const n = Math.max(2, Math.round(d / 0.14))
  for (let i = 0; i < n; i++) parts.push(B('main', w, 0.02, d / n - 0.004, 0, h - 0.02, -d / 2 + (d / n) * (i + 0.5)))
  return parts
}
const step: Builder = (w, h, d) => [B('main', w, h, d, 0, 0, 0), B('accent', w + 0.02, 0.02, d * 0.12, 0, h - 0.02, d / 2 - d * 0.06)]

// ---------- V3: peças adicionais ----------
const puff: Builder = (w, h) => [C('main', w / 2, w / 2 - 0.02, h * 0.85, 0, 0.04, 0), C('accent', w / 2 + 0.005, w / 2 + 0.005, 0.02, 0, h * 0.88, 0), C('dark', 0.015, 0.015, 0.04, -w * 0.3, 0, 0), C('dark', 0.015, 0.015, 0.04, w * 0.3, 0, 0), C('dark', 0.015, 0.015, 0.04, 0, 0, w * 0.3), C('dark', 0.015, 0.015, 0.04, 0, 0, -w * 0.3)]

const bench: Builder = (w, h, d) => {
  const parts: Part[] = [B('main', w, 0.06, d, 0, h - 0.06, 0)]
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(B('metal', 0.04, h - 0.06, 0.04, sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.05)))
  return parts
}

const headboard: Builder = (w, h, d) => [B('main', w, h, d, 0, 0, 0), B('accent', w - 0.12, h - 0.25, d + 0.02, 0, 0.12, 0.0), B('dark', 0.05, 0.25, d, -w / 2 + 0.05, 0, 0), B('dark', 0.05, 0.25, d, w / 2 - 0.05, 0, 0)]

const vanityTable: Builder = (w, h, d) => {
  const parts: Part[] = [B('main', w, 0.035, d, 0, 0.73, 0)]
  for (const sx of [-1, 1]) parts.push(B('metal', 0.04, 0.73, d - 0.06, sx * (w / 2 - 0.03), 0, 0))
  parts.push(B('accent', w - 0.3, 0.14, d - 0.08, 0, 0.55, 0))
  parts.push(B('mirror', w * 0.7, h - 0.85, 0.02, 0, 0.82, -d / 2 + 0.03))
  parts.push(B('dark', w * 0.7 + 0.04, h - 0.83, 0.015, 0, 0.81, -d / 2 + 0.018))
  return parts
}

const tub: Builder = (w, h, d) => [
  B('white', w, h * 0.55, d, 0, h * 0.45, 0),
  B('dark', w - 0.1, 0.004, d - 0.1, 0, h * 1.0 + 0.0, 0),
  B('main', 0.04, h * 0.45, d - 0.06, -w / 2 + 0.04, 0, 0),
  B('main', 0.04, h * 0.45, d - 0.06, w / 2 - 0.04, 0, 0),
  C('chrome', 0.012, 0.012, 0.2, 0, h, -d / 2 + 0.06),
  B('chrome', 0.02, 0.02, 0.12, 0, h + 0.18, -d / 2 + 0.1),
]

const chandelier: Builder = (w, h) => {
  const parts: Part[] = [C('dark', 0.004, 0.004, h * 0.45, 0, h * 0.55, 0), C('metal', 0.04, 0.04, 0.03, 0, h - 0.03, 0), C('metal', w / 2, w / 2, 0.012, 0, h * 0.5, 0)]
  const n = 6
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    parts.push(C('metal', 0.008, 0.008, 0.18, Math.cos(a) * w * 0.45, h * 0.5, Math.sin(a) * w * 0.45))
    parts.push(S('light', 0.035, 0.05, 0.035, Math.cos(a) * w * 0.45, h * 0.5 + 0.2, Math.sin(a) * w * 0.45))
  }
  return parts
}

const ledStrip: Builder = (w, h, d) => [B('white', w, h, d, 0, 0, 0), B('light', w - 0.02, h * 0.5, d * 0.5, 0, -0.001, 0)]

const cushion: Builder = (w, h, d) => [S('main', w / 2, h / 2, d / 2, 0, h / 2, 0), B('accent', w * 0.9, 0.01, d * 0.9, 0, h * 0.5, 0)]

const wallShelf: Builder = (w, h, d) => [B('main', w, h, d, 0, 0, 0), B('metal', 0.02, 0.1, d * 0.8, -w / 2 + 0.08, -0.1, 0), B('metal', 0.02, 0.1, d * 0.8, w / 2 - 0.08, -0.1, 0)]

const dryer: Builder = (w, h, d) => [
  B('white', w, h, d, 0, 0, 0),
  { ...C('dark', w * 0.34, w * 0.34, 0.02, 0, 0, 0), p: [0, h * 0.45, d / 2 + 0.005], r: [Math.PI / 2, 0, 0] },
  { ...C('glass', w * 0.28, w * 0.28, 0.02, 0, 0, 0), p: [0, h * 0.45, d / 2 + 0.012], r: [Math.PI / 2, 0, 0] },
  B('metal', w - 0.1, 0.05, 0.005, 0, h - 0.1, d / 2 + 0.002),
]

const niche: Builder = (w, h, d) => [B('white', w, 0.02, d, 0, 0, 0), B('white', w, 0.02, d, 0, h - 0.02, 0), B('white', 0.02, h, d, -w / 2 + 0.01, 0, 0), B('white', 0.02, h, d, w / 2 - 0.01, 0, 0), B('dark', w - 0.04, h - 0.04, 0.01, 0, 0.02, -d / 2 + 0.005), B('accent', w - 0.04, 0.012, d - 0.02, 0, h * 0.5, 0)]

const curtain: Builder = (w, h, d) => {
  const parts: Part[] = [C('metal', 0.012, 0.012, w + 0.2, 0, h - 0.06, 0, [0, 0, Math.PI / 2])]
  parts[0] = { ...parts[0], p: [0, h - 0.06, 0] }
  const n = Math.round(w / 0.12)
  for (let i = 0; i < n; i++) parts.push(B('main', w / n + 0.005, h - 0.1, d * (0.5 + (i % 2) * 0.5), -w / 2 + (w / n) * (i + 0.5), 0.02, (i % 2) * 0.01))
  return parts
}

const vase: Builder = (w, h) => [C('main', w * 0.28, w * 0.42, h * 0.7, 0, 0, 0), C('main', w * 0.14, w * 0.28, h * 0.3, 0, h * 0.7, 0), S('leaf2', w * 0.28, h * 0.12, w * 0.18, 0, h * 1.02, 0)]

const books: Builder = (w, h, d) => [
  B('accent', w, h * 0.35, d, 0, 0, 0),
  B('main', w * 0.9, h * 0.3, d * 0.9, 0.01, h * 0.35, 0.01),
  B('dark', w * 0.8, h * 0.3, d * 0.85, -0.01, h * 0.65, 0),
]

const sculpture: Builder = (w, h) => [C('white', w * 0.45, w * 0.5, h * 0.25, 0, 0, 0), S('accent', w * 0.38, h * 0.3, w * 0.38, 0, h * 0.55, 0), S('main', w * 0.22, h * 0.16, w * 0.22, 0, h * 0.88, 0)]

const bowl: Builder = (w, h) => [C('main', w / 2, w * 0.2, h, 0, 0, 0)]

const clock: Builder = (w) => [
  { ...C('dark', w / 2, w / 2, 0.04, 0, 0, 0), p: [0, w / 2, 0], r: [Math.PI / 2, 0, 0] },
  { ...C('white', w / 2 - 0.02, w / 2 - 0.02, 0.01, 0, 0, 0), p: [0, w / 2, 0.022], r: [Math.PI / 2, 0, 0] },
  B('dark', 0.012, w * 0.35, 0.006, 0, w / 2, 0.03),
  B('dark', w * 0.28, 0.01, 0.006, w * 0.12, w / 2, 0.03),
]

const blockFallback: Builder = (w, h, d) => [B('main', w, h, d, 0, 0, 0)]

export const BUILDERS: Record<string, Builder> = {
  sofa,
  sofaL,
  armchair,
  rack,
  tv,
  coffeeRound,
  coffeeRect,
  shelf,
  tvPanel,
  diningTable,
  chair,
  bed,
  wardrobe,
  nightstand,
  dresser,
  desk,
  officeChair,
  mirrorFloor,
  mirrorRound,
  fridge,
  stove,
  cooktop,
  oven,
  microwave,
  cabBase,
  cabUpper,
  counter,
  sink,
  island,
  stool,
  washer,
  hood,
  toilet,
  showerHead,
  showerBox,
  vessel,
  vanity,
  mirrorWall,
  bathCab,
  bathtub,
  lampFloor,
  lampTable,
  pendant,
  recessed,
  plafon,
  sconce,
  plant,
  painting,
  puff,
  bench,
  headboard,
  vanityTable,
  tub,
  chandelier,
  ledStrip,
  cushion,
  wallShelf,
  dryer,
  niche,
  rug,
  rugRunner,
  rugCheck,
  rugFringe,
  doormat,
  threshold,
  platform,
  step,
  curtain,
  vase,
  books,
  sculpture,
  bowl,
  clock,
  block: blockFallback,
  ...HQ_BUILDERS,
}

export function buildParts(model: string, w: number, h: number, d: number, opts: Opts = {}): Part[] {
  return (BUILDERS[model] ?? blockFallback)(w, h, d, opts)
}

// ---------- geometria mesclada por material ----------
function partGeometry(p: Part): THREE.BufferGeometry {
  let g: THREE.BufferGeometry
  if (p.g === 'geo') return p.geo!
  if (p.g === 'box') g = new THREE.BoxGeometry(p.s[0], p.s[1], p.s[2])
  else if (p.g === 'cyl') g = new THREE.CylinderGeometry(Math.max(p.s[0], 0.0005), Math.max(p.s[1], 0.0005), p.s[2], 20)
  else {
    g = new THREE.SphereGeometry(1, 18, 12)
    g.scale(p.s[0], p.s[1], p.s[2])
  }
  if (p.r) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(p.r[0], p.r[1], p.r[2]))
    g.applyMatrix4(m)
  }
  g.translate(p.p[0], p.p[1], p.p[2])
  return g
}

/** Escala as peças da dimensão de referência (w0,h0,d0) para a dimensão final do móvel. */
export function mergeBySlot(parts: Part[]): Map<Slot, THREE.BufferGeometry> {
  const bySlot = new Map<Slot, THREE.BufferGeometry[]>()
  for (const p of parts) {
    const arr = bySlot.get(p.slot) ?? []
    arr.push(partGeometry(p))
    bySlot.set(p.slot, arr)
  }
  const out = new Map<Slot, THREE.BufferGeometry>()
  bySlot.forEach((geoms, slot) => {
    const merged = geoms.length === 1 ? geoms[0] : mergeGeometries(geoms, false)
    if (geoms.length > 1) geoms.forEach((g) => g.dispose())
    if (merged) out.set(slot, merged)
  })
  return out
}
