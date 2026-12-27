// Redimensionar um móvel puxando as bordas: o lado oposto fica parado. Usado pela planta e pelo 3D.
import { useStore } from '../store/useStore'
import type { Item } from '../types'
import { DEG, round } from './geometry'

/** hx/hz: -1, 0 ou 1 = qual lado (ou canto) está sendo puxado */
export const HANDLES: Array<[number, number]> = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]]

const toLocal = (it: Item, x: number, z: number) => {
  const c = Math.cos(it.rot * DEG)
  const s = Math.sin(it.rot * DEG)
  return { x: (x - it.x) * c - (z - it.z) * s, z: (x - it.x) * s + (z - it.z) * c }
}

export function handlePoint(it: Item, hx: number, hz: number) {
  const c = Math.cos(it.rot * DEG)
  const s = Math.sin(it.rot * DEG)
  const lx = (hx * it.w) / 2
  const lz = (hz * it.d) / 2
  return { x: it.x + lx * c + lz * s, z: it.z - lx * s + lz * c }
}

type Read = (clientX: number, clientY: number) => { x: number; z: number } | null

export function startResize(id: string, hx: number, hz: number, clientX: number, clientY: number, read: Read) {
  const st = useStore.getState()
  const base = st.doc
  const it = base.items[id]
  const p0 = read(clientX, clientY)
  if (!it || !p0) return
  const l0 = toLocal(it, p0.x, p0.z)
  let moved = false

  const move = (ev: PointerEvent) => {
    if (ev.buttons === 0) return stop(false)
    const p = read(ev.clientX, ev.clientY)
    if (!p) return
    if (!moved) {
      if (Math.hypot(ev.clientX - clientX, ev.clientY - clientY) < 3) return
      moved = true
      useStore.getState().checkpoint()
    }
    const l = toLocal(it, p.x, p.z)
    const step = ev.altKey || !base.settings.snap ? 0.01 : 0.05
    const size = (v: number) => Math.max(0.05, round(Math.round(v / step) * step))
    const w = hx ? size(it.w + hx * (l.x - l0.x)) : it.w
    const d = hz ? size(it.d + hz * (l.z - l0.z)) : it.d
    const sx = (hx * (w - it.w)) / 2
    const sz = (hz * (d - it.d)) / 2
    const c = Math.cos(it.rot * DEG)
    const s = Math.sin(it.rot * DEG)
    useStore.getState().mutate((cur) => (cur.items[id] ? { ...cur, items: { ...cur.items, [id]: { ...cur.items[id], w, d, x: round(it.x + sx * c + sz * s), z: round(it.z - sx * s + sz * c) } } } : cur), { transient: true })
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
    if (moved) {
      if (abort) useStore.setState({ doc: base })
      useStore.getState().endGesture()
    }
    useStore.getState().set({ dragging: false })
  }
  st.set({ dragging: true })
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', cancel)
  window.addEventListener('blur', cancel)
  window.addEventListener('keydown', key, true)
}
