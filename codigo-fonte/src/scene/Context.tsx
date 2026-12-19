import { memo, useMemo } from 'react'
import * as THREE from 'three'
import { useStore } from '../store/useStore'
import { bounds } from '../utils/geometry'
import { useModel } from '../furniture/models'

// Cenário externo: jardim com árvores e arbustos, cerca, caminho, calçada, rua com carros e vizinhança.
// Os objetos 3D são modelos reais (CC0) de src/assets/models/exterior.

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

let grassTex: THREE.CanvasTexture | null = null
function getGrass() {
  if (grassTex) return grassTex
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#6f9a58'
  g.fillRect(0, 0, 256, 256)
  const r = rng(3)
  for (let i = 0; i < 5200; i++) {
    const l = 38 + r() * 20
    g.fillStyle = `hsla(${88 + r() * 22},${34 + r() * 18}%,${l}%,${0.35 + r() * 0.4})`
    g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 3)
  }
  grassTex = new THREE.CanvasTexture(c)
  grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping
  grassTex.colorSpace = THREE.SRGBColorSpace
  grassTex.anisotropy = 8
  return grassTex
}

interface PropProps {
  k: string
  x: number
  z: number
  rot?: number
  /** altura final (m) */
  h?: number
  /** comprimento máximo (maior lado no plano) */
  len?: number
  y?: number
  shadow?: boolean
}

/** Modelo do cenário, escalado uniformemente para uma altura ou comprimento desejado. */
const Prop = memo(function Prop({ k, x, z, rot = 0, h, len, y = 0, shadow = false }: PropProps) {
  const m = useModel(k)
  const obj = useMemo(() => {
    if (!m) return null
    const g = m.root.clone(true)
    let s = 1
    if (h) s = h / (m.size.y || 1)
    if (len) s = len / (Math.max(m.size.x, m.size.z) || 1)
    g.scale.setScalar(s)
    g.traverse((o) => {
      const me = o as THREE.Mesh
      if (me.isMesh) {
        me.castShadow = shadow
        me.receiveShadow = true
      }
    })
    return g
  }, [m, h, len, shadow])
  return obj ? <primitive object={obj} position={[x, y, z]} rotation={[0, rot, 0]} /> : null
})

/** Trecho de cerca de `a` até `b` (no plano XZ), repetindo o módulo da cerca. */
function FenceRun({ ax, az, bx, bz, piece = 2.4 }: { ax: number; az: number; bx: number; bz: number; piece?: number }) {
  const dx = bx - ax
  const dz = bz - az
  const L = Math.hypot(dx, dz)
  const n = Math.max(1, Math.round(L / piece))
  const rot = -Math.atan2(dz, dx)
  const out = []
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    out.push(<Prop key={i} k="exterior/fence" x={ax + dx * t} z={az + dz * t} rot={rot} len={L / n + 0.02} shadow />)
  }
  return <>{out}</>
}

const TREES = ['exterior/tree_oak', 'exterior/tree_fat', 'exterior/tree_oak', 'exterior/tree_pine', 'exterior/tree_fat', 'exterior/tree_autumn', 'exterior/tree_pine_tall']
const CARS = ['exterior/sedan', 'exterior/suv', 'exterior/hatchback_sports', 'exterior/taxi', 'exterior/sedan_sports', 'exterior/suv_luxury', 'exterior/van', 'exterior/delivery_van']
const HOUSES = ['exterior/building_a', 'exterior/building_b', 'exterior/building_c', 'exterior/building_d', 'exterior/building_e', 'exterior/building_f', 'exterior/building_g', 'exterior/building_h']

/** Contexto externo. A disposição depende só do retângulo do apartamento (arredondado), então não "pula" enquanto se desenha. */
export function BuildingContext() {
  const walls = useStore((s) => s.doc.walls)
  const on = useStore((s) => s.doc.settings.buildingContext)
  const b = useMemo(() => bounds(Object.values(walls).flatMap((w) => [w.a, w.b])), [walls])
  const q = 2
  const minX = Math.floor(b.minX / q) * q
  const maxX = Math.ceil(b.maxX / q) * q
  const minZ = Math.floor(b.minY / q) * q
  const maxZ = Math.ceil(b.maxY / q) * q
  const L = useMemo(() => {
    const cx = (minX + maxX) / 2
    const M = 6.5 // recuo lateral/fundos do terreno
    const F = 6 // recuo frontal
    const lot = { x0: minX - M, x1: maxX + M, z0: minZ - M, z1: maxZ + F }
    const walk = { c: lot.z1 + 1.3, w: 2.6 }
    const road = { c: walk.c + walk.w / 2 + 4.2, w: 8.4 }
    const far = { c: road.c + road.w / 2 + 1.3, w: 2.6 }
    const r = rng(Math.round(minX * 7 + maxX * 13 + minZ * 17 + maxZ * 19) + 11)

    // árvores do jardim (fora de uma faixa em volta do prédio)
    const keep = { x0: minX - 4.5, x1: maxX + 4.5, z0: minZ - 4.5, z1: maxZ + 4.5 }
    const trees: { k: string; x: number; z: number; h: number; rot: number }[] = []
    let guard = 0
    while (trees.length < 11 && guard++ < 500) {
      const x = lot.x0 + 1.2 + r() * (lot.x1 - lot.x0 - 2.4)
      const z = lot.z0 + 1.2 + r() * (lot.z1 - lot.z0 - 3.2)
      if (x > keep.x0 && x < keep.x1 && z > keep.z0 && z < keep.z1) continue
      if (z > maxZ - 1 && x > minX - 2 && x < maxX + 2) continue // frente do prédio livre
      if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 3.4)) continue
      trees.push({ k: TREES[Math.floor(r() * TREES.length)], x, z, h: 3.4 + r() * 2.4, rot: r() * 6.28 })
    }
    // árvores da calçada (canteiro entre calçada e terreno é a própria grama)
    const street: { x: number; z: number; h: number }[] = []
    for (let x = lot.x0 - 24; x <= lot.x1 + 24; x += 8.5 + r() * 3) if (x < minX - 2 || x > maxX + 2) street.push({ x, z: walk.c - walk.w / 2 - 0.2, h: 4 + r() * 1.4 })
    // arbustos: cerca-viva na frente (com abertura no caminho) e canteiros junto à fachada
    const hedge: { x: number; z: number; s: number; big: boolean }[] = []
    for (let x = lot.x0 + 0.8; x <= lot.x1 - 0.8; x += 1.5) {
      if (Math.abs(x - cx) < 1.6) continue
      hedge.push({ x, z: lot.z1 - 0.3, s: 0.9 + r() * 0.3, big: r() > 0.4 })
    }
    const beds: { x: number; z: number; flower: boolean; s: number }[] = []
    for (let x = minX + 1.2; x <= maxX - 1.2; x += 1.9 + r() * 1.3) {
      if (Math.abs(x - cx) < 1.4) continue
      beds.push({ x, z: maxZ + 0.95 + r() * 0.3, flower: r() > 0.45, s: 0.8 + r() * 0.5 })
    }
    for (let x = minX + 1.2; x <= maxX - 1.2; x += 3.4 + r() * 2) beds.push({ x, z: minZ - 1.0 - r() * 0.3, flower: false, s: 1 + r() * 0.5 })
    const rocks = Array.from({ length: 7 }, () => {
      const side = r()
      return { x: lot.x0 + 1.5 + r() * (lot.x1 - lot.x0 - 3), z: side > 0.5 ? lot.z0 + 1.5 + r() * 3 : lot.z1 - 3 - r() * 2, big: r() > 0.7, rot: r() * 6.28 }
    }).filter((p) => !(p.x > keep.x0 && p.x < keep.x1 && p.z > keep.z0 && p.z < keep.z1))
    // carros
    const cars: { k: string; x: number; z: number; rot: number }[] = []
    let cxp = lot.x0 - 30
    let i = 0
    while (cxp < lot.x1 + 30) {
      cxp += 7 + r() * 10
      const near = r() > 0.5
      if (r() > 0.72) continue
      // vaga paralela junto ao meio-fio (perto) ou faixa distante
      const zc = near ? road.c - road.w / 2 + 1.5 : road.c + road.w / 2 - 1.5
      cars.push({ k: CARS[(i++ + Math.floor(r() * 3)) % CARS.length], x: cxp, z: zc, rot: near ? Math.PI / 2 : -Math.PI / 2 })
    }
    // vizinhança em frente (do outro lado da rua) e ao fundo
    const houses: { k: string; x: number; z: number; h: number; rot: number }[] = []
    for (let x = lot.x0 - 50; x <= lot.x1 + 50; x += 15) {
      houses.push({ k: HOUSES[Math.floor(r() * HOUSES.length)], x: x + (r() - 0.5) * 2, z: far.c + far.w / 2 + 8.5, h: 7 + r() * 9, rot: Math.PI })
    }
    for (let x = lot.x0 - 50; x <= lot.x1 + 50; x += 16) {
      houses.push({ k: HOUSES[Math.floor(r() * HOUSES.length)], x: x + (r() - 0.5) * 3, z: lot.z0 - 26 - r() * 6, h: 8 + r() * 10, rot: 0 })
    }
    for (let z = lot.z0 - 20; z <= lot.z1 + 40; z += 17) {
      houses.push({ k: HOUSES[Math.floor(r() * HOUSES.length)], x: lot.x0 - 30 - r() * 6, z, h: 8 + r() * 8, rot: Math.PI / 2 })
      houses.push({ k: HOUSES[Math.floor(r() * HOUSES.length)], x: lot.x1 + 30 + r() * 6, z, h: 8 + r() * 8, rot: -Math.PI / 2 })
    }
    const sky: { k: string; x: number; z: number; h: number }[] = []
    for (let a = 0; a < 7; a++) sky.push({ k: a % 2 ? 'exterior/skyscraper_a' : 'exterior/skyscraper_b', x: lot.x0 + (a - 3) * 28 + r() * 8, z: lot.z0 - 90 - r() * 30, h: 40 + r() * 40 })
    // arvoredo distante ao redor
    const forest: { k: string; x: number; z: number; h: number }[] = []
    for (let n = 0; n < 70; n++) {
      const ang = r() * Math.PI * 2
      const rad = 22 + r() * 30
      const x = cx + Math.cos(ang) * rad * 1.5
      const z = (minZ + maxZ) / 2 + Math.sin(ang) * rad * 1.0 - 4
      if (z > lot.z1 - 1 && z < far.c + 14) continue // não invade a rua
      if (x > lot.x0 - 3 && x < lot.x1 + 3 && z > lot.z0 - 3 && z < lot.z1 + 3) continue
      forest.push({ k: TREES[Math.floor(r() * TREES.length)], x, z, h: 5 + r() * 5 })
    }
    const dashes: number[] = []
    for (let x = lot.x0 - 80; x <= lot.x1 + 80; x += 4) dashes.push(x)
    return { lot, walk, road, far, trees, street, hedge, beds, rocks, cars, houses, sky, forest, dashes, cx }
  }, [minX, maxX, minZ, maxZ])

  if (!on) return null
  const { lot, walk, road, far, cx } = L
  const cz = (minZ + maxZ) / 2
  const keepOut = (x: number, z: number, pad: number) => x > b.minX - pad && x < b.maxX + pad && z > b.minY - pad && z < b.maxY + pad
  const grass = getGrass()
  grass.repeat.set(260, 260)
  const W = 1100
  return (
    <group>
      {/* gramado */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.13, cz]} receiveShadow>
        <planeGeometry args={[W, W]} />
        <meshStandardMaterial map={grass} color="#ffffff" roughness={1} />
      </mesh>
      {/* caminho de pedras até a porta */}
      {Array.from({ length: Math.max(0, Math.floor((walk.c - walk.w / 2 - maxZ) / 0.8)) }, (_, i) => (
        <mesh key={i} position={[cx + (i % 2 ? 0.05 : -0.05), -0.115, maxZ + 0.5 + i * 0.8]} receiveShadow>
          <boxGeometry args={[1.15, 0.03, 0.62]} />
          <meshStandardMaterial color="#b9b3a6" roughness={0.95} />
        </mesh>
      ))}
      {/* calçada, meio-fio, rua */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.118, walk.c]} receiveShadow>
        <planeGeometry args={[W, walk.w]} />
        <meshStandardMaterial color="#b8b9b6" roughness={0.95} />
      </mesh>
      <mesh position={[cx, -0.1, walk.c + walk.w / 2 + 0.07]} receiveShadow>
        <boxGeometry args={[W, 0.06, 0.16]} />
        <meshStandardMaterial color="#d2d2cf" roughness={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.125, road.c]} receiveShadow>
        <planeGeometry args={[W, road.w]} />
        <meshStandardMaterial color="#3a3c41" roughness={0.92} />
      </mesh>
      {L.dashes.map((x) => (
        <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, -0.122, road.c]}>
          <planeGeometry args={[2, 0.14]} />
          <meshStandardMaterial color="#e8e2c8" roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[cx, -0.1, far.c - far.w / 2 - 0.07]} receiveShadow>
        <boxGeometry args={[W, 0.06, 0.16]} />
        <meshStandardMaterial color="#d2d2cf" roughness={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.118, far.c]} receiveShadow>
        <planeGeometry args={[W, far.w]} />
        <meshStandardMaterial color="#b8b9b6" roughness={0.95} />
      </mesh>

      {/* cerca nas laterais e nos fundos do terreno */}
      <FenceRun ax={lot.x0} az={lot.z0} bx={lot.x1} bz={lot.z0} />
      <FenceRun ax={lot.x0} az={lot.z0} bx={lot.x0} bz={lot.z1} />
      <FenceRun ax={lot.x1} az={lot.z0} bx={lot.x1} bz={lot.z1} />

      {/* jardim */}
      {L.hedge.map((p, i) => (
        <Prop key={'h' + i} k={p.big ? 'exterior/bush_large' : 'exterior/bush'} x={p.x} z={p.z} h={0.9 * p.s} shadow />
      ))}
      {L.beds
        .filter((p) => !keepOut(p.x, p.z, 0.35))
        .map((p, i) => (
          <Prop key={'b' + i} k={p.flower ? 'exterior/flower_red' : 'exterior/bush'} x={p.x} z={p.z} h={(p.flower ? 0.55 : 0.7) * p.s} shadow />
        ))}
      {L.rocks.map((p, i) => (
        <Prop key={'r' + i} k={p.big ? 'exterior/rock_large' : 'exterior/rock_small'} x={p.x} z={p.z} rot={p.rot} h={p.big ? 0.9 : 0.4} shadow />
      ))}
      {L.trees
        .filter((t) => !keepOut(t.x, t.z, 2.2))
        .map((t, i) => (
          <Prop key={'t' + i} k={t.k} x={t.x} z={t.z} rot={t.rot} h={t.h} shadow />
        ))}
      {L.street.map((t, i) => (
        <Prop key={'s' + i} k={TREES[(i * 3) % 4]} x={t.x} z={t.z} h={t.h} shadow={Math.abs(t.x - cx) < 30} />
      ))}

      {/* rua e vizinhança */}
      {L.cars.map((c, i) => (
        <Prop key={'c' + i} k={c.k} x={c.x} z={c.z} rot={c.rot} len={4.5} shadow={Math.abs(c.x - cx) < 28} />
      ))}
      {L.houses.map((c, i) => (
        <Prop key={'k' + i} k={c.k} x={c.x} z={c.z} rot={c.rot} h={c.h} len={13} />
      ))}
      {L.sky.map((c, i) => (
        <Prop key={'y' + i} k={c.k} x={c.x} z={c.z} h={c.h} len={26} />
      ))}
      {L.forest.map((t, i) => (
        <Prop key={'f' + i} k={t.k} x={t.x} z={t.z} h={t.h} />
      ))}
    </group>
  )
}
