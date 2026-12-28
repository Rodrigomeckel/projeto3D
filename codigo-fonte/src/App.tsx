import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import { useStore } from './store/useStore'
import { TopBar } from './components/TopBar'
import { LeftSidebar } from './components/LeftSidebar'
import { RightPanel } from './components/RightPanel'
import { Viewport } from './components/Viewport'
import { Modals } from './components/Modals'
import { useShortcuts } from './hooks/useShortcuts'
import { useAutosave } from './hooks/useAutosave'
import { bootstrap } from './projects/session'
import { usePlanDrop } from './planimport/drop'
import { ViewBanner } from './components/CloudBits'
import { installLive } from './cloud/view'
import { fmtArea, roomArea } from './utils/geometry'
import { validateDoc } from './utils/validate'

export function App() {
  const [ready, setReady] = useState(false)
  useShortcuts()
  const dropping = usePlanDrop(ready)
  useAutosave()
  useEffect(() => installLive(), [])

  useEffect(() => {
    let alive = true
    bootstrap().then((r) => {
      if (!alive) return
      setReady(true)
      if (r === 'recovered') useStore.getState().toast('Recuperamos as alterações que não tinham sido salvas.', 'success')
      let seen = false
      try {
        seen = !!localStorage.getItem('sa3d:tutorial')
      } catch {
        /* ignore */
      }
      if (!seen) useStore.getState().set({ modal: 'tutorial' })
    })
    return () => {
      alive = false
    }
  }, [])

  if (!ready)
    return (
      <div className="grid h-full place-items-center text-[var(--muted)]">
        <div className="text-center">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-[var(--accent)] border-t-transparent" />
          Carregando projeto…
        </div>
      </div>
    )

  return (
    <>
      <Shell />
      {dropping && (
        <div className="pointer-events-none fixed inset-3 z-[70] grid place-items-center rounded-2xl border-2 border-dashed border-[var(--accent)] bg-black/70 text-[16px] font-medium">
          Solte a imagem da planta baixa (PNG, JPG ou JPEG)
        </div>
      )}
    </>
  )
}

function Shell() {
  const leftOpen = useStore((s) => s.leftOpen)
  const rightOpen = useStore((s) => s.rightOpen)
  const mode = useStore((s) => s.mode)
  const full = mode === 'presentation' || mode === 'render' || mode === 'walk'
  return (
    <div className="flex h-full flex-col">
      {!full && <TopBar />}
      {!full && <ViewBanner />}
      <div className="flex min-h-0 flex-1">
        {leftOpen && !full && <LeftSidebar />}
        <div className="flex min-w-0 flex-1 flex-col">
          <Viewport />
          {!full && <StatusBar />}
        </div>
        {rightOpen && !full && <RightPanel />}
      </div>
      {full && <ViewBanner compact />}
      <Toasts />
      <Modals />
    </div>
  )
}

function StatusBar() {
  const doc = useStore((s) => s.doc)
  const tool = useStore((s) => s.tool)
  const hint = useStore((s) => s.hint)
  const total = Object.values(doc.rooms).reduce((s, r) => s + roomArea(r), 0)
  const label: Record<string, string> = {
    select: 'Seleção',
    wall: 'Desenhar parede',
    room: 'Criar ambiente',
    door: 'Inserir porta',
    window: 'Inserir janela',
    erase: 'Apagar',
    place: 'Posicionar objeto',
    paint: 'Pincel de acabamento',
    polyroom: 'Ambiente de forma livre',
    measure: 'Medir',
  }
  return (
    <footer className="flex h-7 shrink-0 items-center gap-4 border-t border-[var(--line)] bg-[#11151d] px-3 text-[11.5px] text-[var(--muted)]">
      <span className="font-medium text-[var(--accent)]">{label[tool]}</span>
      <span className="min-w-0 flex-1 truncate">{hint}</span>
      <span>{Object.keys(doc.walls).length} paredes</span>
      <span>{Object.keys(doc.rooms).length} ambientes</span>
      <span>{Object.keys(doc.items).length} objetos</span>
      <ValidationBadge />
      <span className="text-white/70">Área útil {fmtArea(total)}</span>
    </footer>
  )
}

function Toasts() {
  const toasts = useStore((s) => s.toasts)
  return (
    <div className="pointer-events-none fixed bottom-10 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2">
      {toasts.map((t) => (
        <div key={t.id} className={`toast pointer-events-auto flex max-w-[520px] items-center gap-2 rounded-lg border px-3.5 py-2 text-[12.5px] shadow-xl ${t.kind === 'error' ? 'border-red-400/40 bg-[#2a1519] text-red-100' : t.kind === 'success' ? 'border-emerald-400/30 bg-[#12251d] text-emerald-100' : 'border-[var(--line)] bg-[#1b212c]'}`}>
          {t.kind === 'error' ? <AlertTriangle size={15} /> : t.kind === 'success' ? <CheckCircle2 size={15} /> : <Info size={15} />}
          {t.text}
        </div>
      ))}
    </div>
  )
}

function ValidationBadge() {
  const doc = useStore((s) => s.doc)
  const issues = useMemo(() => validateDoc(doc), [doc])
  const errors = issues.filter((i) => i.level === 'error').length
  const warns = issues.filter((i) => i.level === 'warn').length
  return (
    <button
      data-testid="validation-badge"
      title="Validação geométrica da planta"
      onClick={() => useStore.getState().set({ modal: 'validation' })}
      className={`flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-white/10 ${errors ? 'text-red-300' : warns ? 'text-amber-300' : 'text-emerald-300'}`}
    >
      {errors ? <AlertTriangle size={12} /> : <CheckCircle2 size={12} />}
      {errors} erro{errors === 1 ? '' : 's'} · {warns} alerta{warns === 1 ? '' : 's'}
    </button>
  )
}
