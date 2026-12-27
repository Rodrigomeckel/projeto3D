import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, PointerLockControls } from '@react-three/drei'
import * as THREE from 'three'
import { useStore, WALK_ZOOM } from '../store/useStore'
import { focalToFov, useRenderUI } from '../render/ui'
import { bounds, closestOnSegment } from '../utils/geometry'
import { sceneApi } from '../scene/sceneApi'

function useBox() {
  const walls = useStore((s) => s.doc.walls)
  return useMemo(() => {
    const b = bounds(Object.values(walls).flatMap((w) => [w.a, w.b]))
    const cx = (b.minX + b.maxX) / 2
    const cz = (b.minY + b.maxY) / 2
    const w = Math.max(b.maxX - b.minX, 4)
    const d = Math.max(b.maxY - b.minY, 4)
    return { cx, cz, w, d, r: Math.max(w, d), b }
  }, [walls])
}

export function CameraRig() {
  const mode = useStore((s) => s.mode)
  return mode === 'walk' ? <WalkRig /> : <OrbitRig />
}

function OrbitRig() {
  const { camera } = useThree()
  const ref = useRef<any>(null)
  const box = useBox()
  const cmd = useStore((s) => s.cameraCmd)
  const dragging = useStore((s) => s.dragging)
  const tool = useStore((s) => s.tool)
  const views = useStore((s) => s.doc.views)
  const mode = useStore((s) => s.mode)
  const initial = useRef(false)

  const go = (pos: [number, number, number], target: [number, number, number]) => {
    camera.position.set(...pos)
    if (ref.current) {
      ref.current.target.set(...target)
      ref.current.update()
    }
    camera.lookAt(...target)
  }

  useEffect(() => {
    if (!initial.current) {
      initial.current = true
      go([box.cx + box.r * 0.9, box.r * 0.85, box.cz + box.r * 1.1], [box.cx, 0.8, box.cz])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    sceneApi.controls = ref.current
    return () => {
      sceneApi.controls = null
    }
  })

  useEffect(() => {
    if (!cmd) return
    const { cx, cz, r, b } = box
    switch (cmd.name) {
      case 'top':
        go([cx, r * 1.7, cz + 0.001], [cx, 0, cz])
        break
      case 'iso':
        go([cx + r * 1.0, r * 1.0, cz + r * 1.0], [cx, 0.5, cz])
        break
      case 'front':
        go([cx, 1.4, cz + r * 1.8], [cx, 1.3, cz])
        break
      case 'side':
        go([cx + r * 1.8, 1.4, cz], [cx, 1.3, cz])
        break
      case 'facade':
        go([cx + r * 0.35, 1.7, b.maxY + r * 1.1], [cx, 1.4, cz])
        break
      case 'interior': {
        const rooms = Object.values(useStore.getState().doc.rooms)
        const big = rooms.sort((a, b) => b.w * b.d - a.w * a.d)[0]
        if (big) {
          // canto do maior ambiente, na altura dos olhos, olhando para o centro
          const px = big.x + 0.5
          const pz = big.y + big.d - 0.5
          go([px, 1.6, pz], [big.x + big.w / 2, 1.0, big.y + big.d / 2])
        } else go([cx, 2.2, cz + 0.001], [cx, 1.2, cz - 1.2])
        break
      }
      case 'fit':
        go([cx + r * 0.9, r * 0.85, cz + r * 1.1], [cx, 0.8, cz])
        break
      case 'view': {
        const v = views.find((x) => x.id === cmd.id)
        if (v) go(v.position, v.target)
        break
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cmd])

  const autoRotate = mode === 'presentation'
  return (
    <OrbitControls
      ref={ref}
      makeDefault
      enableDamping
      dampingFactor={0.12}
      minDistance={0.5}
      maxDistance={120}
      maxPolarAngle={Math.PI * 0.499}
      enabled={!dragging}
      autoRotate={autoRotate}
      autoRotateSpeed={0.6}
      mouseButtons={{ LEFT: tool === 'select' || tool === 'place' || tool === 'paint' || tool === 'erase' || tool === 'door' || tool === 'window' ? THREE.MOUSE.ROTATE : THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }}
    />
  )
}

// -------------------------------------------------------------- passeio virtual
/** Campo de visão do passeio: a lente do renderizador (45° por padrão) dividida pelo zoom. */
const walkFov = (zoom: number) => (Math.atan(Math.tan((focalToFov(useRenderUI.getState().focal) * Math.PI) / 360) / zoom) * 360) / Math.PI

function WalkRig() {
  const { camera, gl } = useThree()
  const box = useBox()
  const walls = useStore((s) => s.doc.walls)
  const keys = useRef<Record<string, boolean>>({})
  const vel = useRef(new THREE.Vector3())
  const bob = useRef(0)
  const tour = useRef<{ pts: THREE.Vector3[]; i: number } | null>(null)

  useEffect(() => {
    const s = useStore.getState()
    const rooms = Object.values(s.doc.rooms)
    const start = rooms[0] ? { x: rooms[0].x + rooms[0].w / 2, z: rooms[0].y + rooms[0].d / 2 } : { x: box.cx, z: box.cz }
    camera.position.set(start.x, s.walk.eye, start.z)
    camera.rotation.set(0, 0, 0)
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      keys.current[e.code] = true
    }
    const up = (e: KeyboardEvent) => (keys.current[e.code] = false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const wallList = useMemo(() => Object.values(walls), [walls])

  useFrame((_, dt) => {
    const s = useStore.getState()
    if (s.walkTour) {
      if (!tour.current) {
        const rooms = Object.values(s.doc.rooms)
        const ops = Object.values(s.doc.openings).filter((o) => o.type === 'door')
        const pts: THREE.Vector3[] = []
        const c = (r: (typeof rooms)[number]) => new THREE.Vector3(r.x + r.w / 2, s.walk.eye, r.y + r.d / 2)
        const doorPos = (o: (typeof ops)[number]) => {
          const w = s.doc.walls[o.wallId]
          if (!w) return null
          const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1
          const t = o.offset / L
          return new THREE.Vector3(w.a.x + (w.b.x - w.a.x) * t, s.walk.eye, w.a.y + (w.b.y - w.a.y) * t)
        }
        rooms.forEach((r, n) => {
          const a = c(r)
          if (n > 0) {
            const prev = pts[pts.length - 1]
            let best: THREE.Vector3 | null = null
            let bd = Infinity
            for (const o of ops) {
              const p = doorPos(o)
              if (p && p.distanceTo(prev) + p.distanceTo(a) < bd) {
                bd = p.distanceTo(prev) + p.distanceTo(a)
                best = p
              }
            }
            if (best) pts.push(best)
          }
          pts.push(a)
        })
        if (pts.length === 0) pts.push(new THREE.Vector3(box.cx, s.walk.eye, box.cz))
        camera.position.copy(pts[0])
        tour.current = { pts, i: 1 }
      }
      const T = tour.current
      const target = T.pts[Math.min(T.i, T.pts.length - 1)]
      const to = target.clone().sub(camera.position)
      to.y = 0
      if (to.length() < 0.15) T.i = T.i >= T.pts.length - 1 ? 0 : T.i + 1
      else {
        const want = Math.atan2(-to.x, -to.z)
        const cur = camera.rotation.y
        let dy = want - cur
        while (dy > Math.PI) dy -= Math.PI * 2
        while (dy < -Math.PI) dy += Math.PI * 2
        camera.rotation.order = 'YXZ'
        camera.rotation.y = cur + dy * Math.min(1, dt * 2.5)
        camera.rotation.x = 0
        if (Math.abs(dy) < 0.6) camera.position.add(to.normalize().multiplyScalar(Math.min(s.walk.speed * 0.8 * dt, to.length())))
      }
      camera.position.y = s.walk.eye
      return
    }
    tour.current = null
    const k = keys.current
    const sprint = k['ShiftLeft'] || k['ShiftRight'] ? 1.8 : 1
    const speed = s.walk.speed * sprint
    const fwd = (k['KeyW'] || k['ArrowUp'] ? 1 : 0) - (k['KeyS'] || k['ArrowDown'] ? 1 : 0)
    const strafe = (k['KeyD'] || k['ArrowRight'] ? 1 : 0) - (k['KeyA'] || k['ArrowLeft'] ? 1 : 0)
    const dir = new THREE.Vector3()
    camera.getWorldDirection(dir)
    dir.y = 0
    dir.normalize()
    const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize()
    const wish = dir.multiplyScalar(fwd).add(right.multiplyScalar(strafe))
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(speed)
    vel.current.lerp(wish, Math.min(1, dt * 10))
    const step = vel.current.clone().multiplyScalar(dt)
    const radius = 0.22
    const tryMove = (dx: number, dz: number) => {
      const nx = camera.position.x + dx
      const nz = camera.position.z + dz
      for (const w of wallList) {
        const c = closestOnSegment({ x: nx, y: nz }, w.a, w.b)
        if (c.dist < w.thickness / 2 + radius) {
          // permite atravessar vãos de porta
          const o = Object.values(s.doc.openings).find((op) => op.wallId === w.id && op.type === 'door' && Math.abs(op.offset - c.along) < op.width / 2 - 0.1)
          if (!o) return false
        }
      }
      camera.position.x = nx
      camera.position.z = nz
      return true
    }
    if (step.lengthSq() > 0) {
      if (!tryMove(step.x, step.z)) {
        tryMove(step.x, 0)
        tryMove(0, step.z)
      }
      bob.current += dt * speed * 4
    }
    const bobY = step.lengthSq() > 0 ? Math.sin(bob.current) * 0.012 : 0
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, s.walk.eye + bobY, Math.min(1, dt * 8))
  })

  const lockRef = useRef<any>(null)
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if ((e.target as HTMLElement)?.closest?.('#walk-start')) lockRef.current?.lock()
    }
    window.addEventListener('click', onClick)
    return () => window.removeEventListener('click', onClick)
  }, [])
  // zoom pela rodinha: muda a lente, sem tirar a câmera do lugar (não atravessa paredes)
  useEffect(() => {
    const setZoom = (zoom: number) => {
      const s = useStore.getState()
      s.set({ walk: { ...s.walk, zoom: THREE.MathUtils.clamp(zoom, WALK_ZOOM.min, WALK_ZOOM.max) } })
    }
    // com o mouse preso os eventos vêm do canvas; solto, só valem sobre a cena (não sobre os painéis)
    const inScene = (e: Event) => document.pointerLockElement === gl.domElement || e.target === gl.domElement
    const onWheel = (e: WheelEvent) => {
      if (!inScene(e)) return
      e.preventDefault()
      const px = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY // alguns navegadores informam em linhas
      setZoom(useStore.getState().walk.zoom * Math.exp(-THREE.MathUtils.clamp(px, -240, 240) * 0.0016))
    }
    const onMiddle = (e: MouseEvent) => {
      if (e.button !== 1 || !inScene(e)) return
      e.preventDefault()
      setZoom(1)
    }
    setZoom(1)
    window.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('mousedown', onMiddle)
    return () => {
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('mousedown', onMiddle)
      ;(camera as THREE.PerspectiveCamera).fov = walkFov(1)
      ;(camera as THREE.PerspectiveCamera).updateProjectionMatrix()
    }
  }, [camera, gl])
  // prioridade -2: roda antes da correção de perspectiva do renderizador
  useFrame((_, dt) => {
    const cam = camera as THREE.PerspectiveCamera
    const zoom = useStore.getState().walk.zoom
    // aproximado, o olhar fica mais lento para continuar fácil de controlar
    if (lockRef.current) lockRef.current.pointerSpeed = Math.min(1, 1 / zoom)
    const want = walkFov(zoom)
    if (Math.abs(cam.fov - want) < 0.01) return
    cam.fov = THREE.MathUtils.damp(cam.fov, want, 14, Math.min(dt, 0.1))
    cam.updateProjectionMatrix()
  }, -2)

  return <PointerLockControls ref={lockRef} onLock={() => useStore.getState().set({ walkLocked: true })} onUnlock={() => useStore.getState().set({ walkLocked: false })} domElement={gl.domElement} />
}
