import type { CalcSettings, Item, MatRef, Opening, ProjectDoc, Room, RoomType, Settings, Wall, WallKind } from '../types'
import { CATALOG_BY_ID, OPENING_STYLE_BY_ID } from '../furniture/catalog'
import { uid } from '../utils/id'
import { DEFAULT_RENDER } from '../render/presets'

export const DEFAULT_SETTINGS: Settings = {
  wallHeight: 2.8,
  thickness: { external: 0.15, internal: 0.1, partition: 0.075 },
  doorHeight: 2.1,
  baseboard: true,
  baseboardHeight: 0.1,
  baseboardColor: '#f1f0ec',
  gridSize: 0.1,
  snap: true,
  wallMagnet: true,
  hour: 15,
  sunIntensity: 1,
  ambient: 0.55,
  exposure: 1,
  buildingContext: true,
  floorSlab: true,
  unit: 'm',
  precision: 2,
  showRulers: true,
  snapGeo: true,
  snapObjects: true,
  doorW: 0.8,
  doorEntryW: 0.9,
  winW: 1.2,
  winH: 1.2,
  winSill: 1.0,
}

export const DEFAULT_CALC: CalcSettings = {
  tileSize: 0.8,
  tilesPerBox: 4,
  lossPct: 10,
  coats: 2,
  paintYield: 10,
  paintLossPct: 10,
  claddingHeightWet: 2.1,
  prices: { floorM2: 89.9, paintLiter: 28, claddingM2: 69.9, labourM2: 55 },
}

export const ROOM_TYPES: Record<RoomType, { label: string; floor: string; color: string }> = {
  sala: { label: 'Sala', floor: 'wood-oak', color: '#e0a458' },
  quarto: { label: 'Quarto', floor: 'wood-oak-light', color: '#8fa6d8' },
  cozinha: { label: 'Cozinha', floor: 'tile-cement', color: '#7ec8a4' },
  banheiro: { label: 'Banheiro', floor: 'tile-white', color: '#6fc3d6' },
  lavanderia: { label: 'Lavanderia', floor: 'tile-cement', color: '#b79ae0' },
  varanda: { label: 'Varanda', floor: 'tile-woodlook', color: '#d8c36f' },
  circulacao: { label: 'Circulação', floor: 'burnt-cement', color: '#a9b1c0' },
  outro: { label: 'Outro', floor: 'concrete-light', color: '#c9c9c9' },
}

export const WALL_KIND_LABEL: Record<WallKind, string> = {
  external: 'Externa',
  internal: 'Interna',
  partition: 'Divisória',
}

export const mat = (id: string, extra?: Partial<MatRef>): MatRef => ({ id, ...extra })

export function newDoc(name = 'Meu Apartamento'): ProjectDoc {
  const now = Date.now()
  return {
    schema: 4,
    render: { ...DEFAULT_RENDER, photo: { ...DEFAULT_RENDER.photo } },
    cameras: [],
    sequence: [],
    panos: [],
    id: uid('proj'),
    name,
    createdAt: now,
    updatedAt: now,
    settings: { ...DEFAULT_SETTINGS, thickness: { ...DEFAULT_SETTINGS.thickness } },
    walls: {},
    openings: {},
    rooms: {},
    items: {},
    dims: {},
    views: [],
    calc: { ...DEFAULT_CALC, prices: { ...DEFAULT_CALC.prices } },
  }
}

export function wallMatDefault(kind: WallKind): MatRef {
  return kind === 'external' ? mat('paint-white') : mat('paint-offwhite')
}

export function makeWall(
  s: Settings,
  a: { x: number; y: number },
  b: { x: number; y: number },
  kind: WallKind,
  extra?: Partial<Wall>,
): Wall {
  return {
    id: uid('w'),
    a: { ...a },
    b: { ...b },
    kind,
    thickness: s.thickness[kind],
    height: s.wallHeight,
    matA: wallMatDefault(kind),
    matB: wallMatDefault(kind),
    ...extra,
  }
}

/** Medidas de uma abertura: usa os padrões editáveis do projeto para os modelos principais. */
export function openingDefaults(styleId: string, s: Settings): { width: number; height: number; sill: number } {
  const st = OPENING_STYLE_BY_ID[styleId] ?? OPENING_STYLE_BY_ID['door-80']
  let { width, height, sill } = st
  if (st.type === 'door') {
    height = Math.min(st.height, s.doorHeight + (st.id === 'door-balcony' ? 0.1 : 0))
    if (st.id === 'door-80') width = s.doorW
    if (st.id === 'door-90') width = s.doorEntryW
  } else if (st.id === 'win-120') {
    width = s.winW
    height = s.winH
    sill = s.winSill
  }
  return { width, height, sill }
}

export function makeOpening(styleId: string, wallId: string, offset: number, s: Settings): Opening {
  const st = OPENING_STYLE_BY_ID[styleId] ?? OPENING_STYLE_BY_ID['door-80']
  const dims = openingDefaults(st.id, s)
  return {
    id: uid(st.type === 'door' ? 'd' : 'j'),
    wallId,
    type: st.type,
    style: st.id,
    name: st.name,
    offset,
    width: dims.width,
    height: dims.height,
    sill: dims.sill,
    hinge: 'left',
    swing: 1,
    openAngle: st.kind === 'swing' || st.kind === 'entry' || st.kind === 'double' ? 0 : 0,
    mat: mat(st.mat),
  }
}

export function makeRoom(name: string, type: RoomType, x: number, y: number, w: number, d: number, ceilingHeight: number): Room {
  return {
    id: uid('r'),
    name,
    type,
    x,
    y,
    w,
    d,
    floor: mat(ROOM_TYPES[type].floor),
    ceiling: mat('paint-white'),
    ceilingHeight,
  }
}

/** `custom` = metadados de um modelo GLB importado (quando catalogId começa com "custom:"). */
export function makeItem(catalogId: string, x: number, z: number, custom?: { name: string; w: number; h: number; d: number } | null): Item | null {
  if (catalogId.startsWith('custom:')) {
    const m = custom
    if (!m) return null
    return { id: uid('i'), catalogId, name: m.name, x, z, elev: 0, rot: 0, w: m.w, h: m.h, d: m.d, mat: mat('paint-white') }
  }
  const c = CATALOG_BY_ID[catalogId]
  if (!c) return null
  return {
    id: uid('i'),
    catalogId,
    name: c.name,
    x,
    z,
    elev: c.elev ?? 0,
    rot: 0,
    w: c.w,
    h: c.h,
    d: c.d,
    mat: mat(c.mat),
    mat2: c.mat2 ? mat(c.mat2) : undefined,
    lightOn: c.light ? true : undefined,
    lightIntensity: c.light?.intensity,
    lightColor: c.light?.color,
  }
}
