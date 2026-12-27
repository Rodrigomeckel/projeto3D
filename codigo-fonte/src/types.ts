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
  /** multiplicador da escala da textura (1 = padrão; maior = padrão maior) */
  scale?: number
  /** orientação da textura (graus: 0, 90, 180, 270) */
  rot?: number
  /** opacidade 0-1 (1 = opaco) */
  opacity?: number
  /** intensidade do normal map derivado (0-2) */
  normal?: number
  /** intensidade da oclusão ambiente do mapa (0-1) */
  ao?: number
  /** reflexos do ambiente (0-2) */
  refl?: number
  /** relevo (bump) 0-2 */
  bump?: number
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
  /** espessura da folha da porta / quadro da janela (m); padrão 0,04 */
  leaf?: number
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

/**
 * Ambiente. x,y,w,d descrevem a área LIVRE interna (face a face das paredes); para ambientes
 * com formato livre, `poly` guarda o polígono real e x,y,w,d são apenas a caixa envolvente.
 */
export interface Divider {
  id: string
  a: Vec2
  b: Vec2
  roomId?: string
}

export interface Room {
  id: string
  /** polígono da área livre (metros). Ausente = retângulo x,y,w,d */
  poly?: Vec2[]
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
  /** temperatura de cor (K); quando definida, substitui lightColor */
  lightK?: number
  /** alcance da luz (m) */
  lightRange?: number
  lightType?: 'point' | 'spot'
  /** abertura do foco (graus) */
  lightAngle?: number
  /** inclinação do foco em relação à vertical para baixo (graus, + = para a frente do móvel) */
  lightTilt?: number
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
  /** unidade de exibição das medidas (os dados são sempre guardados em metros) */
  unit: 'm' | 'cm'
  /** casas decimais exibidas (0–3) */
  precision: number
  showRulers: boolean
  /** encaixe geométrico: pontas, pontos médios, paredes, alinhamentos */
  snapGeo: boolean
  /** alinhar também com móveis/objetos */
  snapObjects: boolean
  /** medidas padrão de portas e janelas (m) */
  doorW: number
  doorEntryW: number
  winW: number
  winH: number
  winSill: number
}

/** Cota manual (linha de dimensão) entre dois pontos. */
export interface Dim {
  id: string
  a: Vec2
  b: Vec2
  /** afastamento da linha principal em relação à medida (m, com sinal) */
  offset: number
}

/** Ligação entre paredes (calculada ao salvar; a planta é a fonte de verdade). */
export interface Connection {
  walls: string[]
  at: Vec2
  kind: 'corner' | 'tee' | 'cross' | 'inline'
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

export type QualityLevel = 'fast' | 'medium' | 'high' | 'ultra' | 'cinematic'
export type GlassType = 'clear' | 'smoke' | 'reflective' | 'frosted'

export interface PhotoSettings {
  preset: string
  /** compensação de exposição em EV */
  ev: number
  /** temperatura de cor: -1 (fria) … +1 (quente) */
  temp: number
  tint: number
  contrast: number
  saturation: number
  vignette: number
  sharpen: number
  dof: boolean
  /** distância de foco (m) e abertura (0-1) */
  focus: number
  aperture: number
  tone: 'aces' | 'agx' | 'neutral'
  bloom: number
}

export interface RenderSettings {
  quality: QualityLevel
  /** tipo do vidro de janelas e móveis */
  glass?: GlassType
  /** local do projeto (configuração, não localização do usuário) */
  lat: number
  lon: number
  /** AAAA-MM-DD */
  date: string
  /** rotação do norte do projeto em graus (0 = norte para -Z/topo da planta) */
  north: number
  sunMode: 'auto' | 'manual'
  sunAz: number
  sunAlt: number
  /** cor da luz solar (null = automática pela altura do sol) */
  sunColor: string | null
  skyIntensity: number
  shadowSoft: number
  shadowRes: 'auto' | 1024 | 2048 | 4096
  shadowDist: number
  windowLight: boolean
  outdoor: 'garden' | 'city' | 'open' | 'none'
  horizon: string
  reflections: boolean
  ao: boolean
  aoIntensity: number
  photo: PhotoSettings
}

export interface SavedCamera {
  id: string
  name: string
  kind: 'panoramica' | 'interna' | 'externa' | 'superior' | 'isometrica' | 'detalhe' | 'ambiente'
  position: [number, number, number]
  target: [number, number, number]
  /** distância focal equivalente (mm, sensor 36×24) */
  focal: number
  /** correção de perspectiva vertical (lens shift, -0.5…0.5) */
  shift: number
  /** exposição extra desta câmera (EV) */
  ev: number
  dof: boolean
  focus: number
  aperture: number
  roomId?: string
}

export interface SeqStep {
  id: string
  camId: string
  /** tempo de deslocamento até esta câmera (s) */
  duration: number
  /** tempo parado na câmera (s) */
  hold: number
  ease: 'linear' | 'smooth'
  /** ponto de interesse (olhar para este ponto durante o movimento) */
  poi?: [number, number, number] | null
}

export interface PanoPoint {
  id: string
  name: string
  position: [number, number, number]
  roomId?: string
  /** largura do panorama em pixels */
  width: number
  /** id do registro (galeria) da última imagem gerada */
  renderId?: string
}

export interface ProjectDoc {
  schema: 4
  render?: RenderSettings
  cameras?: SavedCamera[]
  sequence?: SeqStep[]
  panos?: PanoPoint[]
  /** estilo de interiores aplicado por último (informativo) */
  appliedStyle?: string
  id: string
  name: string
  createdAt: number
  updatedAt: number
  settings: Settings
  walls: Record<string, Wall>
  openings: Record<string, Opening>
  rooms: Record<string, Room>
  /** linhas que separam pisos em áreas abertas */
  dividers?: Record<string, Divider>
  items: Record<string, Item>
  dims: Record<string, Dim>
  /** derivado das paredes; gravado para consulta/exportação */
  connections?: Connection[]
  views: SavedView[]
  calc: CalcSettings
}

export type EntityKind = 'wall' | 'opening' | 'room' | 'item' | 'dim'
