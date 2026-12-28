// Interpreta o texto da planta e transforma em escala (metros por pixel) e nomes de ambientes.
import type { RoomType } from '../types'
import type { TextLine } from './ocr'
import type { Raster } from './detect'

export interface AreaNote {
  area: number
  x: number
  y: number
  name?: string
  type: RoomType
}
export interface DimNote {
  meters: number
  /** comprimento medido na imagem */
  px: number
}

const toNum = (s: string) => Number(s.replace(',', '.'))

export function typeOfName(name: string): RoomType {
  const n = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  if (/banh|\bwc\b|lavabo/.test(n)) return 'banheiro'
  if (/coz|cop/.test(n)) return 'cozinha'
  if (/quarto|suite|dorm/.test(n)) return 'quarto'
  if (/sala|estar|jantar/.test(n)) return 'sala'
  if (/serv|lavand/.test(n)) return 'lavanderia'
  if (/varanda|sacada|terraco/.test(n)) return 'varanda'
  if (/circ|hall|corred/.test(n)) return 'circulacao'
  return 'outro'
}

/** áreas como "A=15,26m²" ou "9,32 m²", com o nome escrito logo acima */
export function areaNotes(lines: TextLine[]): AreaNote[] {
  const flat = lines.filter((l) => !l.vertical)
  const out: AreaNote[] = []
  for (const l of flat) {
    // "15,26 m²" ou "A=15,26": o leitor costuma trocar o "=" e o "²" por outros sinais
    const m = l.text.match(/(\d{1,3})\s?[.,]\s?(\d{2})\s*[mn](?![a-np-z])/i) ?? l.text.match(/(?:^|\s)A.{0,3}?(\d{1,3}),(\d{2})/)
    if (!m) continue
    const area = toNum(`${m[1]}.${m[2]}`)
    if (area < 0.8 || area > 400) continue
    const above = flat
      .filter((o) => o !== l && o.y < l.y && l.y - o.y < l.h * 4.5 && Math.abs(o.x - l.x) < Math.max(o.w, l.w) * 0.8 && /[A-Za-zÀ-ú]{2}/.test(o.text) && !/\d[.,]\d{2}/.test(o.text))
      .sort((a, b) => a.y - b.y)
      // as duas passadas de leitura repetem a mesma linha
      .filter((o, i, all) => !all.slice(0, i).some((p) => Math.abs(p.y - o.y) < l.h * 0.8))
    let name = above
      .map((o) => o.text.replace(/[^A-Za-zÀ-ú0-9 ./]/g, '').trim())
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40)
    if (!/[A-Za-zÀ-ú]{3}|WC/i.test(name)) name = ''
    name = name.replace(/ESTAR[I!|]\b/i, 'ESTAR /').replace(/(^| )[UO0]?ARTO\b/i, '$1QUARTO').replace(/[ ./]+$/, '')
    out.push({ area, x: l.x, y: l.y, name: name || undefined, type: typeOfName(name) })
  }
  return out
}

/** cotas como "6,35": mede a linha de cota ao lado do número, entre os tracinhos das pontas */
export function dimNotes(lines: TextLine[], img: Raster): DimNote[] {
  const { data, width: W, height: H } = img
  const ink = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return false
    const i = (y * W + x) * 4
    return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2] < 238
  }
  const out: DimNote[] = []
  for (const l of lines) {
    const m = l.text.match(/^\W{0,2}(\d{1,2})\s?[.,]\s?(\d{2})\W{0,2}$/)
    if (!m) continue
    const meters = toNum(`${m[1]}.${m[2]}`)
    if (meters < 0.5) continue
    const vertical = l.vertical
    // (u ao longo da cota, v atravessado)
    const at = (u: number, v: number) => (vertical ? ink(v, u) : ink(u, v))
    const cu = Math.round(vertical ? l.y : l.x)
    const cv = Math.round(vertical ? l.x : l.y)
    let best: DimNote | null = null
    let bestDist = Infinity
    for (let v = cv - Math.round(l.h * 3); v <= cv + Math.round(l.h * 3); v++) {
      const dist = Math.abs(v - cv)
      if (dist < l.h * 0.55 || dist >= bestDist) continue
      const on = (u: number) => at(u, v) || at(u, v - 1) || at(u, v + 1)
      const walk = (dir: number) => {
        let u = cu
        let miss = 0
        while (miss < 4 && u > 0 && u < (vertical ? H : W)) {
          u += dir
          miss = on(u) ? 0 : miss + 1
        }
        return u - dir * miss
      }
      if (!on(cu)) continue
      const a = walk(-1)
      const b = walk(1)
      if (b - a < l.w * 1.4) continue
      // tracinhos: traço que atravessa a linha de cota
      const reach = Math.max(4, Math.round(l.h * 0.35))
      const ticks: number[] = []
      for (let u = a; u <= b; u++) {
        let up = 0, down = 0
        for (let d = 2; d <= reach; d++) {
          if (at(u, v - d)) up++
          if (at(u, v + d)) down++
        }
        if (up >= (reach - 1) * 0.8 && down >= (reach - 1) * 0.8) ticks.push(u)
      }
      if (ticks.length < 2) continue
      const px = ticks[ticks.length - 1] - ticks[0]
      if (px > l.w * 1.4) { best = { meters, px }; bestDist = dist }
    }
    if (best) out.push(best)
  }
  return out
}

/** Escala que mais medidas confirmam. Cotas valem mais que áreas (áreas variam com a espessura das paredes). */
export function consensus(votes: Array<{ mpp: number; weight: number }>): { mpp: number; agree: number; total: number } | null {
  let best: { mpp: number; agree: number; total: number } | null = null
  let top = 0
  for (const v of votes) {
    const near = votes.filter((o) => Math.abs(o.mpp / v.mpp - 1) < 0.07)
    const weight = near.reduce((s, o) => s + o.weight, 0)
    if (weight > top) {
      top = weight
      best = { mpp: near.reduce((s, o) => s + o.mpp * o.weight, 0) / weight, agree: near.length, total: votes.length }
    }
  }
  return best
}
