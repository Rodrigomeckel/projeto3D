// Sala e jantar: estofados com almofadas e vivo costurado, mesas e cadeiras de madeira,
// racks, TVs, estantes e painéis. Frente do móvel = +Z, costas (parede) = -Z, y=0 no piso.
import type { Builder } from '../builders'
import { M, bookRow, prng, sectorShape, split } from './kit'
import { barPull, legs, potPlant, drape } from './r-common'

const sofaBody = (m: M, w: number, h: number, d: number, n: number) => {
  const legH = Math.min(0.14, h * 0.15)
  const armW = Math.min(0.2, Math.max(0.14, w * 0.09))
  const baseH = 0.17
  const backT = 0.17
  const armTop = h * 0.71
  legs(m, 'woodWalnut', w - 0.1, d - 0.1, legH + 0.005, 0.013, 0.024, 0.025)
  m.cushion('main', w - 0.02, baseH, d - 0.02, 0, legH + baseH / 2, 0, { r: 0.03, puff: 0, puffSide: 0.002, welt: true })
  for (const s of [-1, 1]) m.cushion('main', armW, armTop - legH - 0.004, d, s * (w / 2 - armW / 2), legH + 0.004 + (armTop - legH - 0.004) / 2, 0, { r: 0.07, puff: 0.016, puffSide: 0.006, welt: true })
  const inner = w - 2 * armW
  m.cushion('main', inner + 0.02, h * 0.84 - legH, backT, 0, legH + (h * 0.84 - legH) / 2, -d / 2 + backT / 2, { r: 0.06, puff: 0.01 })
  const seatY = legH + baseH
  const seatH = 0.15
  const sd = d - backT - 0.015
  const cw = inner / n
  for (let i = 0; i < n; i++) {
    const x = -inner / 2 + cw * (i + 0.5)
    m.cushion('main', cw - 0.01, seatH, sd, x, seatY + seatH / 2, -d / 2 + backT + sd / 2 + 0.008, { r: 0.05, puff: 0.028, puffSide: 0.006, welt: true })
  }
  const seatTop = seatY + seatH
  const bh = h - seatTop + 0.05
  for (let i = 0; i < n; i++) {
    const x = -inner / 2 + cw * (i + 0.5)
    m.cushion('main', cw - 0.014, 0.17, bh, x, seatTop + bh / 2 - 0.05, -d / 2 + backT + 0.095, { rot: [Math.PI / 2 - 0.17, 0, 0], r: 0.075, puff: 0.045, puffSide: 0.008, welt: true })
  }
  return { legH, armW, inner, seatTop, backT, cw }
}

const throwPillow = (m: M, x: number, y: number, z: number, size: number, yaw: number, roll: number, slot: 'accent' | 'bedding' = 'accent') => {
  m.pillow(slot, size, 0.15, size, x, y, z, { rot: [Math.PI / 2 - 0.34, yaw, roll], n: 3.6, flat: 0.5, detail: 9 })
}

const sofa: Builder = (w, h, d, o) => {
  const m = new M()
  const n = Math.max(2, Math.min(4, (o.seats as number) ?? 3))
  const s = sofaBody(m, w, h, d, n)
  const x = s.inner / 2 - 0.23
  const z = -d / 2 + s.backT + 0.27
  throwPillow(m, -x, s.seatTop + 0.19, z, 0.42, 0.22, 0.12)
  throwPillow(m, x, s.seatTop + 0.18, z, 0.4, -0.3, -0.08)
  if (n > 2) throwPillow(m, x - 0.34, s.seatTop + 0.14, z + 0.04, 0.32, -0.1, 0.05, 'bedding')
  return m.list
}

const sofaL: Builder = (w, h, d) => {
  const m = new M()
  const mainD = Math.min(0.98, d * 0.66)
  const legH = Math.min(0.14, h * 0.15)
  const armW = 0.18
  const baseH = 0.17
  const backT = 0.17
  const armTop = h * 0.71
  const chW = Math.min(0.86, w * 0.33)
  const inner = w - 2 * armW
  const zMain = -d / 2 + mainD / 2
  for (const [x, z] of [[-w / 2 + 0.07, -d / 2 + 0.07], [w / 2 - 0.07, -d / 2 + 0.07], [-w / 2 + 0.07, -d / 2 + mainD - 0.07], [w / 2 - 0.07, d / 2 - 0.07], [w / 2 - chW - armW + 0.07, d / 2 - 0.07]] as const)
    m.strut('woodWalnut', [x, 0, z], [x, legH + 0.005, z], 0.014, 0.025)
  m.cushion('main', w - 0.02, baseH, mainD - 0.02, 0, legH + baseH / 2, zMain, { r: 0.03, puff: 0, puffSide: 0.002, welt: true })
  const extD = d - mainD + 0.02
  m.cushion('main', chW + armW - 0.04, baseH - 0.006, extD, w / 2 - (chW + armW) / 2, legH + baseH / 2 + 0.0016, d / 2 - 0.01 - extD / 2, { r: 0.03, puff: 0, puffSide: 0.002, welt: true })
  const armCy = legH + 0.004 + (armTop - legH - 0.004) / 2
  m.cushion('main', armW, armTop - legH - 0.004, mainD, -(w / 2 - armW / 2), armCy, zMain, { r: 0.07, puff: 0.016, puffSide: 0.006, welt: true })
  m.cushion('main', armW, armTop - legH - 0.004, d, w / 2 - armW / 2, armCy, 0, { r: 0.07, puff: 0.016, puffSide: 0.006, welt: true })
  m.cushion('main', inner + 0.02, h * 0.84 - legH, backT, 0, legH + (h * 0.84 - legH) / 2, -d / 2 + backT / 2, { r: 0.06, puff: 0.01 })
  const seatY = legH + baseH
  const seatH = 0.15
  const sd = mainD - backT - 0.015
  const restW = inner - chW
  const n = restW > 1.25 ? 2 : 1
  const cw = restW / n
  for (let i = 0; i < n; i++) m.cushion('main', cw - 0.01, seatH, sd, -inner / 2 + cw * (i + 0.5), seatY + seatH / 2, -d / 2 + backT + sd / 2 + 0.008, { r: 0.05, puff: 0.028, puffSide: 0.006, welt: true })
  const chD = d - backT - 0.03
  const chX = inner / 2 - chW / 2
  m.cushion('main', chW - 0.01, seatH, chD, chX, seatY + seatH / 2, -d / 2 + backT + chD / 2 + 0.008, { r: 0.055, puff: 0.03, puffSide: 0.006, welt: true })
  const seatTop = seatY + seatH
  const bh = h - seatTop + 0.05
  const backs: [number, number][] = [...Array.from({ length: n }, (_, i) => [-inner / 2 + cw * (i + 0.5), cw] as [number, number]), [chX, chW]]
  for (const [x, bw] of backs) m.cushion('main', bw - 0.014, 0.17, bh, x, seatTop + bh / 2 - 0.05, -d / 2 + backT + 0.095, { rot: [Math.PI / 2 - 0.17, 0, 0], r: 0.075, puff: 0.045, puffSide: 0.008, welt: true })
  const z = -d / 2 + backT + 0.27
  throwPillow(m, -inner / 2 + 0.23, seatTop + 0.19, z, 0.42, 0.22, 0.12)
  throwPillow(m, inner / 2 - 0.22, seatTop + 0.18, z, 0.4, -0.34, -0.08)
  throwPillow(m, inner / 2 - 0.56, seatTop + 0.15, z + 0.05, 0.34, -0.1, 0.1, 'bedding')
  // manta jogada sobre a chaise
  drape(m, 'bedding', { halfW: chW / 2 - 0.012, z0: d / 2 - 0.55, z1: d / 2 - 0.2, topY: seatTop + 0.043, drop: 0.16, wr: 1.2, seed: 6, cx: chX })
  return m.list
}

const armchair: Builder = (w, h, d) => {
  const m = new M()
  const legH = h * 0.18
  const armW = 0.13
  legs(m, 'woodWalnut', w - 0.12, d - 0.14, legH + 0.01, 0.012, 0.024, 0.05)
  m.cushion('main', w - 0.02, 0.13, d - 0.05, 0, legH + 0.065, 0, { r: 0.04, puff: 0, welt: true })
  const armTop = h * 0.68
  for (const s of [-1, 1]) m.cushion('main', armW, armTop - legH, d - 0.06, s * (w / 2 - armW / 2), legH + (armTop - legH) / 2 + 0.002, 0, { r: 0.062, puff: 0.02, puffSide: 0.008, welt: true })
  // encosto levemente inclinado e arredondado
  const bh = h - legH - 0.04
  m.cushion('main', w - 0.06, 0.14, bh, 0, legH + bh / 2 + 0.02, -d / 2 + 0.11, { rot: [Math.PI / 2 - 0.13, 0, 0], r: 0.065, puff: 0.028, puffSide: 0.012, welt: true })
  const seatTop = legH + 0.13 + 0.12
  m.cushion('main', w - 2 * armW - 0.008, 0.12, d - 0.24, 0, legH + 0.13 + 0.06, 0.07, { r: 0.045, puff: 0.028, puffSide: 0.006, welt: true })
  m.pillow('accent', 0.36, 0.11, 0.24, 0, seatTop + 0.11, -d / 2 + 0.27, { rot: [Math.PI / 2 - 0.34, 0, 0], n: 3.6, flat: 0.45, detail: 8 })
  return m.list
}

const rack: Builder = (w, h, d, o) => {
  const m = new M()
  const susp = !!o.susp
  const legH = susp ? 0 : Math.min(0.14, h * 0.28)
  const topT = 0.022
  const bodyH = h - legH - topT
  if (!susp) legs(m, 'blackmetal', w - 0.14, d - 0.12, legH + 0.004, 0.01, 0.018, 0.03)
  const n = Math.max(2, Math.min(4, Math.round(w / 0.6)))
  const mw = w / n
  const niche = n >= 3 ? 1 : -1
  m.box('main', w, 0.018, d - 0.02, 0, legH, -0.01, { r: 0.002 })
  m.box('main', w, bodyH - 0.018, 0.01, 0, legH + 0.018, -d / 2 + 0.005)
  for (let i = 0; i <= n; i++) {
    const x = Math.max(-w / 2 + 0.009, Math.min(w / 2 - 0.009, -w / 2 + mw * i))
    m.box('main', 0.018, bodyH - 0.018, d - 0.03, x, legH + 0.018, -0.005, { r: 0.002, grain: 'y' })
  }
  m.box('accent', w + 0.006, topT, d + 0.006, 0, legH + bodyH, 0.001, { r: 0.006 })
  const r = prng(31)
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + mw * (i + 0.5)
    if (i === niche) {
      m.box('dark', mw - 0.02, bodyH - 0.02, 0.003, x, legH + 0.019, -d / 2 + 0.012)
      const y0 = legH + 0.018
      bookRow(m, x - mw / 2 + 0.04, y0, -0.02, mw * 0.42, 9, Math.min(0.2, bodyH - 0.06))
      m.lathe('ceramic', [[0, 0], [0.035, 0], [0.055, 0.05], [0.03, 0.11], [0.022, 0.13], [0.028, 0.14], [0.0, 0.135]], x + mw * 0.24, y0, -0.02 + r() * 0.05, { seg: 28 })
    } else {
      const doors = mw > 0.66 ? 2 : 1
      const dw = mw / doors
      for (let k = 0; k < doors; k++) {
        const dx = x - mw / 2 + dw * (k + 0.5)
        m.box('main', dw - 0.006, bodyH - 0.04, 0.018, dx, legH + 0.02, d / 2 - 0.013, { r: 0.0025, grain: 'y' })
      }
      m.box('dark', mw - 0.03, 0.012, 0.004, x, legH + bodyH - 0.018, d / 2 - 0.016)
    }
  }
  return m.list
}

const tv: Builder = (w, h, d, o) => {
  const m = new M()
  const stand = o.stand !== false
  const hs = stand ? 0.055 : 0
  const ph = h - hs
  // na parede a tela fica avançada no suporte, para não atravessar painéis ripados
  const zp = stand ? 0 : Math.max(d / 2 - 0.012, -d / 2 + 0.075)
  m.box('blackmetal', w, ph, 0.02, 0, hs, zp - 0.001, { r: 0.004 })
  m.box('screen', w - 0.014, ph - 0.014, 0.003, 0, hs + 0.007, zp + 0.0095, { r: 0.001 })
  m.box('dark', w * 0.62, ph * 0.5, 0.028, 0, hs + ph * 0.12, zp - 0.024, { r: 0.012 })
  if (stand) {
    for (const s of [-1, 1]) {
      const x = s * w * 0.33
      m.strut('blackmetal', [x, hs + 0.01, zp - 0.015], [x + s * 0.03, 0.006, zp + 0.11], 0.008, 0.008, { seg: 10 })
      m.strut('blackmetal', [x, hs + 0.01, zp - 0.015], [x + s * 0.03, 0.006, zp - 0.1], 0.008, 0.008, { seg: 10 })
    }
  } else {
    const depth = zp - 0.035 - (-d / 2)
    if (depth > 0.004) m.box('blackmetal', Math.min(0.42, w * 0.4), Math.min(0.3, ph * 0.4), depth, 0, ph * 0.3, -d / 2 + depth / 2, { r: 0.004 })
  }
  m.box('ink', 0.06, 0.004, 0.002, 0, hs + 0.002, zp + 0.0105)
  return m.list
}

const coffeeRound: Builder = (w, h, _d, o) => {
  const m = new M()
  const R = w / 2
  const frame = o.frame === 'accent' ? 'accent' : 'blackmetal'
  m.lathe('main', [[0.0, h - 0.032], [R - 0.016, h - 0.032], [R - 0.002, h - 0.022], [R, h - 0.012], [R - 0.006, h - 0.001], [R - 0.014, h], [0.0, h]], 0, 0, 0, { seg: 96, grain: 'x' })
  const n = R > 0.35 ? 4 : 3
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.PI / n
    const c = Math.cos(a)
    const s = Math.sin(a)
    m.strut(frame, [c * R * 0.8, 0, s * R * 0.8], [c * R * 0.62, h - 0.032, s * R * 0.62], 0.011, 0.014, { seg: 14 })
  }
  m.torus(frame, R * 0.7, 0.007, 0, h * 0.3, 0, { seg: 72 })
  m.torus(frame, R * 0.62, 0.008, 0, h - 0.038, 0, { seg: 72 })
  return m.list
}

const coffeeRect: Builder = (w, h, d) => {
  const m = new M()
  m.box('main', w, 0.034, d, 0, h - 0.034, 0, { r: 0.007 })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('accent', 0.026, h - 0.034, 0.026, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), { r: 0.004 })
  for (const sz of [-1, 1]) m.box('accent', w - 0.13, 0.026, 0.018, 0, h - 0.06, sz * (d / 2 - 0.05), { r: 0.003 })
  for (const sx of [-1, 1]) m.box('accent', 0.018, 0.026, d - 0.13, sx * (w / 2 - 0.05), h - 0.06, 0, { r: 0.003 })
  m.box('main', w - 0.12, 0.018, d - 0.12, 0, 0.11, 0, { r: 0.005 })
  // livros e um vaso sobre o tampo
  m.box('paper', 0.24, 0.028, 0.18, -w * 0.18, h, 0.02, { r: 0.002, rot: undefined })
  m.box('ink', 0.245, 0.006, 0.185, -w * 0.18, h + 0.028, 0.02, { r: 0.002 })
  m.box('accent', 0.21, 0.022, 0.16, -w * 0.17, h + 0.034, 0.03, { r: 0.002 })
  m.lathe('ceramic', [[0, 0], [0.035, 0], [0.06, 0.03], [0.062, 0.08], [0.03, 0.12], [0.026, 0.14], [0.034, 0.15], [0.0, 0.145]], w * 0.2, h, -0.05, { seg: 32 })
  return m.list
}

const shoes = (m: M, x: number, y: number, z: number, slot: 'dark' | 'bedding' | 'woodWalnut' | 'ink') => {
  for (const s of [-1, 1]) {
    m.cushion(slot, 0.09, 0.06, 0.24, x + s * 0.052, y + 0.042, z, { r: 0.028, puff: 0.012 })
    m.box('rubber', 0.092, 0.014, 0.248, x + s * 0.052, y, z, { r: 0.006 })
  }
}

const shelf: Builder = (w, h, d, o) => {
  const m = new M()
  const rows = (o.rows as number) ?? 5
  const t = 0.022
  for (const s of [-1, 1]) m.box('main', t, h, d, s * (w / 2 - t / 2), 0, 0, { r: 0.003, grain: 'y' })
  for (let i = 0; i <= rows; i++) m.box('main', w - 2 * t, t, d - 0.01, 0, ((h - t) / rows) * i, -0.005, { r: 0.002 })
  m.box('accent', w - 2 * t, h - 0.02, 0.008, 0, 0.0, -d / 2 + 0.0052)
  const rowH = (h - t) / rows
  const r = prng(Math.round(w * 100) + rows * 7)
  const inner = w - 2 * t
  for (let i = 0; i < rows; i++) {
    const y = rowH * i + t
    const free = rowH - t - 0.02
    if (o.shoes) {
      const n = Math.max(1, Math.floor(inner / 0.24))
      for (let k = 0; k < n; k++) if (r() > 0.18) shoes(m, -inner / 2 + (inner / n) * (k + 0.5), y, 0.0, (['dark', 'bedding', 'woodWalnut', 'ink'] as const)[Math.floor(r() * 4)])
      continue
    }
    let x = -inner / 2 + 0.03
    let guard = 0
    while (x < inner / 2 - 0.12 && guard++ < 12) {
      const kind = Math.floor(r() * 5)
      const room = inner / 2 - 0.02 - x
      if (kind <= 1) {
        const bw = Math.min(room, 0.18 + r() * 0.22)
        bookRow(m, x, y, -0.01, bw, Math.floor(r() * 9999), free)
        x += bw + 0.05 + r() * 0.08
      } else if (kind === 2) {
        const vh = Math.min(free, 0.14 + r() * 0.14)
        const vr = 0.045 + r() * 0.025
        m.lathe(r() > 0.5 ? 'ceramic' : 'accent', [[0, 0], [vr * 0.6, 0], [vr, vh * 0.3], [vr * 0.85, vh * 0.62], [vr * 0.3, vh * 0.86], [vr * 0.42, vh], [0, vh * 0.97]], x + vr, y, 0, { seg: 28 })
        x += vr * 2 + 0.08 + r() * 0.08
      } else if (kind === 3) {
        const bw = Math.min(room, 0.2 + r() * 0.1)
        m.box('paper', bw, 0.03, d * 0.6, x + bw / 2, y, -0.01, { r: 0.002 })
        m.box('dark', bw * 0.86, 0.035, d * 0.55, x + bw / 2, y + 0.03, -0.01, { r: 0.003 })
        m.sph('brass', 0.035, 0.035, 0.035, x + bw / 2, y + 0.1, -0.01)
        x += bw + 0.08
      } else {
        const ph = Math.min(free - 0.02, 0.2)
        if (ph > 0.1 && room > 0.16) potPlant(m, x + 0.07, y, 0, 0.055, ph * 0.45, ph, Math.floor(r() * 999))
        x += 0.2 + r() * 0.06
      }
    }
  }
  if (o.glass) {
    const zf = d / 2 + 0.004
    const half = w / 2
    for (const s of [-1, 1]) {
      const cx = s * (half / 2)
      const dw = half - 0.004
      m.box('glass', dw - 0.07, h - 0.11, 0.006, cx, 0.055, zf)
      for (const sx of [-1, 1]) m.box('main', 0.035, h - 0.02, 0.02, cx + sx * (dw / 2 - 0.018), 0.01, zf, { r: 0.004, grain: 'y' })
      for (const y of [0.01, h - 0.055]) m.box('main', dw - 0.07, 0.045, 0.02, cx, y, zf, { r: 0.004 })
      m.sph('brass', 0.012, 0.012, 0.012, s * 0.03, h * 0.52, zf + 0.02)
    }
  }
  return m.list
}

const tvPanel: Builder = (w, h, d, o) => {
  const m = new M()
  const back = -d / 2 + 0.009
  m.box('main', w, h, 0.018, 0, 0, back, { r: 0.002, grain: 'y' })
  if (o.slats) {
    const n = Math.max(4, Math.floor(w / 0.048))
    const step = w / n
    for (let i = 0; i < n; i++) m.box('accent', step * 0.6, h, 0.024, -w / 2 + step * (i + 0.5), 0, back + 0.02, { r: 0.01, grain: 'y' })
  } else {
    const ch = 0.22
    const cz = back + 0.009 + 0.12
    m.box('accent', w * 0.82, ch, 0.24, 0, 0.26, cz, { r: 0.004 })
    const k = split(w * 0.82, 0.55)
    for (let i = 0; i < k.n; i++) {
      const x = -(w * 0.82) / 2 + k.w * (i + 0.5)
      m.box('accent', k.w - 0.006, ch - 0.03, 0.016, x, 0.262, cz + 0.124, { r: 0.002 })
    }
    m.box('dark', w * 0.82 - 0.02, 0.012, 0.004, 0, 0.26 + ch - 0.02, cz + 0.121)
    m.box('light', w * 0.6, 0.006, 0.01, 0, 0.252, cz + 0.05)
  }
  return m.list
}

const diningTable: Builder = (w, h, d, o) => {
  const m = new M()
  const topT = 0.036
  if (o.round) {
    const R = w / 2
    m.lathe('main', [[0.0, h - topT], [R - 0.022, h - topT], [R - 0.004, h - topT + 0.01], [R, h - topT + 0.018], [R - 0.008, h - 0.001], [R - 0.02, h], [0.0, h]], 0, 0, 0, { seg: 96, grain: 'x' })
    m.lathe('accent', [[0.0, 0], [R * 0.46, 0], [R * 0.47, 0.018], [R * 0.3, 0.034], [0.07, 0.07], [0.05, h * 0.36], [0.056, h * 0.7], [0.1, h - 0.09], [R * 0.32, h - topT - 0.004], [0.0, h - topT - 0.004]], 0, 0, 0, { seg: 64 })
    return m.list
  }
  m.box('main', w, topT, d, 0, h - topT, 0, { r: 0.011 })
  const ix = w / 2 - 0.1
  const iz = d / 2 - 0.1
  for (const s of [-1, 1]) m.box('accent', w - 0.26, 0.062, 0.022, 0, h - topT - 0.062, s * iz, { r: 0.003 })
  for (const s of [-1, 1]) m.box('accent', 0.022, 0.062, d - 0.26, s * ix, h - topT - 0.062, 0, { r: 0.003 })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.strut('accent', [sx * (ix + 0.045), 0, sz * (iz + 0.035)], [sx * ix, h - topT, sz * iz], 0.019, 0.034, { seg: 20 })
  return m.list
}

const chair: Builder = (w, h, d) => {
  const m = new M()
  const sh = Math.min(0.46, h * 0.52)
  const px = w / 2 - 0.035
  for (const s of [-1, 1]) {
    m.strut('woodOak', [s * px, 0, d / 2 - 0.035], [s * (px - 0.012), sh - 0.02, d / 2 - 0.06], 0.013, 0.02)
    m.tube('woodOak', [[s * px, 0.006, -d / 2 + 0.02], [s * (px - 0.012), sh - 0.05, -d / 2 + 0.075], [s * (px - 0.016), sh + 0.16, -d / 2 + 0.06], [s * (px - 0.03), h - 0.05, -d / 2 + 0.028]], 0.0165, { caps: true, seg: 12, tension: 0.4 })
  }
  m.box('woodOak', w - 0.06, 0.038, 0.022, 0, sh - 0.062, d / 2 - 0.066, { r: 0.004 })
  m.box('woodOak', w - 0.07, 0.038, 0.022, 0, sh - 0.062, -d / 2 + 0.078, { r: 0.004 })
  for (const s of [-1, 1]) m.box('woodOak', 0.022, 0.038, d - 0.14, s * (px - 0.012), sh - 0.062, 0.005, { r: 0.004 })
  m.cushion('main', w - 0.036, 0.055, d - 0.08, 0, sh + 0.004, 0.012, { r: 0.024, puff: 0.014, welt: true, weltR: 0.0035 })
  // encosto curvo estofado
  const R = 0.34
  const a = Math.asin(Math.min(0.95, (w / 2 - 0.045) / R))
  const cz = -d / 2 + 0.012 + R
  const bh = Math.min(0.24, (h - sh) * 0.55)
  m.plan('main', sectorShape(R - 0.036, R, Math.PI - a, Math.PI + a, cz), bh, 0, h - bh - 0.008, 0, { bevel: 0.015 })
  return m.list
}

const puff: Builder = (w, h) => {
  const m = new M()
  const R = w / 2
  legs(m, 'woodWalnut', w * 0.62, w * 0.62, 0.06, 0.012, 0.019, 0.02)
  m.lathe('main', [[0.0, 0.05], [R - 0.035, 0.05], [R - 0.008, 0.068], [R, 0.1], [R + 0.008, h * 0.56], [R - 0.004, h - 0.055], [R - 0.035, h - 0.022], [R * 0.56, h - 0.006], [0.0, h - 0.002]], 0, 0, 0, { seg: 64, grain: 'x' })
  m.torus('main', R - 0.01, 0.006, 0, h - 0.043, 0, { seg: 72 })
  m.torus('main', R - 0.005, 0.005, 0, 0.078, 0, { seg: 72 })
  m.sph('accent', 0.022, 0.009, 0.022, 0, h - 0.001, 0, { seg: 20 })
  return m.list
}

const bench: Builder = (w, h, d) => {
  const m = new M()
  m.box('main', w, 0.048, d, 0, h - 0.048, 0, { r: 0.012 })
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.11)
    m.tube('accent', [[x, h - 0.052, -d / 2 + 0.035], [x, 0.014, -d / 2 + 0.03], [x, 0.014, d / 2 - 0.03], [x, h - 0.052, d / 2 - 0.035]], 0.013, { seg: 12, tension: 0.04 })
    m.box('accent', 0.05, 0.006, d - 0.04, x, h - 0.054, 0)
  }
  m.box('accent', w - 0.22, 0.02, 0.02, 0, h - 0.068, 0, { r: 0.004 })
  return m.list
}

const wallShelf: Builder = (w, h, d) => {
  const m = new M()
  const t = Math.max(0.028, h)
  m.box('main', w, t, d, 0, 0, 0, { r: 0.006 })
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - Math.min(0.14, w * 0.18))
    m.box('blackmetal', 0.016, 0.11, 0.005, x, -0.11, -d / 2 + 0.0025)
    m.box('blackmetal', 0.016, 0.005, d * 0.78, x, -0.005, -d / 2 + (d * 0.78) / 2)
    m.strut('blackmetal', [x, -0.095, -d / 2 + 0.006], [x, -0.008, -d / 2 + d * 0.6], 0.004, 0.004, { seg: 8 })
  }
  return m.list
}

const cushion: Builder = (w, h, d) => {
  const m = new M()
  m.pillow('main', w, h * 1.05, d, 0, h / 2, 0, { n: 3.8, flat: 0.55, detail: 12 })
  const n = 3.8
  const pts: [number, number, number][] = []
  for (let i = 0; i < 80; i++) {
    const a = (i / 80) * Math.PI * 2
    const c = Math.cos(a)
    const s = Math.sin(a)
    pts.push([Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * (w / 2), h / 2, Math.sign(s) * Math.pow(Math.abs(s), 2 / n) * (d / 2)])
  }
  m.tube('accent', pts, 0.005, { closed: true, seg: 8, tension: 0.5 })
  m.sph('accent', 0.014, 0.006, 0.014, 0, h * 0.985, 0, { seg: 16 })
  return m.list
}

export const R_LIVING: Record<string, Builder> = { sofa, sofaL, armchair, rack, tv, coffeeRound, coffeeRect, shelf, tvPanel, diningTable, chair, puff, bench, wallShelf, cushion }

void barPull
