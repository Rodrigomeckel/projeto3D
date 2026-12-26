import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import type { EntityKind } from '../types'
import { applyMaterial, addItem, deleteEntities, moveEntities, placeOpening, positionOpening } from '../store/actions'
import { entityKind, useStore } from '../store/useStore'
import { closestOnSegment, round, snapTo, wallLength } from '../utils/geometry'
import { sceneApi, screenToPlane } from './sceneApi'
import { CATALOG_BY_ID } from '../furniture/catalog'
import { makeItem } from '../store/defaults'
import { snapItemPosition } from '../utils/placement'
import { CUSTOM, customId, isCustom } from '../furniture/custom'
import { checkItem } from '../utils/itemCheck'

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
// Regras: o arraste move SOMENTE os itens listados em `ids` (nunca paredes/ambientes/outros objetos).
// A seleção múltipla só se move junta quando o usuário ativa explicitamente "Mover grupo".
interface DragState {
  ids: string[]
  primary: string
  base: ReturnType<typeof S>['doc']
  anchor: { x: number; z: number }
  planeY: number
  moved: boolean
  px: number
  py: number
  took: boolean
}
let drag: DragState | null = null

export const isDragging = () => !!drag

function detach() {
  window.removeEventListener('pointermove', onMove)
  window.removeEventListener('pointerup', onUp)
  window.removeEventListener('pointercancel', onCancel)
  window.removeEventListener('keydown', onKey, true)
  window.removeEventListener('blur', onCancel)
}

/** Itens que se movem junto com o item pressionado. */
export function dragTargets(primary: string): string[] {
  const s = S()
  if (s.groupMove && s.selection.length > 1 && s.selection.includes(primary)) {
    const ids = s.selection.filter((id) => !!s.doc.items[id])
    if (ids.includes(primary)) return ids
  }
  return [primary]
}

export function beginItemDrag(primary: string, e: ThreeEvent<PointerEvent>) {
  const s = S()
  if (drag) cancelDrag() // nunca deixa um arraste anterior vivo
  const it = s.doc.items[primary]
  if (!it) return
  const planeY = Math.max(0, e.point.y)
  const hit = screenToPlane(e.clientX, e.clientY, planeY)
  if (!hit) return
  // ponto de ancoragem: posição exata do clique relativa ao objeto (sem salto para o centro)
  drag = { ids: dragTargets(primary), primary, base: s.doc, anchor: { x: hit.x - it.x, z: hit.z - it.z }, planeY, moved: false, px: e.clientX, py: e.clientY, took: false }
  s.set({ dragging: true })
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onCancel)
  window.addEventListener('keydown', onKey, true)
  window.addEventListener('blur', onCancel)
}

function onKey(ev: KeyboardEvent) {
  if (ev.key === 'Escape') {
    ev.preventDefault()
    ev.stopPropagation()
    cancelDrag()
  }
}

function blocked(base: ReturnType<typeof S>['doc'], ids: string[], dx: number, dz: number, mode: 'warn' | 'walls' | 'all'): boolean {
  if (mode === 'warn') return false
  const items = { ...base.items }
  for (const id of ids) items[id] = { ...base.items[id], x: base.items[id].x + dx, z: base.items[id].z + dz }
  const doc = { ...base, items }
  for (const id of ids) {
    for (const i of checkItem(doc, items[id])) {
      if (i.code === 'wall') return true
      if (mode === 'all' && i.code === 'overlap') return true
    }
  }
  return false
}

let lastOk = { dx: 0, dz: 0 }

function onMove(ev: PointerEvent) {
  if (!drag) return
  if (ev.buttons === 0) return finishDrag() // pointerup perdido: encerra em vez de seguir o cursor
  const s = S()
  if (!drag.moved) {
    if (Math.hypot(ev.clientX - drag.px, ev.clientY - drag.py) < 4) return
    drag.moved = true
    drag.took = true
    lastOk = { dx: 0, dz: 0 }
    s.checkpoint()
  }
  const hit = screenToPlane(ev.clientX, ev.clientY, drag.planeY)
  if (!hit) return
  const d = drag
  const baseItem = d.base.items[d.primary]
  if (!baseItem) return
  const snapped = snapItemPosition(d.base, baseItem, hit.x - d.anchor.x, hit.z - d.anchor.z, ev.altKey)
  let dx = snapped.x - baseItem.x
  let dz = snapped.z - baseItem.z
  let rot: number | null = d.ids.length === 1 ? (snapped.magnet ? snapped.rot : baseItem.rot) : null
  if (blocked(d.base, d.ids, dx, dz, s.collide)) {
    dx = lastOk.dx
    dz = lastOk.dz
    rot = d.ids.length === 1 ? baseItem.rot : null
  } else lastOk = { dx, dz }
  const ids = d.ids
  s.mutate(
    (cur) => {
      const items = { ...cur.items }
      for (const id of ids) {
        const o = d.base.items[id]
        if (!o || !cur.items[id]) continue
        items[id] = { ...cur.items[id], x: round(o.x + dx), z: round(o.z + dz), ...(id === d.primary && rot !== null ? { rot } : {}) }
      }
      return { ...cur, items }
    },
    { transient: true },
  )
}

function finishDrag() {
  detach()
  const s = S()
  const d = drag
  drag = null
  if (d?.took) s.endGesture()
  s.set({ dragging: false })
}

function onUp() {
  finishDrag()
}

/** Esc / cancelamento: restaura exatamente a posição original. */
export function cancelDrag() {
  detach()
  const s = S()
  const d = drag
  drag = null
  if (d?.took) {
    s.mutate(
      (cur) => {
        const items = { ...cur.items }
        for (const id of d.ids) if (d.base.items[id] && cur.items[id]) items[id] = { ...cur.items[id], x: d.base.items[id].x, z: d.base.items[id].z, rot: d.base.items[id].rot }
        return { ...cur, items }
      },
      { transient: true },
    )
    s.endGesture()
    // remove o checkpoint criado no início do gesto (nada mudou de fato)
    const st = S()
    if (st.past.length && st.past[st.past.length - 1] !== st.doc) {
      const prev = st.past[st.past.length - 1]
      if (JSON.stringify(prev.items) === JSON.stringify(st.doc.items)) S().set({ past: st.past.slice(0, -1) })
    }
  }
  s.set({ dragging: false })
}

function onCancel() {
  cancelDrag()
}

// ---------------------------------------------------------------- arraste de janelas e portas na cena 3D
// Para os lados (ao longo da parede) e, nas janelas, para cima/baixo (peitoril).
let openingDrag: null | { stop: (cancel: boolean) => void } = null

export function beginOpeningDrag(id: string, e: ThreeEvent<PointerEvent>) {
  const s = S()
  openingDrag?.stop(true)
  const o = s.doc.openings[id]
  const w = o && s.doc.walls[o.wallId]
  const { camera, gl } = sceneApi
  if (!o || !w || !camera || !gl) return
  const L = wallLength(w)
  const dir = new THREE.Vector3((w.b.x - w.a.x) / L, 0, (w.b.y - w.a.y) / L)
  const normal = new THREE.Vector3(-dir.z, 0, dir.x)
  const ray = new THREE.Raycaster()
  const cast = (x: number, y: number) => {
    const r = gl.domElement.getBoundingClientRect()
    ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera)
    return ray.ray
  }
  // visto quase de cima, o plano vertical da parede fica instável: aí só move para os lados
  const flat = Math.abs(cast(e.clientX, e.clientY).direction.dot(normal)) < 0.25
  const plane = flat
    ? new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), e.point)
    : new THREE.Plane().setFromNormalAndCoplanarPoint(normal, e.point)
  const read = (x: number, y: number) => {
    const hit = cast(x, y).intersectPlane(plane, new THREE.Vector3())
    return hit ? { u: (hit.x - w.a.x) * dir.x + (hit.z - w.a.y) * dir.z, v: hit.y } : null
  }
  const start = read(e.clientX, e.clientY)
  if (!start) return
  const du = start.u - o.offset
  const dv = start.v - o.sill
  const px = e.clientX
  const py = e.clientY
  let moved = false
  // alturas "de ímã": topo alinhado com as portas e com as outras janelas
  const tops = Object.values(s.doc.openings).filter((x) => x.id !== id).map((x) => (x.type === 'door' ? 0 : x.sill) + x.height)
  const sills = Object.values(s.doc.openings).filter((x) => x.id !== id && x.type === 'window').map((x) => x.sill)

  const move = (ev: PointerEvent) => {
    if (ev.buttons === 0) return stop(false)
    if (!moved) {
      if (Math.hypot(ev.clientX - px, ev.clientY - py) < 4) return
      moved = true
      S().checkpoint()
    }
    const p = read(ev.clientX, ev.clientY)
    if (!p) return
    const fine = ev.altKey || ev.ctrlKey || ev.metaKey
    const step = fine ? 0.01 : 0.05
    let offset = Math.round((p.u - du) / step) * step
    let sill = Math.round((p.v - dv) / step) * step
    if (!fine) {
      if (Math.abs(offset - L / 2) < 0.08) offset = L / 2
      const t = tops.find((h) => Math.abs(sill + o.height - h) < 0.06)
      const b = sills.find((h) => Math.abs(sill - h) < 0.06)
      if (b !== undefined) sill = b
      else if (t !== undefined) sill = t - o.height
    }
    positionOpening(id, { offset, sill: flat ? undefined : sill }, { transient: true })
  }
  const up = () => stop(false)
  const cancel = () => stop(true)
  const key = (ev: KeyboardEvent) => {
    if (ev.key !== 'Escape') return
    ev.preventDefault()
    ev.stopPropagation()
    stop(true)
  }
  const stop = (abort: boolean) => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', cancel)
    window.removeEventListener('blur', cancel)
    window.removeEventListener('keydown', key, true)
    openingDrag = null
    if (moved) {
      if (abort) positionOpening(id, { offset: o.offset, sill: o.sill }, { transient: true })
      S().endGesture()
      if (abort) {
        const st = S()
        if (st.past.length) st.set({ past: st.past.slice(0, -1) })
      }
    }
    S().set({ dragging: false })
  }
  openingDrag = { stop }
  s.set({ dragging: true })
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', cancel)
  window.addEventListener('blur', cancel)
  window.addEventListener('keydown', key, true)
}

export { snapTo, wallLength }
