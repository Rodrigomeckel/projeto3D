import { createContext, useContext } from 'react'
import { create, useStore as useZustand, type StoreApi } from 'zustand'
import type { EntityKind, MatRef, ProjectDoc, RoomType } from '../types'
import { newDoc } from './defaults'
import { reconcileRooms } from '../utils/reconcile'

/** Limites do zoom da câmera no passeio (rodinha do mouse). */
export const WALK_ZOOM = { min: 0.6, max: 3 }

export type Tool = 'select' | 'wall' | 'room' | 'polyroom' | 'door' | 'window' | 'erase' | 'place' | 'paint' | 'measure'
export type WallMode = 'free' | 'h' | 'v' | 'diag'
export type MeasureMode = 'distance' | 'area'
export type ViewMode = 'edit' | 'maquete' | 'cut' | 'presentation' | 'render' | 'walk'
export type Layout = 'plan' | '3d' | 'split'
export type SidebarTab =
  | 'construction'
  | 'walls'
  | 'doors'
  | 'windows'
  | 'floors'
  | 'laundry'
  | 'joinery'
  | 'styles'
  | 'imported'
  | 'ceilings'
  | 'furniture'
  | 'kitchen'
  | 'bathroom'
  | 'lighting'
  | 'decor'
  | 'materials'
export type ModalName = 'projects' | 'settings' | 'calculator' | 'export' | 'tutorial' | 'shortcuts' | 'about' | 'validation' | 'cloud' | 'planimport' | null
export type CameraCmdName = 'top' | 'iso' | 'front' | 'side' | 'facade' | 'interior' | 'view' | 'fit'
export interface CameraCmd {
  name: CameraCmdName
  id?: string
  ts: number
}
export interface Toast {
  id: number
  kind: 'info' | 'error' | 'success'
  text: string
}
export type SaveStatus = 'saved' | 'saving' | 'dirty' | 'error'
export type MatTarget = 'A' | 'B' | 'both'

export interface Store {
  // ----- documento e histórico -----
  doc: ProjectDoc
  past: ProjectDoc[]
  future: ProjectDoc[]
  lastKey: string | null
  lastTs: number
  dirty: boolean
  saveStatus: SaveStatus
  lastSavedAt: number | null
  /** visualizando o projeto do par ao vivo: nenhuma edição é aplicada nem salva */
  readOnly: boolean
  remote: { id: string; owner: string; ownerName: string; localId: string; name: string; version: number } | null

  // ----- UI -----
  tool: Tool
  wallKind: 'external' | 'internal' | 'partition'
  wallMode: WallMode
  measureMode: MeasureMode
  cutHeight: number
  /** mostrar dimensões de todos os móveis no 3D (o selecionado sempre mostra) */
  showItemDims: boolean
  /** objetos ocultos temporariamente (não são excluídos) */
  hiddenIds: string[]
  itemFilter: 'all' | 'furniture' | 'decor' | 'lighting' | 'structure'
  /** ferramenta de transformação 3D do móvel selecionado */
  gizmo: 'off' | 'translate' | 'rotate' | 'scale'
  /** movimentação em grupo da seleção múltipla (ação explícita) */
  groupMove: boolean
  /** colisão ao arrastar: avisa / bloqueia paredes / bloqueia paredes e móveis */
  collide: 'warn' | 'walls' | 'all'
  /** alterna dia/noite (sobrepõe a hora do projeto) */
  night: boolean
  /** estilo em pré-visualização */
  stylePreview: string | null
  doorStyle: string
  windowStyle: string
  placeId: string | null
  roomType: RoomType
  brush: MatRef | null
  brushWallSide: MatTarget
  selection: string[]
  layout: Layout
  mode: ViewMode
  tab: SidebarTab
  ceilingOverride: boolean | null
  showGrid: boolean
  showDims: boolean
  walk: { speed: number; eye: number; zoom: number }
  modal: ModalName
  cameraCmd: CameraCmd | null
  dragging: boolean
  toasts: Toast[]
  leftOpen: boolean
  rightOpen: boolean
  tutorialStep: number
  webglError: string | null
  hint: string
  walkLocked: boolean
  walkTour: boolean
  customModelsVersion: number

  // ----- ações básicas -----
  setDoc: (doc: ProjectDoc, opts?: { resetHistory?: boolean }) => void
  mutate: (fn: (d: ProjectDoc) => ProjectDoc, opts?: { key?: string; transient?: boolean }) => void
  checkpoint: () => void
  endGesture: () => void
  undo: () => void
  redo: () => void
  set: (p: Partial<Store>) => void
  select: (ids: string[], additive?: boolean) => void
  toast: (text: string, kind?: Toast['kind']) => void
  sendCamera: (name: CameraCmdName, id?: string) => void
  markSaved: (t: number) => void
}

let toastId = 1

export const mainStore = create<Store>()((set, get) => ({
  doc: newDoc(),
  past: [],
  future: [],
  lastKey: null,
  lastTs: 0,
  dirty: false,
  saveStatus: 'saved',
  lastSavedAt: null,
  readOnly: false,
  remote: null,

  tool: 'select',
  wallKind: 'internal',
  wallMode: 'free',
  measureMode: 'distance',
  cutHeight: 1.2,
  showItemDims: false,
  hiddenIds: [],
  itemFilter: 'all',
  gizmo: 'translate',
  groupMove: false,
  collide: 'warn',
  night: false,
  stylePreview: null,
  doorStyle: 'door-80',
  windowStyle: 'win-120',
  placeId: null,
  roomType: 'sala',
  brush: null,
  brushWallSide: 'both',
  selection: [],
  layout: 'split',
  mode: 'edit',
  tab: 'construction',
  ceilingOverride: null,
  showGrid: true,
  showDims: true,
  walk: { speed: 1.5, eye: 1.65, zoom: 1 },
  modal: null,
  cameraCmd: null,
  dragging: false,
  toasts: [],
  leftOpen: true,
  rightOpen: true,
  tutorialStep: 0,
  webglError: null,
  hint: '',
  walkLocked: false,
  walkTour: false,
  customModelsVersion: 0,

  setDoc: (doc, opts) =>
    set((s) => ({
      doc: opts?.resetHistory ? reconcileRooms(doc) : doc,
      past: opts?.resetHistory ? [] : s.past,
      future: opts?.resetHistory ? [] : s.future,
      selection: opts?.resetHistory ? [] : s.selection,
      lastKey: null,
      dirty: false,
      saveStatus: 'saved',
    })),

  mutate: (fn, opts) => {
    const s = get()
    if (s.readOnly) return
    let next = fn(s.doc)
    if (next === s.doc) return
    // parede ou divisão mudou: atualiza os ambientes no mesmo passo do desfazer
    if (!opts?.transient && (next.walls !== s.doc.walls || next.dividers !== s.doc.dividers)) next = reconcileRooms(next)
    const now = Date.now()
    const coalesce = !!opts?.key && opts.key === s.lastKey && now - s.lastTs < 900
    const pushHistory = !opts?.transient && !coalesce
    set({
      doc: next,
      past: pushHistory ? [...s.past.slice(-119), s.doc] : s.past,
      future: opts?.transient ? s.future : [],
      lastKey: opts?.key ?? null,
      lastTs: now,
      dirty: true,
      saveStatus: 'dirty',
    })
  },

  checkpoint: () => {
    const s = get()
    set({ past: [...s.past.slice(-119), s.doc], future: [], lastKey: null })
  },

  endGesture: () => {
    const s = get()
    const before = s.past[s.past.length - 1]
    if (before === s.doc) return set({ past: s.past.slice(0, -1) })
    // fim de um arraste de parede
    if (before && before.walls !== s.doc.walls) {
      const doc = reconcileRooms(s.doc)
      if (doc !== s.doc) set({ doc })
    }
  },

  undo: () => {
    const s = get()
    if (s.readOnly || !s.past.length) return
    const prev = s.past[s.past.length - 1]
    set({
      doc: prev,
      past: s.past.slice(0, -1),
      future: [s.doc, ...s.future].slice(0, 120),
      lastKey: null,
      dirty: true,
      saveStatus: 'dirty',
      selection: s.selection.filter((id) => exists(prev, id)),
    })
  },

  redo: () => {
    const s = get()
    if (s.readOnly || !s.future.length) return
    const nxt = s.future[0]
    set({
      doc: nxt,
      past: [...s.past, s.doc],
      future: s.future.slice(1),
      lastKey: null,
      dirty: true,
      saveStatus: 'dirty',
      selection: s.selection.filter((id) => exists(nxt, id)),
    })
  },

  set: (p) => set(p as Partial<Store>),

  select: (ids, additive) =>
    set((s) => {
      let next = ids
      if (additive) {
        const cur = new Set(s.selection)
        for (const id of ids) {
          if (cur.has(id)) cur.delete(id)
          else cur.add(id)
        }
        next = [...cur]
      }
      // "Mover grupo" só existe enquanto há 2+ itens selecionados
      const oneRoom = next.length === 1 && !!s.doc.rooms[next[0]] && s.tool === 'select' && s.mode === 'edit' && s.tab !== 'ceilings'
      return { selection: next, ...(oneRoom ? { tab: 'floors' as const, leftOpen: true } : {}), ...(next.length < 2 && s.groupMove ? { groupMove: false } : {}) }
    }),

  toast: (text, kind = 'info') => {
    const id = toastId++
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, text }] }))
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), kind === 'error' ? 6000 : 3500)
  },

  sendCamera: (name, id) => set({ cameraCmd: { name, id, ts: Date.now() } }),

  markSaved: (t) => set({ saveStatus: 'saved', dirty: false, lastSavedAt: t }),
}))

/** Permite que uma segunda cena (variante da comparação) leia outro projeto sem alterar os componentes. */
export const StoreCtx = createContext<StoreApi<Store> | null>(null)
function useStoreHook<T>(selector?: (s: Store) => T) {
  const api = useContext(StoreCtx) ?? mainStore
  return useZustand(api, selector as (s: Store) => T)
}
export const useStore = Object.assign(useStoreHook, {
  getState: mainStore.getState,
  setState: mainStore.setState,
  subscribe: mainStore.subscribe,
  getInitialState: mainStore.getInitialState,
}) as unknown as typeof mainStore

export function exists(d: ProjectDoc, id: string) {
  return !!(d.walls[id] || d.openings[id] || d.rooms[id] || d.items[id] || d.dims?.[id])
}

export function entityKind(d: ProjectDoc, id: string): EntityKind | null {
  if (d.walls[id]) return 'wall'
  if (d.openings[id]) return 'opening'
  if (d.rooms[id]) return 'room'
  if (d.items[id]) return 'item'
  if (d.dims?.[id]) return 'dim'
  return null
}

export function isCeilingVisible(): boolean {
  const s = useStore.getState()
  if (s.ceilingOverride !== null) return s.ceilingOverride
  return s.mode === 'walk' || s.mode === 'render' || s.mode === 'presentation'
}
