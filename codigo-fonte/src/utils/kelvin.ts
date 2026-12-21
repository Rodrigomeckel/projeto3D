/** Converte temperatura de cor (K) para cor RGB hexadecimal (aproximação de Tanner Helland). */
export function kelvinToHex(k: number): string {
  const t = Math.min(40000, Math.max(1000, k)) / 100
  let r: number
  let g: number
  let b: number
  if (t <= 66) {
    r = 255
    g = 99.4708025861 * Math.log(t) - 161.1195681661
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592)
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492)
    b = 255
  }
  const c = (v: number) => Math.round(Math.min(255, Math.max(0, v)))
  return '#' + [r, g, b].map((v) => c(v).toString(16).padStart(2, '0')).join('')
}

export const KELVIN_PRESETS: Array<{ k: number; label: string }> = [
  { k: 2700, label: '2700K · luz quente' },
  { k: 3000, label: '3000K · branco quente' },
  { k: 4000, label: '4000K · branco neutro' },
  { k: 5000, label: '5000K · branco frio' },
  { k: 6500, label: '6500K · luz fria' },
]
