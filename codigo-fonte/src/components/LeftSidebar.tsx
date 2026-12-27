import { dividerAxis, moveDivider, removeDivider, splitRoom } from '../store/dividers'
import { updateRoom } from '../store/actions'
import { fmtArea, roomArea } from '../utils/geometry'
import { useMemo, useState, type ReactNode } from 'react'
import {
  Armchair, WashingMachine, Palette, Box, Bath, BrickWall, Building2, CookingPot, DoorOpen, Eraser, Flower2, Lamp, LayoutGrid, MousePointer2, Paintbrush, PanelTop, Search, Square, SquareDashed, Layers, Wand2, Sofa, BedDouble,
} from 'lucide-react'
import { StylesTab } from './StylesTab'
import { ImportedTab } from './ImportedTab'
import { useStore, type SidebarTab, type Tool } from '../store/useStore'
import { CATALOG, CATEGORY_LABEL, OPENING_STYLES, type CatCategory, type CatalogItem } from '../furniture/catalog'
import { getThumb } from '../furniture/thumbs'
import { useModelsVersion } from '../furniture/models'
import { MATERIAL_CATEGORIES, MATERIALS, swatchColor, type MatCategory } from '../materials/library'
import { ROOM_TYPES, WALL_KIND_LABEL } from '../store/defaults'
import { applyMaterial, buildSample, createRoom, updateSettings, addWalls, detectRooms } from '../store/actions'
import { Field, MaterialSelect, Num, Row, Section, Slider, Toggle } from './ui'
import type { MatRef, RoomType, WallKind } from '../types'
import { fmtM } from '../utils/geometry'
import { fmtLen } from '../utils/units'
import { placeItem } from '../scene/interaction'
import { saveNow } from '../hooks/useAutosave'
import { CUSTOM, deleteCustomModel, importModelFile } from '../furniture/custom'
import { Ruler, Trash2, Upload } from 'lucide-react'

const TABS: Array<{ id: SidebarTab; label: string; icon: ReactNode }> = [
  { id: 'construction', label: 'Construção', icon: <Building2 size={18} /> },
  { id: 'walls', label: 'Paredes', icon: <BrickWall size={18} /> },
  { id: 'doors', label: 'Portas', icon: <DoorOpen size={18} /> },
  { id: 'windows', label: 'Janelas', icon: <PanelTop size={18} /> },
  { id: 'floors', label: 'Pisos', icon: <LayoutGrid size={18} /> },
  { id: 'ceilings', label: 'Tetos', icon: <Layers size={18} /> },
  { id: 'furniture', label: 'Móveis', icon: <Sofa size={18} /> },
  { id: 'joinery', label: 'Marcenaria', icon: <BedDouble size={18} /> },
  { id: 'kitchen', label: 'Cozinha', icon: <CookingPot size={18} /> },
  { id: 'bathroom', label: 'Banheiro', icon: <Bath size={18} /> },
  { id: 'laundry', label: 'Lavanderia', icon: <WashingMachine size={18} /> },
  { id: 'lighting', label: 'Iluminação', icon: <Lamp size={18} /> },
  { id: 'decor', label: 'Decoração', icon: <Flower2 size={18} /> },
  { id: 'materials', label: 'Materiais', icon: <Paintbrush size={18} /> },
  { id: 'styles', label: 'Estilos', icon: <Palette size={18} /> },
  { id: 'imported', label: 'Importados', icon: <Box size={18} /> },
]

export function LeftSidebar() {
  const tab = useStore((s) => s.tab)
  const set = useStore((s) => s.set)
  return (
    <aside className="flex h-full w-[318px] shrink-0 border-r border-[var(--line)] bg-[var(--panel)]">
      <nav className="flex w-[62px] shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-[var(--line)] bg-[#11151d] py-1.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => set({ tab: t.id })}
            title={t.label}
            className={`mx-1 flex flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 text-[9.5px] leading-tight transition ${tab === t.id ? 'bg-[rgba(224,164,88,.15)] text-[var(--accent)]' : 'text-[var(--muted)] hover:bg-white/5 hover:text-white'}`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
      <div className="min-w-0 flex-1 overflow-y-auto p-3">
        {tab === 'construction' && <ConstructionTab />}
        {tab === 'walls' && <WallsTab />}
        {tab === 'doors' && <OpeningsTab type="door" />}
        {tab === 'windows' && <OpeningsTab type="window" />}
        {tab === 'floors' && (
          <>
            <SurfaceTab slot="floor" />
            <div className="section-title">Objetos de piso</div>
            <CatalogTab cats={['decoracao']} onlySub="Pisos" />
          </>
        )}
        {tab === 'ceilings' && <SurfaceTab slot="ceiling" />}
        {tab === 'furniture' && <CatalogTab cats={['sala', 'quarto']} />}
        {tab === 'joinery' && <CatalogTab cats={['planejados']} />}
        {tab === 'kitchen' && <CatalogTab cats={['cozinha']} />}
        {tab === 'bathroom' && <CatalogTab cats={['banheiro']} />}
        {tab === 'laundry' && <CatalogTab cats={['lavanderia']} />}
        {tab === 'lighting' && <CatalogTab cats={['iluminacao']} />}
        {tab === 'decor' && <CatalogTab cats={['decoracao']} />}
        {tab === 'materials' && <MaterialsTab />}
        {tab === 'styles' && <StylesTab />}
        {tab === 'imported' && <ImportedTab />}
      </div>
    </aside>
  )
}

// ------------------------------------------------------------------ construção
function ToolBtn({ id, label, icon, hint }: { id: Tool; label: string; icon: ReactNode; hint?: string }) {
  const tool = useStore((s) => s.tool)
  const set = useStore((s) => s.set)
  return (
    <button className={`btn flex-col !items-start !gap-0.5 !py-2 text-left ${tool === id ? 'active' : ''}`} onClick={() => set({ tool: id, hint: '' })}>
      <span className="flex items-center gap-1.5 font-medium">
        {icon}
        {label}
      </span>
      {hint && <span className="text-[10.5px] font-normal text-[var(--muted)]">{hint}</span>}
    </button>
  )
}

function ConstructionTab() {
  const roomType = useStore((s) => s.roomType)
  const set = useStore((s) => s.set)
  const doc = useStore((s) => s.doc)
  const [w, setW] = useState(3.5)
  const [d, setD] = useState(3)
  const create = () => {
    // posiciona ao lado do que já existe
    const rooms = Object.values(doc.rooms)
    const x = rooms.length ? Math.max(...rooms.map((r) => r.x + r.w)) + doc.settings.thickness.internal + 0.2 : 0.1
    const y = rooms.length ? Math.min(...rooms.map((r) => r.y)) : 0.1
    createRoom({ x, y, w, d }, roomType)
    useStore.getState().sendCamera('fit')
  }
  return (
    <div>
      <div className="section-title !mt-0">Ferramentas</div>
      <div className="grid grid-cols-2 gap-1.5">
        <ToolBtn id="select" label="Selecionar" icon={<MousePointer2 size={14} />} hint="V · mover e editar" />
        <ToolBtn id="wall" label="Parede" icon={<BrickWall size={14} />} hint="W · clique e arraste" />
        <ToolBtn id="room" label="Ambiente" icon={<Square size={14} />} hint="R · retângulo" />
        <ToolBtn id="door" label="Porta" icon={<DoorOpen size={14} />} hint="D · clique na parede" />
        <ToolBtn id="window" label="Janela" icon={<PanelTop size={14} />} hint="J · clique na parede" />
        <ToolBtn id="erase" label="Apagar" icon={<Eraser size={14} />} hint="E · clique no elemento" />
        <ToolBtn id="polyroom" label="Ambiente livre" icon={<Square size={14} />} hint="A · polígono" />
        <ToolBtn id="measure" label="Medir" icon={<Ruler size={14} />} hint="M · cota / área" />
      </div>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
        <button className="btn justify-center" data-testid="detect-rooms" onClick={() => detectRooms()} title="Cria/atualiza ambientes a partir dos espaços fechados pelas paredes">
          Detectar ambientes
        </button>
        <button className="btn justify-center" data-testid="open-validation" onClick={() => set({ modal: 'validation' })}>
          Validar planta
        </button>
      </div>

      <Section title="Tipo do ambiente">
        <div className="grid grid-cols-2 gap-1.5">
          {(Object.keys(ROOM_TYPES) as RoomType[]).map((t) => (
            <button key={t} className={`btn !justify-start ${roomType === t ? 'active' : ''}`} onClick={() => set({ roomType: t })}>
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: ROOM_TYPES[t].color }} />
              {ROOM_TYPES[t].label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Criar ambiente por medida">
        <p className="text-[11.5px] text-[var(--muted)]">Medidas da área livre interna, de parede a parede.</p>
        <Row>
          <Field label="Largura">
            <Num value={w} onChange={setW} step={0.1} min={0.5} max={30} decimals={2} suffix="m" />
          </Field>
          <Field label="Profundidade">
            <Num value={d} onChange={setD} step={0.1} min={0.5} max={30} decimals={2} suffix="m" />
          </Field>
        </Row>
        <button className="btn btn-primary w-full justify-center" onClick={create}>
          Criar {ROOM_TYPES[roomType].label.toLowerCase()} {fmtM(w)} × {fmtM(d)}
        </button>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            ['Quarto', 3, 3.5, 'quarto'],
            ['Banheiro', 1.6, 2.4, 'banheiro'],
            ['Sala', 4.5, 3.8, 'sala'],
          ].map(([n, ww, dd, t]) => (
            <button
              key={n as string}
              className="btn !justify-center text-[11px]"
              onClick={() => {
                set({ roomType: t as RoomType })
                setW(ww as number)
                setD(dd as number)
              }}
            >
              {n}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Projeto">
        <Row>
          <Field label="Altura das paredes">
            <Num value={doc.settings.wallHeight} onChange={(v) => updateSettings({ wallHeight: v })} step={0.05} min={2} max={4.5} decimals={2} suffix="m" />
          </Field>
          <Field label="Grade">
            <select className="select" value={doc.settings.gridSize} onChange={(e) => updateSettings({ gridSize: parseFloat(e.target.value) })}>
              <option value={0.05}>5 cm</option>
              <option value={0.1}>10 cm</option>
              <option value={0.25}>25 cm</option>
              <option value={0.5}>50 cm</option>
              <option value={1}>1 m</option>
            </select>
          </Field>
        </Row>
        <Toggle label="Encaixe automático (snap)" checked={doc.settings.snap} onChange={(v) => updateSettings({ snap: v })} />
        <Toggle label="Ímã de paredes (móveis)" checked={doc.settings.wallMagnet} onChange={(v) => updateSettings({ wallMagnet: v })} />
      </Section>

      <Section title="Começar rápido">
        <button
          className="btn w-full justify-center"
          onClick={() => {
            const S = useStore.getState()
            if (Object.keys(S.doc.walls).length && !confirm('Isto substitui o conteúdo do projeto atual por um apartamento de exemplo (você pode desfazer com Ctrl+Z). Continuar?')) return
            S.mutate((d) => buildSample({ ...d, walls: {}, openings: {}, rooms: {}, items: {} }))
            S.sendCamera('fit')
            void saveNow({ silent: true, thumb: false })
          }}
        >
          <Wand2 size={14} /> Carregar apartamento de exemplo
        </button>
        <button
          className="btn w-full justify-center"
          onClick={() => {
            const L = 8
            const W = 6
            addWalls(
              [
                [{ x: 0, y: 0 }, { x: L, y: 0 }],
                [{ x: L, y: 0 }, { x: L, y: W }],
                [{ x: L, y: W }, { x: 0, y: W }],
                [{ x: 0, y: W }, { x: 0, y: 0 }],
              ],
              'external',
              { select: false },
            )
            useStore.getState().sendCamera('fit')
          }}
        >
          <SquareDashed size={14} /> Contorno externo 8 × 6 m
        </button>
      </Section>
    </div>
  )
}

// ------------------------------------------------------------------ paredes
function WallsTab() {
  const wallKind = useStore((s) => s.wallKind)
  const set = useStore((s) => s.set)
  const doc = useStore((s) => s.doc)
  const tool = useStore((s) => s.tool)
  const kinds: WallKind[] = ['external', 'internal', 'partition']
  const [len, setLen] = useState(4)
  const [ang, setAng] = useState(0)
  const [sx, setSx] = useState(0)
  const [sy, setSy] = useState(0)
  const addByMeasure = () => {
    const rad = (ang * Math.PI) / 180
    addWalls([[{ x: sx, y: sy }, { x: sx + Math.cos(rad) * len, y: sy + Math.sin(rad) * len }]], wallKind, { select: true })
    useStore.getState().sendCamera('fit')
  }
  return (
    <div>
      <div className="section-title !mt-0">Tipo de parede</div>
      <div className="space-y-1.5">
        {kinds.map((k) => (
          <button key={k} className={`btn w-full !justify-between ${wallKind === k ? 'active' : ''}`} onClick={() => set({ wallKind: k, tool: 'wall' })}>
            <span>{WALL_KIND_LABEL[k]}</span>
            <span className="text-[var(--muted)]">{fmtLen(doc.settings.thickness[k], 3)}</span>
          </button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-4 gap-1">
        {([['free', 'Livre', 'W'], ['h', 'Horiz.', 'H'], ['v', 'Vert.', 'U'], ['diag', '45°', 'L']] as const).map(([m, l, k]) => (
          <button key={m} data-testid={`wallmode-${m}`} title={`Parede ${l} (${k})`} className={`btn !px-1 justify-center ${tool === 'wall' && useStore.getState().wallMode === m ? 'active' : ''}`} onClick={() => set({ tool: 'wall', wallMode: m, layout: useStore.getState().layout === '3d' ? 'split' : useStore.getState().layout })}>
            {l}
          </button>
        ))}
      </div>
      <button className={`btn mt-2 w-full justify-center ${tool === 'wall' ? 'btn-primary' : ''}`} onClick={() => set({ tool: 'wall', layout: useStore.getState().layout === '3d' ? 'split' : useStore.getState().layout })}>
        <BrickWall size={14} /> Desenhar paredes (W)
      </button>
      <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--muted)]">
        Na planta: clique e arraste (ou clique em dois pontos). Enquanto desenha, <b className="text-white/70">digite a medida</b> (ex.: <span className="kbd">400</span> = 4 m) e pressione <span className="kbd">Enter</span>. <span className="kbd">Shift</span> trava o ângulo. Duplo clique ou <span className="kbd">Esc</span> termina.
      </p>

      <Section title="Espessuras padrão">
        <Row cols={3}>
          {kinds.map((k) => (
            <Field key={k} label={WALL_KIND_LABEL[k]}>
              <Num value={doc.settings.thickness[k]} scale={100} step={0.5} min={3} max={60} decimals={1} suffix="cm" onChange={(v) => updateSettings({ thickness: { ...doc.settings.thickness, [k]: v } })} />
            </Field>
          ))}
        </Row>
        <p className="text-[11px] text-[var(--muted)]">Vale para paredes novas. Edite uma parede existente no painel à direita.</p>
      </Section>

      <Section title="Parede por medida">
        <Row>
          <Field label="Início X">
            <Num value={sx} onChange={setSx} step={0.1} decimals={2} suffix="m" />
          </Field>
          <Field label="Início Y">
            <Num value={sy} onChange={setSy} step={0.1} decimals={2} suffix="m" />
          </Field>
          <Field label="Comprimento">
            <Num value={len} onChange={setLen} step={0.1} min={0.1} decimals={2} suffix="m" />
          </Field>
          <Field label="Ângulo (0° = leste)">
            <Num value={ang} onChange={setAng} step={15} decimals={0} suffix="°" />
          </Field>
        </Row>
        <button className="btn w-full justify-center" onClick={addByMeasure}>
          Adicionar parede
        </button>
      </Section>

      <Section title="Acabamentos">
        <Toggle label="Rodapés" checked={doc.settings.baseboard} onChange={(v) => updateSettings({ baseboard: v })} />
        {doc.settings.baseboard && (
          <Row>
            <Field label="Altura do rodapé">
              <Num value={doc.settings.baseboardHeight} scale={100} onChange={(v) => updateSettings({ baseboardHeight: v })} step={1} min={3} max={30} decimals={0} suffix="cm" />
            </Field>
            <Field label="Cor">
              <input type="color" value={doc.settings.baseboardColor} onChange={(e) => updateSettings({ baseboardColor: e.target.value })} />
            </Field>
          </Row>
        )}
      </Section>
    </div>
  )
}

// ------------------------------------------------------------------ portas e janelas
function OpeningsTab({ type }: { type: 'door' | 'window' }) {
  const styleId = useStore((s) => (type === 'door' ? s.doorStyle : s.windowStyle))
  const tool = useStore((s) => s.tool)
  const set = useStore((s) => s.set)
  const list = OPENING_STYLES.filter((o) => o.type === type)
  return (
    <div>
      <div className="section-title !mt-0">{type === 'door' ? 'Modelos de porta' : 'Modelos de janela'}</div>
      <div className="grid grid-cols-1 gap-1.5">
        {list.map((o) => (
          <button
            key={o.id}
            className={`btn !justify-between ${styleId === o.id && tool === type ? 'active' : ''}`}
            onClick={() => set(type === 'door' ? { doorStyle: o.id, tool: 'door' } : { windowStyle: o.id, tool: 'window' })}
          >
            <span className="text-left">{o.name}</span>
            <span className="text-[10.5px] text-[var(--muted)]">
              {Math.round(o.width * 100)}×{Math.round(o.height * 100)}
              {o.sill > 0 ? ` · peit. ${Math.round(o.sill * 100)}` : ''}
            </span>
          </button>
        ))}
      </div>
      <p className="mt-3 text-[11.5px] leading-relaxed text-[var(--muted)]">
        Escolha um modelo e <b className="text-white/70">clique sobre uma parede</b> na planta ou no 3D. A abertura é recortada na parede de verdade. Depois, ajuste largura, altura, peitoril, lado de abertura e ângulo no painel à direita; arraste na planta para reposicionar.
      </p>
    </div>
  )
}

// ------------------------------------------------------------------ pisos e tetos
/** Cabeçalho do ambiente clicado: nome, medidas, cor do piso e divisões. */
function RoomFloor({ id }: { id: string }) {
  const room = useStore((s) => s.doc.rooms[id])
  const dividers = useStore((s) => s.doc.dividers)
  if (!room) return null
  const near = Object.values(dividers ?? {}).filter((v) => {
    const k = dividerAxis(v)
    const [lo, size] = k === 'x' ? [room.x, room.w] : [room.y, room.d]
    return Math.abs(v.a[k] - lo) < 0.02 || Math.abs(v.a[k] - lo - size) < 0.02
  })
  return (
    <div className="mb-3 space-y-2 rounded-lg border border-[var(--accent)]/50 p-2" data-testid="room-floor">
      <input className="input" value={room.name} onChange={(e) => updateRoom(id, { name: e.target.value })} aria-label="Nome do ambiente" />
      <p className="text-[11.5px] text-[var(--muted)]">
        {fmtArea(roomArea(room))} · {room.w.toFixed(2)} × {room.d.toFixed(2)} m. O piso preenche o ambiente sozinho.
      </p>
      <MaterialSelect value={room.floor} onChange={(m) => updateRoom(id, { floor: m }, `rf${id}`)} categories={['Madeira', 'Porcelanato', 'Mármore', 'Granito', 'Cimento e concreto', 'Texturas diversas']} />
      <div className="text-[11px] text-[var(--muted)]">Área aberta? Divida para ter dois pisos:</div>
      <div className="flex gap-1">
        <button className="btn flex-1 !px-1 text-[11px]" data-testid="split-x" onClick={() => splitRoom(id, 'x')}>Dividir | vertical</button>
        <button className="btn flex-1 !px-1 text-[11px]" data-testid="split-y" onClick={() => splitRoom(id, 'y')}>Dividir — horizontal</button>
      </div>
      {near.map((v) => {
        const k = dividerAxis(v)
        return (
          <div key={v.id} className="flex items-end gap-1">
            <div className="flex-1">
              <Field label={k === 'x' ? 'Divisão: posição da esquerda p/ direita' : 'Divisão: posição de cima p/ baixo'}>
                <Num value={v.a[k]} scale={100} step={5} decimals={0} suffix="cm" onChange={(n) => moveDivider(v.id, n)} />
              </Field>
            </div>
            <button className="btn !px-2 text-[11px]" onClick={() => removeDivider(v.id)}>Juntar</button>
          </div>
        )
      })}
    </div>
  )
}

function SurfaceTab({ slot }: { slot: 'floor' | 'ceiling' }) {
  const doc = useStore((s) => s.doc)
  const selection = useStore((s) => s.selection)
  const set = useStore((s) => s.set)
  const ceilingOverride = useStore((s) => s.ceilingOverride)
  const mode = useStore((s) => s.mode)
  const rooms = Object.values(doc.rooms)
  const selRooms = selection.filter((id) => doc.rooms[id])
  const cats: MatCategory[] = slot === 'floor' ? ['Madeira', 'Porcelanato', 'Mármore', 'Granito', 'Cimento e concreto', 'Texturas diversas'] : ['Pintura', 'Forros', 'Madeira', 'Texturas diversas', 'Cimento e concreto']
  const [cat, setCat] = useState<MatCategory>(cats[0])
  const apply = (m: MatRef) => {
    const ids = selRooms.length ? selRooms : []
    if (!ids.length) {
      useStore.getState().toast('Selecione um ou mais ambientes (na planta ou no 3D) e clique no acabamento. Ou use "Aplicar em todos".', 'info')
      return
    }
    applyMaterial(ids, m, { slot })
  }
  const applyAll = (m: MatRef) => applyMaterial(rooms.map((r) => r.id), m, { slot })
  const [chosen, setChosen] = useState<string | null>(null)
  const showCeil = ceilingOverride !== null ? ceilingOverride : mode === 'walk' || mode === 'render' || mode === 'presentation'
  return (
    <div>
      {slot === 'floor' && selRooms.length === 1 && doc.rooms[selRooms[0]] && <RoomFloor id={selRooms[0]} />}
      {slot === 'ceiling' && (
        <>
          <div className="section-title !mt-0">Teto</div>
          <Toggle label="Mostrar teto na visualização" checked={showCeil} onChange={(v) => set({ ceilingOverride: v })} />
          <p className="mt-1 text-[11.5px] text-[var(--muted)]">Oculte o teto (tecla C) para ver o apartamento por cima, como maquete.</p>
          {selRooms.length === 1 && doc.rooms[selRooms[0]] && (
            <Field label="Pé-direito do ambiente selecionado">
              <Num value={doc.rooms[selRooms[0]].ceilingHeight} onChange={(v) => useStore.getState().mutate((d) => ({ ...d, rooms: { ...d.rooms, [selRooms[0]]: { ...d.rooms[selRooms[0]], ceilingHeight: v } } }), { key: 'ch' + selRooms[0] })} step={0.05} min={2} max={5} decimals={2} suffix="m" />
            </Field>
          )}
        </>
      )}
      <div className={`section-title ${slot === 'ceiling' ? '' : '!mt-0'}`}>{slot === 'floor' ? 'Acabamento do piso' : 'Acabamento do teto'}</div>
      <p className="mb-2 text-[11.5px] text-[var(--muted)]">
        {selRooms.length ? `${selRooms.length} ambiente(s) selecionado(s): clique para aplicar.` : 'Selecione um ambiente e clique no acabamento.'}
      </p>
      <div className="mb-2 flex flex-wrap gap-1">
        {cats.map((c) => (
          <button key={c} className={`btn !px-2 !py-1 text-[11px] ${cat === c ? 'active' : ''}`} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {MATERIALS.filter((m) => m.category === cat).map((m) => (
          <button
            key={m.id}
            title={m.name}
            onClick={() => {
              setChosen(m.id)
              apply({ id: m.id })
            }}
            className={`overflow-hidden rounded-lg border text-left transition hover:border-[var(--accent)] ${chosen === m.id ? 'border-[var(--accent)]' : 'border-[var(--line)]'}`}
          >
            <span className="block h-12 w-full" style={{ background: swatchColor(m.id) }} />
            <span className="block truncate px-1.5 py-1 text-[10px]">{m.name}</span>
          </button>
        ))}
      </div>
      <button className="btn mt-3 w-full justify-center" disabled={!chosen || !rooms.length} onClick={() => chosen && applyAll({ id: chosen })}>
        Aplicar “{chosen ? MATERIALS.find((m) => m.id === chosen)?.name : '—'}” em todos os ambientes
      </button>
    </div>
  )
}

// ------------------------------------------------------------------ catálogo
function Thumb({ item }: { item: CatalogItem }) {
  const mv = useModelsVersion()
  const url = useMemo(() => getThumb(item.id), [item.id, mv])
  return url ? <img src={url} alt="" className="h-full w-full object-contain" draggable={false} /> : <Armchair className="text-white/30" />
}

function CatalogTab({ cats, onlySub }: { cats: CatCategory[]; onlySub?: string }) {
  const placeId = useStore((s) => s.placeId)
  const tool = useStore((s) => s.tool)
  const set = useStore((s) => s.set)
  const [q, setQ] = useState('')
  const [sub, setSub] = useState<string>('Todos')
  const items = CATALOG.filter((c) => cats.includes(c.category) && (!onlySub || c.sub === onlySub))
  const subs = ['Todos', ...Array.from(new Set(items.map((i) => i.sub)))]
  const visible = items.filter((i) => (sub === 'Todos' || i.sub === sub) && (!q || i.name.toLowerCase().includes(q.toLowerCase())))
  return (
    <div>
      <div className="relative">
        <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-white/40" />
        <input className="input !pl-8" placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className={`my-2 flex flex-wrap gap-1 ${onlySub ? 'hidden' : ''}`}>
        {subs.map((s) => (
          <button key={s} className={`btn !px-2 !py-0.5 text-[11px] ${sub === s ? 'active' : ''}`} onClick={() => setSub(s)}>
            {s}
          </button>
        ))}
      </div>
      <p className="mb-2 text-[11px] text-[var(--muted)]">
        <b className="text-white/70">Arraste</b> para a planta ou o 3D, ou clique no item e depois no local.
      </p>
      <div className="grid grid-cols-2 gap-2">
        {visible.map((c) => (
          <button
            key={c.id}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('application/x-sa3d-item', c.id)
              e.dataTransfer.effectAllowed = 'copy'
            }}
            onClick={() => set({ placeId: c.id, tool: 'place' })}
            className={`card group overflow-hidden text-left transition hover:border-[var(--accent)] ${placeId === c.id && tool === 'place' ? '!border-[var(--accent)]' : ''}`}
            title={`${c.name} — ${Math.round(c.w * 100)}×${Math.round(c.d * 100)}×${Math.round(c.h * 100)} cm`}
          >
            <span className="flex h-[78px] items-center justify-center bg-[#10141b]">
              <Thumb item={c} />
            </span>
            <span className="block px-2 pb-1.5 pt-1">
              <span className="block truncate text-[11.5px] font-medium">
                {c.hq && <b className="mr-1 rounded bg-[rgba(224,164,88,.2)] px-1 text-[8.5px] font-semibold text-[var(--accent)]">HQ</b>}
                {c.name}
              </span>
              <span className="block text-[10px] text-[var(--muted)]">
                {Math.round(c.w * 100)} × {Math.round(c.d * 100)} × {Math.round(c.h * 100)} cm
              </span>
            </span>
          </button>
        ))}
        {!visible.length && <p className="col-span-2 py-6 text-center text-[var(--muted)]">Nada encontrado.</p>}
      </div>
      {cats[0] && <p className="mt-3 text-[10.5px] text-[var(--muted)]">Categoria: {cats.map((c) => CATEGORY_LABEL[c]).join(' / ')}</p>}
    </div>
  )
}

// ------------------------------------------------------------------ materiais (pincel)
function MaterialsTab() {
  const brush = useStore((s) => s.brush)
  const tool = useStore((s) => s.tool)
  const side = useStore((s) => s.brushWallSide)
  const selection = useStore((s) => s.selection)
  const set = useStore((s) => s.set)
  const [cat, setCat] = useState<MatCategory>('Pintura')
  const pick = (m: MatRef) => {
    set({ brush: m, tool: 'paint' })
  }
  return (
    <div>
      <div className="section-title !mt-0">Biblioteca de acabamentos</div>
      <div className="mb-2 flex flex-wrap gap-1">
        {MATERIAL_CATEGORIES.map((c) => (
          <button key={c} className={`btn !px-2 !py-0.5 text-[11px] ${cat === c ? 'active' : ''}`} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {MATERIALS.filter((m) => m.category === cat).map((m) => (
          <button
            key={m.id}
            title={m.name}
            onClick={() => pick({ ...(brush?.id === m.id ? brush : {}), id: m.id })}
            className={`overflow-hidden rounded-lg border text-left transition hover:border-[var(--accent)] ${brush?.id === m.id ? 'border-[var(--accent)]' : 'border-[var(--line)]'}`}
          >
            <span className="block h-12 w-full" style={{ background: swatchColor(m.id) }} />
            <span className="block truncate px-1.5 py-1 text-[10px]">{m.name}</span>
          </button>
        ))}
      </div>

      {brush && (
        <>
          <Section title="Pincel atual">
            <MaterialSelect value={brush} onChange={(m) => set({ brush: m })} />
            <Field label="Face da parede">
              <select className="select" value={side} onChange={(e) => set({ brushWallSide: e.target.value as 'A' | 'B' | 'both' })}>
                <option value="both">Ambos os lados</option>
                <option value="A">Lado A (direita de quem desenha)</option>
                <option value="B">Lado B (esquerda)</option>
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-1.5">
              <button className={`btn justify-center ${tool === 'paint' ? 'btn-primary' : ''}`} onClick={() => set({ tool: 'paint' })}>
                <Paintbrush size={14} /> Usar pincel (B)
              </button>
              <button className="btn justify-center" disabled={!selection.length} onClick={() => applyMaterial(selection, brush, { wallSide: side })}>
                Aplicar na seleção
              </button>
            </div>
          </Section>
        </>
      )}
      {!brush && <p className="mt-3 text-[11.5px] leading-relaxed text-[var(--muted)]">Escolha um acabamento, ative o pincel e clique em paredes, pisos, portas, janelas ou móveis — na planta ou no 3D. Também é possível trocar o material no painel de propriedades de qualquer objeto selecionado.</p>}
    </div>
  )
}

void BedDouble
void Slider
