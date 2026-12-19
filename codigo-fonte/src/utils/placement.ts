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
