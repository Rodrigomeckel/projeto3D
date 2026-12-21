import type { RenderSettings } from '../types'

const rad = Math.PI / 180

export function dayOfYear(date: string): number {
  const d = new Date(date + 'T12:00:00Z')
  if (isNaN(d.getTime())) return 355
  const start = Date.UTC(d.getUTCFullYear(), 0, 0)
  return Math.floor((d.getTime() - start) / 86400000)
}

/** Posição solar aproximada (NOAA simplificado). hour = hora local (fuso padrão deduzido da longitude). */
export function solarPosition(lat: number, lon: number, date: string, hour: number) {
  const n = dayOfYear(date)
  const g = ((2 * Math.PI) / 365) * (n - 1 + (hour - 12) / 24)
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g))
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g)
  const tz = Math.round(lon / 15)
  const offset = eq + 4 * lon - 60 * tz
  const tst = hour * 60 + offset
  const ha = (tst / 4 - 180) * rad
  const la = lat * rad
  const cosZ = Math.sin(la) * Math.sin(decl) + Math.cos(la) * Math.cos(decl) * Math.cos(ha)
  const alt = Math.asin(Math.max(-1, Math.min(1, cosZ)))
  const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(la) - Math.tan(decl) * Math.cos(la)) + Math.PI
  return { alt: alt / rad, az: ((az / rad) % 360 + 360) % 360 }
}

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t)
const hex = (c: number[]) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export interface SkyState {
  alt: number
  az: number
  /** direção para o sol no espaço da cena (unitária) */
  dir: [number, number, number]
  sunColor: string
  /** 0 noite … 1 dia pleno (luz direta) */
  direct: number
  /** 0 noite … 1 (luz do céu / ambiente) */
  sky: number
  /** 0 dia … 1 noite (para realçar luzes artificiais) */
  night: number
  label: string
}

export function skyState(r: RenderSettings, hour: number): SkyState {
  let alt: number, az: number
  if (r.sunMode === 'manual') {
    alt = r.sunAlt
    az = r.sunAz
  } else ({ alt, az } = solarPosition(r.lat, r.lon, r.date, hour))
  const rel = (az - r.north) * rad
  const ca = Math.cos(alt * rad)
  const dir: [number, number, number] = [Math.sin(rel) * ca, Math.sin(alt * rad), -Math.cos(rel) * ca]
  const dawn = [255, 150, 90], gold = [255, 200, 140], warm = [255, 232, 200], noon = [255, 247, 236]
  let col: number[]
  if (alt < 4) col = dawn
  else if (alt < 12) col = mix(dawn, gold, (alt - 4) / 8)
  else if (alt < 28) col = mix(gold, warm, (alt - 12) / 16)
  else col = mix(warm, noon, Math.min(1, (alt - 28) / 25))
  const direct = smooth(-1, 9, alt) * Math.min(1, 0.35 + Math.sin(Math.max(alt, 0) * rad) * 1.4)
  const sky = 0.04 + 0.96 * smooth(-14, 14, alt)
  const night = 1 - smooth(-10, 6, alt)
  const label = alt < -6 ? 'Noite' : alt < 0 ? 'Crepúsculo' : alt < 8 ? 'Nascer / entardecer' : alt < 25 ? 'Luz dourada' : alt < 55 ? 'Dia' : 'Meio-dia'
  return { alt, az, dir, sunColor: r.sunColor ?? hex(col), direct, sky, night, label }
}

export const HOUR_PRESETS = [6, 8, 10, 12, 14, 16, 18, 20]
export const fmtHour = (h: number) => {
  const hh = Math.floor(h) % 24
  const mm = Math.round((h - Math.floor(h)) * 60)
  return `${String(mm === 60 ? hh + 1 : hh).padStart(2, '0')}:${String(mm === 60 ? 0 : mm).padStart(2, '0')}`
}
