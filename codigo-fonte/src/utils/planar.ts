import type { Vec2, Wall } from '../types'
import { cleanPoly, offsetPoly, orient, pointInPoly, polyArea, polyCentroid, signedArea } from './poly'

// Detecção de ambientes fechados: monta o grafo planar das paredes (eixos), divide nos cruzamentos
// e T-junções e percorre as faces. Cada face vira o polígono de área LIVRE (recuado pela
// meia-espessura de cada parede que a fecha).
export interface Face {
  /** polígono do eixo das paredes (anti-horário) */
  axis: Vec2[]
  /** polígono da área livre */
  interior: Vec2[]
  wallIds: string[]
  area: number
  centroid: Vec2
}

const TOL = 0.02
const d2 = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y)

function segIntersect(p: Vec2, p2: Vec2, q: Vec2, q2: Vec2): { t: number; u: number } | null {
  const r = { x: p2.x - p.x, y: p2.y - p.y }
  const s = { x: q2.x - q.x, y: q2.y - q.y }
  const den = r.x * s.y - r.y * s.x
  if (Math.abs(den) < 1e-9) return null
  const t = ((q.x - p.x) * s.y - (q.y - p.y) * s.x) / den
  const u = ((q.x - p.x) * r.y - (q.y - p.y) * r.x) / den
  return { t, u }
}

export function detectFaces(walls: Wall[]): Face[] {
  // 1. pontos de divisão em cada parede
  const splits = new Map<string, number[]>()
  for (const w of walls) splits.set(w.id, [0, 1])
  for (let i = 0; i < walls.length; i++) {
    for (let j = 0; j < walls.length; j++) {
      if (i === j) continue
      const A = walls[i]
      const B = walls[j]
      const LA = d2(A.a, A.b)
      const LB = d2(B.a, B.b)
      if (LA < TOL || LB < TOL) continue
      const hit = segIntersect(A.a, A.b, B.a, B.b)
      const tolA = TOL / LA
      const tolB = TOL / LB
      if (hit) {
        if (hit.t > -tolA && hit.t < 1 + tolA && hit.u > -tolB && hit.u < 1 + tolB) splits.get(A.id)!.push(Math.min(1, Math.max(0, hit.t)))
      } else {
        // colineares: pontas de B sobre A dividem A
        for (const q of [B.a, B.b]) {
          const ab = { x: A.b.x - A.a.x, y: A.b.y - A.a.y }
          const t = ((q.x - A.a.x) * ab.x + (q.y - A.a.y) * ab.y) / (LA * LA)
          const px = A.a.x + ab.x * t
          const py = A.a.y + ab.y * t
          if (t > 0 && t < 1 && Math.hypot(q.x - px, q.y - py) < TOL) splits.get(A.id)!.push(t)
        }
      }
    }
  }
  // 2. nós e arestas
  const nodes: Vec2[] = []
  const nodeOf = (p: Vec2) => {
    for (let i = 0; i < nodes.length; i++) if (d2(nodes[i], p) < TOL) return i
    nodes.push({ ...p })
    return nodes.length - 1
  }
  interface Edge {
    u: number
    v: number
    wall: string
  }
  const edges: Edge[] = []
  const seen = new Set<string>()
  for (const w of walls) {
    const ts = [...new Set(splits.get(w.id)!.map((t) => Math.round(t * 1e5) / 1e5))].sort((a, b) => a - b)
    for (let k = 0; k + 1 < ts.length; k++) {
      const pa = { x: w.a.x + (w.b.x - w.a.x) * ts[k], y: w.a.y + (w.b.y - w.a.y) * ts[k] }
      const pb = { x: w.a.x + (w.b.x - w.a.x) * ts[k + 1], y: w.a.y + (w.b.y - w.a.y) * ts[k + 1] }
      if (d2(pa, pb) < TOL) continue
      const u = nodeOf(pa)
      const v = nodeOf(pb)
      if (u === v) continue
      const key = u < v ? `${u}-${v}` : `${v}-${u}`
      if (seen.has(key)) continue
      seen.add(key)
      edges.push({ u, v, wall: w.id })
    }
  }
  // 3. meias-arestas ordenadas por ângulo em cada nó
  interface HE {
    from: number
    to: number
    wall: string
    ang: number
    twin: number
    used: boolean
  }
  const hes: HE[] = []
  for (const e of edges) {
    const a = nodes[e.u]
    const b = nodes[e.v]
    const i = hes.length
    hes.push({ from: e.u, to: e.v, wall: e.wall, ang: Math.atan2(b.y - a.y, b.x - a.x), twin: i + 1, used: false })
    hes.push({ from: e.v, to: e.u, wall: e.wall, ang: Math.atan2(a.y - b.y, a.x - b.x), twin: i, used: false })
  }
  const out: number[][] = nodes.map(() => [])
  hes.forEach((h, i) => out[h.from].push(i))
  for (const list of out) list.sort((a, b) => hes[a].ang - hes[b].ang)
  const next = (i: number) => {
    const t = hes[hes[i].twin]
    const list = out[t.from]
    const idx = list.indexOf(hes[i].twin)
    return list[(idx - 1 + list.length) % list.length] // vizinho no sentido horário
  }
  // 4. faces
  const faces: Face[] = []
  const wallMap = new Map(walls.map((w) => [w.id, w]))
  for (let s = 0; s < hes.length; s++) {
    if (hes[s].used) continue
    const loop: number[] = []
    let cur = s
    let guard = 0
    while (!hes[cur].used && guard++ < 5000) {
      hes[cur].used = true
      loop.push(cur)
      cur = next(cur)
      if (cur === s) break
    }
    if (cur !== s || loop.length < 3) continue
    // retira "espinhos" (paredes soltas percorridas nos dois sentidos)
    let l = loop
    let changed = true
    while (changed && l.length >= 3) {
      changed = false
      for (let i = 0; i < l.length; i++) {
        const a = l[i]
        const b = l[(i + 1) % l.length]
        if (hes[a].twin === b) {
          l = l.filter((_, k) => k !== i && k !== (i + 1) % l.length)
          changed = true
          break
        }
      }
    }
    if (l.length < 3) continue
    const axis = l.map((i) => nodes[hes[i].from])
    if (signedArea(axis) <= 1e-6) continue // face externa (horária)
    const ids = l.map((i) => hes[i].wall)
    // junta arestas colineares da mesma parede
    const pts: Vec2[] = []
    const wids: string[] = []
    for (let i = 0; i < axis.length; i++) {
      const prev = (i + axis.length - 1) % axis.length
      if (ids[prev] === ids[i]) continue
      pts.push(axis[i])
      wids.push(ids[i])
    }
    if (pts.length < 3) continue
    const poly = orient(pts)
    const thick = wids.map((id) => (wallMap.get(id)?.thickness ?? 0.1) / 2)
    const interior = cleanPoly(offsetPoly(poly, thick), 1e-3)
    if (interior.length < 3 || signedArea(interior) <= 0.01) continue
    faces.push({ axis: poly, interior, wallIds: [...new Set(wids)], area: polyArea(interior), centroid: polyCentroid(interior) })
  }
  return faces.filter((f) => pointInPoly(f.centroid, f.interior) || f.area > 0.05)
}
