// Peças reutilizadas pelos modelos: pernas torneadas, puxadores, plantas e folhas.
import * as THREE from 'three'
import type { Slot } from '../builders'
import { M, leafGeometry, prng, type V3 } from './kit'

/** Quatro pernas cônicas levemente abertas, dentro do retângulo w×d. */
export function legs(m: M, slot: Slot, w: number, d: number, h: number, rBottom: number, rTop: number, splay = 0.03) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.strut(slot, [sx * (w / 2), 0, sz * (d / 2)], [sx * (w / 2 - splay), h, sz * (d / 2 - splay)], rBottom, rTop, { seg: 16 })
}

/** Puxador barra com dois apoios. (x,y) = centro; z = face da porta. */
export function barPull(m: M, slot: Slot, x: number, y: number, z: number, len: number, vertical = false) {
  const zb = z + 0.024
  if (vertical) m.cyl(slot, 0.0055, 0.0055, len, x, y - len / 2, zb, { seg: 12 })
  else m.cyl(slot, 0.0055, 0.0055, len, x, y, zb, { rot: [0, 0, Math.PI / 2], seg: 12 })
  for (const s of [-1, 1]) {
    const o = (len / 2 - 0.022) * s
    m.cyl(slot, 0.0045, 0.0045, 0.024, vertical ? x : x + o, vertical ? y + o : y, z + 0.012, { rot: [Math.PI / 2, 0, 0], seg: 10 })
  }
}

/** Puxador tipo botão torneado. z = face da gaveta. */
export function knob(m: M, slot: Slot, x: number, y: number, z: number, r = 0.015) {
  m.lathe(slot, [[0, 0], [r * 0.45, 0], [r * 0.38, r * 0.7], [r, r * 1.2], [r * 0.92, r * 1.6], [0, r * 1.75]], x, y, z, { rot: [Math.PI / 2, 0, 0], seg: 24 })
}

/** Folha com nervuras: nasce em `at`, inclinada `pitch` (0 = em pé) e virada para `yaw`. */
export function leaf(m: M, at: V3, yaw: number, pitch: number, len: number, wid: number, o: { slot?: Slot; roll?: number; nu?: number; nv?: number; lobes?: number } = {}) {
  const g = leafGeometry(len, wid, o.lobes ?? 0, o.nu ?? 8, o.nv ?? 14)
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, o.roll ?? 0, 'YXZ')))
  g.translate(at[0], at[1], at[2])
  m.raw(o.slot ?? 'leafA', g)
}

/** Vaso pequeno com um maço de folhas. y = base do vaso. */
export function potPlant(m: M, x: number, y: number, z: number, potR: number, potH: number, total: number, seed = 1) {
  const r = prng(seed + 5)
  m.lathe('ceramic', [[0, 0], [potR * 0.68, 0], [potR * 0.82, potH * 0.2], [potR, potH], [potR * 0.9, potH], [potR * 0.82, potH * 0.86], [0, potH * 0.84]], x, y, z, { seg: 32 })
  m.cyl('soil', potR * 0.84, potR * 0.84, 0.004, x, y + potH * 0.84, z, { seg: 24 })
  const top = total - potH
  const n = 22
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996
    const f = i / n
    const len = top * (0.5 + 0.45 * r())
    leaf(m, [x + Math.cos(a) * potR * 0.3, y + potH * 0.86, z + Math.sin(a) * potR * 0.3], a, 0.15 + f * 1.05, len, len * 0.42, { slot: i % 3 ? 'leafA' : 'leafB', nu: 4, nv: 8 })
  }
}

/**
 * Tecido caído sobre um colchão (edredom, manta): superfície única com quinas arredondadas,
 * laterais pendentes e pequenas rugas.
 */
export function drape(m: M, slot: Slot, o: { halfW: number; z0: number; z1: number; topY: number; drop: number; foot?: boolean; wr?: number; seed?: number; cx?: number }) {
  const rr = 0.055
  const a = o.halfW - rr
  const Ls = a + (rr * Math.PI) / 2 + Math.max(0.01, o.drop - rr)
  const flatZ = o.z1 - o.z0 - (o.foot ? rr : 0)
  const Lt = flatZ + (o.foot ? (rr * Math.PI) / 2 + Math.max(0.01, o.drop - rr) : 0)
  const nx = Math.min(72, Math.round((2 * Ls) / 0.03))
  const nz = Math.min(72, Math.round(Lt / 0.03))
  const g = new THREE.PlaneGeometry(1, 1, nx, nz)
  const p = g.attributes.position as THREE.BufferAttribute
  // perfil: distância percorrida → (deslocamento horizontal, queda)
  const profile = (len: number, flat: number): [number, number] => {
    if (len <= flat) return [len, 0]
    const arc = (rr * Math.PI) / 2
    if (len <= flat + arc) {
      const th = (len - flat) / rr
      return [flat + rr * Math.sin(th), rr * (1 - Math.cos(th))]
    }
    return [flat + rr, rr + (len - flat - arc)]
  }
  const wr = o.wr ?? 1
  const ph = (o.seed ?? 1) * 1.7
  for (let i = 0; i < p.count; i++) {
    const s = p.getX(i) * 2 * Ls
    const t = (0.5 - p.getY(i)) * Lt
    const sg = Math.sign(s)
    const [hx, dx] = profile(Math.abs(s), a)
    const [hz, dz] = o.foot ? profile(t, flatZ) : [t, 0]
    let x = sg * hx
    let z = o.z0 + hz
    let y = o.topY - Math.max(dx, dz)
    const fall = Math.min(1, dx / Math.max(0.05, o.drop))
    const fallZ = Math.min(1, dz / Math.max(0.05, o.drop))
    const flat = (1 - Math.min(1, fall * 3)) * (1 - Math.min(1, fallZ * 3))
    y += wr * flat * (0.0065 * Math.sin(8.2 * x + 4.6 * z + ph) + 0.0045 * Math.sin(17.3 * z - 9.1 * x) + 0.0025 * Math.sin(29 * x + ph) * Math.sin(23 * z))
    x += sg * wr * fall * (0.012 * Math.sin(z * 19 + ph) + 0.006 * Math.sin(z * 43) + 0.012 * Math.min(fall, fallZ))
    if (o.foot) z += wr * fallZ * (0.011 * Math.sin(x * 21 + ph) + 0.006 * Math.sin(x * 41))
    p.setXYZ(i, x + (o.cx ?? 0), y, z)
  }
  g.computeVertexNormals()
  m.geo(slot, g)
}
