import { useMemo } from 'react'
import { useStore } from '../store/useStore'
import { bounds } from '../utils/geometry'

/** Contexto externo: gramado, calçada e prédios vizinhos para a apresentação da fachada. */
export function BuildingContext() {
  const walls = useStore((s) => s.doc.walls)
  const on = useStore((s) => s.doc.settings.buildingContext)
  const mode = useStore((s) => s.mode)
  const b = useMemo(() => bounds(Object.values(walls).flatMap((w) => [w.a, w.b])), [walls])
  const cx = (b.minX + b.maxX) / 2
  const cz = (b.minY + b.maxY) / 2
  const w = b.maxX - b.minX
  const d = b.maxY - b.minY
  if (!on) return null
  const neighbors = [
    { x: cx - w / 2 - 6, z: cz, sx: 5, sz: d + 6, h: 12 },
    { x: cx + w / 2 + 6, z: cz, sx: 5, sz: d + 4, h: 9 },
    { x: cx, z: cz - d / 2 - 8, sx: w + 14, sz: 5, h: 15 },
  ]
  return (
    <group visible={mode !== 'edit' || true}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.13, cz]} receiveShadow>
        <planeGeometry args={[220, 220]} />
        <meshStandardMaterial color="#6f8a5e" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.125, b.maxY + 4.2]} receiveShadow>
        <planeGeometry args={[220, 4]} />
        <meshStandardMaterial color="#8e9096" roughness={0.95} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.12, b.maxY + 9]} receiveShadow>
        <planeGeometry args={[220, 6]} />
        <meshStandardMaterial color="#3b3d42" roughness={0.9} />
      </mesh>
      {neighbors.map((n, i) => (
        <mesh key={i} position={[n.x, n.h / 2 - 0.12, n.z - (i === 2 ? 0 : 0)]} castShadow receiveShadow>
          <boxGeometry args={[n.sx, n.h, n.sz]} />
          <meshStandardMaterial color={['#c9c4ba', '#b8bcc2', '#d3cdc2'][i]} roughness={0.9} />
        </mesh>
      ))}
    </group>
  )
}
