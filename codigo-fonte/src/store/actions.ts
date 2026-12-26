import type { Item, MatRef, Opening, ProjectDoc, Room, RoomType, Settings, Vec2, Wall, WallKind } from '../types'
import { CATALOG_BY_ID, OPENING_STYLE_BY_ID } from '../furniture/catalog'
import { closestOnSegment, dist, fitOpening, openingsOfWall, round, subtractCollinear, wallDir, wallLength, wallNormalA } from '../utils/geometry'
import { uid } from '../utils/id'
import { CUSTOM, customId, isCustom } from '../furniture/custom'
import { makeItem, makeOpening, makeRoom, makeWall, openingDefaults, ROOM_TYPES } from './defaults'
import { cleanPoly, offsetPoly, orient, pointInPoly, polyArea, polyBBox, polyCentroid, roomPoly } from '../utils/poly'
import { detectFaces } from '../utils/planar'
import { fmtLen } from '../utils/units'
import { entityKind, useStore } from './useStore'

const st = () => useStore.getState()
const mut = (fn: (d: ProjectDoc) => ProjectDoc, opts?: { key?: string; transient?: boolean }) => st().mutate(fn, opts)

// ------------------------------------------------------------------ paredes
export function addWalls(segments: Array<[Vec2, Vec2]>, kind: WallKind, opts?: { skipDedupe?: boolean; select?: boolean }): string[] {
  const created: string[] = []
  mut((d) => {
    const walls = { ...d.walls }
    for (const [a, b] of segments) {
      const parts = opts?.skipDedupe ? ([[a, b]] as Array<[Vec2, Vec2]>) : subtractCollinear(a, b, Object.values(walls))
      for (const [pa, pb] of parts) {
        const w = makeWall(d.settings, { x: round(pa.x), y: round(pa.y) }, { x: round(pb.x), y: round(pb.y) }, kind)
        walls[w.id] = w
        created.push(w.id)
      }
    }
    return { ...d, walls }
  })
  if (opts?.select && created.length) st().select(created)
  return created
}

function clampOpenings(d: ProjectDoc, wallIds: string[]): ProjectDoc {
  let openings = d.openings
  for (const wid of wallIds) {
    const w = d.walls[wid]
    if (!w) continue
    const L = wallLength(w)
    for (const o of openingsOfWall(openings, wid)) {
      const lo = o.width / 2 + 0.05
      const hi = L - o.width / 2 - 0.05
      if (hi < lo) {
        const { [o.id]: _removed, ...rest } = openings
        void _removed
        openings = rest
      } else if (o.offset < lo || o.offset > hi) {
        openings = { ...openings, [o.id]: { ...o, offset: Math.min(hi, Math.max(lo, o.offset)) } }
      }
    }
  }
  return openings === d.openings ? d : { ...d, openings }
}

/** Move uma ponta da parede; pontas de outras paredes que coincidem acompanham. */
export function moveWallEndpoint(
  wallId: string,
  end: 'a' | 'b',
  to: Vec2,
  opts?: { transient?: boolean; key?: string },
) {
  mut(
    (d) => {
      const w = d.walls[wallId]
      if (!w) return d
      const from = w[end]
      const walls = { ...d.walls }
      const touched: string[] = []
      for (const o of Object.values(d.walls)) {
        let nw = o
        if (dist(o.a, from) < 0.011) nw = { ...nw, a: { ...to } }
        if (dist(o.b, from) < 0.011) nw = { ...nw, b: { ...to } }
        if (nw !== o) {
          walls[o.id] = nw
          touched.push(o.id)
        }
      }
      return clampOpenings({ ...d, walls }, touched)
    },
    { transient: opts?.transient, key: opts?.key },
  )
}

export function setWallLength(wallId: string, newLen: number) {
  const d = st().doc
  const w = d.walls[wallId]
  if (!w || newLen < 0.05) return
  const dir = wallDir(w)
  moveWallEndpoint(wallId, 'b', { x: round(w.a.x + dir.x * newLen), y: round(w.a.y + dir.y * newLen) }, { key: `wlen-${wallId}` })
}

export function setWallThicknessKind(wallId: string, kind: WallKind) {
  mut((d) => {
    const w = d.walls[wallId]
    if (!w) return d
    return { ...d, walls: { ...d.walls, [wallId]: { ...w, kind, thickness: d.settings.thickness[kind] } } }
  })
}

// ------------------------------------------------------------------ ambientes
function nextRoomName(d: ProjectDoc, type: RoomType) {
  const base = ROOM_TYPES[type].label
  const n = Object.values(d.rooms).filter((r) => r.type === type).length
  return n === 0 ? base : `${base} ${n + 1}`
}

/** Cria um ambiente com a ÁREA LIVRE (x,y,w,d) e as paredes ao redor, sem duplicar paredes existentes. */
export function createRoom(rect: { x: number; y: number; w: number; d: number }, type: RoomType = 'outro', kind: WallKind = 'internal', name?: string): string | null {
  if (rect.w < 0.5 || rect.d < 0.5) {
    st().toast('O ambiente precisa ter pelo menos 50 cm em cada lado.', 'error')
    return null
  }
  let roomId: string | null = null
  mut((d) => {
    const t = d.settings.thickness[kind]
    const h = t / 2
    const { x, y, w, d: dd } = rect
    const walls = { ...d.walls }
    // arestas livres → centro da parede fica a h para fora; se já existe parede cuja FACE coincide, reutiliza
    const edges: Array<{ a: Vec2; b: Vec2; n: Vec2 }> = [
      { a: { x, y }, b: { x: x + w, y }, n: { x: 0, y: -1 } },
      { a: { x: x + w, y }, b: { x: x + w, y: y + dd }, n: { x: 1, y: 0 } },
      { a: { x: x + w, y: y + dd }, b: { x, y: y + dd }, n: { x: 0, y: 1 } },
      { a: { x, y: y + dd }, b: { x, y }, n: { x: -1, y: 0 } },
    ]
    const toCreate: Array<[Vec2, Vec2]> = []
    for (const e of edges) {
      const L = dist(e.a, e.b)
      const dir = { x: (e.b.x - e.a.x) / L, y: (e.b.y - e.a.y) / L }
      // Parede existente cuja face interna coincide com esta aresta?
      const mid = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }
      let covered = false
      for (const ow of Object.values(walls)) {
        const od = wallDir(ow)
        if (Math.abs(od.x * dir.y - od.y * dir.x) > 0.01) continue
        const c = closestOnSegment(mid, ow.a, ow.b)
        const off = Math.abs((mid.x - ow.a.x) * od.y - (mid.y - ow.a.y) * od.x)
        // a face está a ow.thickness/2 do eixo da parede existente
        if (Math.abs(off - ow.thickness / 2) < 0.02 && c.dist < ow.thickness / 2 + L) {
          // verifica sobreposição significativa
          const ta = (e.a.x - ow.a.x) * od.x + (e.a.y - ow.a.y) * od.y
          const tb = (e.b.x - ow.a.x) * od.x + (e.b.y - ow.a.y) * od.y
          const lo = Math.max(Math.min(ta, tb), 0)
          const hi = Math.min(Math.max(ta, tb), wallLength(ow))
          if (hi - lo > L * 0.5) covered = true
        }
        if (covered) break
      }
      if (covered) continue
      const off = { x: e.n.x * h, y: e.n.y * h }
      // estende nas pontas para fechar as quinas externas
      const a = { x: e.a.x + off.x - dir.x * h, y: e.a.y + off.y - dir.y * h }
      const b = { x: e.b.x + off.x + dir.x * h, y: e.b.y + off.y + dir.y * h }
      toCreate.push([a, b])
    }
    for (const [a, b] of toCreate) {
      for (const [pa, pb] of subtractCollinear(a, b, Object.values(walls))) {
        const wl = makeWall(d.settings, { x: round(pa.x), y: round(pa.y) }, { x: round(pb.x), y: round(pb.y) }, kind)
        walls[wl.id] = wl
      }
    }
    const room = makeRoom(name ?? nextRoomName(d, type), type, round(x), round(y), round(w), round(dd), d.settings.wallHeight)
    roomId = room.id
    return { ...d, walls, rooms: { ...d.rooms, [room.id]: room } }
  })
  if (roomId) st().select([roomId])
  return roomId
}

/** Redimensiona o ambiente e leva consigo as paredes que o delimitam. */
export function resizeRoom(roomId: string, nw: number, nd: number) {
  mut(
    (d) => {
      const r = d.rooms[roomId]
      if (!r || nw < 0.5 || nd < 0.5) return d
      const walls = { ...d.walls }
      const tol = 0.2
      const x0 = r.x
      const y0 = r.y
      const x1 = r.x + r.w
      const y1 = r.y + r.d
      const dx = nw - r.w
      const dy = nd - r.d
      const moveX = (p: Vec2): Vec2 => (Math.abs(p.x - (x1 + tolFor(d, 'x', x1))) < 0.03 && p.y >= y0 - tol && p.y <= y1 + tol ? { ...p, x: p.x + dx } : p)
      const moveY = (p: Vec2): Vec2 => (Math.abs(p.y - (y1 + tolFor(d, 'y', y1))) < 0.03 && p.x >= x0 - tol && p.x <= x1 + tol + (dx > 0 ? dx : 0) ? { ...p, y: p.y + dy } : p)
      const touched: string[] = []
      for (const w of Object.values(d.walls)) {
        let a = w.a
        let b = w.b
        if (dx !== 0) {
          a = moveX(a)
          b = moveX(b)
        }
        if (dy !== 0) {
          a = moveY(a)
          b = moveY(b)
        }
        if (a !== w.a || b !== w.b) {
          walls[w.id] = { ...w, a: { x: round(a.x), y: round(a.y) }, b: { x: round(b.x), y: round(b.y) } }
          touched.push(w.id)
        }
      }
      const rooms = { ...d.rooms, [roomId]: { ...r, w: nw, d: nd } }
      return clampOpenings({ ...d, walls, rooms }, touched)
    },
    { key: `rsz-${roomId}` },
  )
}

/** distância do centro da parede até a face interna (metade da espessura da parede que fecha o lado) */
function tolFor(d: ProjectDoc, axis: 'x' | 'y', edge: number): number {
  for (const w of Object.values(d.walls)) {
    if (axis === 'x' && Math.abs(w.a.x - w.b.x) < 0.01 && Math.abs(Math.abs(w.a.x - edge) - w.thickness / 2) < 0.03) return w.thickness / 2
    if (axis === 'y' && Math.abs(w.a.y - w.b.y) < 0.01 && Math.abs(Math.abs(w.a.y - edge) - w.thickness / 2) < 0.03) return w.thickness / 2
  }
  return 0.075
}

// ------------------------------------------------------------------ aberturas
export function placeOpening(styleId: string, wallId: string, alongMeters: number, silent = false): string | null {
  const d = st().doc
  const w = d.walls[wallId]
  const stl = OPENING_STYLE_BY_ID[styleId]
  if (!w || !stl) return null
  const dflt = openingDefaults(styleId, d.settings)
  const fit = fitOpening(w, alongMeters, dflt.width, openingsOfWall(d.openings, wallId))
  if (!fit.ok) {
    if (!silent) st().toast(fit.reason ?? 'Não foi possível posicionar aqui.', 'error')
    return null
  }
  const o = makeOpening(styleId, wallId, round(fit.offset), d.settings)
  // o pé-direito da parede limita a altura
  o.height = Math.min(o.height, w.height - 0.1 - o.sill)
  mut((doc) => ({ ...doc, openings: { ...doc.openings, [o.id]: o } }))
  st().select([o.id])
  return o.id
}

export function moveOpening(id: string, along: number, opts?: { transient?: boolean }) {
  mut(
    (d) => {
      const o = d.openings[id]
      const w = o && d.walls[o.wallId]
      if (!o || !w) return d
      const fit = fitOpening(w, along, o.width, openingsOfWall(d.openings, w.id), id)
      if (!fit.ok && fit.reason?.includes('outra')) return d
      return { ...d, openings: { ...d.openings, [id]: { ...o, offset: round(fit.offset) } } }
    },
    { transient: opts?.transient },
  )
}

/** Peitoril máximo para a janela caber sob o topo da parede. */
export const maxSill = (o: Opening, w: Wall) => Math.max(0, round(w.height - 0.03 - o.height))

/**
 * Reposiciona uma abertura na parede sem alterar as medidas dela: `offset` = para os lados, `sill` = altura
 * (somente janelas). Se o trecho lateral estiver ocupado por outra abertura, a posição lateral é mantida.
 */
export function positionOpening(id: string, pos: { offset?: number; sill?: number }, opts?: { transient?: boolean; key?: string }) {
  mut(
    (d) => {
      const o = d.openings[id]
      const w = o && d.walls[o.wallId]
      if (!o || !w) return d
      let offset = o.offset
      let sill = o.sill
      if (pos.offset !== undefined) {
        const fit = fitOpening(w, pos.offset, o.width, openingsOfWall(d.openings, w.id), id)
        if (fit.ok) offset = round(fit.offset)
      }
      if (pos.sill !== undefined && o.type === 'window') sill = round(Math.min(maxSill(o, w), Math.max(0, pos.sill)))
      if (offset === o.offset && sill === o.sill) return d
      return { ...d, openings: { ...d.openings, [id]: { ...o, offset, sill } } }
    },
    { transient: opts?.transient, key: opts?.key },
  )
}

// ------------------------------------------------------------------ móveis
export function addItem(catalogId: string, x: number, z: number, rot = 0): string | null {
  const it = makeItem(catalogId, x, z, isCustom(catalogId) ? CUSTOM[customId(catalogId)] : null)
  if (!it) {
    // modelo personalizado (GLB importado)
    return null
  }
  it.rot = rot
  mut((d) => ({ ...d, items: { ...d.items, [it.id]: it } }))
  st().select([it.id])
  return it.id
}

export function addCustomItem(item: Item) {
  mut((d) => ({ ...d, items: { ...d.items, [item.id]: item } }))
  st().select([item.id])
}

// ------------------------------------------------------------------ edição genérica
type Patch<T> = Partial<T> | ((x: T) => Partial<T>)
const apply = <T extends object>(x: T, p: Patch<T>): T => ({ ...x, ...(typeof p === 'function' ? p(x) : p) })

export function updateWall(id: string, p: Patch<Wall>, key?: string) {
  mut((d) => (d.walls[id] ? { ...d, walls: { ...d.walls, [id]: apply(d.walls[id], p) } } : d), { key: key ?? `w-${id}` })
}
export function updateOpening(id: string, p: Patch<Opening>, key?: string) {
  mut(
    (d) => {
      const o = d.openings[id]
      if (!o) return d
      let n = apply(o, p)
      const w = d.walls[n.wallId]
      if (w) {
        // as medidas precisam caber na parede: limita e avisa em vez de aceitar um valor impossível
        const L = wallLength(w)
        const notes: string[] = []
        const maxW = Math.max(0.1, L - 0.1)
        if (n.width > maxW) {
          n = { ...n, width: round(maxW) }
          notes.push(`largura limitada a ${fmtLen(maxW)} (comprimento da parede)`)
        }
        if (n.width < 0.1) n = { ...n, width: 0.1 }
        if (n.type === 'window' && n.sill + n.height > w.height - 0.03) {
          if (n.sill > w.height - 0.2) n = { ...n, sill: round(Math.max(0, w.height - 0.2 - 0.03)) }
          n = { ...n, height: round(Math.max(0.1, w.height - 0.03 - n.sill)) }
          notes.push(`altura limitada a ${fmtLen(n.height)} (pé-direito ${fmtLen(w.height)})`)
        } else if (n.type === 'door' && n.height > w.height - 0.03) {
          n = { ...n, height: round(w.height - 0.03) }
          notes.push(`altura limitada a ${fmtLen(n.height)} (pé-direito)`)
        }
        const fit = fitOpening(w, n.offset, n.width, openingsOfWall(d.openings, w.id), id)
        if (fit.ok || !fit.reason?.includes('outra')) {
          if (Math.abs(fit.offset - n.offset) > 0.0005) notes.push('posição ajustada para ficar dentro da parede')
          n = { ...n, offset: fit.offset }
        } else notes.push('esta posição já está ocupada por outra abertura')
        if (notes.length) queueMicrotask(() => st().toast(`Ajuste automático: ${notes.join('; ')}.`, 'info'))
      }
      return { ...d, openings: { ...d.openings, [id]: n } }
    },
    { key: key ?? `o-${id}` },
  )
}
export function updateRoom(id: string, p: Patch<Room>, key?: string) {
  mut((d) => (d.rooms[id] ? { ...d, rooms: { ...d.rooms, [id]: apply(d.rooms[id], p) } } : d), { key: key ?? `r-${id}` })
}
export function updateItem(id: string, p: Patch<Item>, key?: string, transient = false) {
  mut((d) => (d.items[id] ? { ...d, items: { ...d.items, [id]: apply(d.items[id], p) } } : d), { key: key ?? `i-${id}`, transient })
}
export function updateSettings(p: Partial<Settings>, key?: string) {
  mut((d) => ({ ...d, settings: { ...d.settings, ...p } }), { key: key ?? 'settings' })
}
export function renameProject(name: string) {
  mut((d) => ({ ...d, name }), { key: 'proj-name' })
}

// ------------------------------------------------------------------ remover / duplicar / mover
export function deleteEntities(ids: string[]) {
  if (!ids.length) return
  mut((d) => {
    const walls = { ...d.walls }
    const openings = { ...d.openings }
    const rooms = { ...d.rooms }
    const items = { ...d.items }
    const dims = { ...d.dims }
    for (const id of ids) {
      const k = entityKind(d, id)
      if (k === 'wall') {
        delete walls[id]
        for (const o of Object.values(openings)) if (o.wallId === id) delete openings[o.id]
      } else if (k === 'opening') delete openings[id]
      else if (k === 'room') delete rooms[id]
      else if (k === 'item') delete items[id]
      else if (k === 'dim') delete dims[id]
    }
    return { ...d, walls, openings, rooms, items, dims }
  })
  st().set({ selection: st().selection.filter((s) => !ids.includes(s)) })
}

export function deleteSelection() {
  deleteEntities(st().selection)
}

export function duplicateSelection(offset = 0.4) {
  const s = st()
  if (!s.selection.length) return
  const newIds: string[] = []
  mut((d) => {
    const walls = { ...d.walls }
    const openings = { ...d.openings }
    const rooms = { ...d.rooms }
    const items = { ...d.items }
    const wallMap: Record<string, string> = {}
    for (const id of s.selection) {
      const k = entityKind(d, id)
      if (k === 'item') {
        const n = { ...d.items[id], id: uid('i'), x: d.items[id].x + offset, z: d.items[id].z + offset }
        items[n.id] = n
        newIds.push(n.id)
      } else if (k === 'room') {
        const r = d.rooms[id]
        const n = { ...r, id: uid('r'), x: r.x + offset, y: r.y + offset, name: `${r.name} (cópia)` }
        rooms[n.id] = n
        newIds.push(n.id)
      } else if (k === 'wall') {
        const w = d.walls[id]
        const n = { ...w, id: uid('w'), a: { x: w.a.x + offset, y: w.a.y + offset }, b: { x: w.b.x + offset, y: w.b.y + offset } }
        walls[n.id] = n
        wallMap[id] = n.id
        newIds.push(n.id)
      }
    }
    for (const o of Object.values(d.openings)) {
      if (wallMap[o.wallId]) {
        const n = { ...o, id: uid(o.type === 'door' ? 'd' : 'j'), wallId: wallMap[o.wallId] }
        openings[n.id] = n
      }
    }
    return { ...d, walls, openings, rooms, items }
  })
  st().select(newIds)
}

/** Move a seleção; pontas de paredes não selecionadas que encostam acompanham (esticam). */
export function moveEntities(ids: string[], dx: number, dy: number, base: ProjectDoc, opts?: { transient?: boolean }) {
  mut(
    (cur) => {
      const walls = { ...cur.walls }
      const rooms = { ...cur.rooms }
      const items = { ...cur.items }
      const dims = { ...cur.dims }
      const moveEnds: Vec2[] = []
      const movedWalls: Wall[] = []
      for (const id of ids) {
        const k = entityKind(base, id)
        if (k === 'item') {
          const o = base.items[id]
          items[id] = { ...cur.items[id], x: round(o.x + dx), z: round(o.z + dy) }
        } else if (k === 'room') {
          const o = base.rooms[id]
          rooms[id] = {
            ...cur.rooms[id],
            x: round(o.x + dx),
            y: round(o.y + dy),
            ...(o.poly ? { poly: o.poly.map((q) => ({ x: round(q.x + dx), y: round(q.y + dy) })) } : {}),
          }
        } else if (k === 'dim') {
          const o = base.dims[id]
          dims[id] = { ...cur.dims[id], a: { x: round(o.a.x + dx), y: round(o.a.y + dy) }, b: { x: round(o.b.x + dx), y: round(o.b.y + dy) } }
        } else if (k === 'wall') {
          const o = base.walls[id]
          moveEnds.push(o.a, o.b)
          movedWalls.push(o)
          walls[id] = { ...cur.walls[id], a: { x: round(o.a.x + dx), y: round(o.a.y + dy) }, b: { x: round(o.b.x + dx), y: round(o.b.y + dy) } }
        }
      }
      // paredes vizinhas (não selecionadas) com pontas encostadas acompanham
      const sel = new Set(ids)
      for (const w of Object.values(base.walls)) {
        if (sel.has(w.id)) continue
        let a = cur.walls[w.id].a
        let b = cur.walls[w.id].b
        for (const p of moveEnds) {
          if (dist(w.a, p) < 0.011) a = { x: round(w.a.x + dx), y: round(w.a.y + dy) }
          if (dist(w.b, p) < 0.011) b = { x: round(w.b.x + dx), y: round(w.b.y + dy) }
        }
        // ponta apoiada no CORPO de uma parede movida (junção em T): acompanha só o deslocamento perpendicular
        for (const mw of movedWalls) {
          const dirw = wallDir(mw)
          const nrm = { x: -dirw.y, y: dirw.x }
          const pn = dx * nrm.x + dy * nrm.y
          for (const [which, q] of [['a', w.a], ['b', w.b]] as const) {
            if (dist(q, mw.a) < 0.011 || dist(q, mw.b) < 0.011) continue
            if (closestOnSegment(q, mw.a, mw.b).dist < 0.02) {
              const moved = { x: round(q.x + nrm.x * pn), y: round(q.y + nrm.y * pn) }
              if (which === 'a') a = moved
              else b = moved
            }
          }
        }
        if (a !== cur.walls[w.id].a || b !== cur.walls[w.id].b) walls[w.id] = { ...cur.walls[w.id], a, b }
      }
      return { ...cur, walls, rooms, items, dims }
    },
    { transient: opts?.transient },
  )
}

export function rotateSelectionItems(deg: number) {
  const s = st()
  mut((d) => {
    const items = { ...d.items }
    let changed = false
    for (const id of s.selection) {
      if (items[id]) {
        items[id] = { ...items[id], rot: (((items[id].rot + deg) % 360) + 360) % 360 }
        changed = true
      }
    }
    return changed ? { ...d, items } : d
  })
}

// ------------------------------------------------------------------ materiais
export function applyMaterial(ids: string[], matRef: MatRef, opts?: { wallSide?: 'A' | 'B' | 'both'; slot?: 'main' | 'accent' | 'floor' | 'ceiling' }) {
  mut((d) => {
    const walls = { ...d.walls }
    const openings = { ...d.openings }
    const rooms = { ...d.rooms }
    const items = { ...d.items }
    const dims = { ...d.dims }
    for (const id of ids) {
      const k = entityKind(d, id)
      if (k === 'wall') {
        const side = opts?.wallSide ?? 'both'
        const w = walls[id]
        walls[id] = { ...w, matA: side === 'B' ? w.matA : { ...matRef }, matB: side === 'A' ? w.matB : { ...matRef } }
      } else if (k === 'opening') openings[id] = { ...openings[id], mat: { ...matRef } }
      else if (k === 'room') {
        const slot = opts?.slot === 'ceiling' ? 'ceiling' : 'floor'
        rooms[id] = { ...rooms[id], [slot]: { ...matRef } }
      } else if (k === 'item') {
        if (opts?.slot === 'accent') items[id] = { ...items[id], mat2: { ...matRef } }
        else items[id] = { ...items[id], mat: { ...matRef } }
      }
    }
    return { ...d, walls, openings, rooms, items }
  })
}

// ------------------------------------------------------------------ vistas salvas
export function saveView(name: string, position: [number, number, number], target: [number, number, number]) {
  mut((d) => ({ ...d, views: [...d.views, { id: uid('v'), name, position, target }] }))
}
export function deleteView(id: string) {
  mut((d) => ({ ...d, views: d.views.filter((v) => v.id !== id) }))
}

// ------------------------------------------------------------------ exemplo
export function buildSample(doc: ProjectDoc): ProjectDoc {
  const s = doc.settings
  const walls: Record<string, Wall> = {}
  const openings: Record<string, Opening> = {}
  const rooms: Record<string, Room> = {}
  const items: Record<string, Item> = {}
  const W = (a: [number, number], b: [number, number], kind: WallKind) => {
    const w = makeWall(s, { x: a[0], y: a[1] }, { x: b[0], y: b[1] }, kind)
    walls[w.id] = w
    return w.id
  }
  const north = W([0, 0], [10, 0], 'external')
  const east = W([10, 0], [10, 7], 'external')
  const south = W([10, 7], [0, 7], 'external')
  const west = W([0, 7], [0, 0], 'external')
  const mid = W([6, 0], [6, 7], 'internal')
  const hq = W([6, 3.7], [10, 3.7], 'internal')
  const vb = W([8.2, 3.7], [8.2, 7], 'internal')
  W([8.2, 5.5], [10, 5.5], 'internal')
  const O = (style: string, wall: string, offset: number, extra?: Partial<Opening>) => {
    const o = { ...makeOpening(style, wall, offset, s), ...extra }
    openings[o.id] = o
  }
  O('door-90', south, 5.0)
  O('win-120', south, 8.2)
  O('win-120', south, 2.9)
  O('win-fixed', north, 2.4)
  O('win-120', west, 2.05)
  O('win-casement', north, 8.0)
  O('win-120', east, 1.8)
  O('win-tilt', east, 4.6)
  O('win-tilt', east, 6.25)
  O('door-80', mid, 2.0, { hinge: 'right' })
  O('door-80', mid, 5.4, { hinge: 'right', swing: -1 })
  O('door-70', hq, 3.1)
  O('door-70', vb, 2.55)

  const R = (name: string, type: RoomType, x: number, y: number, w: number, d: number) => {
    const r = makeRoom(name, type, x, y, w, d, s.wallHeight)
    rooms[r.id] = r
  }
  R('Sala de estar', 'sala', 0.1, 0.1, 5.825, 4.1)
  R('Cozinha', 'cozinha', 0.1, 4.2, 5.825, 2.7)
  R('Quarto', 'quarto', 6.075, 0.1, 3.825, 3.525)
  R('Escritório', 'quarto', 6.075, 3.775, 2.05, 3.125)
  R('Banheiro', 'banheiro', 8.275, 3.775, 1.625, 1.65)
  R('Lavanderia', 'lavanderia', 8.275, 5.575, 1.625, 1.325)

  const I = (id: string, x: number, z: number, rot = 0, extra?: Partial<Item>) => {
    const it = makeItem(id, x, z)
    if (!it) return
    Object.assign(it, { rot }, extra)
    items[it.id] = it
  }
  const c = (id: string) => CATALOG_BY_ID[id]
  void c
  // sala
  I('painel-ripado', 0.25, 2.2, 90)
  I('rack-susp', 0.38, 2.2, 90, { elev: 0.3 })
  I('tv-65', 0.12, 2.2, 90)
  I('sofa-l', 3.6, 2.4, -90)
  I('tapete-retangular', 2.7, 2.3, 90)
  I('cafe-redonda', 2.2, 2.3, 0)
  I('poltrona', 1.75, 0.8, 15)
  I('planta-lira', 5.4, 0.55)
  I('luminaria-chao', 4.9, 3.6)
  I('quadro-largo', 4.45, 0.115, 0)
  I('pendente', 2.5, 2.3)
  // cozinha
  I('geladeira', 0.46, 6.52, 180)
  I('bancada', 0.4, 4.95, 90, { w: 1.6 })
  I('pia', 1.65, 6.6, 180, { w: 1.6 })
  I('bancada', 3.45, 6.6, 180, { w: 2.0 })
  I('cooktop', 3.05, 6.6, 180, { elev: 0.9 })
  I('coifa', 3.05, 6.65, 180)
  I('armario-aereo', 3.95, 6.725, 180)
  I('ilha', 2.9, 4.9, 0)
  I('banqueta', 2.45, 5.65, 180)
  I('banqueta', 3.35, 5.65, 180)
  I('pendente', 2.9, 4.9)
  I('mesa-jantar-4', 4.95, 5.0, 90)
  // quarto
  I('cama-queen', 7.95, 1.35, 0, { z: 1.25, rot: 0 })
  I('criado-mudo', 6.85, 0.45, 0)
  I('criado-mudo', 9.05, 0.45, 0)
  I('guarda-roupa-4', 9.55, 2.4, -90)
  I('tapete-retangular', 7.95, 2.2, 0, { w: 2.0, d: 1.4 })
  I('planta-pequena', 9.5, 0.35, 0)
  // escritório
  I('escrivaninha', 7.1, 6.5, 180)
  I('cadeira-escritorio', 7.1, 5.8, 0)
  I('estante-aberta', 6.5, 4.15, 0)
  // banheiro
  I('vaso', 9.55, 4.12, 0)
  I('gabinete', 8.75, 3.95, 0, { z: 4.05 })
  I('espelho-banheiro', 8.75, 3.8, 0)
  I('box', 9.4, 5.0, 0)
  // lavanderia
  I('lavadora', 9.55, 6.55, 180)

  return { ...doc, walls, openings, rooms, items }
}

export const nameForType = (t: RoomType) => ROOM_TYPES[t].label
export { wallNormalA }


// ------------------------------------------------------------------ ambientes de formato livre
/** Cria um ambiente poligonal. `poly` é a área LIVRE; as paredes são geradas ao redor (reaproveitando as existentes). */
export function createPolygonRoom(points: Vec2[], type: RoomType = 'outro', kind: WallKind = 'internal', name?: string): string | null {
  const poly = cleanPoly(orient(points.map((p) => ({ x: round(p.x), y: round(p.y) }))), 1e-3)
  if (poly.length < 3 || polyArea(poly) < 0.25) {
    st().toast('O ambiente precisa de pelo menos 3 pontos e 0,25 m² de área.', 'error')
    return null
  }
  let roomId: string | null = null
  mut((d) => {
    const t = d.settings.thickness[kind]
    const walls = { ...d.walls }
    const n = poly.length
    const out = poly.map(() => t / 2)
    const covered = poly.map(() => false)
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % n]
      const L = dist(p, q)
      const dir = { x: (q.x - p.x) / L, y: (q.y - p.y) / L }
      const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }
      for (const ow of Object.values(walls)) {
        const od = wallDir(ow)
        if (Math.abs(od.x * dir.y - od.y * dir.x) > 0.01) continue
        const off = Math.abs((mid.x - ow.a.x) * od.y - (mid.y - ow.a.y) * od.x)
        if (Math.abs(off - ow.thickness / 2) > 0.02) continue
        const ta = (p.x - ow.a.x) * od.x + (p.y - ow.a.y) * od.y
        const tb = (q.x - ow.a.x) * od.x + (q.y - ow.a.y) * od.y
        const ov = Math.min(Math.max(ta, tb), wallLength(ow)) - Math.max(Math.min(ta, tb), 0)
        if (ov > L * 0.5) {
          out[i] = ow.thickness / 2
          covered[i] = true
          break
        }
      }
    })
    const axis = offsetPoly(poly, out.map((v) => -v))
    axis.forEach((p, i) => {
      if (covered[i]) return
      const q = axis[(i + 1) % n]
      for (const [pa, pb] of subtractCollinear(p, q, Object.values(walls))) {
        const wl = makeWall(d.settings, { x: round(pa.x), y: round(pa.y) }, { x: round(pb.x), y: round(pb.y) }, kind)
        walls[wl.id] = wl
      }
    })
    const bb = polyBBox(poly)
    const room = makeRoom(name ?? nextRoomName(d, type), type, round(bb.minX), round(bb.minY), round(bb.w), round(bb.d), d.settings.wallHeight)
    room.poly = poly
    roomId = room.id
    return { ...d, walls, rooms: { ...d.rooms, [room.id]: room } }
  })
  if (roomId) st().select([roomId])
  return roomId
}

/**
 * Identifica os espaços fechados pelas paredes. Cria ambientes para os espaços sem ambiente e atualiza
 * a geometria dos ambientes existentes (nome, tipo e acabamentos são preservados).
 */
export function detectRooms(opts?: { silent?: boolean }): { created: number; updated: number; faces: number } {
  let created = 0
  let updated = 0
  let faces = 0
  const type = st().roomType
  mut((d) => {
    const found = detectFaces(Object.values(d.walls)).filter((f) => f.area >= 0.5)
    faces = found.length
    const rooms = { ...d.rooms }
    const taken = new Set<string>()
    const nameDoc: ProjectDoc = { ...d, rooms }
    for (const f of found) {
      const match = Object.values(rooms).find((r) => !taken.has(r.id) && (pointInPoly(polyCentroid(roomPoly(r)), f.interior) || pointInPoly(f.centroid, roomPoly(r))))
      const bb = polyBBox(f.interior)
      const axisAligned = f.interior.length === 4 && f.interior.every((p, i) => {
        const q = f.interior[(i + 1) % 4]
        return Math.abs(p.x - q.x) < 1e-3 || Math.abs(p.y - q.y) < 1e-3
      })
      const geom = {
        x: round(bb.minX),
        y: round(bb.minY),
        w: round(bb.w),
        d: round(bb.d),
        poly: axisAligned ? undefined : f.interior.map((p) => ({ x: round(p.x), y: round(p.y) })),
      }
      if (match) {
        taken.add(match.id)
        const same = Math.abs(polyArea(roomPoly(match)) - f.area) < 0.005 && Math.abs(match.x - geom.x) < 0.005 && Math.abs(match.y - geom.y) < 0.005
        if (!same) {
          rooms[match.id] = { ...match, ...geom }
          if (!geom.poly) delete rooms[match.id].poly
          updated++
        }
      } else {
        const r = makeRoom(nextRoomName({ ...nameDoc, rooms }, type), type, geom.x, geom.y, geom.w, geom.d, d.settings.wallHeight)
        if (geom.poly) r.poly = geom.poly
        rooms[r.id] = r
        taken.add(r.id)
        created++
      }
    }
    return created || updated ? { ...d, rooms } : d
  })
  if (!opts?.silent) {
    const t = st().toast
    if (!faces) t('Nenhum espaço fechado encontrado. Feche o contorno com paredes conectadas.', 'info')
    else if (!created && !updated) t(`${faces} espaço(s) fechado(s) já estão como ambientes.`, 'info')
    else t(`Ambientes: ${created} criado(s), ${updated} atualizado(s).`, 'success')
  }
  return { created, updated, faces }
}

// ------------------------------------------------------------------ cotas manuais
export function addDim(a: Vec2, b: Vec2, offset = 0.4): string | null {
  if (dist(a, b) < 0.01) return null
  const id = uid('c')
  mut((d) => ({ ...d, dims: { ...d.dims, [id]: { id, a: { x: round(a.x), y: round(a.y) }, b: { x: round(b.x), y: round(b.y) }, offset } } }))
  return id
}
