import type { ProjectDoc, RoomType, Wall } from '../types'
import { makeOpening, makeWall, newDoc, ROOM_TYPES } from '../store/defaults'
import { reconcileRooms } from '../utils/reconcile'
import { fitOpening, openingsOfWall, round, wallLength } from '../utils/geometry'
import { pointInPoly, roomPoly } from '../utils/poly'
import type { Detection, PxOpening, PxWall } from './detect'

export interface PxRoomLabel {
  name: string
  type: RoomType
  x: number
  y: number
}

/** distância do ponto ao eixo da parede e posição (px) ao longo dele */
export function project(w: PxWall, x: number, y: number) {
  const dx = w.x2 - w.x1
  const dy = w.y2 - w.y1
  const L = Math.hypot(dx, dy) || 1
  const along = Math.max(0, Math.min(L, ((x - w.x1) * dx + (y - w.y1) * dy) / L))
  return { along, len: L, dist: Math.hypot(x - (w.x1 + (dx / L) * along), y - (w.y1 + (dy / L) * along)) }
}

export function nearestWall(walls: PxWall[], x: number, y: number) {
  let best = -1
  let bd = Infinity
  walls.forEach((w, i) => {
    const d = project(w, x, y).dist
    if (d < bd) { bd = d; best = i }
  })
  return { index: best, dist: bd }
}

/** Estimativa de escala (metros por pixel) quando o usuário ainda não mediu nada. */
export function guessScale(det: Detection): number {
  const med = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1]
  const doors = det.openings.filter((o) => o.type === 'door').map((o) => o.w)
  if (doors.length) return 0.8 / med(doors)
  if (det.walls.length) return 0.15 / med(det.walls.map((w) => w.t))
  return 0.01
}

function doorStyle(width: number) {
  if (width >= 1.8) return 'door-balcony'
  if (width >= 1.3) return 'door-double'
  if (width >= 0.86) return 'door-90'
  if (width >= 0.74) return 'door-80'
  return 'door-70'
}

/** Converte o que foi lido (pixels) em um projeto 3D (metros). */
export function buildDoc(name: string, walls: PxWall[], openings: PxOpening[], mpp: number, labels: PxRoomLabel[] = []): ProjectDoc {
  const doc = newDoc(name)
  if (!walls.length) return doc
  const xs = walls.flatMap((w) => [w.x1, w.x2])
  const ys = walls.flatMap((w) => [w.y1, w.y2])
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  const X = (v: number) => round((v - cx) * mpp)
  const Y = (v: number) => round((v - cy) * mpp)
  const ids: (string | null)[] = walls.map((p) => {
    const t = Math.round(Math.max(0.07, Math.min(0.3, p.t * mpp)) * 200) / 200
    const edge = (Math.abs(p.y1 - p.y2) < 1 && (Math.abs(p.y1 - minY) < p.t || Math.abs(p.y1 - maxY) < p.t)) || (Math.abs(p.x1 - p.x2) < 1 && (Math.abs(p.x1 - minX) < p.t || Math.abs(p.x1 - maxX) < p.t))
    const w: Wall = makeWall(doc.settings, { x: X(p.x1), y: Y(p.y1) }, { x: X(p.x2), y: Y(p.y2) }, edge ? 'external' : 'internal', { thickness: t })
    if (wallLength(w) < 0.1) return null
    doc.walls[w.id] = w
    return w.id
  })
  for (const o of openings) {
    const { index, dist } = nearestWall(walls, o.x, o.y)
    const id = ids[index]
    if (index < 0 || !id || dist > walls[index].t * 1.5) continue
    const wall = doc.walls[id]
    const L = wallLength(wall)
    const width = round(Math.min(o.w * mpp, L - 0.12))
    if (width < 0.4) continue
    const style = o.type === 'door' ? doorStyle(width) : width >= 1.6 ? 'win-200' : width <= 0.75 ? 'win-tilt' : 'win-120'
    const fit = fitOpening(wall, (project(walls[index], o.x, o.y).along / project(walls[index], o.x, o.y).len) * L, width, openingsOfWall(doc.openings, id))
    if (!fit.ok) continue
    const op = makeOpening(style, id, round(fit.offset), doc.settings)
    op.width = width
    doc.openings[op.id] = op
  }
  const out = reconcileRooms(doc)
  for (const l of labels) {
    const p = { x: (l.x - cx) * mpp, y: (l.y - cy) * mpp }
    const r = Object.values(out.rooms).find((q) => pointInPoly(p, roomPoly(q)))
    if (r) out.rooms[r.id] = { ...r, name: l.name, type: l.type, floor: { id: ROOM_TYPES[l.type].floor } }
  }
  return out
}
