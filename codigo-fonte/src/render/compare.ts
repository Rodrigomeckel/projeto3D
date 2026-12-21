import { createStore, type StoreApi } from 'zustand'
import { mainStore, type Store } from '../store/useStore'
import { applyStyleToDoc, STYLE_BY_ID } from '../styles/interiorStyles'
import { getMaterialDef } from '../materials/library'
import { pointInPoly, roomPoly } from '../utils/poly'
import type { MatRef, ProjectDoc } from '../types'
import { useRenderUI } from './ui'
import type { QualityLevel } from '../types'
import { updateRender } from './actions'

export type VariantSpec =
  | { kind: 'floor'; mat: string }
  | { kind: 'wall'; mat: string; color?: string }
  | { kind: 'wood'; tone: 'light' | 'dark' }
  | { kind: 'light'; k: number }
  | { kind: 'style'; id: string }
  | { kind: 'quality'; a: QualityLevel; b: QualityLevel }

const isWood = (m?: MatRef) => !!m && getMaterialDef(m.id).category === 'Madeira'

/** Gera o projeto alternativo (função pura, sem tocar no original). */
export function buildVariant(doc: ProjectDoc, spec: VariantSpec): ProjectDoc {
  switch (spec.kind) {
    case 'floor': {
      const rooms = Object.fromEntries(Object.entries(doc.rooms).map(([id, r]) => [id, { ...r, floor: { id: spec.mat } }]))
      return { ...doc, rooms }
    }
    case 'wall': {
      const walls = { ...doc.walls }
      const mat: MatRef = spec.color ? { id: spec.mat, color: spec.color } : { id: spec.mat }
      for (const r of Object.values(doc.rooms)) {
        const p = roomPoly(r)
        for (const w of Object.values(doc.walls)) {
          const dx = w.b.x - w.a.x
          const dy = w.b.y - w.a.y
          const L = Math.hypot(dx, dy)
          if (L < 0.2) continue
          const mid = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }
          const n = { x: -dy / L, y: dx / L }
          const off = w.thickness / 2 + 0.12
          const cur = walls[w.id]
          if (pointInPoly({ x: mid.x + n.x * off, y: mid.y + n.y * off }, p)) walls[w.id] = { ...cur, matA: mat }
          else if (pointInPoly({ x: mid.x - n.x * off, y: mid.y - n.y * off }, p)) walls[w.id] = { ...cur, matB: mat }
        }
      }
      return { ...doc, walls }
    }
    case 'wood': {
      const id = spec.tone === 'light' ? 'wood-oak-light' : 'wood-ebony'
      const items = Object.fromEntries(Object.entries(doc.items).map(([k, it]) => [k, { ...it, mat: isWood(it.mat) ? { id } : it.mat, mat2: it.mat2 && isWood(it.mat2) ? { id } : it.mat2 }]))
      const rooms = Object.fromEntries(Object.entries(doc.rooms).map(([k, r]) => [k, isWood(r.floor) ? { ...r, floor: { id } } : r]))
      return { ...doc, items, rooms }
    }
    case 'light': {
      const items = Object.fromEntries(Object.entries(doc.items).map(([k, it]) => [k, it.lightK !== undefined || /luz|plafon|spot|lustre|pendente|arandela|abajur|fita|lumin/i.test(it.catalogId) ? { ...it, lightK: spec.k } : it]))
      return { ...doc, items }
    }
    case 'quality':
      return doc
    case 'style': {
      const st = STYLE_BY_ID[spec.id]
      return st ? applyStyleToDoc(doc, st, { walls: true, floors: true, ceilings: true, lights: true, furniture: false, roomIds: [] }) : doc
    }
  }
}

let vStore: StoreApi<Store> | null = null
let unsub: (() => void) | null = null
let baseDoc: ProjectDoc | null = null

export const getVariantStore = () => vStore

export function startCompare(spec: VariantSpec, label: string) {
  stopCompare(false)
  baseDoc = mainStore.getState().doc
  const doc = buildVariant(baseDoc, spec)
  vStore = createStore<Store>()(() => ({ ...mainStore.getState(), doc }))
  unsub = mainStore.subscribe((s) => {
    if (vStore) vStore.setState({ ...s, doc: vStore.getState().doc })
  })
  if (spec.kind === 'quality') updateRender({ quality: spec.a })
  useRenderUI.getState().set({ compare: true, compareLabel: label, split: 0.5, compareQ: spec.kind === 'quality' ? spec.b : null })
}

export function stopCompare(resetUI = true) {
  unsub?.()
  unsub = null
  vStore = null
  baseDoc = null
  if (resetUI) useRenderUI.getState().set({ compare: false, compareLabel: '', compareQ: null })
}

/** Confirma: aplica a variante ao projeto (com desfazer). O projeto original só muda aqui. */
export function applyVariant() {
  if (!vStore) return
  const cq = useRenderUI.getState().compareQ
  if (cq) {
    updateRender({ quality: cq })
    stopCompare()
    return
  }
  const v = vStore.getState().doc
  const S = mainStore.getState()
  S.mutate((d) => ({ ...d, walls: v.walls, rooms: v.rooms, items: v.items }))
  S.toast('Variante aplicada ao projeto. Use Ctrl+Z para desfazer.', 'success')
  stopCompare()
}
