// Modelo de dados do projeto. Todas as medidas em METROS.
// Planta 2D: (x, y). No 3D: x -> X, y -> Z (a altura é o eixo Y do Three.js).

export interface Vec2 {
  x: number
  y: number
}

export type WallKind = 'external' | 'internal' | 'partition'

/** Referência a um acabamento da biblioteca, com ajustes opcionais. */
export interface MatRef {
  id: string
  color?: string
  roughness?: number
  metalness?: number
}

export interface Wall {
  id: string
  a: Vec2
  b: Vec2
  thickness: number
  height: number
  kind: WallKind
  /** Face A = lado direito de quem anda de a para b (visto na planta). */
  matA: MatRef
  /** Face B = lado esquerdo. */
  matB: MatRef
}

export type OpeningType = 'door' | 'window'

export interface Opening {
  id: string
  wallId: string
  type: OpeningType
  style: string
  name: string
  /** distância (m) do início da parede (a) até o CENTRO da abertura */
  offset: number
  width: number
  height: number
  /** altura do peitoril (janelas) */
  sill: number
  hinge: 'left' | 'right'
  /** 1 = abre para a face A, -1 = abre para a face B */
  swing: 1 | -1
  /** ângulo de abertura da folha (graus) */
  openAngle: number
  mat: MatRef
}

export type RoomType =
  | 'sala'
  | 'quarto'
  | 'cozinha'
  | 'banheiro'
  | 'lavanderia'
  | 'varanda'
  | 'circulacao'
  | 'outro'

/** Ambiente retangular. x,y,w,d descrevem a área LIVRE interna (face a face das paredes). */
export interface Room {
  id: string
  name: string
  type: RoomType
  x: number
  y: number
  w: number
  d: number
  floor: MatRef
  ceiling: MatRef
  ceilingHeight: number
}

export interface Item {
  id: string
  catalogId: string
  name: string
  /** posição no plano (centro) */
  x: number
  z: number
  /** altura da base em relação ao piso */
  elev: number
  /** rotação em graus em torno do eixo vertical */
  rot: number
  w: number
  h: number
  d: number
  mat: MatRef
  mat2?: MatRef
  lightOn?: boolean
  lightIntensity?: number
  lightColor?: string
}

export interface SavedView {
  id: string
  name: string
  position: [number, number, number]
  target: [number, number, number]
}

export interface Settings {
  wallHeight: number
  thickness: Record<WallKind, number>
  doorHeight: number
  baseboard: boolean
  baseboardHeight: number
  baseboardColor: string
  gridSize: number
  snap: boolean
  wallMagnet: boolean
  /** hora do dia (0-24) */
  hour: number
  sunIntensity: number
  ambient: number
  exposure: number
  buildingContext: boolean
  floorSlab: boolean
}

export interface CalcSettings {
  tileSize: number // lado do porcelanato em m
  tilesPerBox: number
  lossPct: number
  coats: number
  paintYield: number // m² por litro por demão
  paintLossPct: number
  claddingHeightWet: number // altura do revestimento nas áreas molhadas
  prices: {
    floorM2: number
    paintLiter: number
    claddingM2: number
    labourM2: number
  }
}

export interface ProjectDoc {
  schema: 1
  id: string
  name: string
  createdAt: number
  updatedAt: number
  settings: Settings
  walls: Record<string, Wall>
  openings: Record<string, Opening>
  rooms: Record<string, Room>
  items: Record<string, Item>
  views: SavedView[]
  calc: CalcSettings
}

export type EntityKind = 'wall' | 'opening' | 'room' | 'item'
