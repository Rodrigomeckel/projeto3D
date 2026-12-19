import type { Room, Vec2, Wall } from '../types'

// Geometria de polígonos (metros). Sem dependências do restante do projeto, para ser testável isoladamente.
const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y)

/** Área com sinal (fórmula do cadarço): positiva quando o polígono é anti-horário no sistema matemático (x→, y↑). */
export function signedArea(p: Vec2[]): number {
  let a = 0
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j].x * p[i].y - p[i].x * p[j].y
  return a / 2
}
export const polyArea = (p: Vec2[]) => Math.abs(signedArea(p))
export function polyPerimeter(p: Vec2[]): number {
  let s = 0
  for (let i = 0; i < p.length; i++) s += dist(p[i], p[(i + 1) % p.length])
  return s
}
export function polyCentroid(p: Vec2[]): Vec2 {
  const A = signedArea(p)
  if (Math.abs(A) < 1e-9) return { x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length }
  let cx = 0
  let cy = 0
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const f = p[j].x * p[i].y - p[i].x * p[j].y
    cx += (p[j].x + p[i].x) * f
    cy += (p[j].y + p[i].y) * f
  }
  return { x: cx / (6 * A), y: cy / (6 * A) }
}
export function polyBBox(p: Vec2[]) {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const q of p) {
    minX = Math.min(minX, q.x)
    minY = Math.min(minY, q.y)
    maxX = Math.max(maxX, q.x)
    maxY = Math.max(maxY, q.y)
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, d: maxY - minY }
}
export function pointInPoly(pt: Vec2, poly: Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}
/** Garante orientação com área positiva (interior à esquerda de cada aresta). */
export const orient = (p: Vec2[]): Vec2[] => (signedArea(p) < 0 ? [...p].reverse() : p)

/** Remove vértices repetidos ou colineares. */
export function cleanPoly(p: Vec2[], tol = 1e-4): Vec2[] {
  let out = p.filter((q, i) => dist(q, p[(i + 1) % p.length]) > tol)
  let changed = true
  while (changed && out.length > 3) {
    changed = false
    for (let i = 0; i < out.length; i++) {
      const a = out[(i + out.length - 1) % out.length]
      const b = out[i]
      const c = out[(i + 1) % out.length]
      const cr = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
      if (Math.abs(cr) < tol * Math.max(1, dist(a, b) + dist(b, c))) {
        out = out.filter((_, k) => k !== i)
        changed = true
        break
      }
    }
  }
  return out
}

/**
 * Desloca cada aresta para DENTRO por d[i] (negativo = para fora) e recalcula os vértices
 * como interseção das arestas deslocadas. O polígono precisa estar orientado (área > 0).
 */
export function offsetPoly(poly: Vec2[], d: number[] | number): Vec2[] {
  const n = poly.length
  const dd = (i: number) => (typeof d === 'number' ? d : d[i])
  const lines = poly.map((p, i) => {
    const q = poly[(i + 1) % n]
    const L = dist(p, q) || 1
    const dir = { x: (q.x - p.x) / L, y: (q.y - p.y) / L }
    const nrm = { x: -dir.y, y: dir.x } // esquerda = interior
    return { p: { x: p.x + nrm.x * dd(i), y: p.y + nrm.y * dd(i) }, dir, nrm }
  })
  const out: Vec2[] = []
  for (let i = 0; i < n; i++) {
    const l0 = lines[(i + n - 1) % n]
    const l1 = lines[i]
    const den = l0.dir.x * l1.dir.y - l0.dir.y * l1.dir.x
    if (Math.abs(den) < 1e-6) {
      out.push({ x: poly[i].x + l1.nrm.x * dd(i), y: poly[i].y + l1.nrm.y * dd(i) })
      continue
    }
    const t = ((l1.p.x - l0.p.x) * l1.dir.y - (l1.p.y - l0.p.y) * l1.dir.x) / den
    const pt = { x: l0.p.x + l0.dir.x * t, y: l0.p.y + l0.dir.y * t }
    // limite de esquadro: evita pontas enormes em ângulos muito agudos
    const lim = 4 * Math.max(Math.abs(dd(i)), Math.abs(dd((i + n - 1) % n)), 0.01)
    if (dist(pt, poly[i]) > lim) out.push({ x: poly[i].x + (l0.nrm.x * dd((i + n - 1) % n) + l1.nrm.x * dd(i)) / 2, y: poly[i].y + (l0.nrm.y * dd((i + n - 1) % n) + l1.nrm.y * dd(i)) / 2 })
    else out.push(pt)
  }
  return out
}

export const roomPoly = (r: Room): Vec2[] =>
  r.poly && r.poly.length >= 3
    ? r.poly
    : [
        { x: r.x, y: r.y },
        { x: r.x + r.w, y: r.y },
        { x: r.x + r.w, y: r.y + r.d },
        { x: r.x, y: r.y + r.d },
      ]

/**
 * Polígono do piso de um ambiente de formato livre: cada aresta se prolonga até o eixo da parede
 * que a fecha (para não deixar vão sob as portas), como já faz o retângulo.
 */
export function roomFloorPoly(r: Room, walls: Wall[]): Vec2[] {
  const poly = orient(roomPoly(r))
  const n = poly.length
  const d = poly.map((p, i) => {
    const q = poly[(i + 1) % n]
    const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }
    const L = dist(p, q) || 1
    const dir = { x: (q.x - p.x) / L, y: (q.y - p.y) / L }
    let best = -0.0
    let bd = 0.04
    for (const w of walls) {
      const wl = dist(w.a, w.b) || 1
      const wd = { x: (w.b.x - w.a.x) / wl, y: (w.b.y - w.a.y) / wl }
      if (Math.abs(wd.x * dir.y - wd.y * dir.x) > 0.05) continue
      // distância perpendicular do ponto médio ao eixo (e deve estar dentro do trecho)
      const t = (mid.x - w.a.x) * wd.x + (mid.y - w.a.y) * wd.y
      if (t < -0.05 || t > wl + 0.05) continue
      const perp = Math.abs((mid.x - w.a.x) * wd.y - (mid.y - w.a.y) * wd.x)
      const e = Math.abs(perp - w.thickness / 2)
      if (e < bd) {
        bd = e
        best = -w.thickness / 2
      }
    }
    return best
  })
  return offsetPoly(poly, d)
}
