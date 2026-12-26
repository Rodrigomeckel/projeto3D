// Pedras, porcelanatos e papéis de parede desenhados em 1024 px (emendam sem costura).
// Mármores: nuvens de fundo + veios traçados (com ramificações e halo) e depois "distorcidos"
// para ganhar o recorte irregular da pedra de verdade.

export type Rnd = () => number
type Ctx = CanvasRenderingContext2D
type RGB = [number, number, number]

const hex = (c: string): RGB => {
  const n = parseInt(c.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const sm = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Ruído de valor periódico em [0,1)². */
function noise(r: Rnd, n: number) {
  const g = new Float32Array(n * n)
  for (let i = 0; i < g.length; i++) g[i] = r()
  return (x: number, y: number) => {
    x = (x - Math.floor(x)) * n
    y = (y - Math.floor(y)) * n
    const xi = x | 0
    const yi = y | 0
    const fx = x - xi
    const fy = y - yi
    const u = fx * fx * (3 - 2 * fx)
    const v = fy * fy * (3 - 2 * fy)
    const x1 = (xi + 1) % n
    const y1 = (yi + 1) % n
    const a = g[yi * n + xi] + (g[yi * n + x1] - g[yi * n + xi]) * u
    const b = g[y1 * n + xi] + (g[y1 * n + x1] - g[y1 * n + xi]) * u
    return a + (b - a) * v
  }
}

/** fbm pré-calculado numa grade (rápido para consultar por pixel). */
function field(r: Rnd, freqs: number[], res = 256): (x: number, y: number) => number {
  const ns = freqs.map((f) => noise(r, f))
  const g = new Float32Array(res * res)
  let tot = 0
  ns.forEach((_, i) => (tot += 1 / (1 << i)))
  for (let y = 0; y < res; y++)
    for (let x = 0; x < res; x++) {
      let s = 0
      for (let i = 0; i < ns.length; i++) s += ns[i](x / res, y / res) / (1 << i)
      g[y * res + x] = s / tot
    }
  return (x, y) => {
    x = (x - Math.floor(x)) * res
    y = (y - Math.floor(y)) * res
    const xi = x | 0
    const yi = y | 0
    const fx = x - xi
    const fy = y - yi
    const x1 = (xi + 1) % res
    const y1 = (yi + 1) % res
    const a = g[yi * res + xi] * (1 - fx) + g[yi * res + x1] * fx
    const b = g[y1 * res + xi] * (1 - fx) + g[y1 * res + x1] * fx
    return a * (1 - fy) + b * fy
  }
}

interface VeinSet {
  n: number
  width: number
  alpha: number
  /** chance de ramificar a cada passo */
  branch: number
  len: number
  jitter: number
  halo?: number
  haloAlpha?: number
}

/** Desenha um conjunto de veios (branco sobre preto) e devolve a camada em Float32 [0,1]. */
function veinLayer(r: Rnd, S: number, set: VeinSet, angle: number): { core: Float32Array; halo: Float32Array } {
  const mkc = () => {
    const c = document.createElement('canvas')
    c.width = c.height = S
    const x = c.getContext('2d', { willReadFrequently: true })!
    x.fillStyle = '#000'
    x.fillRect(0, 0, S, S)
    x.strokeStyle = '#fff'
    x.lineCap = 'round'
    return [c, x] as const
  }
  const [, core] = mkc()
  const [hc, halo] = mkc()
  const paths: { pts: [number, number][]; w: number; a: number }[] = []
  const walk = (x: number, y: number, ang: number, w: number, a: number, len: number, depth: number) => {
    const pts: [number, number][] = [[x, y]]
    let dir = ang
    for (let i = 0; i < len; i++) {
      dir += (r() - 0.5) * set.jitter + (ang - dir) * 0.12
      const step = 9 + r() * 9
      x += Math.cos(dir) * step
      y += Math.sin(dir) * step
      pts.push([x, y])
      if (depth < 2 && r() < set.branch) walk(x, y, dir + (r() < 0.5 ? -1 : 1) * (0.35 + r() * 0.7), w * 0.55, a * 0.8, Math.floor(len * (0.25 + r() * 0.3)), depth + 1)
    }
    paths.push({ pts, w, a })
  }
  for (let i = 0; i < set.n; i++) walk(r() * S, r() * S, angle + (r() - 0.5) * 0.7, set.width * (0.55 + r() * 0.8), set.alpha * (0.6 + r() * 0.5), set.len, 0)
  const offs = [-S, 0, S]
  for (const p of paths) {
    const wn = noise(r, 16)
    for (const [ctx, mul, am] of [[halo, set.halo ?? 0, set.haloAlpha ?? 0], [core, 1, 1]] as const) {
      if (!mul) continue
      for (let i = 1; i < p.pts.length; i++) {
        const t = i / p.pts.length
        const m = wn(t, 0.3)
        const taper = sm(0, 0.12, t) * (1 - sm(0.8, 1, t))
        ctx.globalAlpha = Math.min(1, p.a * am * (0.35 + m * 0.9))
        ctx.lineWidth = Math.max(0.5, p.w * mul * (0.25 + m * 1.25) * (0.35 + 0.65 * taper))
        for (const ox of offs)
          for (const oy of offs) {
            const [ax, ay] = p.pts[i - 1]
            const [bx, by] = p.pts[i]
            if (Math.max(ax, bx) + ox < -60 || Math.min(ax, bx) + ox > S + 60 || Math.max(ay, by) + oy < -60 || Math.min(ay, by) + oy > S + 60) continue
            ctx.beginPath()
            ctx.moveTo(ax + ox, ay + oy)
            ctx.lineTo(bx + ox, by + oy)
            ctx.stroke()
          }
      }
    }
  }
  const read = (c: CanvasRenderingContext2D) => {
    const d = c.getImageData(0, 0, S, S).data
    const out = new Float32Array(S * S)
    for (let i = 0; i < out.length; i++) out[i] = d[i * 4] / 255
    return out
  }
  let haloOut = new Float32Array(S * S)
  if (set.halo) {
    const [, b] = mkc()
    b.filter = `blur(${Math.round(set.width * 2.2)}px)`
    // repete para o desfoque emendar nas bordas
    for (const ox of offs) for (const oy of offs) b.drawImage(hc, ox, oy)
    b.filter = 'none'
    haloOut = read(b)
  }
  return { core: read(core), halo: haloOut }
}

export interface VeinedSpec {
  base: string
  cloud: string
  cloudAmt: number
  veins: { color: string; set: VeinSet; angle: number }[]
  halo?: string
  flecks?: { color: string; n: number; size: number; alpha: number }
}

export const VEINED: Record<string, VeinedSpec> = {
  'marble-carrara': {
    base: '#e9eae9',
    cloud: '#bfc3ca',
    cloudAmt: 0.75,
    halo: '#aeb2ba',
    veins: [
      { color: '#8b9099', angle: 0.75, set: { n: 4, width: 3.2, alpha: 0.75, branch: 0.06, len: 95, jitter: 0.75, halo: 9, haloAlpha: 0.35 } },
      { color: '#9ca0a8', angle: 0.6, set: { n: 34, width: 1.1, alpha: 0.42, branch: 0.05, len: 30, jitter: 1.1 } },
    ],
  },
  'marble-calacatta': {
    base: '#f2efe9',
    cloud: '#d9d3c8',
    cloudAmt: 0.55,
    halo: '#cbbb9d',
    veins: [
      { color: '#8c877d', angle: 0.95, set: { n: 3, width: 9, alpha: 0.9, branch: 0.055, len: 110, jitter: 0.7, halo: 6, haloAlpha: 0.55 } },
      { color: '#b29366', angle: 0.8, set: { n: 4, width: 3.4, alpha: 0.75, branch: 0.06, len: 60, jitter: 0.9 } },
      { color: '#a9a49a', angle: 1.1, set: { n: 18, width: 0.9, alpha: 0.4, branch: 0.05, len: 28, jitter: 1.1 } },
    ],
  },
  'marble-statuario': {
    base: '#f3f3f2',
    cloud: '#d3d6db',
    cloudAmt: 0.5,
    halo: '#b7bbc2',
    veins: [
      { color: '#6f747d', angle: 1.05, set: { n: 3, width: 6.5, alpha: 0.85, branch: 0.07, len: 110, jitter: 0.75, halo: 6, haloAlpha: 0.45 } },
      { color: '#8f949c', angle: 0.9, set: { n: 14, width: 1.2, alpha: 0.5, branch: 0.06, len: 36, jitter: 1.1 } },
    ],
  },
  'marble-marquina': {
    base: '#17181a',
    cloud: '#2c2d31',
    cloudAmt: 0.8,
    veins: [
      { color: '#e3e1dc', angle: 0.7, set: { n: 3, width: 3.4, alpha: 0.95, branch: 0.08, len: 100, jitter: 1.0 } },
      { color: '#b9b7b2', angle: 2.3, set: { n: 22, width: 0.9, alpha: 0.6, branch: 0.06, len: 24, jitter: 1.2 } },
    ],
    flecks: { color: '#dcdad5', n: 700, size: 1.6, alpha: 0.35 },
  },
  // marrom-chocolate com nuvens mais claras, veios finos creme irregulares e pintas
  'marble-emperador': {
    base: '#402b1d',
    cloud: '#66482f',
    cloudAmt: 0.95,
    halo: '#7d5d40',
    veins: [
      { color: '#26170e', angle: 1.9, set: { n: 26, width: 3, alpha: 0.55, branch: 0.07, len: 18, jitter: 1.5 } },
      { color: '#cdb594', angle: 0.55, set: { n: 4, width: 2.6, alpha: 0.85, branch: 0.1, len: 70, jitter: 1.25, halo: 5, haloAlpha: 0.35 } },
      { color: '#b09270', angle: 2.3, set: { n: 16, width: 0.9, alpha: 0.6, branch: 0.09, len: 24, jitter: 1.4 } },
    ],
    flecks: { color: '#d9c6a6', n: 900, size: 1.8, alpha: 0.42 },
  },
  // verde escuro com manchas, veios claros ramificados e fraturas quase pretas
  'marble-verde-alpi': {
    base: '#172f27',
    cloud: '#2e5545',
    cloudAmt: 0.95,
    halo: '#5c806f',
    veins: [
      { color: '#0b1812', angle: 2.2, set: { n: 30, width: 5, alpha: 0.6, branch: 0.08, len: 20, jitter: 1.6 } },
      { color: '#cfe0d6', angle: 0.9, set: { n: 5, width: 4.5, alpha: 0.85, branch: 0.12, len: 70, jitter: 1.3, halo: 7, haloAlpha: 0.5 } },
      { color: '#9fc0b0', angle: 2.0, set: { n: 30, width: 1.1, alpha: 0.6, branch: 0.1, len: 22, jitter: 1.5 } },
    ],
    flecks: { color: '#b9d4c6', n: 600, size: 2.2, alpha: 0.35 },
  },
  'marble-rosa': {
    base: '#ddbcb0',
    cloud: '#c99e92',
    cloudAmt: 0.9,
    halo: '#efdcd3',
    veins: [
      { color: '#f4e9e3', angle: 0.6, set: { n: 4, width: 6, alpha: 0.8, branch: 0.06, len: 90, jitter: 0.85, halo: 5, haloAlpha: 0.5 } },
      { color: '#a46e64', angle: 0.8, set: { n: 16, width: 1.1, alpha: 0.55, branch: 0.06, len: 30, jitter: 1.1 } },
    ],
  },
  'tile-marble': {
    base: '#eeede9',
    cloud: '#cfd0d2',
    cloudAmt: 0.6,
    halo: '#c4c4c6',
    veins: [
      { color: '#94969c', angle: 0.8, set: { n: 3, width: 2.6, alpha: 0.65, branch: 0.06, len: 80, jitter: 0.8, halo: 8, haloAlpha: 0.3 } },
      { color: '#a6a8ac', angle: 0.6, set: { n: 14, width: 0.9, alpha: 0.35, branch: 0.05, len: 26, jitter: 1.1 } },
    ],
  },
}

/** Mármore de veios. */
export function drawVeined(ctx: Ctx, spec: VeinedSpec, r: Rnd, S: number) {
  const layers = spec.veins.map((v) => ({ color: hex(v.color), ...veinLayer(r, S, v.set, v.angle) }))
  const cloud = field(r, [3, 6, 12, 24])
  const cloud2 = field(r, [2, 5, 11])
  const wx = field(r, [6, 12, 24, 48])
  const wy = field(r, [6, 12, 24, 48])
  const grain = noise(r, 256)
  const base = hex(spec.base)
  const cl = hex(spec.cloud)
  const halo = hex(spec.halo ?? spec.cloud)
  const img = ctx.createImageData(S, S)
  const amp = S * 0.035
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S
      const v = y / S
      // distorção dos veios
      const sx = (((x + (wx(u, v) - 0.5) * amp * 2) % S) + S) % S | 0
      const sy = (((y + (wy(u, v) - 0.5) * amp * 2) % S) + S) % S | 0
      const i = sy * S + sx
      const c = sm(0.38, 0.72, cloud(u, v)) * spec.cloudAmt
      const c2 = (cloud2(u + 0.31, v + 0.77) - 0.5) * 0.35
      const o = (y * S + x) * 4
      const g = (grain(u * 1, v * 1) - 0.5) * 9
      for (let ch = 0; ch < 3; ch++) {
        let val = base[ch] + (cl[ch] - base[ch]) * Math.max(0, Math.min(1, c + c2))
        for (const l of layers) {
          if (l.halo[i] > 0.002) val += (halo[ch] - val) * Math.min(0.85, l.halo[i] * 1.6)
          const a = l.core[i]
          if (a > 0.002) val += (l.color[ch] - val) * a
        }
        img.data[o + ch] = val + g
      }
      img.data[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  if (spec.flecks) speckle(ctx, r, S, spec.flecks.color, spec.flecks.n, spec.flecks.size, spec.flecks.alpha)
}

function speckle(ctx: Ctx, r: Rnd, S: number, color: string, n: number, size: number, alpha: number) {
  ctx.fillStyle = color
  for (let i = 0; i < n; i++) {
    ctx.globalAlpha = alpha * (0.4 + r())
    ctx.beginPath()
    ctx.arc(r() * S, r() * S, size * (0.3 + r()), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

/** Travertino: camadas horizontais com poros. */
export function drawTravertine(ctx: Ctx, pal: string[], r: Rnd, S: number) {
  const a = hex(pal[0])
  const b = hex(pal[1])
  const c = hex(pal[2])
  const warp = field(r, [3, 6, 12, 24])
  const band = noise(r, 24)
  const band2 = noise(r, 64)
  const grain = noise(r, 256)
  const img = ctx.createImageData(S, S)
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = x / S
      const v = y / S
      const vv = v + (warp(u, v) - 0.5) * 0.09
      const t = band(0.13, vv)
      const t2 = band2(0.77, vv)
      const o = (y * S + x) * 4
      const g = (grain(u, v) - 0.5) * 12
      for (let ch = 0; ch < 3; ch++) {
        let val = a[ch] + (b[ch] - a[ch]) * sm(0.45, 0.85, t)
        val += (c[ch] - val) * sm(0.55, 0.9, t2) * 0.7
        img.data[o + ch] = val + g
      }
      img.data[o + 3] = 255
    }
  ctx.putImageData(img, 0, 0)
  // poros alongados na direção das camadas
  for (let i = 0; i < 520; i++) {
    const x = r() * S
    const y = r() * S
    const w = 1.5 + r() * r() * 14
    const h = 0.8 + r() * r() * 3.5
    for (const ox of [-S, 0, S]) {
      ctx.fillStyle = `rgba(120,100,70,${0.25 + r() * 0.35})`
      ctx.beginPath()
      ctx.ellipse(x + ox, y, w, h, (r() - 0.5) * 0.15, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,250,235,0.25)'
      ctx.beginPath()
      ctx.ellipse(x + ox, y + h * 0.8, w * 0.8, h * 0.35, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

/** Quartzito: faixas suaves e sinuosas (Taj Mahal). */
export function drawQuartzite(ctx: Ctx, pal: string[], r: Rnd, S: number) {
  const a = hex(pal[0])
  const b = hex(pal[1])
  const c = hex(pal[2])
  const w1 = field(r, [2, 4, 8, 16, 32])
  const w2 = field(r, [3, 6, 12, 24, 48])
  const cloud = field(r, [4, 8, 16])
  const grain = noise(r, 256)
  const img = ctx.createImageData(S, S)
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = x / S
      const v = y / S
      const f = w1(u, v) * 2.2 + w2(u, v) * 0.9
      const s1 = Math.abs(Math.sin(Math.PI * (u + v + f * 1.6)))
      const s2 = Math.abs(Math.sin(Math.PI * (2 * v - u + f * 2.3)))
      const o = (y * S + x) * 4
      const g = (grain(u, v) - 0.5) * 10
      for (let ch = 0; ch < 3; ch++) {
        let val = a[ch] + (c[ch] - a[ch]) * sm(0.35, 0.75, cloud(u, v))
        val += (b[ch] - val) * Math.pow(1 - s1, 4) * 0.75
        val += (b[ch] - val) * Math.pow(1 - s2, 14) * 0.6
        img.data[o + ch] = val + g
      }
      img.data[o + 3] = 255
    }
  ctx.putImageData(img, 0, 0)
}

/** Granito/quartzo: cristais irregulares (células) de vários tamanhos com pontos brilhantes. */
export function drawGrains(ctx: Ctx, pal: string[], r: Rnd, S: number, opts: { cell: number; contrast: number; flecks: number }) {
  const n = Math.round(S / opts.cell)
  const px = new Float32Array(n * n)
  const py = new Float32Array(n * n)
  const col = new Uint8Array(n * n)
  for (let i = 0; i < n * n; i++) {
    px[i] = (i % n) + r()
    py[i] = Math.floor(i / n) + r()
    const k = r()
    col[i] = k < 0.55 ? 0 : 1 + Math.floor(r() * (pal.length - 1))
  }
  const cols = pal.map(hex)
  const base = cols[0]
  const cloud = field(r, [4, 8, 16])
  const img = ctx.createImageData(S, S)
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const gx = (x / S) * n
      const gy = (y / S) * n
      const cx = Math.floor(gx)
      const cy = Math.floor(gy)
      let d1 = 9
      let best = 0
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++) {
          const ix = cx + k
          const iy = cy + j
          const mx = (ix + n) % n
          const my = (iy + n) % n
          const id = my * n + mx
          const dx = px[id] + (ix - mx) - gx
          const dy = py[id] + (iy - my) - gy
          const d = dx * dx + dy * dy
          if (d < d1) {
            d1 = d
            best = id
          }
        }
      const c = cols[col[best]]
      const o = (y * S + x) * 4
      const sh = (cloud(x / S, y / S) - 0.5) * 26
      for (let ch = 0; ch < 3; ch++) img.data[o + ch] = base[ch] + (c[ch] - base[ch]) * opts.contrast + sh * 0.6
      img.data[o + 3] = 255
    }
  ctx.putImageData(img, 0, 0)
  speckle(ctx, r, S, pal[pal.length - 1], Math.round(opts.flecks * 0.6), 2.2, 0.6)
  speckle(ctx, r, S, '#ffffff', Math.round(opts.flecks * 0.4), 1.1, 0.5)
}

/** Porcelanato: superfície levemente manchada + rejunte fino com sombra (1 peça por textura). */
export function drawPorcelain(ctx: Ctx, pal: string[], r: Rnd, S: number) {
  const base = hex(pal[Math.floor(r() * pal.length)])
  const alt = hex(pal[pal.length - 1])
  const cloud = field(r, [3, 6, 12, 24, 48])
  const fine = noise(r, 256)
  const img = ctx.createImageData(S, S)
  const dark = base[0] + base[1] + base[2] < 250
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = x / S
      const v = y / S
      const t = sm(0.3, 0.7, cloud(u, v))
      const g = (fine(u, v) - 0.5) * 8
      const o = (y * S + x) * 4
      for (let ch = 0; ch < 3; ch++) img.data[o + ch] = base[ch] + (alt[ch] - base[ch]) * t * 0.9 + g
      img.data[o + 3] = 255
    }
  ctx.putImageData(img, 0, 0)
  const grout = dark ? 'rgb(52,52,54)' : 'rgb(168,164,156)'
  const e = 2.2
  ctx.fillStyle = grout
  ctx.fillRect(0, 0, S, e)
  ctx.fillRect(0, S - e, S, e)
  ctx.fillRect(0, 0, e, S)
  ctx.fillRect(S - e, 0, e, S)
  ctx.fillStyle = 'rgba(255,255,255,0.28)'
  ctx.fillRect(e, e, S - 2 * e, 1.2)
  ctx.fillRect(e, e, 1.2, S - 2 * e)
  ctx.fillStyle = 'rgba(0,0,0,0.12)'
  ctx.fillRect(e, S - e - 1.2, S - 2 * e, 1.2)
  ctx.fillRect(S - e - 1.2, e, 1.2, S - 2 * e)
}

// ---------------------------------------------------------------- papéis de parede
function paper(ctx: Ctx, r: Rnd, S: number, amt = 0.05) {
  const img = ctx.getImageData(0, 0, S, S)
  const n1 = noise(r, 180)
  const n2 = noise(r, 420)
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const k = 1 + ((n1(x / S, y / S) - 0.5) + (n2(x / S, y / S) - 0.5) * 0.8) * amt * 2
      const o = (y * S + x) * 4
      img.data[o] *= k
      img.data[o + 1] *= k
      img.data[o + 2] *= k
    }
  ctx.putImageData(img, 0, 0)
}

/** Damasco clássico: ornamento espelhado (palmeta, folhas em voluta) em arranjo alternado. */
export function drawDamaskPaper(ctx: Ctx, pal: string[], r: Rnd, S: number) {
  ctx.fillStyle = pal[0]
  ctx.fillRect(0, 0, S, S)
  const k = S / 1024
  const leaf = (x: number, y: number, len: number, wid: number, ang: number, bend: number) => {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(ang)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.bezierCurveTo(len * 0.3, -wid, len * 0.75, -wid * 0.9 + bend, len, bend)
    ctx.bezierCurveTo(len * 0.7, wid * 0.35 + bend * 0.6, len * 0.3, wid * 0.55, 0, 0)
    ctx.fill()
    ctx.restore()
  }
  const scroll = (pts: number[], lw: number) => {
    ctx.lineWidth = lw
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(pts[0], pts[1])
    for (let i = 2; i < pts.length; i += 6) ctx.bezierCurveTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], pts[i + 4], pts[i + 5])
    ctx.stroke()
  }
  const half = () => {
    const c = pal[1]
    ctx.fillStyle = c
    ctx.strokeStyle = c
    // haste central e palmeta do topo
    for (let i = 0; i < 6; i++) leaf(0, -120 * k, (150 - i * 14) * k, (26 - i * 2) * k, -Math.PI / 2 + i * 0.28, 0)
    scroll([0, -110 * k, 70 * k, -130 * k, 150 * k, -110 * k, 140 * k, -40 * k, 132 * k, 6 * k, 74 * k, 0, 82 * k, -40 * k], 13 * k)
    scroll([0, 60 * k, 60 * k, 40 * k, 190 * k, 40 * k, 176 * k, 120 * k, 164 * k, 178 * k, 100 * k, 170 * k, 108 * k, 128 * k], 12 * k)
    scroll([0, 190 * k, 30 * k, 150 * k, 90 * k, 190 * k, 60 * k, 236 * k], 9 * k)
    for (const [x, y, len, wid, ang, bend] of [
      [30, -60, 120, 34, -0.45, -14],
      [96, -112, 74, 22, -0.15, 10],
      [136, -20, 92, 24, 0.45, 18],
      [28, 8, 100, 30, 0.2, -16],
      [66, 54, 126, 36, -0.12, 20],
      [170, 110, 84, 24, -0.55, 8],
      [150, 150, 96, 28, 0.85, -10],
      [34, 120, 110, 32, 0.6, 16],
      [20, 214, 92, 24, 1.1, -8],
      [6, -250, 60, 16, -0.9, 0],
    ])
      leaf(x * k, y * k, len * k, wid * k, ang, bend * k)
    // miolos em tom claro
    ctx.fillStyle = pal[2]
    for (let i = 0; i < 5; i++) leaf(0, 40 * k, (92 - i * 10) * k, 13 * k, -Math.PI / 2 + i * 0.36, 0)
    ctx.beginPath()
    ctx.arc(0, 52 * k, 17 * k, 0, Math.PI * 2)
    ctx.fill()
    for (let i = 0; i < 5; i++) {
      ctx.beginPath()
      ctx.arc((24 + i * 3) * k, (282 - i * 26) * k, (7 - i * 0.7) * k, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  const motif = (cx: number, cy: number) => {
    for (const s of [-1, 1]) {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.scale(s, 1)
      half()
      ctx.restore()
    }
  }
  for (const [x, y] of [[S / 2, S / 2], [0, 0], [S, 0], [0, S], [S, S]]) motif(x, y)
  // pontos de ligação
  ctx.fillStyle = pal[1]
  for (const [x, y] of [[S / 2, 0], [S / 2, S], [0, S / 2], [S, S / 2]]) {
    for (let i = 0; i < 4; i++) leaf(x, y, 46 * k, 14 * k, (i * Math.PI) / 2, 0)
  }
  paper(ctx, r, S, 0.045)
}

export function drawStripePaper(ctx: Ctx, pal: string[], r: Rnd, S: number) {
  ctx.fillStyle = pal[0]
  ctx.fillRect(0, 0, S, S)
  const n = 8
  const w = S / n
  for (let i = 0; i < n; i += 2) {
    ctx.fillStyle = pal[1]
    ctx.fillRect(i * w, 0, w * 0.6, S)
    ctx.fillStyle = pal[2]
    ctx.fillRect(i * w + w * 0.72, 0, w * 0.045, S)
    ctx.fillRect(i * w + w * 0.84, 0, w * 0.02, S)
  }
  paper(ctx, r, S, 0.05)
}

export function drawChevronPaper(ctx: Ctx, pal: string[], r: Rnd, S: number) {
  ctx.fillStyle = pal[0]
  ctx.fillRect(0, 0, S, S)
  const h = S / 8
  ctx.lineJoin = 'miter'
  for (let i = -2; i < 10; i++) {
    for (const [dy, lw, c] of [[0, h * 0.3, pal[1]], [h * 0.36, h * 0.07, pal[2]]] as const) {
      ctx.strokeStyle = c
      ctx.lineWidth = lw
      ctx.beginPath()
      for (let x = -S / 4; x <= S * 1.25; x += S / 4) {
        const y = i * h + dy + (Math.round(x / (S / 4)) % 2 === 0 ? h * 0.8 : 0)
        if (x === -S / 4) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
  }
  paper(ctx, r, S, 0.045)
}
