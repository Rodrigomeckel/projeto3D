import type { ProjectDoc } from '../types'
import { roomArea } from '../utils/geometry'
import { pointInPoly, roomPoly } from '../utils/poly'
import type { PxWall } from './detect'

/** área (m²) do ambiente do modelo onde está um ponto da imagem */
export function nearestRoomArea(doc: ProjectDoc, walls: PxWall[], mpp: number, p: { x: number; y: number }): number | null {
  if (!walls.length) return null
  const xs = walls.flatMap((w) => [w.x1, w.x2])
  const ys = walls.flatMap((w) => [w.y1, w.y2])
  const q = { x: (p.x - (Math.min(...xs) + Math.max(...xs)) / 2) * mpp, y: (p.y - (Math.min(...ys) + Math.max(...ys)) / 2) * mpp }
  const r = Object.values(doc.rooms).find((o) => pointInPoly(q, roomPoly(o)))
  return r ? roomArea(r) : null
}

/**
 * Retângulo (em pixels) entre o texto e as paredes mais próximas nas quatro direções.
 * Serve para calcular a escala quando o ambiente não ficou fechado na leitura.
 */
export function rayBox(walls: PxWall[], p: { x: number; y: number }): number | null {
  const d = [Infinity, Infinity, Infinity, Infinity]
  for (const w of walls) {
    const vertical = Math.abs(w.x2 - w.x1) < 1
    if (vertical && p.y >= Math.min(w.y1, w.y2) && p.y <= Math.max(w.y1, w.y2)) {
      const i = w.x1 < p.x ? 0 : 1
      d[i] = Math.min(d[i], Math.abs(w.x1 - p.x))
    } else if (!vertical && p.x >= Math.min(w.x1, w.x2) && p.x <= Math.max(w.x1, w.x2)) {
      const i = w.y1 < p.y ? 2 : 3
      d[i] = Math.min(d[i], Math.abs(w.y1 - p.y))
    }
  }
  return d.every(Number.isFinite) ? (d[0] + d[1]) * (d[2] + d[3]) : null
}
