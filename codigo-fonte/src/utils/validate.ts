import { checkAllItems } from './itemCheck'
import type { ProjectDoc, Vec2 } from '../types'
import { closestOnSegment, dist, wallDir, wallLength } from './geometry'
import { cross } from './geometry'
import { pointInPoly, polyArea, polyCentroid, roomPoly } from './poly'
import { detectFaces } from './planar'
import { fmtLen, fmtAreaU } from './units'

export type Severity = 'error' | 'warn' | 'info'
export interface Issue {
  level: Severity
  code: string
  text: string
  ids: string[]
}

const TOUCH = 0.03

/** Verificações geométricas da planta. Nada aqui bloqueia a edição: só informa. */
export function validateDoc(d: ProjectDoc): Issue[] {
  const out: Issue[] = []
  const walls = Object.values(d.walls)
  const openings = Object.values(d.openings)
  const rooms = Object.values(d.rooms)
  const add = (level: Severity, code: string, text: string, ids: string[]) => out.push({ level, code, text, ids })

  // ---- dimensões inválidas
  for (const w of walls) {
    const L = wallLength(w)
    if (!isFinite(L) || L < 0.05) add('error', 'wall-short', `Parede com comprimento inválido (${fmtLen(L)}).`, [w.id])
    if (!(w.thickness > 0) || !(w.height > 0) || !isFinite(w.thickness) || !isFinite(w.height))
      add('error', 'wall-dims', 'Parede com espessura ou altura inválida.', [w.id])
    else if (w.thickness > 0.6) add('warn', 'wall-thick', `Espessura incomum (${fmtLen(w.thickness)}).`, [w.id])
  }
  for (const r of rooms) {
    if (!(roomAreaOf(r) > 0.01)) add('error', 'room-dims', `O ambiente “${r.name}” tem área inválida.`, [r.id])
  }

  // ---- paredes: pontas soltas e sobreposição
  for (const w of walls) {
    const loose: string[] = []
    for (const [k, p] of [['início', w.a], ['fim', w.b]] as Array<[string, Vec2]>) {
      let touches = false
      for (const o of walls) {
        if (o.id === w.id) continue
        if (closestOnSegment(p, o.a, o.b).dist <= TOUCH) {
          touches = true
          break
        }
      }
      if (!touches) loose.push(k)
    }
    if (loose.length && walls.length > 1) add('warn', 'wall-loose', `Parede com ${loose.length === 2 ? 'as duas pontas soltas' : `a ponta de ${loose[0]} solta`} (desconectada das demais).`, [w.id])
  }
  if (walls.length === 1) add('info', 'wall-single', 'Há apenas uma parede: desenhe o contorno para formar ambientes.', [])
  for (let i = 0; i < walls.length; i++) {
    for (let j = i + 1; j < walls.length; j++) {
      const A = walls[i]
      const B = walls[j]
      const da = wallDir(A)
      const db = wallDir(B)
      if (Math.abs(cross(da, db)) > 0.02) continue
      if (Math.abs(cross(da, { x: B.a.x - A.a.x, y: B.a.y - A.a.y })) > Math.min(A.thickness, B.thickness) * 0.6) continue
      const t1 = (B.a.x - A.a.x) * da.x + (B.a.y - A.a.y) * da.y
      const t2 = (B.b.x - A.a.x) * da.x + (B.b.y - A.a.y) * da.y
      const ov = Math.min(wallLength(A), Math.max(t1, t2)) - Math.max(0, Math.min(t1, t2))
      if (ov > 0.05) add('warn', 'wall-overlap', `Paredes sobrepostas por ${fmtLen(ov)}.`, [A.id, B.id])
    }
  }

  // ---- aberturas
  const byWall = new Map<string, typeof openings>()
  for (const o of openings) {
    const w = d.walls[o.wallId]
    if (!w) {
      add('error', 'op-orphan', `A abertura “${o.name}” não pertence a nenhuma parede.`, [o.id])
      continue
    }
    const L = wallLength(w)
    const list = byWall.get(w.id) ?? []
    list.push(o)
    byWall.set(w.id, list)
    if (o.width > L - 0.02) add('error', 'op-wide', `${o.type === 'door' ? 'Porta' : 'Janela'} “${o.name}” (${fmtLen(o.width)}) é maior que a parede (${fmtLen(L)}).`, [o.id, w.id])
    else if (o.offset - o.width / 2 < -0.001 || o.offset + o.width / 2 > L + 0.001) add('error', 'op-out', `${o.type === 'door' ? 'Porta' : 'Janela'} “${o.name}” ultrapassa os limites da parede.`, [o.id, w.id])
    const top = (o.type === 'door' ? 0 : o.sill) + o.height
    if (top > w.height + 0.001) add('error', 'op-tall', `${o.type === 'door' ? 'Porta' : 'Janela'} “${o.name}” é mais alta que a parede (${fmtLen(top)} > ${fmtLen(w.height)}).`, [o.id, w.id])
    if (!(o.width > 0) || !(o.height > 0)) add('error', 'op-dims', `Abertura “${o.name}” com dimensões inválidas.`, [o.id])
  }
  for (const [wid, list] of byWall) {
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]
        const b = list[j]
        if (Math.abs(a.offset - b.offset) < (a.width + b.width) / 2 - 0.001) add('error', 'op-overlap', `Aberturas sobrepostas na mesma parede (“${a.name}” e “${b.name}”).`, [a.id, b.id, wid])
      }
  }

  // ---- ambientes
  const faces = detectFaces(walls)
  for (const r of rooms) {
    const poly = roomPoly(r)
    const c = polyCentroid(poly)
    const inFace = faces.find((f) => pointInPoly(c, f.interior) && Math.abs(f.area - polyArea(poly)) < Math.max(0.15, polyArea(poly) * 0.06))
    if (!inFace) {
      const anyFace = faces.some((f) => pointInPoly(c, f.interior))
      add('warn', 'room-open', anyFace ? `O ambiente “${r.name}” não coincide com o espaço fechado pelas paredes (use “Detectar ambientes” para atualizar).` : `O ambiente “${r.name}” não está fechado por paredes.`, [r.id])
    }
  }
  for (let i = 0; i < rooms.length; i++)
    for (let j = i + 1; j < rooms.length; j++) {
      const a = rooms[i]
      const b = rooms[j]
      if (pointInPoly(polyCentroid(roomPoly(a)), roomPoly(b)) || pointInPoly(polyCentroid(roomPoly(b)), roomPoly(a))) add('warn', 'room-overlap', `Os ambientes “${a.name}” e “${b.name}” se sobrepõem.`, [a.id, b.id])
    }
  const covered = new Set<number>()
  faces.forEach((f, i) => {
    if (rooms.some((r) => pointInPoly(polyCentroid(roomPoly(r)), f.interior) || pointInPoly(f.centroid, roomPoly(r)))) covered.add(i)
  })
  const free = faces.length - covered.size
  if (free > 0) add('info', 'face-free', `${free} espaço(s) fechado(s) por paredes ainda sem ambiente. Use “Detectar ambientes”.`, [])

  // ---- fora do limite do apartamento
  if (walls.length) {
    const xs = walls.flatMap((w) => [w.a.x, w.b.x])
    const ys = walls.flatMap((w) => [w.a.y, w.b.y])
    const m = 0.5
    const [x0, x1, y0, y1] = [Math.min(...xs) - m, Math.max(...xs) + m, Math.min(...ys) - m, Math.max(...ys) + m]
    for (const it of Object.values(d.items)) if (it.x < x0 || it.x > x1 || it.z < y0 || it.z > y1) add('warn', 'item-out', `“${it.name}” está fora do limite do apartamento.`, [it.id])
    for (const i of checkAllItems(d)) add(i.level, 'item-' + i.code, i.text, i.ids)
    for (const dm of Object.values(d.dims ?? {})) void dm
  }

  // ---- informações
  if (rooms.length) {
    const total = rooms.reduce((s, r) => s + roomAreaOf(r), 0)
    add('info', 'summary', `${rooms.length} ambiente(s), área útil total ${fmtAreaU(total)}; ${walls.length} parede(s) e ${openings.length} abertura(s).`, [])
  } else if (!walls.length) add('info', 'empty', 'Planta vazia: comece desenhando paredes (W) ou criando um ambiente (R).', [])
  const order = { error: 0, warn: 1, info: 2 }
  return out.sort((a, b) => order[a.level] - order[b.level])
}

const roomAreaOf = (r: ProjectDoc['rooms'][string]) => (r.poly && r.poly.length >= 3 ? polyArea(r.poly) : r.w * r.d)
void dist
