import { Camera, Home, Layers, Palette, Gauge, Download, Sun, Image as Img, SplitSquareHorizontal, X, Save } from 'lucide-react'
import { useStore } from '../store/useStore'
import { setMode } from '../store/ui'
import { Slider } from '../components/ui'
import { useRenderUI, type RenderTab } from './ui'
import { useRenderSettings, useSky } from './hooks'
import { setHour } from './actions'
import { HOUR_PRESETS, fmtHour } from './solar'
import { QUALITY } from './presets'
import { updateRender } from './actions'
import { CamerasTab, LightTab, MaterialsTab } from './panelsA'
import { CompareTab, ExportTab, PhotoTab, QualityTab } from './panelsB'
import { PanoViewer } from './PanoViewer'
import { cancelJob, closePreview, saveFile } from './jobs'
import { finishPathTrace, setPtHost } from './pathtrace'
import { getVariantStore } from './compare'
import { Scene3D } from '../scene/Scene3D'

const TABS: { id: RenderTab; label: string; icon: React.ReactNode }[] = [
  { id: 'cameras', label: 'Câmeras', icon: <Camera size={13} /> },
  { id: 'light', label: 'Iluminação', icon: <Sun size={13} /> },
  { id: 'materials', label: 'Materiais', icon: <Layers size={13} /> },
  { id: 'photo', label: 'Foto', icon: <Palette size={13} /> },
  { id: 'quality', label: 'Qualidade', icon: <Gauge size={13} /> },
  { id: 'compare', label: 'Comparar', icon: <SplitSquareHorizontal size={13} /> },
  { id: 'export', label: 'Exportação', icon: <Download size={13} /> },
]

/** Camada de comparação: segunda cena (variante) recortada sobre a original. */
export function CompareLayer() {
  const ui = useRenderUI()
  const v = getVariantStore()
  if (!ui.compare || !v) return null
  const x = `${ui.split * 100}%`
  return (
    <>
      <div className="pointer-events-none absolute inset-0 z-[5]" style={{ clipPath: `inset(0 0 0 ${x})` }} data-testid="compare-variant">
        <Scene3D variant={v} />
      </div>
      <div
        className="absolute bottom-0 top-0 z-[6] w-3 -translate-x-1/2 cursor-ew-resize"
        style={{ left: x }}
        data-testid="compare-divider"
        onPointerDown={(e) => {
          const parent = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect()
          const mv = (ev: PointerEvent) => useRenderUI.getState().set({ split: Math.max(0.05, Math.min(0.95, (ev.clientX - parent.left) / parent.width)) })
          const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up) }
          window.addEventListener('pointermove', mv)
          window.addEventListener('pointerup', up)
        }}
      >
        <div className="mx-auto h-full w-0.5 bg-white shadow" />
        <div className="absolute left-1/2 top-1/2 grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-[11px] text-black shadow">⇔</div>
      </div>
      <div className="pointer-events-none absolute bottom-20 z-[6] rounded bg-black/55 px-2 py-0.5 text-[11px]" style={{ left: `calc(${x} - 90px)` }}>Original</div>
      <div className="pointer-events-none absolute bottom-20 z-[6] rounded bg-black/55 px-2 py-0.5 text-[11px]" style={{ left: `calc(${x} + 12px)` }}>{ui.compareLabel}</div>
    </>
  )
}

export function RenderStudio() {
  const name = useStore((s) => s.doc.name)
  const send = useStore((s) => s.sendCamera)
  const ui = useRenderUI()
  const r = useRenderSettings()
  const sky = useSky()
  const hour = useStore((s) => s.doc.settings.hour)
  const night = useStore((s) => s.night)
  return (
    <div className="pointer-events-none absolute inset-0 z-10" data-testid="render-studio">
      <div className="absolute left-5 top-4 rounded-lg bg-black/40 px-4 py-2 backdrop-blur">
        <div className="text-[18px] font-semibold tracking-wide">{name}</div>
        <div className="text-[10.5px] uppercase tracking-[0.2em] text-white/60">Estúdio de renderização · {QUALITY[r.quality].label}</div>
      </div>
      <div className="pointer-events-auto absolute left-5 top-[78px] flex gap-1.5">
        <button className="btn" onClick={() => send('facade')}><Home size={14} /> Fachada</button>
        <button className="btn" onClick={() => send('interior')}>Interior</button>
        <button className="btn" onClick={() => send('iso')}>Isométrica</button>
        <button className="btn btn-primary" data-testid="render-exit" onClick={() => setMode('edit')}>Sair</button>
      </div>

      {ui.recommend && (
        <div className="pointer-events-auto absolute left-5 top-[120px] flex max-w-sm items-center gap-2 rounded-lg border border-amber-400/40 bg-amber-950/70 px-3 py-2 text-[11.5px] text-amber-100 backdrop-blur" data-testid="perf-banner">
          <span className="flex-1">{ui.recommend}</span>
          {r.quality !== 'fast' && (
            <button className="btn !py-0.5 text-[11px]" onClick={() => { updateRender({ quality: r.quality === 'ultra' ? 'high' : r.quality === 'high' ? 'medium' : 'fast' }); ui.set({ recommend: null, slowSince: null }) }}>Reduzir</button>
          )}
          <button onClick={() => ui.set({ recommend: null })}><X size={13} /></button>
        </div>
      )}

      {/* painel lateral */}
      <div className="pointer-events-auto absolute bottom-16 right-3 top-3 flex w-[348px] flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--panel)]/95 backdrop-blur" data-testid="render-panel">
        <div className="flex flex-wrap gap-0.5 border-b border-[var(--line)] p-1.5">
          {TABS.map((t) => (
            <button key={t.id} data-testid={`rtab-${t.id}`} onClick={() => ui.set({ tab: t.id })} className={`btn !gap-1 !px-2 !py-1 text-[11px] ${ui.tab === t.id ? 'btn-primary' : ''}`}>
              {t.icon} {t.label}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {ui.tab === 'cameras' && <CamerasTab />}
          {ui.tab === 'light' && <LightTab />}
          {ui.tab === 'materials' && <MaterialsTab />}
          {ui.tab === 'photo' && <PhotoTab />}
          {ui.tab === 'quality' && <QualityTab />}
          {ui.tab === 'compare' && <CompareTab />}
          {ui.tab === 'export' && <ExportTab />}
        </div>
      </div>

      {/* barra de horário */}
      <div className="pointer-events-auto absolute bottom-3 left-3 right-[364px] flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)]/90 px-3 py-2 backdrop-blur" data-testid="time-bar">
        <Sun size={15} className="shrink-0 text-amber-300" />
        <div className="hidden gap-1 md:flex">
          {HOUR_PRESETS.map((h) => (
            <button key={h} data-testid={`hour-${h}`} className={`btn !px-1.5 !py-0.5 text-[10.5px] ${!night && Math.abs(hour - h) < 0.01 ? 'btn-primary' : ''}`} onClick={() => setHour(h)}>{String(h).padStart(2, '0')}h</button>
          ))}
        </div>
        <div className="min-w-[120px] flex-1">
          <Slider label={`${night ? 'Noite' : sky.label} · ${fmtHour(night ? 22 : hour)}`} min={0} max={24} step={0.25} value={hour} onChange={(v) => setHour(v)} fmt={(v) => fmtHour(v)} />
        </div>
        <span className="shrink-0 rounded bg-black/30 px-2 py-0.5 text-[10.5px] text-white/70" data-testid="fps">{ui.fps > 0 ? `${ui.fps.toFixed(0)} fps` : '— fps'}</span>
      </div>

      {ui.busy && (
        <div className="pointer-events-auto absolute inset-0 z-30 grid place-items-center bg-black/60 backdrop-blur-sm" data-testid="busy">
          <div className={`${ui.ptLive ? "w-[560px] max-w-[92vw]" : "w-80"} space-y-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-5`}>
            <div className="text-[13px]">{ui.busy.label}</div>
            {ui.ptLive && <div ref={(el) => setPtHost(el)} data-testid="pt-host" className="aspect-video w-full overflow-hidden rounded bg-black" />}
            <div className="h-2 overflow-hidden rounded bg-white/10"><div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${Math.round(ui.busy.progress * 100)}%` }} /></div>
            <div className="flex items-center justify-between text-[11px] text-white/60"><span>{Math.round(ui.busy.progress * 100)}%</span><span className="flex gap-1.5">{ui.ptLive && <button className="btn btn-primary" data-testid="pt-finish" onClick={finishPathTrace}>Concluir agora</button>}<button className="btn" data-testid="busy-cancel" onClick={cancelJob}>Cancelar</button></span></div>
          </div>
        </div>
      )}

      {ui.preview && (
        <div className="pointer-events-auto absolute inset-0 z-30 grid place-items-center bg-black/80 p-6" data-testid="preview">
          <div className="flex max-h-full max-w-full flex-col gap-3">
            {ui.preview.kind === 'video' ? <video src={ui.preview.url} controls className="max-h-[70vh] max-w-full rounded" /> : <img src={ui.preview.url} alt={ui.preview.name} data-testid="preview-img" className="max-h-[70vh] max-w-full rounded object-contain" />}
            <div className="flex items-center justify-center gap-2">
              <span className="text-[12px] text-white/70">{ui.preview.name}{ui.preview.width ? ` · ${ui.preview.width}×${ui.preview.height}` : ''} · salvo na galeria</span>
              <button className="btn btn-primary" data-testid="preview-save" onClick={() => saveFile(ui.preview!.name, ui.preview!.blob)}><Save size={14} /> Baixar arquivo</button>
              <button className="btn" data-testid="preview-close" onClick={closePreview}><Img size={14} /> Fechar</button>
            </div>
          </div>
        </div>
      )}
      <div className="pointer-events-auto"><PanoViewer /></div>
    </div>
  )
}
