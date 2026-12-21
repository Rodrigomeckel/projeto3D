import { useState } from 'react'
import { Pencil, Trash2, Upload } from 'lucide-react'
import { useStore } from '../store/useStore'
import { CUSTOM, deleteCustomModel, importModelFile, updateCustomModel } from '../furniture/custom'
import { Field, Num, Row } from './ui'

export const MODEL_CATEGORIES = ['Móveis', 'Decoração', 'Iluminação', 'Cozinha', 'Banheiro', 'Lavanderia', 'Outros']

export function ImportedTab() {
  useStore((s) => s.customModelsVersion)
  const set = useStore((s) => s.set)
  const [edit, setEdit] = useState<string | null>(null)
  const list = Object.values(CUSTOM)
  return (
    <div data-testid="imported-tab">
      <div className="section-title !mt-0">Modelos importados (GLB/GLTF)</div>
      <label className="btn w-full cursor-pointer justify-center">
        <Upload size={14} /> Importar modelo .glb / .gltf
        <input
          type="file"
          data-testid="import-model-input"
          accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) {
              const m = await importModelFile(f)
              if (m) setEdit(m.id)
            }
          }}
        />
      </label>
      <p className="mt-1.5 text-[10.5px] leading-relaxed text-[var(--muted)]">Depois de importar, defina nome, categoria, dimensões e a orientação. O modelo fica salvo neste navegador e também dentro do arquivo JSON exportado do projeto.</p>
      <div className="mt-2 space-y-1.5">
        {list.length === 0 && <div className="rounded-lg border border-white/10 px-3 py-4 text-center text-[12px] text-white/45">Nenhum modelo importado ainda.</div>}
        {list.map((m) => (
          <div key={m.id} className="card p-1.5">
            <div className="flex items-center gap-1.5">
              <button className="btn flex-1 !justify-between" data-testid="imported-item" onClick={() => set({ placeId: `custom:${m.id}`, tool: 'place' })} draggable onDragStart={(e) => e.dataTransfer.setData('application/x-sa3d-item', `custom:${m.id}`)}>
                <span className="truncate">{m.name}</span>
                <span className="text-[10px] text-[var(--muted)]">
                  {Math.round(m.w * 100)}×{Math.round(m.d * 100)}×{Math.round(m.h * 100)}
                </span>
              </button>
              <button className="btn-icon !h-7 !w-7" title="Editar nome, categoria, dimensões e orientação" onClick={() => setEdit(edit === m.id ? null : m.id)}>
                <Pencil size={13} />
              </button>
              <button className="btn-icon !h-7 !w-7" title="Remover da biblioteca" onClick={() => deleteCustomModel(m.id)}>
                <Trash2 size={13} />
              </button>
            </div>
            {edit === m.id && (
              <div className="mt-2 space-y-2 border-t border-white/10 pt-2" data-testid="imported-edit">
                <Field label="Nome">
                  <input className="input" value={m.name} onChange={(e) => updateCustomModel(m.id, { name: e.target.value })} />
                </Field>
                <Field label="Categoria">
                  <select className="select" value={m.category ?? 'Móveis'} onChange={(e) => updateCustomModel(m.id, { category: e.target.value })}>
                    {MODEL_CATEGORIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Field>
                <Row cols={3}>
                  <Field label="Comprimento">
                    <Num value={m.w} scale={100} step={5} min={2} max={1000} decimals={0} suffix="cm" onChange={(v) => updateCustomModel(m.id, { w: v })} />
                  </Field>
                  <Field label="Largura">
                    <Num value={m.d} scale={100} step={5} min={2} max={1000} decimals={0} suffix="cm" onChange={(v) => updateCustomModel(m.id, { d: v })} />
                  </Field>
                  <Field label="Altura">
                    <Num value={m.h} scale={100} step={5} min={2} max={500} decimals={0} suffix="cm" onChange={(v) => updateCustomModel(m.id, { h: v })} />
                  </Field>
                </Row>
                <div className="flex items-center gap-1.5">
                  <button className="btn flex-1 justify-center text-[11px]" data-testid="imported-rotate" onClick={() => updateCustomModel(m.id, { rot: ((m.rot ?? 0) + 90) % 360, w: m.d, d: m.w })}>
                    Girar 90° ({m.rot ?? 0}°)
                  </button>
                  <button className="btn btn-primary flex-1 justify-center text-[11px]" onClick={() => set({ placeId: `custom:${m.id}`, tool: 'place' })}>
                    Posicionar
                  </button>
                </div>
                <p className="text-[10px] text-[var(--muted)]">As alterações valem para novos objetos; objetos já inseridos mantêm suas medidas e podem ser ajustados no painel de propriedades.</p>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
