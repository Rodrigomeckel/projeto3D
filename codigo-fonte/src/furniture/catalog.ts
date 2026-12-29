// Catálogo de móveis e objetos. Para adicionar um novo modelo: inclua uma entrada aqui
// (modelo paramétrico via `model`, ou arquivo GLB/GLTF via `glb`).

export type CatCategory = 'planejados' | 'sala' | 'quarto' | 'cozinha' | 'banheiro' | 'lavanderia' | 'iluminacao' | 'decoracao'

export interface LightSpec {
  type: 'point' | 'spot'
  color: string
  intensity: number
  distance: number
  /** altura (m) da luz em relação à base do objeto */
  y: number
}

export interface CatalogItem {
  id: string
  name: string
  category: CatCategory
  sub: string
  /** chave em BUILDERS (modelo paramétrico) */
  model: string
  /** URL de um modelo GLB/GLTF (tem prioridade sobre `model`) */
  glb?: string
  w: number
  h: number
  d: number
  elev?: number
  mat: string
  mat2?: string
  opts?: Record<string, number | string | boolean>
  light?: LightSpec
  /** não "gruda" nas paredes (tapetes etc.) */
  free?: boolean
  /** encosta a parte de trás na parede ao arrastar */
  wallBack?: boolean
  /** móvel em L: lado da perna lateral (o ímã encaixa no canto das paredes) */
  corner?: 'left' | 'right'
  /** modelo de alta qualidade (geometria suave, mais polígonos) */
  hq?: boolean
}

import { HQ_CATALOG } from './hq/catalog'

const warm = '#ffd9a0'

export const CATALOG: CatalogItem[] = [
  // ---------- SALA ----------
  { id: 'sofa-2', name: 'Sofá 2 lugares', category: 'sala', sub: 'Sofás', model: 'sofa', w: 1.6, h: 0.85, d: 0.92, mat: 'fabric-grey', mat2: 'fabric-linen', opts: { seats: 2 }, wallBack: true },
  { id: 'sofa-3', name: 'Sofá 3 lugares', category: 'sala', sub: 'Sofás', model: 'sofa', w: 2.2, h: 0.85, d: 0.95, mat: 'fabric-linen', mat2: 'velvet-blue', opts: { seats: 3 }, wallBack: true },
  { id: 'sofa-l', name: 'Sofá com chaise', category: 'sala', sub: 'Sofás', model: 'sofaL', w: 2.7, h: 0.85, d: 1.6, mat: 'fabric-grey', mat2: 'fabric-linen', wallBack: true },
  { id: 'poltrona', name: 'Poltrona', category: 'sala', sub: 'Poltronas', model: 'armchair', w: 0.8, h: 0.82, d: 0.82, mat: 'leather-brown', mat2: 'fabric-linen' },
  { id: 'poltrona-verde', name: 'Poltrona veludo', category: 'sala', sub: 'Poltronas', model: 'armchair', w: 0.75, h: 0.8, d: 0.78, mat: 'velvet-green', mat2: 'fabric-linen' },
  { id: 'rack-18', name: 'Rack 1,80 m', category: 'sala', sub: 'Racks', model: 'rack', w: 1.8, h: 0.5, d: 0.4, mat: 'wood-oak', mat2: 'paint-white', wallBack: true },
  { id: 'rack-susp', name: 'Rack suspenso 2,20 m', category: 'sala', sub: 'Racks', model: 'rack', w: 2.2, h: 0.36, d: 0.38, elev: 0.3, mat: 'wood-walnut', mat2: 'paint-black', opts: { susp: true }, wallBack: true },
  { id: 'tv-55', name: 'TV 55" (com pé)', category: 'sala', sub: 'Televisores', model: 'tv', w: 1.23, h: 0.75, d: 0.1, elev: 0.5, mat: 'paint-black', wallBack: true },
  { id: 'tv-65', name: 'TV 65" (parede)', category: 'sala', sub: 'Televisores', model: 'tv', w: 1.45, h: 0.84, d: 0.1, elev: 0.9, mat: 'paint-black', opts: { stand: false }, wallBack: true },
  { id: 'cafe-redonda', name: 'Mesa de centro redonda', category: 'sala', sub: 'Mesas de centro', model: 'coffeeRound', w: 0.9, h: 0.38, d: 0.9, mat: 'marble-carrara' },
  { id: 'cafe-retangular', name: 'Mesa de centro retangular', category: 'sala', sub: 'Mesas de centro', model: 'coffeeRect', w: 1.1, h: 0.38, d: 0.6, mat: 'wood-walnut', mat2: 'paint-black' },
  { id: 'estante-aberta', name: 'Estante aberta', category: 'sala', sub: 'Estantes', model: 'shelf', w: 0.9, h: 1.9, d: 0.35, mat: 'wood-oak', mat2: 'paint-offwhite', opts: { rows: 5 }, wallBack: true },
  { id: 'estante-larga', name: 'Estante baixa larga', category: 'sala', sub: 'Estantes', model: 'shelf', w: 1.8, h: 1.0, d: 0.35, mat: 'paint-white', mat2: 'wood-oak', opts: { rows: 3 }, wallBack: true },
  { id: 'painel-ripado', name: 'Painel de TV ripado', category: 'sala', sub: 'Painéis de TV', model: 'tvPanel', w: 2.6, h: 2.6, d: 0.3, mat: 'wood-walnut', mat2: 'wood-walnut', opts: { slats: true }, wallBack: true },
  { id: 'painel-simples', name: 'Painel de TV liso', category: 'sala', sub: 'Painéis de TV', model: 'tvPanel', w: 2.2, h: 1.6, d: 0.3, mat: 'paint-greige', mat2: 'wood-oak', wallBack: true },
  { id: 'mesa-jantar-4', name: 'Mesa de jantar 4 lugares', category: 'sala', sub: 'Jantar', model: 'diningTable', w: 1.4, h: 0.75, d: 0.85, mat: 'wood-oak' },
  { id: 'mesa-jantar-6', name: 'Mesa de jantar 6 lugares', category: 'sala', sub: 'Jantar', model: 'diningTable', w: 1.9, h: 0.75, d: 0.95, mat: 'marble-calacatta', mat2: 'metal-black' },
  { id: 'mesa-redonda', name: 'Mesa de jantar redonda', category: 'sala', sub: 'Jantar', model: 'diningTable', w: 1.2, h: 0.75, d: 1.2, mat: 'wood-oak', opts: { round: true } },
  { id: 'cadeira', name: 'Cadeira', category: 'sala', sub: 'Jantar', model: 'chair', w: 0.45, h: 0.9, d: 0.5, mat: 'fabric-grey' },
  { id: 'aparador', name: 'Aparador', category: 'sala', sub: 'Jantar', model: 'dresser', w: 1.6, h: 0.82, d: 0.4, mat: 'wood-walnut', opts: { rows: 2 }, wallBack: true },

  // ---------- QUARTO ----------
  { id: 'cama-solteiro', name: 'Cama solteiro', category: 'quarto', sub: 'Camas', model: 'bed', w: 0.95, h: 0.95, d: 2.0, mat: 'fabric-grey', mat2: 'fabric-linen', wallBack: true },
  { id: 'cama-casal', name: 'Cama casal', category: 'quarto', sub: 'Camas', model: 'bed', w: 1.5, h: 1.0, d: 2.1, mat: 'fabric-linen', mat2: 'fabric-grey', wallBack: true },
  { id: 'cama-queen', name: 'Cama queen', category: 'quarto', sub: 'Camas', model: 'bed', w: 1.7, h: 1.05, d: 2.1, mat: 'velvet-blue', mat2: 'fabric-linen', wallBack: true },
  { id: 'cama-king', name: 'Cama king', category: 'quarto', sub: 'Camas', model: 'bed', w: 2.0, h: 1.05, d: 2.15, mat: 'fabric-grey', mat2: 'paint-offwhite', wallBack: true },
  { id: 'guarda-roupa-2', name: 'Guarda-roupa 2 portas', category: 'quarto', sub: 'Guarda-roupas', model: 'wardrobe', w: 1.0, h: 2.4, d: 0.6, mat: 'paint-offwhite', wallBack: true },
  { id: 'guarda-roupa-4', name: 'Guarda-roupa 4 portas', category: 'quarto', sub: 'Guarda-roupas', model: 'wardrobe', w: 2.0, h: 2.5, d: 0.6, mat: 'wood-freijo', wallBack: true },
  { id: 'guarda-roupa-6', name: 'Guarda-roupa 6 portas', category: 'quarto', sub: 'Guarda-roupas', model: 'wardrobe', w: 3.0, h: 2.6, d: 0.6, mat: 'paint-greige', wallBack: true },
  { id: 'criado-mudo', name: 'Criado-mudo', category: 'quarto', sub: 'Criados-mudos', model: 'nightstand', w: 0.45, h: 0.5, d: 0.4, mat: 'wood-oak', wallBack: true },
  { id: 'comoda', name: 'Cômoda 3 gavetas', category: 'quarto', sub: 'Cômodas', model: 'dresser', w: 1.2, h: 0.9, d: 0.45, mat: 'wood-oak-light', opts: { rows: 3 }, wallBack: true },
  { id: 'sapateira', name: 'Cômoda alta 4 gavetas', category: 'quarto', sub: 'Cômodas', model: 'dresser', w: 0.8, h: 1.2, d: 0.45, mat: 'paint-white', opts: { rows: 4 }, wallBack: true },
  { id: 'escrivaninha', name: 'Escrivaninha', category: 'quarto', sub: 'Escrivaninhas', model: 'desk', w: 1.4, h: 0.75, d: 0.65, mat: 'wood-oak-light', wallBack: true },
  { id: 'cadeira-escritorio', name: 'Cadeira de escritório', category: 'quarto', sub: 'Escrivaninhas', model: 'officeChair', w: 0.6, h: 0.95, d: 0.6, mat: 'fabric-grey' },
  { id: 'espelho-chao', name: 'Espelho de chão', category: 'quarto', sub: 'Espelhos', model: 'mirrorFloor', w: 0.6, h: 1.7, d: 0.04, mat: 'wood-walnut', wallBack: true },
  { id: 'espelho-redondo', name: 'Espelho redondo', category: 'quarto', sub: 'Espelhos', model: 'mirrorRound', w: 0.7, h: 0.7, d: 0.04, elev: 1.1, mat: 'wood-walnut', wallBack: true },

  // ---------- COZINHA ----------
  { id: 'geladeira', name: 'Geladeira', category: 'cozinha', sub: 'Eletrodomésticos', model: 'fridge', w: 0.7, h: 1.8, d: 0.75, mat: 'metal-inox', wallBack: true },
  { id: 'geladeira-duplex', name: 'Geladeira side by side', category: 'cozinha', sub: 'Eletrodomésticos', model: 'fridge', w: 0.92, h: 1.85, d: 0.76, mat: 'metal-inox', opts: { duplex: true }, wallBack: true },
  { id: 'fogao', name: 'Fogão 4 bocas', category: 'cozinha', sub: 'Eletrodomésticos', model: 'stove', w: 0.6, h: 0.9, d: 0.6, mat: 'metal-inox', wallBack: true },
  { id: 'cooktop', name: 'Cooktop', category: 'cozinha', sub: 'Eletrodomésticos', model: 'cooktop', w: 0.6, h: 0.05, d: 0.5, elev: 0.9, mat: 'paint-black', free: true },
  { id: 'forno', name: 'Forno embutido', category: 'cozinha', sub: 'Eletrodomésticos', model: 'oven', w: 0.6, h: 0.6, d: 0.55, elev: 0.6, mat: 'metal-inox', wallBack: true },
  { id: 'microondas', name: 'Micro-ondas', category: 'cozinha', sub: 'Eletrodomésticos', model: 'microwave', w: 0.5, h: 0.3, d: 0.4, elev: 0.94, mat: 'metal-inox', free: true },
  { id: 'coifa', name: 'Coifa', category: 'cozinha', sub: 'Eletrodomésticos', model: 'hood', w: 0.6, h: 0.6, d: 0.5, elev: 1.7, mat: 'metal-inox', wallBack: true },
  { id: 'lavadora', name: 'Máquina de lavar', category: 'cozinha', sub: 'Eletrodomésticos', model: 'washer', w: 0.6, h: 0.85, d: 0.65, mat: 'paint-white', wallBack: true },
  { id: 'armario-base', name: 'Armário baixo 60 cm', category: 'cozinha', sub: 'Armários', model: 'cabBase', w: 0.6, h: 0.9, d: 0.6, mat: 'paint-offwhite', mat2: 'granite-black', wallBack: true },
  { id: 'armario-gavetas', name: 'Gaveteiro 60 cm', category: 'cozinha', sub: 'Armários', model: 'cabBase', w: 0.6, h: 0.9, d: 0.6, mat: 'paint-graphite', mat2: 'granite-black', opts: { drawers: true }, wallBack: true },
  { id: 'armario-aereo', name: 'Armário aéreo 80 cm', category: 'cozinha', sub: 'Armários', model: 'cabUpper', w: 0.8, h: 0.7, d: 0.35, elev: 1.5, mat: 'paint-offwhite', wallBack: true },
  { id: 'bancada', name: 'Bancada com armários', category: 'cozinha', sub: 'Bancadas', model: 'counter', w: 2.0, h: 0.9, d: 0.6, mat: 'paint-graphite', mat2: 'granite-grey', wallBack: true },
  { id: 'pia', name: 'Pia com cuba', category: 'cozinha', sub: 'Pia', model: 'sink', w: 1.4, h: 0.9, d: 0.6, mat: 'paint-offwhite', mat2: 'granite-white', wallBack: true },
  { id: 'ilha', name: 'Ilha gourmet', category: 'cozinha', sub: 'Ilha', model: 'island', w: 2.0, h: 0.92, d: 1.0, mat: 'wood-walnut', mat2: 'marble-carrara' },
  { id: 'banqueta', name: 'Banqueta alta', category: 'cozinha', sub: 'Ilha', model: 'stool', w: 0.38, h: 0.68, d: 0.38, mat: 'leather-black' },

  // ---------- BANHEIRO ----------
  { id: 'vaso', name: 'Vaso sanitário', category: 'banheiro', sub: 'Louças', model: 'toilet', w: 0.38, h: 0.78, d: 0.68, mat: 'paint-white', wallBack: true },
  { id: 'chuveiro', name: 'Chuveiro', category: 'banheiro', sub: 'Chuveiro e box', model: 'showerHead', w: 0.2, h: 0.35, d: 0.25, elev: 2.0, mat: 'metal-inox', wallBack: true },
  { id: 'box', name: 'Box de vidro 90x90', category: 'banheiro', sub: 'Chuveiro e box', model: 'showerBox', w: 0.9, h: 2.0, d: 0.9, mat: 'paint-white' },
  { id: 'cuba', name: 'Cuba de apoio', category: 'banheiro', sub: 'Louças', model: 'vessel', w: 0.46, h: 0.15, d: 0.38, elev: 0.9, mat: 'paint-white', free: true },
  { id: 'gabinete', name: 'Gabinete com cuba', category: 'banheiro', sub: 'Gabinetes', model: 'vanity', w: 0.8, h: 0.85, d: 0.5, mat: 'wood-oak', wallBack: true },
  { id: 'espelho-banheiro', name: 'Espelho 80x90', category: 'banheiro', sub: 'Espelhos', model: 'mirrorWall', w: 0.8, h: 0.9, d: 0.03, elev: 1.1, mat: 'paint-black', wallBack: true },
  { id: 'armario-banheiro', name: 'Armário com espelho', category: 'banheiro', sub: 'Armários', model: 'bathCab', w: 0.6, h: 0.7, d: 0.15, elev: 1.3, mat: 'paint-white', wallBack: true },
  { id: 'banheira', name: 'Banheira', category: 'banheiro', sub: 'Louças', model: 'bathtub', w: 1.7, h: 0.55, d: 0.75, mat: 'paint-white', wallBack: true },

  // ---------- ILUMINAÇÃO ----------
  { id: 'luminaria-chao', name: 'Luminária de piso', category: 'iluminacao', sub: 'Luminárias', model: 'lampFloor', w: 0.4, h: 1.6, d: 0.4, mat: 'paint-white', light: { type: 'point', color: warm, intensity: 3, distance: 7, y: 1.4 } },
  { id: 'abajur', name: 'Abajur de mesa', category: 'iluminacao', sub: 'Luminárias', model: 'lampTable', w: 0.28, h: 0.45, d: 0.28, mat: 'paint-white', light: { type: 'point', color: warm, intensity: 1.4, distance: 4, y: 0.35 } },
  { id: 'pendente', name: 'Pendente', category: 'iluminacao', sub: 'Pendentes', model: 'pendant', w: 0.4, h: 0.9, d: 0.4, elev: 1.8, mat: 'paint-black', mat2: 'metal-brass', light: { type: 'point', color: warm, intensity: 4, distance: 7, y: 0.1 } },
  { id: 'embutido', name: 'Spot embutido', category: 'iluminacao', sub: 'Embutidos', model: 'recessed', w: 0.1, h: 0.03, d: 0.1, elev: 2.67, mat: 'paint-white', free: true, light: { type: 'spot', color: '#fff0d8', intensity: 6, distance: 6, y: -0.02 } },
  { id: 'plafon', name: 'Plafon LED', category: 'iluminacao', sub: 'Embutidos', model: 'plafon', w: 0.5, h: 0.06, d: 0.5, elev: 2.64, mat: 'paint-white', free: true, light: { type: 'point', color: '#fff6e5', intensity: 5, distance: 8, y: -0.1 } },
  { id: 'arandela', name: 'Arandela', category: 'iluminacao', sub: 'Luminárias', model: 'sconce', w: 0.16, h: 0.25, d: 0.12, elev: 1.7, mat: 'paint-black', wallBack: true, light: { type: 'point', color: warm, intensity: 1.2, distance: 3.5, y: 0.15 } },

  // ---------- DECORAÇÃO ----------
  { id: 'planta-lira', name: 'Figueira-lira', category: 'decoracao', sub: 'Plantas', model: 'plant', w: 0.55, h: 1.5, d: 0.55, mat: 'paint-white', opts: { variant: 'fiddle' } },
  { id: 'planta-palmeira', name: 'Palmeira', category: 'decoracao', sub: 'Plantas', model: 'plant', w: 0.9, h: 1.8, d: 0.9, mat: 'paint-white', opts: { variant: 'palm' } },
  { id: 'planta-pequena', name: 'Planta de mesa', category: 'decoracao', sub: 'Plantas', model: 'plant', w: 0.3, h: 0.5, d: 0.3, mat: 'paint-white', opts: { variant: 'small' } },
  { id: 'suculenta', name: 'Suculenta', category: 'decoracao', sub: 'Plantas', model: 'plant', w: 0.2, h: 0.2, d: 0.2, mat: 'paint-terracotta', opts: { variant: 'succulent' } },
  { id: 'quadro-60', name: 'Quadro 60x80', category: 'decoracao', sub: 'Quadros', model: 'painting', w: 0.6, h: 0.8, d: 0.03, elev: 1.3, mat: 'wood-oak', wallBack: true },
  { id: 'quadro-largo', name: 'Quadro 120x80', category: 'decoracao', sub: 'Quadros', model: 'painting', w: 1.2, h: 0.8, d: 0.03, elev: 1.3, mat: 'wood-oak', wallBack: true },
  { id: 'tapete-retangular', name: 'Tapete 2,40 x 1,70', category: 'decoracao', sub: 'Tapetes', model: 'rug', w: 2.4, h: 0.012, d: 1.7, mat: 'carpet-cream', mat2: 'carpet-grey', free: true },
  { id: 'tapete-redondo', name: 'Tapete redondo 1,60', category: 'decoracao', sub: 'Tapetes', model: 'rug', w: 1.6, h: 0.012, d: 1.6, mat: 'carpet-grey', mat2: 'carpet-graphite', opts: { round: true }, free: true },
  // ---------- V3: novas peças ----------
  { id: 'sofa-4', name: 'Sofá 4 lugares', category: 'sala', sub: 'Sofás', model: 'sofa', w: 2.8, h: 0.85, d: 0.95, mat: 'fabric-grey', mat2: 'fabric-linen', opts: { seats: 4 }, wallBack: true },
  { id: 'puff', name: 'Puff redondo', category: 'sala', sub: 'Puffs', model: 'puff', w: 0.45, h: 0.4, d: 0.45, mat: 'fabric-linen', mat2: 'leather-brown' },
  { id: 'puff-grande', name: 'Puff grande', category: 'sala', sub: 'Puffs', model: 'puff', w: 0.7, h: 0.42, d: 0.7, mat: 'velvet-green', mat2: 'metal-brass' },
  { id: 'mesa-canto', name: 'Mesa de canto', category: 'sala', sub: 'Mesas de centro', model: 'coffeeRound', w: 0.5, h: 0.55, d: 0.5, mat: 'wood-walnut', mat2: 'metal-black', opts: { frame: 'accent' } },
  { id: 'prateleira-parede', name: 'Prateleira de parede 1,00', category: 'sala', sub: 'Prateleiras', model: 'wallShelf', w: 1.0, h: 0.04, d: 0.25, elev: 1.5, mat: 'wood-oak', wallBack: true },
  { id: 'prateleira-parede-2', name: 'Prateleira de parede 0,60', category: 'sala', sub: 'Prateleiras', model: 'wallShelf', w: 0.6, h: 0.04, d: 0.22, elev: 1.3, mat: 'wood-walnut', wallBack: true },
  { id: 'buffet', name: 'Buffet 1,80', category: 'sala', sub: 'Jantar', model: 'dresser', w: 1.8, h: 0.85, d: 0.45, mat: 'wood-freijo', opts: { rows: 3 }, wallBack: true },
  { id: 'cristaleira', name: 'Cristaleira', category: 'sala', sub: 'Jantar', model: 'shelf', w: 1.0, h: 1.95, d: 0.42, mat: 'wood-walnut', mat2: 'paint-offwhite', opts: { rows: 5, glass: true }, wallBack: true },
  { id: 'banco-jantar', name: 'Banco de jantar 1,20', category: 'sala', sub: 'Jantar', model: 'bench', w: 1.2, h: 0.46, d: 0.36, mat: 'wood-oak', mat2: 'metal-black' },
  { id: 'mesa-jantar-8', name: 'Mesa de jantar 8 lugares', category: 'sala', sub: 'Jantar', model: 'diningTable', w: 2.4, h: 0.76, d: 1.0, mat: 'wood-oak', mat2: 'metal-black' },
  { id: 'cabeceira', name: 'Cabeceira estofada casal', category: 'quarto', sub: 'Camas', model: 'headboard', w: 1.7, h: 1.2, d: 0.08, mat: 'fabric-grey', mat2: 'leather-brown', wallBack: true },
  { id: 'closet', name: 'Closet modulado 2,40', category: 'quarto', sub: 'Guarda-roupas', model: 'wardrobe', w: 2.4, h: 2.5, d: 0.6, mat: 'wood-ash', wallBack: true },
  { id: 'penteadeira', name: 'Penteadeira com espelho', category: 'quarto', sub: 'Escrivaninhas', model: 'vanityTable', w: 1.0, h: 1.6, d: 0.45, mat: 'paint-white', mat2: 'wood-oak', wallBack: true },
  { id: 'sapateira-alta', name: 'Sapateira 0,80', category: 'quarto', sub: 'Cômodas', model: 'shelf', w: 0.8, h: 1.2, d: 0.35, mat: 'paint-white', opts: { rows: 5, shoes: true }, wallBack: true },
  { id: 'despensa', name: 'Despensa alta 60 cm', category: 'cozinha', sub: 'Armários', model: 'cabBase', w: 0.6, h: 2.1, d: 0.6, mat: 'paint-offwhite', mat2: 'wood-oak', wallBack: true },
  { id: 'mesa-cozinha', name: 'Mesa de cozinha 1,20', category: 'cozinha', sub: 'Mesas e cadeiras', model: 'diningTable', w: 1.2, h: 0.76, d: 0.75, mat: 'wood-oak-light', mat2: 'metal-black' },
  { id: 'cadeira-cozinha', name: 'Cadeira de cozinha', category: 'cozinha', sub: 'Mesas e cadeiras', model: 'chair', w: 0.42, h: 0.85, d: 0.45, mat: 'leather-black' },
  { id: 'prateleira-cozinha', name: 'Prateleira de cozinha 0,90', category: 'cozinha', sub: 'Prateleiras', model: 'wallShelf', w: 0.9, h: 0.04, d: 0.25, elev: 1.5, mat: 'wood-oak', wallBack: true },
  { id: 'nicho-banheiro', name: 'Nicho embutido 0,60', category: 'banheiro', sub: 'Nichos', model: 'niche', w: 0.6, h: 0.3, d: 0.12, elev: 1.1, mat: 'tile-white', mat2: 'glass-clear', wallBack: true },
  { id: 'nicho-box', name: 'Nicho de box 0,30', category: 'banheiro', sub: 'Nichos', model: 'niche', w: 0.3, h: 0.5, d: 0.1, elev: 1.0, mat: 'tile-white', mat2: 'glass-clear', wallBack: true },
  { id: 'lav-lavadora', name: 'Máquina de lavar 12 kg', category: 'lavanderia', sub: 'Máquinas', model: 'washer', w: 0.6, h: 0.85, d: 0.65, mat: 'paint-white', wallBack: true },
  { id: 'lav-secadora', name: 'Secadora de roupas', category: 'lavanderia', sub: 'Máquinas', model: 'dryer', w: 0.6, h: 0.85, d: 0.65, mat: 'paint-lightgrey', wallBack: true },
  { id: 'lav-tanque', name: 'Tanque de lavanderia', category: 'lavanderia', sub: 'Tanques', model: 'tub', w: 0.6, h: 0.9, d: 0.55, mat: 'paint-white', mat2: 'metal-inox', wallBack: true },
  { id: 'lav-armario', name: 'Armário de lavanderia 0,80', category: 'lavanderia', sub: 'Armários', model: 'cabUpper', w: 0.8, h: 0.7, d: 0.35, elev: 1.5, mat: 'paint-offwhite', wallBack: true },
  { id: 'lav-armario-baixo', name: 'Armário baixo lavanderia', category: 'lavanderia', sub: 'Armários', model: 'cabBase', w: 0.8, h: 0.9, d: 0.55, mat: 'paint-offwhite', mat2: 'quartz-white', wallBack: true },
  { id: 'lav-prateleira', name: 'Prateleira de lavanderia 1,00', category: 'lavanderia', sub: 'Prateleiras', model: 'wallShelf', w: 1.0, h: 0.04, d: 0.28, elev: 1.4, mat: 'paint-white', wallBack: true },
  { id: 'lustre', name: 'Lustre clássico', category: 'iluminacao', sub: 'Pendentes', model: 'chandelier', w: 0.7, h: 0.7, d: 0.7, elev: 1.9, mat: 'metal-brass', free: true, light: { type: 'point', color: warm, intensity: 6, distance: 8, y: 0.3 } },
  { id: 'fita-led', name: 'Fita LED 1,00', category: 'iluminacao', sub: 'Embutidos', model: 'ledStrip', w: 1.0, h: 0.02, d: 0.03, elev: 2.6, mat: 'paint-white', free: true, light: { type: 'point', color: '#ffe2b0', intensity: 2.5, distance: 4, y: -0.05 } },
  { id: 'spot-trilho', name: 'Spot de trilho', category: 'iluminacao', sub: 'Embutidos', model: 'recessed', w: 0.1, h: 0.08, d: 0.1, elev: 2.6, mat: 'paint-black', free: true, light: { type: 'spot', color: '#fff0d8', intensity: 7, distance: 6, y: -0.02 } },
  { id: 'almofada', name: 'Almofada 45 cm', category: 'decoracao', sub: 'Almofadas', model: 'cushion', w: 0.45, h: 0.14, d: 0.45, mat: 'velvet-blue', mat2: 'fabric-linen' },
  { id: 'almofada-2', name: 'Almofada 55 cm', category: 'decoracao', sub: 'Almofadas', model: 'cushion', w: 0.55, h: 0.16, d: 0.55, mat: 'fabric-linen', mat2: 'leather-brown' },
  { id: 'piso-tapete-grande', name: 'Tapete grande 3,00 x 2,00', category: 'decoracao', sub: 'Pisos', model: 'rug', w: 3, h: 0.012, d: 2, mat: 'carpet-grey', mat2: 'carpet-cream', free: true },
  { id: 'piso-tapete-franjas', name: 'Tapete com franjas 2,00 x 1,40', category: 'decoracao', sub: 'Pisos', model: 'rugFringe', w: 2, h: 0.014, d: 1.4, mat: 'carpet-cream', mat2: 'carpet-terracotta', free: true },
  { id: 'piso-tapete-xadrez', name: 'Tapete xadrez 2,40 x 1,60', category: 'decoracao', sub: 'Pisos', model: 'rugCheck', w: 2.4, h: 0.012, d: 1.6, mat: 'carpet-cream', mat2: 'carpet-graphite', opts: { nx: 6, nz: 4 }, free: true },
  { id: 'piso-passadeira', name: 'Passadeira 0,80 x 2,60', category: 'decoracao', sub: 'Pisos', model: 'rugRunner', w: 0.8, h: 0.012, d: 2.6, mat: 'carpet-grey', mat2: 'carpet-cream', free: true },
  { id: 'piso-tapete-banheiro', name: 'Tapete de banheiro 0,60 x 0,40', category: 'decoracao', sub: 'Pisos', model: 'rug', w: 0.6, h: 0.015, d: 0.4, mat: 'carpet-cream', mat2: 'carpet-grey', free: true },
  { id: 'piso-capacho', name: 'Capacho 0,60 x 0,40', category: 'decoracao', sub: 'Pisos', model: 'doormat', w: 0.6, h: 0.02, d: 0.4, mat: 'carpet-graphite', mat2: 'carpet-terracotta', free: true },
  { id: 'piso-soleira', name: 'Soleira de porta 0,90', category: 'decoracao', sub: 'Pisos', model: 'threshold', w: 0.9, h: 0.012, d: 0.12, mat: 'metal-brass', free: true },
  { id: 'piso-tablado', name: 'Tablado de madeira 2,00 x 1,50', category: 'decoracao', sub: 'Pisos', model: 'platform', w: 2, h: 0.12, d: 1.5, mat: 'wood-oak', mat2: 'paint-graphite', free: true },
  { id: 'piso-degrau', name: 'Degrau 1,20 x 0,35', category: 'decoracao', sub: 'Pisos', model: 'step', w: 1.2, h: 0.17, d: 0.35, mat: 'paint-greige', mat2: 'metal-brass', free: true },
  { id: 'cortina', name: 'Cortina 2,40 m', category: 'decoracao', sub: 'Cortinas', model: 'curtain', w: 2.4, h: 2.6, d: 0.1, mat: 'fabric-linen', wallBack: true },
  { id: 'vaso-alto', name: 'Vaso alto', category: 'decoracao', sub: 'Vasos', model: 'vase', w: 0.22, h: 0.5, d: 0.22, mat: 'paint-offwhite' },
  { id: 'vaso-redondo', name: 'Vaso redondo', category: 'decoracao', sub: 'Vasos', model: 'vase', w: 0.28, h: 0.3, d: 0.28, mat: 'paint-terracotta' },
  { id: 'livros', name: 'Pilha de livros', category: 'decoracao', sub: 'Objetos', model: 'books', w: 0.3, h: 0.14, d: 0.22, mat: 'paint-petrol', mat2: 'paint-terracotta' },
  { id: 'escultura', name: 'Escultura', category: 'decoracao', sub: 'Objetos', model: 'sculpture', w: 0.22, h: 0.42, d: 0.22, mat: 'paint-black', mat2: 'metal-brass' },
  { id: 'cafeteira', name: 'Cafeteira', category: 'cozinha', sub: 'Eletrodomésticos', model: 'coffeeMaker', w: 0.26, h: 0.36, d: 0.3, elev: 0.9, mat: 'paint-graphite', free: true },
  { id: 'monitor', name: 'Monitor / computador', category: 'quarto', sub: 'Escrivaninhas', model: 'monitor', w: 0.62, h: 0.45, d: 0.2, elev: 0.75, mat: 'paint-black', free: true },
  { id: 'caixa-som', name: 'Caixa de som', category: 'decoracao', sub: 'Objetos', model: 'speaker', w: 0.22, h: 0.38, d: 0.22, mat: 'paint-black' },
  { id: 'radio', name: 'Rádio', category: 'decoracao', sub: 'Objetos', model: 'radio', w: 0.32, h: 0.2, d: 0.14, mat: 'wood-walnut' },
  { id: 'mesa-lateral', name: 'Mesa lateral com abajur', category: 'sala', sub: 'Mesas de centro', model: 'sideTableLamp', w: 0.5, h: 0.95, d: 0.5, mat: 'wood-oak', light: { type: 'point', color: warm, intensity: 1.2, distance: 3.5, y: 0.82 } },
  { id: 'bowl', name: 'Bowl decorativo', category: 'decoracao', sub: 'Objetos', model: 'bowl', w: 0.3, h: 0.1, d: 0.3, mat: 'wood-oak' },
  { id: 'relogio', name: 'Relógio de parede', category: 'decoracao', sub: 'Objetos', model: 'clock', w: 0.4, h: 0.4, d: 0.04, elev: 1.9, mat: 'paint-black', wallBack: true },
]

CATALOG.push(...HQ_CATALOG)

export const CATALOG_BY_ID: Record<string, CatalogItem> = Object.fromEntries(CATALOG.map((c) => [c.id, c]))

export const CATEGORY_LABEL: Record<CatCategory, string> = {
  planejados: 'Marcenaria planejada',
  sala: 'Sala',
  quarto: 'Quarto',
  cozinha: 'Cozinha',
  banheiro: 'Banheiro',
  lavanderia: 'Lavanderia',
  iluminacao: 'Iluminação',
  decoracao: 'Decoração',
}

// ---------- Estilos de portas e janelas ----------
export interface OpeningStyle {
  id: string
  name: string
  type: 'door' | 'window'
  width: number
  height: number
  sill: number
  kind: 'swing' | 'sliding' | 'double' | 'entry' | 'fixed' | 'casement' | 'slidingWin' | 'tilt' | 'balcony'
  mat: string
}

export const OPENING_STYLES: OpeningStyle[] = [
  { id: 'door-80', name: 'Porta interna 80 cm', type: 'door', width: 0.8, height: 2.1, sill: 0, kind: 'swing', mat: 'wood-oak-light' },
  { id: 'door-70', name: 'Porta de banheiro 70 cm', type: 'door', width: 0.7, height: 2.1, sill: 0, kind: 'swing', mat: 'paint-white' },
  { id: 'door-90', name: 'Porta de entrada 90 cm', type: 'door', width: 0.9, height: 2.1, sill: 0, kind: 'entry', mat: 'wood-walnut' },
  { id: 'door-double', name: 'Porta dupla 160 cm', type: 'door', width: 1.6, height: 2.1, sill: 0, kind: 'double', mat: 'paint-white' },
  { id: 'door-sliding', name: 'Porta de correr 90 cm', type: 'door', width: 0.9, height: 2.1, sill: 0, kind: 'sliding', mat: 'wood-freijo' },
  { id: 'door-balcony', name: 'Porta de vidro (varanda) 200 cm', type: 'door', width: 2.0, height: 2.2, sill: 0, kind: 'balcony', mat: 'metal-black' },
  { id: 'win-120', name: 'Janela 120 x 120', type: 'window', width: 1.2, height: 1.2, sill: 1.0, kind: 'slidingWin', mat: 'metal-black' },
  { id: 'win-200', name: 'Janela grande 200 x 120', type: 'window', width: 2.0, height: 1.2, sill: 1.0, kind: 'slidingWin', mat: 'metal-black' },
  { id: 'win-casement', name: 'Janela de abrir 100 x 120', type: 'window', width: 1.0, height: 1.2, sill: 1.0, kind: 'casement', mat: 'paint-white' },
  { id: 'win-tilt', name: 'Basculante 60 x 60', type: 'window', width: 0.6, height: 0.6, sill: 1.6, kind: 'tilt', mat: 'metal-inox' },
  { id: 'win-fixed', name: 'Vidro fixo 150 x 220', type: 'window', width: 1.5, height: 2.2, sill: 0.1, kind: 'fixed', mat: 'metal-black' },
  { id: 'win-fixed-low', name: 'Vidro fixo baixo 120 x 50', type: 'window', width: 1.2, height: 0.5, sill: 2.0, kind: 'fixed', mat: 'metal-black' },
]

export const OPENING_STYLE_BY_ID: Record<string, OpeningStyle> = Object.fromEntries(OPENING_STYLES.map((s) => [s.id, s]))
