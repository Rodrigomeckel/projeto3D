import type { Opening, Room, Vec2, Wall } from '../types'
import { fmtAreaU, fmtLen } from './units'
import { polyArea, polyPerimeter } from './poly'

export const EPS = 1e-6
export const DEG = Math.PI / 180

export const v = (x: number, y: number): Vec2 => ({ x, y })
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y })
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y })
export const mul = (a: Vec2, k: number): Vec2 => ({ x: a.x * k, y: a.y * k })
export const dot = (a: Vec2, b: Vec2) => a.x * b.x + a.y * b.y
export const cross = (a: Vec2, b: Vec2) => a.x * b.y - a.y * b.x
export const len = (a: Vec2) => Math.hypot(a.x, a.y)
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y)
export const norm = (a: Vec2): Vec2 => {
  const l = len(a)
  return l < EPS ? { x: 1, y: 0 } : { x: a.x / l, y: a.y / l }
}
export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
export const snapTo = (n: number, step: number) => (step > 0 ? Math.round(n / step) * step : n)
export const round = (n: number, d = 3) => {
  const k = Math.pow(10, d)
  return Math.round(n * k) / k
}

export const wallLength = (w: Wall) => dist(w.a, w.b)
export const wallDir = (w: Wall): Vec2 => norm(sub(w.b, w.a))
/** Normal que aponta para a face A (direita de a→b na planta, eixo y para baixo). */
export const wallNormalA = (w: Wall): Vec2 => {
  const d = wallDir(w)
  return { x: -d.y, y: d.x }
}
export const wallAngle = (w: Wall) => Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x)

export interface ClosestResult {
  t: number // 0..1 ao longo do segmento
  point: Vec2
  dist: number
  along: number // metros desde a
}

export function closestOnSegment(p: Vec2, a: Vec2, b: Vec2): ClosestResult {
  const ab = sub(b, a)
  const l2 = dot(ab, ab)
  const t = l2 < EPS ? 0 : clamp(dot(sub(p, a), ab) / l2, 0, 1)
  const point = { x: a.x + ab.x * t, y: a.y + ab.y * t }
  return { t, point, dist: dist(p, point), along: t * Math.sqrt(l2) }
}

// ---------- Formatação ----------
export const fmtM = (m: number, d?: number) => fmtLen(m, d)
export const fmtCm = (m: number) => `${Math.round(m * 100)} cm`
export const fmtArea = (m2: number) => fmtAreaU(m2)
export const fmtNum = (n: number, d = 2) => n.toFixed(d).replace('.', ',')
export const fmtMoney = (n: number) =>
  n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/** Interpreta "400" (cm), "4,5" (m), "450cm", "4.5m". Retorna metros ou null. */
export function parseLength(input: string): number | null {
  const s = input.trim().toLowerCase().replace(',', '.')
  if (!s) return null
  const m = s.match(/^(-?\d+(?:\.\d+)?)\s*(cm|m|mm)?$/)
  if (!m) return null
  const n = parseFloat(m[1])
  if (!isFinite(n)) return null
  const unit = m[2]
  if (unit === 'm') return n
  if (unit === 'mm') return n / 1000
  if (unit === 'cm') return n / 100
  return m[1].includes('.') ? n : n / 100
}

// ---------- Paredes: junções, polígonos ----------
export type Extensions = Record<string, { a: number; b: number }>

/**
 * Para cada ponta de parede, calcula quanto ela deve se prolongar para fechar a quina
 * com as paredes que se encontram ali (cantos em L, T).
 */
export function computeExtensions(walls: Record<string, Wall>): Extensions {
  const list = Object.values(walls)
  const out: Extensions = {}
  const tol = 0.03
  for (const w of list) {
    const d = wallDir(w)
    const calc = (p: Vec2): number => {
      let ext = 0
      for (const o of list) {
        if (o.id === w.id) continue
        const od = wallDir(o)
        if (Math.abs(cross(d, od)) < 0.08) continue // paralelas: sem prolongamento
        const cl = closestOnSegment(p, o.a, o.b)
        if (cl.dist <= tol) ext = Math.max(ext, o.thickness / 2 - 0.002)
      }
      return ext
    }
    out[w.id] = { a: calc(w.a), b: calc(w.b) }
  }
  return out
}

/** Quatro vértices da parede em planta: [a-direita, b-direita, b-esquerda, a-esquerda]. */
export function wallPolygon(w: Wall, ext?: { a: number; b: number }): Vec2[] {
  const d = wallDir(w)
  const n = wallNormalA(w)
  const t = w.thickness / 2
  const a = sub(w.a, mul(d, ext?.a ?? 0))
  const b = add(w.b, mul(d, ext?.b ?? 0))
  return [add(a, mul(n, t)), add(b, mul(n, t)), sub(b, mul(n, t)), sub(a, mul(n, t))]
}

/** Remove de um novo segmento as partes que já estão cobertas por paredes colineares. */
export function subtractCollinear(a: Vec2, b: Vec2, walls: Wall[]): Array<[Vec2, Vec2]> {
  const L = dist(a, b)
  if (L < 0.02) return []
  const d = norm(sub(b, a))
  let ranges: Array<[number, number]> = [[0, L]]
  for (const w of walls) {
    const wd = wallDir(w)
    if (Math.abs(cross(d, wd)) > 0.01) continue
    const off = Math.abs(cross(d, sub(w.a, a)))
    if (off > 0.02) continue
    const t1 = dot(sub(w.a, a), d)
    const t2 = dot(sub(w.b, a), d)
    const lo = Math.min(t1, t2)
    const hi = Math.max(t1, t2)
    const next: Array<[number, number]> = []
    for (const [s, e] of ranges) {
      if (hi <= s || lo >= e) {
        next.push([s, e])
        continue
      }
      if (lo > s) next.push([s, lo])
      if (hi < e) next.push([hi, e])
    }
    ranges = next
  }
  return ranges
    .filter(([s, e]) => e - s > 0.05)
    .map(([s, e]) => [add(a, mul(d, s)), add(a, mul(d, e))] as [Vec2, Vec2])
}

// ---------- Aberturas ----------
export function openingsOfWall(openings: Record<string, Opening>, wallId: string): Opening[] {
  return Object.values(openings).filter((o) => o.wallId === wallId)
}

/** Ajusta posição/largura para caber na parede e não sobrepor outras aberturas. */
export function fitOpening(
  wall: Wall,
  offset: number,
  width: number,
  others: Opening[],
  ignoreId?: string,
): { ok: boolean; offset: number; reason?: string } {
  const L = wallLength(wall)
  const margin = 0.05
  if (width + margin * 2 > L) return { ok: false, offset, reason: 'A parede é curta demais para esta abertura.' }
  const off = clamp(offset, width / 2 + margin, L - width / 2 - margin)
  for (const o of others) {
    if (o.id === ignoreId) continue
    const gap = Math.abs(o.offset - off) - (o.width + width) / 2
    if (gap < 0.05) return { ok: false, offset: off, reason: 'Já existe outra abertura neste trecho da parede.' }
  }
  return { ok: true, offset: off }
}

// ---------- Ambientes ----------
export const roomArea = (r: Room) => (r.poly && r.poly.length >= 3 ? polyArea(r.poly) : r.w * r.d)
export const roomPerimeter = (r: Room) => (r.poly && r.poly.length >= 3 ? polyPerimeter(r.poly) : 2 * (r.w + r.d))

/** Retângulo do piso: expande até o eixo das paredes vizinhas para não deixar vãos sob as portas. */
export function roomFloorRect(r: Room, walls: Wall[]) {
  let x0 = r.x
  let y0 = r.y
  let x1 = r.x + r.w
  let y1 = r.y + r.d
  const near = 0.04
  for (const w of walls) {
    const horiz = Math.abs(w.a.y - w.b.y) < 0.01
    const vert = Math.abs(w.a.x - w.b.x) < 0.01
    const half = w.thickness / 2
    if (horiz) {
      const lo = Math.min(w.a.x, w.b.x)
      const hi = Math.max(w.a.x, w.b.x)
      if (hi < r.x || lo > r.x + r.w) continue
      if (Math.abs(w.a.y - (r.y - half)) < near) y0 = r.y - half
      if (Math.abs(w.a.y - (r.y + r.d + half)) < near) y1 = r.y + r.d + half
    } else if (vert) {
      const lo = Math.min(w.a.y, w.b.y)
      const hi = Math.max(w.a.y, w.b.y)
      if (hi < r.y || lo > r.y + r.d) continue
      if (Math.abs(w.a.x - (r.x - half)) < near) x0 = r.x - half
      if (Math.abs(w.a.x - (r.x + r.w + half)) < near) x1 = r.x + r.w + half
    }
  }
  return { x0, y0, x1, y1 }
}

export function bounds(points: Vec2[]) {
  if (!points.length) return { minX: -5, minY: -5, maxX: 5, maxY: 5 }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of points) {
    minX = Math.min(minX, p.x)
    minY = Math.min(minY, p.y)
    maxX = Math.max(maxX, p.x)
    maxY = Math.max(maxY, p.y)
  }
  return { minX, minY, maxX, maxY }
}

export function pointInRect(p: Vec2, x0: number, y0: number, x1: number, y1: number) {
  return p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1
}

export function rotatePoint(p: Vec2, deg: number): Vec2 {
  const c = Math.cos(deg * DEG)
  const s = Math.sin(deg * DEG)
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }
}
