import type { Item, ProjectDoc, Vec2 } from '../types'
import { CATALOG_BY_ID } from '../furniture/catalog'
import { closestOnSegment, DEG, snapTo } from './geometry'

export interface Placed {
  x: number
  z: number
  rot: number
  magnet: boolean
}

/**
 * Posição final de um móvel: encosta a parte de trás na parede mais próxima (ímã) ou
 * encaixa na grade. `alt` desativa o ímã.
 */
export function snapItemPosition(doc: ProjectDoc, item: Item, x: number, z: number, alt = false): Placed {
  const cat = CATALOG_BY_ID[item.catalogId]
  const s = doc.settings
  const wantMagnet = s.wallMagnet && !alt && !!cat?.wallBack
  if (wantMagnet && cat?.corner) {
    const hit = snapCorner(doc, item, x, z, cat.corner)
    if (hit) return hit
  }
  if (wantMagnet) {
    let best: { cx: number; cz: number; nx: number; nz: number; t: number } | null = null
    let bestGap = 0.22
    for (const w of Object.values(doc.walls)) {
      const c = closestOnSegment({ x, y: z }, w.a, w.b)
      const gap = c.dist - w.thickness / 2 - item.d / 2
      if (gap < bestGap && gap > -0.2) {
        const nx = (x - c.point.x) / (c.dist || 1)
        const nz = (z - c.point.y) / (c.dist || 1)
        best = { cx: c.point.x, cz: c.point.y, nx, nz, t: w.thickness }
        bestGap = gap
      }
    }
    if (best) {
      // mantém a posição ao longo da parede, encosta o fundo e vira a frente para o ambiente
      const off = best.t / 2 + item.d / 2 + 0.002
      return {
        x: best.cx + best.nx * off,
        z: best.cz + best.nz * off,
        rot: ((Math.round(Math.atan2(best.nx, best.nz) / DEG) % 360) + 360) % 360,
        magnet: true,
      }
    }
  }
  const step = s.snap ? s.gridSize : 0
  return { x: snapTo(x, step), z: snapTo(z, step), rot: item.rot, magnet: false }
}

/** Móvel em L: procura duas paredes em esquadro e encaixa o fundo numa e a lateral na outra. */
function snapCorner(doc: ProjectDoc, item: Item, x: number, z: number, side: 'left' | 'right'): Placed | null {
  const walls = Object.values(doc.walls)
  let best: Placed | null = null
  let bestScore = Infinity
  for (const back of walls) {
    const c = closestOnSegment({ x, y: z }, back.a, back.b)
    const gap = c.dist - back.thickness / 2 - item.d / 2
    if (Math.abs(gap) > 0.45 || c.dist < 1e-6) continue
    const nx = (x - c.point.x) / c.dist
    const nz = (z - c.point.y) / c.dist
    const rot = Math.atan2(nx, nz)
    // direção (no mundo) da perna lateral: −X local à esquerda, +X local à direita
    const k = side === 'left' ? -1 : 1
    const ux = k * Math.cos(rot)
    const uz = -k * Math.sin(rot)
    const bx = x - nx * (gap - 0.002)
    const bz = z - nz * (gap - 0.002)
    for (const lat of walls) {
      if (lat === back) continue
      const s = closestOnSegment({ x: bx, y: bz }, lat.a, lat.b)
      if (s.dist < 1e-6) continue
      // a parede lateral precisa estar do lado certo e em esquadro
      if (((s.point.x - bx) * ux + (s.point.y - bz) * uz) / s.dist < 0.9) continue
      const g2 = s.dist - lat.thickness / 2 - item.w / 2
      if (Math.abs(g2) > 0.45) continue
      const score = Math.abs(gap) + Math.abs(g2)
      if (score < bestScore) {
        bestScore = score
        best = { x: bx + ux * (g2 - 0.002), z: bz + uz * (g2 - 0.002), rot: ((Math.round(rot / DEG) % 360) + 360) % 360, magnet: true }
      }
    }
  }
  return best
}

/** Retângulos locais (x0, z0, x1, z1) realmente ocupados; um móvel em L ocupa dois. */
function localRects(it: Item): [number, number, number, number][] {
  const cat = CATALOG_BY_ID[it.catalogId]
  const hw = it.w / 2
  const hd = it.d / 2
  if (!cat?.corner) return [[-hw, -hd, hw, hd]]
  const a = Math.min(Number(cat.opts?.arm ?? 0.6), it.w - 0.2, it.d - 0.2)
  const k = cat.corner === 'left' ? 1 : -1
  const mx = (v: number) => v * k
  const rect = (x0: number, z0: number, x1: number, z1: number): [number, number, number, number] => [Math.min(mx(x0), mx(x1)), z0, Math.max(mx(x0), mx(x1)), z1]
  return [rect(-hw, -hd, hw, -hd + a), rect(-hw, -hd + a, -hw + a, hd)]
}

const toWorld = (it: Item, pts: number[][]): Vec2[] => {
  const c = Math.cos(it.rot * DEG)
  const sn = Math.sin(it.rot * DEG)
  return pts.map(([px, pz]) => ({ x: it.x + px * c + pz * sn, y: it.z - px * sn + pz * c }))
}

export const itemFootprints = (it: Item): Vec2[][] =>
  localRects(it).map(([x0, z0, x1, z1]) => toWorld(it, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]))

/** Contorno para desenhar/clicar na planta. */
export function itemOutline(it: Item): Vec2[] {
  const cat = CATALOG_BY_ID[it.catalogId]
  if (!cat?.corner) return itemCorners(it)
  const [[, z0, , zm], [, , , z1]] = localRects(it)
  const k = cat.corner === 'left' ? 1 : -1
  const hw = it.w / 2
  const a = Math.min(Number(cat.opts?.arm ?? 0.6), it.w - 0.2, it.d - 0.2)
  return toWorld(it, [[-hw, z0], [hw, z0], [hw, zm], [-hw + a, zm], [-hw + a, z1], [-hw, z1]].map(([x, z]) => [x * k, z]))
}

export const itemCorners = (it: Item): Vec2[] => {
  const c = Math.cos(it.rot * DEG)
  const sn = Math.sin(it.rot * DEG)
  const hw = it.w / 2
  const hd = it.d / 2
  // rotação em torno de Y do Three.js: (x,z) -> (x*cos + z*sin, -x*sin + z*cos)
  return [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ].map(([px, pz]) => ({ x: it.x + px * c + pz * sn, y: it.z - px * sn + pz * c }))
}
