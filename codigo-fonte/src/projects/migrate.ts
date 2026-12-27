import type { ProjectDoc } from '../types'
import { DEFAULT_RENDER, PHOTO_PRESETS } from '../render/presets'
import { DEFAULT_CALC, DEFAULT_SETTINGS, newDoc } from '../store/defaults'

/** Valida e completa um projeto vindo do disco/importação. Lança erro com mensagem compreensível. */
export function migrateDoc(raw: unknown): ProjectDoc {
  if (!raw || typeof raw !== 'object') throw new Error('O arquivo não contém um projeto válido.')
  const r = raw as Partial<ProjectDoc> & Record<string, unknown>
  if (typeof r.schema !== 'number') throw new Error('Arquivo sem versão de projeto: não parece ter sido exportado pelo Studio Arch 3D.')
  if (r.schema > 4) throw new Error('Este projeto foi criado em uma versão mais nova do programa.')
  const base = newDoc(typeof r.name === 'string' ? r.name : 'Projeto importado')
  const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, never>) : {})
  const doc: ProjectDoc = {
    ...base,
    id: typeof r.id === 'string' ? r.id : base.id,
    createdAt: typeof r.createdAt === 'number' ? r.createdAt : base.createdAt,
    updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : base.updatedAt,
    settings: { ...DEFAULT_SETTINGS, ...obj(r.settings), thickness: { ...DEFAULT_SETTINGS.thickness, ...obj(obj(r.settings).thickness) } } as ProjectDoc['settings'],
    walls: obj(r.walls),
    openings: obj(r.openings),
    rooms: obj(r.rooms),
    dividers: obj(r.dividers),
    items: obj(r.items),
    dims: obj(r.dims),
    render: { ...DEFAULT_RENDER, ...obj(r.render), photo: { ...DEFAULT_RENDER.photo, ...obj(obj(r.render).photo) } } as ProjectDoc['render'],
    cameras: Array.isArray(r.cameras) ? r.cameras : [],
    sequence: Array.isArray(r.sequence) ? r.sequence : [],
    panos: Array.isArray(r.panos) ? r.panos : [],
    appliedStyle: typeof r.appliedStyle === 'string' ? r.appliedStyle : undefined,
    connections: Array.isArray(r.connections) ? r.connections : undefined,
    views: Array.isArray(r.views) ? r.views : [],
    calc: { ...DEFAULT_CALC, ...obj(r.calc), prices: { ...DEFAULT_CALC.prices, ...obj(obj(r.calc).prices) } } as ProjectDoc['calc'],
  }
  // projetos salvos com o padrão antigo de "Fotografia de interiores" passam para o novo (menos estourado)
  const ph = doc.render?.photo
  const oldDefaults = [['aces', 0.12, 1.08, 1.04], ['agx', 0.04, 1.2, 1.1]]
  if (ph && ph.preset === 'interiores' && oldDefaults.some(([tone, temp, contrast, sat]) => ph.tone === tone && ph.temp === temp && ph.contrast === contrast && ph.saturation === sat)) {
    const p = PHOTO_PRESETS.interiores.p
    doc.render = { ...doc.render!, photo: { ...ph, tone: p.tone, temp: p.temp, contrast: p.contrast, saturation: p.saturation, vignette: p.vignette, sharpen: p.sharpen } }
  }
  // descarta aberturas órfãs
  for (const [id, o] of Object.entries(doc.openings)) if (!doc.walls[o.wallId]) delete doc.openings[id]
  return doc
}
