// Geometria de portas e janelas: batente, guarnição (alizar) nas duas faces, folha com desenho
// próprio para pintura ou madeira, dobradiças, maçaneta com roseta e caixilhos com vedação.
// Coordenadas do vão: x ao longo da parede (centro em 0), y=0 no piso/peitoril, +Z = face A.
import { M, type V3 } from '../furniture/hq/kit'
import type { Part } from '../furniture/builders'

export interface OpeningSpec {
  type: 'door' | 'window'
  kind: string
  w: number
  h: number
  /** espessura da parede */
  t: number
  hinge: 'left' | 'right'
  swing: 1 | -1
  leaf: number
  /** acabamento pintado (almofadas) ou madeira (veio vertical) */
  paint: boolean
}

export interface MovingLeaf {
  key: string
  parts: Part[]
  /** posição e rotação para o ângulo de abertura (graus) */
  motion: (angle: number) => { p: V3; r: V3 }
}

const DEG = Math.PI / 180
const FR = 0.035 // espessura visível do batente
const AXIS_X: V3 = [0, 0, Math.PI / 2]
const AXIS_Z: V3 = [Math.PI / 2, 0, 0]

/** Guarnição em volta do vão, numa face da parede (f = ±1). */
function architrave(m: M, w: number, h: number, t: number, f: number, aw: number) {
  const z = f * (t / 2 + 0.007)
  const xi = w / 2 - FR + 0.008
  const top = h - FR + 0.008
  for (const s of [-1, 1]) m.box('main', aw, top + aw, 0.014, s * (xi + aw / 2), 0, z, { r: 0.004, grain: 'y' })
  m.box('main', 2 * xi, aw, 0.014, 0, top, z, { r: 0.004, grain: 'x' })
}

/** Maçaneta de alavanca com roseta + entrada de chave, na face z=zf virada para f. */
function lever(m: M, x: number, zf: number, f: number, dir: number, metal: 'inox' | 'brass' | 'blackmetal') {
  const y = 1.04
  m.cyl(metal, 0.027, 0.027, 0.008, x, y, zf + f * 0.004, { rot: AXIS_Z, seg: 32 })
  m.cyl(metal, 0.0095, 0.0095, 0.04, x, y, zf + f * 0.028, { rot: AXIS_Z, seg: 16 })
  m.cyl(metal, 0.0095, 0.0095, 0.125, x + dir * 0.056, y, zf + f * 0.048, { rot: AXIS_X, seg: 16 })
  m.sph(metal, 0.0105, 0.0105, 0.0105, x - dir * 0.0065, y, zf + f * 0.048, { seg: 16 })
  m.sph(metal, 0.0095, 0.0095, 0.0095, x + dir * 0.1185, y, zf + f * 0.048, { seg: 16 })
  m.cyl(metal, 0.022, 0.022, 0.006, x, 0.93, zf + f * 0.003, { rot: AXIS_Z, seg: 28 })
  m.cyl('dark', 0.0045, 0.0045, 0.0012, x, 0.935, zf + f * 0.0066, { rot: AXIS_Z, seg: 12 })
  m.box('dark', 0.0035, 0.012, 0.0012, x, 0.92, zf + f * 0.0066, { r: 0.0004 })
}

/** Barra puxadora vertical (porta de entrada / correr). */
function pullBar(m: M, x: number, zf: number, f: number, y0: number, len: number, metal: 'inox' | 'blackmetal') {
  m.cyl(metal, 0.014, 0.014, len, x, y0, zf + f * 0.06, { seg: 20 })
  for (const y of [y0 + 0.08, y0 + len - 0.08]) m.cyl(metal, 0.009, 0.009, 0.06, x, y, zf + f * 0.03, { rot: AXIS_Z, seg: 14 })
}

/** Folha de porta. x de `x0` até `x0 + lw`, z centrado em zc, base em y0. */
function doorSlab(m: M, x0: number, lw: number, y0: number, lh: number, zc: number, th: number, paint: boolean, lockSide: number, groove: boolean) {
  const cx = x0 + lw / 2
  if (!paint) {
    m.box('main', lw, lh, th, cx, y0, zc, { r: 0.0025, grain: 'y' })
    if (groove) {
      const gx = cx + lockSide * (lw / 2 - 0.2)
      for (const f of [-1, 1]) m.box('dark', 0.004, lh - 0.004, 0.0016, gx, y0 + 0.002, zc + f * (th / 2), { r: 0.0004 })
    }
    return
  }
  // pintada: núcleo rebaixado + montantes e travessas salientes formando duas almofadas
  m.box('main', lw - 0.002, lh - 0.002, th - 0.014, cx, y0 + 0.001, zc, { r: 0.001, grain: 'y' })
  const st = Math.min(0.11, lw * 0.16)
  const rails: [number, number][] = [
    [0, 0.2],
    [0.94, 0.14],
    [lh - 0.11, 0.11],
  ]
  for (const f of [-1, 1]) {
    const z = zc + f * (th / 2 - 0.0035)
    for (const s of [-1, 1]) m.box('main', st, lh, 0.007, cx + s * (lw / 2 - st / 2), y0, z, { r: 0.0028, grain: 'y' })
    for (const [ry, rh] of rails) m.box('main', lw - 2 * st, rh, 0.007, cx, y0 + ry, z, { r: 0.0028, grain: 'x' })
    // filetes dentro das almofadas
    for (const [a, b] of [[0.2, 0.94], [1.08, lh - 0.11]] as [number, number][]) {
      const iw = lw - 2 * st - 0.07
      const ih = b - a - 0.07
      if (ih < 0.1 || iw < 0.1) continue
      for (const yy of [a + 0.035, b - 0.047]) m.box('main', iw, 0.012, 0.004, cx, y0 + yy, zc + f * (th / 2 - 0.0065), { r: 0.0018 })
      for (const s of [-1, 1]) m.box('main', 0.012, ih - 0.024, 0.004, cx + s * (iw / 2 - 0.006), y0 + a + 0.047, zc + f * (th / 2 - 0.0065), { r: 0.0018 })
    }
  }
}

function hingedDoor(spec: OpeningSpec, key: string, hs: number, lw: number, pivotAbs: number, o: { entry: boolean; handle: boolean }): MovingLeaf {
  const { h, t, swing, leaf: th, paint } = spec
  const s = -swing // face para onde a porta abre
  const m = new M()
  const lh = h - FR - 0.012
  const zc = -s * (th / 2)
  const x0 = hs > 0 ? -lw : 0
  doorSlab(m, x0, lw, 0.008, lh, zc, th, paint, -hs, !o.entry)
  // dobradiças
  for (const y of [0.18, lh / 2, lh - 0.24]) {
    m.cyl('inox', 0.0085, 0.0085, 0.09, 0, y, s * 0.006, { seg: 14 })
    for (const yy of [y - 0.006, y + 0.09]) m.sph('inox', 0.0085, 0.006, 0.0085, 0, yy + 0.003, s * 0.006, { seg: 10 })
  }
  const lockX = -hs * (lw - 0.065)
  const faceS = zc + s * (th / 2)
  const faceO = zc - s * (th / 2)
  if (o.entry) {
    lever(m, lockX, faceS, s, hs, 'blackmetal')
    pullBar(m, lockX, faceO, -s, 0.55, 1.1, 'inox')
  } else if (o.handle) {
    lever(m, lockX, faceS, s, hs, 'inox')
    lever(m, lockX, faceO, -s, hs, 'inox')
  }
  const z = s * (t / 2 - 0.002)
  return { key, parts: m.list, motion: (a) => ({ p: [pivotAbs, 0, z], r: [0, -hs * a * swing * DEG, 0] }) }
}

/** Caixilho (folha de janela/porta de vidro) centrado em (0, yc). */
function sash(m: M, lw: number, lh: number, yc: number, th: number, pf: number) {
  const y0 = yc - lh / 2
  for (const s of [-1, 1]) m.box('main', pf, lh, th, s * (lw / 2 - pf / 2), y0, 0, { r: 0.004, grain: 'y' })
  for (const y of [y0, y0 + lh - pf]) m.box('main', lw - 2 * pf, pf, th, 0, y, 0, { r: 0.004, grain: 'x' })
  const gw = lw - 2 * pf
  const gh = lh - 2 * pf
  for (const s of [-1, 1]) m.box('rubber', 0.007, gh, th * 0.55, s * (gw / 2 - 0.0035), y0 + pf, 0, { r: 0.001 })
  for (const y of [y0 + pf, y0 + pf + gh - 0.007]) m.box('rubber', gw - 0.014, 0.007, th * 0.55, 0, y, 0, { r: 0.001 })
  m.box('glass', gw - 0.012, gh - 0.012, 0.006, 0, y0 + pf + 0.006, 0, { r: 0.001 })
}

function windowPull(m: M, x: number, y: number, zf: number, f: number) {
  m.box('inox', 0.018, 0.12, 0.006, x, y - 0.06, zf + f * 0.003, { r: 0.002 })
  m.box('inox', 0.012, 0.09, 0.018, x, y - 0.045, zf + f * 0.014, { r: 0.004 })
}

export function buildOpening(spec: OpeningSpec): { fixed: Part[]; leaves: MovingLeaf[] } {
  const { type, kind, w, h, t, paint, swing, leaf: th } = spec
  const hs = spec.hinge === 'left' ? -1 : 1
  const fixed = new M()
  const leaves: MovingLeaf[] = []
  const iw = w - 2 * FR
  const isDoor = type === 'door'

  // batente / marco
  for (const s of [-1, 1]) fixed.box('main', FR, h, t + 0.004, s * (w / 2 - FR / 2), 0, 0, { r: 0.002, grain: 'y' })
  fixed.box('main', iw, FR, t + 0.004, 0, h - FR, 0, { r: 0.002, grain: 'x' })
  if (!isDoor) {
    fixed.box('main', iw, FR, t + 0.004, 0, 0.002, 0, { r: 0.002, grain: 'x' })
    // peitoril de pedra (2 mm acima do vão para não disputar a mesma face da parede)
    fixed.box('stone', w + 0.09, 0.03, t + 0.07, 0, -0.028, 0, { r: 0.006 })
  }
  const aw = isDoor ? 0.065 : 0.04
  if (kind !== 'balcony') for (const f of [-1, 1]) architrave(fixed, w, h, t, f, aw)

  if (kind === 'swing' || kind === 'entry') {
    // batedor atrás da folha
    const s = -swing
    const zStop = s * (t / 2 - th - 0.011)
    for (const x of [-1, 1]) fixed.box('main', 0.012, h - FR, 0.016, x * (iw / 2 - 0.006), 0, zStop, { r: 0.002, grain: 'y' })
    fixed.box('main', iw - 0.024, 0.012, 0.016, 0, h - FR - 0.012, zStop, { r: 0.002, grain: 'x' })
    leaves.push(hingedDoor(spec, 'leaf', hs, iw - 0.006, hs * (iw / 2 - 0.003), { entry: kind === 'entry', handle: true }))
  } else if (kind === 'double') {
    for (const s of [-1, 1]) leaves.push(hingedDoor(spec, `leaf${s}`, s, iw / 2 - 0.004, s * (iw / 2 - 0.002), { entry: false, handle: true }))
  } else if (kind === 'sliding') {
    // porta de correr aparente, sobre trilho preto
    const s = -swing
    const dir = -hs
    const lw = iw + 0.1
    const lh = h - FR + 0.04
    const zc = s * (t / 2 + 0.028 + th / 2)
    const railY = lh + 0.085
    const m = new M()
    doorSlab(m, -lw / 2, lw, 0.008, lh, zc, th, paint, -dir, true)
    const face = zc + s * (th / 2)
    pullBar(m, -dir * (lw / 2 - 0.07), face, s, 0.86, 0.38, 'blackmetal')
    for (const x of [-lw / 2 + 0.12, lw / 2 - 0.12]) {
      m.box('blackmetal', 0.04, 0.2, 0.006, x, lh - 0.11, face + s * 0.003, { r: 0.002 })
      m.cyl('blackmetal', 0.04, 0.04, 0.016, x, railY + 0.03, face + s * 0.006, { rot: AXIS_Z, seg: 32 })
      m.cyl('inox', 0.01, 0.01, 0.02, x, railY + 0.03, face + s * 0.007, { rot: AXIS_Z, seg: 14 })
    }
    const railLen = 2 * lw + 0.08
    const zr = s * (t / 2 + 0.028 + th + 0.006)
    fixed.box('blackmetal', railLen, 0.035, 0.012, (dir * lw) / 2, railY - 0.02, zr, { r: 0.003 })
    for (let i = 0; i <= 3; i++) fixed.cyl('blackmetal', 0.012, 0.012, Math.abs(zr) - t / 2, (dir * lw) / 2 - railLen / 2 + 0.06 + (i * (railLen - 0.12)) / 3, railY - 0.002, s * (t / 2 + (Math.abs(zr) - t / 2) / 2), { rot: AXIS_Z, seg: 14 })
    leaves.push({ key: 'slide', parts: m.list, motion: (a) => ({ p: [dir * (a / 90) * (iw + 0.02), 0, 0], r: [0, 0, 0] }) })
  } else if (kind === 'fixed') {
    const iy0 = isDoor ? 0 : FR
    const ih = h - FR - iy0
    fixed.box('glass', iw - 0.012, ih - 0.012, 0.01, 0, iy0 + 0.006, 0, { r: 0.001 })
    for (const s of [-1, 1]) fixed.box('rubber', 0.008, ih, 0.022, s * (iw / 2 - 0.004), iy0, 0, { r: 0.001 })
    for (const y of [iy0, iy0 + ih - 0.008]) fixed.box('rubber', iw - 0.016, 0.008, 0.022, 0, y, 0, { r: 0.001 })
    if (iw > 1.2) fixed.box('main', 0.04, ih, 0.05, 0, iy0, 0, { r: 0.004, grain: 'y' })
  } else {
    const iy0 = isDoor ? 0.004 : FR + 0.002
    const ih = h - FR - iy0
    const yc = iy0 + ih / 2
    if (kind === 'casement') {
      for (const s of [-1, 1]) {
        const m = new M()
        const lw = iw / 2 - 0.002
        const inner = new M()
        sash(inner, lw, ih - 0.004, yc, th, 0.045)
        for (const p of inner.list) p.geo.translate((-s * lw) / 2, 0, 0)
        m.list.push(...inner.list)
        windowPull(m, -s * (lw - 0.022), yc, -swing * (th / 2), -swing)
        const k = swing === 1 ? -1 : 1
        leaves.push({ key: `c${s}`, parts: m.list, motion: (a) => ({ p: [s * (iw / 2), 0, 0], r: [0, -a * DEG * s * k, 0] }) })
      }
    } else if (kind === 'tilt') {
      const m = new M()
      sash(m, iw - 0.006, ih - 0.006, (ih - 0.006) / 2, th, 0.04)
      windowPull(m, 0, ih - 0.09, -swing * (th / 2), -swing)
      leaves.push({ key: 'tilt', parts: m.list, motion: (a) => ({ p: [0, iy0 + 0.003, 0], r: [-a * DEG * 0.4, 0, 0] }) })
    } else {
      // duas folhas de correr em trilhos paralelos
      const lw = iw / 2 + 0.028
      const zz = Math.min(0.024, t / 4)
      const depth = Math.min(th, zz * 1.7)
      const pf = isDoor ? 0.06 : 0.045
      for (const [key, side] of [['w1', -1], ['w2', 1]] as const) {
        const m = new M()
        sash(m, lw, ih - 0.006, yc, depth, pf)
        // puxadores na face de fora de cada folha (para não bater quando uma passa pela outra)
        const edge = -side * (lw / 2 - pf / 2)
        if (isDoor) pullBar(m, edge, side * (depth / 2 - 0.015), side, 0.9, 0.34, 'inox')
        else windowPull(m, edge, yc, side * (depth / 2), side)
        const x0 = side * (iw / 2 - lw / 2)
        leaves.push({ key, parts: m.list, motion: (a) => ({ p: [x0 + (side < 0 ? (a / 90) * (iw - lw) : 0), 0, side * zz], r: [0, 0, 0] }) })
      }
      // trilhos
      for (const z of [-zz, zz]) fixed.box('inox', iw, 0.006, 0.008, 0, isDoor ? 0.001 : FR + 0.001, z, { r: 0.001 })
    }
  }
  return { fixed: fixed.list, leaves }
}
