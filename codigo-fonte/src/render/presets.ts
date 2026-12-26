import type { PhotoSettings, QualityLevel, RenderSettings } from '../types'

export const PHOTO_PRESETS: Record<string, { label: string; desc: string; p: Omit<PhotoSettings, 'preset'> }> = {
  neutro: { label: 'Neutro', desc: 'Sem correções, apenas tone mapping.', p: { ev: 0, temp: 0, tint: 0, contrast: 1, saturation: 1, vignette: 0, sharpen: 0.1, dof: false, focus: 4, aperture: 0.3, tone: 'aces', bloom: 0 } },
  imobiliaria: { label: 'Fotografia imobiliária', desc: 'Claro, arejado, cores vivas e nitidez alta.', p: { ev: 0.35, temp: 0.05, tint: 0, contrast: 1.06, saturation: 1.1, vignette: 0, sharpen: 0.35, dof: false, focus: 4, aperture: 0.2, tone: 'neutral', bloom: 0.08 } },
  interiores: { label: 'Fotografia de interiores', desc: 'Luz suave, contraste moderado e vinheta discreta.', p: { ev: 0.15, temp: 0.02, tint: 0, contrast: 1.18, saturation: 1.03, vignette: 0.14, sharpen: 0.14, dof: false, focus: 3.5, aperture: 0.25, tone: 'agx', bloom: 0.1 } },
  arquitetura: { label: 'Apresentação de arquitetura', desc: 'Contraste forte, cores sóbrias e linhas nítidas.', p: { ev: -0.1, temp: -0.04, tint: 0, contrast: 1.18, saturation: 0.95, vignette: 0.1, sharpen: 0.4, dof: false, focus: 6, aperture: 0.15, tone: 'agx', bloom: 0.05 } },
  catalogo: { label: 'Imagens de catálogo', desc: 'Fundo limpo, foco no objeto com desfoque de fundo.', p: { ev: 0.25, temp: 0, tint: 0, contrast: 1.05, saturation: 1.08, vignette: 0.05, sharpen: 0.3, dof: true, focus: 3, aperture: 0.45, tone: 'neutral', bloom: 0.05 } },
  decoracao: { label: 'Apresentação de decoração', desc: 'Tons quentes, saturação rica e profundidade de campo.', p: { ev: 0.1, temp: 0.2, tint: 0.02, contrast: 1.1, saturation: 1.15, vignette: 0.22, sharpen: 0.2, dof: true, focus: 3, aperture: 0.35, tone: 'aces', bloom: 0.15 } },
}

/** Calibração de exposição aplicada a todas as imagens (evita paredes estouradas). */
export const BASE_EXPOSURE = 0.85

export const DEFAULT_PHOTO: PhotoSettings = { preset: 'interiores', ...PHOTO_PRESETS.interiores.p, dof: false }

export const DEFAULT_RENDER: RenderSettings = {
  quality: 'medium',
  lat: -23.55,
  lon: -46.63,
  date: '2026-12-21',
  north: 0,
  sunMode: 'auto',
  sunAz: 90,
  sunAlt: 40,
  sunColor: null,
  skyIntensity: 1,
  shadowSoft: 0.5,
  shadowRes: 'auto',
  shadowDist: 40,
  windowLight: true,
  outdoor: 'garden',
  horizon: '#cfd9e6',
  reflections: true,
  ao: true,
  aoIntensity: 1,
  photo: DEFAULT_PHOTO,
}

export interface QualityCfg {
  label: string
  desc: string
  dpr: number
  shadowRes: number
  post: boolean
  ao: 'off' | 'Low' | 'Medium' | 'High' | 'Ultra'
  smaa: boolean
  probe: boolean
  probeRes: number
  windowLights: number
  lightShadows: number
  mirrors: number
  floorRefl: boolean
  reflRes: number
  bloom: boolean
  dof: boolean
  /** amostras MSAA no pós-processamento (reduz o cintilar de bordas finas) */
  msaa: number
  /** subquadros de suavização na exportação */
  samples: number
  aniso: number
}

export const QUALITY: Record<QualityLevel, QualityCfg> = {
  fast: { label: 'Econômico', desc: 'Pré-visualização: sombras simples, resolução reduzida, sem pós-processamento.', dpr: 0.75, shadowRes: 1024, post: false, ao: 'off', smaa: false, probe: false, probeRes: 64, windowLights: 0, lightShadows: 0, mirrors: 1, floorRefl: false, reflRes: 384, bloom: false, dof: false, msaa: 0, samples: 1, aniso: 2 },
  medium: { label: 'Médio', desc: 'PBR, sombras melhores, espelhos e pisos polidos refletindo a cena, luz de janela, AO leve (contato móvel/piso) e correção de cor.', dpr: 1, shadowRes: 2048, post: true, ao: 'Low', smaa: true, probe: true, probeRes: 128, windowLights: 4, lightShadows: 0, mirrors: 2, floorRefl: true, reflRes: 768, bloom: false, dof: false, msaa: 2, samples: 4, aniso: 4 },
  high: { label: 'Alto', desc: 'Ambient Occlusion, espelhos e pisos polidos refletindo a cena, SMAA, sombras de luminárias.', dpr: 1.25, shadowRes: 4096, post: true, ao: 'Medium', smaa: true, probe: true, probeRes: 256, windowLights: 8, lightShadows: 2, mirrors: 3, floorRefl: true, reflRes: 1024, bloom: true, dof: true, msaa: 4, samples: 8, aniso: 8 },
  ultra: { label: 'Ultra', desc: 'Máximo: AO de alta qualidade, reflexos em 1024 px, bloom, profundidade de campo, 16 amostras na exportação.', dpr: 2, shadowRes: 4096, post: true, ao: 'High', smaa: true, probe: true, probeRes: 512, windowLights: 12, lightShadows: 4, mirrors: 4, floorRefl: true, reflRes: 1536, bloom: true, dof: true, msaa: 4, samples: 16, aniso: 16 },
  cinematic: { label: 'Cinematográfico', desc: 'Prioriza a imagem final: AO máximo, sombras de todas as luminárias próximas, reflexos em 2048 px, bloom e profundidade de campo, 32 amostras na exportação. Pesado: só para renderizar.', dpr: 2, shadowRes: 4096, post: true, ao: 'Ultra', smaa: true, probe: true, probeRes: 512, windowLights: 16, lightShadows: 6, mirrors: 6, floorRefl: true, reflRes: 2048, bloom: true, dof: true, msaa: 4, samples: 32, aniso: 16 },
}
