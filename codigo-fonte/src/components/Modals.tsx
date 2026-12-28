import { useEffect, useMemo, useState } from 'react'
import { Copy, FilePlus2, FileText, Box, Image as ImageIcon, Printer, Trash2, FileJson, FolderOpen, Cloud, CloudOff } from 'lucide-react'
import { useStore } from '../store/useStore'
import { Confirm, Field, Modal, Num, Row, Section, Slider, Toggle } from './ui'
import { SHORTCUTS } from '../hooks/useShortcuts'
import { deleteProject, duplicateProject, listProjects, loadProject, type ProjectMeta } from '../projects/db'
import { createProject, openDoc } from '../projects/session'
import { saveNow } from '../hooks/useAutosave'
import { CloudModal } from './CloudModal'
import { PlanImportModal } from '../planimport/PlanImportModal'
import { deleteRemote, syncLocal } from '../cloud/cloud'
import { enableCloud, removeFromCloud } from '../cloud/view'
import { exportGLB, exportJSON, exportPDF, exportPNG } from '../export/exporters'
import { updateSettings } from '../store/actions'
import { validateDoc, type Issue } from '../utils/validate'
import { detectRooms } from '../store/actions'
import { computeCalc } from '../calculator/calc'
import { fmtArea, fmtMoney, fmtNum } from '../utils/geometry'

export function Modals() {
  const modal = useStore((s) => s.modal)
  const close = () => useStore.getState().set({ modal: null })
  if (!modal) return null
  switch (modal) {
    case 'projects':
      return <ProjectsModal onClose={close} />
    case 'planimport':
      return <PlanImportModal onClose={close} />
    case 'cloud':
      return <CloudModal onClose={close} />
    case 'settings':
      return <SettingsModal onClose={close} />
    case 'calculator':
      return <CalculatorModal onClose={close} />
    case 'export':
      return <ExportModal onClose={close} />
    case 'shortcuts':
      return <ShortcutsModal onClose={close} />
    case 'tutorial':
      return <TutorialModal onClose={close} />
    case 'validation':
      return <ValidationModal onClose={close} />
    default:
      return null
  }
}

// ------------------------------------------------------------------ projetos
function ProjectsModal({ onClose }: { onClose: () => void }) {
  const current = useStore((s) => s.doc.id)
  const [list, setList] = useState<ProjectMeta[] | null>(null)
  const [name, setName] = useState('Meu Apartamento')
  const [sample, setSample] = useState(false)
  const [del, setDel] = useState<ProjectMeta | null>(null)
  const refresh = () => listProjects().then(setList).catch(() => setList([]))
  useEffect(() => {
    void saveNow({ silent: true, thumb: true }).then(refresh)
    void syncLocal()
  }, [])
  return (
    <Modal title="Projetos" onClose={onClose} width={820}>
      <div className="card mb-4 flex flex-wrap items-end gap-3 p-3">
        <Field label="Novo projeto" className="min-w-[220px] flex-1">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome do projeto" />
        </Field>
        <label className="flex items-center gap-2 pb-1.5 text-[12px]">
          <input type="checkbox" checked={sample} onChange={(e) => setSample(e.target.checked)} /> Começar com apartamento de exemplo
        </label>
        <button
          className="btn btn-primary"
          onClick={async () => {
            await saveNow({ silent: true, thumb: false })
            await createProject(name, sample)
            onClose()
          }}
        >
          <FilePlus2 size={14} /> Criar
        </button>
      </div>
      {list === null && <p className="text-[var(--muted)]">Carregando…</p>}
      {list && !list.length && <p className="text-[var(--muted)]">Nenhum projeto salvo ainda.</p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {list?.map((p) => (
          <div key={p.id} className={`card overflow-hidden ${p.id === current ? '!border-[var(--accent)]' : ''}`}>
            <div className="h-[110px] bg-[#0e1218]">{p.thumb ? <img src={p.thumb} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-[var(--muted)]">sem miniatura</div>}</div>
            <div className="p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-medium">{p.name}</span>
                <span className="flex items-center gap-1.5">
                  {p.remoteId ? <span title="Sincronizado com a nuvem do casal"><Cloud size={13} className="text-[var(--teal)]" /></span> : p.shared === false ? <span title="Fora da nuvem (privado neste aparelho)"><CloudOff size={13} className="text-[var(--muted)]" /></span> : null}
                  {p.id === current && <span className="rounded bg-[rgba(224,164,88,.18)] px-1.5 py-0.5 text-[10px] text-[var(--accent)]">aberto</span>}
                </span>
              </div>
              <div className="mb-2 text-[11px] text-[var(--muted)]">
                {p.walls} paredes · {p.items} objetos · {new Date(p.updatedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
              </div>
              <div className="flex gap-1.5">
                <button
                  className="btn flex-1 justify-center"
                  disabled={p.id === current}
                  onClick={async () => {
                    await saveNow({ silent: true, thumb: false })
                    const d = await loadProject(p.id)
                    if (d) {
                      openDoc(d)
                      onClose()
                    }
                  }}
                >
                  <FolderOpen size={14} /> Abrir
                </button>
                <button
                  className="btn-icon"
                  title="Duplicar"
                  onClick={async () => {
                    await duplicateProject(p.id)
                    useStore.getState().toast('Projeto duplicado.', 'success')
                    refresh()
                  }}
                >
                  <Copy size={14} />
                </button>
                {p.shared === false && !p.remoteId && (
                  <button className="btn-icon" title="Enviar para a nuvem do casal" onClick={async () => { await enableCloud(p.id); setTimeout(refresh, 1500) }}>
                    <Cloud size={14} />
                  </button>
                )}
                {p.remoteId && (
                  <button className="btn-icon" title="Parar de sincronizar (remove da nuvem, mantém aqui)" onClick={async () => { await removeFromCloud(p.remoteId!, p.id); refresh() }}>
                    <CloudOff size={14} />
                  </button>
                )}
                <button className="btn-icon" title="Excluir" onClick={() => setDel(p)}>
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      {del && (
        <Confirm
          title="Excluir projeto?"
          text={`“${del.name}” será excluído permanentemente deste navegador${del.remoteId ? ' e também da nuvem do casal (seu par deixa de ver)' : ''}. Esta ação não pode ser desfeita. Se quiser guardar uma cópia, exporte o projeto em JSON antes.`}
          onCancel={() => setDel(null)}
          onConfirm={async () => {
            const id = del.id
            const rid = del.remoteId
            setDel(null)
            if (rid) await deleteRemote(rid).catch(() => useStore.getState().toast('Não foi possível remover da nuvem agora.', 'error'))
            await deleteProject(id)
            if (id === current) {
              await createProject('Meu Apartamento')
            }
            refresh()
            useStore.getState().toast('Projeto excluído.', 'info')
          }}
        />
      )}
    </Modal>
  )
}

// ------------------------------------------------------------------ configurações
function SettingsModal({ onClose }: { onClose: () => void }) {
  const s = useStore((st) => st.doc.settings)
  const showDims = useStore((st) => st.showDims)
  const showGrid = useStore((st) => st.showGrid)
  const set = useStore((st) => st.set)
  return (
    <Modal title="Configurações" onClose={onClose} width={640} footer={<button className="btn btn-primary" onClick={onClose}>Concluir</button>}>
      <div className="grid gap-x-8 sm:grid-cols-2">
        <div>
          <Section title="Planta e medidas">
            <Row>
              <Field label="Unidade de medida">
                <select className="select" data-testid="set-unit" value={s.unit} onChange={(e) => updateSettings({ unit: e.target.value as 'm' | 'cm' })}>
                  <option value="m">Metros (m)</option>
                  <option value="cm">Centímetros (cm)</option>
                </select>
              </Field>
              <Field label="Casas decimais">
                <select className="select" value={s.precision} onChange={(e) => updateSettings({ precision: parseInt(e.target.value) })}>
                  <option value={0}>0</option>
                  <option value={1}>1</option>
                  <option value={2}>2</option>
                </select>
              </Field>
            </Row>
            <Field label="Tamanho da grade">
              <select className="select" value={s.gridSize} onChange={(e) => updateSettings({ gridSize: parseFloat(e.target.value) })}>
                <option value={0.05}>5 cm</option>
                <option value={0.1}>10 cm</option>
                <option value={0.25}>25 cm</option>
                <option value={0.5}>50 cm</option>
                <option value={1}>1 m</option>
              </select>
            </Field>
            <Toggle label="Encaixe automático (snap)" checked={s.snap} onChange={(v) => updateSettings({ snap: v })} />
            <Toggle label="Ímã de paredes para móveis" checked={s.wallMagnet} onChange={(v) => updateSettings({ wallMagnet: v })} />
            <Toggle label="Mostrar grade" checked={showGrid} onChange={(v) => set({ showGrid: v })} />
            <Toggle label="Mostrar cotas" checked={showDims} onChange={(v) => set({ showDims: v })} />
            <Toggle label="Mostrar réguas" checked={s.showRulers} onChange={(v) => updateSettings({ showRulers: v })} />
            <Toggle label="Snap geométrico (pontas, pontos médios, paredes)" checked={s.snapGeo} onChange={(v) => updateSettings({ snapGeo: v })} />
            <Toggle label="Alinhar com objetos" checked={s.snapObjects} onChange={(v) => updateSettings({ snapObjects: v })} />
          </Section>
          <Section title="Construção">
            <Row>
              <Field label="Altura das paredes (novas)">
                <Num value={s.wallHeight} onChange={(v) => updateSettings({ wallHeight: v })} step={0.05} min={2} max={4.5} decimals={2} suffix="m" />
              </Field>
              <Field label="Altura de porta (padrão)">
                <Num value={s.doorHeight} onChange={(v) => updateSettings({ doorHeight: v })} step={0.05} min={1.8} max={3} decimals={2} suffix="m" />
              </Field>
            </Row>
            <Row>
              <Field label="Porta interna (largura)">
                <Num value={s.doorW} onChange={(v) => updateSettings({ doorW: v })} step={0.05} min={0.6} max={1.5} decimals={2} suffix="m" />
              </Field>
              <Field label="Porta de entrada (largura)">
                <Num value={s.doorEntryW} onChange={(v) => updateSettings({ doorEntryW: v })} step={0.05} min={0.7} max={1.5} decimals={2} suffix="m" />
              </Field>
            </Row>
            <Row>
              <Field label="Janela (largura)">
                <Num value={s.winW} onChange={(v) => updateSettings({ winW: v })} step={0.05} min={0.4} max={4} decimals={2} suffix="m" />
              </Field>
              <Field label="Janela (altura)">
                <Num value={s.winH} onChange={(v) => updateSettings({ winH: v })} step={0.05} min={0.3} max={2.5} decimals={2} suffix="m" />
              </Field>
            </Row>
            <Field label="Janela (peitoril)">
              <Num value={s.winSill} onChange={(v) => updateSettings({ winSill: v })} step={0.05} min={0} max={2} decimals={2} suffix="m" />
            </Field>
            <Row>
              {(['external', 'internal', 'partition'] as const).map((k) => (
                <Field key={k} label={k === 'external' ? 'Espessura externa' : k === 'internal' ? 'Espessura interna' : 'Divisória'}>
                  <Num value={s.thickness[k]} onChange={(v) => updateSettings({ thickness: { ...s.thickness, [k]: v } })} step={0.01} min={0.03} max={0.6} decimals={3} suffix="m" />
                </Field>
              ))}
            </Row>
            <Toggle label="Rodapés" checked={s.baseboard} onChange={(v) => updateSettings({ baseboard: v })} />
            <Toggle label="Laje sob o apartamento" checked={s.floorSlab} onChange={(v) => updateSettings({ floorSlab: v })} />
          </Section>
        </div>
        <div>
          <Section title="Iluminação e ambiente">
            <Slider label="Horário do dia" min={5} max={20} step={0.25} value={s.hour} onChange={(v) => updateSettings({ hour: v })} fmt={(v) => `${String(Math.floor(v)).padStart(2, '0')}:${String(Math.round((v % 1) * 60)).padStart(2, '0')}`} />
            <Slider label="Intensidade do sol" min={0} max={2} step={0.05} value={s.sunIntensity} onChange={(v) => updateSettings({ sunIntensity: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
            <Slider label="Luz ambiente" min={0} max={1.5} step={0.05} value={s.ambient} onChange={(v) => updateSettings({ ambient: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
            <Slider label="Exposição" min={0.4} max={2} step={0.05} value={s.exposure} onChange={(v) => updateSettings({ exposure: v })} fmt={(v) => v.toFixed(2)} />
            <Toggle label="Contexto externo (gramado, jardim, rua)" checked={s.buildingContext} onChange={(v) => updateSettings({ buildingContext: v })} />
          </Section>
          <Section title="Dados">
            <p className="text-[12px] leading-relaxed text-[var(--muted)]">Os projetos são salvos automaticamente no seu navegador (IndexedDB). Limpar os dados do site apaga os projetos — por isso, exporte um JSON de vez em quando.</p>
          </Section>
        </div>
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------------ exportação
function ExportModal({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc)
  const layout = useStore((s) => s.layout)
  const set = useStore((s) => s.set)
  const Opt = ({ icon, title, text, onClick }: { icon: React.ReactNode; title: string; text: string; onClick: () => void }) => (
    <button className="card flex items-start gap-3 p-3 text-left hover:!border-[var(--accent)]" onClick={onClick}>
      <span className="mt-0.5 text-[var(--accent)]">{icon}</span>
      <span>
        <span className="block font-medium">{title}</span>
        <span className="block text-[11.5px] text-[var(--muted)]">{text}</span>
      </span>
    </button>
  )
  const need3d = (fn: () => void) => () => {
    if (layout === 'plan') {
      set({ layout: 'split' })
      setTimeout(fn, 600)
    } else fn()
    onClose()
  }
  return (
    <Modal title="Exportar" onClose={onClose} width={640}>
      <div className="grid gap-2.5 sm:grid-cols-2">
        <Opt icon={<FileJson size={18} />} title="Projeto (.json)" text="Cópia completa: paredes, aberturas, móveis, materiais, iluminação, câmeras e medidas." onClick={() => (exportJSON(doc), onClose())} />
        <Opt icon={<Box size={18} />} title="Modelo 3D (.glb)" text="Arquitetura e móveis com materiais, para Blender, SketchUp e visualizadores." onClick={need3d(() => exportGLB(doc.name))} />
        <Opt icon={<Box size={18} />} title="Modelo 3D (.gltf)" text="Versão em texto do glTF." onClick={need3d(() => exportGLB(doc.name, true))} />
        <Opt icon={<ImageIcon size={18} />} title="Imagem (.png)" text="Captura da visualização 3D atual em alta resolução (2×)." onClick={need3d(() => exportPNG(doc.name, 2))} />
        <Opt icon={<Printer size={18} />} title="Planta baixa (.pdf)" text="A3 paisagem com escala identificada (1:50, 1:75…), cotas, ambientes e áreas." onClick={() => (exportPDF(doc), onClose())} />
        <Opt icon={<FileText size={18} />} title="Calculadora de materiais" text="Áreas, pisos e tinta estimados." onClick={() => set({ modal: 'calculator' })} />
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------------ calculadora
function CalculatorModal({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc)
  const mutate = useStore((s) => s.mutate)
  const c = doc.calc
  const r = computeCalc(doc)
  const setCalc = (p: Partial<typeof c>) => mutate((d) => ({ ...d, calc: { ...d.calc, ...p } }), { key: 'calc' })
  const setPrice = (p: Partial<typeof c.prices>) => mutate((d) => ({ ...d, calc: { ...d.calc, prices: { ...d.calc.prices, ...p } } }), { key: 'calcp' })
  const Line = ({ k, v, b }: { k: string; v: string; b?: boolean }) => (
    <div className={`flex justify-between gap-3 border-b border-[var(--line)]/60 py-1 ${b ? 'font-semibold' : ''}`}>
      <span className="text-white/80">{k}</span>
      <span className="tabular-nums">{v}</span>
    </div>
  )
  return (
    <Modal title="Calculadora de materiais" onClose={onClose} width={960}>
      <div className="mb-4 rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-[12px] leading-relaxed text-amber-100/90">
        <b>Estimativas.</b> Os valores são aproximados e servem para orçamento preliminar. Considere perdas e recortes, aberturas, paginação do piso, rendimento real da tinta e as especificações do fabricante. Confirme as quantidades com um profissional antes de comprar.
      </div>
      {r.warnings.map((w) => (
        <p key={w} className="mb-2 text-[12px] text-red-300">{w}</p>
      ))}
      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <div>
          <div className="section-title !mt-0">Áreas</div>
          <Line k="Área útil (soma dos ambientes)" v={fmtArea(r.usefulArea)} b />
          <Line k="Área construída aproximada (retângulo externo)" v={fmtArea(r.builtArea)} />
          <Line k="Área de paredes internas (líquida, sem aberturas)" v={fmtArea(r.wallAreaNet)} />
          <Line k="Área de piso" v={fmtArea(r.floorArea)} />
          <Line k="Área de revestimento (áreas molhadas)" v={fmtArea(r.claddingArea)} />
          <Line k="Fachada (faces externas, líquida)" v={fmtArea(r.facadeArea)} />
          <div className="section-title">Por ambiente</div>
          <div className="overflow-x-auto">
            <table className="w-full text-[11.5px]">
              <thead className="text-left text-[var(--muted)]">
                <tr>
                  <th className="py-1 pr-2 font-normal">Ambiente</th>
                  <th className="px-1 text-right font-normal">Piso</th>
                  <th className="px-1 text-right font-normal">Parede líq.</th>
                  <th className="px-1 text-right font-normal">Revest.</th>
                  <th className="px-1 text-right font-normal">Pintura</th>
                </tr>
              </thead>
              <tbody>
                {r.rooms.map((x) => (
                  <tr key={x.id} className="border-t border-[var(--line)]/60">
                    <td className="py-1 pr-2">
                      {x.name}
                      <div className="text-[10px] text-[var(--muted)]">{x.floorMat}</div>
                    </td>
                    <td className="px-1 text-right tabular-nums">{fmtNum(x.area)}</td>
                    <td className="px-1 text-right tabular-nums">{fmtNum(x.wallNet)}</td>
                    <td className="px-1 text-right tabular-nums">{fmtNum(x.cladding)}</td>
                    <td className="px-1 text-right tabular-nums">{fmtNum(x.paintWall + x.ceiling)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1 text-[10.5px] text-[var(--muted)]">Valores em m². “Pintura” inclui paredes (sem a faixa revestida) e tetos pintados.</p>
          </div>
        </div>
        <div>
          <div className="section-title !mt-0">Parâmetros</div>
          <Row>
            <Field label="Lado do porcelanato">
              <Num value={c.tileSize} scale={100} step={5} min={5} max={200} decimals={0} suffix="cm" onChange={(v) => setCalc({ tileSize: v })} />
            </Field>
            <Field label="Peças por caixa">
              <Num value={c.tilesPerBox} onChange={(v) => setCalc({ tilesPerBox: Math.max(1, Math.round(v)) })} decimals={0} />
            </Field>
            <Field label="Perda de piso/revest.">
              <Num value={c.lossPct} onChange={(v) => setCalc({ lossPct: v })} min={0} max={50} decimals={0} suffix="%" />
            </Field>
            <Field label="Demãos de tinta">
              <Num value={c.coats} onChange={(v) => setCalc({ coats: Math.max(1, Math.round(v)) })} decimals={0} />
            </Field>
            <Field label="Rendimento da tinta">
              <Num value={c.paintYield} onChange={(v) => setCalc({ paintYield: v })} min={1} max={30} decimals={1} suffix="m²/L" />
            </Field>
            <Field label="Perda de tinta">
              <Num value={c.paintLossPct} onChange={(v) => setCalc({ paintLossPct: v })} min={0} max={50} decimals={0} suffix="%" />
            </Field>
            <Field label="Altura do revest. molhadas">
              <Num value={c.claddingHeightWet} scale={100} step={10} min={0} max={400} decimals={0} suffix="cm" onChange={(v) => setCalc({ claddingHeightWet: v })} />
            </Field>
          </Row>
          <div className="section-title">Quantidades estimadas</div>
          <Line k={`Porcelanato (${fmtArea(r.tileArea)} + perda)`} v={`${fmtNum(r.tileAreaWithLoss)} m²`} />
          <Line k="Peças" v={`${r.tilePieces} un.`} />
          <Line k="Caixas" v={`${r.tileBoxes} cx.`} b />
          <Line k="Revestimento de parede (com perda)" v={`${fmtNum(r.claddingWithLoss)} m²`} />
          <Line k={`Área a pintar (${c.coats} demãos)`} v={`${fmtNum(r.paintArea)} m²`} />
          <Line k="Tinta" v={`${fmtNum(r.paintLiters)} L`} b />
          <div className="section-title">Preços unitários</div>
          <Row>
            <Field label="Piso (R$/m²)">
              <Num value={c.prices.floorM2} onChange={(v) => setPrice({ floorM2: v })} min={0} decimals={2} />
            </Field>
            <Field label="Revest. (R$/m²)">
              <Num value={c.prices.claddingM2} onChange={(v) => setPrice({ claddingM2: v })} min={0} decimals={2} />
            </Field>
            <Field label="Tinta (R$/L)">
              <Num value={c.prices.paintLiter} onChange={(v) => setPrice({ paintLiter: v })} min={0} decimals={2} />
            </Field>
            <Field label="Mão de obra (R$/m²)">
              <Num value={c.prices.labourM2} onChange={(v) => setPrice({ labourM2: v })} min={0} decimals={2} />
            </Field>
          </Row>
          <div className="section-title">Estimativa de custo</div>
          <Line k="Piso (área útil + perda)" v={fmtMoney(r.costs.floor)} />
          <Line k="Revestimento" v={fmtMoney(r.costs.cladding)} />
          <Line k="Tinta" v={fmtMoney(r.costs.paint)} />
          <Line k="Mão de obra (sobre a área útil)" v={fmtMoney(r.costs.labour)} />
          <Line k="Total estimado" v={fmtMoney(r.costs.total)} b />
        </div>
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------------ atalhos e tutorial
function ShortcutsModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Atalhos de teclado" onClose={onClose} width={560}>
      <div className="grid gap-x-6 sm:grid-cols-1">
        {SHORTCUTS.map(([k, d]) => (
          <div key={k} className="flex items-center justify-between gap-3 border-b border-[var(--line)]/60 py-1.5">
            <span className="text-white/80">{d}</span>
            <span className="kbd whitespace-nowrap">{k}</span>
          </div>
        ))}
      </div>
    </Modal>
  )
}

const STEPS: Array<{ title: string; text: string; action?: { label: string; run: () => void } }> = [
  {
    title: 'Bem-vindo ao Studio Arch 3D',
    text: 'Aqui você projeta seu apartamento com medidas reais: desenha a planta, o programa levanta as paredes em 3D, você coloca móveis, escolhe acabamentos e caminha por dentro. Seu trabalho é salvo automaticamente no navegador.',
  },
  {
    title: '1 · Desenhe as paredes',
    text: 'Escolha “Parede” (tecla W). Na planta, clique e arraste. Enquanto desenha, digite a medida (400 = 4 m) e Enter. As paredes aparecem em 3D na hora. Ou, mais rápido: use “Ambiente” (R) e arraste um retângulo com a área livre do cômodo.',
    action: { label: 'Ativar ferramenta de parede', run: () => useStore.getState().set({ tool: 'wall', tab: 'walls', layout: 'split' }) },
  },
  {
    title: '2 · Portas e janelas',
    text: 'Escolha o modelo na aba Portas ou Janelas e clique sobre uma parede. O vão é aberto de verdade. Ajuste largura, altura, peitoril e lado de abertura no painel à direita.',
    action: { label: 'Abrir aba de portas', run: () => useStore.getState().set({ tab: 'doors', tool: 'door' }) },
  },
  {
    title: '3 · Móveis e decoração',
    text: 'Nas abas Móveis, Cozinha, Banheiro, Iluminação e Decoração, arraste os itens para a planta ou o 3D. Eles encostam nas paredes automaticamente (segure Alt para desligar). Q/E giram o móvel selecionado.',
    action: { label: 'Abrir biblioteca de móveis', run: () => useStore.getState().set({ tab: 'furniture', tool: 'select' }) },
  },
  {
    title: '4 · Acabamentos',
    text: 'Em Materiais, escolha madeira, mármore, porcelanato, cimento queimado, pintura… e use o pincel (B) em qualquer superfície. Cor, brilho e rugosidade são ajustáveis.',
    action: { label: 'Abrir materiais', run: () => useStore.getState().set({ tab: 'materials' }) },
  },
  {
    title: '5 · Visualize e caminhe',
    text: 'Use Maquete (teto oculto), Apresentação (fachada), Render e Passeio (WASD + mouse). O horário do dia muda sol e sombras. Exporte PDF da planta, GLB, PNG ou JSON em “Exportar”. Tecla ? mostra todos os atalhos.',
    action: { label: 'Iniciar passeio virtual', run: () => void import('../store/ui').then((m) => m.setMode('walk')) },
  },
]

function TutorialModal({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0)
  const st = STEPS[i]
  const finish = () => {
    try {
      localStorage.setItem('sa3d:tutorial', '1')
    } catch {
      /* ignore */
    }
    onClose()
  }
  return (
    <Modal
      title="Tutorial"
      onClose={finish}
      width={540}
      footer={
        <>
          <span className="mr-auto self-center text-[11.5px] text-[var(--muted)]">
            Passo {i + 1} de {STEPS.length}
          </span>
          <button className="btn" disabled={i === 0} onClick={() => setI(i - 1)}>
            Voltar
          </button>
          {i < STEPS.length - 1 ? (
            <button className="btn btn-primary" onClick={() => setI(i + 1)}>
              Próximo
            </button>
          ) : (
            <button className="btn btn-primary" onClick={finish}>
              Começar
            </button>
          )}
        </>
      }
    >
      <h3 className="mb-2 text-[16px] font-semibold">{st.title}</h3>
      <p className="leading-relaxed text-white/80">{st.text}</p>
      {st.action && (
        <button
          className="btn mt-4"
          onClick={() => {
            st.action!.run()
            finish()
          }}
        >
          {st.action.label}
        </button>
      )}
      <div className="mt-5 flex gap-1.5">
        {STEPS.map((_, k) => (
          <span key={k} className={`h-1 flex-1 rounded ${k <= i ? 'bg-[var(--accent)]' : 'bg-white/10'}`} />
        ))}
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------------ validação geométrica
function ValidationModal({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc)
  const issues = useMemo(() => validateDoc(doc), [doc])
  const groups: Array<{ level: Issue['level']; title: string; color: string }> = [
    { level: 'error', title: 'Erros', color: 'text-red-300 border-red-400/30 bg-red-500/10' },
    { level: 'warn', title: 'Alertas', color: 'text-amber-200 border-amber-400/30 bg-amber-500/10' },
    { level: 'info', title: 'Informações', color: 'text-sky-200 border-sky-400/25 bg-sky-500/10' },
  ]
  const go = (ids: string[]) => {
    const S = useStore.getState()
    const valid = ids.filter((i) => S.doc.walls[i] || S.doc.openings[i] || S.doc.rooms[i] || S.doc.items[i] || S.doc.dims?.[i])
    if (valid.length) S.select(valid)
    S.set({ modal: null })
  }
  return (
    <Modal title="Validação geométrica" onClose={onClose} width={640} footer={<><button className="btn" onClick={() => detectRooms()}>Detectar ambientes</button><button className="btn btn-primary" onClick={onClose}>Fechar</button></>}>
      <div data-testid="validation-modal" className="space-y-4">
        {groups.map((g) => {
          const list = issues.filter((i) => i.level === g.level)
          return (
            <div key={g.level}>
              <div className="mb-1.5 text-[12px] font-semibold uppercase tracking-wider text-white/60">
                {g.title} ({list.length})
              </div>
              {list.length === 0 ? (
                <div className="rounded-lg border border-white/10 px-3 py-2 text-[12.5px] text-white/45">Nenhum item.</div>
              ) : (
                <div className="space-y-1.5">
                  {list.map((i, k) => (
                    <button key={k} onClick={() => go(i.ids)} className={`block w-full rounded-lg border px-3 py-2 text-left text-[12.5px] transition hover:brightness-125 ${g.color}`} data-code={i.code}>
                      {i.text}
                      {i.ids.length > 0 && <span className="ml-2 text-[11px] opacity-60">clique para selecionar</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </Modal>
  )
}
