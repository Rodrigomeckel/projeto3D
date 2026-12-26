// Luminárias: cúpulas de linho com espessura, bases torneadas, hastes de latão e mesa lateral.
import * as THREE from 'three'
import type { Builder } from '../builders'
import { M } from './kit'
import { legs } from './r-common'

/** Cúpula de tecido (casca fina) com aros de acabamento. */
function shade(m: M, x: number, y0: number, z: number, hs: number, rb: number, rt: number) {
  m.lathe('linenShade', [[rb, 0], [rt, hs], [rt - 0.003, hs], [rb - 0.003, 0], [rb, 0]], x, y0, z, { seg: 56 })
  m.torus('brass', rb - 0.0015, 0.0028, x, y0 + 0.002, z, { seg: 56 })
  m.torus('brass', rt - 0.0015, 0.0025, x, y0 + hs - 0.002, z, { seg: 56 })
}

const lampFloor: Builder = (w, h) => {
  const m = new M()
  const R = w * 0.38
  m.lathe('main', [[0, 0], [R * 0.97, 0], [R, 0.006], [R, 0.022], [R * 0.9, 0.03], [0.03, 0.036], [0, 0.036]], 0, 0, 0, { seg: 56 })
  const y0 = h - 0.36
  m.cyl('brass', 0.0105, 0.0105, y0 - 0.02, 0, 0.034, 0, { seg: 20 })
  m.cyl('brass', 0.02, 0.022, 0.03, 0, 0.034, 0, { seg: 24 })
  m.cyl('brass', 0.016, 0.016, 0.09, 0, y0, 0, { seg: 20 })
  m.cyl('brass', 0.005, 0.005, h - y0 - 0.09, 0, y0 + 0.09, 0, { seg: 10 })
  shade(m, 0, y0, 0, 0.32, w / 2, w * 0.36)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    m.strut('brass', [0, h - 0.045, 0], [Math.cos(a) * (w * 0.36 - 0.002), h - 0.045, Math.sin(a) * (w * 0.36 - 0.002)], 0.0025, 0.0025, { seg: 8 })
  }
  m.sph('light', 0.035, 0.045, 0.035, 0, h - 0.2, 0, { seg: 20 })
  return m.list
}

const lampTable: Builder = (w, h) => {
  const m = new M()
  const k = w / 0.28
  const hb = h * 0.48
  m.lathe('main', [[0, 0], [0.048 * k, 0], [0.056 * k, hb * 0.05], [0.075 * k, hb * 0.3], [0.07 * k, hb * 0.55], [0.038 * k, hb * 0.82], [0.018 * k, hb * 0.92], [0.017 * k, hb], [0, hb]], 0, 0, 0, { seg: 56 })
  m.cyl('brass', 0.012, 0.012, 0.012, 0, hb, 0, { seg: 20 })
  m.cyl('brass', 0.005, 0.005, h - hb - 0.02, 0, hb, 0, { seg: 10 })
  const y0 = h * 0.56
  shade(m, 0, y0, 0, h - y0, w / 2, w * 0.37)
  m.sph('light', 0.025, 0.032, 0.025, 0, h * 0.74, 0, { seg: 18 })
  return m.list
}

/** Perfil de torno suavizado (sem quinas na silhueta da cúpula). */
const smooth = (pts: [number, number][], n = 28): [number, number][] =>
  new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(n).map((v) => [Math.max(0, v.x), v.y])

const pendant: Builder = (w, h) => {
  const m = new M()
  const R = w / 2
  const y0 = 0.1
  m.lathe('main', smooth([[R, y0], [R * 0.98, y0 + 0.04], [R * 0.87, y0 + 0.12], [R * 0.64, y0 + 0.2], [R * 0.34, y0 + 0.265], [R * 0.14, y0 + 0.28], [0, y0 + 0.282]]), 0, 0, 0, { seg: 72 })
  m.lathe('linenShade', smooth([[0, y0 + 0.268], [R * 0.13, y0 + 0.266], [R * 0.33, y0 + 0.25], [R * 0.62, y0 + 0.19], [R * 0.845, y0 + 0.112], [R * 0.95, y0 + 0.038], [R * 0.97, y0]]), 0, 0, 0, { seg: 72 })
  m.torus('accent', R * 0.985, 0.005, 0, y0 + 0.002, 0, { seg: 72 })
  m.cyl('accent', 0.022, 0.03, 0.05, 0, y0 + 0.275, 0, { seg: 28 })
  m.cyl('blackmetal', 0.0028, 0.0028, h - y0 - 0.32 - 0.02, 0, y0 + 0.32, 0, { seg: 8 })
  m.lathe('main', [[0, 0], [0.055, 0], [0.06, 0.008], [0.06, 0.022], [0, 0.022]], 0, h - 0.022, 0, { seg: 40 })
  m.sph('light', 0.038, 0.045, 0.038, 0, y0 + 0.075, 0, { seg: 20 })
  m.cyl('accent', 0.018, 0.018, 0.08, 0, y0 + 0.11, 0, { seg: 20 })
  return m.list
}

const recessed: Builder = (w, h) => {
  const m = new M()
  const R = w / 2
  if (h > 0.05) {
    // spot de trilho: trilho, articulação e cabeça inclinada
    m.box('blackmetal', w * 2.4, 0.018, 0.034, 0, h - 0.018, 0, { r: 0.003 })
    m.cyl('blackmetal', 0.008, 0.008, 0.02, 0, h - 0.036, 0, { seg: 14 })
    const tilt = 0.45
    const a: [number, number, number] = [0, h - 0.03, -0.018]
    const L = 0.085
    const dir: [number, number, number] = [0, -Math.cos(tilt), Math.sin(tilt)]
    const b: [number, number, number] = [0, a[1] + dir[1] * L, a[2] + dir[2] * L]
    m.strut('main', a, b, R * 0.62, R * 0.8, { seg: 32 })
    m.strut('light', b, [0, b[1] + dir[1] * 0.0025, b[2] + dir[2] * 0.0025], R * 0.55, R * 0.55, { seg: 32 })
    return m.list
  }
  m.lathe('main', [[R * 0.66, 0.006], [R * 0.72, 0.001], [R * 0.97, 0], [R, 0.005], [R, h]], 0, 0, 0, { seg: 48 })
  m.lathe('light', [[0.001, 0.006], [R * 0.665, 0.006]], 0, 0, 0, { seg: 40 })
  return m.list
}

const plafon: Builder = (w, h, d) => {
  const m = new M()
  m.box('main', w, h - 0.018, d, 0, 0.018, 0, { r: 0.012 })
  m.box('opal', w - 0.028, 0.022, d - 0.028, 0, 0, 0, { r: 0.008 })
  return m.list
}

const sconce: Builder = (w, h, d) => {
  const m = new M()
  const zb = -d / 2
  const zc = zb + 0.07
  m.box('main', w * 0.55, h * 0.56, 0.016, 0, h * 0.22, zb + 0.008, { r: 0.006 })
  m.cyl('brass', 0.008, 0.008, 0.05, 0, h * 0.5, zb + 0.04, { rot: [Math.PI / 2, 0, 0], seg: 14 })
  const R = 0.045
  const y0 = h * 0.18
  const hs = h * 0.66
  m.lathe('main', [[R, 0], [R, hs], [R - 0.003, hs], [R - 0.003, 0], [R, 0]], 0, y0, zc, { seg: 40 })
  for (const y of [y0 + 0.014, y0 + hs - 0.014]) m.cyl('opal', R - 0.004, R - 0.004, 0.004, 0, y, zc, { seg: 32 })
  for (const y of [y0, y0 + hs]) m.torus('brass', R - 0.0015, 0.0026, 0, y, zc, { seg: 40 })
  return m.list
}

const chandelier: Builder = (w, h) => {
  const m = new M()
  m.lathe('main', [[0, 0], [0.065, 0], [0.07, 0.01], [0.04, 0.025], [0, 0.03]], 0, h - 0.03, 0, { seg: 40 })
  for (let y = 0.46; y < h - 0.05; y += 0.028) m.torus('main', 0.014, 0.0032, 0, y + 0.012, 0, { rot: [0, (Math.round(y / 0.028) % 2) * (Math.PI / 2), 0], seg: 20 })
  m.lathe('main', [[0, 0.1], [0.012, 0.11], [0.05, 0.15], [0.062, 0.19], [0.03, 0.23], [0.016, 0.3], [0.018, 0.36], [0.04, 0.39], [0.016, 0.43], [0.008, 0.46], [0, 0.46]], 0, 0, 0, { seg: 40 })
  const R = w / 2 - 0.035
  const drop = (x: number, y: number, z: number, s = 1) => {
    const g = new THREE.OctahedronGeometry(0.013 * s, 0)
    g.scale(1, 2, 1)
    g.translate(x, y, z)
    m.geo('glass', g)
    m.cyl('main', 0.0012, 0.0012, 0.022, x, y + 0.022 * s, z, { seg: 6 })
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const c = Math.cos(a)
    const s = Math.sin(a)
    const at = (r: number, y: number): [number, number, number] => [c * r, y, s * r]
    m.tube('main', [at(0.04, 0.2), at(R * 0.42, 0.11), at(R * 0.76, 0.13), at(R * 0.96, 0.2), at(R, 0.27)], 0.0075, { seg: 10, tension: 0.5 })
    const [x, , z] = at(R, 0)
    m.lathe('main', [[0, 0], [0.012, 0], [0.034, 0.012], [0.036, 0.02], [0.03, 0.02], [0.012, 0.012], [0, 0.012]], x, 0.265, z, { seg: 28 })
    m.cyl('white', 0.0105, 0.011, 0.085, x, 0.277, z, { seg: 18 })
    m.sph('light', 0.009, 0.024, 0.009, x, 0.388, z, { seg: 14 })
    drop(c * R, 0.21, s * R)
    drop(c * R * 0.42, 0.075, s * R * 0.42, 0.8)
  }
  drop(0, 0.052, 0, 1.6)
  return m.list
}

const ledStrip: Builder = (w, h, d) => {
  const m = new M()
  m.box('inox', w - 0.002, h * 0.55, d, 0, h * 0.45, 0, { r: 0.002 })
  m.box('opal', w - 0.012, h * 0.5, d * 0.66, 0, 0, 0, { r: 0.003 })
  for (const s of [-1, 1]) m.box('dark', 0.006, h, d, s * (w / 2 - 0.003), 0, 0, { r: 0.001 })
  return m.list
}

/** Mesa lateral redonda com abajur. */
const sideTableLamp: Builder = (w, h) => {
  const m = new M()
  const top = Math.min(0.55, h * 0.56)
  m.lathe('main', [[0, 0], [w / 2 - 0.008, 0], [w / 2, 0.01], [w / 2 - 0.004, 0.026], [0, 0.026]], 0, top - 0.026, 0, { seg: 64 })
  legs(m, 'blackmetal', w * 0.72, w * 0.72, top - 0.026, 0.009, 0.014, 0.045)
  m.cyl('blackmetal', 0.007, 0.007, w * 0.56, 0, top * 0.36, 0, { rot: [0, 0, Math.PI / 2], seg: 10 })
  m.cyl('blackmetal', 0.007, 0.007, w * 0.56, 0, top * 0.36, 0, { rot: [Math.PI / 2, 0, 0], seg: 10 })
  const hb = (h - top) * 0.5
  m.lathe('ceramic', [[0, 0], [0.042, 0], [0.066, hb * 0.28], [0.06, hb * 0.6], [0.022, hb * 0.92], [0.016, hb], [0, hb]], -w * 0.08, top, -w * 0.06, { seg: 48 })
  m.cyl('brass', 0.005, 0.005, h - top - hb - 0.02, -w * 0.08, top + hb, -w * 0.06, { seg: 10 })
  const y0 = h - (h - top) * 0.46
  shade(m, -w * 0.08, y0, -w * 0.06, h - y0, w * 0.27, w * 0.2)
  m.sph('light', 0.022, 0.028, 0.022, -w * 0.08, y0 + (h - y0) * 0.4, -w * 0.06, { seg: 16 })
  // dois livros ao lado
  m.box('foliage', 0.14, 0.022, 0.19, w * 0.19, top, w * 0.06, { r: 0.003, rot: undefined })
  m.box('bedding', 0.135, 0.018, 0.18, w * 0.19, top + 0.022, w * 0.06, { r: 0.002 })
  return m.list
}

export const R_LIGHT: Record<string, Builder> = { lampFloor, lampTable, pendant, recessed, plafon, sconce, chandelier, ledStrip, sideTableLamp }
