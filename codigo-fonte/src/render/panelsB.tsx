import { useEffect, useState } from 'react'
import { Download, Eye, Film, Image as ImageIcon, Play, Square, Trash2, ArrowUp, ArrowDown, Gauge, Globe2, Plus } from 'lucide-react'
import { useStore } from '../store/useStore'
import { Field, Row, Slider, Toggle } from '../components/ui'
import { MATERIALS } from '../materials/library'
import { STYLES } from '../styles/interiorStyles'
import type { PanoPoint, QualityLevel } from '../types'
import type { GlassType } from '../types'
import { listRenders, removeRender, getRender, type RenderRecord } from '../projects/db'
import { PHOTO_PRESETS } from './presets'
import { QUALITY } from './presets'
import { applyPhotoPreset, updatePhoto, updateRender, addPano, updatePano, deletePano, updateSeqStep, removeSeqStep, moveSeqStep } from './actions'
import { cancelJob, ext, runJob, saveFile, showResult } from './jobs'
import { maxRenderSize, renderPanorama, renderStill, webpSupported } from './exporter'
import { pickVideoMime, recordSequence, stepTimes } from './sequence'
import { readPose } from './camera'
import { renderPathTraced, ptSupported, finishPathTrace } from './pathtrace'
import { useRenderUI } from './ui'
import { useRenderSettings } from './hooks'
import { applyVariant, startCompare, stopCompare, type VariantSpec } from './compare'
import { sceneApi } from '../scene/sceneApi'

// ============================================================ QUALIDADE
export function gpuInfo() {
  const gl = sceneApi.gl?.getContext() as WebGL2RenderingContext | undefined
  let renderer = 'desconhecida'
  if (gl) {
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER))
  }
  const software = /swiftshader|llvmpipe|software|basic render/i.test(renderer)
  const integrated = /intel|uhd|iris|mali|adreno|apple m\d?$/i.test(renderer)
  const rec: QualityLevel = software ? 'fast' : integrated ? 'medium' : 'high'
  return { renderer, software, rec, maxTex: sceneApi.gl?.capabilities.maxTextureSize ?? 0 }
}

export function QualityTab() {
  const r = useRenderSettings()
  const ui = useRenderUI()
  const [info, setInfo] = useState(gpuInfo())
  const [bench, setBench] = useState<string | null>(null)
  useEffect(() => setInfo(gpuInfo()), [])
  const runBench = async () => {
    const gl = sceneApi.gl
    if (!gl) return
    const t0 = performance.now()
    let n = 0
    await new Promise<void>((res) => {
      const f = () => {
        n++
        if (performance.now() - t0 > 2000) res()
        else requestAnimationFrame(f)
      }
      requestAnimationFrame(f)
    })
    const fps = (n / (performance.now() - t0)) * 1000
    const rec: QualityLevel = fps > 50 ? (r.quality === 'ultra' || r.quality === 'cinematic' ? 'ultra' : 'high') : fps > 28 ? 'medium' : 'fast'
    setBench(`${fps.toFixed(0)} quadros/s no nível ${QUALITY[r.quality].label}. Recomendado: ${QUALITY[rec].label}.`)
  }
  return (
    <div className="space-y-3" data-testid="tab-quality">
      <div className="section-title !mt-0">Nível de qualidade</div>
      <div className="space-y-1.5">
        {(['fast', 'medium', 'high', 'ultra', 'cinematic'] as QualityLevel[]).map((q) => (
          <button key={q} data-testid={`q-${q}`} onClick={() => updateRender({ quality: q })} className={`card w-full p-2 text-left ${r.quality === q ? '!border-[var(--accent)] ring-1 ring-[var(--accent)]' : ''}`}>
            <div className="text-[12.5px] font-medium text-white/90">{QUALITY[q].label} {info.rec === q && <span className="ml-1 rounded bg-emerald-500/20 px-1.5 text-[9.5px] text-emerald-300">recomendado p/ seu equipamento</span>}</div>
            <div className="text-[10.5px] text-[var(--muted)]">{QUALITY[q].desc}</div>
          </button>
        ))}
      </div>
      <div className="space-y-2">
        <Toggle checked={r.ao} onChange={(v) => updateRender({ ao: v })} label="Oclusão de ambiente (cantos escurecidos)" />
        {r.ao && <Slider label="Intensidade da oclusão" min={0.3} max={3} step={0.1} value={r.aoIntensity} onChange={(v) => updateRender({ aoIntensity: v })} fmt={(v) => v.toFixed(1)} />}
        <Toggle checked={r.reflections} onChange={(v) => updateRender({ reflections: v })} label="Reflexos em espelhos e pisos polidos" />
      </div>
      <div>
        <div className="section-title">Desempenho do equipamento</div>
        <div className="space-y-1 rounded-lg bg-black/25 p-2 text-[11px] text-white/75" data-testid="gpu-info">
          <div>Placa de vídeo: <b className="break-all">{info.renderer}</b></div>
          <div>Textura máx.: {info.maxTex}px · Resolução máx. de exportação: {maxRenderSize()}px</div>
          <div>Quadros/s agora: <b>{ui.fps > 0 ? ui.fps.toFixed(0) : '—'}</b></div>
          {info.software && <div className="text-amber-300">Renderização por software (sem GPU): use “Rápido”, ou ative a aceleração de hardware no navegador.</div>}
        </div>
        <button className="btn mt-1.5 w-full justify-center" data-testid="bench" onClick={runBench}><Gauge size={14} /> Medir desempenho (2 s)</button>
        {bench && <div className="mt-1 text-[11px] text-emerald-300">{bench}</div>}
        <p className="mt-2 text-[10px] leading-relaxed text-[var(--muted)]">Nas ferramentas de edição o programa sempre usa um perfil leve — a qualidade escolhida vale para Renderização, Apresentação e Passeio. Motor: WebGL 2 (WebGPU não utilizado: as bibliotecas de pós-processamento e oclusão ainda são WebGL).</p>
      </div>
    </div>
  )
}

// ============================================================ FOTO
export function PhotoTab() {
  const r = useRenderSettings()
  const p = r.photo
  return (
    <div className="space-y-3" data-testid="tab-photo">
      <div className="section-title !mt-0">Modo fotografia</div>
      <div className="grid grid-cols-2 gap-1.5">
        {Object.entries(PHOTO_PRESETS).map(([id, pr]) => (
          <button key={id} title={pr.desc} data-testid={`photo-${id}`} className={`btn justify-center !px-1 text-[10.5px] ${p.preset === id ? 'btn-primary' : ''}`} onClick={() => applyPhotoPreset(id)}>
            {pr.label}
          </button>
        ))}
      </div>
      <div className="text-[10.5px] text-[var(--muted)]">{PHOTO_PRESETS[p.preset]?.desc ?? 'Ajuste personalizado.'}</div>
      <div className="space-y-2">
        <Slider label="Exposição" min={-2} max={2} step={0.05} value={p.ev} onChange={(v) => updatePhoto({ ev: v, preset: 'custom' })} fmt={(v) => `${v > 0 ? '+' : ''}${v.toFixed(2)} EV`} />
        <Slider label="Balanço de branco (frio ↔ quente)" min={-1} max={1} step={0.02} value={p.temp} onChange={(v) => updatePhoto({ temp: v, preset: 'custom' })} fmt={(v) => v.toFixed(2)} />
        <Slider label="Matiz (verde ↔ magenta)" min={-1} max={1} step={0.02} value={p.tint} onChange={(v) => updatePhoto({ tint: v, preset: 'custom' })} fmt={(v) => v.toFixed(2)} />
        <Slider label="Contraste" min={0.6} max={1.6} step={0.02} value={p.contrast} onChange={(v) => updatePhoto({ contrast: v, preset: 'custom' })} fmt={(v) => v.toFixed(2)} />
        <Slider label="Saturação" min={0} max={2} step={0.02} value={p.saturation} onChange={(v) => updatePhoto({ saturation: v, preset: 'custom' })} fmt={(v) => v.toFixed(2)} />
        <Slider label="Vinheta" min={0} max={1} step={0.02} value={p.vignette} onChange={(v) => updatePhoto({ vignette: v, preset: 'custom' })} fmt={(v) => `${Math.round(v * 100)}%`} />
        <Slider label="Nitidez" min={0} max={1} step={0.02} value={p.sharpen} onChange={(v) => updatePhoto({ sharpen: v, preset: 'custom' })} fmt={(v) => `${Math.round(v * 100)}%`} />
        <Slider label="Brilho (bloom)" min={0} max={0.6} step={0.01} value={p.bloom} onChange={(v) => updatePhoto({ bloom: v, preset: 'custom' })} fmt={(v) => `${Math.round(v * 100)}%`} />
        <Field label="Curva de cor (tone mapping)">
          <select className="select" value={p.tone} onChange={(e) => updatePhoto({ tone: e.target.value as typeof p.tone, preset: 'custom' })}>
            <option value="aces">ACES (cinematográfica)</option>
            <option value="agx">AgX (suave, realista)</option>
            <option value="neutral">Neutra (cores fiéis)</option>
          </select>
        </Field>
        <Toggle checked={p.dof} onChange={(v) => updatePhoto({ dof: v, preset: 'custom' })} label="Profundidade de campo (foco na aba Câmeras)" />
      </div>
      <p className="text-[10px] text-[var(--muted)]">Estes ajustes são aplicados à imagem final — nunca alteram os materiais do projeto.</p>
    </div>
  )
}

// ============================================================ EXPORTAÇÃO
const PT_SIZES: [number, number][] = [[640, 360], [1280, 720], [1920, 1080], [2560, 1440], [3840, 2160]]
const SIZES: [string, number, number][] = [['1280 × 720 (HD)', 1280, 720], ['1920 × 1080 (Full HD)', 1920, 1080], ['2560 × 1440 (2K)', 2560, 1440], ['3840 × 2160 (4K)', 3840, 2160]]

export async function exportImage(w: number, h: number, format: 'png' | 'jpeg' | 'webp', quality: number, samples: number, name: string) {
  const blob = await runJob(`Renderizando ${w}×${h}`, (p, c) => renderStill({ width: w, height: h, format, quality, samples, name }, (x, l) => p(x, l), c))
  if (blob) await showResult('image', name, blob, w, h)
  return blob
}
export async function exportPT(w: number, h: number, samples: number, bounces: number, fmt: 'png' | 'jpeg', name: string) {
  useRenderUI.getState().set({ ptLive: true })
  const blob = await runJob('Render realista (path tracing)', async (p, c) => {
    await new Promise((r) => setTimeout(r, 150))
    return renderPathTraced({ width: w, height: h, samples, bounces, format: fmt, quality: 0.95 }, (x, l) => p(x, l), c)
  })
  useRenderUI.getState().set({ ptLive: false })
  if (blob) await showResult('image', name, blob, w, h)
  return blob
}
export { finishPathTrace }
export async function exportPano(pt: PanoPoint, format: 'jpeg' | 'png' = 'jpeg') {
  const blob = await runJob(`Panorama 360° — ${pt.name}`, (p, c) => renderPanorama(pt.position, pt.width, (x, l) => p(x, l), c, format))
  if (blob) {
    const rec = await showResult('pano', `${pt.name} 360`, blob, pt.width, pt.width / 2)
    updatePano(pt.id, { renderId: rec.id })
  }
  return blob
}
export async function exportVideo() {
  const blob = await runJob('Gravando vídeo', (p, c) => recordSequence((x, l) => p(x, l), c))
  if (blob) await showResult('video', 'Apresentação', blob)
  return blob
}

export function ExportTab() {
  const doc = useStore((s) => s.doc)
  const ui = useRenderUI()
  const cams = doc.cameras ?? []
  const seq = doc.sequence ?? []
  const panos = doc.panos ?? []
  const [sz, setSz] = useState(1)
  const [cw, setCw] = useState(2000)
  const [ch, setCh] = useState(1200)
  const [fmt, setFmt] = useState<'png' | 'jpeg' | 'webp'>('png')
  const [qual, setQual] = useState(0.92)
  const [samples, setSamples] = useState(4)
  const [camId, setCamId] = useState('')
  const [ptSize, setPtSize] = useState(0)
  const [ptSamples, setPtSamples] = useState(64)
  const [ptBounces, setPtBounces] = useState(5)
  const [ptFmt, setPtFmt] = useState<'png' | 'jpeg'>('png')
  const [gallery, setGallery] = useState<RenderRecord[]>([])
  const projId = doc.id
  const reload = () => listRenders(projId).then((l) => setGallery(l.sort((a, b) => b.createdAt - a.createdAt)))
  useEffect(() => {
    reload()
  }, [projId, ui.preview])
  const custom = sz === 4
  const W = custom ? cw : SIZES[sz][1]
  const H = custom ? ch : SIZES[sz][2]
  const max = maxRenderSize()
  const tooBig = W > max || H > max
  const { items, total } = stepTimes(seq, cams)
  const gen = async () => {
    if (camId) {
      const c = cams.find((x) => x.id === camId)
      if (c) (await import('./camera')).applyCamera(c)
      await new Promise((r) => setTimeout(r, 400))
    }
    exportImage(W, H, fmt, qual, samples, `Render ${W}x${H}`)
  }
  const addPanoHere = () => {
    const p = readPose()
    if (!p) return
    addPano({ name: `Panorama ${panos.length + 1}`, position: [p.position[0], p.position[1], p.position[2]], width: 4096 })
  }
  const addPanoRooms = () =>
    Object.values(doc.rooms).forEach((r) => addPano({ name: r.name, roomId: r.id, position: [r.x + r.w / 2, 1.5, r.y + r.d / 2], width: 4096 }))
  return (
    <div className="space-y-3" data-testid="tab-export">
      <div className="rounded-lg border border-emerald-400/30 bg-emerald-950/20 p-2" data-testid="pt-box">
        <div className="section-title !mt-0">Render realista (path tracing)</div>
        <p className="mb-1.5 text-[10.5px] leading-relaxed text-white/65">Simula a luz de verdade: o sol e o céu entram pelas janelas e rebatem nas paredes, piso e teto; sombras suaves físicas; espelhos, metais e vidro corretos. A imagem fica mais limpa a cada amostra. Exige placa de vídeo — com GPU dedicada leva de segundos a poucos minutos.</p>
        <Row>
          <Field label="Resolução">
            <select className="select" data-testid="pt-size" value={ptSize} onChange={(e) => setPtSize(parseInt(e.target.value))}>
              <option value={0}>640 × 360 (teste)</option>
              <option value={1}>1280 × 720</option>
              <option value={2}>1920 × 1080</option>
              <option value={3}>2560 × 1440</option>
              <option value={4}>3840 × 2160</option>
            </select>
          </Field>
          <Field label="Amostras (qualidade)">
            <select className="select" data-testid="pt-samples" value={ptSamples} onChange={(e) => setPtSamples(parseInt(e.target.value))}>
              {[8, 32, 64, 128, 256, 512, 1024].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </Field>
        </Row>
        <Row>
          <Field label="Rebatimentos de luz">
            <select className="select" data-testid="pt-bounces" value={ptBounces} onChange={(e) => setPtBounces(parseInt(e.target.value))}>
              {[3, 5, 8, 12].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </Field>
          <Field label="Formato">
            <select className="select" value={ptFmt} onChange={(e) => setPtFmt(e.target.value as 'png' | 'jpeg')}>
              <option value="png">PNG</option>
              <option value="jpeg">JPEG</option>
            </select>
          </Field>
        </Row>
        {!ptSupported() && <div className="text-[11px] text-amber-300">Sua placa/navegador não oferece texturas float (EXT_color_buffer_float): o path tracing não roda aqui.</div>}
        <button className="btn btn-primary mt-2 w-full justify-center" data-testid="pt-go" disabled={!!ui.busy || !ptSupported()} onClick={() => { const [w, h] = PT_SIZES[ptSize]; exportPT(w, h, ptSamples, ptBounces, ptFmt, `Render realista ${w}x${h}`) }}>
          Renderizar com iluminação real
        </button>
        <p className="mt-1 text-[10px] text-[var(--muted)]">Dica: comece em 640×360 com 32 amostras para checar o enquadramento e a luz; depois suba. Use “Concluir agora” se já estiver bom.</p>
      </div>

      <div>
        <div className="section-title">Imagem em alta resolução (rasterizada, rápida)</div>
        <div className="space-y-2">
          <Field label="Resolução">
            <select className="select" data-testid="exp-size" value={sz} onChange={(e) => setSz(parseInt(e.target.value))}>
              {SIZES.map((s, i) => (
                <option key={i} value={i}>{s[0]}</option>
              ))}
              <option value={4}>Personalizada…</option>
            </select>
          </Field>
          {custom && (
            <Row>
              <Field label="Largura"><input type="number" className="input" value={cw} min={320} max={max} onChange={(e) => setCw(Math.max(64, parseInt(e.target.value) || 0))} /></Field>
              <Field label="Altura"><input type="number" className="input" value={ch} min={180} max={max} onChange={(e) => setCh(Math.max(64, parseInt(e.target.value) || 0))} /></Field>
            </Row>
          )}
          {tooBig && <div className="text-[11px] text-amber-300">Esta resolução excede o limite da sua GPU ({max}px). Escolha uma menor.</div>}
          <Row>
            <Field label="Formato">
              <select className="select" data-testid="exp-fmt" value={fmt} onChange={(e) => setFmt(e.target.value as typeof fmt)}>
                <option value="png">PNG (sem perdas)</option>
                <option value="jpeg">JPEG</option>
                <option value="webp" disabled={!webpSupported()}>WebP{webpSupported() ? '' : ' (indisponível)'}</option>
              </select>
            </Field>
            <Field label="Suavização (amostras)">
              <select className="select" data-testid="exp-samples" value={samples} onChange={(e) => setSamples(parseInt(e.target.value))}>
                {[1, 2, 4, 8, 16].map((n) => (
                  <option key={n} value={n}>{n}× {n === 1 ? '(rápido)' : n >= 8 ? '(lento)' : ''}</option>
                ))}
              </select>
            </Field>
          </Row>
          {fmt !== 'png' && <Slider label="Qualidade da compressão" min={0.5} max={1} step={0.01} value={qual} onChange={setQual} fmt={(v) => `${Math.round(v * 100)}%`} />}
          <Field label="Câmera">
            <select className="select" value={camId} onChange={(e) => setCamId(e.target.value)}>
              <option value="">Vista atual</option>
              {cams.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </Field>
          <button className="btn btn-primary w-full justify-center" data-testid="exp-go" disabled={tooBig || !!ui.busy} onClick={gen}>
            <ImageIcon size={14} /> Renderizar imagem
          </button>
        </div>
      </div>

      <div>
        <div className="section-title">Panoramas 360° ({panos.length})</div>
        <div className="flex gap-1.5">
          <button className="btn flex-1 justify-center text-[11px]" data-testid="pano-add" onClick={addPanoHere}><Plus size={12} /> Na câmera atual</button>
          <button className="btn flex-1 justify-center text-[11px]" data-testid="pano-rooms" onClick={addPanoRooms}><Plus size={12} /> Um por ambiente</button>
        </div>
        <div className="mt-1.5 space-y-1">
          {panos.map((p) => (
            <div key={p.id} className="card p-1.5" data-testid="pano-item">
              <div className="flex items-center gap-1">
                <input className="input !h-7 flex-1 !text-[12px]" value={p.name} onChange={(e) => updatePano(p.id, { name: e.target.value })} />
                <select className="select !h-7 !w-20 !text-[11px]" value={p.width} onChange={(e) => updatePano(p.id, { width: parseInt(e.target.value) })}>
                  {[2048, 4096, 8192].map((w) => (
                    <option key={w} value={w}>{w}px</option>
                  ))}
                </select>
                <button className="btn-icon !h-7 !w-7" title="Excluir" onClick={() => deletePano(p.id)}><Trash2 size={12} /></button>
              </div>
              <div className="mt-1 flex gap-1">
                <button className="btn flex-1 justify-center text-[11px]" data-testid="pano-gen" disabled={!!ui.busy} onClick={() => exportPano(p)}><Globe2 size={12} /> Gerar</button>
                <button className="btn flex-1 justify-center text-[11px]" data-testid="pano-view" disabled={!p.renderId} onClick={() => ui.set({ panoView: p.id })}><Eye size={12} /> Ver 360°</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <div className="section-title">Vídeo de apresentação</div>
        {seq.length === 0 && <div className="rounded-lg border border-white/10 px-3 py-3 text-center text-[11.5px] text-white/45">Salve câmeras na aba Câmeras e use o botão “+ sequência”.</div>}
        <div className="space-y-1">
          {seq.map((s, i) => {
            const c = cams.find((x) => x.id === s.camId)
            return (
              <div key={s.id} className="card p-1.5" data-testid="seq-step">
                <div className="flex items-center gap-1 text-[12px]">
                  <span className="w-4 text-center text-[var(--muted)]">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{c?.name ?? '(câmera removida)'}</span>
                  <button className="btn-icon !h-6 !w-6" onClick={() => moveSeqStep(s.id, -1)}><ArrowUp size={11} /></button>
                  <button className="btn-icon !h-6 !w-6" onClick={() => moveSeqStep(s.id, 1)}><ArrowDown size={11} /></button>
                  <button className="btn-icon !h-6 !w-6" onClick={() => removeSeqStep(s.id)}><Trash2 size={11} /></button>
                </div>
                <div className="mt-1 grid grid-cols-3 gap-1 text-[10px] text-[var(--muted)]">
                  {i > 0 && (
                    <label>Movimento (s)<input type="number" step={0.5} min={0.5} className="input !h-6 !px-1" value={s.duration} onChange={(e) => updateSeqStep(s.id, { duration: Math.max(0.5, parseFloat(e.target.value) || 1) })} /></label>
                  )}
                  <label>Parada (s)<input type="number" step={0.5} min={0} className="input !h-6 !px-1" value={s.hold} onChange={(e) => updateSeqStep(s.id, { hold: Math.max(0, parseFloat(e.target.value) || 0) })} /></label>
                  <label>Transição<select className="select !h-6 !px-1 !text-[10px]" value={s.ease} onChange={(e) => updateSeqStep(s.id, { ease: e.target.value as 'linear' | 'smooth' })}><option value="smooth">Suave</option><option value="linear">Linear</option></select></label>
                </div>
                <div className="mt-1 flex gap-1">
                  <button className="btn flex-1 justify-center !py-0.5 text-[10px]" onClick={() => { const p = readPose(); if (p) updateSeqStep(s.id, { poi: p.target }) }}>Olhar para o ponto da vista atual</button>
                  {s.poi && <button className="btn !py-0.5 text-[10px]" onClick={() => updateSeqStep(s.id, { poi: null })}>Limpar</button>}
                </div>
              </div>
            )
          })}
        </div>
        {seq.length > 0 && (
          <>
            <div className="relative mt-2 h-5 rounded bg-black/30" data-testid="timeline">
              {items.map((it) => (
                <div key={it.id} className="absolute top-0 h-full border-l border-white/30 bg-[var(--accent)]/25" style={{ left: `${(it.start / total) * 100}%`, width: `${((it.move + it.hold) / total) * 100}%` }} />
              ))}
              <div className="absolute top-0 h-full w-0.5 bg-white" style={{ left: `${Math.min(100, (ui.seqT / (total || 1)) * 100)}%` }} />
            </div>
            <input type="range" className="mt-1 w-full" min={0} max={total} step={0.1} value={Math.min(ui.seqT, total)} onChange={(e) => ui.set({ seqT: parseFloat(e.target.value), seqPlaying: false })} />
            <div className="text-[10.5px] text-[var(--muted)]">Duração total: {total.toFixed(1)} s</div>
            <div className="mt-1 flex gap-1.5">
              <button className="btn flex-1 justify-center" data-testid="seq-play" onClick={() => ui.set(ui.seqPlaying ? { seqPlaying: false } : { seqPlaying: true, seqT: ui.seqT >= total ? 0 : ui.seqT })}>
                {ui.seqPlaying ? <Square size={13} /> : <Play size={13} />} {ui.seqPlaying ? 'Parar' : 'Reproduzir'}
              </button>
              <button className="btn btn-primary flex-1 justify-center" data-testid="seq-record" disabled={!pickVideoMime() || !!ui.busy} onClick={exportVideo}>
                <Film size={13} /> Gravar WebM
              </button>
            </div>
            {!pickVideoMime() && <div className="text-[11px] text-amber-300">Este navegador não grava WebM.</div>}
            <p className="mt-1 text-[10px] text-[var(--muted)]">O vídeo é gravado em tempo real a partir da cena 3D, na resolução da janela: leva exatamente a duração da sequência.</p>
          </>
        )}
      </div>

      <div>
        <div className="section-title">Galeria deste projeto ({gallery.length})</div>
        <p className="mb-1 text-[10px] text-[var(--muted)]">Guardada no navegador, separada do arquivo do projeto.</p>
        <div className="space-y-1">
          {gallery.map((g) => (
            <div key={g.id} className="card flex items-center gap-1 p-1.5 text-[11.5px]" data-testid="gallery-item">
              <span className="min-w-0 flex-1 truncate">{g.kind === 'image' ? '🖼' : g.kind === 'pano' ? '🌐' : '🎬'} {g.name}{g.width ? ` · ${g.width}×${g.height}` : ''}</span>
              <button className="btn-icon !h-6 !w-6" title="Baixar" onClick={async () => { const r = await getRender(g.id); if (r) saveFile(g.name, r.blob) }}><Download size={12} /></button>
              <button className="btn-icon !h-6 !w-6" title="Excluir" onClick={async () => { await removeRender(g.id); reload() }}><Trash2 size={12} /></button>
            </div>
          ))}
        </div>
      </div>
      <button className="hidden" onClick={cancelJob}>{ext('')}</button>
    </div>
  )
}

// ============================================================ COMPARAR
export function CompareTab() {
  const ui = useRenderUI()
  const [kind, setKind] = useState<VariantSpec['kind']>('floor')
  const [mat, setMat] = useState('tile-marble')
  const [style, setStyle] = useState('minimalista')
  const [tone, setTone] = useState<'light' | 'dark'>('light')
  const [k, setK] = useState(4000)
  const [qa, setQa] = useState<QualityLevel>('fast')
  const [qb, setQb] = useState<QualityLevel>('cinematic')
  const floors = MATERIALS.filter((m) => ['Madeira', 'Mármore', 'Granito', 'Porcelanato', 'Cimento e concreto', 'Quartzo'].includes(m.category as string))
  const start = () => {
    const spec: VariantSpec = kind === 'floor' ? { kind, mat } : kind === 'wall' ? { kind, mat } : kind === 'wood' ? { kind, tone } : kind === 'light' ? { kind, k } : kind === 'quality' ? { kind, a: qa, b: qb } : { kind: 'style', id: style }
    const label = kind === 'floor' ? 'Piso alternativo' : kind === 'wall' ? 'Parede alternativa' : kind === 'wood' ? `Madeira ${tone === 'light' ? 'clara' : 'escura'}` : kind === 'light' ? `Luz ${k} K` : kind === 'quality' ? `${QUALITY[qb].label}` : `Estilo ${STYLES.find((s) => s.id === style)?.name}`
    startCompare(spec, label)
  }
  return (
    <div className="space-y-3" data-testid="tab-compare">
      <div className="section-title !mt-0">Comparar alternativas</div>
      <p className="text-[11px] text-[var(--muted)]">Duas versões lado a lado, com a mesma câmera e a mesma iluminação. O projeto original só muda se você clicar em “Aplicar”.</p>
      <Field label="O que comparar">
        <select className="select" data-testid="cmp-kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          <option value="floor">Outro piso</option>
          <option value="wall">Outra cor/material de parede</option>
          <option value="wood">Madeira clara × escura</option>
          <option value="light">Temperatura da iluminação</option>
          <option value="style">Outro estilo de decoração</option>
          <option value="quality">Qualidade: Normal × Realista × Cinematográfico</option>
        </select>
      </Field>
      {kind === 'floor' && (
        <Field label="Piso">
          <select className="select" value={mat} onChange={(e) => setMat(e.target.value)}>
            {floors.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </Field>
      )}
      {kind === 'wall' && (
        <Field label="Material da parede">
          <select className="select" value={mat} onChange={(e) => setMat(e.target.value)}>
            {MATERIALS.filter((m) => ['Pintura', 'Papel de parede', 'Texturas diversas', 'Mármore', 'Cimento e concreto'].includes(m.category as string)).map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </Field>
      )}
      {kind === 'wood' && (
        <Field label="Tom">
          <select className="select" value={tone} onChange={(e) => setTone(e.target.value as 'light' | 'dark')}>
            <option value="light">Claro (carvalho)</option>
            <option value="dark">Escuro (ébano)</option>
          </select>
        </Field>
      )}
      {kind === 'light' && (
        <Field label="Temperatura">
          <select className="select" value={k} onChange={(e) => setK(parseInt(e.target.value))}>
            {[2700, 3000, 4000, 5000, 6500].map((v) => (
              <option key={v} value={v}>{v} K</option>
            ))}
          </select>
        </Field>
      )}
      {kind === 'quality' && (
        <div className="space-y-2">
          <Row>
            <Field label="Esquerda (original)">
              <select className="select" data-testid="cmp-qa" value={qa} onChange={(e) => setQa(e.target.value as QualityLevel)}>
                {(['fast', 'medium', 'high', 'ultra', 'cinematic'] as QualityLevel[]).map((l) => <option key={l} value={l}>{l === 'fast' ? 'Normal (Econômico)' : l === 'high' ? 'Realista (Alto)' : QUALITY[l].label}</option>)}
              </select>
            </Field>
            <Field label="Direita (variante)">
              <select className="select" data-testid="cmp-qb" value={qb} onChange={(e) => setQb(e.target.value as QualityLevel)}>
                {(['fast', 'medium', 'high', 'ultra', 'cinematic'] as QualityLevel[]).map((l) => <option key={l} value={l}>{l === 'fast' ? 'Normal (Econômico)' : l === 'high' ? 'Realista (Alto)' : QUALITY[l].label}</option>)}
              </select>
            </Field>
          </Row>
          <p className="text-[10px] text-[var(--muted)]">Cada lado usa as configurações reais do nível (resolução, sombras, AO, reflexos, bloom, DOF). “Aplicar” adota o nível da direita.</p>
        </div>
      )}
      {kind === 'style' && (
        <Field label="Estilo">
          <select className="select" value={style} onChange={(e) => setStyle(e.target.value)}>
            {STYLES.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </Field>
      )}
      <button className="btn btn-primary w-full justify-center" data-testid="cmp-start" onClick={start}>Comparar lado a lado</button>
      {ui.compare && (
        <div className="space-y-2 rounded-lg border border-white/10 p-2">
          <div className="text-[12px]">Original × <b>{ui.compareLabel}</b></div>
          <Slider label="Divisor" min={0.05} max={0.95} step={0.01} value={ui.split} onChange={(v) => ui.set({ split: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
          <div className="flex gap-1.5">
            <button className="btn btn-primary flex-1 justify-center" data-testid="cmp-apply" onClick={applyVariant}>Aplicar variante</button>
            <button className="btn flex-1 justify-center" data-testid="cmp-cancel" onClick={() => stopCompare()}>Descartar</button>
          </div>
        </div>
      )}
    </div>
  )
}
