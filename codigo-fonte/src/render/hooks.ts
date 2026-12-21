import { useStore } from '../store/useStore'
import { DEFAULT_RENDER, QUALITY, type QualityCfg } from './presets'
import type { QualityLevel, RenderSettings } from '../types'
import { skyState, type SkyState } from './solar'
import { useContext } from 'react'
import { VariantCtx, useRenderUI } from './ui'

export function useRenderSettings(): RenderSettings {
  return useStore((s) => s.doc.render) ?? DEFAULT_RENDER
}

const ORDER: QualityLevel[] = ['fast', 'medium', 'high', 'ultra', 'cinematic']

/** Configuração de qualidade efetiva para o modo atual. Os modos de edição usam um perfil leve. */
export function useQuality(): QualityCfg & { level: QualityLevel; active: boolean } {
  const r = useRenderSettings()
  const mode = useStore((s) => s.mode)
  const active = mode === 'render' || mode === 'presentation' || mode === 'walk'
  const variant = useContext(VariantCtx)
  const cq = useRenderUI((s) => s.compareQ)
  let level = variant && cq ? cq : r.quality
  if (mode === 'walk' && ORDER.indexOf(level) > 2) level = 'high'
  if (!active) {
    return { ...QUALITY.fast, dpr: 1.25, shadowRes: 2048, level: 'fast', active: false }
  }
  return { ...QUALITY[level], level, active: true }
}

/** Hora efetiva (o botão Noite força 22h) e estado do céu. */
export function useSky(): SkyState & { hour: number } {
  const r = useRenderSettings()
  const night = useStore((s) => s.night)
  const h0 = useStore((s) => s.doc.settings.hour)
  const hour = night ? 22 : h0
  return { ...skyState(r, hour), hour }
}
