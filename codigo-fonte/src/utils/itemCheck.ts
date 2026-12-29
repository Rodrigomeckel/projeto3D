// Verificação de posicionamento de móveis: paredes, sobreposição, limites, portas, janelas, flutuação.
import type { Item, Opening, ProjectDoc, Vec2, Wall } from '../types'
import { CATALOG_BY_ID } from '../furniture/catalog'
import { itemFootprints } from './placement'
import { pointInPoly, roomPoly } from './poly'
import { fmtLen } from './units'

export interface ItemIssue {
  level: 'error' | 'warn'
  code: 'wall' | 'overlap' | 'outside' | 'door' | 'window' | 'float' | 'floor'
  text: string
  ids: string[]
}

type Poly = Vec2[]

/** Interseção de dois polígonos convexos (SAT); `tol` exige penetração mínima. */
export function convexOverlap(a: Poly, b: Poly, tol = 0): boolean {
  for (const P of [a, b]) {
    for (let i = 0; i < P.length; i++) {
      const p = P[i]
      const q = P[(i + 1) % P.length]
      const nx = q.y - p.y
      const ny = p.x - q.x
      const L = Math.hypot(nx, ny) || 1
      let minA = Infinity
      let maxA = -Infinity
      let minB = Infinity
      let maxB = -Infinity
      for (const v of a) {
        const d = (v.x * nx + v.y * ny) / L
        minA = Math.min(minA, d)
        maxA = Math.max(maxA, d)
      }
      for (const v of b) {
        const d = (v.x * nx + v.y * ny) / L
        minB = Math.min(minB, d)
        maxB = Math.max(maxB, d)
      }
      if (maxA - minB <= tol || maxB - minA <= tol) return false
    }
  }
  return true
}

/** Há sobreposição entre alguma parte do móvel e o polígono? */
const hits = (parts: Poly[], b: Poly, tol: number) => parts.some((p) => convexOverlap(p, b, tol))

const wallRect = (w: Wall, shrink = 0): Poly => {
  const dx = w.b.x - w.a.x
  const dy = w.b.y - w.a.y
  const L = Math.hypot(dx, dy) || 1
  const nx = (-dy / L) * Math.max(0.005, w.thickness / 2 - shrink)
  const ny = (dx / L) * Math.max(0.005, w.thickness / 2 - shrink)
  return [
    { x: w.a.x + nx, y: w.a.y + ny },
    { x: w.b.x + nx, y: w.b.y + ny },
    { x: w.b.x - nx, y: w.b.y - ny },
    { x: w.a.x - nx, y: w.a.y - ny },
  ]
}

/** Zona livre à frente de uma abertura (largura da abertura × profundidade). */
function openingZone(o: Opening, w: Wall, depth: number): Poly {
  const dx = w.b.x - w.a.x
  const dy = w.b.y - w.a.y
  const L = Math.hypot(dx, dy) || 1
  const ux = dx / L
  const uy = dy / L
  const cx = w.a.x + ux * o.offset
  const cy = w.a.y + uy * o.offset
  const hw = o.width / 2
  const nx = -uy
  const ny = ux
  const p = (a: number, b: number) => ({ x: cx + ux * a + nx * b, y: cy + uy * a + ny * b })
  return [p(-hw, -depth), p(hw, -depth), p(hw, depth), p(-hw, depth)]
}

const isRugLike = (it: Item) => {
  const c = CATALOG_BY_ID[it.catalogId]
  return !!c?.free && it.h < 0.06
}
const isWallMounted = (it: Item) => {
  const c = CATALOG_BY_ID[it.catalogId]
  return it.elev > 0.3 && (c?.category === 'iluminacao' || c?.sub === 'Quadros' || c?.sub === 'Espelhos' || c?.sub === 'Armários' || c?.sub === 'Painéis de TV' || c?.sub === 'Cortinas' || c?.wallBack || (c?.elev ?? 0) > 0.3)
}

export function checkItem(doc: ProjectDoc, it: Item): ItemIssue[] {
  const out: ItemIssue[] = []
  const name = it.name
  const poly = itemFootprints(it)
  const top = it.elev + it.h
  const walls = Object.values(doc.walls)
  const cat = CATALOG_BY_ID[it.catalogId]

  if (it.elev < -0.005) out.push({ level: 'error', code: 'floor', text: `${name}: atravessando o piso (altura ${fmtLen(it.elev, 3)}).`, ids: [it.id] })

  // paredes
  for (const w of walls) {
    if (it.elev >= w.height - 0.02) continue
    if (hits(poly, wallRect(w, 0.0), 0.025)) {
      out.push({ level: 'warn', code: 'wall', text: `${name}: atravessa uma parede.`, ids: [it.id, w.id] })
      break
    }
  }

  // sobreposição com outros móveis
  if (!isRugLike(it)) {
    for (const o of Object.values(doc.items)) {
      if (o.id === it.id || isRugLike(o)) continue
      if (it.elev >= o.elev + o.h - 0.03 || o.elev >= top - 0.03) continue // um sobre o outro
      if (itemFootprints(o).some((q) => hits(poly, q, 0.02))) {
        out.push({ level: 'warn', code: 'overlap', text: `${name} está sobreposto a ${o.name}.`, ids: [it.id, o.id] })
      }
    }
  }

  // fora dos ambientes
  const rooms = Object.values(doc.rooms)
  if (rooms.length) {
    const inside = rooms.some((r) => {
      const rp = roomPoly(r)
      return pointInPoly({ x: it.x, y: it.z }, rp)
    })
    const nearWall = walls.some((w) => hits(poly, wallRect(w, 0), 0))
    if (!inside && !nearWall && !(cat?.category === 'decoracao' && cat.sub === 'Pisos')) out.push({ level: 'warn', code: 'outside', text: `${name}: fora dos limites dos ambientes.`, ids: [it.id] })
  }

  // portas e janelas
  if (!isRugLike(it)) {
    for (const o of Object.values(doc.openings)) {
      const w = doc.walls[o.wallId]
      if (!w) continue
      if (o.type === 'door') {
        if (it.elev > o.height) continue
        const zone = openingZone(o, w, o.width * 0.9 + w.thickness / 2)
        if (hits(poly, zone, 0.03)) out.push({ level: 'warn', code: 'door', text: `${name}: bloqueia a ${o.name || 'porta'}.`, ids: [it.id, o.id] })
      } else {
        const sill = o.sill
        const winTop = o.sill + o.height
        if (top <= sill + 0.02 || it.elev >= winTop) continue
        const zone = openingZone(o, w, w.thickness / 2 + 0.3)
        if (hits(poly, zone, 0.02)) out.push({ level: 'warn', code: 'window', text: `${name}: bloqueia a ${o.name || 'janela'}.`, ids: [it.id, o.id] })
      }
    }
  }

  // flutuando
  if (it.elev > 0.03) {
    const defaultElev = cat?.elev ?? 0
    const supported = Object.values(doc.items).some((o) => o.id !== it.id && Math.abs(o.elev + o.h - it.elev) < 0.05 && itemFootprints(o).some((q) => hits(poly, q, 0)))
    const wallClose = walls.some((w) => hits(poly, wallRect(w, -0.12), 0))
    const intended = Math.abs(it.elev - defaultElev) < 0.02 && defaultElev > 0.03
    if (!supported && !(isWallMounted(it) && wallClose) && !(intended && (wallClose || cat?.category === 'iluminacao'))) {
      if (!(intended && cat?.sub === 'Eletrodomésticos') && !(intended && cat?.sub === 'Escrivaninhas'))
        out.push({ level: 'warn', code: 'float', text: `${name}: flutuando a ${fmtLen(it.elev)} do piso, sem apoio.`, ids: [it.id] })
    }
  }
  return out
}

export function checkAllItems(doc: ProjectDoc): ItemIssue[] {
  const seen = new Set<string>()
  const out: ItemIssue[] = []
  for (const it of Object.values(doc.items)) {
    for (const i of checkItem(doc, it)) {
      const key = i.code + [...i.ids].sort().join('|')
      if (seen.has(key)) continue
      seen.add(key)
      out.push(i)
    }
  }
  return out
}
