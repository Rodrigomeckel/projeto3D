import { createContext } from 'react'
import { create } from 'zustand'

/** true dentro da segunda cena (variante) da comparação lado a lado */
export const VariantCtx = createContext(false)

export type RenderTab = 'cameras' | 'light' | 'materials' | 'quality' | 'export' | 'photo' | 'compare'

/** Estado de interface do renderizador (não vai para o projeto). */
interface RenderUI {
  tab: RenderTab
  panel: boolean
  /** parâmetros vivos da câmera atual */
  focal: number
  shift: number
  camEv: number
  camDof: boolean
  focus: number
  aperture: number
  fps: number
  slowSince: number | null
  recommend: string | null
  exporting: boolean
  /** exibe o canvas do path tracer convergindo durante a tarefa */
  ptLive: boolean
  busy: null | { label: string; progress: number; cancel: boolean }
  // comparação
  compare: boolean
  /** nível de qualidade da camada "variante" na comparação de qualidade */
  compareQ: import('../types').QualityLevel | null
  compareDoc: any | null
  compareLabel: string
  split: number
  // sequência
  seqPlaying: boolean
  seqT: number
  recording: boolean
  panoView: string | null
  preview: null | { kind: 'image' | 'pano' | 'video'; url: string; name: string; blob: Blob; width?: number; height?: number; recId?: string }
  set: (p: Partial<RenderUI>) => void
}

export const useRenderUI = create<RenderUI>()((set) => ({
  tab: 'cameras',
  panel: true,
  focal: 29,
  shift: 0,
  camEv: 0,
  camDof: false,
  focus: 4,
  aperture: 0.3,
  fps: 60,
  slowSince: null,
  recommend: null,
  exporting: false,
  ptLive: false,
  busy: null,
  compare: false,
  compareQ: null,
  compareDoc: null,
  compareLabel: '',
  split: 0.5,
  seqPlaying: false,
  seqT: 0,
  recording: false,
  panoView: null,
  preview: null,
  set: (p) => set(p),
}))

export const focalToFov = (f: number) => (2 * Math.atan(12 / f) * 180) / Math.PI
export const fovToFocal = (fov: number) => 12 / Math.tan((fov * Math.PI) / 360)
