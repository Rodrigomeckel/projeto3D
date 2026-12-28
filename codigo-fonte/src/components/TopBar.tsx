import { useRef, useState } from 'react'
import {
  Box, Calculator, Camera, Check, Download, FolderOpen, HelpCircle, Loader2, Redo2, Save, Settings, Undo2, Upload, AlertTriangle, Map as MapIcon, Columns2, Eye, Presentation, Image as ImageIcon, Footprints, PenLine, Axis3d, Scissors, ScanLine,
} from 'lucide-react'
import { useStore, type ViewMode } from '../store/useStore'
import { renameProject } from '../store/actions'
import { saveNow } from '../hooks/useAutosave'
import { exportPNG, importJSONFile } from '../export/exporters'
import { setMode } from '../store/ui'
import { CloudButton, PeerChip } from './CloudBits'

const MODES: Array<{ id: ViewMode; label: string; icon: React.ReactNode }> = [
  { id: 'edit', label: 'Edição', icon: <PenLine size={14} /> },
  { id: 'maquete', label: 'Maquete', icon: <Box size={14} /> },
  { id: 'cut', label: 'Corte', icon: <Scissors size={14} /> },
  { id: 'presentation', label: 'Apresentação', icon: <Presentation size={14} /> },
  { id: 'render', label: 'Render', icon: <ImageIcon size={14} /> },
  { id: 'walk', label: 'Passeio', icon: <Footprints size={14} /> },
]

export function TopBar() {
  const name = useStore((s) => s.doc.name)
  const past = useStore((s) => s.past.length)
  const future = useStore((s) => s.future.length)
  const status = useStore((s) => s.saveStatus)
  const lastSavedAt = useStore((s) => s.lastSavedAt)
  const mode = useStore((s) => s.mode)
  const layout = useStore((s) => s.layout)
  const set = useStore((s) => s.set)
  const undo = useStore((s) => s.undo)
  const redo = useStore((s) => s.redo)
  const fileRef = useRef<HTMLInputElement>(null)
  const [editing, setEditing] = useState(false)

  return (
    <header className="flex h-[52px] shrink-0 items-center gap-1.5 overflow-x-auto overflow-y-hidden border-b border-[var(--line)] bg-[var(--panel)] px-3">
      <div className="mr-1 flex items-center gap-2">
        <div className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-[#e0a458] to-[#5ec4b6] text-[#10141b]">
          <Axis3d size={18} strokeWidth={2.4} />
        </div>
        <div className="hidden whitespace-nowrap leading-tight 2xl:block">
          <div className="text-[13px] font-semibold tracking-wide">Studio Arch 3D</div>
          <div className="text-[10px] uppercase tracking-widest text-[var(--muted)]">arquitetura e interiores</div>
        </div>
      </div>

      <div className="mx-1 h-6 w-px bg-[var(--line)]" />

      <input
        className="w-[150px] shrink-0 rounded-md border border-transparent bg-transparent px-2 py-1 text-[14px] font-medium outline-none hover:border-[var(--line)] focus:border-[var(--accent)] focus:bg-[#0e1218]"
        value={name}
        onFocus={() => setEditing(true)}
        onBlur={() => setEditing(false)}
        onChange={(e) => renameProject(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        aria-label="Nome do projeto"
        spellCheck={false}
      />
      <SaveBadge status={status} at={lastSavedAt} editing={editing} />

      <div className="mx-1 h-6 w-px bg-[var(--line)]" />

      <button className="btn" onClick={() => void saveNow()} title="Salvar (Ctrl+S)">
        <Save size={14} /> <span className="hidden 2xl:inline">Salvar</span>
      </button>
      <button className="btn-icon" disabled={!past} onClick={undo} title="Desfazer (Ctrl+Z)">
        <Undo2 size={15} />
      </button>
      <button className="btn-icon" disabled={!future} onClick={redo} title="Refazer (Ctrl+Y)">
        <Redo2 size={15} />
      </button>
      <button className="btn" onClick={() => set({ modal: 'projects' })} title="Abrir, criar e gerenciar projetos">
        <FolderOpen size={14} /> <span className="hidden 2xl:inline">Projetos</span>
      </button>
      <CloudButton />
      <PeerChip />

      <div className="mx-1 h-6 w-px bg-[var(--line)]" />

      <div className="flex rounded-lg border border-[var(--line)] bg-[#0e1218] p-0.5">
        {MODES.map((m) => (
          <button key={m.id} onClick={() => setMode(m.id)} className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12px] transition ${mode === m.id ? 'bg-[var(--accent)] font-semibold text-[#1a1408]' : 'text-[var(--muted)] hover:text-white'}`} title={`Modo ${m.label.toLowerCase()}`}>
            {m.icon}
            <span className="hidden 2xl:inline">{m.label}</span>
          </button>
        ))}
      </div>

      {(mode === 'edit' || mode === 'maquete' || mode === 'cut') && (
        <div className="flex rounded-lg border border-[var(--line)] bg-[#0e1218] p-0.5">
          {(
            [
              ['plan', 'Planta 2D (1)', <MapIcon size={14} key="p" />],
              ['split', 'Planta + 3D (3)', <Columns2 size={14} key="s" />],
              ['3d', 'Visualização 3D (2)', <Eye size={14} key="e" />],
            ] as const
          ).map(([id, t, ic]) => (
            <button key={id} onClick={() => set({ layout: id })} title={t} className={`rounded-md px-2.5 py-1.5 transition ${layout === id ? 'bg-white/10 text-white' : 'text-[var(--muted)] hover:text-white'}`}>
              {ic}
            </button>
          ))}
        </div>
      )}

      <div className="flex-1" />

      <input
        ref={fileRef}
        data-testid="import-json-input"
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) await importJSONFile(f)
        }}
      />
      <button className="btn" onClick={() => set({ modal: 'calculator' })} title="Calculadora de materiais">
        <Calculator size={14} /> <span className="hidden 2xl:inline">Materiais</span>
      </button>
      <button className="btn" data-testid="plan-import-button" onClick={() => set({ modal: 'planimport' })} title="Criar o 3D a partir de uma foto ou imagem de planta baixa (PNG/JPG). Também pode arrastar a imagem para a tela.">
        <ScanLine size={14} /> <span className="hidden xl:inline">Planta por foto</span>
      </button>
      <button className="btn" onClick={() => fileRef.current?.click()} title="Importar projeto (.json)">
        <Upload size={14} /> <span className="hidden 2xl:inline">Importar</span>
      </button>
      <button className="btn" onClick={() => set({ modal: 'export' })} title="Exportar JSON, GLB, PDF, PNG">
        <Download size={14} /> <span className="hidden 2xl:inline">Exportar</span>
      </button>
      <button className="btn-icon" onClick={() => exportPNG(name)} title="Capturar imagem (PNG)">
        <Camera size={15} />
      </button>
      <button className="btn-icon" onClick={() => set({ modal: 'settings' })} title="Configurações">
        <Settings size={15} />
      </button>
      <button className="btn-icon" onClick={() => set({ modal: 'tutorial' })} title="Tutorial e ajuda">
        <HelpCircle size={15} />
      </button>
    </header>
  )
}

function SaveBadge({ status, at, editing }: { status: string; at: number | null; editing: boolean }) {
  void editing
  const time = at ? new Date(at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : null
  if (status === 'saving')
    return (
      <span className="flex items-center gap-1 whitespace-nowrap text-[11.5px] text-[var(--muted)]">
        <Loader2 size={12} className="animate-spin" /> Salvando…
      </span>
    )
  if (status === 'dirty')
    return (
      <span className="flex items-center gap-1 whitespace-nowrap text-[11.5px] text-amber-300/90" title="Salvamento automático em instantes">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-300" /> Alterações pendentes
      </span>
    )
  if (status === 'error')
    return (
      <span className="flex items-center gap-1 whitespace-nowrap text-[11.5px] text-red-300">
        <AlertTriangle size={12} /> Erro ao salvar
      </span>
    )
  return (
    <span className="flex items-center gap-1 whitespace-nowrap text-[11.5px] text-emerald-300/90">
      <Check size={12} /> Salvo{time ? ` às ${time}` : ''}
    </span>
  )
}
