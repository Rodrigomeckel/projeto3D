// Biblioteca de acabamentos. Madeiras, pisos, tecidos, tijolos e concretos usam fotos reais (PBR, CC0)
// embutidas no programa; mármores, granitos, porcelanatos e papéis de parede são desenhados em alta resolução.

export type TexKind =
  | 'none'
  | 'wood'
  | 'plank'
  | 'marble'
  | 'granite'
  | 'tile'
  | 'concrete'
  | 'burnt'
  | 'brick'
  | 'metal'
  | 'linen'
  | 'leather'
  | 'ripple'
  | 'stripes'
  | 'damask'
  | 'chevron'
  | 'ceiling'
  | 'terrazzo'
  | 'boucle'
  | 'rattan'
  | 'fluted'

export type MatCategory =
  | 'Pintura'
  | 'Madeira'
  | 'Mármore'
  | 'Granito'
  | 'Porcelanato'
  | 'Cimento e concreto'
  | 'Metal'
  | 'Vidro'
  | 'Tecidos'
  | 'Quartzo'
  | 'Papel de parede'
  | 'Forros'
  | 'Texturas diversas'

export interface MaterialDef {
  id: string
  name: string
  category: MatCategory
  color: string
  roughness: number
  metalness: number
  tex: TexKind
  /** tamanho (m) que a textura cobre no mundo (paredes/pisos) */
  tile: number
  /** cores usadas pela textura procedural */
  palette?: string[]
  opacity?: number
  transmissive?: boolean
  /** verniz / camada brilhante (0-1) */
  clearcoat?: number
  /** brilho de tecido (veludo, camurça) */
  sheen?: number
  /** textura fotográfica (src/assets/tex) usada no lugar da desenhada */
  photo?: PhotoSpec
  /** variação para quando o material vai no piso (tábuas em vez de lâmina contínua) */
  floor?: PhotoSpec
}

export interface PhotoSpec {
  set: string
  /** color: usa a foto como é · tint: mantém o veio/trama e aplica a paleta · gray: em cinza, a cor vem do material · relief: só o relevo */
  mode: 'color' | 'tint' | 'gray' | 'relief'
  /** metros cobertos pela foto */
  tile?: number
  /** gira 90° (veio vertical na foto → horizontal na textura) */
  rot?: boolean
  contrast?: number
  /** intensidade do relevo */
  normal?: number
}

const paint = (id: string, name: string, color: string, rough = 0.92): MaterialDef => ({
  id,
  name,
  category: 'Pintura',
  color,
  roughness: rough,
  metalness: 0,
  tex: 'none',
  tile: 1,
})

export const MATERIALS: MaterialDef[] = [
  // Pintura
  paint('paint-white', 'Branco neve', '#f4f4f1'),
  paint('paint-offwhite', 'Off-white', '#e9e5db'),
  paint('paint-lightgrey', 'Cinza claro', '#cdd0d2'),
  paint('paint-graphite', 'Cinza grafite', '#45484d'),
  paint('paint-sand', 'Areia', '#d8cab4'),
  paint('paint-greige', 'Greige', '#bdb3a4'),
  paint('paint-sage', 'Verde sálvia', '#9aa896'),
  paint('paint-petrol', 'Azul petróleo', '#2f4a55'),
  paint('paint-terracotta', 'Terracota', '#b86b4b'),
  paint('paint-black', 'Preto fosco', '#1b1c1f'),
  paint('paint-blue', 'Azul acinzentado', '#8ea3b3'),
  paint('paint-rose', 'Rosa antigo', '#d4b0a6'),
  paint('paint-gloss', 'Laca branca brilhante', '#f7f7f5', 0.18),

  // Madeira
  { id: 'wood-oak-light', name: 'Carvalho claro', category: 'Madeira', color: '#ffffff', roughness: 0.55, metalness: 0, tex: 'wood', tile: 1.2, palette: ['#d4c0a1', '#cab595', '#ddcbae', '#c3ad8c'], photo: { set: 'oak', mode: 'tint', rot: true, tile: 1.0, contrast: 0.075, normal: 0.55 }, floor: { set: 'flooroak', mode: 'tint', tile: 1.7, contrast: 0.11, normal: 0.6 } },
  { id: 'wood-oak', name: 'Carvalho natural', category: 'Madeira', color: '#ffffff', roughness: 0.55, metalness: 0, tex: 'wood', tile: 1.2, palette: ['#b09272', '#a38566', '#bb9e7e', '#98795a'], photo: { set: 'oak', mode: 'tint', rot: true, tile: 1.0, contrast: 0.085, normal: 0.55 }, floor: { set: 'flooroak', mode: 'tint', tile: 1.7, contrast: 0.11, normal: 0.6 } },
  { id: 'wood-walnut', name: 'Nogueira', category: 'Madeira', color: '#ffffff', roughness: 0.5, metalness: 0, tex: 'wood', tile: 1.2, palette: ['#594636', '#4b3b2e', '#665241', '#423328'], photo: { set: 'walnut', mode: 'tint', rot: true, tile: 1.0, contrast: 0.11, normal: 0.55 }, floor: { set: 'flooroak', mode: 'tint', tile: 1.7, contrast: 0.11, normal: 0.6 } },
  { id: 'wood-freijo', name: 'Freijó', category: 'Madeira', color: '#ffffff', roughness: 0.55, metalness: 0, tex: 'wood', tile: 1.2, palette: ['#c0a37c', '#b59872', '#cbb089', '#aa8d68'], photo: { set: 'oak', mode: 'tint', rot: true, tile: 1.0, contrast: 0.095, normal: 0.55 }, floor: { set: 'flooroak', mode: 'tint', tile: 1.7, contrast: 0.11, normal: 0.6 } },
  { id: 'wood-ebony', name: 'Ébano escuro', category: 'Madeira', color: '#ffffff', roughness: 0.45, metalness: 0, tex: 'wood', tile: 1.2, palette: ['#2a211c', '#231b17', '#32271f', '#1d1612'], photo: { set: 'walnut', mode: 'tint', rot: true, tile: 1.0, contrast: 0.12, normal: 0.55 }, floor: { set: 'flooroak', mode: 'tint', tile: 1.7, contrast: 0.11, normal: 0.6 } },
  { id: 'wood-ash', name: 'Freixo acinzentado', category: 'Madeira', color: '#ffffff', roughness: 0.6, metalness: 0, tex: 'wood', tile: 1.2, palette: ['#b9b2a4', '#aea799', '#c5bfb2', '#a39c8f'], photo: { set: 'greyoak', mode: 'tint', tile: 1.0, contrast: 0.075, normal: 0.6 }, floor: { set: 'flooroak', mode: 'tint', tile: 1.7, contrast: 0.11, normal: 0.6 } },

  // Mármore
  { id: 'marble-carrara', name: 'Mármore Carrara', category: 'Mármore', color: '#ffffff', roughness: 0.18, metalness: 0, tex: 'marble', tile: 1.6, palette: ['#f1f1ef', '#9a9ca2', '#c7c8cc'] },
  { id: 'marble-calacatta', name: 'Mármore Calacatta', category: 'Mármore', color: '#ffffff', roughness: 0.16, metalness: 0, tex: 'marble', tile: 1.8, palette: ['#f6f3ee', '#b59a6c', '#8a8680'] },
  { id: 'marble-marquina', name: 'Nero Marquina', category: 'Mármore', color: '#ffffff', roughness: 0.14, metalness: 0, tex: 'marble', tile: 1.6, palette: ['#1a1a1c', '#e8e8e6', '#6b6b6e'] },
  { id: 'marble-travertine', name: 'Travertino', category: 'Mármore', color: '#ffffff', roughness: 0.5, metalness: 0, tex: 'marble', tile: 1.4, palette: ['#d9cdb6', '#bfae92', '#e6dcc8'] },

  // Granito
  { id: 'granite-black', name: 'Granito preto São Gabriel', category: 'Granito', color: '#ffffff', roughness: 0.22, metalness: 0, tex: 'granite', tile: 0.8, palette: ['#141416', '#2a2a2e', '#4a4a50'] },
  { id: 'granite-grey', name: 'Granito cinza Andorinha', category: 'Granito', color: '#ffffff', roughness: 0.3, metalness: 0, tex: 'granite', tile: 0.8, palette: ['#a8a8a6', '#6f6f6e', '#d2d2d0'] },
  { id: 'granite-white', name: 'Granito branco Siena', category: 'Granito', color: '#ffffff', roughness: 0.3, metalness: 0, tex: 'granite', tile: 0.8, palette: ['#e8e6df', '#b9b4a8', '#8d887c'] },

  // Porcelanato
  { id: 'tile-cement', name: 'Porcelanato cimentício 80x80', category: 'Porcelanato', color: '#ffffff', roughness: 0.55, metalness: 0, tex: 'tile', tile: 0.8, palette: ['#a9aaa9', '#9c9d9c', '#b4b5b3'] },
  { id: 'tile-white', name: 'Porcelanato branco polido 80x80', category: 'Porcelanato', color: '#ffffff', roughness: 0.12, metalness: 0, tex: 'tile', tile: 0.8, palette: ['#f3f3f1', '#ebebe8', '#f8f8f6'] },
  { id: 'tile-beige', name: 'Porcelanato bege acetinado 60x60', category: 'Porcelanato', color: '#ffffff', roughness: 0.35, metalness: 0, tex: 'tile', tile: 0.6, palette: ['#d6c9b2', '#cdbfa6', '#ddd1bb'] },
  { id: 'tile-black', name: 'Porcelanato preto fosco 60x60', category: 'Porcelanato', color: '#ffffff', roughness: 0.4, metalness: 0, tex: 'tile', tile: 0.6, palette: ['#242426', '#1e1e20', '#2b2b2e'] },
  { id: 'tile-woodlook', name: 'Porcelanato madeirado', category: 'Porcelanato', color: '#ffffff', roughness: 0.5, metalness: 0, tex: 'plank', tile: 1.2, palette: ['#b9966a', '#a98459', '#c6a47a', '#9f7b50'], photo: { set: 'flooroak', mode: 'tint', tile: 1.7, contrast: 0.11, normal: 0.6 } },
  { id: 'tile-subway', name: 'Revestimento branco 10x30', category: 'Porcelanato', color: '#ffffff', roughness: 0.15, metalness: 0, tex: 'brick', tile: 0.6, palette: ['#f2f2f0', '#e6e6e3', '#fafaf8', '#d9d9d6'] },

  // Cimento e concreto
  { id: 'burnt-cement', name: 'Cimento queimado', category: 'Cimento e concreto', color: '#ffffff', roughness: 0.6, metalness: 0, tex: 'burnt', tile: 2, palette: ['#a5a5a2', '#989895', '#b3b3b0'], photo: { set: 'plaster', mode: 'tint', tile: 2.2, contrast: 0.05, normal: 0.25 } },
  { id: 'concrete-raw', name: 'Concreto aparente', category: 'Cimento e concreto', color: '#ffffff', roughness: 0.85, metalness: 0, tex: 'concrete', tile: 2, palette: ['#9a9a98', '#868684', '#adadab'], photo: { set: 'concrete', mode: 'tint', tile: 2.4, contrast: 0.07, normal: 0.7 } },
  { id: 'concrete-light', name: 'Concreto claro', category: 'Cimento e concreto', color: '#ffffff', roughness: 0.8, metalness: 0, tex: 'concrete', tile: 2, palette: ['#c3c3c0', '#b4b4b1', '#d1d1ce'], photo: { set: 'concrete', mode: 'tint', tile: 2.4, contrast: 0.05, normal: 0.6 } },

  // Metal
  { id: 'metal-inox', name: 'Aço inox escovado', category: 'Metal', color: '#ffffff', roughness: 0.35, metalness: 1, tex: 'metal', tile: 1, palette: ['#c8c9cc', '#b5b6ba', '#dcdde0'] },
  { id: 'metal-black', name: 'Metal preto fosco', category: 'Metal', color: '#222326', roughness: 0.45, metalness: 0.85, tex: 'none', tile: 1 },
  { id: 'metal-brass', name: 'Latão escovado', category: 'Metal', color: '#ffffff', roughness: 0.32, metalness: 1, tex: 'metal', tile: 1, palette: ['#c9a24d', '#b78f3f', '#d8b566'] },
  { id: 'metal-copper', name: 'Cobre', category: 'Metal', color: '#ffffff', roughness: 0.3, metalness: 1, tex: 'metal', tile: 1, palette: ['#b8693f', '#a65a33', '#c97a50'] },

  // Pisos adicionais
  { id: 'tile-marble', name: 'Porcelanato marmorizado polido', category: 'Porcelanato', color: '#ffffff', roughness: 0.1, metalness: 0, tex: 'marble', tile: 0.8, palette: ['#f1efec', '#8b8d92', '#cfcdca'] },
  { id: 'tile-satin', name: 'Porcelanato acetinado cinza', category: 'Porcelanato', color: '#ffffff', roughness: 0.5, metalness: 0, tex: 'tile', tile: 0.6, palette: ['#b9bbbd', '#a9abae', '#c6c8ca'] },
  { id: 'vinyl-oak', name: 'Piso vinílico carvalho', category: 'Madeira', color: '#ffffff', roughness: 0.42, metalness: 0, tex: 'plank', tile: 1.2, palette: ['#c8a273', '#bb9565', '#d3ae80', '#b38b5d'], photo: { set: 'flooroak', mode: 'tint', tile: 1.7, contrast: 0.11, normal: 0.6 } },
  { id: 'vinyl-grey', name: 'Piso vinílico cinza', category: 'Madeira', color: '#ffffff', roughness: 0.42, metalness: 0, tex: 'plank', tile: 1.2, palette: ['#9d9a95', '#8f8c87', '#aaa7a2', '#85827e'], photo: { set: 'flooroak', mode: 'tint', tile: 1.7, contrast: 0.11, normal: 0.6 } },
  { id: 'laminate-walnut', name: 'Piso laminado nogueira', category: 'Madeira', color: '#ffffff', roughness: 0.38, metalness: 0, tex: 'plank', tile: 1.2, palette: ['#6a4630', '#5c3c28', '#755038', '#523523'], photo: { set: 'flooroak', mode: 'tint', tile: 1.7, contrast: 0.11, normal: 0.6 } },
  { id: 'laminate-light', name: 'Piso laminado claro', category: 'Madeira', color: '#ffffff', roughness: 0.38, metalness: 0, tex: 'plank', tile: 1.2, palette: ['#e0c8a4', '#d6bc95', '#e8d2b0', '#cdb189'], photo: { set: 'flooroak', mode: 'tint', tile: 1.7, contrast: 0.11, normal: 0.6 } },
  { id: 'wood-imbuia', name: 'Imbuia', category: 'Madeira', color: '#ffffff', roughness: 0.5, metalness: 0, tex: 'wood', tile: 1.2, palette: ['#6b4a2b', '#5a3d23', '#775333', '#4d341e'], photo: { set: 'walnut', mode: 'tint', rot: true, tile: 1.0, contrast: 0.13, normal: 0.55 }, floor: { set: 'flooroak', mode: 'tint', tile: 1.7, contrast: 0.11, normal: 0.6 } },
  // Bancadas: quartzo e superfícies sólidas
  { id: 'quartz-white', name: 'Quartzo branco', category: 'Quartzo', color: '#ffffff', roughness: 0.18, metalness: 0, tex: 'granite', tile: 0.8, palette: ['#f2f2f0', '#e3e3e0', '#fafaf8', '#d6d6d3'] },
  { id: 'quartz-grey', name: 'Quartzo cinza', category: 'Quartzo', color: '#ffffff', roughness: 0.18, metalness: 0, tex: 'granite', tile: 0.8, palette: ['#8d8f93', '#7c7e82', '#9b9da1', '#6f7175'] },
  { id: 'quartz-black', name: 'Quartzo preto estelar', category: 'Quartzo', color: '#ffffff', roughness: 0.15, metalness: 0, tex: 'granite', tile: 0.8, palette: ['#232326', '#2c2c30', '#3a3a3f', '#1a1a1d'] },
  { id: 'solid-light', name: 'Superfície sólida clara', category: 'Quartzo', color: '#ece8e0', roughness: 0.3, metalness: 0, tex: 'none', tile: 1 },
  { id: 'solid-dark', name: 'Superfície sólida escura', category: 'Quartzo', color: '#2a2b2e', roughness: 0.3, metalness: 0, tex: 'none', tile: 1 },
  // Metais
  { id: 'metal-chrome', name: 'Cromado', category: 'Metal', color: '#ffffff', roughness: 0.08, metalness: 1, tex: 'metal', tile: 1, palette: ['#dfe3e8', '#cfd4da', '#eef1f4'] },
  { id: 'metal-gold', name: 'Dourado', category: 'Metal', color: '#ffffff', roughness: 0.22, metalness: 1, tex: 'metal', tile: 1, palette: ['#d9b45a', '#c9a24a', '#e6c673'] },
  // Papéis de parede
  { id: 'wp-stripes-grey', name: 'Listrado cinza', category: 'Papel de parede', color: '#ffffff', roughness: 0.85, metalness: 0, tex: 'stripes', tile: 0.6, palette: ['#d9dadc', '#c3c5c8', '#eeeeef'] },
  { id: 'wp-stripes-blue', name: 'Listrado azul', category: 'Papel de parede', color: '#ffffff', roughness: 0.85, metalness: 0, tex: 'stripes', tile: 0.6, palette: ['#cbd8e3', '#a9bfd1', '#e9f0f5'] },
  { id: 'wp-damask-cream', name: 'Damasco creme', category: 'Papel de parede', color: '#ffffff', roughness: 0.85, metalness: 0, tex: 'damask', tile: 0.7, palette: ['#ece3d1', '#d9ccb0', '#f6f0e4'] },
  { id: 'wp-damask-green', name: 'Damasco verde', category: 'Papel de parede', color: '#ffffff', roughness: 0.85, metalness: 0, tex: 'damask', tile: 0.7, palette: ['#4e6b58', '#3f5a48', '#6a8873'] },
  { id: 'wp-chevron', name: 'Geométrico chevron', category: 'Papel de parede', color: '#ffffff', roughness: 0.85, metalness: 0, tex: 'chevron', tile: 0.6, palette: ['#e8e3da', '#cfc6b6', '#f5f2ec'] },
  // Forros e tetos
  { id: 'ceiling-plaster', name: 'Gesso liso', category: 'Forros', color: '#f6f5f2', roughness: 0.95, metalness: 0, tex: 'none', tile: 1 },
  { id: 'ceiling-recessed', name: 'Gesso rebaixado (sanca)', category: 'Forros', color: '#ffffff', roughness: 0.9, metalness: 0, tex: 'ceiling', tile: 1.2, palette: ['#f3f2ee', '#dcdad4', '#fbfbf9'] },
  { id: 'ceiling-wood', name: 'Forro de madeira', category: 'Forros', color: '#ffffff', roughness: 0.55, metalness: 0, tex: 'ripple', tile: 0.5, palette: ['#d0a470', '#9a7448', '#dcb482'] },
  { id: 'ceiling-decor', name: 'Forro decorativo PVC', category: 'Forros', color: '#ffffff', roughness: 0.6, metalness: 0, tex: 'stripes', tile: 0.4, palette: ['#f0efec', '#dcdbd7', '#fbfaf8'] },

  // V4 — materiais PBR adicionais
  { id: 'wood-aged', name: 'Madeira envelhecida', category: 'Madeira', color: '#ffffff', roughness: 0.78, metalness: 0, tex: 'plank', tile: 1.2, palette: ['#8a7a68', '#7a6a58', '#9a8a76', '#6a5a4a'], photo: { set: 'floorwalnut', mode: 'color', tile: 1.6, normal: 0.8 } },
  { id: 'stone-natural', name: 'Pedra natural', category: 'Granito', color: '#ffffff', roughness: 0.8, metalness: 0, tex: 'granite', tile: 0.8, palette: ['#a39a8c', '#8f8678', '#b6ad9f', '#6f685d'] },
  { id: 'metal-black', name: 'Metal preto fosco', category: 'Metal', color: '#1b1c1f', roughness: 0.55, metalness: 0.9, tex: 'none', tile: 1 },
  { id: 'steel-brushed', name: 'Aço escovado', category: 'Metal', color: '#c4c7cc', roughness: 0.38, metalness: 1, tex: 'none', tile: 1 },
  { id: 'glass-reflective', name: 'Vidro refletivo', category: 'Vidro', color: '#a9bccb', roughness: 0.02, metalness: 0.55, tex: 'none', tile: 1, opacity: 0.45, transmissive: true },
  { id: 'fabric-cotton', name: 'Algodão', category: 'Tecidos', color: '#efeae0', roughness: 1, metalness: 0, tex: 'linen', tile: 0.35, palette: ['#ffffff', '#ebe6db', '#f4f0e8'], sheen: 0.2, photo: { set: 'linen', mode: 'gray', tile: 0.35, contrast: 0.07, normal: 0.8 } },
  { id: 'suede-taupe', name: 'Suede (camurça)', category: 'Tecidos', color: '#8e7a68', roughness: 1, metalness: 0, tex: 'linen', tile: 0.3, palette: ['#ffffff', '#f2ece6'], sheen: 0.55, photo: { set: 'velvet', mode: 'gray', tile: 0.4, contrast: 0.07, normal: 0.6 } },
  { id: 'velvet-wine', name: 'Veludo vinho', category: 'Tecidos', color: '#5a2535', roughness: 1, metalness: 0, tex: 'linen', tile: 0.4, palette: ['#ffffff', '#f1e6ea'], sheen: 1, photo: { set: 'velvet', mode: 'gray', tile: 0.45, contrast: 0.075, normal: 0.5 } },
  { id: 'tile-polished', name: 'Porcelanato polido', category: 'Porcelanato', color: '#ffffff', roughness: 0.08, metalness: 0, tex: 'tile', tile: 0.8, palette: ['#ecebe8', '#d6d4d0'], clearcoat: 0.8 },
  // Vidro
  { id: 'glass-clear', name: 'Vidro incolor', category: 'Vidro', color: '#dff2f6', roughness: 0.04, metalness: 0, tex: 'none', tile: 1, opacity: 0.22, transmissive: true },
  { id: 'glass-smoke', name: 'Vidro fumê', category: 'Vidro', color: '#4b5258', roughness: 0.05, metalness: 0, tex: 'none', tile: 1, opacity: 0.45, transmissive: true },
  { id: 'glass-frosted', name: 'Vidro fosco', category: 'Vidro', color: '#e9f1f3', roughness: 0.6, metalness: 0, tex: 'none', tile: 1, opacity: 0.6, transmissive: true },

  // Texturas diversas
  { id: 'brick-white', name: 'Tijolinho branco', category: 'Texturas diversas', color: '#ffffff', roughness: 0.8, metalness: 0, tex: 'brick', tile: 0.5, palette: ['#ecebe6', '#dedcd4', '#f4f3ef', '#cfccc2'], photo: { set: 'brickwhite', mode: 'color', tile: 1.1, normal: 1 } },
  { id: 'brick-red', name: 'Tijolo aparente', category: 'Texturas diversas', color: '#ffffff', roughness: 0.9, metalness: 0, tex: 'brick', tile: 0.5, palette: ['#a2543a', '#93492f', '#b0624a', '#82402a'], photo: { set: 'brickred', mode: 'color', tile: 1.25, normal: 1 } },
  { id: 'fabric-linen', name: 'Linho', category: 'Tecidos', color: '#d8d1c3', roughness: 1, metalness: 0, tex: 'linen', tile: 0.4, palette: ['#ffffff', '#e6e6e6', '#f2f2f2'], photo: { set: 'linen', mode: 'gray', tile: 0.35, contrast: 0.07, normal: 0.8 } },
  { id: 'fabric-grey', name: 'Tecido cinza', category: 'Tecidos', color: '#8b8d90', roughness: 1, metalness: 0, tex: 'linen', tile: 0.4, palette: ['#ffffff', '#e6e6e6', '#f2f2f2'], photo: { set: 'linen', mode: 'gray', tile: 0.35, contrast: 0.07, normal: 0.8 } },
  { id: 'leather-brown', name: 'Couro caramelo', category: 'Tecidos', color: '#9a6a42', roughness: 0.55, metalness: 0, tex: 'leather', tile: 0.4, palette: ['#ffffff', '#e2e2e2', '#f0f0f0'], photo: { set: 'leather', mode: 'gray', tile: 0.45, contrast: 0.06, normal: 0.7 } },
  { id: 'leather-black', name: 'Couro preto', category: 'Tecidos', color: '#26262a', roughness: 0.5, metalness: 0, tex: 'leather', tile: 0.4, palette: ['#ffffff', '#e2e2e2', '#f0f0f0'], photo: { set: 'leather', mode: 'gray', tile: 0.45, contrast: 0.06, normal: 0.7 } },
  { id: 'ripple-oak', name: 'Ripado de madeira', category: 'Texturas diversas', color: '#ffffff', roughness: 0.6, metalness: 0, tex: 'ripple', tile: 0.4, palette: ['#c9a06a', '#8a6a42', '#d6b07c'] },
  { id: 'velvet-green', name: 'Veludo verde', category: 'Tecidos', color: '#3f5b4a', roughness: 1, metalness: 0, tex: 'linen', sheen: 1, tile: 0.4, palette: ['#ffffff', '#ececec', '#f6f6f6'], photo: { set: 'velvet', mode: 'gray', tile: 0.45, contrast: 0.075, normal: 0.5 } },
  { id: 'velvet-blue', name: 'Veludo azul', category: 'Tecidos', color: '#2f4766', roughness: 1, metalness: 0, tex: 'linen', sheen: 1, tile: 0.4, palette: ['#ffffff', '#ececec', '#f6f6f6'], photo: { set: 'velvet', mode: 'gray', tile: 0.45, contrast: 0.075, normal: 0.5 } },
  // ---- V6: acabamentos para a marcenaria e móveis de alta qualidade ----
  { id: 'marble-statuario', name: 'Mármore Statuário', category: 'Mármore', color: '#ffffff', roughness: 0.14, metalness: 0, tex: 'marble', tile: 2.0, palette: ['#f4f4f3', '#7d8087', '#b9bcc2'] },
  { id: 'marble-emperador', name: 'Mármore Emperador', category: 'Mármore', color: '#ffffff', roughness: 0.16, metalness: 0, tex: 'marble', tile: 1.8, palette: ['#5a3b29', '#e6d6bd', '#8a6446'] },
  { id: 'marble-verde-alpi', name: 'Mármore Verde Alpi', category: 'Mármore', color: '#ffffff', roughness: 0.14, metalness: 0, tex: 'marble', tile: 1.8, palette: ['#1f3a2f', '#d9e4dc', '#4a6b5a'] },
  { id: 'marble-rosa', name: 'Mármore Rosa Portogallo', category: 'Mármore', color: '#ffffff', roughness: 0.16, metalness: 0, tex: 'marble', tile: 1.8, palette: ['#e2c3b9', '#f6ebe5', '#b78d80'] },
  { id: 'quartzite-taj', name: 'Quartzito Taj Mahal', category: 'Quartzo', color: '#ffffff', roughness: 0.2, metalness: 0, tex: 'marble', tile: 2.2, palette: ['#ece3d0', '#c8b48a', '#d9ccb0'] },
  { id: 'terrazzo-light', name: 'Terrazzo claro', category: 'Texturas diversas', color: '#ffffff', roughness: 0.3, metalness: 0, tex: 'terrazzo', tile: 0.9, palette: ['#e7e1d6', '#a79a8a', '#c9704a', '#5f6b5a', '#2d2d2f', '#d9b86a'] },
  { id: 'terrazzo-dark', name: 'Terrazzo grafite', category: 'Texturas diversas', color: '#ffffff', roughness: 0.3, metalness: 0, tex: 'terrazzo', tile: 0.9, palette: ['#3a3b3f', '#e8e4dc', '#b58a5e', '#8c9487', '#6a6c72'] },
  { id: 'boucle-cream', name: 'Bouclé creme', category: 'Tecidos', color: '#ffffff', roughness: 1, metalness: 0, tex: 'boucle', tile: 0.28, palette: ['#e8e1d3'], sheen: 0.4, photo: { set: 'boucle', mode: 'relief', tile: 0.3, normal: 1.3 } },
  { id: 'boucle-grey', name: 'Bouclé cinza', category: 'Tecidos', color: '#ffffff', roughness: 1, metalness: 0, tex: 'boucle', tile: 0.28, palette: ['#a6a49f'], sheen: 0.4, photo: { set: 'boucle', mode: 'relief', tile: 0.3, normal: 1.3 } },
  { id: 'boucle-terracotta', name: 'Bouclé terracota', category: 'Tecidos', color: '#ffffff', roughness: 1, metalness: 0, tex: 'boucle', tile: 0.28, palette: ['#b9694a'], sheen: 0.4, photo: { set: 'boucle', mode: 'relief', tile: 0.3, normal: 1.3 } },
  { id: 'velvet-mustard', name: 'Veludo mostarda', category: 'Tecidos', color: '#b98a2e', roughness: 1, metalness: 0, tex: 'linen', tile: 0.4, palette: ['#ffffff', '#ececec', '#f6f6f6'], sheen: 1, photo: { set: 'velvet', mode: 'gray', tile: 0.45, contrast: 0.075, normal: 0.5 } },
  { id: 'velvet-rose', name: 'Veludo rosé', category: 'Tecidos', color: '#c99a9a', roughness: 1, metalness: 0, tex: 'linen', tile: 0.4, palette: ['#ffffff', '#ececec', '#f6f6f6'], sheen: 1, photo: { set: 'velvet', mode: 'gray', tile: 0.45, contrast: 0.075, normal: 0.5 } },
  { id: 'velvet-grey', name: 'Veludo cinza', category: 'Tecidos', color: '#6d7077', roughness: 1, metalness: 0, tex: 'linen', tile: 0.4, palette: ['#ffffff', '#ececec', '#f6f6f6'], sheen: 1, photo: { set: 'velvet', mode: 'gray', tile: 0.45, contrast: 0.075, normal: 0.5 } },
  { id: 'leather-cognac', name: 'Couro cognac', category: 'Tecidos', color: '#7d4a28', roughness: 0.5, metalness: 0, tex: 'leather', tile: 0.4, palette: ['#ffffff', '#e2e2e2', '#f0f0f0'], photo: { set: 'leather', mode: 'gray', tile: 0.45, contrast: 0.06, normal: 0.7 } },
  { id: 'leather-offwhite', name: 'Couro off-white', category: 'Tecidos', color: '#dcd6ca', roughness: 0.5, metalness: 0, tex: 'leather', tile: 0.4, palette: ['#ffffff', '#e8e8e8', '#f4f4f4'], photo: { set: 'leather', mode: 'gray', tile: 0.45, contrast: 0.06, normal: 0.7 } },
  { id: 'rattan-natural', name: 'Palha natural', category: 'Texturas diversas', color: '#ffffff', roughness: 0.7, metalness: 0, tex: 'rattan', tile: 0.32, palette: ['#d6b98a', '#6d5230', '#b8995f'] },
  { id: 'rattan-black', name: 'Palha preta', category: 'Texturas diversas', color: '#ffffff', roughness: 0.7, metalness: 0, tex: 'rattan', tile: 0.32, palette: ['#3a342f', '#0f0d0c', '#2a2522'] },
  { id: 'fluted-walnut', name: 'Canelado nogueira', category: 'Texturas diversas', color: '#ffffff', roughness: 0.5, metalness: 0, tex: 'fluted', tile: 0.4, palette: ['#64503f', '#3a2e24', '#806753'] },
  { id: 'fluted-oak', name: 'Canelado carvalho', category: 'Texturas diversas', color: '#ffffff', roughness: 0.5, metalness: 0, tex: 'fluted', tile: 0.4, palette: ['#c79d68', '#8e6a3f', '#dcb985'] },
  { id: 'fluted-white', name: 'Canelado branco', category: 'Texturas diversas', color: '#ffffff', roughness: 0.55, metalness: 0, tex: 'fluted', tile: 0.4, palette: ['#ece9e2', '#bdb9b0', '#faf8f4'] },
  { id: 'fluted-green', name: 'Canelado verde', category: 'Texturas diversas', color: '#ffffff', roughness: 0.55, metalness: 0, tex: 'fluted', tile: 0.4, palette: ['#4b6455', '#2a3a30', '#65806f'] },
  { id: 'wood-cumaru', name: 'Cumaru', category: 'Madeira', color: '#ffffff', roughness: 0.5, metalness: 0, tex: 'wood', tile: 1.2, palette: ['#8a5a36', '#7a4c2c', '#97653d', '#6d4426'], photo: { set: 'walnut', mode: 'tint', rot: true, tile: 1.0, contrast: 0.1, normal: 0.55 }, floor: { set: 'flooroak', mode: 'tint', tile: 1.7, contrast: 0.11, normal: 0.6 } },
  { id: 'wood-carbon', name: 'Madeira carbonizada', category: 'Madeira', color: '#ffffff', roughness: 0.6, metalness: 0, tex: 'wood', tile: 1.2, palette: ['#3d3935', '#32302d', '#47433e', '#2b2927'], photo: { set: 'oak', mode: 'tint', rot: true, tile: 1.0, contrast: 0.13, normal: 0.55 }, floor: { set: 'flooroak', mode: 'tint', tile: 1.7, contrast: 0.11, normal: 0.6 } },
  { id: 'wood-teca', name: 'Teca dourada', category: 'Madeira', color: '#ffffff', roughness: 0.5, metalness: 0, tex: 'wood', tile: 1.2, palette: ['#b88a4a', '#a97d41', '#c4975a', '#9c7238'], photo: { set: 'oak', mode: 'tint', rot: true, tile: 1.0, contrast: 0.11, normal: 0.55 }, floor: { set: 'flooroak', mode: 'tint', tile: 1.7, contrast: 0.11, normal: 0.6 } },
  { id: 'granite-ubatuba', name: 'Granito Verde Ubatuba', category: 'Granito', color: '#ffffff', roughness: 0.22, metalness: 0, tex: 'granite', tile: 0.8, palette: ['#0f1a16', '#1f332b', '#3b5a4b'] },
  { id: 'granite-amarelo', name: 'Granito Amarelo Ornamental', category: 'Granito', color: '#ffffff', roughness: 0.3, metalness: 0, tex: 'granite', tile: 0.8, palette: ['#d8c28f', '#8a6a3b', '#efe0b8', '#4a3a28'] },
  { id: 'quartz-cream', name: 'Quartzo creme', category: 'Quartzo', color: '#ffffff', roughness: 0.18, metalness: 0, tex: 'granite', tile: 1.2, palette: ['#e9e3d6', '#dcd5c5', '#f4efe4'] },
  paint('paint-forest', 'Verde floresta', '#2f4a3c'),
  paint('paint-navy', 'Azul marinho', '#2b3f63'),
  paint('paint-mustard', 'Mostarda', '#c79a3a'),
  paint('paint-blush', 'Blush', '#e6cfc7'),
  paint('lacquer-black', 'Laca preta brilhante', '#16171a', 0.16),
  paint('lacquer-navy', 'Laca azul marinho', '#2a4068', 0.18),
  paint('lacquer-green', 'Laca verde musgo', '#394a3a', 0.18),
  paint('fenix-grey', 'Laminado Fenix cinza', '#6b6d70', 0.75),
  { id: 'metal-nickel', name: 'Níquel acetinado', category: 'Metal', color: '#ffffff', roughness: 0.3, metalness: 1, tex: 'metal', tile: 1, palette: ['#b9bcc0', '#a8abb0', '#cdd0d4'] },
  { id: 'metal-graphite', name: 'Metal grafite', category: 'Metal', color: '#ffffff', roughness: 0.35, metalness: 1, tex: 'metal', tile: 1, palette: ['#5b5e63', '#4c4f54', '#6b6e74'] },
  // ---- V7: acabamentos fotográficos ----
  { id: 'floor-herringbone', name: 'Piso espinha de peixe carvalho', category: 'Madeira', color: '#ffffff', roughness: 0.45, metalness: 0, tex: 'plank', tile: 1.5, palette: ['#a57c52'], photo: { set: 'herringbone', mode: 'color', tile: 1.5, normal: 0.7 } },
  { id: 'floor-herringbone-dark', name: 'Piso espinha de peixe nogueira', category: 'Madeira', color: '#ffffff', roughness: 0.42, metalness: 0, tex: 'plank', tile: 1.5, palette: ['#6a4833'], photo: { set: 'herringbone', mode: 'tint', tile: 1.5, contrast: 0.12, normal: 0.7 } },
  { id: 'stone-limestone', name: 'Pedra calcária em placas', category: 'Texturas diversas', color: '#ffffff', roughness: 0.6, metalness: 0, tex: 'tile', tile: 1.3, palette: ['#c9b595'], photo: { set: 'limestone', mode: 'color', tile: 1.3, normal: 0.8 } },
  { id: 'carpet-cream', name: 'Tapete de lã cru', category: 'Tecidos', color: '#d9d0c0', roughness: 1, metalness: 0, tex: 'linen', tile: 0.7, photo: { set: 'carpet', mode: 'gray', tile: 0.7, contrast: 0.11, normal: 1.2 }, sheen: 0.35 },
  { id: 'carpet-grey', name: 'Tapete de lã cinza', category: 'Tecidos', color: '#8f8c87', roughness: 1, metalness: 0, tex: 'linen', tile: 0.7, photo: { set: 'carpet', mode: 'gray', tile: 0.7, contrast: 0.11, normal: 1.2 }, sheen: 0.35 },
  { id: 'carpet-graphite', name: 'Tapete de lã grafite', category: 'Tecidos', color: '#4a4b4f', roughness: 1, metalness: 0, tex: 'linen', tile: 0.7, photo: { set: 'carpet', mode: 'gray', tile: 0.7, contrast: 0.12, normal: 1.2 }, sheen: 0.35 },
  { id: 'carpet-terracotta', name: 'Tapete de lã terracota', category: 'Tecidos', color: '#a9624a', roughness: 1, metalness: 0, tex: 'linen', tile: 0.7, photo: { set: 'carpet', mode: 'gray', tile: 0.7, contrast: 0.11, normal: 1.2 }, sheen: 0.35 },
]

export const MATERIAL_BY_ID: Record<string, MaterialDef> = Object.fromEntries(MATERIALS.map((m) => [m.id, m]))

export const MATERIAL_CATEGORIES: MatCategory[] = [
  'Pintura',
  'Madeira',
  'Mármore',
  'Granito',
  'Porcelanato',
  'Cimento e concreto',
  'Metal',
  'Vidro',
  'Tecidos',
  'Quartzo',
  'Papel de parede',
  'Forros',
  'Texturas diversas',
]

export function getMaterialDef(id: string): MaterialDef {
  return MATERIAL_BY_ID[id] ?? MATERIAL_BY_ID['paint-white']
}

/** cor usada em miniaturas e na planta 2D */
export function swatchColor(id: string, override?: string): string {
  if (override) return override
  const m = getMaterialDef(id)
  if (m.palette && m.color.toLowerCase() === '#ffffff') return m.palette[0]
  return m.color
}
