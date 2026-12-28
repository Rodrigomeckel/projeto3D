import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DoorOpen, Eraser, ImageUp, Loader2, Minus, MousePointer2, Ruler, Sparkles, Undo2, AppWindow, Box } from 'lucide-react'
import { Modal, Slider } from '../components/ui'
import { useStore } from '../store/useStore'
import { openDoc } from '../projects/session'
import { saveProject } from '../projects/db'
import { saveNow } from '../hooks/useAutosave'
import { syncLocal } from '../cloud/cloud'
import { roomArea, fmtArea, wallLength } from '../utils/geometry'
import { detectPlan, skewAngle, type Detection, type PxOpening, type PxWall, type WallStyle } from './detect'
import { buildDoc, guessScale, nearestWall, project, type PxRoomLabel } from './build'
import { loadKey, readPlanWithAI, snapToImage, storeKey } from './ai'
import { isPlanImage, usePlanFile } from './drop'
import { areaNotes, consensus, dimNotes, type AreaNote, type DimNote } from './measures'
import { nearestRoomArea, rayBox } from './scale'

type Tool = 'view' | 'scale' | 'wall' | 'door' | 'window' | 'erase'
type ScaleSource = 'estimate' | 'user' | 'ai' | 'text'
interface Plan {
  walls: PxWall[]
  openings: PxOpening[]
}
type Pt = { x: number; y: number }

const MAX_SIDE = 1600

async function loadCanvas(file: File): Promise<{ canvas: HTMLCanvasElement; skew: number; original: HTMLCanvasElement }> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    // imagens pequenas são ampliadas: paredes de 3 px não dá para medir
    const k = Math.min(3, MAX_SIDE / Math.max(img.width, img.height))
    const draw = (deg: number) => {
      const c = document.createElement('canvas')
      const w = img.width * k
      const h = img.height * k
      // a tela cresce ao girar para não cortar os cantos da planta
      const cos = Math.cos((Math.abs(deg) * Math.PI) / 180)
      const sin = Math.sin((Math.abs(deg) * Math.PI) / 180)
      c.width = Math.round(w * cos + h * sin)
      c.height = Math.round(w * sin + h * cos)
      const g = c.getContext('2d', { willReadFrequently: true })!
      g.fillStyle = '#fff'
      g.fillRect(0, 0, c.width, c.height)
      g.imageSmoothingQuality = 'high'
      g.translate(c.width / 2, c.height / 2)
      g.rotate((-deg * Math.PI) / 180)
      g.drawImage(img, -w / 2, -h / 2, w, h)
      return c
    }
    const first = draw(0)
    const skew = skewAngle(first.getContext('2d')!.getImageData(0, 0, first.width, first.height))
    const original = document.createElement('canvas')
    original.width = img.width
    original.height = img.height
    original.getContext('2d')!.drawImage(img, 0, 0)
    return { canvas: skew ? draw(skew) : first, skew, original }
  } finally {
    URL.revokeObjectURL(url)
  }
}

const raster = (c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(0, 0, c.width, c.height)

export function PlanImportModal({ onClose }: { onClose: () => void }) {
  const dropped = usePlanFile((s) => s.file)
  const toast = useStore((s) => s.toast)
  const [src, setSrc] = useState<{ canvas: HTMLCanvasElement; skew: number; name: string } | null>(null)
  const [plan, setPlan] = useState<Plan>({ walls: [], openings: [] })
  const [history, setHistory] = useState<Plan[]>([])
  const [labels, setLabels] = useState<PxRoomLabel[]>([])
  const [mpp, setMpp] = useState(0.01)
  const [source, setSource] = useState<ScaleSource>('estimate')
  const [style, setStyle] = useState<WallStyle>('auto')
  const [sens, setSens] = useState(0)
  const [tool, setTool] = useState<Tool>('view')
  const [pts, setPts] = useState<Pt[]>([])
  const [meters, setMeters] = useState('')
  const [hover, setHover] = useState<Pt | null>(null)
  const [busy, setBusy] = useState('')
  const [name, setName] = useState('Planta importada')
  const [key, setKey] = useState(loadKey)
  const [notes, setNotes] = useState<{ areas: AreaNote[]; dims: DimNote[] }>({ areas: [], dims: [] })
  const [reading, setReading] = useState(false)
  const [found, setFound] = useState('')
  const readId = useRef(0)
  const view = useRef<HTMLCanvasElement>(null)
  const abort = useRef<AbortController | null>(null)

  const commit = (next: Plan) => {
    setHistory((h) => [...h.slice(-40), plan])
    setPlan(next)
  }

  const apply = useCallback((d: Detection, keepScale: boolean) => {
    setPlan({ walls: d.walls, openings: d.openings })
    setHistory([])
    setLabels([])
    if (!keepScale) {
      setMpp(guessScale(d))
      setSource('estimate')
    }
  }, [])

  const open = useCallback(
    async (file: File) => {
      if (!isPlanImage(file)) return toast('Use uma imagem PNG, JPG ou JPEG.', 'error')
      setBusy('Lendo a imagem…')
      setPts([])
      try {
        const s = await loadCanvas(file)
        const base = file.name.replace(/\.[^.]+$/, '')
        setSrc({ ...s, name: base })
        setName(base.slice(0, 60) || 'Planta importada')
        await new Promise((r) => setTimeout(r, 30))
        const d = detectPlan(raster(s.canvas), { sensitivity: 0, style: 'auto' })
        setStyle('auto')
        setSens(0)
        apply(d, false)
        setNotes({ areas: [], dims: [] })
        setFound('')
        const id = ++readId.current
        setReading(true)
        // o texto é lido em segundo plano; a planta já pode ser conferida
        import('./ocr')
          .then(async (o) => {
            const lines = await o.readText(s.canvas)
            const dims = dimNotes(lines, raster(s.canvas))
            let areas = areaNotes(lines)
            if (!dims.length && areas.length < 2 && id === readId.current) {
              // a ampliação parte do arquivo original (quando a planta não precisou ser girada)
              const base = s.skew ? s.canvas : s.original
              const f = s.canvas.width / base.width
              const raw = (await o.readText(base, true)).map((l) => ({ ...l, x: l.x * f, y: l.y * f, w: l.w * f, h: l.h * f }))
              const more: AreaNote[] = []
              // as duas leituras repetem linhas: fica uma por posição
              for (const a of areaNotes(raw)) if (!more.some((b) => Math.hypot(a.x - b.x, a.y - b.y) < 40)) more.push(a)
              areas = [...areas, ...more.filter((a) => !areas.some((b) => Math.hypot(a.x - b.x, a.y - b.y) < 40))]
            }
            if (id === readId.current) setNotes({ areas, dims })
          })
          .catch((e) => {
            console.error('ocr', e)
            if (id === readId.current) setFound('Não foi possível ler o texto da imagem.')
          })
          .finally(() => id === readId.current && setReading(false))
        if (!d.walls.length) toast('Não encontrei paredes. Ajuste a sensibilidade, desenhe as paredes ou use a leitura por IA.', 'error')
      } catch (e) {
        console.error(e)
        toast('Não foi possível abrir esta imagem.', 'error')
      } finally {
        setBusy('')
      }
    },
    [apply, toast],
  )

  useEffect(() => {
    if (!dropped) return
    usePlanFile.setState({ file: null })
    void open(dropped)
  }, [dropped, open])
  useEffect(() => () => abort.current?.abort(), [])

  const redetect = (nextStyle: WallStyle, nextSens: number) => {
    setStyle(nextStyle)
    setSens(nextSens)
    if (src) apply(detectPlan(raster(src.canvas), { sensitivity: nextSens, style: nextStyle }), source === 'user' || source === 'ai')
  }

  // aplica a escala escrita na planta (sem sobrescrever uma medida informada pelo usuário)
  useEffect(() => {
    if (!notes.areas.length && !notes.dims.length) return
    const base = buildDoc('x', plan.walls, plan.openings, mpp)
    const votes = [
      ...notes.dims.map((d) => ({ mpp: d.meters / d.px, weight: 2 })),
      ...notes.areas.flatMap((a) => {
        const area = nearestRoomArea(base, plan.walls, mpp, a)
        const box = rayBox(plan.walls, a)
        return [
          ...(area ? [{ mpp: mpp * Math.sqrt(a.area / area), weight: 1 }] : []),
          ...(box ? [{ mpp: Math.sqrt(a.area / box), weight: 0.8 }] : []),
        ]
      }),
    ]
    const c = consensus(votes)
    const read = `Lido na imagem: ${notes.dims.length} cota(s) e ${notes.areas.length} área(s).`
    // uma medida solta que não bate com nenhuma outra não é confiável
    if (!c || (c.agree < 2 && c.total > 1)) return setFound(`${read} Elas não concordam entre si: informe a escala em "Medir escala".`)
    setFound(`${read} ${c.agree} de ${c.total} medidas concordam.`)
    setLabels(notes.areas.filter((a) => a.name).map((a) => ({ name: a.name!, type: a.type, x: a.x, y: a.y })))
    if (source !== 'user' && source !== 'ai' && Math.abs(c.mpp / mpp - 1) > 0.002) {
      setMpp(c.mpp)
      setSource('text')
    } else if (source === 'estimate') setSource('text')
    // só recalcula quando chegam textos novos ou as paredes mudam
  }, [notes, plan.walls])

  const preview = useMemo(() => buildDoc(name, plan.walls, plan.openings, mpp, labels), [name, plan, mpp, labels])
  const rooms = Object.values(preview.rooms)
  const xs = plan.walls.flatMap((w) => [w.x1, w.x2])
  const ys = plan.walls.flatMap((w) => [w.y1, w.y2])
  const totalW = xs.length ? (Math.max(...xs) - Math.min(...xs)) * mpp : 0
  const totalD = ys.length ? (Math.max(...ys) - Math.min(...ys)) * mpp : 0

  // ----- desenho -----
  useEffect(() => {
    const c = view.current
    if (!c || !src) return
    const W = src.canvas.width
    c.width = W
    c.height = src.canvas.height
    const g = c.getContext('2d')!
    g.drawImage(src.canvas, 0, 0)
    g.fillStyle = 'rgba(255,255,255,0.35)'
    g.fillRect(0, 0, c.width, c.height)
    const px = W / Math.max(1, c.getBoundingClientRect().width) // 1 px de tela
    const line = (a: Pt, b: Pt, color: string, width: number) => {
      g.strokeStyle = color
      g.lineWidth = width
      g.beginPath()
      g.moveTo(a.x, a.y)
      g.lineTo(b.x, b.y)
      g.stroke()
    }
    const label = (text: string, x: number, y: number) => {
      g.font = `600 ${11.5 * px}px sans-serif`
      const w = g.measureText(text).width + 8 * px
      g.fillStyle = 'rgba(16,20,27,0.88)'
      g.fillRect(x - w / 2, y - 8 * px, w, 16 * px)
      g.fillStyle = '#fff'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(text, x, y)
    }
    for (const w of plan.walls) line({ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }, 'rgba(224,130,40,0.8)', Math.max(w.t, 3 * px))
    for (const o of plan.openings) {
      const { index, dist } = nearestWall(plan.walls, o.x, o.y)
      if (index < 0 || dist > plan.walls[index].t * 1.5) continue
      const w = plan.walls[index]
      const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1
      const u = { x: ((w.x2 - w.x1) / L) * (o.w / 2), y: ((w.y2 - w.y1) / L) * (o.w / 2) }
      line({ x: o.x - u.x, y: o.y - u.y }, { x: o.x + u.x, y: o.y + u.y }, o.type === 'door' ? '#17a673' : '#2f7df6', Math.max(w.t, 6 * px))
    }
    for (const w of plan.walls) {
      const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1)
      if (L > 45 * px) label(`${(L * mpp).toFixed(2).replace('.', ',')} m`, (w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2)
    }
    for (const r of rooms) {
      // converte o centro do ambiente (metros, origem no centro das paredes) de volta para pixels
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2
      const cy = (Math.min(...ys) + Math.max(...ys)) / 2
      const x = cx + (r.x + r.w / 2) / mpp
      const y = cy + (r.y + r.d / 2) / mpp
      label(r.name, x, y - 9 * px)
      label(fmtArea(roomArea(r)), x, y + 9 * px)
    }
    const end = pts.length === 1 && hover ? (tool === 'wall' ? ortho(pts[0], hover) : hover) : pts[1]
    if (pts[0] && end) line(pts[0], end, '#e11d8f', 2.5 * px)
    for (const p of pts) {
      g.fillStyle = '#e11d8f'
      g.beginPath()
      g.arc(p.x, p.y, 4.5 * px, 0, Math.PI * 2)
      g.fill()
    }
  })

  const at = (e: React.PointerEvent): Pt => {
    const c = view.current!
    const r = c.getBoundingClientRect()
    return { x: ((e.clientX - r.left) * c.width) / r.width, y: ((e.clientY - r.top) * c.height) / r.height }
  }

  const click = (e: React.PointerEvent) => {
    const p = at(e)
    if (tool === 'scale') {
      setPts(pts.length === 1 ? [pts[0], p] : [p])
    } else if (tool === 'wall') {
      // gruda nas pontas existentes para fechar ambientes
      const r = view.current!.width / view.current!.getBoundingClientRect().width
      let q = p
      for (const w of plan.walls)
        for (const c of [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }]) if (Math.hypot(c.x - p.x, c.y - p.y) < 10 * r) q = c
      if (!pts.length) return setPts([q])
      const a = pts[0]
      const b = ortho(a, q)
      setPts([])
      if (Math.hypot(b.x - a.x, b.y - a.y) < 8) return
      const ts = plan.walls.map((w) => w.t).sort((x, y) => x - y)
      const flip = a.x > b.x || a.y > b.y
      const [s, f] = flip ? [b, a] : [a, b]
      commit({ ...plan, walls: [...plan.walls, { x1: s.x, y1: s.y, x2: f.x, y2: f.y, t: ts[ts.length >> 1] ?? 0.15 / mpp }] })
    } else if (tool === 'door' || tool === 'window') {
      const { index, dist } = nearestWall(plan.walls, p.x, p.y)
      if (index < 0 || dist > Math.max(plan.walls[index].t * 1.5, 16)) return toast('Clique em cima de uma parede.', 'info')
      const w = plan.walls[index]
      const pr = project(w, p.x, p.y)
      const x = w.x1 + ((w.x2 - w.x1) * pr.along) / pr.len
      const y = w.y1 + ((w.y2 - w.y1) * pr.along) / pr.len
      commit({ ...plan, openings: [...plan.openings, { type: tool, x, y, w: (tool === 'door' ? 0.8 : 1.2) / mpp }] })
    } else if (tool === 'erase') {
      const reach = (10 * view.current!.width) / view.current!.getBoundingClientRect().width
      const oi = plan.openings.findIndex((o) => Math.hypot(o.x - p.x, o.y - p.y) < Math.max(o.w / 2, reach))
      if (oi >= 0) return commit({ ...plan, openings: plan.openings.filter((_, i) => i !== oi) })
      const { index, dist } = nearestWall(plan.walls, p.x, p.y)
      if (index >= 0 && dist < Math.max(plan.walls[index].t, reach)) commit({ ...plan, walls: plan.walls.filter((_, i) => i !== index) })
    }
  }

  const applyMeasure = () => {
    const v = Number(meters.replace(',', '.'))
    const d = pts.length === 2 ? Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) : 0
    if (!(v > 0) || d < 5) return toast('Marque dois pontos na imagem e digite a distância real em metros.', 'error')
    setMpp(v / d)
    setSource('user')
    setPts([])
    setMeters('')
    setTool('view')
  }

  const setTotalWidth = (text: string) => {
    const v = Number(text.replace(',', '.'))
    if (!(v > 0) || !totalW || Math.abs(v - totalW) < 0.005) return
    setMpp((mpp * v) / totalW)
    setSource('user')
  }

  const runAI = async () => {
    if (!src || !key.trim()) return
    storeKey(key.trim())
    setBusy('A IA está lendo a planta… pode levar um minuto.')
    abort.current = new AbortController()
    try {
      const ai = await readPlanWithAI(src.canvas, key.trim(), abort.current.signal)
      if (!ai.walls.length) throw new Error('A IA não encontrou paredes nesta imagem.')
      const local = detectPlan(raster(src.canvas), { sensitivity: sens, style })
      const walls = snapToImage(ai.walls, local, Math.max(src.canvas.width, src.canvas.height))
      setHistory((h) => [...h, plan])
      setPlan({ walls, openings: ai.openings })
      setLabels(ai.labels)
      if (ai.mpp && source !== 'user') {
        setMpp(ai.mpp)
        setSource('ai')
      } else if (source === 'estimate') setMpp(guessScale({ walls, openings: ai.openings, style: 'filled' }))
      toast('Leitura concluída. Confira as paredes e as medidas antes de criar.', 'success')
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast((e as Error).message === 'Failed to fetch' ? 'Sem conexão com a API (verifique a internet).' : (e as Error).message, 'error')
    } finally {
      setBusy('')
    }
  }

  const create = async () => {
    setBusy('Criando o modelo 3D…')
    try {
      if (!useStore.getState().readOnly) await saveNow({ silent: true, thumb: false })
      // sempre um projeto novo: o projeto aberto não é alterado
      await saveProject(preview)
      openDoc(preview)
      useStore.getState().set({ layout: 'split', mode: 'edit' })
      void syncLocal()
      toast(`Modelo criado: ${Object.keys(preview.walls).length} paredes e ${rooms.length} ambientes.`, 'success')
      onClose()
    } catch (e) {
      console.error(e)
      toast('Não foi possível criar o projeto.', 'error')
      setBusy('')
    }
  }

  const tools: Array<[Tool, string, React.ReactNode]> = [
    ['view', 'Ver', <MousePointer2 size={14} key="v" />],
    ['scale', 'Medir escala', <Ruler size={14} key="s" />],
    ['wall', 'Parede', <Minus size={14} key="w" />],
    ['door', 'Porta', <DoorOpen size={14} key="d" />],
    ['window', 'Janela', <AppWindow size={14} key="j" />],
    ['erase', 'Apagar', <Eraser size={14} key="e" />],
  ]
  const hint: Record<Tool, string> = {
    view: 'Laranja = parede · verde = porta · azul = janela. Corrija o que estiver errado com as ferramentas acima.',
    scale: 'Clique nas duas pontas de uma medida que você conhece e digite o valor ao lado.',
    wall: 'Clique no início e no fim da parede.',
    door: 'Clique em uma parede para colocar uma porta.',
    window: 'Clique em uma parede para colocar uma janela.',
    erase: 'Clique em uma porta, janela ou parede para apagar.',
  }

  const picker = (
    <input
      type="file"
      accept="image/png,image/jpeg,.png,.jpg,.jpeg"
      className="hidden"
      data-testid="plan-file-input"
      onChange={(e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) void open(f)
      }}
    />
  )

  return (
    <Modal
      title="Criar o 3D a partir de uma planta baixa"
      width={src ? 1280 : 640}
      onClose={onClose}
      footer={
        src ? (
          <>
            <label className="btn mr-auto">
              <ImageUp size={14} /> Trocar imagem
              {picker}
            </label>
            <input className="input !w-56" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome do novo projeto" />
            <button className="btn btn-primary" data-testid="plan-create" disabled={!plan.walls.length || !!busy || reading} onClick={() => void create()}>
              <Box size={14} /> Criar modelo 3D
            </button>
          </>
        ) : undefined
      }
    >
      {!src && (
        <label className="grid cursor-pointer place-items-center gap-3 rounded-xl border-2 border-dashed border-[var(--line)] p-12 text-center hover:border-[var(--accent)]">
          {busy ? <Loader2 size={34} className="animate-spin" /> : <ImageUp size={34} />}
          <span className="text-[14px]">{busy || 'Arraste a imagem da planta aqui ou clique para escolher'}</span>
          <span className="text-[12px] text-[var(--muted)]">PNG, JPG ou JPEG. Melhor resultado: planta vista de frente, nítida, com paredes escuras.</span>
          {picker}
        </label>
      )}
      {src && (
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-[320px] flex-1">
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              {tools.map(([id, t, icon]) => (
                <button
                  key={id}
                  className={`btn ${tool === id ? '!border-[var(--accent)] !text-[var(--accent)]' : ''}`}
                  onClick={() => {
                    setTool(id)
                    setPts([])
                  }}
                >
                  {icon} {t}
                </button>
              ))}
              <button
                className="btn-icon"
                title="Desfazer"
                disabled={!history.length}
                onClick={() => {
                  setPlan(history[history.length - 1])
                  setHistory(history.slice(0, -1))
                }}
              >
                <Undo2 size={15} />
              </button>
            </div>
            <div className="grid place-items-center rounded-lg border border-[var(--line)] bg-[#0b0e13] p-2">
              <canvas
                ref={view}
                data-testid="plan-canvas"
                className="max-h-[58vh] max-w-full"
                style={{ cursor: tool === 'view' ? 'default' : 'crosshair' }}
                onPointerDown={click}
                onPointerMove={(e) => pts.length === 1 && setHover(at(e))}
              />
            </div>
            <p className="mt-1.5 text-[12px] text-[var(--muted)]">
              {busy ? busy : hint[tool]}
              {src.skew ? ` A imagem foi endireitada em ${Math.abs(src.skew).toFixed(1).replace('.', ',')}°.` : ''}
            </p>
          </div>

          <div className="w-[290px] shrink-0 space-y-3">
            <div className="card space-y-2 p-3">
              <div className="font-medium">Escala e dimensões</div>
              <p className={`text-[12px] ${source === 'estimate' ? 'text-amber-300' : 'text-emerald-300'}`}>
                {source === 'estimate' && 'Escala apenas estimada. Informe uma medida real para as dimensões ficarem corretas.'}
                {source === 'user' && 'Escala ajustada pela sua medida.'}
                {source === 'ai' && 'Escala lida das cotas pela IA. Confira uma medida.'}
                {source === 'text' && 'Escala calculada pelas medidas escritas na imagem. Confira uma delas.'}
              </p>
              {(reading || found) && (
                <p className="flex items-center gap-1.5 text-[11.5px] text-[var(--muted)]" data-testid="plan-read">
                  {reading ? <><Loader2 size={12} className="animate-spin" /> Lendo medidas escritas…</> : found}
                </p>
              )}
              {notes.areas.map((a, i) => {
                const got = nearestRoomArea(preview, plan.walls, mpp, a)
                return (
                  <div key={i} className="flex justify-between gap-2 text-[11.5px]">
                    <span className="truncate">{a.name ?? 'Ambiente'}</span>
                    <span className={`shrink-0 ${got && Math.abs(got / a.area - 1) < 0.12 ? 'text-emerald-300' : 'text-amber-300'}`}>
                      planta {a.area.toFixed(2).replace('.', ',')} · modelo {got ? got.toFixed(2).replace('.', ',') : '—'}
                    </span>
                  </div>
                )
              })}
              {tool === 'scale' && pts.length === 2 && (
                <div className="flex gap-1.5">
                  <input autoFocus className="input" data-testid="plan-meters" placeholder="distância em metros" value={meters} onChange={(e) => setMeters(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && applyMeasure()} />
                  <button className="btn" onClick={applyMeasure}>
                    OK
                  </button>
                </div>
              )}
              <label className="flex items-center justify-between gap-2 text-[12px]">
                Largura total (m)
                <input
                  key={totalW.toFixed(2)}
                  data-testid="plan-width"
                  className="input !w-24"
                  defaultValue={totalW.toFixed(2).replace('.', ',')}
                  onBlur={(e) => setTotalWidth(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && setTotalWidth((e.target as HTMLInputElement).value)}
                />
              </label>
              <div className="text-[12px] text-[var(--muted)]">
                Profundidade: {totalD.toFixed(2).replace('.', ',')} m
                <br />
                {plan.walls.length} paredes · {plan.openings.filter((o) => o.type === 'door').length} portas · {plan.openings.filter((o) => o.type === 'window').length} janelas
                <br />
                {rooms.length} ambientes · {fmtArea(rooms.reduce((s, r) => s + roomArea(r), 0))}
                <br />
                Maior parede: {Math.max(0, ...Object.values(preview.walls).map(wallLength)).toFixed(2).replace('.', ',')} m
              </div>
            </div>

            <div className="card space-y-2 p-3">
              <div className="font-medium">Ajustar a leitura</div>
              <select className="input" value={style} onChange={(e) => redetect(e.target.value as WallStyle, sens)}>
                <option value="auto">Paredes: detectar automaticamente</option>
                <option value="filled">Paredes cheias (pintadas)</option>
                <option value="double">Paredes de linha dupla (vazadas)</option>
              </select>
              <Slider label="Sensibilidade" min={-60} max={60} step={5} value={sens} onChange={(v) => redetect(style, v)} />
              <p className="text-[11px] text-[var(--muted)]">Mudar estes ajustes refaz a leitura e descarta correções manuais.</p>
            </div>

            <details className="card p-3">
              <summary className="cursor-pointer font-medium">Leitura com IA (opcional)</summary>
              <div className="mt-2 space-y-2">
                <p className="text-[11.5px] text-[var(--muted)]">Lê as cotas escritas e o nome dos ambientes. Precisa de internet e de uma chave da API da Anthropic (cobrada por uso). A imagem é enviada à Anthropic; a chave fica salva só neste navegador.</p>
                <input className="input" type="password" autoComplete="off" placeholder="sk-ant-..." value={key} onChange={(e) => setKey(e.target.value)} />
                <div className="flex gap-1.5">
                  <button className="btn" data-testid="plan-ai" disabled={!key.trim() || !!busy} onClick={() => void runAI()}>
                    {busy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} Ler com IA
                  </button>
                  {key && (
                    <button
                      className="btn"
                      onClick={() => {
                        setKey('')
                        storeKey('')
                      }}
                    >
                      Esquecer chave
                    </button>
                  )}
                </div>
              </div>
            </details>
          </div>
        </div>
      )}
    </Modal>
  )
}

/** mantém a parede na horizontal/vertical quando estiver quase reta */
function ortho(a: Pt, b: Pt): Pt {
  const dx = Math.abs(b.x - a.x)
  const dy = Math.abs(b.y - a.y)
  if (dy < dx * 0.15) return { x: b.x, y: a.y }
  if (dx < dy * 0.15) return { x: a.x, y: b.y }
  return b
}
