// Divisões de piso: separam áreas abertas (ex.: sala e cozinha) sem levantar parede.
import { useStore } from './useStore'
import { overlapInside, roomFaces, withGeometry } from '../utils/reconcile'
import { pointInPoly, polyArea, roomPoly } from '../utils/poly'
import { round } from '../utils/geometry'
import { uid } from '../utils/id'
import type { Divider, ProjectDoc, Vec2 } from '../types'

/** linha que atravessa o ambiente na posição `at` (metros); passa um pouco das bordas para alcançar o eixo das paredes */
function line(poly: Vec2[], axis: 'x' | 'y', at: number): [Vec2, Vec2] | null {
  const o = axis === 'x' ? 'y' : 'x'
  const hits: number[] = []
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length]
    if ((p[axis] <= at && q[axis] > at) || (q[axis] <= at && p[axis] > at)) hits.push(p[o] + ((q[o] - p[o]) * (at - p[axis])) / (q[axis] - p[axis]))
  })
  if (hits.length < 2) return null
  hits.sort((a, b) => a - b)
  const pt = (v: number) => (axis === 'x' ? { x: round(at), y: round(v) } : { x: round(v), y: round(at) })
  return [pt(hits[0] - 0.16), pt(hits[1] + 0.16)]
}

export function splitRoom(roomId: string, axis: 'x' | 'y') {
  const s = useStore.getState()
  const room = s.doc.rooms[roomId]
  if (!room) return
  const at = axis === 'x' ? room.x + room.w / 2 : room.y + room.d / 2
  const seg = line(roomPoly(room), axis, at)
  if (!seg || (axis === 'x' ? room.w : room.d) < 1) return s.toast('Este ambiente é pequeno demais para dividir.', 'info')
  const v: Divider = { id: uid('v'), a: seg[0], b: seg[1], roomId }
  const before = Object.keys(s.doc.rooms).length
  s.mutate((d) => ({ ...d, dividers: { ...(d.dividers ?? {}), [v.id]: v } }))
  if (Object.keys(useStore.getState().doc.rooms).length === before) {
    s.undo()
    s.toast('Não consegui dividir: este espaço não está totalmente fechado por paredes.', 'error')
  }
}

/** coordenada atual da divisão (x se vertical, y se horizontal) */
export const dividerAxis = (v: Divider): 'x' | 'y' => (Math.abs(v.a.x - v.b.x) < 1e-6 ? 'x' : 'y')

export function moveDivider(id: string, at: number) {
  useStore.getState().mutate(
    (d) => {
      const v = d.dividers?.[id]
      if (!v) return d
      const k = dividerAxis(v)
      // não deixa a divisão sair dos dois ambientes que ela separa
      const spans = Object.values(d.rooms)
        .map((r) => (k === 'x' ? [r.x, r.x + r.w] : [r.y, r.y + r.d]))
        .filter(([lo, hi]) => Math.abs(lo - v.a[k]) < 0.02 || Math.abs(hi - v.a[k]) < 0.02)
      if (spans.length) at = Math.min(Math.max(...spans.map((p) => p[1])) - 0.3, Math.max(Math.min(...spans.map((p) => p[0])) + 0.3, at))
      const next = { ...v, a: { ...v.a, [k]: round(at) }, b: { ...v.b, [k]: round(at) } }
      return { ...d, dividers: { ...d.dividers, [id]: next } }
    },
    { key: 'div' + id },
  )
}

/** remove a divisão e junta os dois lados, ficando com o piso do maior */
export function removeDivider(id: string) {
  useStore.getState().mutate((d): ProjectDoc => {
    const v = d.dividers?.[id]
    if (!v) return d
    const dividers = { ...d.dividers }
    delete dividers[id]
    const next = { ...d, dividers }
    const mid = { x: (v.a.x + v.b.x) / 2, y: (v.a.y + v.b.y) / 2 }
    const face = roomFaces(next).find((f) => pointInPoly(mid, f.interior))
    if (!face) return next
    const inside = Object.values(d.rooms)
      .filter((r) => overlapInside(face.interior, roomPoly(r)) > polyArea(roomPoly(r)) * 0.6)
      // ao juntar, fica o ambiente que já tinha nome próprio; entre iguais, o maior
      .sort((a, b) => Number(/^Ambiente \d+$/.test(a.name)) - Number(/^Ambiente \d+$/.test(b.name)) || polyArea(roomPoly(b)) - polyArea(roomPoly(a)))
    if (!inside.length) return next
    const rooms = { ...d.rooms }
    for (const r of inside.slice(1)) delete rooms[r.id]
    rooms[inside[0].id] = withGeometry(inside[0], face)
    return { ...next, rooms }
  })
}
