// Leitura opcional por IA (API do Claude), com a chave do próprio usuário.
// A chave fica só neste navegador: não entra no projeto, no .json exportado nem na nuvem.
import type { RoomType } from '../types'
import type { Detection, PxOpening, PxWall } from './detect'
import type { PxRoomLabel } from './build'

const KEY = 'sa3d:anthropic-key'
export const loadKey = () => {
  try {
    return localStorage.getItem(KEY) ?? ''
  } catch {
    return ''
  }
}
export const storeKey = (k: string) => {
  try {
    if (k) localStorage.setItem(KEY, k)
    else localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}

const num = { type: 'number' }
const obj = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const SCHEMA = obj({
  walls: { type: 'array', items: obj({ x1: num, y1: num, x2: num, y2: num, thickness: num }) },
  openings: { type: 'array', items: obj({ type: { type: 'string', enum: ['door', 'window'] }, x: num, y: num, width: num }) },
  rooms: { type: 'array', items: obj({ name: { type: 'string' }, type: { type: 'string', enum: ['sala', 'quarto', 'cozinha', 'banheiro', 'lavanderia', 'varanda', 'circulacao', 'outro'] }, x: num, y: num }) },
  dimensions: { type: 'array', items: obj({ x1: num, y1: num, x2: num, y2: num, meters: num }) },
})

export interface AiResult {
  walls: PxWall[]
  openings: PxOpening[]
  labels: PxRoomLabel[]
  /** metros por pixel, a partir das cotas escritas na planta */
  mpp: number | null
}

export async function readPlanWithAI(canvas: HTMLCanvasElement, apiKey: string, signal?: AbortSignal): Promise<AiResult> {
  const k = Math.min(1, 1568 / Math.max(canvas.width, canvas.height))
  const small = document.createElement('canvas')
  small.width = Math.round(canvas.width * k)
  small.height = Math.round(canvas.height * k)
  small.getContext('2d')!.drawImage(canvas, 0, 0, small.width, small.height)
  const data = small.toDataURL('image/jpeg', 0.92).split(',')[1]
  const prompt = `Esta imagem (${small.width}x${small.height} pixels) é uma planta baixa. Extraia a geometria em coordenadas de pixel desta imagem (origem no canto superior esquerdo).
- walls: eixo central de cada parede reta, contínua através das portas e janelas; thickness em pixels. Ignore móveis, cotas e textos.
- openings: cada porta e janela; x,y é o centro do vão sobre o eixo da parede e width a largura em pixels.
- rooms: cada ambiente, com o nome escrito na planta (ou um nome adequado) e um ponto x,y dentro dele.
- dimensions: somente cotas cujo número está escrito na imagem; x1,y1 e x2,y2 são as extremidades medidas e meters o valor convertido para metros. Se não houver números, deixe vazio. Não invente medidas.`
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal,
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-5-6',
      max_tokens: 16000,
      output_config: { format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }, { type: 'text', text: prompt }] }],
    }),
  })
  if (!res.ok) {
    if (res.status === 401) throw new Error('Chave de API recusada. Confira se copiou a chave inteira.')
    const body = await res.json().catch(() => null)
    throw new Error(body?.error?.message ?? `A API respondeu com erro ${res.status}.`)
  }
  const msg = await res.json()
  if (msg.stop_reason === 'max_tokens') throw new Error('A resposta da IA veio cortada (planta muito grande).')
  const text = msg.content?.find((b: { type: string }) => b.type === 'text')?.text
  if (!text) throw new Error('A IA não devolveu a leitura da planta.')
  const j = JSON.parse(text) as {
    walls: Array<{ x1: number; y1: number; x2: number; y2: number; thickness: number }>
    openings: Array<{ type: 'door' | 'window'; x: number; y: number; width: number }>
    rooms: Array<{ name: string; type: RoomType; x: number; y: number }>
    dimensions: Array<{ x1: number; y1: number; x2: number; y2: number; meters: number }>
  }
  const scales = j.dimensions
    .map((d) => d.meters / (Math.hypot(d.x2 - d.x1, d.y2 - d.y1) / k))
    .filter((v) => Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b)
  return {
    walls: j.walls.map((w) => ({ x1: w.x1 / k, y1: w.y1 / k, x2: w.x2 / k, y2: w.y2 / k, t: w.thickness / k })),
    openings: j.openings.map((o) => ({ type: o.type, x: o.x / k, y: o.y / k, w: o.width / k })),
    labels: j.rooms.map((r) => ({ ...r, x: r.x / k, y: r.y / k })),
    mpp: scales.length ? scales[scales.length >> 1] : null,
  }
}

/** A IA entende a planta, mas erra alguns pixels: encaixa as paredes dela nas linhas medidas na imagem. */
export function snapToImage(ai: PxWall[], local: Detection, size: number): PxWall[] {
  const tol = size * 0.02
  const out = ai.map((w) => {
    const horizontal = Math.abs(w.x2 - w.x1) >= Math.abs(w.y2 - w.y1)
    const slant = horizontal ? Math.abs(w.y2 - w.y1) : Math.abs(w.x2 - w.x1)
    if (slant > tol) return { ...w } // diagonal: fica como veio
    const c = horizontal ? (w.y1 + w.y2) / 2 : (w.x1 + w.x2) / 2
    const lo = horizontal ? Math.min(w.x1, w.x2) : Math.min(w.y1, w.y2)
    const hi = horizontal ? Math.max(w.x1, w.x2) : Math.max(w.y1, w.y2)
    let pos = c
    let t = w.t
    let best = tol
    for (const l of local.walls) {
      if ((Math.abs(l.y2 - l.y1) < 1) !== horizontal) continue
      const lc = horizontal ? l.y1 : l.x1
      const ov = Math.min(hi, horizontal ? l.x2 : l.y2) - Math.max(lo, horizontal ? l.x1 : l.y1)
      if (ov > (hi - lo) * 0.3 && Math.abs(lc - c) < best) {
        best = Math.abs(lc - c)
        pos = lc
        t = l.t
      }
    }
    return horizontal ? { x1: lo, y1: pos, x2: hi, y2: pos, t } : { x1: pos, y1: lo, x2: pos, y2: hi, t }
  })
  // fecha os cantos
  for (const a of out) {
    for (const b of out) {
      if (a === b) continue
      if (a.y1 === a.y2 && b.x1 === b.x2 && a.y1 >= b.y1 - tol && a.y1 <= b.y2 + tol) {
        if (Math.abs(a.x1 - b.x1) < tol) a.x1 = b.x1
        if (Math.abs(a.x2 - b.x1) < tol) a.x2 = b.x1
      }
      if (a.x1 === a.x2 && b.y1 === b.y2 && a.x1 >= b.x1 - tol && a.x1 <= b.x2 + tol) {
        if (Math.abs(a.y1 - b.y1) < tol) a.y1 = b.y1
        if (Math.abs(a.y2 - b.y1) < tol) a.y2 = b.y1
      }
    }
  }
  return out
}
