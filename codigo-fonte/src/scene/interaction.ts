import type { ThreeEvent } from '@react-three/fiber'
import type { EntityKind } from '../types'
import { applyMaterial, addItem, deleteEntities, moveEntities, placeOpening } from '../store/actions'
import { entityKind, useStore } from '../store/useStore'
import { closestOnSegment, round, snapTo, wallLength } from '../utils/geometry'
import { screenToPlane } from './sceneApi'
import { CATALOG_BY_ID } from '../furniture/catalog'
import { makeItem } from '../store/defaults'
import { snapItemPosition } from '../utils/placement'
import { CUSTOM, customId, isCustom } from '../furniture/custom'

const S = () => useStore.getState()

/** Click em uma entidade da cena 3D, conforme a ferramenta ativa. */
export function entityClick(e: ThreeEvent<MouseEvent>, id: string, kind: EntityKind) {
  if (e.delta > 4) return // foi um arrasto de câmera
  const s = S()
  switch (s.tool) {
    case 'select':
      e.stopPropagation()
      s.select([id], e.shiftKey || e.ctrlKey || e.metaKey)
      break
    case 'erase':
      e.stopPropagation()
      deleteEntities([id])
      break
    case 'paint':
      e.stopPropagation()
      if (s.brush) {
        const k = entityKind(s.doc, id)
        if (k === 'wall') {
          const side = e.face?.materialIndex === 0 ? 'A' : e.face?.materialIndex === 1 ? 'B' : s.brushWallSide
          applyMaterial([id], s.brush, { wallSide: s.brushWallSide === 'both' ? (side === 'A' || side === 'B' ? side : 'both') : s.brushWallSide })
        } else applyMaterial([id], s.brush)
      } else s.toast('Escolha um acabamento na aba Materiais para usar o pincel.', 'info')
      break
    case 'door':
    case 'window':
      if (kind === 'wall') {
        e.stopPropagation()
        const w = s.doc.walls[id]
        if (!w) return
        const c = closestOnSegment({ x: e.point.x, y: e.point.z }, w.a, w.b)
        placeOpening(s.tool === 'door' ? s.doorStyle : s.windowStyle, id, c.along)
      }
      break
    case 'place':
      e.stopPropagation()
      placeCurrentAt(e.point.x, e.point.z)
      break
    default:
      break
  }
}

export function floorClick(e: ThreeEvent<MouseEvent>, roomId: string | null) {
  if (e.delta > 4) return
  const s = S()
  if (s.tool === 'place') {
    e.stopPropagation()
    placeCurrentAt(e.point.x, e.point.z)
  } else if (roomId) entityClick(e, roomId, 'room')
  else if (s.tool === 'select') {
    s.select([])
  }
}

export function placeCurrentAt(x: number, z: number) {
  const s = S()
  if (!s.placeId) return
  const id = placeItem(s.placeId, x, z)
  if (id && !s.leftOpen) s.set({ leftOpen: true })
}

export function placeItem(catalogId: string, x: number, z: number): string | null {
  const s = S()
  if (!CATALOG_BY_ID[catalogId] && !isCustom(catalogId)) return null
  const probe = makeItem(catalogId, x, z, isCustom(catalogId) ? CUSTOM[customId(catalogId)] : null)
  if (!probe) return null
  const p = snapItemPosition(s.doc, probe, x, z)
  return addItem(catalogId, round(p.x), round(p.z), p.rot)
}

// ---------------------------------------------------------------- arraste de móveis na cena 3D
interface DragState {
  ids: string[]
  start: { x: number; z: number }
  base: ReturnType<typeof S>['doc']
  moved: boolean
  px: number
  py: number
  height: number
}
let drag: DragState | null = null

export function beginItemDrag(ids: string[], e: ThreeEvent<PointerEvent>, itemId: string) {
  const s = S()
  const it = s.doc.items[itemId]
  if (!it) return
  const hit = screenToPlane(e.clientX, e.clientY, 0)
  if (!hit) return
  drag = { ids, start: { x: hit.x - it.x, z: hit.z - it.z }, base: s.doc, moved: false, px: e.clientX, py: e.clientY, height: 0 }
  s.set({ dragging: true })
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp, { once: true })
  void itemId
}

function onMove(ev: PointerEvent) {
  if (!drag) return
  const s = S()
  if (!drag.moved) {
    if (Math.hypot(ev.clientX - drag.px, ev.clientY - drag.py) < 4) return
    drag.moved = true
    s.checkpoint()
  }
  const hit = screenToPlane(ev.clientX, ev.clientY, 0)
  if (!hit) return
  const primaryId = drag.ids[0]
  const baseItem = drag.base.items[primaryId]
  if (!baseItem) return
  let nx = hit.x - drag.start.x
  let nz = hit.z - drag.start.z
  const snapped = snapItemPosition(drag.base, baseItem, nx, nz, ev.altKey)
  nx = snapped.x
  nz = snapped.z
  moveEntities(drag.ids, nx - baseItem.x, nz - baseItem.z, drag.base, { transient: true })
  if (drag.ids.length === 1 && snapped.magnet && snapped.rot !== baseItem.rot) {
    s.mutate((d) => (d.items[primaryId] ? { ...d, items: { ...d.items, [primaryId]: { ...d.items[primaryId], rot: snapped.rot } } } : d), { transient: true })
  } else if (drag.ids.length === 1 && !snapped.magnet) {
    s.mutate((d) => (d.items[primaryId] && d.items[primaryId].rot !== baseItem.rot ? { ...d, items: { ...d.items, [primaryId]: { ...d.items[primaryId], rot: baseItem.rot } } } : d), { transient: true })
  }
}

function onUp() {
  window.removeEventListener('pointermove', onMove)
  const s = S()
  if (drag?.moved) s.endGesture()
  drag = null
  s.set({ dragging: false })
}

export { snapTo, wallLength }
