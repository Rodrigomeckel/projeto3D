// Construtores paramétricos de móveis: cada modelo vira uma lista de peças (geometrias com UV em metros)
// que depois são mescladas por material (1 draw call por material em vez de dezenas).
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { HQ_BUILDERS } from './hq'
import { M } from './hq/kit'
import { R_BATH } from './hq/r-bath'
import { R_BEDROOM } from './hq/r-bedroom'
import { R_DECOR } from './hq/r-decor'
import { R_KITCHEN } from './hq/r-kitchen'
import { R_LIGHT } from './hq/r-light'
import { R_LIVING } from './hq/r-living'

export type Slot =
  | 'main'
  | 'accent'
  | 'metal'
  | 'chrome'
  | 'dark'
  | 'screen'
  | 'white'
  | 'glass'
  | 'mirror'
  | 'leaf'
  | 'leaf2'
  | 'soil'
  | 'wood'
  | 'light'
  | 'ceramic'
  | 'brass'
  | 'bedding'
  | 'inox'
  | 'sheer'
  | 'opal'
  | 'rubber'
  | 'blackmetal'
  | 'foliage'
  | 'stem'
  | 'woodOak'
  | 'woodWalnut'
  | 'stone'
  | 'stoneDark'
  | 'linenShade'
  | 'paper'
  | 'ink'
  | 'leafA'
  | 'leafB'
  | 'art1'
  | 'art2'
  | 'art3'
  | 'grille'
  | 'lemon'
  | 'apple'
  | 'tangerine'
  | 'display'

export interface Part {
  slot: Slot
  /** geometria pronta, já posicionada e com UV */
  geo: THREE.BufferGeometry
}

type Opts = Record<string, number | string | boolean>
export type Builder = (w: number, h: number, d: number, o: Opts) => Part[]

const blockFallback: Builder = (w, h, d) => {
  const m = new M()
  m.box('main', w, h, d, 0, 0, 0, { r: 0.012 })
  return m.list
}

// montado na primeira chamada (os módulos de modelos importam tipos deste arquivo)
let registry: Record<string, Builder> | null = null
function builders(): Record<string, Builder> {
  registry ??= { ...R_LIVING, ...R_BEDROOM, ...R_KITCHEN, ...R_BATH, ...R_LIGHT, ...R_DECOR, block: blockFallback, ...HQ_BUILDERS }
  return registry
}

export function buildParts(model: string, w: number, h: number, d: number, opts: Opts = {}): Part[] {
  return (builders()[model] ?? blockFallback)(w, h, d, opts)
}

/** Junta as peças por material. */
export function mergeBySlot(parts: Part[]): Map<Slot, THREE.BufferGeometry> {
  const bySlot = new Map<Slot, THREE.BufferGeometry[]>()
  for (const p of parts) {
    const arr = bySlot.get(p.slot) ?? []
    arr.push(p.geo)
    bySlot.set(p.slot, arr)
  }
  const out = new Map<Slot, THREE.BufferGeometry>()
  bySlot.forEach((geoms, slot) => {
    const merged = geoms.length === 1 ? geoms[0] : mergeGeometries(geoms, false)
    if (geoms.length > 1) geoms.forEach((g) => g.dispose())
    if (merged) out.set(slot, merged)
  })
  return out
}
