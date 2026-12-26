// Marcenaria planejada: guarda-roupas, closets, painéis de TV, estantes, home office, sapateira, adega, lavanderia.
// Portas lisas com fresta de 2 mm, puxador cava (gola) ou barra, rodapé recuado, interiores com iluminação LED.
import type { Builder } from '../builders'
import { M, bookRow, prng, split } from './kit'

const T = 0.018 // espessura de porta/painel
const GAP = 0.004

/** Porta lisa com fresta e (opcional) fio de puxador vertical tipo cava. y = base da porta. */
function door(m: M, slot: 'main' | 'accent' | 'mirror' | 'bedding', x: number, y: number, z: number, w: number, h: number, pull: 'l' | 'r' | 't' | 'bar' | 'none' = 't') {
  m.box(slot, w - GAP, h - GAP, T, x, y + GAP / 2, z + T / 2, { r: 0.0025, grain: 'y' })
  const zf = z + T + 0.0005
  if (pull === 't') m.box('dark', w - 0.03, 0.014, 0.003, x, y + h - 0.024, zf)
  else if (pull === 'l' || pull === 'r') m.box('dark', 0.012, Math.min(h * 0.45, 0.9), 0.003, x + (pull === 'l' ? -1 : 1) * (w / 2 - 0.02), y + h * 0.5 - Math.min(h * 0.45, 0.9) / 2, zf)
  else if (pull === 'bar') m.cyl('brass', 0.007, 0.007, Math.min(0.35, h * 0.4), x + w / 2 - 0.05, y + h / 2, zf + 0.02, { seg: 14 })
}

const wardrobePlan: Builder = (w, h, d, o) => {
  const m = new M()
  const { n, w: cw } = split(w, 0.62)
  const plinth = 0.08
  m.box('dark', w - 0.06, plinth, d - 0.07, 0, 0, -0.01)
  m.box('main', w, h - plinth, d - T, 0, plinth, -T / 2, { r: 0.003 })
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + cw * (i + 0.5)
    const mirror = !!o.mirror && i === n - 1
    const accent = !!o.mix && i % 2 === 1
    door(m, mirror ? 'mirror' : accent ? 'accent' : 'main', x, plinth, d / 2 - T, cw, h - plinth, i % 2 ? 'l' : 'r')
  }
  if (o.led) m.box('light', w - 0.1, 0.01, 0.012, 0, h - 0.012, d / 2 - 0.03)
  return m.list
}

const wardrobeSlide: Builder = (w, h, d, o) => {
  const m = new M()
  const n = Math.max(2, Math.round(w / 0.95))
  const pw = w / n + 0.05
  m.box('dark', w - 0.004, h - 0.004, d - 0.084, 0, 0.002, -0.04)
  // interior visível: prateleiras e cabideiro
  m.box('main', w - 0.04, 0.02, d - 0.1, 0, h * 0.55, -0.04)
  m.cyl('inox', 0.012, 0.012, w - 0.08, 0, h * 0.5, -0.04, { rot: [0, 0, Math.PI / 2] })
  m.box('inox', w, 0.04, d - 0.06, 0, h - 0.04, -0.03)
  m.box('inox', w, 0.025, d - 0.06, 0, 0, -0.03)
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w - pw) * (n > 1 ? i / (n - 1) : 0) + pw / 2
    const z = d / 2 - 0.035 + (i % 2 ? 0 : -0.03)
    const kind = o.ripado && i % 2 ? 'accent' : i % 3 === 0 || o.allMirror ? 'mirror' : 'main'
    const ph = h - 0.075
    m.box(kind, pw - 0.056, ph - 0.056, 0.008, x, 0.03 + 0.028, z)
    // moldura de alumínio preto
    m.box('blackmetal', pw, 0.028, 0.03, x, 0.03, z, { r: 0.004 })
    m.box('blackmetal', pw, 0.028, 0.03, x, 0.03 + ph - 0.028, z, { r: 0.004 })
    for (const s of [-1, 1]) m.box('blackmetal', 0.028, ph, 0.03, x + s * (pw / 2 - 0.014), 0.03, z, { r: 0.004 })
  }
  return m.list
}

const closetOpen: Builder = (w, h, d, o) => {
  const m = new M()
  const r = prng(7)
  const t = 0.025
  m.box('accent', w - 2 * t, h - t, 0.02, 0, 0, -d / 2 + 0.01)
  for (const s of [-1, 1]) m.box('main', t, h, d, s * (w / 2 - t / 2), 0, 0, { r: 0.003 })
  m.box('main', w - 0.002, t, d - 0.002, 0, h - t, 0, { r: 0.003 })
  m.box('dark', w - 0.05, 0.08, d - 0.07, 0, 0, 0)
  // módulos: cabideiro duplo | gaveteiro central | cabideiro longo
  const cx = w * 0.34
  const colW = (w - 2 * t) / 3
  for (const s of [-1, 1]) {
    const x = s * (colW + t / 2 - 0.01) * 0.0 + s * (w / 2 - t - colW / 2)
    for (const lv of s < 0 ? [h * 0.86, h * 0.45] : [h * 0.86]) {
      m.cyl('inox', 0.012, 0.012, colW - 0.04, x, lv, 0.0, { rot: [0, 0, Math.PI / 2] })
      let px = x - colW / 2 + 0.05
      while (px < x + colW / 2 - 0.05) {
        const len = lv > h * 0.6 && s > 0 ? 0.95 : 0.55
        const cloth = (['bedding', 'dark', 'main', 'accent', 'foliage'] as const)[Math.floor(r() * 5)]
        const cw = 0.03 + r() * 0.03
        m.box(cloth === 'main' || cloth === 'accent' ? 'bedding' : cloth, cw, len, 0.36 + r() * 0.1, px, lv - len - 0.02, 0.0, { r: 0.012 })
        m.cyl('inox', 0.003, 0.003, 0.03, px, lv - 0.015, 0, { seg: 6 })
        px += cw + 0.012
      }
    }
    if (s < 0) {
      for (const y of [h * 0.28, h * 0.1]) {
        m.box('main', colW, 0.02, d - 0.05, x, y, 0.0)
        m.box('light', colW - 0.06, 0.006, 0.01, x, y - 0.007, d / 2 - 0.05)
      }
      for (let i = 0; i < 4; i++) m.box('dark', 0.22, 0.09, 0.3, x - colW / 2 + 0.16 + i * 0.25, h * 0.28 + 0.02, 0.0, { r: 0.03, rot: [0, 0.3 * (i % 2 ? 1 : -1), 0] })
    }
  }
  // gaveteiro central com cava e bancada superior
  const gx = 0
  const gh = h * 0.42
  m.box('main', colW, gh, d - 0.06, gx, 0.08, 0.0, { r: 0.004 })
  const nd = 5
  for (let i = 0; i < nd; i++) door(m, 'accent', gx, 0.08 + (gh / nd) * i, d / 2 - 0.03, colW, gh / nd, 't')
  m.box('accent', colW + 0.02, 0.03, d - 0.02, gx, 0.08 + gh, 0.0, { r: 0.008 })
  for (let i = 0; i < 3; i++) m.box('bedding', 0.28, 0.06, 0.22, gx - 0.3 + i * 0.3, 0.08 + gh + 0.03, 0.0, { r: 0.02 })
  // prateleiras e caixas no módulo central alto
  for (const y of [h * 0.62, h * 0.8]) {
    m.box('main', colW, 0.02, d - 0.05, gx, y, 0.0)
    m.box('light', colW - 0.06, 0.006, 0.01, gx, y - 0.007, d / 2 - 0.04)
  }
  void cx
  void o
  return m.list
}

const tvPanelFull: Builder = (w, h, d, o) => {
  const m = new M()
  const t = 0.03
  const rackH = 0.36
  const rackY = 0.35
  const tvW = Math.min(1.45, w * 0.46)
  const tvH = tvW * 0.5625
  // fundo ripado com LED
  m.box('dark', w, h, 0.03, 0, 0, -d / 2 + 0.015)
  const nsl = Math.round((w - 0.1) / 0.06)
  for (let i = 0; i < nsl; i++) m.box('main', 0.04, h - 0.1, 0.04, -((nsl - 1) * 0.06) / 2 + i * 0.06, 0.05, -d / 2 + 0.05, { r: 0.004, grain: 'y' })
  // painel central em laca (moldura da TV)
  const pw = tvW + 0.5
  m.box('accent', pw, h - 0.4, 0.07, 0, 0.2, -d / 2 + 0.1, { r: 0.006 })
  m.box('screen', tvW, tvH, 0.04, 0, 1.15 + rackY * 0.0, -d / 2 + 0.16, { r: 0.004 })
  m.box('dark', tvW + 0.012, tvH + 0.012, 0.025, 0, 1.15 - 0.006, -d / 2 + 0.14, { r: 0.004 })
  m.box('light', pw - 0.1, 0.012, 0.016, 0, h - 0.22, -d / 2 + 0.14)
  // rack suspenso
  m.box('accent', pw + 0.5, rackH, d - 0.05, 0, rackY, 0.0, { r: 0.008 })
  const nd = 3
  const rw = (pw + 0.5) / nd
  for (let i = 0; i < nd; i++) door(m, i === 1 ? 'main' : 'accent', -(pw + 0.5) / 2 + rw * (i + 0.5), rackY, d / 2 - 0.025, rw, rackH, 't')
  m.box('light', pw + 0.3, 0.012, 0.012, 0, rackY - 0.014, 0.0)
  // módulos laterais com nichos
  const sideW = (w - pw - 0.0) / 2
  const r = prng(11)
  for (const s of [-1, 1]) {
    const x0 = s * (pw / 2 + sideW / 2)
    m.box('accent', t, h - 0.3, d - 0.05, s * (pw / 2 + 0.015), 0.15, 0.0)
    m.box('accent', t, h - 0.3, d - 0.05, s * (w / 2 - 0.015), 0.15, 0.0)
    const levels = [0.15, 0.62, 1.1, 1.6, 2.1].filter((y) => y < h - 0.25)
    levels.forEach((y, li) => {
      m.box('accent', sideW - 0.06, t, d - 0.05, x0, y, 0.0)
      m.box('light', sideW - 0.1, 0.006, 0.012, x0, y - 0.008, d / 2 - 0.05)
      const base = y + t
      const pick = (li + (s > 0 ? 1 : 0)) % 3
      if (pick === 0) bookRow(m, x0 - sideW / 2 + 0.06, base, 0.0, sideW - 0.15, 20 + li + (s > 0 ? 9 : 0), 0.34)
      else if (pick === 1) {
        m.lathe('ceramic', [[0.0, 0], [0.07, 0.01], [0.09, 0.08], [0.06, 0.2], [0.035, 0.26], [0.04, 0.3], [0.03, 0.3]], x0 - 0.1, base, 0.0, { seg: 40 })
        m.pillow('brass', 0.16, 0.16, 0.16, x0 + 0.12, base + 0.08, 0.0, { n: 2, flat: 0, detail: 7 })
      } else {
        m.box('foliage', 0.3, 0.003, 0.2, x0, base + 0.2, 0.0, { rot: [0.2, 0.3, 0.1] })
        m.cyl('dark', 0.05, 0.04, 0.12, x0, base, 0.0)
      }
    })
    void r
  }
  // prateleira flutuante acima do rack
  void o
  return m.list
}

const bookWall: Builder = (w, h, d, o) => {
  const m = new M()
  const t = 0.022
  const { n: nc, w: cw } = split(w, 0.55)
  const rows = Math.max(3, Math.round(h / 0.38))
  const rh = (h - 0.1) / rows
  m.box('dark', w - 0.004, h - 0.004, 0.012, 0, 0.002, -d / 2 + 0.008)
  m.box('dark', w - 0.04, 0.08, d - 0.06, 0, 0, 0)
  for (let c = 0; c <= nc; c++) m.box('main', t, h - 0.08, d, -w / 2 + c * cw + (c === 0 ? t / 2 : c === nc ? -t / 2 : 0), 0.08, 0.0, { r: 0.003, grain: 'y' })
  for (let rr = 0; rr <= rows; rr++) m.box('main', w - 0.002, t, d - 0.002, 0, 0.08 + rr * rh - (rr === rows ? t : 0), 0.0, { r: 0.003 })
  const rand = prng(5)
  for (let rr = 0; rr < rows; rr++) for (let c = 0; c < nc; c++) {
    const x0 = -w / 2 + c * cw + t
    const y0 = 0.08 + rr * rh + t
    const k = Math.floor(rand() * 7)
    if (o.doors && (rr < 2) && c % 2 === 0) {
      door(m, 'accent', x0 + cw / 2 - t / 2, y0 - t, d / 2 - T + 0.003, cw - 0.0, rh, 't')
      continue
    }
    m.box('light', cw - 0.08, 0.005, 0.01, x0 + cw / 2 - t / 2, y0 + rh - t - 0.016, d / 2 - 0.04)
    if (k < 3) bookRow(m, x0 + 0.03, y0, -0.03, cw - 0.1, 100 + rr * 7 + c, rh - 0.06)
    else if (k === 3) {
      m.lathe('ceramic', [[0.0, 0], [0.06, 0.01], [0.08, 0.07], [0.05, 0.17], [0.03, 0.22], [0.035, 0.25]], x0 + cw / 2 - t / 2, y0, -0.02, { seg: 36 })
    } else if (k === 4) {
      bookRow(m, x0 + 0.03, y0, -0.03, cw * 0.45, 40 + rr + c, rh - 0.08)
      m.box('brass', 0.14, 0.14, 0.12, x0 + cw * 0.72, y0, -0.02, { r: 0.01 })
    } else if (k === 5) {
      m.box('bedding', cw - 0.14, 0.04, 0.24, x0 + cw / 2 - t / 2, y0, -0.02, { r: 0.004 })
      m.box('dark', cw - 0.18, 0.03, 0.22, x0 + cw / 2 - t / 2, y0 + 0.04, -0.02, { r: 0.004 })
      m.sph('brass', 0.05, 0.05, 0.05, x0 + cw / 2 - t / 2, y0 + 0.1, -0.02)
    }
  }
  return m.list
}

const homeOffice: Builder = (w, h, d) => {
  const m = new M()
  const deskH = 0.75
  const t = 0.03
  const dw = 0.45
  // tampo + painéis laterais + gaveteiro
  m.box('main', w, t, d, 0, deskH - t, 0, { r: 0.006 })
  m.box('main', 0.03, deskH - t, d - 0.05, -w / 2 + 0.02, 0, -0.01, { r: 0.004, grain: 'y' })
  m.box('main', dw, deskH - t, d - 0.05, w / 2 - dw / 2 - 0.01, 0, -0.01, { r: 0.004 })
  for (let i = 0; i < 3; i++) door(m, 'accent', w / 2 - dw / 2 - 0.01, 0.02 + i * ((deskH - t - 0.04) / 3), d / 2 - T - 0.03, dw - 0.02, (deskH - t - 0.04) / 3, 't')
  m.box('dark', w - dw - 0.1, 0.4, 0.02, -dw / 2, 0.15, -d / 2 + 0.05)
  // prateleiras superiores e painel de parede
  m.box('dark', w, h - deskH - 0.05, 0.02, 0, deskH + 0.05, -d / 2 + 0.01)
  const sh = 0.32
  m.box('accent', w * 0.56, 0.03, 0.3, -w * 0.18, 1.5, -d / 2 + 0.17, { r: 0.006 })
  m.box('accent', w * 0.56, 0.03, 0.3, -w * 0.18, 1.95, -d / 2 + 0.17, { r: 0.006 })
  m.box('light', w * 0.54, 0.008, 0.012, -w * 0.18, 1.49, -d / 2 + 0.3)
  m.box('light', w * 0.54, 0.008, 0.012, -w * 0.18, 1.94, -d / 2 + 0.3)
  bookRow(m, -w * 0.46, 1.53, -d / 2 + 0.15, w * 0.35, 3, sh)
  m.box('accent', w * 0.28, 0.46, 0.3, w * 0.33, 1.5, -d / 2 + 0.17, { r: 0.006 })
  door(m, 'main', w * 0.33, 1.5, -d / 2 + 0.17 + 0.14, w * 0.28, 0.46, 't')
  // monitor e luminária
  m.box('screen', 0.62, 0.36, 0.02, -w * 0.12, deskH + 0.16, -d / 2 + 0.28, { r: 0.004 })
  m.box('dark', 0.05, 0.14, 0.03, -w * 0.12, deskH, -d / 2 + 0.28)
  m.box('dark', 0.26, 0.012, 0.18, -w * 0.12, deskH, -d / 2 + 0.28, { r: 0.004 })
  return m.list
}

const shoeCab: Builder = (w, h, d) => {
  const m = new M()
  const n = Math.max(1, Math.round(w / 0.5))
  const cw = w / n
  const rows = 3
  const rh = (h - 0.07) / rows
  m.box('dark', w - 0.04, 0.07, d - 0.05, 0, 0, 0)
  m.box('main', w, h - 0.07, d - 0.02, 0, 0.07, -0.01, { r: 0.004 })
  for (let c = 0; c < n; c++) for (let r = 0; r < rows; r++) {
    const x = -w / 2 + cw * (c + 0.5)
    const y = 0.07 + r * rh
    if (c === 0 && r === 1) {
      // porta basculante aberta (articulada embaixo) com sapatos nas prateleiras
      m.box('dark', cw - 0.04, rh - 0.03, d - 0.06, x, y + 0.015, -0.01)
      const ang = 1.0
      m.box('accent', cw - GAP, rh - GAP, T, x, y + 0.01 + (rh / 2) * Math.cos(ang), d / 2 - 0.01 + (rh / 2) * Math.sin(ang), { r: 0.0025, rot: [ang, 0, 0] })
      m.box('main', cw - 0.04, 0.012, d - 0.1, x, y + rh * 0.5, -0.01)
      for (let k = 0; k < 2; k++) {
        m.box('dark', 0.1, 0.07, 0.27, x - 0.1 + k * 0.2, y + 0.03, 0.0, { r: 0.03 })
        m.box('bedding', 0.1, 0.07, 0.27, x - 0.1 + k * 0.2, y + rh * 0.5 + 0.012, 0.0, { r: 0.03 })
      }
    } else {
      door(m, 'accent', x, y, d / 2 - T - 0.01, cw, rh, 't')
    }
  }
  return m.list
}

const barUnit: Builder = (w, h, d) => {
  const m = new M()
  const r = prng(3)
  m.box('dark', w - 0.004, h - 0.004, 0.02, 0, 0.002, -d / 2 + 0.011)
  const baseH = 0.85
  m.box('main', w, baseH, d - T - 0.001, 0, 0.06, -(T + 0.001) / 2, { r: 0.004 })
  m.box('dark', w - 0.06, 0.06, d - 0.06, 0, 0, 0)
  const nd = Math.max(2, Math.round(w / 0.55))
  for (let i = 0; i < nd; i++) door(m, 'accent', -w / 2 + (w / nd) * (i + 0.5), 0.06, d / 2 - T, w / nd, baseH, i % 2 ? 'l' : 'r')
  m.box('accent', w + 0.02, 0.035, d + 0.02, 0, 0.06 + baseH, 0, { r: 0.012 })
  // adega em cima: nichos com garrafas
  const top = 0.06 + baseH + 0.035
  const sh = [0.0, 0.35, 0.7]
  for (const y of sh) {
    m.box('main', w, 0.02, d - 0.05, 0, top + y + 0.3, -0.015)
    m.box('light', w - 0.1, 0.006, 0.01, 0, top + y + 0.29, d / 2 - 0.08)
  }
  for (let lv = 0; lv < 3; lv++) {
    const n = Math.floor((w - 0.2) / 0.1)
    for (let i = 0; i < n; i++) {
      const x = -((n - 1) * 0.1) / 2 + i * 0.1
      const col = (['dark', 'foliage', 'blackmetal'] as const)[Math.floor(r() * 3)]
      m.cyl(col, 0.04, 0.04, 0.2, x, top + sh[lv] + 0.045, -0.015, { rot: [Math.PI / 2, 0, 0], seg: 18 })
      m.cyl('brass', 0.017, 0.017, 0.09, x, top + sh[lv] + 0.045, -0.015 + 0.145, { rot: [Math.PI / 2, 0, 0], seg: 12 })
    }
  }
  // taças suspensas em trilho
  m.box('main', w, 0.03, d - 0.05, 0, h - 0.03, -0.01)
  for (let i = 0; i < 8; i++) {
    const x = -w / 2 + 0.2 + i * ((w - 0.4) / 7)
    m.lathe('glass', [[0, 0], [0.002, 0.02], [0.035, 0.05], [0.04, 0.1], [0.02, 0.14], [0.0, 0.14]], x, h - 0.17, 0.12, { seg: 24 })
    m.cyl('glass', 0.002, 0.002, 0.06, x, h - 0.06, 0.12, { seg: 6 })
  }
  return m.list
}

const laundryUnit: Builder = (w, h, d) => {
  const m = new M()
  const cw = 0.62
  const baseH = 0.88
  // máquinas lado a lado, bancada de granito/quartzo por cima
  for (let i = 0; i < 2; i++) {
    const x = -w / 2 + cw / 2 + 0.01 + i * (cw + 0.02)
    m.box('white', cw, 0.86, d - 0.02, x, 0.0, 0.0, { r: 0.012 })
    m.box('dark', cw - 0.1, 0.06, 0.012, x, 0.78, d / 2 - 0.02)
    m.cyl('inox', 0.215, 0.215, 0.03, x, 0.42, d / 2 - 0.0, { rot: [Math.PI / 2, 0, 0], seg: 48 })
    m.cyl('glass', 0.175, 0.175, 0.03, x, 0.42, d / 2 + 0.01, { rot: [Math.PI / 2, 0, 0], seg: 48 })
    m.cyl('dark', 0.15, 0.15, 0.02, x, 0.42, d / 2 - 0.02, { rot: [Math.PI / 2, 0, 0], seg: 32 })
    m.cyl('inox', 0.018, 0.018, 0.012, x + cw / 2 - 0.08, 0.8, d / 2 - 0.0, { rot: [Math.PI / 2, 0, 0], seg: 16 })
  }
  const x0 = -w / 2 + 2 * (cw + 0.02) + 0.02
  const rw = w + w / 2 - x0 - w / 2 + 0.0
  const cabW = w / 2 - x0
  m.box('main', cabW, baseH, d - T - 0.001, x0 + cabW / 2, 0.0, -(T + 0.001) / 2, { r: 0.004 })
  const nd = Math.max(1, Math.round(cabW / 0.5))
  for (let i = 0; i < nd; i++) door(m, 'main', x0 + (cabW / nd) * (i + 0.5), 0.02, d / 2 - T, cabW / nd, baseH - 0.02, 'l')
  m.box('accent', w + 0.02, 0.03, d + 0.015, 0, 0.88 + 0.0, 0.0, { r: 0.01 })
  // aéreos
  const upY = 1.5
  const nu = Math.max(2, Math.round(w / 0.62))
  m.box('main', w, 0.8, d - 0.2, 0, upY, -0.1, { r: 0.004 })
  for (let i = 0; i < nu; i++) door(m, 'main', -w / 2 + (w / nu) * (i + 0.5), upY, d / 2 - 0.2, w / nu, 0.8, 'l')
  m.box('light', w - 0.1, 0.008, 0.012, 0, upY - 0.01, d / 2 - 0.25)
  m.box('accent', w, 0.4, 0.015, 0, 0.9, -d / 2 + 0.008)
  void rw
  return m.list
}

export const JOINERY = { wardrobePlan, wardrobeSlide, closetOpen, tvPanelFull, bookWall, homeOffice, shoeCab, barUnit, laundryUnit }
export { door }
