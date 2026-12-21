import type { ProjectDoc, Room, Vec2 } from '../types'
import { CATALOG_BY_ID } from '../furniture/catalog'
import { pointInPoly, roomPoly } from '../utils/poly'
import { kelvinToHex } from '../utils/kelvin'
import { MATERIAL_BY_ID } from '../materials/library'

export interface InteriorStyle {
  id: string
  name: string
  tagline: string
  /** paleta (5 cores) */
  palette: string[]
  wall: string
  accent: string
  floor: string
  wetFloor: string
  ceiling: string
  /** acabamento aplicado em madeiras e tecidos de móveis quando "recolorir móveis" está ligado */
  wood: string
  fabric: string
  kelvin: number
  recommendedMaterials: string[]
  furniture: string[]
  finishes: string[]
  lighting: string[]
}

export const STYLES: InteriorStyle[] = [
  { id: 'moderno', name: 'Moderno', tagline: 'Linhas retas, neutros e contraste pontual', palette: ['#f4f4f1', '#cdd0d2', '#45484d', '#c8a06a', '#1b1c1f'], wall: 'paint-offwhite', accent: 'paint-graphite', floor: 'tile-white', wetFloor: 'tile-satin', ceiling: 'ceiling-plaster', wood: 'wood-oak', fabric: 'fabric-grey', kelvin: 3000, recommendedMaterials: ['Porcelanato polido', 'Madeira clara', 'Metal preto fosco', 'Vidro'], furniture: ['Sofá reto', 'Rack suspenso', 'Mesa de jantar retangular'], finishes: ['Laca', 'Cimento', 'Pintura fosca'], lighting: ['Spots embutidos 3000K', 'Fita LED no gesso', 'Pendente linear'] },
  { id: 'minimalista', name: 'Minimalista', tagline: 'Menos é mais: superfícies limpas e claras', palette: ['#ffffff', '#ece8e0', '#d8d5ce', '#9aa09a', '#2b2b2b'], wall: 'paint-white', accent: 'paint-offwhite', floor: 'tile-white', wetFloor: 'tile-white', ceiling: 'ceiling-plaster', wood: 'wood-oak-light', fabric: 'fabric-linen', kelvin: 4000, recommendedMaterials: ['Branco neve', 'Carvalho claro', 'Linho', 'Concreto claro'], furniture: ['Peças sem puxadores', 'Cama baixa', 'Mesa de centro baixa'], finishes: ['Fosco', 'Sem relevo'], lighting: ['Plafons planos', 'Luz neutra 4000K', 'Poucos pontos'] },
  { id: 'contemporaneo', name: 'Contemporâneo', tagline: 'Mistura de texturas e cores terrosas', palette: ['#e9e5db', '#bdb3a4', '#b86b4b', '#2f4a55', '#3c2f27'], wall: 'paint-greige', accent: 'paint-petrol', floor: 'tile-woodlook', wetFloor: 'tile-cement', ceiling: 'ceiling-plaster', wood: 'wood-walnut', fabric: 'velvet-blue', kelvin: 3000, recommendedMaterials: ['Nogueira', 'Veludo', 'Mármore Carrara', 'Latão escovado'], furniture: ['Poltronas de design', 'Aparador', 'Painel ripado'], finishes: ['Ripado', 'Acetinado'], lighting: ['Pendentes', 'Abajures', 'Gesso rebaixado com LED'] },
  { id: 'industrial', name: 'Industrial', tagline: 'Concreto, tijolo e metal aparente', palette: ['#8b8d90', '#45484d', '#a2543a', '#1b1c1f', '#c9a24a'], wall: 'paint-lightgrey', accent: 'brick-red', floor: 'burnt-cement', wetFloor: 'tile-black', ceiling: 'concrete-raw', wood: 'wood-ebony', fabric: 'leather-black', kelvin: 2700, recommendedMaterials: ['Cimento queimado', 'Tijolo aparente', 'Aço', 'Couro'], furniture: ['Estantes de metal', 'Banquetas altas', 'Sofá de couro'], finishes: ['Aparente', 'Fosco', 'Envelhecido'], lighting: ['Pendentes de metal', 'Spots de trilho', 'Lâmpadas aparentes 2700K'] },
  { id: 'escandinavo', name: 'Escandinavo', tagline: 'Claridade, madeira clara e aconchego', palette: ['#f4f4f1', '#e9e5db', '#9aa896', '#8ea3b3', '#d8cab4'], wall: 'paint-white', accent: 'paint-blue', floor: 'wood-oak-light', wetFloor: 'tile-white', ceiling: 'ceiling-plaster', wood: 'wood-oak-light', fabric: 'fabric-linen', kelvin: 3000, recommendedMaterials: ['Carvalho claro', 'Linho', 'Lã', 'Cerâmica'], furniture: ['Poltrona com pés palito', 'Mesa redonda', 'Prateleiras abertas'], finishes: ['Verniz fosco', 'Tintas claras'], lighting: ['Luz quente 3000K', 'Abajures', 'Muita luz natural'] },
  { id: 'japandi', name: 'Japandi', tagline: 'Fusão japonesa e escandinava: calma e natureza', palette: ['#e9e5db', '#d8cab4', '#9aa896', '#6b5c4a', '#2b2b2b'], wall: 'paint-sand', accent: 'paint-sage', floor: 'wood-freijo', wetFloor: 'tile-cement', ceiling: 'ceiling-plaster', wood: 'wood-freijo', fabric: 'fabric-linen', kelvin: 2700, recommendedMaterials: ['Freijó', 'Linho', 'Pedra natural', 'Cerâmica artesanal'], furniture: ['Móveis baixos', 'Cama baixa', 'Mesa de madeira maciça'], finishes: ['Madeira natural', 'Fosco', 'Ripado'], lighting: ['Luz indireta 2700K', 'Luminárias de papel', 'Fitas LED ocultas'] },
  { id: 'classico', name: 'Clássico', tagline: 'Simetria, molduras e tons suaves', palette: ['#ece3d1', '#d9ccb0', '#4e6b58', '#6b4a2b', '#c9a24a'], wall: 'wp-damask-cream', accent: 'wp-damask-green', floor: 'wood-imbuia', wetFloor: 'marble-carrara', ceiling: 'ceiling-recessed', wood: 'wood-imbuia', fabric: 'velvet-green', kelvin: 2700, recommendedMaterials: ['Imbuia', 'Mármore', 'Papel de parede damasco', 'Dourado'], furniture: ['Sofá chesterfield', 'Cristaleira', 'Buffet'], finishes: ['Verniz brilhante', 'Molduras', 'Pátina'], lighting: ['Lustre', 'Arandelas', 'Abajures 2700K'] },
  { id: 'luxuoso', name: 'Luxuoso', tagline: 'Mármore, dourado e veludo', palette: ['#f1efec', '#1b1c1f', '#c9a24a', '#2f4a55', '#cfcdca'], wall: 'paint-offwhite', accent: 'paint-black', floor: 'tile-marble', wetFloor: 'marble-calacatta', ceiling: 'ceiling-recessed', wood: 'wood-walnut', fabric: 'velvet-blue', kelvin: 2700, recommendedMaterials: ['Mármore Calacatta', 'Porcelanato marmorizado', 'Dourado', 'Veludo', 'Quartzo'], furniture: ['Sofá em veludo', 'Mesa com tampo de mármore', 'Espelhos grandes'], finishes: ['Polido', 'Laca brilhante', 'Metais dourados'], lighting: ['Lustre', 'Fitas LED em sanca', 'Arandelas 2700K'] },
  { id: 'rustico', name: 'Rústico', tagline: 'Madeira, pedra e tijolo com calor de casa', palette: ['#d8cab4', '#a2543a', '#6b4a2b', '#4e6b58', '#3c2f27'], wall: 'paint-sand', accent: 'brick-red', floor: 'wood-oak', wetFloor: 'tile-beige', ceiling: 'ceiling-wood', wood: 'wood-oak', fabric: 'leather-brown', kelvin: 2700, recommendedMaterials: ['Madeira de demolição', 'Tijolo', 'Couro', 'Cerâmica'], furniture: ['Mesa maciça', 'Estante aberta', 'Banco de madeira'], finishes: ['Verniz fosco', 'Madeira aparente'], lighting: ['Luz quente 2700K', 'Pendentes de ferro', 'Arandelas'] },
  { id: 'tropical', name: 'Tropical brasileiro', tagline: 'Verdes, madeira e vegetação à vista', palette: ['#f4f4f1', '#3f5b4a', '#9aa896', '#c9a06a', '#b86b4b'], wall: 'paint-offwhite', accent: 'paint-sage', floor: 'wood-freijo', wetFloor: 'tile-cement', ceiling: 'ceiling-wood', wood: 'wood-freijo', fabric: 'velvet-green', kelvin: 3000, recommendedMaterials: ['Freijó', 'Palhinha', 'Cerâmica', 'Linho'], furniture: ['Poltrona de fibra', 'Plantas grandes', 'Sofá claro'], finishes: ['Madeira natural', 'Fosco', 'Ripado'], lighting: ['Luz quente 3000K', 'Pendentes naturais', 'Abajures'] },
]

export const STYLE_BY_ID: Record<string, InteriorStyle> = Object.fromEntries(STYLES.map((s) => [s.id, s]))

export interface StyleOpts {
  walls: boolean
  floors: boolean
  ceilings: boolean
  lights: boolean
  furniture: boolean
  /** ambientes afetados; vazio = todos */
  roomIds: string[]
}

const WET = new Set(['banheiro', 'cozinha', 'lavanderia'])

/** Resumo do que um estilo altera (para a pré-visualização). */
export function styleSummary(doc: ProjectDoc, o: StyleOpts) {
  const rooms = roomsInScope(doc, o)
  return { rooms: rooms.length }
}

function roomsInScope(doc: ProjectDoc, o: StyleOpts): Room[] {
  const all = Object.values(doc.rooms)
  return o.roomIds.length ? all.filter((r) => o.roomIds.includes(r.id)) : all
}

/** Aplica um estilo e devolve o novo projeto (função pura: não mexe na estrutura/geometria). */
export function applyStyleToDoc(doc: ProjectDoc, st: InteriorStyle, o: StyleOpts): ProjectDoc {
  const rooms = roomsInScope(doc, o)
  const polys = rooms.map((r) => ({ r, p: roomPoly(r) }))
  const walls = { ...doc.walls }
  const roomsOut = { ...doc.rooms }
  const items = { ...doc.items }

  if (o.floors || o.ceilings) {
    for (const { r } of polys) {
      roomsOut[r.id] = { ...roomsOut[r.id], ...(o.floors ? { floor: { id: WET.has(r.type) ? st.wetFloor : st.floor } } : {}), ...(o.ceilings ? { ceiling: { id: st.ceiling } } : {}) }
    }
  }

  if (o.walls) {
    for (const { r, p } of polys) {
      // paredes que têm uma face voltada para este ambiente
      const faces: Array<{ id: string; side: 'A' | 'B'; len: number }> = []
      for (const w of Object.values(doc.walls)) {
        const dx = w.b.x - w.a.x
        const dy = w.b.y - w.a.y
        const L = Math.hypot(dx, dy)
        if (L < 0.2) continue
        const mid: Vec2 = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }
        const n = { x: -dy / L, y: dx / L }
        const off = w.thickness / 2 + 0.12
        const a = pointInPoly({ x: mid.x + n.x * off, y: mid.y + n.y * off }, p)
        const b = pointInPoly({ x: mid.x - n.x * off, y: mid.y - n.y * off }, p)
        if (a) faces.push({ id: w.id, side: 'A', len: L })
        else if (b) faces.push({ id: w.id, side: 'B', len: L })
      }
      const longest = [...faces].sort((x, y) => y.len - x.len)[0]
      const accentOk = r.type !== 'banheiro' && r.type !== 'lavanderia' && faces.length >= 3
      for (const f of faces) {
        const mat = { id: accentOk && longest && f.id === longest.id && f.side === longest.side ? st.accent : st.wall }
        const w = walls[f.id]
        walls[f.id] = f.side === 'A' ? { ...w, matA: mat } : { ...w, matB: mat }
      }
    }
  }

  if (o.lights || o.furniture) {
    for (const it of Object.values(doc.items)) {
      if (rooms.length && !polys.some(({ p }) => pointInPoly({ x: it.x, y: it.z }, p))) continue
      const cat = CATALOG_BY_ID[it.catalogId]
      if (o.lights && cat?.light) items[it.id] = { ...items[it.id], lightK: st.kelvin, lightColor: kelvinToHex(st.kelvin) }
      if (o.furniture && cat) {
        const re = (m: { id: string; color?: string }) => {
          const d = MATERIAL_BY_ID[m.id]
          if (!d) return m
          if (d.category === 'Madeira') return { id: st.wood }
          if (d.id.startsWith('fabric') || d.id.startsWith('velvet') || d.id.startsWith('leather')) return { id: st.fabric }
          return m
        }
        items[it.id] = { ...items[it.id], mat: re(it.mat), ...(it.mat2 ? { mat2: re(it.mat2) } : {}) }
      }
    }
  }
  return { ...doc, walls, rooms: roomsOut, items, appliedStyle: st.id }
}
