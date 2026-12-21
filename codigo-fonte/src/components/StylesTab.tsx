import { useState } from 'react'
import { useStore } from '../store/useStore'
import { STYLES, applyStyleToDoc, type InteriorStyle, type StyleOpts } from '../styles/interiorStyles'
import { Toggle } from './ui'
import type { ProjectDoc } from '../types'

let beforeDoc: ProjectDoc | null = null

export function startStylePreview(st: InteriorStyle, o: StyleOpts) {
  const S = useStore.getState()
  if (S.stylePreview && beforeDoc) {
    // troca de estilo durante a pré-visualização: parte sempre do projeto original
    S.mutate(() => beforeDoc!, { transient: true })
  } else {
    beforeDoc = S.doc
    S.checkpoint()
  }
  S.mutate((d) => applyStyleToDoc(d, st, o), { transient: true })
  S.set({ stylePreview: st.id })
}

export function confirmStylePreview() {
  const S = useStore.getState()
  beforeDoc = null
  S.set({ stylePreview: null })
  S.toast('Estilo aplicado. Use Ctrl+Z para desfazer.', 'success')
}

export function cancelStylePreview() {
  const S = useStore.getState()
  if (beforeDoc) {
    const b = beforeDoc
    S.mutate(() => b, { transient: true })
    S.endGesture()
  }
  beforeDoc = null
  S.set({ stylePreview: null })
}

export function StylesTab() {
  const preview = useStore((s) => s.stylePreview)
  const rooms = useStore((s) => s.doc.rooms)
  const sel = useStore((s) => s.selection)
  const applied = useStore((s) => s.doc.appliedStyle)
  const selRooms = sel.filter((id) => rooms[id])
  const [o, setO] = useState({ walls: true, floors: true, ceilings: true, lights: true, furniture: false })
  const [open, setOpen] = useState<string | null>('moderno')
  const opts: StyleOpts = { ...o, roomIds: selRooms }
  return (
    <div data-testid="styles-tab">
      <div className="section-title !mt-0">Estilos de interiores</div>
      <p className="mb-2 text-[11px] leading-relaxed text-[var(--muted)]">
        Escolha um estilo e clique em <b className="text-white/70">Pré-visualizar</b>. Nada é definitivo até você confirmar. {selRooms.length ? `Escopo: ${selRooms.length} ambiente(s) selecionado(s).` : 'Escopo: todos os ambientes (selecione um ambiente para limitar).'}
      </p>
      <div className="mb-2 space-y-0.5 rounded-lg border border-white/10 p-2">
        <Toggle label="Pintura das paredes" checked={o.walls} onChange={(v) => setO({ ...o, walls: v })} />
        <Toggle label="Pisos" checked={o.floors} onChange={(v) => setO({ ...o, floors: v })} />
        <Toggle label="Tetos" checked={o.ceilings} onChange={(v) => setO({ ...o, ceilings: v })} />
        <Toggle label="Cor da luz das luminárias" checked={o.lights} onChange={(v) => setO({ ...o, lights: v })} />
        <Toggle label="Recolorir madeiras e tecidos dos móveis" checked={o.furniture} onChange={(v) => setO({ ...o, furniture: v })} />
      </div>
      <div className="space-y-2">
        {STYLES.map((s) => (
          <div key={s.id} className={`card overflow-hidden ${preview === s.id ? '!border-[var(--accent)]' : ''}`}>
            <button className="flex w-full items-center gap-2 p-2 text-left" onClick={() => setOpen(open === s.id ? null : s.id)}>
              <span className="flex h-8 w-24 shrink-0 overflow-hidden rounded-md border border-white/10">
                {s.palette.map((c) => (
                  <span key={c} className="h-full flex-1" style={{ background: c }} />
                ))}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-medium">
                  {s.name}
                  {applied === s.id && <span className="ml-1 text-[10px] text-emerald-300">aplicado</span>}
                </span>
                <span className="block truncate text-[10.5px] text-[var(--muted)]">{s.tagline}</span>
              </span>
            </button>
            {open === s.id && (
              <div className="space-y-1.5 border-t border-white/10 p-2 text-[11px] leading-relaxed text-white/75">
                <div>
                  <b className="text-white/90">Materiais:</b> {s.recommendedMaterials.join(', ')}
                </div>
                <div>
                  <b className="text-white/90">Móveis:</b> {s.furniture.join(', ')}
                </div>
                <div>
                  <b className="text-white/90">Acabamentos:</b> {s.finishes.join(', ')}
                </div>
                <div>
                  <b className="text-white/90">Iluminação:</b> {s.lighting.join(', ')}
                </div>
                <button data-testid={`style-preview-${s.id}`} className="btn btn-primary mt-1 w-full justify-center" onClick={() => startStylePreview(s, opts)}>
                  Pré-visualizar {s.name}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
