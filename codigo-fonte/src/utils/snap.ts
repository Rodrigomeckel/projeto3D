// Sistema de snap/alinhamento da planta baixa (extremidades, pontos médios, corpo de parede,
// grade, alinhamento H/V com paredes e objetos, ângulos de 45°).
import type { ProjectDoc, Vec2 } from '../types'
import { closestOnSegment, dist, round, snapTo, sub, DEG } from './geometry'
import { itemCorners } from './placement'

export type SnapKind = 'endpoint' | 'mid' | 'body' | 'grid' | 'align' | 'free'
export interface SnapResult {
  p: Vec2
  kind: SnapKind
  guides: { x?: number; y?: number }
  endpoint: boolean
}
export interface SnapOpts {
  from?: Vec2 | null
  /** restringe o ângulo: free | h | v | diag (45°) */
  mode?: 'free' | 'h' | 'v' | 'diag'
  shift?: boolean
  /** Alt = snap desligado */
  alt?: boolean
  /** Ctrl = precisão de 1 cm */
  precise?: boolean
  noEnd?: boolean
  /** tolerância em metros (≈ 12 px) */
  tol: number
}

export function snapPlan(doc: ProjectDoc, raw: Vec2, o: SnapOpts): SnapResult {
  const g: { x?: number; y?: number } = {}
  if (o.alt) return { p: { x: round(raw.x), y: round(raw.y) }, kind: 'free', guides: g, endpoint: false }
  const st = doc.settings
  const geo = st.snapGeo !== false
  const objs = st.snapObjects !== false
  const tol = o.tol
  const walls = Object.values(doc.walls)

  // 1) pontos notáveis (só quando o modo não restringe a direção)
  if (geo && !o.noEnd && (!o.mode || o.mode === 'free') && !o.shift) {
    let best: Vec2 | null = null
    let kind: SnapKind = 'endpoint'
    let bd = tol
    for (const w of walls) {
      for (const q of [w.a, w.b]) {
        const dd = dist(raw, q)
        if (dd < bd) (bd = dd), (best = q), (kind = 'endpoint')
      }
    }
    if (!best) {
      bd = tol
      for (const w of walls) {
        const m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }
        const dd = dist(raw, m)
        if (dd < bd) (bd = dd), (best = m), (kind = 'mid')
      }
    }
    if (best) return { p: { x: round(best.x), y: round(best.y) }, kind, guides: g, endpoint: kind === 'endpoint' }
  }

  let p = { ...raw }
  const grid = st.snap ? (o.precise ? 0.01 : st.gridSize) : o.precise ? 0.01 : 0
  const from = o.from ?? null
  let kind: SnapKind = 'free'

  // 2) restrição angular a partir do ponto anterior
  if (from) {
    const dx = p.x - from.x
    const dy = p.y - from.y
    const mode = o.mode ?? 'free'
    if (mode === 'h') p = { x: p.x, y: from.y }
    else if (mode === 'free' && o.shift) p = Math.abs(dx) >= Math.abs(dy) ? { x: p.x, y: from.y } : { x: from.x, y: p.y }
    else if (mode === 'v') p = { x: from.x, y: p.y }
    else if (mode === 'diag') {
      const L = Math.hypot(dx, dy)
      const ang = Math.round(Math.atan2(dy, dx) / (45 * DEG)) * 45 * DEG
      p = { x: from.x + Math.cos(ang) * L, y: from.y + Math.sin(ang) * L }
    } else {
      const ang = Math.abs((Math.atan2(dy, dx) / DEG + 360) % 90)
      if (Math.min(ang, 90 - ang) < 4) p = Math.abs(dx) >= Math.abs(dy) ? { x: p.x, y: from.y } : { x: from.x, y: p.y }
    }
    const dir = sub(p, from)
    const L = Math.hypot(dir.x, dir.y)
    if (grid > 0 && L > 0) {
      const nl = Math.max(grid, snapTo(L, grid))
      p = { x: from.x + (dir.x / L) * nl, y: from.y + (dir.y / L) * nl }
      kind = 'grid'
    }
  } else if (grid > 0) {
    p = { x: snapTo(p.x, grid), y: snapTo(p.y, grid) }
    kind = 'grid'
  }

  // 3) corpo de parede (T) — somente se não houver restrição angular
  if (geo && !from && !o.noEnd) {
    let bd = tol * 0.7
    let bp: Vec2 | null = null
    for (const w of walls) {
      const c = closestOnSegment(raw, w.a, w.b)
      if (c.dist < bd && c.along > 0.02 && c.along < dist(w.a, w.b) - 0.02) {
        bd = c.dist
        const L = dist(w.a, w.b)
        bp = { x: w.a.x + ((w.b.x - w.a.x) * c.along) / L, y: w.a.y + ((w.b.y - w.a.y) * c.along) / L }
      }
    }
    if (bp) return { p: { x: round(bp.x), y: round(bp.y) }, kind: 'body', guides: g, endpoint: false }
  }

  // 4) alinhamento H/V com pontas de paredes e objetos
  const refs: Vec2[] = []
  if (geo) for (const w of walls) refs.push(w.a, w.b)
  if (objs) for (const it of Object.values(doc.items)) refs.push({ x: it.x, y: it.z }, ...itemCorners(it))
  const t2 = tol * 0.6
  let ax: number | undefined
  let ay: number | undefined
  let bx = t2
  let by = t2
  for (const q of refs) {
    const dx = Math.abs(p.x - q.x)
    const dy = Math.abs(p.y - q.y)
    if (dx < bx) (bx = dx), (ax = q.x)
    if (dy < by) (by = dy), (ay = q.y)
  }
  // não desfaz a restrição angular: só alinha o eixo livre
  const mode = o.mode ?? 'free'
  const lockX = from && (mode === 'v' || (o.shift && Math.abs(p.x - from.x) < 1e-9))
  const lockY = from && (mode === 'h' || (o.shift && Math.abs(p.y - from.y) < 1e-9))
  if (ax !== undefined && !lockX && mode !== 'diag') (p.x = ax), (g.x = ax), (kind = 'align')
  if (ay !== undefined && !lockY && mode !== 'diag') (p.y = ay), (g.y = ay), (kind = 'align')

  return { p: { x: round(p.x), y: round(p.y) }, kind, guides: g, endpoint: false }
}
