import { useMemo } from 'react'
import * as THREE from 'three'
import { useStore } from '../store/useStore'
import { bounds } from '../utils/geometry'
import { BuildingContext } from './Context'
import { useQuality, useRenderSettings, useSky } from '../render/hooks'

function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

let facadeTex: { map: THREE.CanvasTexture; emi: THREE.CanvasTexture } | null = null
function getFacade() {
  if (facadeTex) return facadeTex
  const W = 128
  const H = 256
  const mk = (lit: boolean) => {
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    const g = c.getContext('2d')!
    g.fillStyle = lit ? '#000' : '#9aa1ab'
    g.fillRect(0, 0, W, H)
    const r = rng(7)
    for (let y = 8; y < H - 10; y += 16)
      for (let x = 8; x < W - 8; x += 16) {
        const on = r() > 0.55
        g.fillStyle = lit ? (on ? (r() > 0.5 ? '#ffd9a0' : '#fff0cf') : '#000') : on ? '#5b6b7e' : '#3d4756'
        g.fillRect(x, y, 9, 10)
      }
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.colorSpace = lit ? THREE.SRGBColorSpace : THREE.SRGBColorSpace
    return t
  }
  facadeTex = { map: mk(false), emi: mk(true) }
  return facadeTex
}

/** Cenário urbano: asfalto e edifícios com janelas que acendem à noite. */
function CityContext() {
  const walls = useStore((s) => s.doc.walls)
  const sky = useSky()
  const b = useMemo(() => bounds(Object.values(walls).flatMap((w) => [w.a, w.b])), [walls])
  const cx = (b.minX + b.maxX) / 2
  const cz = (b.minY + b.maxY) / 2
  const data = useMemo(() => {
    const r = rng(Math.round(cx * 31 + cz * 17) + 5)
    const list: { x: number; z: number; w: number; d: number; h: number; c: string }[] = []
    const half = Math.max(b.maxX - b.minX, b.maxY - b.minY) / 2 + 14
    const cols = ['#c9ccd2', '#b5bac3', '#d8d2c6', '#a9b0ba', '#cfc7bb']
    for (let ring = 0; ring < 5; ring++) {
      const R = half + 8 + ring * 26
      const n = 10 + ring * 6
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r() * 0.3
        const w = 12 + r() * 14
        const d = 12 + r() * 14
        list.push({ x: cx + Math.cos(a) * R * 1.25, z: cz + Math.sin(a) * R, w, d, h: 14 + r() * (28 + ring * 22), c: cols[Math.floor(r() * cols.length)] })
      }
    }
    return list
  }, [b.minX, b.maxX, b.minY, b.maxY, cx, cz])
  const f = getFacade()
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.13, cz]} receiveShadow>
        <planeGeometry args={[1400, 1400]} />
        <meshStandardMaterial color="#7d8187" roughness={0.95} />
      </mesh>
      {data.map((p, i) => (
        <mesh key={i} position={[p.x, p.h / 2 - 0.13, p.z]} castShadow receiveShadow>
          <boxGeometry args={[p.w, p.h, p.d]} />
          <meshStandardMaterial color={p.c} map={f.map} emissive="#ffffff" emissiveMap={f.emi} emissiveIntensity={sky.night * 1.6} roughness={0.7} />
        </mesh>
      ))}
    </group>
  )
}

function OpenField() {
  const walls = useStore((s) => s.doc.walls)
  const b = useMemo(() => bounds(Object.values(walls).flatMap((w) => [w.a, w.b])), [walls])
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(b.minX + b.maxX) / 2, -0.13, (b.minY + b.maxY) / 2]} receiveShadow>
      <planeGeometry args={[2400, 2400]} />
      <meshStandardMaterial color="#6f8a5a" roughness={1} />
    </mesh>
  )
}

/** Cenário externo configurável + neblina de horizonte (visível através das janelas, acompanha a perspectiva). */
export function Outdoor() {
  const q = useQuality()
  const r = useRenderSettings()
  const sky = useSky()
  const on = useStore((s) => s.doc.settings.buildingContext)
  const kind = q.active ? r.outdoor : 'garden'
  const fogCol = useMemo(() => {
    const day = new THREE.Color(r.horizon)
    const dusk = new THREE.Color('#e6a77a')
    const night = new THREE.Color('#0a0e18')
    const c = day.clone()
    c.lerp(dusk, Math.max(0, 1 - Math.abs(sky.alt) / 12) * 0.7 * (sky.alt > -8 ? 1 : 0))
    c.lerp(night, sky.night)
    return c
  }, [r.horizon, sky.alt, sky.night])
  return (
    <>
      {q.active && kind !== 'none' && <fog attach="fog" args={[fogCol, 90, 620]} />}
      {on && kind === 'garden' && <BuildingContext />}
      {on && kind === 'city' && <CityContext />}
      {on && kind === 'open' && <OpenField />}
    </>
  )
}
