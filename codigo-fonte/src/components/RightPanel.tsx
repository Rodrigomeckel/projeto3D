import { Copy, Trash2, RotateCw, Eye, Camera } from 'lucide-react'
import { useStore, entityKind } from '../store/useStore'
import { Field, MaterialSelect, Num, Row, Section, Slider, Toggle } from './ui'
import {
  deleteSelection, duplicateSelection, resizeRoom, rotateSelectionItems, setWallLength, setWallThicknessKind, updateItem, updateOpening, positionOpening, maxSill, updateRoom, updateWall, moveWallEndpoint, saveView, deleteView, updateSettings, applyMaterial,
} from '../store/actions'
import { CATALOG_BY_ID, OPENING_STYLE_BY_ID } from '../furniture/catalog'
import { ROOM_TYPES, WALL_KIND_LABEL } from '../store/defaults'
import type { Item, Opening, Room, RoomType, Wall, WallKind } from '../types'
import { fmtArea, fmtM, roomArea, roomPerimeter, wallLength, round } from '../utils/geometry'
import { fmtLen } from '../utils/units'
import { KELVIN_PRESETS } from '../utils/kelvin'
import { polyBBox, roomPoly } from '../utils/poly'
import { sceneApi } from '../scene/sceneApi'

export function RightPanel() {
  const selection = useStore((s) => s.selection)
  const doc = useStore((s) => s.doc)
  const id = selection.length === 1 ? selection[0] : null
  const kind = id ? entityKind(doc, id) : null
  return (
    <aside className="flex h-full w-[300px] shrink-0 flex-col border-l border-[var(--line)] bg-[var(--panel)]">
      <div className="flex items-center justify-between border-b border-[var(--line)] px-3 py-2.5">
        <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[var(--muted)]">Propriedades</h3>
        {selection.length > 0 && (
          <div className="flex gap-1">
            <button className="btn-icon !h-7 !w-7" title="Duplicar (Ctrl+D)" onClick={() => duplicateSelection()}>
              <Copy size={14} />
            </button>
            <button className="btn-icon !h-7 !w-7 hover:!border-[#7a3a42]" title="Excluir (Delete)" onClick={() => deleteSelection()}>
              <Trash2 size={14} />
            </button>
          </div>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {selection.length === 0 && <ProjectInfo />}
        {selection.length > 1 && <MultiInfo ids={selection} />}
        {id && kind === 'wall' && <WallForm wall={doc.walls[id]} />}
        {id && kind === 'opening' && <OpeningForm o={doc.openings[id]} />}
        {id && kind === 'room' && <RoomForm room={doc.rooms[id]} />}
        {id && kind === 'item' && <ItemForm item={doc.items[id]} />}
        {id && kind === 'dim' && <DimForm dim={doc.dims[id]} />}
      </div>
    </aside>
  )
}

// ------------------------------------------------------------------ sem seleção
function ProjectInfo() {
  const doc = useStore((s) => s.doc)
  const set = useStore((s) => s.set)
  const sendCamera = useStore((s) => s.sendCamera)
  const total = Object.values(doc.rooms).reduce((s, r) => s + roomArea(r), 0)
  return (
    <div>
      <div className="rounded-lg border border-dashed border-[var(--line)] p-3 text-[12px] leading-relaxed text-[var(--muted)]">Selecione uma parede, porta, janela, ambiente ou móvel para editar suas propriedades. Os valores atualizam o 3D imediatamente.</div>
      <Section title="Resumo do projeto">
        <div className="grid grid-cols-2 gap-2 text-[12px]">
          <Stat label="Ambientes" value={String(Object.keys(doc.rooms).length)} />
          <Stat label="Área útil" value={fmtArea(total)} />
          <Stat label="Paredes" value={String(Object.keys(doc.walls).length)} />
          <Stat label="Aberturas" value={String(Object.keys(doc.openings).length)} />
          <Stat label="Móveis e objetos" value={String(Object.keys(doc.items).length)} />
        </div>
      </Section>
      <Section title="Iluminação natural">
        <Slider label="Horário do dia" min={5} max={20} step={0.25} value={doc.settings.hour} onChange={(v) => updateSettings({ hour: v })} fmt={(v) => `${String(Math.floor(v)).padStart(2, '0')}:${String(Math.round((v % 1) * 60)).padStart(2, '0')}`} />
        <Slider label="Intensidade do sol" min={0} max={2} step={0.05} value={doc.settings.sunIntensity} onChange={(v) => updateSettings({ sunIntensity: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
        <Slider label="Luz ambiente" min={0} max={1.5} step={0.05} value={doc.settings.ambient} onChange={(v) => updateSettings({ ambient: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
        <Slider label="Exposição" min={0.4} max={2} step={0.05} value={doc.settings.exposure} onChange={(v) => updateSettings({ exposure: v })} fmt={(v) => v.toFixed(2)} />
      </Section>
      <Section title="Visualização">
        <Toggle label="Mostrar cotas na planta" checked={useStore.getState().showDims} onChange={(v) => set({ showDims: v })} />
        <Toggle label="Contexto externo (jardim, rua)" checked={doc.settings.buildingContext} onChange={(v) => updateSettings({ buildingContext: v })} />
        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <button className="btn justify-center" onClick={() => sendCamera('facade')}>
            Fachada
          </button>
          <button className="btn justify-center" onClick={() => sendCamera('interior')}>
            Interior
          </button>
        </div>
      </Section>
      <SavedViews />
    </div>
  )
}

function SavedViews() {
  const views = useStore((s) => s.doc.views)
  const send = useStore((s) => s.sendCamera)
  return (
    <Section title="Câmeras salvas">
      {views.map((v) => (
        <div key={v.id} className="flex items-center gap-1.5">
          <button className="btn flex-1 !justify-start" onClick={() => send('view', v.id)}>
            <Eye size={13} /> {v.name}
          </button>
          <button className="btn-icon !h-7 !w-7" onClick={() => deleteView(v.id)} title="Remover">
            <Trash2 size={13} />
          </button>
        </div>
      ))}
      <button
        className="btn w-full justify-center"
        onClick={() => {
          const cam = sceneApi.camera
          const ctl = sceneApi.controls
          if (!cam || !ctl) {
            useStore.getState().toast('Abra a visualização 3D (modo orbital) para salvar uma câmera.', 'info')
            return
          }
          const n = useStore.getState().doc.views.length + 1
          const name = prompt('Nome da câmera:', `Vista ${n}`)
          if (!name) return
          saveView(name, [round(cam.position.x), round(cam.position.y), round(cam.position.z)], [round(ctl.target.x), round(ctl.target.y), round(ctl.target.z)])
        }}
      >
        <Camera size={14} /> Salvar câmera atual
      </button>
    </Section>
  )
}

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-lg border border-[var(--line)] bg-[#10141b] px-2.5 py-2">
    <div className="text-[10.5px] text-[var(--muted)]">{label}</div>
    <div className="text-[14px] font-semibold tabular-nums">{value}</div>
  </div>
)

function MultiInfo({ ids }: { ids: string[] }) {
  const doc = useStore((s) => s.doc)
  const kinds = ids.map((i) => entityKind(doc, i))
  const count = (k: string) => kinds.filter((x) => x === k).length
  return (
    <div>
      <p className="mb-2 text-[12.5px]">
        <b>{ids.length}</b> objetos selecionados:
        {[['item', 'móveis'], ['wall', 'paredes'], ['room', 'ambientes'], ['opening', 'aberturas']].filter(([k]) => count(k)).map(([k, l]) => ` ${count(k)} ${l}`).join(',')}
      </p>
      <div className="grid grid-cols-2 gap-1.5">
        <button className="btn justify-center" onClick={() => duplicateSelection()}>
          <Copy size={14} /> Duplicar
        </button>
        <button className="btn btn-danger justify-center" onClick={() => deleteSelection()}>
          <Trash2 size={14} /> Excluir
        </button>
        <button className="btn justify-center" onClick={() => rotateSelectionItems(90)} disabled={!count('item')}>
          <RotateCw size={14} /> Girar 90°
        </button>
        <button className="btn justify-center" onClick={() => useStore.getState().select([])}>
          Limpar
        </button>
      </div>
      {useStore.getState().brush && (
        <button className="btn mt-2 w-full justify-center" onClick={() => applyMaterial(ids, useStore.getState().brush!)}>
          Aplicar acabamento do pincel
        </button>
      )}
      <p className="mt-3 text-[11.5px] text-[var(--muted)]">Arraste na planta para mover todos juntos. Use Shift+clique para adicionar/remover da seleção.</p>
    </div>
  )
}

// ------------------------------------------------------------------ parede
function WallForm({ wall }: { wall?: Wall }) {
  if (!wall) return null
  const L = wallLength(wall)
  return (
    <div>
      <Header title="Parede" sub={`${WALL_KIND_LABEL[wall.kind]} · ${fmtM(L)}`} />
      <Section title="Dimensões">
        <Row>
          <Field label="Comprimento">
            <Num value={L} scale={100} step={5} min={5} decimals={1} suffix="cm" onChange={(v) => setWallLength(wall.id, v)} />
          </Field>
          <Field label="Largura (espessura)">
            <Num value={wall.thickness} scale={100} step={0.5} min={3} max={80} decimals={1} suffix="cm" onChange={(v) => updateWall(wall.id, { thickness: v })} />
          </Field>
          <Field label="Altura">
            <Num value={wall.height} scale={100} step={5} min={50} max={600} decimals={0} suffix="cm" onChange={(v) => updateWall(wall.id, { height: v })} />
          </Field>
          <Field label="Ângulo (0° = leste)">
            <Num
              value={Math.round(((Math.atan2(wall.b.y - wall.a.y, wall.b.x - wall.a.x) * 180) / Math.PI + 360) * 100) / 100 % 360}
              step={15}
              decimals={2}
              suffix="°"
              onChange={(deg) => {
                const r = (deg * Math.PI) / 180
                moveWallEndpoint(wall.id, 'b', { x: round(wall.a.x + Math.cos(r) * L), y: round(wall.a.y + Math.sin(r) * L) }, { key: `wang${wall.id}` })
              }}
            />
          </Field>
          <Field label="Tipo">
            <select className="select" value={wall.kind} onChange={(e) => setWallThicknessKind(wall.id, e.target.value as WallKind)}>
              <option value="external">Externa</option>
              <option value="internal">Interna</option>
              <option value="partition">Divisória</option>
            </select>
          </Field>
        </Row>
      </Section>
      <Section title="Posição (eixo da parede)">
        <Row cols={4}>
          <Field label="X início">
            <Num suffix="m" value={wall.a.x} onChange={(v) => moveWallEndpoint(wall.id, 'a', { x: round(v), y: wall.a.y }, { key: `wa${wall.id}` })} step={0.1} decimals={2} />
          </Field>
          <Field label="Y início">
            <Num suffix="m" value={wall.a.y} onChange={(v) => moveWallEndpoint(wall.id, 'a', { x: wall.a.x, y: round(v) }, { key: `wa${wall.id}` })} step={0.1} decimals={2} />
          </Field>
          <Field label="X fim">
            <Num suffix="m" value={wall.b.x} onChange={(v) => moveWallEndpoint(wall.id, 'b', { x: round(v), y: wall.b.y }, { key: `wb${wall.id}` })} step={0.1} decimals={2} />
          </Field>
          <Field label="Y fim">
            <Num suffix="m" value={wall.b.y} onChange={(v) => moveWallEndpoint(wall.id, 'b', { x: wall.b.x, y: round(v) }, { key: `wb${wall.id}` })} step={0.1} decimals={2} />
          </Field>
        </Row>
      </Section>
      <Section title="Acabamento — lado A">
        <MaterialSelect value={wall.matA} onChange={(m) => updateWall(wall.id, { matA: m }, `wma${wall.id}`)} />
      </Section>
      <Section title="Acabamento — lado B">
        <MaterialSelect value={wall.matB} onChange={(m) => updateWall(wall.id, { matB: m }, `wmb${wall.id}`)} />
        <button className="btn w-full justify-center" onClick={() => updateWall(wall.id, { matB: { ...wall.matA } })}>
          Copiar acabamento do lado A
        </button>
      </Section>
      <p className="mt-3 text-[11px] text-[var(--muted)]">Lado A = direita de quem percorre a parede do início ao fim na planta.</p>
    </div>
  )
}

// ------------------------------------------------------------------ abertura
function OpeningForm({ o }: { o?: Opening }) {
  const doc = useStore((s) => s.doc)
  if (!o) return null
  const wall = doc.walls[o.wallId]
  const style = OPENING_STYLE_BY_ID[o.style]
  const isDoor = o.type === 'door'
  const swings = style && ['swing', 'entry', 'double', 'casement', 'tilt'].includes(style.kind)
  const sliding = style && ['sliding', 'balcony', 'slidingWin'].includes(style.kind)
  return (
    <div>
      <Header title={isDoor ? 'Porta' : 'Janela'} sub={o.name} />
      <Section title="Dimensões">
        <Row>
          <Field label="Largura">
            <Num value={o.width} scale={100} step={5} min={30} max={600} decimals={0} suffix="cm" onChange={(v) => updateOpening(o.id, { width: v })} />
          </Field>
          <Field label="Altura">
            <Num value={o.height} scale={100} step={5} min={30} max={Math.max(50, (wall?.height ?? 270) * 100 - o.sill * 100 - 5)} decimals={0} suffix="cm" onChange={(v) => updateOpening(o.id, { height: v })} />
          </Field>
          <Field label="Espessura da folha/batente">
            <Num value={o.leaf ?? 0.04} scale={100} step={0.5} min={1} max={15} decimals={1} suffix="cm" onChange={(v) => updateOpening(o.id, { leaf: v })} />
          </Field>
        </Row>
      </Section>
      {wall && (
        <Section title="Posição na parede">
          <p className="mb-2 text-[11px] text-[var(--muted)]">
            Arraste a {isDoor ? 'porta' : 'janela'} no 3D, use as setas do teclado ou os controles abaixo.
          </p>
          <Slider
            label={`Para os lados (início ${Math.round((o.offset - o.width / 2) * 100)} cm · fim ${Math.round((wallLength(wall) - o.offset - o.width / 2) * 100)} cm)`}
            min={Math.round((o.width / 2 + 0.05) * 100) / 100}
            max={Math.round((wallLength(wall) - o.width / 2 - 0.05) * 100) / 100}
            step={0.01}
            value={o.offset}
            fmt={(v) => `${Math.round((v - o.width / 2) * 100)} cm`}
            onChange={(v) => positionOpening(o.id, { offset: v }, { key: `ox-${o.id}` })}
          />
          {!isDoor && (
            <>
              <Slider label={`Para cima / para baixo (peitoril ${Math.round(o.sill * 100)} cm)`} min={0} max={maxSill(o, wall)} step={0.01} value={o.sill} onChange={(v) => positionOpening(o.id, { sill: v }, { key: `oy-${o.id}` })} fmt={(v) => `${Math.round(v * 100)} cm`} />
            </>
          )}
          <Row>
            {!isDoor && (
              <Field label="Peitoril (altura do chão)">
                <Num value={o.sill} scale={100} step={5} min={0} max={Math.round(maxSill(o, wall) * 100)} decimals={0} suffix="cm" onChange={(v) => positionOpening(o.id, { sill: v })} />
              </Field>
            )}
            <Field label="Distância até o início">
              <Num value={o.offset - o.width / 2} scale={100} step={5} decimals={0} suffix="cm" onChange={(v) => positionOpening(o.id, { offset: v + o.width / 2 })} />
            </Field>
          </Row>
          <div className="mt-2 grid grid-cols-2 gap-1">
            <button className="btn justify-center" data-testid="op-center" onClick={() => positionOpening(o.id, { offset: wallLength(wall) / 2 })}>Centralizar</button>
            {!isDoor && <button className="btn justify-center" data-testid="op-top" onClick={() => positionOpening(o.id, { sill: 2.1 - o.height })}>Topo a 2,10 m</button>}
            {!isDoor && <button className="btn justify-center" onClick={() => positionOpening(o.id, { sill: maxSill(o, wall) })}>Encostar no teto</button>}
            {!isDoor && <button className="btn justify-center" onClick={() => positionOpening(o.id, { sill: 0 })}>Encostar no chão</button>}
          </div>
          {!isDoor && maxSill(o, wall) < 0.01 && <p className="mt-1 text-[11px] text-[var(--muted)]">A janela ocupa toda a altura da parede: reduza a altura para poder subir ou descer.</p>}
        </Section>
      )}
      {swings && (
        <Section title="Abertura">
          <Row>
            {isDoor && style?.kind !== 'double' && (
              <Field label="Dobradiça">
                <select className="select" value={o.hinge} onChange={(e) => updateOpening(o.id, { hinge: e.target.value as 'left' | 'right' })}>
                  <option value="left">Esquerda</option>
                  <option value="right">Direita</option>
                </select>
              </Field>
            )}
            <Field label="Abre para">
              <select className="select" value={o.swing} onChange={(e) => updateOpening(o.id, { swing: parseInt(e.target.value) as 1 | -1 })}>
                <option value={1}>Lado A</option>
                <option value={-1}>Lado B</option>
              </select>
            </Field>
          </Row>
          <button className="btn mb-2 w-full justify-center" data-testid="toggle-door" onClick={() => updateOpening(o.id, { openAngle: o.openAngle > 1 ? 0 : 90 })}>
            {o.openAngle > 1 ? 'Fechar' : 'Abrir'} {isDoor ? 'porta' : 'janela'} no 3D
          </button>
          <Slider label="Ângulo de abertura (3D)" min={0} max={90} step={1} value={o.openAngle} onChange={(v) => updateOpening(o.id, { openAngle: v })} fmt={(v) => `${v}°`} />
        </Section>
      )}
      {sliding && (
        <Section title="Folha de correr">
          <Slider label="Abertura (3D)" min={0} max={90} step={1} value={o.openAngle} onChange={(v) => updateOpening(o.id, { openAngle: v })} fmt={(v) => `${Math.round((v / 90) * 100)}%`} />
        </Section>
      )}
      <Section title="Material do caixilho / folha">
        <MaterialSelect value={o.mat} onChange={(m) => updateOpening(o.id, { mat: m }, `om${o.id}`)} categories={['Madeira', 'Pintura', 'Metal', 'Texturas diversas']} />
      </Section>
    </div>
  )
}

// ------------------------------------------------------------------ ambiente
function RoomForm({ room }: { room?: Room }) {
  if (!room) return null
  return (
    <div>
      <Header title="Ambiente" sub={`${ROOM_TYPES[room.type].label} · ${fmtArea(roomArea(room))}`} />
      <Section title="Identificação">
        <Row>
          <Field label="Nome">
            <input className="input" value={room.name} onChange={(e) => updateRoom(room.id, { name: e.target.value })} />
          </Field>
          <Field label="Tipo">
            <select className="select" value={room.type} onChange={(e) => updateRoom(room.id, { type: e.target.value as RoomType })}>
              {(Object.keys(ROOM_TYPES) as RoomType[]).map((t) => (
                <option key={t} value={t}>
                  {ROOM_TYPES[t].label}
                </option>
              ))}
            </select>
          </Field>
        </Row>
      </Section>
      <Section title="Medidas da área livre">
        {room.poly && (
          <div className="mb-2 rounded-lg border border-white/10 p-2 text-[12px] text-white/70" data-testid="room-poly-info">
            Forma livre · {room.poly.length} vértices<br />
            Área {fmtArea(roomArea(room))} · Perímetro {fmtLen(roomPerimeter(room))}<br />
            Caixa envolvente {fmtLen(polyBBox(roomPoly(room)).w)} × {fmtLen(polyBBox(roomPoly(room)).d)}
          </div>
        )}
        <Row>
          {!room.poly && (<>
          <Field label="Comprimento (X)">
            <Num value={room.w} scale={100} step={5} min={50} decimals={0} suffix="cm" onChange={(v) => resizeRoom(room.id, round(v), room.d)} />
          </Field>
          <Field label="Largura (Y)">
            <Num value={room.d} scale={100} step={5} min={50} decimals={0} suffix="cm" onChange={(v) => resizeRoom(room.id, room.w, round(v))} />
          </Field>
          </>)}
          <Field label="Pé-direito">
            <Num value={room.ceilingHeight} scale={100} step={5} min={200} max={500} decimals={0} suffix="cm" onChange={(v) => updateRoom(room.id, { ceilingHeight: v })} />
          </Field>
          <Field label="Área">
            <div className="input !bg-transparent text-right text-white/70">{fmtArea(roomArea(room))}</div>
          </Field>
          <Field label="Perímetro">
            <div className="input !bg-transparent text-right text-white/70">{fmtLen(roomPerimeter(room))}</div>
          </Field>
        </Row>
        <p className="text-[11px] text-[var(--muted)]">Alterar as medidas move as paredes que cercam o ambiente (a face direita e a inferior).</p>
      </Section>
      <Section title="Piso">
        <MaterialSelect value={room.floor} onChange={(m) => updateRoom(room.id, { floor: m }, `rf${room.id}`)} categories={['Madeira', 'Porcelanato', 'Mármore', 'Granito', 'Cimento e concreto', 'Texturas diversas', 'Pintura']} />
      </Section>
      <Section title="Teto">
        <MaterialSelect value={room.ceiling} onChange={(m) => updateRoom(room.id, { ceiling: m }, `rc${room.id}`)} categories={['Pintura', 'Madeira', 'Texturas diversas', 'Cimento e concreto']} />
      </Section>
    </div>
  )
}

// ------------------------------------------------------------------ móvel
function ItemForm({ item }: { item?: Item }) {
  if (!item) return null
  const cat = CATALOG_BY_ID[item.catalogId]
  const up = (p: Partial<Item>, key?: string) => updateItem(item.id, p, key)
  const lockRef = { current: false }
  void lockRef
  return (
    <div>
      <Header title="Objeto" sub={cat ? `${cat.sub} · ${cat.w * 100}×${cat.d * 100}×${cat.h * 100} cm (original)` : ''} />
      <Section title="Nome">
        <input className="input" value={item.name} onChange={(e) => up({ name: e.target.value })} />
      </Section>
      <Section title="Dimensões">
        <Row cols={3}>
          <Field label="Comprimento">
            <Num value={item.w} scale={100} step={5} min={2} max={1000} decimals={0} suffix="cm" onChange={(v) => up({ w: v })} />
          </Field>
          <Field label="Largura">
            <Num value={item.d} scale={100} step={5} min={1} max={1000} decimals={0} suffix="cm" onChange={(v) => up({ d: v })} />
          </Field>
          <Field label="Altura">
            <Num value={item.h} scale={100} step={5} min={1} max={500} decimals={0} suffix="cm" onChange={(v) => up({ h: v })} />
          </Field>
        </Row>
        {cat && (
          <div className="flex gap-1.5">
            <button className="btn flex-1 justify-center text-[11px]" onClick={() => up({ w: cat.w, d: cat.d, h: cat.h })}>
              Medidas originais
            </button>
            <button
              className="btn flex-1 justify-center text-[11px]"
              title="Escala todas as medidas na mesma proporção"
              onClick={() => {
                const k = parseFloat(prompt('Fator de escala (ex.: 1,2 para 20% maior):', '1,1')?.replace(',', '.') ?? '')
                if (k > 0.1 && k < 10) up({ w: item.w * k, d: item.d * k, h: item.h * k })
              }}
            >
              Escalar proporcional
            </button>
          </div>
        )}
      </Section>
      <Section title="Posição e rotação">
        <Row cols={3}>
          <Field label="X">
            <Num value={item.x} scale={100} step={5} decimals={0} suffix="cm" onChange={(v) => up({ x: v }, `ix${item.id}`)} />
          </Field>
          <Field label="Y (altura)">
            <Num value={item.elev} scale={100} step={5} min={0} max={400} decimals={0} suffix="cm" onChange={(v) => up({ elev: v })} />
          </Field>
          <Field label="Z">
            <Num value={item.z} scale={100} step={5} decimals={0} suffix="cm" onChange={(v) => up({ z: v }, `iz${item.id}`)} />
          </Field>
        </Row>
        <Slider label="Rotação" min={0} max={359} step={1} value={Math.round(item.rot)} onChange={(v) => up({ rot: v })} fmt={(v) => `${v}°`} />
        <div className="grid grid-cols-3 gap-1.5">
          <button className="btn justify-center" onClick={() => up({ rot: (item.rot + 270) % 360 })}>
            −90°
          </button>
          <button className="btn justify-center" onClick={() => up({ rot: (item.rot + 90) % 360 })}>
            +90°
          </button>
          <button className="btn justify-center" onClick={() => up({ rot: (item.rot + 180) % 360 })}>
            180°
          </button>
        </div>
      </Section>
      {cat?.light && (
        <Section title="Luz">
          <Toggle label="Acesa" checked={item.lightOn !== false} onChange={(v) => up({ lightOn: v })} />
          <Slider label="Intensidade" min={0} max={10} step={0.1} value={item.lightIntensity ?? cat.light.intensity} onChange={(v) => up({ lightIntensity: v }, `li${item.id}`)} fmt={(v) => v.toFixed(1)} />
          <Field label="Temperatura de cor">
            <select className="select" data-testid="light-kelvin" value={item.lightK ?? ''} onChange={(e) => up(e.target.value ? { lightK: parseInt(e.target.value) } : { lightK: undefined })}>
              <option value="">Personalizada (cor)</option>
              {KELVIN_PRESETS.map((k) => (
                <option key={k.k} value={k.k}>
                  {k.label}
                </option>
              ))}
            </select>
          </Field>
          {!item.lightK && (
            <Field label="Cor da luz">
              <input type="color" value={item.lightColor ?? cat.light.color} onChange={(e) => up({ lightColor: e.target.value }, `lc${item.id}`)} />
            </Field>
          )}
          <Field label="Tipo de iluminação">
            <select className="select" value={item.lightType ?? cat.light.type} onChange={(e) => up({ lightType: e.target.value as 'point' | 'spot' })}>
              <option value="point">Difusa (pontual)</option>
              <option value="spot">Focal (spot)</option>
            </select>
          </Field>
          <Slider label="Alcance" min={1} max={15} step={0.5} value={item.lightRange ?? cat.light.distance} onChange={(v) => up({ lightRange: v }, `lr${item.id}`)} fmt={(v) => `${v.toFixed(1)} m`} />
          {(item.lightType ?? cat.light.type) === 'spot' && (
            <>
              <Slider label="Abertura do foco" min={15} max={90} step={1} value={item.lightAngle ?? 57} onChange={(v) => up({ lightAngle: v }, `la${item.id}`)} fmt={(v) => `${v}°`} />
              <Slider label="Direção (inclinação)" min={-60} max={60} step={1} value={item.lightTilt ?? 0} onChange={(v) => up({ lightTilt: v }, `lt${item.id}`)} fmt={(v) => `${v}°`} />
            </>
          )}
        </Section>
      )}
      <Section title="Material principal">
        <MaterialSelect value={item.mat} onChange={(m) => up({ mat: m }, `im${item.id}`)} />
      </Section>
      {cat?.mat2 && (
        <Section title="Material secundário">
          <MaterialSelect value={item.mat2 ?? { id: cat.mat2 }} onChange={(m) => up({ mat2: m }, `im2${item.id}`)} />
        </Section>
      )}
    </div>
  )
}

function Header({ title, sub }: { title: string; sub?: string }) {
  return (
    <div>
      <div className="text-[15px] font-semibold">{title}</div>
      {sub && <div className="text-[11.5px] text-[var(--muted)]">{sub}</div>}
    </div>
  )
}

// ------------------------------------------------------------------ cota manual
function DimForm({ dim }: { dim?: import('../types').Dim }) {
  if (!dim) return null
  const L = Math.hypot(dim.b.x - dim.a.x, dim.b.y - dim.a.y)
  const up = (p: Partial<import('../types').Dim>) => useStore.getState().mutate((d) => ({ ...d, dims: { ...d.dims, [dim.id]: { ...d.dims[dim.id], ...p } } }), { key: 'dim' + dim.id })
  return (
    <div>
      <Header title="Cota" sub={fmtLen(L)} />
      <Section title="Medida">
        <Row>
          <Field label="Distância">
            <div className="input !bg-transparent text-right text-white/70">{fmtLen(L)}</div>
          </Field>
          <Field label="Afastamento da linha">
            <Num value={dim.offset} scale={100} step={5} decimals={0} suffix="cm" onChange={(v) => up({ offset: v })} />
          </Field>
        </Row>
      </Section>
    </div>
  )
}
