import { Html } from '@react-three/drei'
import { memo, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useStore, isCeilingVisible } from '../store/useStore'
import type { Opening, Room, Wall } from '../types'
import { computeExtensions, DEG, roomFloorRect, wallAngle, openingsOfWall, wallLength } from '../utils/geometry'
import { offsetPoly, orient, roomFloorPoly } from '../utils/poly'
import { buildBaseboardGeometry, buildWallGeometry } from '../walls/wallGeometry'
import { getFixedMaterial, getThreeMaterial } from '../materials/textures'
import { entityClick, floorClick } from './interaction'
import { OpeningMesh } from './OpeningMesh'

const SEL = '#e0a458'

function useDispose(g: THREE.BufferGeometry | null) {
  useEffect(() => () => g?.dispose(), [g])
}

// ----------------------------------------------------------------- parede
const WallMesh = memo(function WallMesh({ wall, ext, openings, selected, baseboard, bbH, bbColor, cutH }: { wall: Wall; ext: { a: number; b: number }; openings: Opening[]; selected: boolean; baseboard: boolean; bbH: number; bbColor: string; cutH: number | null }) {
  const geo = useMemo(() => buildWallGeometry(wall, ext, openings, cutH), [wall, ext.a, ext.b, openings, cutH]) // eslint-disable-line react-hooks/exhaustive-deps
  useDispose(geo)
  const bb = useMemo(() => (baseboard ? buildBaseboardGeometry(wall, ext, openings, bbH, true, true) : null), [wall, ext.a, ext.b, openings, baseboard, bbH]) // eslint-disable-line react-hooks/exhaustive-deps
  useDispose(bb)
  const mats = useMemo(() => {
    const top = getThreeMaterial({ id: 'paint-white' })
    return [getThreeMaterial(wall.matA, 'world', { wall: true }), getThreeMaterial(wall.matB, 'world', { wall: true }), top]
  }, [wall.matA, wall.matB])
  const bbMat = useMemo(() => new THREE.MeshStandardMaterial({ color: bbColor, roughness: 0.6 }), [bbColor])
  useEffect(() => () => bbMat.dispose(), [bbMat])
  const cx = (wall.a.x + wall.b.x) / 2
  const cz = (wall.a.y + wall.b.y) / 2
  // O perfil vive no plano XY (u = ao longo da parede, z = espessura). Rotação em Y alinha com a direção a→b.
  const rotY = -wallAngle(wall)
  const selMat = useMemo(() => new THREE.MeshBasicMaterial({ color: SEL, transparent: true, opacity: 0.35, depthWrite: false }), [])
  useEffect(() => () => selMat.dispose(), [selMat])
  return (
    <group position={[cx, 0, cz]} rotation={[0, rotY, 0]} userData={{ kind: 'wall', id: wall.id }}>
      <mesh
        geometry={geo}
        material={mats}
        castShadow
        receiveShadow
        onClick={(e) => entityClick(e, wall.id, 'wall')}
        userData={{ kind: 'wall', id: wall.id }}
      />
      {selected && <mesh geometry={geo} material={selMat} scale={[1.001, cutH != null ? 1.001 : 1.001, 1.06]} />}
      {bb && <mesh geometry={bb} material={bbMat} receiveShadow />}
      {openings
        .filter((o) => cutH == null || (o.type === 'door' ? 0 : o.sill) + o.height <= cutH + 0.001)
        .map((o) => (
          <OpeningMesh key={o.id} o={o} wall={wall} selected={false} />
        ))}
    </group>
  )
})

// ----------------------------------------------------------------- piso e teto
const RoomMesh = memo(function RoomMesh({ room, walls, showCeiling, selected, slab }: { room: Room; walls: Wall[]; showCeiling: boolean; selected: boolean; slab: boolean }) {
  const r = useMemo(() => roomFloorRect(room, walls), [room, walls])
  const w = r.x1 - r.x0
  const d = r.y1 - r.y0
  const cx = (r.x0 + r.x1) / 2
  const cz = (r.y0 + r.y1) / 2
  const floorMat = useMemo(() => getThreeMaterial(room.floor, 'world', { floor: true }), [room.floor])
  const ceilMat = useMemo(() => getThreeMaterial(room.ceiling, 'world', { wall: true }), [room.ceiling])
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(w, d)
    g.rotateX(-Math.PI / 2)
    // UV em metros, ancorado na origem do mundo, para a textura "continuar" entre ambientes
    const uv = g.getAttribute('uv')
    const pos = g.getAttribute('position')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) + cx, pos.getZ(i) + cz)
    return g
  }, [w, d, cx, cz])
  useDispose(geo)
  const ceilGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(w, d)
    g.rotateX(Math.PI / 2)
    const uv = g.getAttribute('uv')
    const pos = g.getAttribute('position')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) + cx, pos.getZ(i) + cz)
    return g
  }, [w, d, cx, cz])
  useDispose(ceilGeo)
  void slab
  return (
    <group position={[cx, 0, cz]}>
      <mesh geometry={geo} material={floorMat} receiveShadow position={[0, 0.001, 0]} onClick={(e) => floorClick(e, room.id)} userData={{ kind: 'room', id: room.id }} />
      {selected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
          <planeGeometry args={[w, d]} />
          <meshBasicMaterial color={SEL} transparent opacity={0.28} depthWrite={false} />
        </mesh>
      )}
      {showCeiling && <mesh geometry={ceilGeo} material={ceilMat} position={[0, room.ceilingHeight, 0]} receiveShadow />}
    </group>
  )
})

// ----------------------------------------------------------------- piso e teto de formato livre
function polyShape(pts: Array<{ x: number; y: number }>) {
  const v = pts.map((p) => new THREE.Vector2(p.x, p.y))
  if (THREE.ShapeUtils.isClockWise(v)) v.reverse()
  return new THREE.Shape(v)
}

const PolyRoomMesh = memo(function PolyRoomMesh({ room, walls, showCeiling, selected }: { room: Room; walls: Wall[]; showCeiling: boolean; selected: boolean }) {
  const floorMat = useMemo(() => getThreeMaterial(room.floor, 'world', { floor: true }), [room.floor])
  const ceilMat = useMemo(() => getThreeMaterial(room.ceiling, 'world', { wall: true }), [room.ceiling])
  const poly = useMemo(() => roomFloorPoly(room, walls), [room, walls])
  const geo = useMemo(() => {
    const g = new THREE.ShapeGeometry(polyShape(poly.map((p) => ({ x: p.x, y: -p.y }))))
    g.rotateX(-Math.PI / 2)
    return g
  }, [poly])
  useDispose(geo)
  const ceilGeo = useMemo(() => {
    const g = new THREE.ShapeGeometry(polyShape(poly))
    g.rotateX(Math.PI / 2)
    return g
  }, [poly])
  useDispose(ceilGeo)
  return (
    <group>
      <mesh geometry={geo} material={floorMat} receiveShadow position={[0, 0.001, 0]} onClick={(e) => floorClick(e, room.id)} userData={{ kind: 'room', id: room.id }} />
      {selected && <mesh geometry={geo} position={[0, 0.004, 0]}><meshBasicMaterial color={SEL} transparent opacity={0.28} depthWrite={false} /></mesh>}
      {showCeiling && <mesh geometry={ceilGeo} material={ceilMat} position={[0, room.ceilingHeight, 0]} receiveShadow />}
    </group>
  )
})

// ----------------------------------------------------------------- conjunto
export function Architecture() {
  const doc = useStore((s) => s.doc)
  const selection = useStore((s) => s.selection)
  const ceilingOverride = useStore((s) => s.ceilingOverride)
  const mode = useStore((s) => s.mode)
  const cutHeight = useStore((s) => s.cutHeight)
  const cutH = mode === 'cut' ? cutHeight : null
  const showCeiling = mode === 'cut' ? false : ceilingOverride !== null ? ceilingOverride : mode === 'walk' || mode === 'render' || mode === 'presentation'
  void isCeilingVisible
  const ext = useMemo(() => computeExtensions(doc.walls), [doc.walls])
  const wallList = useMemo(() => Object.values(doc.walls), [doc.walls])
  const roomList = useMemo(() => Object.values(doc.rooms), [doc.rooms])
  const sel = useMemo(() => new Set(selection), [selection])
  const openingsByWall = useMemo(() => {
    const m: Record<string, Opening[]> = {}
    for (const w of wallList) m[w.id] = openingsOfWall(doc.openings, w.id)
    return m
  }, [wallList, doc.openings])
  const { baseboard, baseboardHeight, baseboardColor } = doc.settings

  return (
    <group>
      {wallList.map((w) => (
        <WallMesh key={w.id} wall={w} ext={ext[w.id] ?? { a: 0, b: 0 }} openings={openingsByWall[w.id]} selected={sel.has(w.id)} baseboard={baseboard} bbH={baseboardHeight} bbColor={baseboardColor} cutH={cutH} />
      ))}
      {roomList.map((r) =>
        r.poly && r.poly.length >= 3 ? (
          <PolyRoomMesh key={r.id} room={r} walls={wallList} showCeiling={showCeiling} selected={sel.has(r.id)} />
        ) : (
          <RoomMesh key={r.id} room={r} walls={wallList} showCeiling={showCeiling} selected={sel.has(r.id)} slab={doc.settings.floorSlab} />
        ),
      )}
      {/* laje externa sob o apartamento */}
      <Slab />
      {/* seleção de aberturas */}
      {Object.values(doc.openings)
        .filter((o) => sel.has(o.id))
        .map((o) => {
          const w = doc.walls[o.wallId]
          if (!w) return null
          return (
            <group key={`s-${o.id}`} position={[(w.a.x + w.b.x) / 2, 0, (w.a.y + w.b.y) / 2]} rotation={[0, -wallAngle(w), 0]}>
              <mesh position={[o.offset - Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) / 2, (o.type === 'door' ? 0 : o.sill) + o.height / 2, 0]}>
                <boxGeometry args={[o.width + 0.04, o.height + 0.04, w.thickness + 0.04]} />
                <meshBasicMaterial color={SEL} transparent opacity={0.3} depthWrite={false} />
              </mesh>
              {(mode === 'edit' || mode === 'maquete' || mode === 'cut') && (
                <Html center position={[o.offset - wallLength(w) / 2, (o.type === 'door' ? 0 : o.sill) + o.height + 0.22, 0]} style={{ pointerEvents: 'none' }} zIndexRange={[20, 0]}>
                  <div className="whitespace-nowrap rounded bg-black/75 px-2 py-0.5 text-[11px] text-white" data-testid="opening-label">
                    ← {Math.round((o.offset - o.width / 2) * 100)} cm · {Math.round((wallLength(w) - o.offset - o.width / 2) * 100)} cm →
                    {o.type === 'window' && <> · chão {Math.round(o.sill * 100)} cm</>}
                  </div>
                </Html>
              )}
            </group>
          )
        })}
    </group>
  )
}

function Slab() {
  const doc = useStore((s) => s.doc)
  const geos = useMemo(() => {
    const rooms = Object.values(doc.rooms)
    const walls = Object.values(doc.walls)
    const out: THREE.BufferGeometry[] = []
    rooms.forEach((r, i) => {
      const fp = orient(roomFloorPoly(r, walls))
      const outer = offsetPoly(fp, -0.25)
      const g = new THREE.ExtrudeGeometry(polyShape(outer.map((p) => ({ x: p.x, y: -p.y }))), { depth: 0.12, bevelEnabled: false })
      g.rotateX(-Math.PI / 2)
      g.translate(0, -0.12 - i * 0.0003, 0)
      out.push(g)
    })
    return out
  }, [doc.rooms, doc.walls])
  useEffect(() => () => geos.forEach((g) => g.dispose()), [geos])
  const rect = useMemo(() => {
    if (geos.length) return null
    const pts: number[] = []
    for (const w of Object.values(doc.walls)) pts.push(w.a.x, w.a.y, w.b.x, w.b.y)
    if (!pts.length) return null
    const xs = pts.filter((_, i) => i % 2 === 0)
    const ys = pts.filter((_, i) => i % 2 === 1)
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
  }, [doc.walls, geos.length])
  if (!doc.settings.floorSlab) return null
  const mat = getFixedMaterial('slab')
  return (
    <group>
      {geos.map((g, i) => (
        <mesh key={i} geometry={g} material={mat} receiveShadow />
      ))}
      {rect && (
        <mesh position={[(rect.x0 + rect.x1) / 2, -0.06, (rect.y0 + rect.y1) / 2]} receiveShadow>
          <boxGeometry args={[rect.x1 - rect.x0 + 0.5, 0.12, rect.y1 - rect.y0 + 0.5]} />
          <primitive object={mat} attach="material" />
        </mesh>
      )}
    </group>
  )
}

void DEG
