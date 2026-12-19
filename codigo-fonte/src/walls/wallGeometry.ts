import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Opening, Wall } from '../types'
import { wallLength } from '../utils/geometry'

/**
 * Geometria 3D real da parede: perfil (comprimento x altura) com aberturas recortadas,
 * extrudado pela espessura. Grupos: 0 = face A (+z), 1 = face B (-z), 2 = topo/laterais/vãos.
 * As UVs ficam em metros, então as texturas têm escala real.
 */
export function buildWallGeometry(wall: Wall, ext: { a: number; b: number }, openings: Opening[]): THREE.BufferGeometry {
  const L = wallLength(wall)
  const H = wall.height
  const t = wall.thickness
  const u0 = -L / 2 - ext.a
  const u1 = L / 2 + ext.b

  const notches: Array<{ x0: number; x1: number; y1: number }> = []
  const holes: Array<{ x0: number; x1: number; y0: number; y1: number }> = []
  for (const o of openings) {
    const uc = o.offset - L / 2
    const x0 = uc - o.width / 2
    const x1 = uc + o.width / 2
    const y0 = o.type === 'door' ? 0 : Math.max(0, o.sill)
    const y1 = Math.min(H - 0.03, y0 + o.height)
    if (y1 - y0 < 0.05) continue
    if (y0 < 0.005) notches.push({ x0, x1, y1 })
    else holes.push({ x0, x1, y0, y1 })
  }
  notches.sort((a, b) => a.x0 - b.x0)

  const shape = new THREE.Shape()
  shape.moveTo(u0, 0)
  for (const n of notches) {
    shape.lineTo(n.x0, 0)
    shape.lineTo(n.x0, n.y1)
    shape.lineTo(n.x1, n.y1)
    shape.lineTo(n.x1, 0)
  }
  shape.lineTo(u1, 0)
  shape.lineTo(u1, H)
  shape.lineTo(u0, H)
  shape.closePath()
  for (const h of holes) {
    const p = new THREE.Path()
    p.moveTo(h.x0, h.y0)
    p.lineTo(h.x0, h.y1)
    p.lineTo(h.x1, h.y1)
    p.lineTo(h.x1, h.y0)
    p.closePath()
    shape.holes.push(p)
  }

  const g = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, steps: 1 })
  g.translate(0, 0, -t / 2)
  return splitCaps(g, t / 2)
}

function splitCaps(g: THREE.BufferGeometry, halfDepth: number): THREE.BufferGeometry {
  const pos = g.getAttribute('position')
  const nor = g.getAttribute('normal')
  const uv = g.getAttribute('uv')
  const tri = pos.count / 3
  const buckets: number[][] = [[], [], []]
  const eps = 1e-5
  for (let i = 0; i < tri; i++) {
    const z0 = pos.getZ(i * 3)
    const z1 = pos.getZ(i * 3 + 1)
    const z2 = pos.getZ(i * 3 + 2)
    if (Math.abs(z0 - halfDepth) < eps && Math.abs(z1 - halfDepth) < eps && Math.abs(z2 - halfDepth) < eps) buckets[0].push(i)
    else if (Math.abs(z0 + halfDepth) < eps && Math.abs(z1 + halfDepth) < eps && Math.abs(z2 + halfDepth) < eps) buckets[1].push(i)
    else buckets[2].push(i)
  }
  const total = pos.count
  const P = new Float32Array(total * 3)
  const N = new Float32Array(total * 3)
  const U = new Float32Array(total * 2)
  const out = new THREE.BufferGeometry()
  let w = 0
  let start = 0
  buckets.forEach((b, gi) => {
    for (const t of b) {
      for (let k = 0; k < 3; k++) {
        const s = t * 3 + k
        P[w * 3] = pos.getX(s)
        P[w * 3 + 1] = pos.getY(s)
        P[w * 3 + 2] = pos.getZ(s)
        N[w * 3] = nor.getX(s)
        N[w * 3 + 1] = nor.getY(s)
        N[w * 3 + 2] = nor.getZ(s)
        U[w * 2] = uv.getX(s)
        U[w * 2 + 1] = uv.getY(s)
        w++
      }
    }
    out.addGroup(start, b.length * 3, gi)
    start += b.length * 3
  })
  out.setAttribute('position', new THREE.BufferAttribute(P, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(N, 3))
  out.setAttribute('uv', new THREE.BufferAttribute(U, 2))
  g.dispose()
  return out
}

/** Rodapé em segmentos, interrompido nos vãos de porta. Face A = +z, face B = -z. */
export function buildBaseboardGeometry(
  wall: Wall,
  ext: { a: number; b: number },
  openings: Opening[],
  height: number,
  sideA: boolean,
  sideB: boolean,
): THREE.BufferGeometry | null {
  const L = wallLength(wall)
  const t = wall.thickness
  const lo = -L / 2 + (ext.a > 0 ? ext.a + 0.002 : 0)
  const hi = L / 2 - (ext.b > 0 ? ext.b + 0.002 : 0)
  const gaps = openings
    .filter((o) => o.type === 'door' || o.sill < 0.01)
    .map((o) => [o.offset - L / 2 - o.width / 2, o.offset - L / 2 + o.width / 2] as [number, number])
    .sort((a, b) => a[0] - b[0])
  const segs: Array<[number, number]> = []
  let cur = lo
  for (const [g0, g1] of gaps) {
    if (g0 > cur) segs.push([cur, Math.min(g0, hi)])
    cur = Math.max(cur, g1)
  }
  if (cur < hi) segs.push([cur, hi])
  const parts: THREE.BufferGeometry[] = []
  const th = 0.012
  for (const [s0, s1] of segs) {
    if (s1 - s0 < 0.02) continue
    for (const side of [1, -1]) {
      if ((side === 1 && !sideA) || (side === -1 && !sideB)) continue
      const g = new THREE.BoxGeometry(s1 - s0, height, th)
      g.translate((s0 + s1) / 2, height / 2, side * (t / 2 + th / 2))
      parts.push(g)
    }
  }
  if (!parts.length) return null
  const m = mergeGeometries(parts, false)
  parts.forEach((p) => p.dispose())
  return m
}
