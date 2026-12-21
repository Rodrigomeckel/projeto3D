import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { Sky } from '@react-three/drei'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { useStore } from '../store/useStore'
import { bounds } from '../utils/geometry'

/** Posição do sol conforme a hora (0-24). Norte do projeto = -Z. */
export function sunVector(hour: number): [number, number, number] {
  const t = ((hour - 6) / 12) * Math.PI // 6h → 0, 18h → π
  const elev = Math.sin(t)
  const az = Math.cos(t)
  return [az * 30, Math.max(elev, -0.2) * 30, -8]
}

/** Reflexos de ambiente gerados localmente (sem baixar HDR da internet). */
function LocalEnv({ intensity }: { intensity: number }) {
  const { gl, scene } = useThree()
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl)
    const env = new RoomEnvironment()
    const rt = pm.fromScene(env, 0.04)
    scene.environment = rt.texture
    return () => {
      scene.environment = null
      rt.dispose()
      pm.dispose()
      env.dispose()
    }
  }, [gl, scene])
  useEffect(() => {
    scene.environmentIntensity = intensity
  }, [scene, intensity])
  return null
}

export function Lighting({ quality }: { quality: 'edit' | 'high' }) {
  const night = useStore((s) => s.night)
  const hour0 = useStore((s) => s.doc.settings.hour)
  const hour = night ? 22 : hour0 < 18 && hour0 > 6 ? hour0 : hour0
  const sunI = useStore((s) => s.doc.settings.sunIntensity)
  const amb = useStore((s) => s.doc.settings.ambient)
  const walls = useStore((s) => s.doc.walls)
  const [sx, sy, sz] = sunVector(hour)
  const day = sy > 0.5
  const c = useMemo(() => {
    const pts = Object.values(walls).flatMap((w) => [w.a, w.b])
    const b = bounds(pts)
    return { cx: (b.minX + b.maxX) / 2, cz: (b.minY + b.maxY) / 2, r: Math.max(b.maxX - b.minX, b.maxY - b.minY, 6) }
  }, [walls])
  const warm = hour < 8 || hour > 17
  const sunColor = warm ? '#ffcf9a' : '#fff6e8'
  const dayFactor = Math.min(1, Math.max(0, (sy + 2) / 12))
  const mapSize = quality === 'high' ? 4096 : 2048
  return (
    <>
      <ambientLight intensity={amb * (0.25 + dayFactor * 0.6)} color={day ? '#f3f6ff' : '#6e7fb0'} />
      <hemisphereLight args={[day ? '#cfe3ff' : '#2a3350', '#6b5c4a', 0.35 * (0.3 + dayFactor)]} />
      <directionalLight
        position={[c.cx + sx, Math.max(sy, 1.5), c.cz + sz]}
        color={sunColor}
        intensity={sunI * 2.6 * dayFactor}
        castShadow
        shadow-mapSize={[mapSize, mapSize]}
        shadow-camera-left={-(c.r * 0.75 + 7)}
        shadow-camera-right={c.r * 0.75 + 7}
        shadow-camera-top={c.r * 0.75 + 7}
        shadow-camera-bottom={-(c.r * 0.75 + 7)}
        shadow-camera-near={1}
        shadow-camera-far={90}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        target-position={[c.cx, 0, c.cz]}
      />
      <Sky distance={450000} sunPosition={[sx, Math.max(sy, -5), sz]} turbidity={day ? 4 : 10} rayleigh={day ? 1.2 : 3} mieCoefficient={0.005} mieDirectionalG={0.8} />
      <LocalEnv intensity={0.25 + dayFactor * 0.5} />
    </>
  )
}
