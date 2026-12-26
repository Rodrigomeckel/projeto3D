import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { useStore } from '../store/useStore'
import { bounds } from '../utils/geometry'
import { photo } from '../materials/photos'
import { useQuality, useSky } from '../render/hooks'
import { GROUND_Y, buildPlanting, lawnGeometry, rng, vegMaterials, type BushSpec, type LineSpec, type PlantingSpec, type TreeSpec } from './vegetation'

// Cenário externo: gramado, árvores, arbustos e cercas-vivas (vegetação procedural), caminho, calçada e rua.

/** Piso de concreto/asfalto do cenário, com a foto PBR repetida em escala real. */
function paving(color: string, w: number, d: number, tile = 2) {
  const map = new THREE.Texture(photo('concrete_c') ?? undefined)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  map.repeat.set(w / tile, d / tile)
  if (map.image) map.needsUpdate = true
  return new THREE.MeshStandardMaterial({ color, map: map.image ? map : null, roughness: 0.95, metalness: 0 })
}

let pavingCache: { walk: THREE.Material; road: THREE.Material; stone: THREE.Material } | null = null
const W = 1100
const pavings = () =>
  (pavingCache ??= { walk: paving('#d6d6d2', W, 2.6), road: paving('#5c5e63', W, 8.4, 3), stone: paving('#dcd6c8', 1.15, 0.62, 1.2) })

const noRay = () => null

/** Contexto externo. A disposição depende só do retângulo do apartamento (arredondado), então não "pula" enquanto se desenha. */
export function BuildingContext() {
  const walls = useStore((s) => s.doc.walls)
  const on = useStore((s) => s.doc.settings.buildingContext)
  const sky = useSky()
  const quality = useQuality()
  const density = !quality.active || quality.level === 'fast' ? 0.45 : quality.level === 'medium' ? 0.7 : 1
  const b = useMemo(() => bounds(Object.values(walls).flatMap((w) => [w.a, w.b])), [walls])
  // o jardim só é refeito quando o contorno do apartamento para de mudar (arrastar paredes continua fluido)
  const now = [b.minX, b.maxX, b.minY, b.maxY].map((v) => Math.round(v * 10) / 10).join()
  const [settled, setSettled] = useState(now)
  useEffect(() => {
    const t = setTimeout(() => setSettled(now), 450)
    return () => clearTimeout(t)
  }, [now])
  const [bx0, bx1, bz0, bz1] = useMemo(() => settled.split(',').map(Number), [settled])
  const q = 2
  const minX = Math.floor(bx0 / q) * q
  const maxX = Math.ceil(bx1 / q) * q
  const minZ = Math.floor(bz0 / q) * q
  const maxZ = Math.ceil(bz1 / q) * q

  const L = useMemo(() => {
    const cx = (minX + maxX) / 2
    const cz = (minZ + maxZ) / 2
    const M = 6.5 // recuo lateral/fundos do terreno
    const F = 6 // recuo frontal
    const lot = { x0: minX - M, x1: maxX + M, z0: minZ - M, z1: maxZ + F }
    const walk = { c: lot.z1 + 1.3, w: 2.6 }
    const road = { c: walk.c + walk.w / 2 + 4.2, w: 8.4 }
    const far = { c: road.c + road.w / 2 + 1.3, w: 2.6 }
    const r = rng(Math.round(minX * 7 + maxX * 13 + minZ * 17 + maxZ * 19) + 11)
    const inRect = (x: number, z: number, x0: number, x1: number, z0: number, z1: number) => x > x0 && x < x1 && z > z0 && z < z1
    const onStreet = (z: number) => z > walk.c - walk.w / 2 - 0.6 && z < far.c + far.w / 2 + 0.8

    /** sorteia árvores numa área, respeitando espaçamento mínimo e zonas proibidas */
    const scatter = (list: TreeSpec[], n: number, x0: number, x1: number, z0: number, z1: number, gap: number, h0: number, h1: number, ban: (x: number, z: number) => boolean, others: TreeSpec[] = []) => {
      let guard = 0
      let made = 0
      while (made < n && guard++ < n * 30) {
        const x = x0 + r() * (x1 - x0)
        const z = z0 + r() * (z1 - z0)
        if (ban(x, z)) continue
        if (list.some((t) => Math.hypot(t.x - x, t.z - z) < gap) || others.some((t) => Math.hypot(t.x - x, t.z - z) < gap)) continue
        list.push({ x, z, h: h0 + r() * (h1 - h0) })
        made++
      }
    }

    // jardim: poucas árvores detalhadas, longe das paredes e da frente
    const near: TreeSpec[] = []
    scatter(near, 7, lot.x0 + 0.9, lot.x1 - 0.9, lot.z0 + 0.9, lot.z1 - 2, 3.6, 3.2, 4.8, (x, z) => inRect(x, z, minX - 3.6, maxX + 3.6, minZ - 3.6, maxZ + 3.6) || (z > maxZ - 1 && x > minX - 2 && x < maxX + 2))
    // logo depois da cerca-viva (é o que se vê pelas janelas) e na calçada
    const mid: TreeSpec[] = []
    scatter(mid, 34, lot.x0 - 9, lot.x1 + 9, lot.z0 - 9, lot.z1, 3.2, 4.6, 7.5, (x, z) => inRect(x, z, lot.x0 - 1.6, lot.x1 + 1.6, lot.z0 - 1.6, lot.z1 + 4))
    for (let x = lot.x0 - 24; x <= lot.x1 + 24; x += 8.5 + r() * 3) if (x < minX - 2 || x > maxX + 2) mid.push({ x, z: walk.c - walk.w / 2 - 0.3, h: 3.8 + r() * 1.3 })
    scatter(mid, 22, lot.x0 - 18, lot.x1 + 18, far.c + 2.4, far.c + 11, 3.8, 5, 8, () => false)
    // arvoredo distante fechando o horizonte
    const farTrees: TreeSpec[] = []
    const ring = (n: number, r0: number, r1: number) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r() * 0.12
        const rad = r0 + r() * (r1 - r0)
        const x = cx + Math.cos(a) * (rad + (maxX - minX) / 2)
        const z = cz + Math.sin(a) * (rad + (maxZ - minZ) / 2)
        if (onStreet(z)) continue
        farTrees.push({ x, z, h: 6.5 + r() * 5.5 })
      }
    }
    ring(46, 19, 27)
    ring(62, 29, 42)
    ring(70, 46, 66)

    // cercas-vivas no perímetro, com abertura no caminho da frente
    const hedges: LineSpec[] = [
      { ax: lot.x0, az: lot.z0, bx: lot.x1, bz: lot.z0, h: 1.5, t: 0.6 },
      { ax: lot.x0, az: lot.z0, bx: lot.x0, bz: lot.z1, h: 1.45, t: 0.55 },
      { ax: lot.x1, az: lot.z0, bx: lot.x1, bz: lot.z1, h: 1.45, t: 0.55 },
      { ax: lot.x0, az: lot.z1, bx: cx - 1.3, bz: lot.z1, h: 0.75, t: 0.45 },
      { ax: cx + 1.3, az: lot.z1, bx: lot.x1, bz: lot.z1, h: 0.75, t: 0.45 },
    ]
    // canteiros junto à fachada e tufos soltos no jardim
    const bushes: BushSpec[] = []
    for (let x = minX + 0.9; x <= maxX - 0.9; x += 1.3 + r() * 1.1) {
      if (Math.abs(x - cx) < 1.4) continue
      bushes.push({ x, z: maxZ + 0.85 + r() * 0.25, r: 0.24 + r() * 0.12, flower: r() > 0.45 })
    }
    for (let x = minX + 1.1; x <= maxX - 1.1; x += 2.6 + r() * 1.8) bushes.push({ x, z: minZ - 1.15 - r() * 0.3, r: 0.28 + r() * 0.14, flower: r() > 0.75 })
    for (let x = lot.x0 + 1.1; x <= lot.x1 - 1.1; x += 1.7 + r() * 2.4) bushes.push({ x, z: lot.z0 + 0.75 + r() * 0.3, r: 0.34 + r() * 0.26, flower: r() > 0.7 })
    for (let z = lot.z0 + 2; z <= lot.z1 - 1.4; z += 2.4 + r() * 2.6) {
      bushes.push({ x: lot.x0 + 0.75 + r() * 0.3, z, r: 0.3 + r() * 0.24, flower: r() > 0.75 })
      bushes.push({ x: lot.x1 - 0.75 - r() * 0.3, z: z + r(), r: 0.3 + r() * 0.24, flower: r() > 0.75 })
    }

    const area = (maxX - minX + 11) * (maxZ - minZ + 11) - (maxX - minX) * (maxZ - minZ)
    const dashes: number[] = []
    for (let x = lot.x0 - 80; x <= lot.x1 + 80; x += 4) dashes.push(x)
    return { lot, walk, road, far, near, mid, farTrees, hedges, bushes, grassCount: Math.round(Math.min(9000, area * 13)), dashes, cx, cz }
  }, [minX, maxX, minZ, maxZ])

  const veg = useMemo(() => {
    if (!on) return null
    const clear = (x: number, z: number, pad: number) => !(x > bx0 - pad && x < bx1 + pad && z > bz0 - pad && z < bz1 + pad)
    const spec: PlantingSpec = {
      density,
      seed: Math.round(minX * 7 + maxX * 13 + minZ * 17 + maxZ * 19) + 29,
      near: L.near.filter((t) => clear(t.x, t.z, 2.2)),
      mid: L.mid,
      far: L.farTrees,
      bushes: L.bushes.filter((p) => clear(p.x, p.z, p.r * 0.9 + 0.12)),
      hedges: L.hedges,
      grass: {
        x0: minX - 5.5,
        x1: maxX + 5.5,
        z0: minZ - 5.5,
        z1: Math.min(L.lot.z1 - 0.4, maxZ + 5.5),
        count: L.grassCount,
        ok: (x, z) => clear(x, z, 0.22) && !(z > maxZ - 0.5 && Math.abs(x - L.cx) < 0.75),
      },
    }
    return { geo: buildPlanting(spec), mats: vegMaterials(), lawn: lawnGeometry() }
  }, [on, L, density, bx0, bx1, bz0, bz1, minX, maxX, minZ, maxZ])

  useEffect(
    () => () => {
      if (!veg) return
      Object.values(veg.geo).forEach((g) => g?.dispose())
      veg.lawn.dispose()
    },
    [veg],
  )

  // o leve brilho das folhas só existe com luz do dia
  useEffect(() => {
    if (!veg) return
    const { leafA, leafB, leafC, flower, grass } = veg.mats
    for (const m of [leafA, leafB, leafC, flower, grass]) m.emissiveIntensity = (m.userData.glow as number) * (1 - sky.night)
  }, [veg, sky.night])

  if (!on || !veg) return null
  const { walk, road, far, cx, cz } = L
  const { geo, mats } = veg
  const pv = pavings()
  const plant = (g: THREE.BufferGeometry | null, m: THREE.Material, cast: boolean, receive = false) => (g ? <mesh geometry={g} material={m} castShadow={cast} receiveShadow={receive} raycast={noRay} /> : null)
  return (
    <group>
      {/* gramado */}
      <mesh geometry={veg.lawn} material={mats.lawn} position={[cx, GROUND_Y, cz]} receiveShadow raycast={noRay} />
      {/* vegetação */}
      {plant(geo.trunks, mats.bark, true, true)}
      {plant(geo.nearA, mats.leafA, true)}
      {plant(geo.nearB, mats.leafB, true)}
      {plant(geo.distA, mats.leafA, false)}
      {plant(geo.distB, mats.leafB, false)}
      {plant(geo.bush, mats.leafC, true)}
      {plant(geo.flower, mats.flower, false)}
      {plant(geo.core, mats.core, true)}
      {plant(geo.grass, mats.grass, false, true)}
      {/* caminho de pedras até a porta */}
      {Array.from({ length: Math.max(0, Math.floor((walk.c - walk.w / 2 - maxZ) / 0.8)) }, (_, i) => (
        <mesh key={i} position={[cx + (i % 2 ? 0.05 : -0.05), -0.115, maxZ + 0.5 + i * 0.8]} material={pv.stone} receiveShadow>
          <boxGeometry args={[1.15, 0.03, 0.62]} />
        </mesh>
      ))}
      {/* calçada, meio-fio, rua */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.118, walk.c]} material={pv.walk} receiveShadow>
        <planeGeometry args={[W, walk.w]} />
      </mesh>
      <mesh position={[cx, -0.1, walk.c + walk.w / 2 + 0.07]} receiveShadow>
        <boxGeometry args={[W, 0.06, 0.16]} />
        <meshStandardMaterial color="#c4c4c0" roughness={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.125, road.c]} material={pv.road} receiveShadow>
        <planeGeometry args={[W, road.w]} />
      </mesh>
      {L.dashes.map((x) => (
        <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, -0.122, road.c]}>
          <planeGeometry args={[2, 0.14]} />
          <meshStandardMaterial color="#d8d3ba" roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[cx, -0.1, far.c - far.w / 2 - 0.07]} receiveShadow>
        <boxGeometry args={[W, 0.06, 0.16]} />
        <meshStandardMaterial color="#c4c4c0" roughness={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.118, far.c]} material={pv.walk} receiveShadow>
        <planeGeometry args={[W, far.w]} />
      </mesh>
    </group>
  )
}
