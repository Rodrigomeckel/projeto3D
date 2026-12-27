import { useState } from 'react'
import { Camera, Eye, EyeOff, Footprints, Grid3x3, Home, Layers, Move3d, Moon, Ruler, Square, Sun, Rotate3d, Scaling, Ruler as RulerIcon } from 'lucide-react'
import { useMemo } from 'react'
import { checkItem } from '../utils/itemCheck'
import { useStore, WALK_ZOOM } from '../store/useStore'
import { PlanEditor } from '../floorplan/PlanEditor'
import { Scene3D } from '../scene/Scene3D'
import { RenderStudio, CompareLayer } from '../render/RenderStudio'
import { screenToPlane } from '../scene/sceneApi'
import { placeItem } from '../scene/interaction'
import { setMode } from '../store/ui'
import { Slider } from './ui'
import { confirmStylePreview, cancelStylePreview } from './StylesTab'
import { exportPNG } from '../export/exporters'
import { fmtM } from '../utils/geometry'

export function Viewport() {
  const layout = useStore((s) => s.layout)
  const mode = useStore((s) => s.mode)
  const webglError = useStore((s) => s.webglError)
  const showPlan = (mode === 'edit' || mode === 'maquete' || mode === 'cut') && (layout === 'plan' || layout === 'split')
  const show3d = !(mode === 'edit' || mode === 'maquete' || mode === 'cut') || layout === '3d' || layout === 'split'
  const split = showPlan && show3d
  const [key, setKey] = useState(0)

  const onDrop3d = (e: React.DragEvent) => {
    const id = e.dataTransfer.getData('application/x-sa3d-item')
    if (!id) return
    e.preventDefault()
    const p = screenToPlane(e.clientX, e.clientY, 0)
    if (p) placeItem(id, p.x, p.z)
  }

  return (
    <div className="relative flex min-w-0 flex-1">
      {showPlan && (
        <div className={`relative min-w-0 ${split ? 'w-[46%] border-r border-[var(--line)]' : 'flex-1'}`}>
          <PlanEditor />
        </div>
      )}
      <div
        className={`relative min-w-0 ${show3d ? (split ? 'flex-1' : 'flex-1') : 'hidden'}`}
        onDragOver={(e) => e.dataTransfer.types.includes('application/x-sa3d-item') && e.preventDefault()}
        onDrop={onDrop3d}
      >
        {webglError ? (
          <div className="grid h-full place-items-center p-6 text-center">
            <div className="max-w-sm space-y-3">
              <p className="text-[14px] font-medium">Não foi possível exibir o 3D</p>
              <p className="text-[var(--muted)]">{webglError}</p>
              <button
                className="btn btn-primary"
                onClick={() => {
                  useStore.getState().set({ webglError: null })
                  setKey((k) => k + 1)
                }}
              >
                Tentar novamente
              </button>
              <p className="text-[11px] text-[var(--muted)]">Dica: verifique se a aceleração de hardware está ativada no navegador. A planta 2D continua funcionando.</p>
            </div>
          </div>
        ) : (
          <WebGLGuard key={key}>
            <Scene3D />
          </WebGLGuard>
        )}
        {mode === 'render' && <CompareLayer />}
        {show3d && <Overlay3D />}
      </div>
    </div>
  )
}

function WebGLGuard({ children }: { children: React.ReactNode }) {
  const ok = (() => {
    try {
      const c = document.createElement('canvas')
      return !!(c.getContext('webgl2') || c.getContext('webgl'))
    } catch {
      return false
    }
  })()
  if (!ok)
    return (
      <div className="grid h-full place-items-center p-6 text-center">
        <div className="max-w-sm space-y-2">
          <p className="text-[14px] font-medium">WebGL indisponível</p>
          <p className="text-[var(--muted)]">Seu navegador ou dispositivo não permite gráficos 3D acelerados. Ative a aceleração de hardware ou use um navegador atualizado (Chrome, Edge, Firefox). O editor de planta 2D continua disponível.</p>
        </div>
      </div>
    )
  return <>{children}</>
}

function CutBar() {
  const cut = useStore((s) => s.cutHeight)
  const set = useStore((s) => s.set)
  const H = useStore((s) => Math.max(2.4, ...Object.values(s.doc.walls).map((w) => w.height)))
  return (
    <div className="absolute right-3 top-28 z-10 w-72 rounded-xl border border-[var(--line)] bg-[var(--panel)]/90 px-4 py-2.5 backdrop-blur" data-testid="cut-bar">
      <Slider label="Altura do corte" min={0.3} max={H} step={0.05} value={Math.min(cut, H)} onChange={(v) => set({ cutHeight: v })} fmt={(v) => fmtM(v)} />
      <div className="mt-1.5 flex gap-1.5">
        {[0.5, 1.2, 1.5, 2.1].map((v) => (
          <button key={v} className={`btn !px-2 !py-0.5 text-[11px] ${Math.abs(cut - v) < 0.01 ? 'active' : ''}`} onClick={() => set({ cutHeight: v })}>
            {fmtM(v)}
          </button>
        ))}
        <button className="btn !px-2 !py-0.5 text-[11px]" onClick={() => set({ cutHeight: H })}>Inteira</button>
      </div>
    </div>
  )
}

function Overlay3D() {
  const mode = useStore((s) => s.mode)
  const send = useStore((s) => s.sendCamera)
  const set = useStore((s) => s.set)
  const ceilingOverride = useStore((s) => s.ceilingOverride)
  const showGrid = useStore((s) => s.showGrid)
  const walk = useStore((s) => s.walk)
  const locked = useStore((s) => s.walkLocked)
  const tour = useStore((s) => s.walkTour)
  const name = useStore((s) => s.doc.name)
  const showCeil = ceilingOverride !== null ? ceilingOverride : mode === 'walk' || mode === 'render' || mode === 'presentation'

  if (mode === 'walk')
    return (
      <>
        {!locked && !tour && (
          <div className="absolute inset-0 grid place-items-center bg-black/45 backdrop-blur-[2px]">
            <div className="card max-w-sm space-y-3 p-5 text-center">
              <Footprints className="mx-auto text-[var(--accent)]" />
              <p className="text-[15px] font-semibold">Passeio virtual</p>
              <p className="text-[12.5px] leading-relaxed text-white/70">
                Use <span className="kbd">W</span> <span className="kbd">A</span> <span className="kbd">S</span> <span className="kbd">D</span> para andar, o <b>mouse</b> para olhar e <span className="kbd">Shift</span> para correr. Role a <b>rodinha</b> para dar zoom (clique nela para voltar ao normal). <span className="kbd">Esc</span> libera o mouse.
              </p>
              <button id="walk-start" className="btn btn-primary mx-auto">
                Clique para entrar
              </button>
              <button className="btn mx-auto" data-testid="tour-start" onClick={() => set({ walkTour: true })}>
                Tour automático pelos ambientes
              </button>
              <button className="btn mx-auto" onClick={() => setMode('edit')}>
                Voltar à edição
              </button>
            </div>
          </div>
        )}
        <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-5 rounded-xl border border-[var(--line)] bg-[var(--panel)]/90 px-4 py-2.5 backdrop-blur">
          <div className="w-36">
            <Slider label="Velocidade" min={0.5} max={5} step={0.1} value={walk.speed} onChange={(v) => set({ walk: { ...walk, speed: v } })} fmt={(v) => `${v.toFixed(1)} m/s`} />
          </div>
          <div className="w-36">
            <Slider label="Altura dos olhos" min={0.4} max={2.2} step={0.05} value={walk.eye} onChange={(v) => set({ walk: { ...walk, eye: v } })} fmt={(v) => `${v.toFixed(2)} m`} />
          </div>
          <div className="w-36">
            <Slider label="Zoom (rodinha)" min={WALK_ZOOM.min} max={WALK_ZOOM.max} step={0.01} value={walk.zoom} onChange={(v) => set({ walk: { ...walk, zoom: v } })} fmt={(v) => `${v.toFixed(1)}×`} />
          </div>
          {tour && (
            <button className="btn" data-testid="tour-stop" onClick={() => set({ walkTour: false })}>
              Parar tour
            </button>
          )}
          <button className="btn" onClick={() => { set({ walkTour: false }); setMode('edit') }}>
            Sair
          </button>
        </div>
        {locked && <div className="pointer-events-none absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80 shadow" />}
      </>
    )

  if (mode === 'render') return <RenderStudio />

  if (mode === 'presentation')
    return (
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute left-5 top-4 rounded-lg bg-black/35 px-4 py-2 backdrop-blur">
          <div className="text-[18px] font-semibold tracking-wide">{name}</div>
          <div className="text-[10.5px] uppercase tracking-[0.2em] text-white/60">Apresentação</div>
        </div>
        <div className="pointer-events-auto absolute right-4 top-4 flex gap-1.5">
          <button className="btn" onClick={() => send('facade')}>
            <Home size={14} /> Fachada
          </button>
          <button className="btn" onClick={() => send('interior')}>
            Interior
          </button>
          <button className="btn" onClick={() => send('iso')}>
            Isométrica
          </button>
          <button className="btn" onClick={() => exportPNG(name, 2)}>
            <Camera size={14} /> PNG
          </button>
          <button className="btn btn-primary" onClick={() => setMode('edit')}>
            Sair
          </button>
        </div>
      </div>
    )

  return (
    <>
      {mode === 'cut' && <CutBar />}
      <ItemToolbar />
      <ItemStatus />
      <StyleBanner />
      <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
        <span className="rounded-md bg-black/40 px-2 py-1 text-[11px] uppercase tracking-wider text-white/60">{mode === 'cut' ? 'Modo corte' : 'Visualização 3D'}</span>
        <ViewBtn title="Vista superior (T)" onClick={() => send('top')}>
          Superior
        </ViewBtn>
        <ViewBtn title="Perspectiva isométrica (I)" onClick={() => send('iso')}>
          Isométrica
        </ViewBtn>
        <ViewBtn title="Frontal" onClick={() => send('front')}>
          Frontal
        </ViewBtn>
        <ViewBtn title="Lateral" onClick={() => send('side')}>
          Lateral
        </ViewBtn>
        <ViewBtn title="Fachada" onClick={() => send('facade')}>
          Fachada
        </ViewBtn>
        <ViewBtn title="Interior" onClick={() => send('interior')}>
          Interior
        </ViewBtn>
      </div>
      <div className="absolute bottom-3 right-3 flex flex-col gap-1.5">
        <button className={`btn-icon ${showCeil ? 'active' : ''}`} title={showCeil ? 'Ocultar teto (C)' : 'Mostrar teto (C)'} onClick={() => set({ ceilingOverride: !showCeil })}>
          {showCeil ? <Layers size={15} /> : <EyeOff size={15} />}
        </button>
        <button className={`btn-icon ${showGrid ? 'active' : ''}`} title="Grade (G)" onClick={() => set({ showGrid: !showGrid })}>
          <Grid3x3 size={15} />
        </button>
        <button className="btn-icon" title="Enquadrar (F)" onClick={() => send('fit')}>
          <Move3d size={15} />
        </button>
      </div>
      <Hints />
    </>
  )
}

function Hints() {
  const tool = useStore((s) => s.tool)
  const place = useStore((s) => s.placeId)
  const text: Record<string, string> = {
    select: 'Clique para selecionar · arraste móveis para movê-los · botão direito: mover a câmera · scroll: zoom',
    paint: 'Pincel: clique em paredes, pisos ou móveis para aplicar o acabamento',
    erase: 'Borracha: clique em um elemento para apagá-lo',
    door: 'Clique em uma parede para inserir a porta',
    window: 'Clique em uma parede para inserir a janela',
    place: place ? 'Clique no piso para posicionar o objeto (Esc cancela)' : '',
    wall: 'Desenhe as paredes na planta 2D',
    room: 'Desenhe o ambiente na planta 2D',
  }
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-md bg-black/45 px-2.5 py-1.5 text-[11px] text-white/75">
      <Ruler size={12} />
      {text[tool]}
    </div>
  )
}

function ViewBtn({ children, onClick, title }: { children: React.ReactNode; onClick: () => void; title: string }) {
  return (
    <button className="rounded-md border border-[var(--line)] bg-[rgba(20,24,33,.85)] px-2 py-1 text-[11px] hover:border-[var(--accent)]" title={title} onClick={onClick}>
      {children}
    </button>
  )
}

void Square
void Eye

function ItemToolbar() {
  const gizmo = useStore((s) => s.gizmo)
  const showDims = useStore((s) => s.showItemDims)
  const night = useStore((s) => s.night)
  const filter = useStore((s) => s.itemFilter)
  const hidden = useStore((s) => s.hiddenIds)
  const set = useStore((s) => s.set)
  const sel = useStore((s) => s.selection)
  const hasItem = useStore((s) => s.selection.some((id) => !!s.doc.items[id]))
  const nItems = useStore((s) => s.selection.filter((id) => !!s.doc.items[id]).length)
  const groupMove = useStore((s) => s.groupMove)
  const collide = useStore((s) => s.collide)
  const G = (id: 'off' | 'translate' | 'rotate' | 'scale', label: string, icon: React.ReactNode) => (
    <button data-testid={`gizmo-${id}`} title={label} className={`btn-icon ${gizmo === id ? 'active' : ''}`} onClick={() => set({ gizmo: id })}>
      {icon}
    </button>
  )
  return (
    <div className="absolute right-3 top-14 flex flex-col items-end gap-1.5" data-testid="item-toolbar">
      <div className="flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[rgba(20,24,33,.88)] p-1">
        {G('off', 'Sem gizmo', <Square size={14} />)}
        {G('translate', 'Mover (eixos X, Y e Z)', <Move3d size={14} />)}
        {G('rotate', 'Girar', <Rotate3d size={14} />)}
        {G('scale', 'Escalar', <Scaling size={14} />)}
        <span className="mx-0.5 h-5 w-px bg-white/10" />
        <button data-testid="toggle-dims" title="Mostrar dimensões dos móveis" className={`btn-icon ${showDims ? 'active' : ''}`} onClick={() => set({ showItemDims: !showDims })}>
          <RulerIcon size={14} />
        </button>
        <button data-testid="toggle-night" title={night ? 'Mudar para dia' : 'Mudar para noite'} className={`btn-icon ${night ? 'active' : ''}`} onClick={() => set({ night: !night })}>
          {night ? <Moon size={14} /> : <Sun size={14} />}
        </button>
      </div>
      <div className="flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[rgba(20,24,33,.88)] p-1">
        <select data-testid="collide-mode" className="select !py-0.5 text-[11px]" value={collide} onChange={(e) => set({ collide: e.target.value as typeof collide })} title="Colisão ao arrastar móveis">
          <option value="warn">Colisão: só avisar</option>
          <option value="walls">Colisão: bloquear paredes</option>
          <option value="all">Colisão: paredes e móveis</option>
        </select>
        <button data-testid="group-move" disabled={nItems < 2} title={nItems < 2 ? 'Selecione 2 ou mais móveis (Ctrl/Shift+clique) para mover em grupo' : 'Mover os móveis selecionados juntos (gizmo de grupo e arraste)'} className={`btn !h-7 !px-2 text-[11px] disabled:opacity-40 ${groupMove ? 'btn-primary' : ''}`} onClick={() => set({ groupMove: !groupMove })}>
          {groupMove ? `Grupo ativo (${nItems})` : 'Mover grupo'}
        </button>
      </div>
      <div className="flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[rgba(20,24,33,.88)] p-1">
        <select data-testid="item-filter" className="select !py-0.5 text-[11px]" value={filter} onChange={(e) => set({ itemFilter: e.target.value as typeof filter })} title="Filtrar objetos visíveis">
          <option value="all">Mostrar tudo</option>
          <option value="furniture">Só móveis</option>
          <option value="decor">Só decoração</option>
          <option value="lighting">Só iluminação</option>
          <option value="structure">Só estrutura</option>
        </select>
        <button data-testid="hide-selected" disabled={!hasItem} title="Ocultar selecionados (sem excluir)" className="btn-icon disabled:opacity-40" onClick={() => set({ hiddenIds: [...hidden, ...sel.filter((id) => !hidden.includes(id))], selection: [] })}>
          <EyeOff size={14} />
        </button>
        <button data-testid="show-hidden" disabled={!hidden.length} title={`Mostrar ${hidden.length} objeto(s) oculto(s)`} className="btn-icon disabled:opacity-40" onClick={() => set({ hiddenIds: [] })}>
          <Eye size={14} />
          {hidden.length > 0 && <span className="ml-0.5 text-[10px]">{hidden.length}</span>}
        </button>
      </div>
    </div>
  )
}

function ItemStatus() {
  const doc = useStore((s) => s.doc)
  const sel = useStore((s) => s.selection)
  const item = sel.length === 1 ? doc.items[sel[0]] : undefined
  const issues = useMemo(() => (item ? checkItem(doc, item) : []), [doc, item])
  if (!item) return null
  return (
    <div data-testid="item-status" data-ok={issues.length === 0} className={`pointer-events-none absolute bottom-12 left-3 max-w-[420px] rounded-md px-2.5 py-1.5 text-[11.5px] ${issues.length ? 'bg-red-500/80 text-white' : 'bg-emerald-600/75 text-white'}`}>
      {issues.length ? issues.map((i) => i.text).join(' ') : `${item.name}: posicionamento válido.`}
    </div>
  )
}

function StyleBanner() {
  const sp = useStore((s) => s.stylePreview)
  if (sp === null || sp === undefined) return null
  return (
    <div data-testid="style-banner" className="absolute bottom-16 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-xl border border-amber-400/40 bg-[#1b1710]/95 px-3 py-2 text-[12px] shadow-xl">
      <span className="text-amber-200">Pré-visualização de estilo (não confirmada)</span>
      <button className="btn btn-primary !h-7" data-testid="style-confirm" onClick={() => confirmStylePreview()}>Confirmar</button>
      <button className="btn !h-7" data-testid="style-cancel" onClick={() => cancelStylePreview()}>Cancelar</button>
    </div>
  )
}
