import type { ProjectDoc, Room, Vec2, Wall } from '../types'
import { makeRoom } from '../store/defaults'
import { detectFaces, type Face } from './planar'
import { pointInPoly, polyArea, polyBBox, roomPoly } from './poly'
import { round } from './geometry'

const STEP = 0.1

/** Paredes + divisões de piso (linhas sem espessura) como contornos de ambientes. */
export function roomFaces(doc: ProjectDoc): Face[] {
  const lines = Object.values(doc.dividers ?? {}).map((v) => ({ ...v, thickness: 0 }) as unknown as Wall)
  return detectFaces([...Object.values(doc.walls), ...lines]).filter((f) => f.area >= 0.5)
}

/** área aproximada da interseção, por amostragem */
export function overlapInside(face: Vec2[], room: Vec2[]): number {
  const b = polyBBox(face)
  let n = 0
  for (let x = b.minX + STEP / 2; x < b.minX + b.w; x += STEP)
    for (let y = b.minY + STEP / 2; y < b.minY + b.d; y += STEP) if (pointInPoly({ x, y }, face) && pointInPoly({ x, y }, room)) n++
  return n * STEP * STEP
}

export function withGeometry(room: Room, f: Face): Room {
  const bb = polyBBox(f.interior)
  const rect = f.interior.length === 4 && f.interior.every((p, i) => {
    const q = f.interior[(i + 1) % 4]
    return Math.abs(p.x - q.x) < 1e-3 || Math.abs(p.y - q.y) < 1e-3
  })
  const out: Room = { ...room, x: round(bb.minX), y: round(bb.minY), w: round(bb.w), d: round(bb.d) }
  if (rect) delete out.poly
  else out.poly = f.interior.map((p) => ({ x: round(p.x), y: round(p.y) }))
  return out
}

const sameShape = (a: Room, b: Room) => Math.abs(polyArea(roomPoly(a)) - polyArea(roomPoly(b))) < 0.01 && Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01

/**
 * Mantém um ambiente (com piso próprio) por espaço fechado. Ambiente cortado por uma parede é dividido;
 * o maior pedaço fica com o nome e os novos herdam o piso. Espaços com vários ambientes não são mexidos.
 */
export function reconcileRooms(doc: ProjectDoc): ProjectDoc {
  const faces = roomFaces(doc)
  if (!faces.length) return doc
  const list = Object.values(doc.rooms)
  const covers = faces.map((f) => list.map((r) => ({ r, a: overlapInside(f.interior, roomPoly(r)) })).filter((c) => c.a >= f.area * 0.5))
  const rooms = { ...doc.rooms }
  let changed = false
  const owned = new Map<string, number[]>() // ambiente → faces em que é o único
  covers.forEach((c, i) => {
    if (c.length === 1) owned.set(c[0].r.id, [...(owned.get(c[0].r.id) ?? []), i])
  })
  const pending = new Set<number>(covers.map((c, i) => (c.length ? -1 : i)).filter((i) => i >= 0))
  for (const [id, idx] of owned) {
    idx.sort((a, b) => faces[b].area - faces[a].area)
    const f = faces[idx[0]]
    const next = withGeometry(rooms[id], f)
    // outro ambiente inteiro dentro do mesmo espaço (ex.: cozinha americana do exemplo): não sobrepor
    const shared = list.some((r) => r.id !== id && overlapInside(f.interior, roomPoly(r)) > polyArea(roomPoly(r)) * 0.9)
    if (!shared && !sameShape(next, rooms[id])) {
      rooms[id] = next
      changed = true
    }
    for (const i of idx.slice(1)) pending.add(i)
  }
  let n = list.length
  for (const i of pending) {
    const src = list.map((r) => ({ r, a: overlapInside(faces[i].interior, roomPoly(r)) })).sort((a, b) => b.a - a.a)[0]
    const names = new Set(Object.values(rooms).map((r) => r.name))
    let name = `Ambiente ${++n}`
    while (names.has(name)) name = `Ambiente ${++n}`
    const fresh = makeRoom(name, 'outro', 0, 0, 1, 1, doc.settings.wallHeight)
    if (src && src.a > 0.3) Object.assign(fresh, { floor: { ...src.r.floor }, ceiling: { ...src.r.ceiling }, ceilingHeight: src.r.ceilingHeight })
    rooms[fresh.id] = withGeometry(fresh, faces[i])
    changed = true
  }
  return changed ? { ...doc, rooms } : doc
}
