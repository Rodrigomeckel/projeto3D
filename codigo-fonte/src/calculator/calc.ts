import type { ProjectDoc, Room } from '../types'
import { getMaterialDef } from '../materials/library'
import { ROOM_TYPES } from '../store/defaults'
import { bounds, closestOnSegment, roomArea, roomPerimeter, wallLength } from '../utils/geometry'
import { pointInPoly, roomPoly } from '../utils/poly'

export interface RoomCalc {
  id: string
  name: string
  type: string
  area: number
  perimeter: number
  wallGross: number
  openings: number
  wallNet: number
  cladding: number
  paintWall: number
  ceiling: number
  floorMat: string
  floorCategory: string
}

export interface CalcResult {
  rooms: RoomCalc[]
  usefulArea: number
  builtArea: number
  wallAreaNet: number
  floorArea: number
  floorByCategory: Record<string, number>
  tileArea: number
  tileAreaWithLoss: number
  tilePieces: number
  tileBoxes: number
  claddingArea: number
  claddingWithLoss: number
  paintArea: number
  paintLiters: number
  facadeArea: number
  costs: { floor: number; cladding: number; paint: number; labour: number; total: number }
  warnings: string[]
}

const WET = new Set(['banheiro', 'lavanderia', 'cozinha'])

function bordering(doc: ProjectDoc, r: Room) {
  let sum = 0
  for (const o of Object.values(doc.openings)) {
    const w = doc.walls[o.wallId]
    if (!w) continue
    const cx = w.a.x + ((w.b.x - w.a.x) * o.offset) / (Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1)
    const cy = w.a.y + ((w.b.y - w.a.y) * o.offset) / (Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1)
    const t = w.thickness / 2 + 0.04
    const poly = roomPoly(r)
    let dEdge = Infinity
    for (let i = 0; i < poly.length; i++) dEdge = Math.min(dEdge, closestOnSegment({ x: cx, y: cy }, poly[i], poly[(i + 1) % poly.length]).dist)
    const inside = pointInPoly({ x: cx, y: cy }, poly)
    const inOuter = inside || dEdge <= t
    const inInner = inside && dEdge > 0.01
    if (inOuter && !inInner) sum += o.width * o.height
  }
  return sum
}

export function computeCalc(doc: ProjectDoc): CalcResult {
  const c = doc.calc
  const warnings: string[] = []
  const rooms: RoomCalc[] = Object.values(doc.rooms).map((r) => {
    const area = roomArea(r)
    const perim = roomPerimeter(r)
    const gross = perim * r.ceilingHeight
    const op = bordering(doc, r)
    const net = Math.max(0, gross - op)
    const wet = WET.has(r.type)
    const clH = Math.min(c.claddingHeightWet, r.ceilingHeight)
    // abertura na faixa revestida: aproximação — desconta aberturas proporcionalmente à faixa
    const clad = wet ? Math.max(0, perim * clH - op * Math.min(1, clH / Math.max(r.ceilingHeight, 0.1))) : 0
    const def = getMaterialDef(r.floor.id)
    return {
      id: r.id,
      name: r.name,
      type: ROOM_TYPES[r.type].label,
      area,
      perimeter: perim,
      wallGross: gross,
      openings: op,
      wallNet: net,
      cladding: clad,
      paintWall: Math.max(0, net - clad),
      ceiling: getMaterialDef(r.ceiling.id).category === 'Pintura' ? area : 0,
      floorMat: def.name,
      floorCategory: def.category,
    }
  })
  const usefulArea = rooms.reduce((s, r) => s + r.area, 0)
  const wallAreaNet = rooms.reduce((s, r) => s + r.wallNet, 0)
  const floorByCategory: Record<string, number> = {}
  for (const r of rooms) floorByCategory[r.floorCategory] = (floorByCategory[r.floorCategory] ?? 0) + r.area
  const tileArea = rooms.filter((r) => r.floorCategory === 'Porcelanato').reduce((s, r) => s + r.area, 0)
  const loss = 1 + c.lossPct / 100
  const tileAreaWithLoss = tileArea * loss
  const pieceArea = Math.max(0.01, c.tileSize * c.tileSize)
  const tilePieces = Math.ceil(tileAreaWithLoss / pieceArea)
  const tileBoxes = Math.ceil(tilePieces / Math.max(1, c.tilesPerBox))
  const claddingArea = rooms.reduce((s, r) => s + r.cladding, 0)
  const claddingWithLoss = claddingArea * loss
  const paintInterior = rooms.reduce((s, r) => s + r.paintWall + r.ceiling, 0)
  // fachada: faces externas das paredes externas (perímetro externo × altura, descontando aberturas externas)
  let facadeArea = 0
  const ext = Object.values(doc.walls).filter((w) => w.kind === 'external')
  for (const w of ext) {
    const ops = Object.values(doc.openings)
      .filter((o) => o.wallId === w.id)
      .reduce((s, o) => s + o.width * o.height, 0)
    facadeArea += Math.max(0, wallLength(w) * w.height - ops)
  }
  const paintArea = paintInterior
  const paintLiters = (paintArea * c.coats) / Math.max(1, c.paintYield) * (1 + c.paintLossPct / 100)
  const pts = (ext.length ? ext : Object.values(doc.walls)).flatMap((w) => [w.a, w.b])
  const b = bounds(pts)
  const maxT = Math.max(0, ...Object.values(doc.walls).map((w) => w.thickness))
  const builtArea = pts.length ? (b.maxX - b.minX + maxT) * (b.maxY - b.minY + maxT) : 0
  const floorCost = usefulArea * loss * c.prices.floorM2
  const cladCost = claddingWithLoss * c.prices.claddingM2
  const paintCost = paintLiters * c.prices.paintLiter
  const labour = usefulArea * c.prices.labourM2
  if (!rooms.length) warnings.push('Nenhum ambiente criado. Use a ferramenta "Ambiente" na planta para obter áreas por cômodo.')
  if (!doc.walls || !Object.keys(doc.walls).length) warnings.push('Não há paredes no projeto.')
  return {
    rooms,
    usefulArea,
    builtArea,
    wallAreaNet,
    floorArea: usefulArea,
    floorByCategory,
    tileArea,
    tileAreaWithLoss,
    tilePieces,
    tileBoxes,
    claddingArea,
    claddingWithLoss,
    paintArea,
    paintLiters,
    facadeArea,
    costs: { floor: floorCost, cladding: cladCost, paint: paintCost, labour, total: floorCost + cladCost + paintCost + labour },
    warnings,
  }
}
