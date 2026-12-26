// Texturas procedurais adicionais (mármore com veios, terrazzo, bouclé, palha, canelado, lâmina de madeira).
type Rnd = () => number
type Ctx = CanvasRenderingContext2D

const hex = (c: string): [number, number, number] => {
  const n = parseInt(c.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Ruído de valor periódico (emenda perfeitamente em x e y ∈ [0,1)). */
function tileNoise(r: Rnd, n: number) {
  const g = new Float32Array(n * n)
  for (let i = 0; i < g.length; i++) g[i] = r()
  return (x: number, y: number) => {
    x *= n
    y *= n
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const fx = x - xi
    const fy = y - yi
    const u = fx * fx * (3 - 2 * fx)
    const v = fy * fy * (3 - 2 * fy)
    const at = (a: number, b: number) => g[(((b % n) + n) % n) * n + (((a % n) + n) % n)]
    const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * u
    const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * u
    return a + (b - a) * v
  }
}

function fbmOf(r: Rnd, octaves: number[]) {
  const ns = octaves.map((n) => tileNoise(r, n))
  let amp = 1
  const amps = ns.map(() => {
    const a = amp
    amp *= 0.5
    return a
  })
  const tot = amps.reduce((a, b) => a + b, 0)
  return (x: number, y: number) => {
    let s = 0
    for (let i = 0; i < ns.length; i++) s += ns[i](x, y) * amps[i]
    return s / tot
  }
}

/** Mármore: base + veios principais (nítidos, deformados) + veios finos + nuvens suaves. pal = [base, veio, sombra/2º veio]. */
export function drawMarbleHQ(ctx: Ctx, pal: string[], r: Rnd, S: number) {
  const img = ctx.createImageData(S, S)
  const base = hex(pal[0])
  const vein = hex(pal[1] ?? '#888888')
  const sec = hex(pal[2] ?? pal[1] ?? '#aaaaaa')
  const warp = fbmOf(r, [3, 6, 12, 24, 48])
  const warp2 = fbmOf(r, [4, 8, 16, 32])
  const cloud = fbmOf(r, [2, 4, 8])
  const speck = tileNoise(r, 128)
  const fade = fbmOf(r, [5, 10, 20])
  const THREE_SMOOTH = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  const k1 = 1 + Math.floor(r() * 2)
  const k2 = 1 + Math.floor(r() * 2)
  const k3 = 2 + Math.floor(r() * 2)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S
      const v = y / S
      const w1 = warp(u, v)
      const w2 = warp2(u + 0.37, v + 0.11)
      const t1 = Math.abs(Math.sin(Math.PI * (k1 * u + v * 1 + 2.6 * w1)))
      const t2 = Math.abs(Math.sin(Math.PI * (-u * k2 + v * 2 + 3.2 * w2)))
      const t3 = Math.abs(Math.sin(Math.PI * (u * k3 + v * 3 + 4.2 * (w1 + w2))))
      const m1 = THREE_SMOOTH(0.38, 0.72, fade(u + 0.2, v + 0.6))
      const m2 = THREE_SMOOTH(0.4, 0.75, fade(u + 0.7, v + 0.1))
      const v1 = Math.pow(1 - t1, 46) * (0.25 + 0.95 * m1)
      const v1b = Math.pow(1 - t1, 9) * 0.22 * m1
      const v2 = Math.pow(1 - t2, 70) * 0.85 * (0.2 + 0.9 * m2)
      const v3 = Math.pow(1 - t3, 110) * 0.7 * m1
      const broad = Math.pow(1 - t1, 3) * 0.16
      const c = cloud(u, v)
      const o = (y * S + x) * 4
      for (let ch = 0; ch < 3; ch++) {
        let val = base[ch] + (sec[ch] - base[ch]) * (broad + (c - 0.5) * 0.28)
        val += (vein[ch] - val) * Math.min(1, v1 + v1b + v2 * 0.7)
        val += (sec[ch] - val) * Math.min(1, v3)
        val += (speck(u, v) - 0.5) * 7
        img.data[o + ch] = val
      }
      img.data[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
}

export function drawTerrazzo(ctx: Ctx, pal: string[], r: Rnd, S: number) {
  ctx.fillStyle = pal[0]
  ctx.fillRect(0, 0, S, S)
  const chip = (x: number, y: number, rad: number, col: string) => {
    ctx.fillStyle = col
    ctx.beginPath()
    const n = 5 + Math.floor(r() * 4)
    const rot = r() * 6.28
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2
      const rr = rad * (0.6 + r() * 0.5)
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.85)
    }
    ctx.closePath()
    ctx.fill()
  }
  for (let i = 0; i < 900; i++) {
    const x = r() * S
    const y = r() * S
    const rad = 1.5 + Math.pow(r(), 2.2) * 11
    const col = pal[1 + Math.floor(r() * (pal.length - 1))]
    for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) {
      if (ox && (x + ox < -rad || x + ox > S + rad)) continue
      if (oy && (y + oy < -rad || y + oy > S + rad)) continue
      chip(x + ox, y + oy, rad, col)
    }
  }
  ctx.globalAlpha = 0.06
  for (let i = 0; i < 4000; i++) {
    ctx.fillStyle = r() > 0.5 ? '#000' : '#fff'
    ctx.fillRect(r() * S, r() * S, 1.5, 1.5)
  }
  ctx.globalAlpha = 1
}

export function drawBoucle(ctx: Ctx, pal: string[], r: Rnd, S: number) {
  ctx.fillStyle = pal[0]
  ctx.fillRect(0, 0, S, S)
  const loop = (x: number, y: number, rad: number) => {
    ctx.lineWidth = 1.6 + r() * 1.2
    ctx.strokeStyle = `rgba(0,0,0,${0.18 + r() * 0.2})`
    ctx.beginPath()
    ctx.arc(x + 0.8, y + 0.9, rad, 0, Math.PI * 2)
    ctx.stroke()
    ctx.strokeStyle = `rgba(255,255,255,${0.3 + r() * 0.3})`
    ctx.beginPath()
    ctx.arc(x, y, rad, r() * 3, r() * 3 + 3.6)
    ctx.stroke()
  }
  for (let i = 0; i < 9000; i++) {
    const x = r() * S
    const y = r() * S
    const rad = 2 + r() * 3.2
    for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) {
      if (ox && (x + ox < -8 || x + ox > S + 8)) continue
      if (oy && (y + oy < -8 || y + oy > S + 8)) continue
      loop(x + ox, y + oy, rad)
    }
  }
}

export function drawRattan(ctx: Ctx, pal: string[], r: Rnd, S: number) {
  ctx.fillStyle = pal[1]
  ctx.fillRect(0, 0, S, S)
  const cell = S / 16
  // fitas diagonais trançadas
  for (const dir of [1, -1]) {
    for (let i = -16; i < 32; i++) {
      const off = i * cell
      const g = ctx.createLinearGradient(0, 0, cell * 0.5, 0)
      g.addColorStop(0, pal[2] ?? pal[0])
      g.addColorStop(0.5, pal[0])
      g.addColorStop(1, pal[2] ?? pal[0])
      ctx.save()
      ctx.translate(off, 0)
      ctx.transform(1, 0, dir * 1, 1, 0, 0)
      ctx.fillStyle = g
      ctx.fillRect(0, -S, cell * 0.5, S * 3)
      ctx.restore()
    }
  }
  // furos octogonais
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const cx = (x + (y % 2 ? 0.5 : 0)) * cell + cell / 2
    const cy = y * cell + cell / 2
    ctx.fillStyle = 'rgba(30,18,8,0.55)'
    ctx.beginPath()
    ctx.arc(cx, cy, cell * 0.22, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** Canelado: os frisos correm ao longo de u (como o veio), então grain 'y' os deixa em pé. */
export function drawFluted(ctx: Ctx, pal: string[], r: Rnd, S: number) {
  ctx.save()
  ctx.translate(0, S)
  ctx.rotate(-Math.PI / 2)
  const n = 24
  const w = S / n
  ctx.fillStyle = pal[0]
  ctx.fillRect(0, 0, S, S)
  for (let i = 0; i < n; i++) {
    const g = ctx.createLinearGradient(i * w, 0, (i + 1) * w, 0)
    g.addColorStop(0, pal[1])
    g.addColorStop(0.25, pal[0])
    g.addColorStop(0.62, pal[2])
    g.addColorStop(1, pal[1])
    ctx.fillStyle = g
    ctx.fillRect(i * w, 0, w, S)
  }
  ctx.globalAlpha = 0.07
  for (let k = 0; k < 420; k++) {
    ctx.strokeStyle = r() > 0.5 ? '#000' : '#fff'
    ctx.lineWidth = 0.6
    const x = r() * S
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x + (r() - 0.5) * 3, S)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  ctx.restore()
}

/** Lâmina de madeira contínua (sem juntas): faixas de veio com "catedrais" suaves. */
export function drawVeneer(ctx: Ctx, pal: string[], r: Rnd, S: number) {
  const img = ctx.createImageData(S, S)
  const cols = pal.map(hex)
  const warp = fbmOf(r, [2, 4, 8])
  const fine = tileNoise(r, 96)
  const band = tileNoise(r, 12)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S
      const v = y / S
      const w = warp(u, v)
      const t = v * 30 + w * 0.28 + band(u, v) * 0.2
      const f = Math.abs(Math.sin(Math.PI * t))
      const ring = Math.pow(f, 1.3)
      const grain = fine(u * 0.35, v)
      const pick = (Math.floor(v * 5 + w * 1.5) % cols.length + cols.length) % cols.length
      const c1 = cols[pick]
      const c2 = cols[(pick + 1) % cols.length]
      const k = 0.86 + ring * 0.14 + (grain - 0.5) * 0.16
      const o = (y * S + x) * 4
      for (let ch = 0; ch < 3; ch++) img.data[o + ch] = (c1[ch] + (c2[ch] - c1[ch]) * ring * 0.5) * k
      img.data[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  ctx.globalAlpha = 0.1
  for (let i = 0; i < 160; i++) {
    ctx.strokeStyle = '#000'
    ctx.lineWidth = 0.5
    const y = r() * S
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(S, y + (r() - 0.5) * 2)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}
