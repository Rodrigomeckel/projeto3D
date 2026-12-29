// Cozinha de canto: bancadas e aéreos em L. O L é montado com a "perna" lateral à ESQUERDA
// (fundo em −Z, lateral em −X); a versão direita é o espelho da mesma peça.
import * as THREE from 'three'
import type { Builder, Part } from '../builders'
import { M, addHole } from './kit'
import { basin, carcass, cooktop, faucet } from './kitchen'
import { barPull } from './r-common'
import { TOP, doorModule, drawerStack, front } from './r-kitchen'

/** Espelha as peças em X (refaz a ordem dos vértices para as faces não ficarem do avesso). */
function mirrorX(parts: Part[]) {
  const mx = new THREE.Matrix4().makeScale(-1, 1, 1)
  for (const p of parts) {
    const g = p.geo
    g.applyMatrix4(mx)
    const idx = g.index
    if (idx) {
      for (let i = 0; i < idx.count; i += 3) {
        const t = idx.getX(i + 1)
        idx.setX(i + 1, idx.getX(i + 2))
        idx.setX(i + 2, t)
      }
    } else {
      for (const a of Object.values(g.attributes) as THREE.BufferAttribute[]) {
        const arr = a.array as Float32Array
        const n = a.itemSize
        for (let i = 0; i < a.count; i += 3)
          for (let k = 0; k < n; k++) {
            const t = arr[(i + 1) * n + k]
            arr[(i + 1) * n + k] = arr[(i + 2) * n + k]
            arr[(i + 2) * n + k] = t
          }
      }
    }
  }
}

/** Monta peças viradas para +Z em torno da origem e gira para a perna lateral (frente em +X). */
function sideways(m: M, x: number, y: number, z: number, build: () => void) {
  const from = m.list.length
  build()
  const mtx = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(x, y, z)
  for (const p of m.list.slice(from)) p.geo.applyMatrix4(mtx)
}

function modules(len: number) {
  const n = Math.max(1, Math.round(len / 0.55))
  return { n, mw: len / n }
}

const cornerCounter: Builder = (w, h, d, o) => {
  const m = new M()
  const A = Math.min(Number(o.arm ?? 0.6), w - 0.3, d - 0.3)
  const x0 = -w / 2
  const z0 = -d / 2
  const baseH = h - TOP
  const y1 = baseH - 0.026
  const zf = z0 + A - 0.01 // face das frentes da perna do fundo
  const xf = x0 + A - 0.01 // face das frentes da perna lateral
  const body = A - 0.03
  const run = w - A // trecho livre do fundo
  const side = d - A // trecho livre da lateral

  // rodapés recuados
  m.box('dark', w - 0.02, 0.1, A - 0.08, 0, 0, z0 + (A - 0.08) / 2 + 0.01)
  m.box('dark', A - 0.08, 0.1, side + 0.06, x0 + (A - 0.08) / 2 + 0.01, 0, d / 2 - (side + 0.06) / 2 - 0.01)

  const hasSink = !!o.sink
  const bw = Math.min(0.56, run - 0.16)
  const bd = Math.min(0.4, A - 0.18)
  const sx = x0 + A + 0.08 + bw / 2
  const sz = z0 + A / 2 - 0.02

  // corpo dos armários
  if (hasSink) carcass(m, x0, w / 2, baseH, body + 0.018, sx, bw + 0.05, 0.22, z0 + body / 2)
  else m.box('main', w, baseH - 0.1, body, 0, 0.1, z0 + body / 2, { r: 0.002 })
  m.box('main', body, baseH - 0.1, d - body, x0 + body / 2, 0.1, z0 + body + (d - body) / 2, { r: 0.002 })

  // golas escuras
  m.box('dark', run, 0.024, 0.006, x0 + A + run / 2, baseH - 0.024, z0 + A - 0.028)
  m.box('dark', 0.006, 0.024, side, x0 + A - 0.028, baseH - 0.024, z0 + A + side / 2)

  // frentes da perna do fundo
  const fx0 = x0 + A
  if (hasSink) {
    const under = Math.min(0.8, run)
    front(m, fx0 + under / 4, 0.102, zf, under / 2, y1 - 0.102, 'vr')
    front(m, fx0 + (under * 3) / 4, 0.102, zf, under / 2, y1 - 0.102, 'vl')
    const rest = run - under
    if (rest > 0.12) {
      const { n, mw } = modules(rest)
      for (let i = 0; i < n; i++) drawerStack(m, fx0 + under + mw * (i + 0.5), 0.102, y1, zf, mw)
    } else if (rest > 0.004) m.box('main', rest, y1 - 0.102, 0.019, w / 2 - rest / 2, 0.102, zf - 0.0095)
  } else {
    const { n, mw } = modules(run)
    for (let i = 0; i < n; i++) doorModule(m, fx0 + mw * (i + 0.5), 0.102, y1, zf, mw, i % 2 ? 'vl' : 'vr')
  }

  // frentes da perna lateral
  const zc = z0 + A + side / 2
  sideways(m, xf, 0, zc, () => {
    const { n, mw } = modules(side)
    for (let i = 0; i < n; i++) {
      const x = -side / 2 + mw * (i + 0.5)
      if (o.cooktop || i % 2 === 0) drawerStack(m, x, 0.102, y1, 0, mw)
      else doorModule(m, x, 0.102, y1, 0, mw, 'vl')
    }
  })

  // tampo único em L (contorno recuado pelo chanfro) com o recorte da cuba
  const b = 0.005
  const inner = A + 0.008
  const pts: [number, number][] = [
    [x0 + b, z0 + b],
    [w / 2 - b, z0 + b],
    [w / 2 - b, z0 + inner - b],
    [x0 + inner - b, z0 + inner - b],
    [x0 + inner - b, d / 2 - b],
    [x0 + b, d / 2 - b],
  ]
  const shape = new THREE.Shape()
  pts.forEach(([x, z], i) => (i ? shape.lineTo(x, -z) : shape.moveTo(x, -z)))
  shape.closePath()
  if (hasSink) addHole(shape, bw, bd, 0.03, sx, -sz)
  m.plan('accent', shape, TOP, 0, baseH, 0, { bevel: b })

  // frontão nas duas paredes
  m.box('accent', w, 0.1, 0.018, 0, h, z0 + 0.009, { r: 0.004 })
  m.box('accent', 0.018, 0.1, d - 0.018, x0 + 0.009, h, z0 + 0.018 + (d - 0.018) / 2, { r: 0.004 })

  if (hasSink) {
    basin(m, sx, h - 0.003, sz, bw + 0.012, bd + 0.012, 0.19)
    faucet(m, sx, h, z0 + 0.072, 'inox', 0.34, 0.2)
  }
  if (o.cooktop) {
    const cw = Math.min(0.58, side - 0.1)
    if (cw > 0.25) sideways(m, x0 + A / 2 + 0.01, h, zc, () => cooktop(m, 0, 0, 0, cw, Math.min(0.5, A - 0.1)))
  }
  if (o.right) mirrorX(m.list)
  return m.list
}

const cornerUpper: Builder = (w, h, d, o) => {
  const m = new M()
  const A = Math.min(Number(o.arm ?? 0.35), w - 0.2, d - 0.2)
  const x0 = -w / 2
  const z0 = -d / 2
  const body = A - 0.022
  m.box('main', w, h, body, 0, 0, z0 + body / 2, { r: 0.002 })
  m.box('main', body, h, d - body, x0 + body / 2, 0, z0 + body + (d - body) / 2, { r: 0.002 })
  const doors = (len: number, zFace: number, cx: number) => {
    const n = Math.max(1, Math.round(len / 0.42))
    const fw = len / n
    for (let i = 0; i < n; i++) {
      const x = cx - len / 2 + fw * (i + 0.5)
      m.box('main', fw - 0.004, h - 0.004, 0.019, x, 0.002, zFace - 0.0095, { r: 0.0025, grain: 'y' })
      const s = n === 1 || i % 2 === 0 ? 1 : -1
      barPull(m, 'inox', x + s * (fw / 2 - 0.035), Math.min(0.17, h * 0.25), zFace, Math.min(0.18, h * 0.3), true)
    }
  }
  const run = w - A
  const side = d - A
  doors(run, z0 + A, x0 + A + run / 2)
  sideways(m, x0 + A, 0, z0 + A + side / 2, () => doors(side, 0, 0))
  m.box('light', run - 0.06, 0.006, 0.014, x0 + A + run / 2, -0.005, z0 + A - 0.09)
  m.box('light', 0.014, 0.006, side - 0.06, x0 + A - 0.09, -0.005, z0 + A + side / 2)
  if (o.right) mirrorX(m.list)
  return m.list
}

export const CORNER: Record<string, Builder> = { cornerCounter, cornerUpper }
