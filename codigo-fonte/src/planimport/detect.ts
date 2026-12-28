import { detectFaces } from '../utils/planar'
import type { Wall } from '../types'
// Leitura de planta baixa por visão computacional (roda no navegador, sem internet).
// Tudo aqui trabalha em PIXELS da imagem; a conversão para metros fica em build.ts.

export interface PxWall {
  x1: number
  y1: number
  x2: number
  y2: number
  t: number
}
export interface PxOpening {
  type: 'door' | 'window'
  /** centro e largura em pixels */
  x: number
  y: number
  w: number
}
export interface Detection {
  walls: PxWall[]
  openings: PxOpening[]
  style: 'filled' | 'double'
}
export type WallStyle = 'auto' | 'filled' | 'double'
export interface DetectOptions {
  /** -60…+60: positivo considera tons mais claros como traço */
  sensitivity: number
  style: WallStyle
}
export interface Raster {
  data: Uint8ClampedArray | Uint8Array
  width: number
  height: number
}

interface Seg {
  /** coordenada fixa (y nas horizontais, x nas verticais) */
  c: number
  s: number
  e: number
  t: number
}

/** compensa sombra/iluminação desigual de planta fotografada: iguala o "branco do papel" por blocos */
function flattenLight(g: Uint8Array, W: number, H: number) {
  const B = Math.max(24, Math.round(Math.max(W, H) / 16))
  const nx = Math.ceil(W / B)
  const ny = Math.ceil(H / B)
  const bg = new Float32Array(nx * ny)
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const vals: number[] = []
      for (let y = j * B; y < Math.min(H, (j + 1) * B); y += 2) for (let x = i * B; x < Math.min(W, (i + 1) * B); x += 2) vals.push(g[y * W + x])
      vals.sort((a, b) => a - b)
      bg[j * nx + i] = vals[Math.floor(vals.length * 0.92)] ?? 255
    }
  const sorted = [...bg].sort((a, b) => a - b)
  const paper = sorted[Math.floor(sorted.length * 0.9)]
  if (paper < 128) return // fundo escuro: não mexer
  const at = (i: number, j: number) => Math.max(paper * 0.55, bg[Math.max(0, Math.min(ny - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))])
  for (let y = 0; y < H; y++) {
    const fy = y / B - 0.5
    const j = Math.floor(fy)
    const ty = fy - j
    for (let x = 0; x < W; x++) {
      const fx = x / B - 0.5
      const i = Math.floor(fx)
      const tx = fx - i
      const b = (at(i, j) * (1 - tx) + at(i + 1, j) * tx) * (1 - ty) + (at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx) * ty
      g[y * W + x] = Math.min(255, (g[y * W + x] * 255) / b)
    }
  }
}

/** só traços/preenchimentos sem cor (preto e cinza) mais escuros que `thr`: ignora piso, móveis e logotipos coloridos */
function neutralMask(img: Raster, thr: number) {
  const { data, width: W, height: H } = img
  const g = new Uint8Array(W * H)
  const sat = new Uint8Array(W * H)
  for (let i = 0; i < W * H; i++) {
    const r = data[i * 4], gr = data[i * 4 + 1], b = data[i * 4 + 2]
    const a = data[i * 4 + 3] / 255
    g[i] = Math.round((0.299 * r + 0.587 * gr + 0.114 * b) * a + 255 * (1 - a))
    sat[i] = a < 0.5 ? 0 : Math.max(r, gr, b) - Math.min(r, gr, b)
  }
  flattenLight(g, W, H)
  const m = new Uint8Array(W * H)
  for (let i = 0; i < W * H; i++) m[i] = g[i] < thr && sat[i] < 40 ? 1 : 0
  return m
}

function binarize(img: Raster, sensitivity: number) {
  const { data, width: W, height: H } = img
  const g = new Uint8Array(W * H)
  const hist = new Array(256).fill(0)
  for (let i = 0; i < W * H; i++) {
    const a = data[i * 4 + 3] / 255
    // transparência conta como papel branco (PNG sem fundo)
    const v = Math.round((0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) * a + 255 * (1 - a))
    g[i] = v
  }
  flattenLight(g, W, H)
  for (let i = 0; i < W * H; i++) hist[g[i]]++
  // limiar de Otsu
  const total = W * H
  let sum = 0
  for (let i = 0; i < 256; i++) sum += i * hist[i]
  let wB = 0, sB = 0, best = -1, lo = 127, hi = 127
  for (let i = 0; i < 256; i++) {
    wB += hist[i]
    if (!wB) continue
    const wF = total - wB
    if (!wF) break
    sB += i * hist[i]
    const d = sB / wB - (sum - sB) / wF
    const between = wB * wF * d * d
    if (between > best * (1 + 1e-9)) { best = between; lo = hi = i }
    else if (between >= best * (1 - 1e-9)) hi = i
  }
  let dark = 0
  const otsu = (lo + hi) / 2
  for (let i = 0; i <= otsu; i++) dark += hist[i]
  const inverted = dark > total * 0.5 // planta em fundo escuro
  const thr = Math.max(20, Math.min(235, (inverted ? 255 - otsu : otsu) + (inverted ? 0 : 20) + sensitivity))
  const m = new Uint8Array(W * H)
  for (let i = 0; i < W * H; i++) m[i] = (inverted ? 255 - g[i] : g[i]) < thr ? 1 : 0
  return m
}

/** comprimento do trecho contínuo que passa por cada pixel, na horizontal ou vertical */
function runs(m: Uint8Array, W: number, H: number, horizontal: boolean) {
  const out = new Uint16Array(W * H)
  const A = horizontal ? H : W
  const B = horizontal ? W : H
  const step = horizontal ? 1 : W
  for (let a = 0; a < A; a++) {
    const base = horizontal ? a * W : a
    let start = 0
    for (let b = 0; b <= B; b++) {
      if (b < B && m[base + b * step]) continue
      for (let k = start; k < b; k++) out[base + k * step] = Math.min(65535, b - start)
      start = b + 1
    }
  }
  return out
}

/** espessura de parede mais provável: o traço grosso mais frequente */
function wallThickness(m: Uint8Array, hr: Uint16Array, vr: Uint16Array, W: number, H: number, factor: number) {
  const maxT = Math.max(12, Math.round(Math.max(W, H) * 0.045))
  const hist = new Array(maxT + 1).fill(0)
  // abaixo disto é rejunte de piso, contorno de móvel ou cota, não parede cheia
  const minT = Math.max(4, Math.round(Math.max(W, H) * factor))
  let thin = 0
  for (let i = 0; i < W * H; i++) {
    if (!m[i]) continue
    const t = Math.min(hr[i], vr[i])
    const long = Math.max(hr[i], vr[i])
    if (t <= maxT && long > t * 6) {
      if (t >= minT) hist[t]++
      else thin++
    }
  }
  let bestT = 0, bestV = 0
  for (let t = minT; t <= maxT; t++) {
    const v = hist[t] + (hist[t - 1] || 0) + (hist[t + 1] || 0)
    if (v > bestV) { bestV = v; bestT = t }
  }
  return { t: bestT, strength: bestV, thin }
}

/** abertura morfológica com quadrado k×k: apaga linhas finas (cotas, móveis, textos) */
function openSquare(m: Uint8Array, W: number, H: number, k: number) {
  const I = new Int32Array((W + 1) * (H + 1))
  const integral = (src: Uint8Array) => {
    for (let y = 0; y < H; y++) {
      let row = 0
      for (let x = 0; x < W; x++) {
        row += src[y * W + x]
        I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row
      }
    }
  }
  const sum = (x0: number, y0: number, x1: number, y1: number) => I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0]
  integral(m)
  const er = new Uint8Array(W * H)
  for (let y = 0; y + k <= H; y++) for (let x = 0; x + k <= W; x++) if (sum(x, y, x + k, y + k) === k * k) er[y * W + x] = 1
  integral(er)
  const out = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (sum(Math.max(0, x - k + 1), Math.max(0, y - k + 1), x + 1, y + 1) > 0) out[y * W + x] = 1
  return out
}

/** retângulos alongados de uma máscara → segmentos com eixo e espessura */
function components(sel: Uint8Array, W: number, H: number, horizontal: boolean, minLen: number): Seg[] {
  const seen = new Uint8Array(W * H)
  const out: Seg[] = []
  const stack: number[] = []
  for (let i = 0; i < W * H; i++) {
    if (!sel[i] || seen[i]) continue
    const cols = new Map<number, [number, number]>() // posição ao longo do eixo → [min, max] transversal
    stack.push(i)
    seen[i] = 1
    while (stack.length) {
      const p = stack.pop()!
      const x = p % W
      const y = (p / W) | 0
      const u = horizontal ? x : y
      const v = horizontal ? y : x
      const c = cols.get(u)
      if (!c) cols.set(u, [v, v])
      else { if (v < c[0]) c[0] = v; if (v > c[1]) c[1] = v }
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) {
        if (q >= 0 && q < W * H && sel[q] && !seen[q]) { seen[q] = 1; stack.push(q) }
      }
    }
    let s = Infinity, e = -Infinity
    const ts: number[] = [], cs: number[] = []
    for (const [u, [a, b]] of cols) {
      s = Math.min(s, u)
      e = Math.max(e, u)
      ts.push(b - a + 1)
      cs.push((a + b + 1) / 2)
    }
    if (e - s + 1 < minLen) continue
    ts.sort((a, b) => a - b)
    cs.sort((a, b) => a - b)
    out.push({ c: cs[cs.length >> 1], s, e: e + 1, t: ts[ts.length >> 1] })
  }
  return out
}

function filledSegments(m: Uint8Array, W: number, H: number, wt: number) {
  const thick = openSquare(m, W, H, Math.max(3, Math.round(wt * 0.6)))
  const hr = runs(thick, W, H, true)
  const vr = runs(thick, W, H, false)
  const pick = (horizontal: boolean) => {
    const sel = new Uint8Array(W * H)
    const along = horizontal ? hr : vr
    const across = horizontal ? vr : hr
    for (let i = 0; i < W * H; i++) if (thick[i] && along[i] >= wt * 1.9 && (across[i] <= wt * 2.6 || along[i] > across[i] * 3)) sel[i] = 1
    return components(sel, W, H, horizontal, wt * 1.9).filter((s) => s.t <= wt * 2.8 && s.e - s.s > s.t * 1.4)
  }
  return { h: pick(true), v: pick(false) }
}

/** paredes desenhadas com duas linhas paralelas (vazadas) */
function doubleSegments(m: Uint8Array, W: number, H: number) {
  const size = Math.max(W, H)
  const minLen = Math.max(14, size * 0.02)
  const maxGap = size * 0.03
  const hr = runs(m, W, H, true)
  const vr = runs(m, W, H, false)
  const pick = (horizontal: boolean) => {
    const sel = new Uint8Array(W * H)
    for (let i = 0; i < W * H; i++) if (m[i] && (horizontal ? hr[i] : vr[i]) >= minLen) sel[i] = 1
    const lines = components(sel, W, H, horizontal, minLen).filter((l) => l.t <= 8).sort((a, b) => a.c - b.c)
    // uma linha longa pode formar par com vários trechos (parede cortada por outra): guarda o que já foi usado
    // vão típico entre as duas linhas (pesado pelo comprimento): evita confundir com linhas do vidro ou cotas
    const weight = new Map<number, number>()
    lines.forEach((a, i) => {
      for (let j = i + 1; j < lines.length && lines[j].c - a.c <= maxGap; j++) {
        const gap = Math.round(lines[j].c - a.c)
        const ov = Math.min(a.e, lines[j].e) - Math.max(a.s, lines[j].s)
        if (gap >= 6 && ov > minLen) weight.set(gap, (weight.get(gap) ?? 0) + ov)
      }
    })
    const typical = [...weight].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0
    const used: Array<Array<[number, number]>> = lines.map(() => [])
    const taken = (i: number, s: number, e: number) => used[i].some(([a, b]) => Math.min(b, e) - Math.max(a, s) > 2)
    const out: Seg[] = []
    lines.forEach((a, i) => {
      for (let j = i + 1; j < lines.length; j++) {
        const b = lines[j]
        const gap = b.c - a.c
        if (gap > maxGap) break
        if (gap < Math.max(4, typical * 0.7) || (typical && gap > typical * 1.8)) continue
        const s = Math.max(a.s, b.s)
        const e = Math.min(a.e, b.e)
        if (e - s < Math.max(minLen, gap * 1.5) || taken(i, s, e) || taken(j, s, e)) continue
        out.push({ c: (a.c + b.c) / 2, s, e, t: gap + (a.t + b.t) / 2 })
        used[i].push([s, e])
        used[j].push([s, e])
      }
    })
    return out
  }
  return { h: pick(true), v: pick(false) }
}

/** fração de posições, ao longo do vão, com algum traço dentro da faixa da parede */
function coverage(m: Uint8Array, W: number, H: number, horizontal: boolean, c: number, from: number, to: number, half: number) {
  let n = 0, hit = 0
  const pad = Math.max(1, (to - from) * 0.08)
  for (let u = Math.round(from + pad); u < to - pad; u++) {
    n++
    for (let v = Math.round(c - half); v <= Math.round(c + half); v++) {
      const x = horizontal ? u : v
      const y = horizontal ? v : u
      if (x >= 0 && y >= 0 && x < W && y < H && m[y * W + x]) { hit++; break }
    }
  }
  return n ? hit / n : 0
}

/** há traço (arco/folha da porta) ao lado do vão? */
function swingInk(m: Uint8Array, W: number, H: number, horizontal: boolean, c: number, from: number, to: number, half: number) {
  const len = to - from
  let best = 0
  for (const dir of [-1, 1]) {
    let hit = 0, n = 0
    for (let k = 1; k <= 10; k++) {
      const u = from + (len * k) / 11
      n++
      for (let d = half + 3; d < len * 1.05; d++) {
        const v = Math.round(c + dir * d)
        const x = horizontal ? Math.round(u) : v
        const y = horizontal ? v : Math.round(u)
        if (x >= 0 && y >= 0 && x < W && y < H && m[y * W + x]) { hit++; break }
      }
    }
    best = Math.max(best, hit / n)
  }
  return best
}

/** junta trechos alinhados e transforma as falhas entre eles em portas e janelas */
function mergeLine(segs: Seg[], cross: Seg[], m: Uint8Array, W: number, H: number, horizontal: boolean, wt: number) {
  const lines: Seg[][] = []
  for (const s of [...segs].sort((a, b) => a.c - b.c)) {
    const l = lines[lines.length - 1]
    if (l && Math.abs(s.c - l[l.length - 1].c) <= wt * 0.6) l.push(s)
    else lines.push([s])
  }
  const walls: Seg[] = []
  const openings: PxOpening[] = []
  for (const line of lines) {
    const len = line.reduce((a, s) => a + (s.e - s.s), 0)
    const c = line.reduce((a, s) => a + s.c * (s.e - s.s), 0) / len
    line.sort((a, b) => a.s - b.s)
    let cur: Seg = { ...line[0], c }
    for (const s of line.slice(1)) {
      const gap = s.s - cur.e
      let join = gap <= wt * 0.8
      if (!join && gap <= wt * 24) {
        const crossed = cross.some((x) => x.c > cur.e + wt && x.c < s.s - wt && x.s - wt <= c && x.e + wt >= c)
        if (!crossed) {
          const half = Math.max(cur.t, s.t) / 2 + 1
          const cov = coverage(m, W, H, horizontal, c, cur.e, s.s, half)
          const mid = (cur.e + s.s) / 2
          let type: PxOpening['type'] | null = null
          if (cov > 0.75 && gap > wt * 2) type = 'window'
          else if (gap >= wt * 2.5 && gap <= wt * 16 && (gap <= wt * 11 || swingInk(m, W, H, horizontal, c, cur.e, s.s, half) > 0.6)) type = 'door'
          if (type) {
            openings.push({ type, x: horizontal ? mid : c, y: horizontal ? c : mid, w: gap })
            join = true
          }
        }
      }
      if (join) cur = { c, s: cur.s, e: Math.max(cur.e, s.e), t: Math.max(cur.t, s.t) }
      else {
        walls.push(cur)
        cur = { ...s, c }
      }
    }
    walls.push(cur)
  }
  return { walls, openings }
}

/**
 * Janela desenhada com contorno grosso não deixa falha na parede: procura, dentro de cada parede,
 * trechos com "miolo vazado" (duas ou mais linhas paralelas com papel entre elas).
 */
function hollowWindows(m: Uint8Array, W: number, H: number, horizontal: boolean, walls: Seg[], wt: number, double = false) {
  const out: PxOpening[] = []
  for (const w of walls) {
    if (w.t < 6) continue
    const inner = Math.max(1, Math.round(w.t * 0.22))
    let start = -1
    const flush = (end: number) => {
      if (start >= 0 && end - start >= wt * 3 && end - start <= wt * 24 && start > w.s + wt * 0.5 && end < w.e - wt * 0.5) {
        const mid = (start + end) / 2
        out.push({ type: 'window', x: horizontal ? mid : w.c, y: horizontal ? w.c : mid, w: end - start })
      }
      start = -1
    }
    for (let u = Math.ceil(w.s); u < w.e; u++) {
      let paper = 0
      let ink = 0
      for (let d = -inner; d <= inner; d++) {
        const v = Math.floor(w.c) + d
        const x = horizontal ? u : v
        const y = horizontal ? v : u
        if (x >= 0 && y >= 0 && x < W && y < H) {
          if (m[y * W + x]) ink++
          else paper++
        }
      }
      // parede cheia: janela = miolo vazado; parede de duas linhas: janela = traço no miolo
      if (double ? ink >= 1 : paper >= 1) { if (start < 0) start = u }
      else flush(u)
    }
    flush(w.e)
  }
  return out
}

/** encosta as pontas nas paredes perpendiculares para fechar os cantos */
function joinCorners(h: Seg[], v: Seg[], tol: number) {
  for (const [a, b] of [[h, v], [v, h]]) {
    for (const s of a) {
      for (const end of ['s', 'e'] as const) {
        let best: Seg | null = null
        let bd = Infinity
        for (const p of b) {
          const d = Math.abs(p.c - s[end])
          const reach = p.t / 2 + tol
          if (d <= reach && s.c >= p.s - s.t / 2 - tol && s.c <= p.e + s.t / 2 + tol && d < bd) { best = p; bd = d }
        }
        if (best) {
          s[end] = best.c
          best.s = Math.min(best.s, s.c)
          best.e = Math.max(best.e, s.c)
        }
      }
    }
  }
}

export function detectPlan(img: Raster, opts: DetectOptions): Detection {
  const base = binarize(img, opts.sensitivity)
  // traços claros (vidro, peitoril) contam para reconhecer janelas, mesmo quando as paredes usam um limiar escuro
  const light = neutralMask(img, 232)
  for (let i = 0; i < light.length; i++) light[i] |= base[i]
  const styles: Array<'filled' | 'double'> = opts.style === 'auto' ? ['filled', 'double'] : [opts.style]
  const found: Record<'filled' | 'double', { d: Detection; sc: number } | null> = { filled: null, double: null }
  const tones = grayOf(img)
  const masks = [() => base, ...[115, 165, 215].map((t) => () => neutralMask(img, t + opts.sensitivity))]
  for (const [n, make] of masks.entries()) {
    const m = make()
    // duas hipóteses de espessura: parede fina ou grossa (contorno + preenchimento cinza)
    for (const style of styles) {
      for (const factor of style === 'filled' ? [0.0052, 0.0095] : [0.0052]) {
        const d = read(m, light, img.width, img.height, style, factor)
        if (style === 'filled') sameTone(d, tones, img.width, img.height)
        closeOutline(d, light, img.width, img.height)
        // linha dupla e limiares claros são exceção: só vencem quando claramente melhores
        const sc = score(d, Math.max(img.width, img.height)) - (style === 'double' && opts.style === 'auto' ? 0.8 : 0) - (n > 1 ? (n - 1) * 0.15 : 0)
        if (!found[style] || sc > found[style]!.sc) found[style] = { d, sc }
      }
    }
  }
  const { filled, double } = found
  if (!filled || !double) return (filled ?? double)!.d
  // linha dupla só quando explica bem mais parede que a leitura cheia (senão são móveis e rejuntes)
  const length = (d: Detection) => d.walls.reduce((a, w) => a + Math.hypot(w.x2 - w.x1, w.y2 - w.y1), 0)
  return double.sc > filled.sc && double.d.walls.length >= 5 && length(double.d) > length(filled.d) * 1.15 ? double.d : filled.d
}

function grayOf(img: Raster) {
  const { data, width: W, height: H } = img
  const g = new Uint8Array(W * H)
  for (let i = 0; i < W * H; i++) {
    const a = data[i * 4 + 3] / 255
    g[i] = Math.round((0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) * a + 255 * (1 - a))
  }
  return g
}

/** numa planta as paredes têm a mesma tinta: descarta as bem mais claras que o padrão (móveis, tapetes, piso) */
function sameTone(d: Detection, g: Uint8Array, W: number, H: number) {
  const tone = (w: PxWall) => {
    const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1)
    const nx = -(w.y2 - w.y1) / (L || 1)
    const ny = (w.x2 - w.x1) / (L || 1)
    const v: number[] = []
    for (let i = 1; i < 40; i++)
      for (const o of [-0.2, 0, 0.2]) {
        const x = Math.round(w.x1 + ((w.x2 - w.x1) * i) / 40 + nx * w.t * o)
        const y = Math.round(w.y1 + ((w.y2 - w.y1) * i) / 40 + ny * w.t * o)
        if (x >= 0 && y >= 0 && x < W && y < H) v.push(g[y * W + x])
      }
    v.sort((a, b) => a - b)
    // tom mais escuro predominante: vãos de porta e janela no meio da parede não contam
    return v[Math.floor(v.length * 0.35)] ?? 255
  }
  const list = d.walls.map((w) => ({ w, t: tone(w), L: Math.hypot(w.x2 - w.x1, w.y2 - w.y1) })).sort((a, b) => a.t - b.t)
  const total = list.reduce((s, x) => s + x.L, 0)
  let acc = 0
  const main = list.find((x) => (acc += x.L) >= total / 2)?.t ?? 0
  d.walls = list.filter((x) => x.t <= main + 50).map((x) => x.w)
  d.openings = d.openings.filter((o) => d.walls.some((w) => onWall(w, o)))
}

/**
 * Janelas grandes e guarda-corpos são desenhados só com linhas claras: liga duas pontas soltas alinhadas
 * quando há um traço contínuo entre elas.
 */
function closeOutline(d: Detection, light: Uint8Array, W: number, H: number) {
  if (d.walls.length < 3) return
  const ts = d.walls.map((w) => w.t).sort((a, b) => a - b)
  const wt = ts[ts.length >> 1]
  for (const horizontal of [true, false]) {
    const ends = d.walls.flatMap((w) => {
      // pontas de paredes perpendiculares à direção que se quer fechar
      if ((Math.abs(w.x2 - w.x1) < 1) !== horizontal) return []
      return [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }].filter(
        (p) => !d.walls.some((o) => o !== w && p.x >= Math.min(o.x1, o.x2) - wt && p.x <= Math.max(o.x1, o.x2) + wt && p.y >= Math.min(o.y1, o.y2) - wt && p.y <= Math.max(o.y1, o.y2) + wt),
      )
    })
    const u = (p: { x: number; y: number }) => (horizontal ? p.x : p.y)
    const v = (p: { x: number; y: number }) => (horizontal ? p.y : p.x)
    const used = new Set<number>()
    ends.forEach((a, i) => {
      if (used.has(i)) return
      let pick = -1
      let dist = Math.max(W, H) * 0.4
      ends.forEach((b, j) => {
        const gap = Math.abs(u(b) - u(a))
        if (j !== i && !used.has(j) && Math.abs(v(b) - v(a)) <= wt * 1.5 && gap > wt * 2 && gap < dist) { pick = j; dist = gap }
      })
      if (pick < 0) return
      const from = Math.min(u(a), u(ends[pick]))
      const to = Math.max(u(a), u(ends[pick]))
      const c = (v(a) + v(ends[pick])) / 2
      if (coverage(light, W, H, horizontal, c, from, to, wt) < 0.85) return
      used.add(i)
      used.add(pick)
      d.walls.push(horizontal ? { x1: from, y1: c, x2: to, y2: c, t: wt } : { x1: c, y1: from, x2: c, y2: to, t: wt })
      const mid = (from + to) / 2
      d.openings.push({ type: 'window', x: horizontal ? mid : c, y: horizontal ? c : mid, w: (to - from) * 0.7 })
    })
  }
}

/** quão bem as paredes lidas formam ambientes: paredes que fecham cômodos contam a favor; soltas e cubículos, contra */
function score(d: Detection, size: number) {
  if (d.walls.length < 2) return -100
  const ts = d.walls.map((w) => w.t).sort((a, b) => a - b)
  const k = 0.15 / ts[ts.length >> 1] // metros aproximados por pixel
  const walls = d.walls.map((w, i) => ({ id: String(i), a: { x: w.x1 * k, y: w.y1 * k }, b: { x: w.x2 * k, y: w.y2 * k }, thickness: w.t * k }) as unknown as Wall)
  const faces = detectFaces(walls)
  const used = new Set(faces.filter((f) => f.area > 1.2).flatMap((f) => f.wallIds))
  let inside = 0, loose = 0
  d.walls.forEach((w, i) => {
    const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) / size
    if (used.has(String(i))) inside += L
    else loose += L
  })
  // cômodo de verdade ocupa uma fatia da imagem; retângulos pequenos costumam ser móveis
  const minArea = (size * 0.075 * k) ** 2
  const big = faces.filter((f) => f.area > minArea).length
  const tiny = faces.length - big
  const thickness = Math.min(2.2, (ts[ts.length >> 1] / size) * 100)
  return inside * 0.6 - loose * 0.9 + Math.min(big, 14) * 0.25 - tiny * 0.35 + thickness * 0.8
}

function read(m: Uint8Array, light: Uint8Array, W: number, H: number, style: 'filled' | 'double', factor: number): Detection {
  const info = wallThickness(m, runs(m, W, H, true), runs(m, W, H, false), W, H, factor)
  let seg: { h: Seg[]; v: Seg[] } = { h: [], v: [] }
  if (style === 'double') seg = doubleSegments(m, W, H)
  else if (info.t) seg = filledSegments(m, W, H, info.t)

  const all = [...seg.h, ...seg.v]
  if (!all.length) return { walls: [], openings: [], style }
  const ts = all.map((s) => s.t).sort((a, b) => a - b)
  const wt = style === 'filled' && info.t ? info.t : ts[ts.length >> 1]

  const mh = mergeLine(seg.h, seg.v, light, W, H, true, wt)
  const mv = mergeLine(seg.v, seg.h, light, W, H, false, wt)
  joinCorners(mh.walls, mv.walls, wt * 0.8)
  const openings = [...mh.openings, ...mv.openings]
  openings.push(...reachWalls(mh.walls, mv.walls, light, W, H, true, wt), ...reachWalls(mv.walls, mh.walls, light, W, H, false, wt))
  const dbl = style === 'double'
  for (const o of [...hollowWindows(m, W, H, true, mh.walls, wt, dbl), ...hollowWindows(m, W, H, false, mv.walls, wt, dbl)]) {
    if (!openings.some((p) => Math.hypot(p.x - o.x, p.y - o.y) < (p.w + o.w) / 2)) openings.push(o)
  }
  const walls: PxWall[] = [
    ...mh.walls.map((s) => ({ x1: s.s, y1: s.c, x2: s.e, y2: s.c, t: s.t })),
    ...mv.walls.map((s) => ({ x1: s.c, y1: s.s, x2: s.c, y2: s.e, t: s.t })),
  ].filter((w) => Math.hypot(w.x2 - w.x1, w.y2 - w.y1) > wt * 1.2)
  const kept = prune(walls, wt)
  return { walls: kept, openings: openings.filter((o) => kept.some((w) => onWall(w, o))), style }
}

const onWall = (w: PxWall, o: PxOpening) =>
  o.x >= Math.min(w.x1, w.x2) - w.t && o.x <= Math.max(w.x1, w.x2) + w.t && o.y >= Math.min(w.y1, w.y2) - w.t && o.y <= Math.max(w.y1, w.y2) + w.t

/** ponta solta apontando para uma parede perpendicular próxima (porta ou janela no canto): estende e marca a abertura */
function reachWalls(a: Seg[], b: Seg[], light: Uint8Array, W: number, H: number, horizontal: boolean, wt: number) {
  const out: PxOpening[] = []
  for (const s of a) {
    if (s.e - s.s < wt * 3) continue
    for (const end of ['s', 'e'] as const) {
      const dir = end === 's' ? -1 : 1
      if (b.some((p) => Math.abs(p.c - s[end]) <= wt && s.c >= p.s - wt && s.c <= p.e + wt)) continue
      let target: Seg | null = null
      let gap = wt * 14
      for (const p of b) {
        const d = (p.c - s[end]) * dir
        if (d > 0 && d < gap && s.c >= p.s - wt && s.c <= p.e + wt) { gap = d; target = p }
      }
      if (!target) continue
      const from = Math.min(s[end], target.c)
      const to = Math.max(s[end], target.c)
      const clear = gap - target.t / 2
      const cov = coverage(light, W, H, horizontal, s.c, from, to, s.t / 2 + 1)
      const door = clear >= wt * 3 && swingInk(light, W, H, horizontal, s.c, from, to, s.t / 2 + 1) > 0.6
      const type: PxOpening['type'] | null = cov > 0.8 && clear > wt * 3 ? 'window' : door ? 'door' : null
      if (!type && clear > wt * 2) continue
      if (type) {
        const mid = s[end] + (dir * clear) / 2
        out.push({ type, x: horizontal ? mid : s.c, y: horizontal ? s.c : mid, w: clear })
      }
      s[end] = target.c
    }
  }
  return out
}

/** descarta móveis, textos e legendas: paredes curtas com ponta solta e grupos soltos longe da planta */
function prune(input: PxWall[], wt: number) {
  const touches = (a: PxWall, b: PxWall) =>
    Math.min(a.x1, a.x2) - wt <= Math.max(b.x1, b.x2) && Math.max(a.x1, a.x2) + wt >= Math.min(b.x1, b.x2) &&
    Math.min(a.y1, a.y2) - wt <= Math.max(b.y1, b.y2) && Math.max(a.y1, a.y2) + wt >= Math.min(b.y1, b.y2)
  const len = (w: PxWall) => Math.hypot(w.x2 - w.x1, w.y2 - w.y1)
  let walls = input
  for (let pass = 0; pass < 4; pass++) {
    const next = walls.filter((w) => {
      const free = [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }].filter(
        (p) => !walls.some((o) => o !== w && touches({ x1: p.x, y1: p.y, x2: p.x, y2: p.y, t: 0 }, o)),
      ).length
      return !(free === 2 && len(w) < wt * 9) && !(free === 1 && len(w) < wt * 4)
    })
    if (next.length === walls.length) break
    walls = next
  }
  // grupos conectados: mantém o principal e os que têm tamanho comparável
  const group = walls.map((_, i) => i)
  const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i])))
  walls.forEach((a, i) => walls.forEach((b, j) => { if (j > i && touches(a, b)) group[root(i)] = root(j) }))
  const size = new Map<number, number>()
  walls.forEach((w, i) => size.set(root(i), (size.get(root(i)) ?? 0) + len(w)))
  const top = Math.max(0, ...size.values())
  return walls.filter((_, i) => size.get(root(i))! > top * 0.2)
}

/** inclinação da planta em graus (foto/scan torto). Gire a imagem por -valor para endireitar. */
export function skewAngle(img: Raster): number {
  const m = binarize(img, 0)
  const W = img.width
  const H = img.height
  const pts: number[] = []
  let count = 0
  for (let i = 0; i < W * H; i++) if (m[i]) count++
  const every = Math.max(1, Math.floor(count / 25000))
  let k = 0
  for (let i = 0; i < W * H; i++) if (m[i] && k++ % every === 0) pts.push((i % W) - W / 2, ((i / W) | 0) - H / 2)
  if (pts.length < 400) return 0
  const size = W + H
  const score = (deg: number) => {
    const c = Math.cos((deg * Math.PI) / 180)
    const s = Math.sin((deg * Math.PI) / 180)
    const rows = new Float64Array(size)
    const cols = new Float64Array(size)
    for (let i = 0; i < pts.length; i += 2) {
      rows[Math.round(pts[i + 1] * c - pts[i] * s + size / 2)]++
      cols[Math.round(pts[i] * c + pts[i + 1] * s + size / 2)]++
    }
    let v = 0
    for (let i = 0; i < size; i++) v += rows[i] * rows[i] + cols[i] * cols[i]
    return v
  }
  let best = 0
  let bv = score(0)
  const zero = bv
  for (let d = -8; d <= 8; d += 0.25) {
    const v = score(d)
    if (v > bv) { bv = v; best = d }
  }
  return Math.abs(best) >= 0.4 && bv > zero * 1.05 ? best : 0
}
