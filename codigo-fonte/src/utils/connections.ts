import type { Connection, ProjectDoc, Vec2 } from '../types'
import { closestOnSegment, dist } from './geometry'

const EPS = 0.02

/** Deriva as ligações entre paredes (canto, T, cruzamento, continuação) a partir da geometria. */
export function deriveConnections(doc: ProjectDoc): Connection[] {
  const walls = Object.values(doc.walls)
  const out: Connection[] = []
  const key = (p: Vec2) => `${Math.round(p.x / EPS)}_${Math.round(p.y / EPS)}`
  // pontas coincidentes
  const ends = new Map<string, { at: Vec2; ids: string[] }>()
  for (const w of walls)
    for (const p of [w.a, w.b]) {
      const k = key(p)
      const e = ends.get(k) ?? { at: p, ids: [] }
      e.ids.push(w.id)
      ends.set(k, e)
    }
  for (const e of ends.values()) if (e.ids.length >= 2) out.push({ walls: [...new Set(e.ids)], at: e.at, kind: e.ids.length === 2 ? 'corner' : 'cross' })
  // T: ponta de uma parede no corpo de outra
  for (const w of walls)
    for (const p of [w.a, w.b])
      for (const o of walls) {
        if (o.id === w.id) continue
        const c = closestOnSegment(p, o.a, o.b)
        const L = dist(o.a, o.b)
        if (c.dist < EPS && c.along > EPS && c.along < L - EPS) out.push({ walls: [o.id, w.id], at: p, kind: 'tee' })
      }
  // continuação em linha reta (duas paredes no mesmo eixo que se encontram)
  for (const c of out) {
    if (c.kind !== 'corner') continue
    const [a, b] = c.walls.map((i) => doc.walls[i])
    if (!a || !b) continue
    const va = { x: a.b.x - a.a.x, y: a.b.y - a.a.y }
    const vb = { x: b.b.x - b.a.x, y: b.b.y - b.a.y }
    const cr = Math.abs(va.x * vb.y - va.y * vb.x) / ((Math.hypot(va.x, va.y) * Math.hypot(vb.x, vb.y)) || 1)
    if (cr < 1e-3) c.kind = 'inline'
  }
  return out
}

export const withConnections = (doc: ProjectDoc): ProjectDoc => ({ ...doc, connections: deriveConnections(doc) })
