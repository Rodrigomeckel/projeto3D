// Kit de modelagem de alta qualidade: bordas arredondadas, superfícies de revolução, tubos,
// perfis extrudados com chanfro, almofadas "estofadas" e UV em metros (textura com escala real).
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Part, Slot } from '../builders'

export type V3 = [number, number, number]
export interface O {
  /** rotação (rad) em torno do centro da peça */
  rot?: V3
  /** direção do veio/trama da textura no mundo */
  grain?: 'x' | 'y' | 'z'
  /** escala do UV (unidades de textura por metro) */
  s?: number
  /** segmentos radiais (cilindros / revolução) */
  seg?: number
  /** raio das quinas (caixa arredondada) */
  r?: number
}

const AX = { x: 0, y: 1, z: 2 }

/** Eixo mais longo da peça: numa marcenaria real o veio acompanha o comprimento. */
function autoGrain(g: THREE.BufferGeometry): 'x' | 'y' | 'z' {
  g.computeBoundingBox()
  const s = g.boundingBox!.getSize(new THREE.Vector3())
  if (s.y > s.x * 1.15 && s.y >= s.z) return 'y'
  if (s.z > s.x * 1.15 && s.z > s.y) return 'z'
  return 'x'
}

/** UV em metros "enrolado" para cilindros e peças torneadas (usa o ângulo da própria malha). */
function wrapUV(g: THREE.BufferGeometry, radius: number, o: O) {
  const pos = g.attributes.position as THREE.BufferAttribute
  const nor = g.attributes.normal as THREE.BufferAttribute
  const old = g.attributes.uv as THREE.BufferAttribute
  const uv = new Float32Array(pos.count * 2)
  const s = o.s ?? 1
  const around = 2 * Math.PI * Math.max(radius, 0.001)
  const swap = o.grain === 'y'
  for (let i = 0; i < pos.count; i++) {
    let u: number
    let v: number
    if (Math.abs(nor.getY(i)) > 0.999) {
      u = pos.getX(i)
      v = pos.getZ(i)
    } else {
      u = old.getX(i) * around
      v = pos.getY(i)
    }
    uv[i * 2] = (swap ? v : u) * s
    uv[i * 2 + 1] = (swap ? u : v) * s
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

/** Projeta UV em metros por triângulo (eixo dominante da face) e solda vértices idênticos. */
export function worldUV(g0: THREE.BufferGeometry, o: O = {}): THREE.BufferGeometry {
  for (const k of Object.keys(g0.attributes)) if (k !== 'position' && k !== 'normal') g0.deleteAttribute(k)
  if (!g0.attributes.normal) g0.computeVertexNormals()
  const grain = o.grain ?? autoGrain(g0)
  const g = g0.index ? g0.toNonIndexed() : g0
  if (g !== g0) g0.dispose()
  const pos = g.attributes.position as THREE.BufferAttribute
  const n = pos.count
  const uv = new Float32Array(n * 2)
  const s = o.s ?? 1
  const gi = AX[grain]
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const nm = new THREE.Vector3()
  const comp = [0, 0, 0]
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(pos, i)
    b.fromBufferAttribute(pos, i + 1)
    c.fromBufferAttribute(pos, i + 2)
    nm.crossVectors(b.sub(a), c.sub(a))
    const ax = Math.abs(nm.x) > Math.abs(nm.y) && Math.abs(nm.x) > Math.abs(nm.z) ? 0 : Math.abs(nm.y) > Math.abs(nm.z) ? 1 : 2
    let pu = ax === 0 ? 2 : 0
    let pv = ax === 1 ? 2 : 1
    if (gi === pv) [pu, pv] = [pv, pu]
    for (let k = 0; k < 3; k++) {
      comp[0] = pos.getX(i + k)
      comp[1] = pos.getY(i + k)
      comp[2] = pos.getZ(i + k)
      uv[(i + k) * 2] = comp[pu] * s
      uv[(i + k) * 2 + 1] = comp[pv] * s
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  const m = mergeVertices(g, 1e-4)
  g.dispose()
  return m
}

const xf = (g: THREE.BufferGeometry, x: number, y: number, z: number, rot?: V3) => {
  if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ')))
  g.translate(x, y, z)
}

export function superEllipsoid(w: number, h: number, d: number, n: number, flat: number, detail: number): THREE.BufferGeometry {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail)
  g.deleteAttribute('uv')
  g.deleteAttribute('normal')
  g = mergeVertices(g)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i)
    let y = p.getY(i)
    let z = p.getZ(i)
    const k = Math.pow(Math.pow(Math.abs(x), n) + Math.pow(Math.abs(y), n) + Math.pow(Math.abs(z), n), 1 / n)
    x /= k
    y /= k
    z /= k
    const e = Math.max(Math.abs(x), Math.abs(z))
    const t = THREE.MathUtils.smoothstep(e, 0.5, 1)
    y *= 1 - flat * t
    p.setXYZ(i, (x * w) / 2, (y * h) / 2, (z * d) / 2)
  }
  g.computeVertexNormals()
  return g
}

/** Forma retangular com cantos arredondados no plano (x, y). */
export function rrect(w: number, d: number, r: number, cx = 0, cy = 0): THREE.Shape {
  const s = new THREE.Shape()
  rrPath(s, w, d, r, cx, cy)
  return s
}
function rrPath(s: THREE.Path, w: number, d: number, r: number, cx: number, cy: number) {
  r = Math.min(r, w / 2 - 0.0005, d / 2 - 0.0005)
  const x0 = cx - w / 2
  const x1 = cx + w / 2
  const y0 = cy - d / 2
  const y1 = cy + d / 2
  s.moveTo(x0 + r, y0)
  s.lineTo(x1 - r, y0)
  s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false)
  s.lineTo(x1, y1 - r)
  s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false)
  s.lineTo(x0 + r, y1)
  s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false)
  s.lineTo(x0, y0 + r)
  s.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false)
}
/** Adiciona um furo arredondado a uma forma (coordenadas do plano x, y). */
export function addHole(s: THREE.Shape, w: number, d: number, r: number, cx: number, cy: number) {
  const h = new THREE.Path()
  rrPath(h, w, d, r, cx, cy)
  s.holes.push(h)
}
/** Setor de anel em planta (θ=0 → +Z; x=r·sen θ, z=cz+r·cos θ). Coordenadas já no plano (x, y=-z). */
export function sectorShape(rIn: number, rOut: number, a0: number, a1: number, cz = 0, steps = 72): THREE.Shape {
  const s = new THREE.Shape()
  const pt = (r: number, a: number): [number, number] => [r * Math.sin(a), -(cz + r * Math.cos(a))]
  const [sx, sy] = pt(rOut, a0)
  s.moveTo(sx, sy)
  for (let i = 1; i <= steps; i++) {
    const [x, y] = pt(rOut, a0 + ((a1 - a0) * i) / steps)
    s.lineTo(x, y)
  }
  for (let i = steps; i >= 0; i--) {
    const [x, y] = pt(rIn, a0 + ((a1 - a0) * i) / steps)
    s.lineTo(x, y)
  }
  s.closePath()
  return s
}

/**
 * Caixa estofada: quinas arredondadas + tampo/base "estufados" (como uma almofada de assento real).
 * Os segmentos se concentram nas quinas para o raio ficar liso.
 */
export function softBoxGeo(w: number, h: number, d: number, r: number, puff = 0, puffBottom = 0, puffSide = 0): THREE.BufferGeometry {
  const hw = w / 2
  const hh = h / 2
  const hd = d / 2
  r = Math.max(0.001, Math.min(r, hw - 0.001, hh - 0.001, hd - 0.001))
  const cs = 4
  const flat = (len: number) => Math.max(2, Math.min(16, Math.round((len - 2 * r) / 0.045)))
  const fx = flat(w)
  const fy = Math.max(1, Math.min(6, Math.round((h - 2 * r) / 0.05)))
  const fz = flat(d)
  let g: THREE.BufferGeometry = new THREE.BoxGeometry(w, h, d, fx + 2 * cs, fy + 2 * cs, fz + 2 * cs)
  g.deleteAttribute('uv')
  g.deleteAttribute('normal')
  const p = g.attributes.position as THREE.BufferAttribute
  const remap = (v: number, half: number, nf: number) => {
    const n = nf + 2 * cs
    const k = Math.round(((v + half) / (2 * half)) * n)
    if (k <= cs) return -half + r * (k / cs)
    if (k >= n - cs) return half - r * ((n - k) / cs)
    return -half + r + (2 * half - 2 * r) * ((k - cs) / nf)
  }
  for (let i = 0; i < p.count; i++) {
    let x = remap(p.getX(i), hw, fx)
    let y = remap(p.getY(i), hh, fy)
    let z = remap(p.getZ(i), hd, fz)
    const cx = THREE.MathUtils.clamp(x, -hw + r, hw - r)
    const cy = THREE.MathUtils.clamp(y, -hh + r, hh - r)
    const cz = THREE.MathUtils.clamp(z, -hd + r, hd - r)
    let ox = x - cx
    let oy = y - cy
    let oz = z - cz
    const len = Math.hypot(ox, oy, oz)
    if (len > 1e-9) {
      ox *= r / len
      oy *= r / len
      oz *= r / len
    }
    x = cx + ox
    y = cy + oy
    z = cz + oz
    const u = Math.min(1, Math.abs(x) / hw)
    const v = Math.min(1, Math.abs(y) / hh)
    const t = Math.min(1, Math.abs(z) / hd)
    const bu = 1 - u * u * u * u
    const bv = 1 - v * v * v * v
    const bt = 1 - t * t * t * t
    if (y > 0) y += puff * bu * bt * (y / hh)
    else y += puffBottom * bu * bt * (y / hh)
    x += Math.sign(x) * puffSide * bv * bt * u
    z += Math.sign(z) * puffSide * bv * bu * t
    p.setXYZ(i, x, y, z)
  }
  const m = mergeVertices(g, 1e-5)
  g.dispose()
  g = m
  g.computeVertexNormals()
  return g
}

/** Pontos de um retângulo arredondado no plano XZ (para vivos/debruns). */
export function rimPoints(w: number, d: number, r: number, y: number, x = 0, z = 0): V3[] {
  r = Math.max(0.002, Math.min(r, w / 2 - 0.002, d / 2 - 0.002))
  const pts: V3[] = []
  const corners: [number, number, number][] = [
    [w / 2 - r, d / 2 - r, 0],
    [-w / 2 + r, d / 2 - r, Math.PI / 2],
    [-w / 2 + r, -d / 2 + r, Math.PI],
    [w / 2 - r, -d / 2 + r, Math.PI * 1.5],
  ]
  for (let c = 0; c < 4; c++) {
    const [cx, cz, a0] = corners[c]
    for (let i = 0; i <= 5; i++) {
      const a = a0 + (Math.PI / 2) * (i / 5)
      pts.push([x + cx + Math.cos(a) * r, y, z + cz + Math.sin(a) * r])
    }
    // trecho reto até o próximo canto
    const [nx, nz, na] = corners[(c + 1) % 4]
    const ax = cx + Math.cos(a0 + Math.PI / 2) * r
    const az = cz + Math.sin(a0 + Math.PI / 2) * r
    const bx = nx + Math.cos(na) * r
    const bz = nz + Math.sin(na) * r
    const steps = Math.floor(Math.hypot(bx - ax, bz - az) / 0.06)
    for (let i = 1; i < steps; i++) pts.push([x + ax + ((bx - ax) * i) / steps, y, z + az + ((bz - az) * i) / steps])
  }
  return pts
}

export class M {
  list: Part[] = []

  private push(slot: Slot, g: THREE.BufferGeometry, o: O = {}): Part {
    const part: Part = { slot, geo: worldUV(g, o) }
    this.list.push(part)
    return part
  }

  /** Geometria que já traz o próprio UV (folhas, telas de quadros...). */
  raw(slot: Slot, g: THREE.BufferGeometry) {
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k)
    return this.pushUV(slot, g)
  }
  /** Peça cônica entre dois pontos (pernas inclinadas, hastes). */
  strut(slot: Slot, a: V3, b: V3, ra: number, rb: number = ra, o: O = {}) {
    const va = new THREE.Vector3(...a)
    const vb = new THREE.Vector3(...b)
    const dir = vb.clone().sub(va)
    const len = dir.length()
    const g = new THREE.CylinderGeometry(Math.max(rb, 0.0004), Math.max(ra, 0.0004), len, o.seg ?? 18, 1)
    wrapUV(g, (ra + rb) / 2, { ...o, grain: 'y' })
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()))
    const mid = va.add(vb).multiplyScalar(0.5)
    g.translate(mid.x, mid.y, mid.z)
    return this.pushUV(slot, g)
  }
  /**
   * Almofada em formato de caixa (assento, encosto, colchão). yc = centro.
   * `welt` desenha o vivo (debrum) costurado nas bordas de cima e de baixo.
   */
  cushion(slot: Slot, w: number, h: number, d: number, x = 0, yc = 0, z = 0, o: O & { puff?: number; puffBottom?: number; puffSide?: number; welt?: boolean | Slot; weltR?: number } = {}) {
    const r = Math.min(o.r ?? 0.045, w / 2 - 0.002, h / 2 - 0.002, d / 2 - 0.002)
    const g = softBoxGeo(w, h, d, r, o.puff ?? 0.012, o.puffBottom ?? 0, o.puffSide ?? 0.004)
    const m4 = new THREE.Matrix4()
    if (o.rot) m4.makeRotationFromEuler(new THREE.Euler(o.rot[0], o.rot[1], o.rot[2], 'YXZ'))
    m4.setPosition(x, yc, z)
    g.applyMatrix4(m4)
    this.push(slot, g, o)
    if (o.welt) {
      const ws = typeof o.welt === 'string' ? o.welt : slot
      const k = r * 0.3
      for (const sgn of [1, -1]) {
        const y = sgn * (h / 2 - k)
        const pts = rimPoints(w - 2 * k + 0.002, d - 2 * k + 0.002, r, y)
        const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), true, 'centripetal')
        const tg = new THREE.TubeGeometry(curve, Math.min(220, Math.max(48, Math.round(curve.getLength() / 0.025))), o.weltR ?? 0.0045, 6, true)
        tg.applyMatrix4(m4)
        this.push(ws, tg, o)
      }
    }
  }
  /** Caixa com quinas arredondadas. y = base (com `rot`, y passa a ser o centro). */
  box(slot: Slot, w: number, h: number, d: number, x = 0, y = 0, z = 0, o: O = {}) {
    const r = Math.min(o.r ?? 0.004, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)
    const g = new RoundedBoxGeometry(w, h, d, r > 0.012 ? 4 : 2, Math.max(r, 0.0005))
    xf(g, x, o.rot ? y : y + h / 2, z, o.rot)
    return this.push(slot, g, o)
  }
  /** Cilindro/cone. y = base. */
  cyl(slot: Slot, rt: number, rb: number, h: number, x = 0, y = 0, z = 0, o: O = {}) {
    const g = new THREE.CylinderGeometry(Math.max(rt, 0.0004), Math.max(rb, 0.0004), h, o.seg ?? 40, 1)
    wrapUV(g, (rt + rb) / 2, { ...o, grain: o.grain ?? (h > 2 * Math.max(rt, rb) ? 'y' : 'x') })
    xf(g, x, o.rot ? y : y + h / 2, z, o.rot)
    return this.pushUV(slot, g)
  }
  /** Elipsoide. yc = centro. */
  sph(slot: Slot, rx: number, ry: number, rz: number, x = 0, yc = 0, z = 0, o: O = {}) {
    const g = new THREE.SphereGeometry(1, o.seg ?? 40, 24)
    g.scale(rx, ry, rz)
    xf(g, x, yc, z, o.rot)
    return this.push(slot, g, o)
  }
  /** Superfície de revolução em torno do eixo Y. pts = [raio, altura]. y = base. */
  lathe(slot: Slot, pts: [number, number][], x = 0, y = 0, z = 0, o: O & { sx?: number; sz?: number } = {}) {
    const g = new THREE.LatheGeometry(pts.map(([r, yy]) => new THREE.Vector2(Math.max(r, 0.0003), yy)), o.seg ?? 56)
    if (o.sx || o.sz) g.scale(o.sx ?? 1, 1, o.sz ?? 1)
    const radius = pts.reduce((a, p) => Math.max(a, p[0]), 0)
    wrapUV(g, radius, { ...o, grain: o.grain ?? 'y' })
    xf(g, x, y, z, o.rot)
    return this.pushUV(slot, g)
  }
  /** Geometria que já tem UV em metros. */
  private pushUV(slot: Slot, g: THREE.BufferGeometry): Part {
    const geo = g.index ? g : mergeVertices(g, 1e-4)
    const part: Part = { slot, geo }
    this.list.push(part)
    return part
  }
  /** Tubo por pontos absolutos (curva suave). */
  tube(slot: Slot, pts: V3[], radius: number, o: O & { closed?: boolean; caps?: boolean; tension?: number } = {}) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), !!o.closed, 'catmullrom', o.tension ?? 0.3)
    const segs = Math.max(8, Math.round(curve.getLength() / 0.012))
    const g = new THREE.TubeGeometry(curve, Math.min(segs, 160), radius, o.seg ?? 14, !!o.closed)
    this.push(slot, g, o)
    if (o.caps && !o.closed) {
      for (const p of [pts[0], pts[pts.length - 1]]) this.sph(slot, radius, radius, radius, p[0], p[1], p[2], { seg: 16, s: o.s })
    }
  }
  /** Perfil em planta extrudado para cima (y = base). Forma em coordenadas (x, y=-z). */
  plan(slot: Slot, shape: THREE.Shape, h: number, x = 0, y = 0, z = 0, o: O & { bevel?: number } = {}) {
    const b = Math.min(o.bevel ?? 0, h / 2 - 1e-4)
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(h - 2 * b, 0.0005),
      bevelEnabled: b > 0,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 3,
      curveSegments: 28,
    })
    g.rotateX(-Math.PI / 2)
    xf(g, x, y + b, z, o.rot)
    return this.push(slot, g, o)
  }
  /** Perfil vertical (plano x,y) extrudado em Z (espessura t, centrado em z). */
  prof(slot: Slot, shape: THREE.Shape, t: number, x = 0, y = 0, z = 0, o: O & { bevel?: number } = {}) {
    const b = Math.min(o.bevel ?? 0, t / 2 - 1e-4)
    const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(t - 2 * b, 0.0005), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 28 })
    g.translate(0, 0, -(t - 2 * b) / 2)
    xf(g, x, y, z, o.rot)
    return this.push(slot, g, o)
  }
  /** Almofada / estofado macio (superelipsoide). yc = centro. n maior = mais quadrada. */
  pillow(slot: Slot, w: number, h: number, d: number, x = 0, yc = 0, z = 0, o: O & { n?: number; flat?: number; detail?: number } = {}) {
    const g = superEllipsoid(w, h, d, o.n ?? 3, o.flat ?? 0.55, o.detail ?? 14)
    xf(g, x, yc, z, o.rot)
    return this.push(slot, g, o)
  }
  torus(slot: Slot, R: number, r: number, x = 0, yc = 0, z = 0, o: O = {}) {
    const g = new THREE.TorusGeometry(R, r, 16, o.seg ?? 56)
    xf(g, x, yc, z, o.rot ?? [Math.PI / 2, 0, 0])
    return this.push(slot, g, o)
  }
  /** Geometria arbitrária já posicionada no espaço do modelo. */
  geo(slot: Slot, g: THREE.BufferGeometry, o: O = {}) {
    return this.push(slot, g, o)
  }
  /** Pano com dobras (cortina, lençol): duas faces. Plano no eixo x/y, dobras ao longo de z. */
  wave(slot: Slot, w: number, h: number, folds: number, amp: number, x = 0, y = 0, z = 0, o: O & { thick?: number; ry?: number; taper?: number } = {}) {
    const g = new THREE.PlaneGeometry(w, h, Math.max(8, Math.round(folds * 14)), 28)
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i)
      const py = p.getY(i)
      const k = 1 - (o.taper ?? 0) * (0.5 - py / h)
      p.setZ(i, amp * k * Math.sin(((px / w + 0.5) * folds * Math.PI * 2)) + amp * 0.12 * Math.sin(py * 7 + px * 13))
    }
    g.computeVertexNormals()
    const back = g.clone()
    const idx = back.index!
    for (let i = 0; i < idx.count; i += 3) {
      const t = idx.getX(i + 1)
      idx.setX(i + 1, idx.getX(i + 2))
      idx.setX(i + 2, t)
    }
    back.computeVertexNormals()
    back.translate(0, 0, -(o.thick ?? 0.006))
    for (const q of [g, back]) {
      xf(q, x, y + h / 2, z, o.ry ? [0, o.ry, 0] : undefined)
      this.push(slot, q, { ...o, grain: o.grain ?? 'y' })
    }
  }
  /** Repete uma função em grade. */
  each(n: number, fn: (i: number) => void) {
    for (let i = 0; i < n; i++) fn(i)
  }
}

/** Largura de módulos: divide `total` em n partes de no máximo `max`. */
export const split = (total: number, max: number) => {
  const n = Math.max(1, Math.ceil(total / max - 1e-6))
  return { n, w: total / n }
}

/** Gerador pseudo-aleatório determinístico (para livros, roupas, objetos de nicho). */
export function prng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Fileira de livros em pé numa prateleira (y = topo da prateleira). */
export function bookRow(m: M, x0: number, y: number, z: number, width: number, seed = 1, maxH = 0.3) {
  const r = prng(seed)
  const slots = ['dark', 'bedding', 'brass', 'foliage', 'blackmetal', 'white', 'stem'] as const
  let x = x0
  let k = 0
  while (x < x0 + width - 0.03) {
    const bw = 0.022 + r() * 0.03
    const bh = Math.min(maxH, 0.17 + r() * 0.13)
    if (x + bw > x0 + width) break
    const tilt = r() > 0.93 ? 0.18 : 0
    m.box(slots[Math.floor(r() * slots.length)], bw, bh, 0.17 + Math.floor(r() * 5) * 0.01 + (k++ % 2) * 0.003, x + bw / 2, tilt ? y + bh / 2 : y, z, tilt ? { r: 0.002, rot: [0, 0, -tilt] } : { r: 0.002 })
    x += bw + 0.002
  }
  return x
}

/** Avental de mármore sob o tampo (dá espessura visual e abriga a cuba). */
export function apron(m: M, w: number, d: number, yTop: number, hg: number, t = 0.03) {
  m.box('accent', w, hg, t, 0, yTop - hg, d / 2 - t / 2 + 0.005, { r: 0.004 })
  for (const s of [-1, 1]) m.box('accent', t, hg, d - 2 * t, s * (w / 2 - t / 2), yTop - hg, 0.005, { r: 0.004 })
  m.box('accent', w, hg, t, 0, yTop - hg, -d / 2 + t / 2 + 0.005, { r: 0.004 })
}


/** Contorno orgânico (seixo) no plano (x, y=-z). */
export function blob(rx: number, rz: number, seed = 1, n = 72): THREE.Shape {
  const r = prng(seed * 977)
  const ph = [r() * 6, r() * 6, r() * 6]
  const pts: THREE.Vector2[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const k = 1 + 0.1 * Math.sin(a * 2 + ph[0]) + 0.06 * Math.sin(a * 3 + ph[1]) + 0.03 * Math.sin(a * 5 + ph[2])
    pts.push(new THREE.Vector2(Math.cos(a) * rx * k, Math.sin(a) * rz * k))
  }
  return new THREE.Shape(pts)
}

/** Folha com dobra, nervura central e bordas onduladas. Base em (0,0,0), cresce em +Y local, curva em -Z. */
export function leafGeometry(len: number, wid: number, lobes = 7, nu = 8, nv = 16): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1, nu, nv)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const s = p.getX(i) * 2 // -1..1
    const v = p.getY(i) + 0.5 // 0..1
    const base = Math.sin(Math.PI * Math.pow(v, 0.75))
    const lobe = 0.86 + 0.14 * Math.cos(v * lobes * Math.PI * 2)
    const hw = wid * 0.5 * base * lobe * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, v * 1.25)))
    const x = s * hw
    const y = v * len
    const z = -0.35 * len * v * v + 0.55 * x * x / Math.max(wid, 0.05) - Math.abs(x) * 0.18
    p.setXYZ(i, x, y, z)
  }
  g.computeVertexNormals()
  return g
}
