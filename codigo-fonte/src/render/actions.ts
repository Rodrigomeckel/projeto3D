import { useStore } from '../store/useStore'
import { uid } from '../utils/id'
import { DEFAULT_RENDER, PHOTO_PRESETS } from './presets'
import type { PanoPoint, PhotoSettings, RenderSettings, SavedCamera, SeqStep } from '../types'

const S = () => useStore.getState()
const cur = () => S().doc.render ?? DEFAULT_RENDER

export function updateRender(patch: Partial<RenderSettings>, key = 'render') {
  S().mutate((d) => ({ ...d, render: { ...(d.render ?? DEFAULT_RENDER), ...patch } }), { key })
}

export function updatePhoto(patch: Partial<PhotoSettings>, key = 'photo') {
  S().mutate((d) => {
    const r = d.render ?? DEFAULT_RENDER
    return { ...d, render: { ...r, photo: { ...r.photo, ...patch } } }
  }, { key })
}

export function applyPhotoPreset(id: string) {
  const p = PHOTO_PRESETS[id]
  if (!p) return
  S().mutate((d) => {
    const r = d.render ?? DEFAULT_RENDER
    return { ...d, render: { ...r, photo: { preset: id, ...p.p } } }
  })
}

export function setHour(h: number) {
  S().mutate((d) => ({ ...d, settings: { ...d.settings, hour: h } }), { key: 'hour' })
  if (S().night) S().set({ night: false })
}

export const cameras = () => S().doc.cameras ?? []

export function addCamera(c: Omit<SavedCamera, 'id'>): SavedCamera {
  const cam = { ...c, id: uid('cam') }
  S().mutate((d) => ({ ...d, cameras: [...(d.cameras ?? []), cam] }))
  return cam
}
export function updateCamera(id: string, patch: Partial<SavedCamera>) {
  S().mutate((d) => ({ ...d, cameras: (d.cameras ?? []).map((c) => (c.id === id ? { ...c, ...patch } : c)) }), { key: 'cam' + id })
}
export function deleteCamera(id: string) {
  S().mutate((d) => ({ ...d, cameras: (d.cameras ?? []).filter((c) => c.id !== id), sequence: (d.sequence ?? []).filter((s) => s.camId !== id) }))
}

export function addSeqStep(camId: string, extra?: Partial<SeqStep>) {
  const st: SeqStep = { id: uid('seq'), camId, duration: 4, hold: 1, ease: 'smooth', poi: null, ...extra }
  S().mutate((d) => ({ ...d, sequence: [...(d.sequence ?? []), st] }))
}
export function updateSeqStep(id: string, patch: Partial<SeqStep>) {
  S().mutate((d) => ({ ...d, sequence: (d.sequence ?? []).map((s) => (s.id === id ? { ...s, ...patch } : s)) }), { key: 'seq' + id })
}
export function removeSeqStep(id: string) {
  S().mutate((d) => ({ ...d, sequence: (d.sequence ?? []).filter((s) => s.id !== id) }))
}
export function moveSeqStep(id: string, dir: -1 | 1) {
  S().mutate((d) => {
    const a = [...(d.sequence ?? [])]
    const i = a.findIndex((s) => s.id === id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= a.length) return d
    ;[a[i], a[j]] = [a[j], a[i]]
    return { ...d, sequence: a }
  })
}

export function addPano(p: Omit<PanoPoint, 'id'>): PanoPoint {
  const pano = { ...p, id: uid('pano') }
  S().mutate((d) => ({ ...d, panos: [...(d.panos ?? []), pano] }))
  return pano
}
export function updatePano(id: string, patch: Partial<PanoPoint>) {
  S().mutate((d) => ({ ...d, panos: (d.panos ?? []).map((p) => (p.id === id ? { ...p, ...patch } : p)) }), { key: 'pano' + id })
}
export function deletePano(id: string) {
  S().mutate((d) => ({ ...d, panos: (d.panos ?? []).filter((p) => p.id !== id) }))
}
export { cur as currentRender }
