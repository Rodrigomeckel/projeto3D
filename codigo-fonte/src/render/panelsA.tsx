import { useEffect, useMemo, useState } from 'react'
import { Camera, Crosshair, Trash2, ListPlus, RefreshCw, Play, Sun, Moon } from 'lucide-react'
import { useStore } from '../store/useStore'
import { Field, MaterialSelect, Num, Row, Slider, Toggle } from '../components/ui'
import { CATALOG_BY_ID } from '../furniture/catalog'
import { getMaterialDef, swatchColor } from '../materials/library'
import type { MatRef, SavedCamera } from '../types'
import { DEFAULT_RENDER } from './presets'
import { addCamera, addSeqStep, deleteCamera, setHour, updateCamera, updateRender } from './actions'
import { applyCamera, applyPose, levelCamera, readAngles, readPose, saveCurrentCamera, setAngles } from './camera'
import { HOUR_PRESETS, fmtHour } from './solar'
import { focalToFov, useRenderUI } from './ui'
import { useRenderSettings, useSky } from './hooks'
import { updateItem } from '../store/actions'

const KIND_LABEL: Record<SavedCamera['kind'], string> = { panoramica: 'Visão panorâmica', interna: 'Perspectiva interna', externa: 'Perspectiva externa', superior: 'Vista superior', isometrica: 'Vista isométrica', detalhe: 'Close de detalhes', ambiente: 'Vista de ambiente' }

const SHOOTS = [
  { id: 'sala', label: 'Sala', match: /sala|estar|jantar|living/i, focal: 20, h: 1.2, ev: 0.1, shift: 0.08, tip: 'Grande angular moderada (20 mm), altura do olhar sentado, verticais corrigidas.' },
  { id: 'cozinha', label: 'Cozinha', match: /cozinha|copa/i, focal: 22, h: 1.35, ev: 0.15, shift: 0.06, tip: '22 mm a 1,35 m: bancadas e armários alinhados.' },
  { id: 'quarto', label: 'Quarto', match: /quarto|su[ií]te|dormit/i, focal: 20, h: 1.1, ev: 0, shift: 0.06, tip: '20 mm a 1,10 m, exposição neutra para tons suaves.' },
  { id: 'banheiro', label: 'Banheiro', match: /banheiro|lavabo|wc/i, focal: 16, h: 1.3, ev: 0.2, shift: 0.05, tip: '16 mm: ambiente pequeno, ganha profundidade.' },
  { id: 'fachada', label: 'Fachada', match: /./, focal: 28, h: 1.6, ev: 0, shift: 0.1, tip: 'Vista externa com lente 28 mm e correção vertical.' },
  { id: 'panoramica', label: 'Panorâmica', match: /./, focal: 14, h: 1.5, ev: 0, shift: 0, tip: 'Ultra grande angular (14 mm) enquadrando o conjunto.' },
] as const

function levelCameraKeepShift(shift: number) {
  const a = readAngles()
  if (a) setAngles({ pitch: Math.max(-12, Math.min(6, a.pitch)) })
  useRenderUI.getState().set({ shift })
}

// ============================================================ CÂMERAS
export function CamerasTab() {
  const ui = useRenderUI()
  const doc = useStore((s) => s.doc)
  const sel = useStore((s) => s.selection)
  const send = useStore((s) => s.sendCamera)
  const cams = doc.cameras ?? []
  const rooms = Object.values(doc.rooms)
  const [ang, setAng] = useState(readAngles())
  const [name, setName] = useState('Sala — vista principal')
  const [kind, setKind] = useState<SavedCamera['kind']>('interna')
  const [roomId, setRoomId] = useState('')
  useEffect(() => {
    const i = setInterval(() => setAng(readAngles()), 400)
    return () => clearInterval(i)
  }, [])
  const goRoom = (id: string) => {
    const r = doc.rooms[id]
    if (!r) return
    const c = { x: r.x + r.w / 2, z: r.y + r.d / 2 }
    // canto oposto à diagonal principal para enquadrar o ambiente inteiro
    applyPose({ position: [r.x + 0.3, 1.5, r.y + 0.3], target: [c.x, 1.0, c.z] })
    ui.set({ focal: 20, shift: 0.05 })
    setRoomId(id)
    setKind('ambiente')
    setName(`${r.name} — visão geral`)
  }
  const shoot = (sh: (typeof SHOOTS)[number]) => {
    if (sh.id === 'fachada' || sh.id === 'panoramica') {
      send(sh.id === 'fachada' ? 'facade' : 'fit')
    } else {
      const r = rooms.find((x) => sh.match.test(x.name))
      if (!r) return useStore.getState().toast(`Nenhum ambiente “${sh.label.toLowerCase()}” encontrado (procuro pelo nome do ambiente).`, 'info')
      // canto oposto à diagonal: câmera junto à parede, na altura da fotografia, mirando o centro
      const c = { x: r.x + r.w / 2, z: r.y + r.d / 2 }
      const cx = r.x + (r.w > r.d ? 0.35 : r.w * 0.2)
      const cz = r.y + r.d - 0.35
      applyPose({ position: [cx, sh.h, cz], target: [c.x + (c.x - cx) * 0.2, sh.h * 0.72, c.z] })
      setRoomId(r.id)
      setKind('ambiente')
      setName(`${r.name} — ${sh.label}`)
    }
    ui.set({ focal: sh.focal, camEv: sh.ev, shift: sh.shift, camDof: false })
    setTimeout(() => levelCameraKeepShift(sh.shift), 150)
  }
  const detail = () => {
    const it = doc.items[sel[0]]
    if (!it) return useStore.getState().toast('Selecione um móvel na edição para fazer o close.', 'info')
    const a = ((it.rot ?? 0) * Math.PI) / 180
    const d = Math.max(it.w, it.d) + 0.9
    const px = it.x + Math.sin(a + 0.6) * d
    const pz = it.z + Math.cos(a + 0.6) * d
    applyPose({ position: [px, it.elev + it.h * 0.7 + 0.3, pz], target: [it.x, it.elev + it.h * 0.45, it.z] })
    ui.set({ focal: 50, shift: 0 })
    setKind('detalhe')
    setName(`${CATALOG_BY_ID[it.catalogId]?.name ?? 'Objeto'} — detalhe`)
  }
  return (
    <div className="space-y-3" data-testid="tab-cameras">
      <div>
        <div className="section-title !mt-0">Enquadramentos prontos</div>
        <div className="grid grid-cols-3 gap-1.5">
          <button className="btn justify-center text-[11px]" onClick={() => send('facade')}>Externa</button>
          <button className="btn justify-center text-[11px]" onClick={() => send('interior')}>Interna</button>
          <button className="btn justify-center text-[11px]" onClick={() => send('iso')}>Isométrica</button>
          <button className="btn justify-center text-[11px]" onClick={() => send('top')}>Superior</button>
          <button className="btn justify-center text-[11px]" onClick={() => send('fit')}>Panorâmica</button>
          <button className="btn justify-center text-[11px]" data-testid="cam-detail" onClick={detail}>Close (selecionado)</button>
        </div>
        <div className="mt-2 flex gap-1.5">
          <select className="select flex-1" value={roomId} onChange={(e) => e.target.value && goRoom(e.target.value)} data-testid="cam-room">
            <option value="">Vista de um ambiente…</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <div className="section-title">Fotografia por ambiente</div>
        <div className="grid grid-cols-3 gap-1.5">
          {SHOOTS.map((sh) => (
            <button key={sh.id} data-testid={`shoot-${sh.id}`} className="btn justify-center text-[11px]" title={sh.tip} onClick={() => shoot(sh)}>{sh.label}</button>
          ))}
        </div>
        <p className="mt-1 text-[10px] text-[var(--muted)]">Posiciona a câmera num canto do ambiente (ou fora, na fachada) com lente, altura e exposição de fotografia profissional.</p>
      </div>

      <div>
        <div className="section-title">Lente e posição</div>
        <div className="space-y-2">
          <Slider label={`Distância focal (campo de visão ${focalToFov(ui.focal).toFixed(0)}°)`} min={12} max={120} step={1} value={ui.focal} onChange={(v) => ui.set({ focal: v })} fmt={(v) => `${Math.round(v)} mm`} />
          <Row cols={3}>
            <Field label="Altura">
              <Num value={ang?.height ?? 1.5} step={0.1} min={0.1} max={30} decimals={2} suffix="m" onChange={(v) => setAngles({ height: v })} />
            </Field>
            <Field label="Inclinação">
              <Num value={ang?.pitch ?? 0} step={1} min={-89} max={89} decimals={0} suffix="°" onChange={(v) => setAngles({ pitch: v })} />
            </Field>
            <Field label="Rotação">
              <Num value={ang?.yaw ?? 0} step={5} min={0} max={359} decimals={0} suffix="°" onChange={(v) => setAngles({ yaw: v })} />
            </Field>
          </Row>
          <Slider label="Correção de perspectiva vertical" min={-0.5} max={0.5} step={0.01} value={ui.shift} onChange={(v) => ui.set({ shift: v })} fmt={(v) => `${v > 0 ? '+' : ''}${(v * 100).toFixed(0)}%`} />
          <button className="btn w-full justify-center text-[11.5px]" data-testid="level-cam" onClick={levelCamera} title="Deixa a câmera na horizontal e desloca a lente: as paredes ficam verticais, como em fotografia de arquitetura">
            <Crosshair size={13} /> Nivelar e corrigir verticais
          </button>
          <Slider label="Exposição desta câmera" min={-3} max={3} step={0.1} value={ui.camEv} onChange={(v) => ui.set({ camEv: v })} fmt={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} EV`} />
          <Toggle checked={ui.camDof} onChange={(v) => ui.set({ camDof: v })} label="Profundidade de campo (alto/ultra)" />
          {ui.camDof && (
            <Row>
              <Slider label="Distância de foco" min={0.5} max={20} step={0.1} value={ui.focus} onChange={(v) => ui.set({ focus: v })} fmt={(v) => `${v.toFixed(1)} m`} />
              <Slider label="Abertura (desfoque)" min={0} max={1} step={0.05} value={ui.aperture} onChange={(v) => ui.set({ aperture: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
            </Row>
          )}
        </div>
      </div>

      <div>
        <div className="section-title">Câmeras salvas ({cams.length})</div>
        <div className="space-y-1.5">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome da câmera" data-testid="cam-name" />
          <div className="flex gap-1.5">
            <select className="select flex-1" value={kind} onChange={(e) => setKind(e.target.value as SavedCamera['kind'])}>
              {Object.entries(KIND_LABEL).map(([k, l]) => (
                <option key={k} value={k}>{l}</option>
              ))}
            </select>
            <button
              className="btn btn-primary"
              data-testid="cam-save"
              onClick={() => {
                const c = saveCurrentCamera(name.trim() || 'Câmera', kind, roomId || undefined)
                if (c) useStore.getState().toast(`Câmera “${c.name}” salva.`, 'success')
              }}
            >
              <Camera size={13} /> Salvar
            </button>
          </div>
        </div>
        <div className="mt-2 space-y-1">
          {cams.length === 0 && <div className="rounded-lg border border-white/10 px-3 py-3 text-center text-[11.5px] text-white/45">Nenhuma câmera salva. Posicione a vista e clique em Salvar.</div>}
          {cams.map((c) => (
            <div key={c.id} className="card flex items-center gap-1 p-1.5" data-testid="cam-item">
              <button className="min-w-0 flex-1 text-left" onClick={() => applyCamera(c)} title="Ir para esta câmera">
                <div className="truncate text-[12px] text-white/90">{c.name}</div>
                <div className="text-[10px] text-[var(--muted)]">{KIND_LABEL[c.kind]} · {Math.round(c.focal)} mm</div>
              </button>
              <button className="btn-icon !h-7 !w-7" title="Substituir pela vista atual" onClick={() => { const p = readPose(); if (p) updateCamera(c.id, { ...p, focal: ui.focal, shift: ui.shift, ev: ui.camEv, dof: ui.camDof, focus: ui.focus, aperture: ui.aperture }) }}>
                <RefreshCw size={12} />
              </button>
              <button className="btn-icon !h-7 !w-7" title="Adicionar à sequência de vídeo" onClick={() => addSeqStep(c.id)}>
                <ListPlus size={13} />
              </button>
              <button className="btn-icon !h-7 !w-7" title="Excluir" onClick={() => deleteCamera(c.id)}>
                <Trash2 size={12} />
              </button>
            </div>
          ))}
          {cams.length > 1 && (
            <button className="btn w-full justify-center text-[11px]" onClick={() => cams.forEach((c) => addSeqStep(c.id))}>
              <Play size={12} /> Montar sequência com todas
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// ============================================================ ILUMINAÇÃO
export function LightTab() {
  const r = useRenderSettings()
  const sky = useSky()
  const st = useStore((s) => s.doc.settings)
  const items = useStore((s) => s.doc.items)
  const night = useStore((s) => s.night)
  const set = useStore((s) => s.set)
  const updateSettings = useStore((s) => s.mutate)
  const setS = (p: Partial<typeof st>, key: string) => updateSettings((d) => ({ ...d, settings: { ...d.settings, ...p } }), { key })
  const lights = Object.values(items).filter((it) => CATALOG_BY_ID[it.catalogId]?.light)
  return (
    <div className="space-y-3" data-testid="tab-light">
      <div>
        <div className="section-title !mt-0">Horário e sol</div>
        <div className="mb-1.5 grid grid-cols-4 gap-1">
          {HOUR_PRESETS.map((h) => (
            <button key={h} className={`btn justify-center !px-1 text-[11px] ${!night && Math.abs(st.hour - h) < 0.01 ? 'btn-primary' : ''}`} onClick={() => setHour(h)}>
              {String(h).padStart(2, '0')}:00
            </button>
          ))}
        </div>
        <Slider label={`Hora — ${sky.label}`} min={0} max={24} step={0.25} value={st.hour} onChange={(v) => setHour(v)} fmt={(v) => fmtHour(v)} />
        <div className="mt-1 rounded-md bg-black/25 px-2 py-1 text-[10.5px] text-[var(--muted)]" data-testid="sun-readout">
          Altura do sol {sky.alt.toFixed(1)}° · azimute {sky.az.toFixed(0)}° · cor {sky.sunColor}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Field label="Data">
            <input type="date" className="input" value={r.date} data-testid="sun-date" onChange={(e) => e.target.value && updateRender({ date: e.target.value })} />
          </Field>
          <Field label="Norte do projeto (rot.)">
            <Num value={r.north} step={5} min={-180} max={360} decimals={0} suffix="°" onChange={(v) => updateRender({ north: v })} />
          </Field>
          <Field label="Latitude">
            <Num value={r.lat} step={0.5} min={-66} max={66} decimals={2} suffix="°" onChange={(v) => updateRender({ lat: v })} />
          </Field>
          <Field label="Longitude">
            <Num value={r.lon} step={0.5} min={-180} max={180} decimals={2} suffix="°" onChange={(v) => updateRender({ lon: v })} />
          </Field>
        </div>
        <p className="mt-1 text-[10px] text-[var(--muted)]">Local do projeto (padrão: São Paulo). É uma configuração sua — o programa não detecta sua localização.</p>
        <div className="mt-2">
          <Toggle checked={r.sunMode === 'manual'} onChange={(v) => updateRender({ sunMode: v ? 'manual' : 'auto', sunAz: sky.az, sunAlt: Math.max(2, sky.alt) })} label="Controlar o sol manualmente" />
          {r.sunMode === 'manual' && (
            <Row>
              <Slider label="Direção solar" min={0} max={360} step={1} value={r.sunAz} onChange={(v) => updateRender({ sunAz: v })} fmt={(v) => `${Math.round(v)}°`} />
              <Slider label="Altura do sol" min={-10} max={90} step={1} value={r.sunAlt} onChange={(v) => updateRender({ sunAlt: v })} fmt={(v) => `${Math.round(v)}°`} />
            </Row>
          )}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <label className="label !mb-0 flex-1 whitespace-nowrap">Cor da luz solar</label>
          <input type="color" className="h-7 w-10 cursor-pointer rounded border border-white/10 bg-transparent" value={r.sunColor ?? sky.sunColor} onChange={(e) => updateRender({ sunColor: e.target.value })} />
          {r.sunColor && (
            <button className="btn px-2 py-1 text-[11px]" onClick={() => updateRender({ sunColor: null })}>Automática</button>
          )}
        </div>
      </div>

      <div>
        <div className="section-title">Intensidades</div>
        <div className="space-y-2">
          <Slider label="Intensidade solar" min={0} max={2.5} step={0.05} value={st.sunIntensity} onChange={(v) => setS({ sunIntensity: v }, 'sun')} fmt={(v) => v.toFixed(2)} />
          <Slider label="Intensidade ambiente" min={0} max={2} step={0.05} value={st.ambient} onChange={(v) => setS({ ambient: v }, 'amb')} fmt={(v) => v.toFixed(2)} />
          <Slider label="Luz do céu / indireta" min={0} max={2} step={0.05} value={r.skyIntensity} onChange={(v) => updateRender({ skyIntensity: v })} fmt={(v) => v.toFixed(2)} />
          <Slider label="Exposição da câmera" min={0.3} max={2.5} step={0.05} value={st.exposure} onChange={(v) => setS({ exposure: v }, 'exp')} fmt={(v) => v.toFixed(2)} />
          <Slider label="Suavidade das sombras" min={0} max={1} step={0.05} value={r.shadowSoft} onChange={(v) => updateRender({ shadowSoft: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
          <Row>
            <Field label="Resolução das sombras">
              <select className="select" value={String(r.shadowRes)} onChange={(e) => updateRender({ shadowRes: e.target.value === 'auto' ? 'auto' : (parseInt(e.target.value) as 1024 | 2048 | 4096) })}>
                <option value="auto">Automática</option>
                <option value="1024">1024</option>
                <option value="2048">2048</option>
                <option value="4096">4096</option>
              </select>
            </Field>
            <Field label="Distância das sombras">
              <Num value={r.shadowDist} step={5} min={10} max={200} decimals={0} suffix="m" onChange={(v) => updateRender({ shadowDist: v })} />
            </Field>
          </Row>
          <Toggle checked={r.windowLight} onChange={(v) => updateRender({ windowLight: v })} label="Luz natural entrando pelas janelas" />
        </div>
      </div>

      <div>
        <div className="section-title">Ambiente externo</div>
        <div className="space-y-2">
          <Field label="Cenário">
            <select className="select" data-testid="outdoor" value={r.outdoor} onChange={(e) => updateRender({ outdoor: e.target.value as typeof r.outdoor })}>
              <option value="garden">Jardim, rua e vizinhança</option>
              <option value="city">Cidade (edifícios)</option>
              <option value="open">Campo aberto / horizonte</option>
              <option value="none">Somente céu</option>
            </select>
          </Field>
          <div className="flex items-center gap-2">
            <label className="label !mb-0 flex-1 whitespace-nowrap">Cor do horizonte (neblina)</label>
            <input type="color" className="h-7 w-10 cursor-pointer rounded border border-white/10 bg-transparent" value={r.horizon} onChange={(e) => updateRender({ horizon: e.target.value })} />
          </div>
          <Field label="Vidro das janelas">
            <select className="select" data-testid="glass-type" value={r.glass ?? 'clear'} onChange={(e) => updateRender({ glass: e.target.value as import('../types').GlassType })}>
              <option value="clear">Transparente</option>
              <option value="smoke">Fumê</option>
              <option value="reflective">Refletivo</option>
              <option value="frosted">Fosco (jateado)</option>
            </select>
          </Field>
          <button className="btn w-full justify-center" data-testid="render-night" onClick={() => set({ night: !night })}>
            {night ? <Sun size={14} /> : <Moon size={14} />} {night ? 'Voltar ao horário do dia' : 'Cenário noturno (22:00)'}
          </button>
        </div>
      </div>

      <div>
        <div className="section-title">Luzes artificiais ({lights.length})</div>
        {lights.length > 1 && (
          <div className="mb-1.5 flex gap-1.5">
            <button className="btn flex-1 justify-center text-[11px]" onClick={() => lights.forEach((l) => updateItem(l.id, { lightOn: true }))}>Ligar todas</button>
            <button className="btn flex-1 justify-center text-[11px]" onClick={() => lights.forEach((l) => updateItem(l.id, { lightOn: false }))}>Desligar todas</button>
          </div>
        )}
        <div className="space-y-1">
          {lights.length === 0 && <div className="rounded-lg border border-white/10 px-3 py-3 text-center text-[11.5px] text-white/45">Nenhuma luminária no projeto. Adicione na aba Iluminação.</div>}
          {lights.map((l) => (
            <details key={l.id} className="card px-2 py-1" data-testid="light-row">
              <summary className="flex cursor-pointer items-center gap-2 text-[12px]">
                <span className="min-w-0 flex-1 truncate">{CATALOG_BY_ID[l.catalogId].name}</span>
                <span className={`h-2 w-2 rounded-full ${l.lightOn !== false ? 'bg-amber-300' : 'bg-white/20'}`} />
                <button className="btn px-2 py-0.5 text-[10.5px]" onClick={(e) => { e.preventDefault(); updateItem(l.id, { lightOn: l.lightOn === false }) }}>{l.lightOn !== false ? 'Desligar' : 'Ligar'}</button>
              </summary>
              <div className="mt-2 space-y-2 pb-1">
                <Slider label="Intensidade" min={0} max={3} step={0.05} value={l.lightIntensity ?? 1} onChange={(v) => updateItem(l.id, { lightIntensity: v }, 'li' + l.id)} fmt={(v) => v.toFixed(2)} />
                <Field label="Temperatura de cor">
                  <select className="select" value={l.lightK ?? 3000} onChange={(e) => updateItem(l.id, { lightK: parseInt(e.target.value) })}>
                    {[2700, 3000, 4000, 5000, 6500].map((k) => (
                      <option key={k} value={k}>{k} K</option>
                    ))}
                  </select>
                </Field>
              </div>
            </details>
          ))}
        </div>
      </div>
      <button className="btn w-full justify-center text-[11px]" onClick={() => updateRender({ ...DEFAULT_RENDER, quality: r.quality, photo: r.photo })}>Restaurar padrões de luz/local</button>
    </div>
  )
}

// ============================================================ MATERIAIS
type Use = { ref: MatRef; where: string[] }
function collect(doc: ReturnType<typeof useStore.getState>['doc']) {
  const m = new Map<string, Use>()
  const add = (ref: MatRef | undefined, w: string) => {
    if (!ref) return
    const u = m.get(ref.id)
    if (u) {
      if (!u.where.includes(w)) u.where.push(w)
    } else m.set(ref.id, { ref, where: [w] })
  }
  Object.values(doc.walls).forEach((w) => (add(w.matA, 'paredes'), add(w.matB, 'paredes')))
  Object.values(doc.rooms).forEach((r) => (add(r.floor, 'pisos'), add(r.ceiling, 'tetos')))
  Object.values(doc.items).forEach((i) => (add(i.mat, 'móveis'), add(i.mat2, 'móveis')))
  return m
}

export function replaceMaterial(oldId: string, next: MatRef) {
  const S = useStore.getState()
  const sw = (m: MatRef): MatRef => (m.id === oldId ? { ...next } : m)
  S.mutate(
    (d) => ({
      ...d,
      walls: Object.fromEntries(Object.entries(d.walls).map(([k, w]) => [k, { ...w, matA: sw(w.matA), matB: sw(w.matB) }])),
      rooms: Object.fromEntries(Object.entries(d.rooms).map(([k, r]) => [k, { ...r, floor: sw(r.floor), ceiling: sw(r.ceiling) }])),
      items: Object.fromEntries(Object.entries(d.items).map(([k, i]) => [k, { ...i, mat: sw(i.mat), mat2: i.mat2 ? sw(i.mat2) : i.mat2 }])),
    }),
    { key: 'matedit' + oldId },
  )
}

export function MaterialsTab() {
  const doc = useStore((s) => s.doc)
  const used = useMemo(() => collect(doc), [doc])
  const [sel, setSel] = useState<string | null>(null)
  const list = [...used.entries()]
  const cur = sel && used.get(sel) ? used.get(sel)! : null
  return (
    <div className="space-y-3" data-testid="tab-materials">
      <div className="section-title !mt-0">Materiais usados no projeto ({list.length})</div>
      <div className="grid grid-cols-5 gap-1.5">
        {list.map(([id, u]) => (
          <button key={id} title={`${getMaterialDef(id).name} — ${u.where.join(', ')}`} data-testid="used-mat" onClick={() => setSel(id)} className={`aspect-square rounded-lg border ${sel === id ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]' : 'border-white/10'}`} style={{ background: swatchColor(id, u.ref.color) }} />
        ))}
      </div>
      {cur && sel ? (
        <div className="space-y-2">
          <div className="text-[12px] text-white/85">
            {getMaterialDef(sel).name} <span className="text-[var(--muted)]">· usado em {cur.where.join(', ')}</span>
          </div>
          <MaterialSelect
            value={cur.ref}
            onChange={(m) => {
              replaceMaterial(sel, m)
              setSel(m.id)
            }}
          />
          <p className="text-[10px] text-[var(--muted)]">A alteração vale para todos os lugares do projeto que usam este material. Use Ctrl+Z para desfazer. Os ajustes de imagem da aba Foto nunca alteram os materiais.</p>
        </div>
      ) : (
        <div className="rounded-lg border border-white/10 px-3 py-4 text-center text-[11.5px] text-white/45">Escolha um material acima para editar cor, rugosidade, metalicidade, normal map, AO, opacidade e reflexos.</div>
      )}
    </div>
  )
}
