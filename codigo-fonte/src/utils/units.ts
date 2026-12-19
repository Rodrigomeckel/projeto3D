import { useStore } from '../store/useStore'

// Sistema central de unidades. Os dados do projeto são SEMPRE guardados em metros;
// a unidade e a precisão escolhidas só afetam como os valores são exibidos e digitados.
export type Unit = 'm' | 'cm'

export function unitCfg(): { unit: Unit; precision: number } {
  const s = useStore.getState().doc.settings
  return { unit: s.unit === 'cm' ? 'cm' : 'm', precision: Math.min(3, Math.max(0, s.precision ?? 2)) }
}

const comma = (n: number, d: number) => n.toFixed(d).replace('.', ',')

/** Comprimento formatado na unidade do projeto, ex.: "4,50 m" ou "450 cm". */
export function fmtLen(m: number, decimals?: number): string {
  const c = unitCfg()
  if (c.unit === 'cm') return `${comma(m * 100, decimals !== undefined ? Math.max(0, decimals - 2) : Math.max(0, c.precision - 2))} cm`
  return `${comma(m, decimals ?? c.precision)} m`
}

/** Área formatada (sempre em m²). */
export function fmtAreaU(m2: number): string {
  return `${comma(m2, Math.max(2, unitCfg().precision))} m²`
}

/** Metros → número exibido na unidade atual (para campos de edição). */
export const toDisplay = (m: number) => (unitCfg().unit === 'cm' ? m * 100 : m)
export const fromDisplay = (n: number) => (unitCfg().unit === 'cm' ? n / 100 : n)
export const unitLabel = () => unitCfg().unit
export const displayDecimals = () => {
  const c = unitCfg()
  return c.unit === 'cm' ? Math.max(0, c.precision - 2) : c.precision
}
