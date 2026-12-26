import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Sky, Stars } from '@react-three/drei'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import { useStore } from '../store/useStore'
import { bounds } from '../utils/geometry'
import { pointInPoly, polyCentroid, roomPoly } from '../utils/poly'
import { useQuality, useRenderSettings, useSky } from '../render/hooks'
import { getThreeMaterial, setEnvForCustom, setGlassType } from '../materials/textures'
import { boxUniforms, setReflectionEnv } from '../render/realReflect'
import { focusRoom } from '../render/focusRoom'

RectAreaLightUniformsLib.init()

/** Compatibilidade: vetor do sol para uma hora (usa a posição solar do projeto). */
export function sunVector(hour: number): [number, number, number] {
  const t = ((hour - 6) / 12) * Math.PI
  return [Math.cos(t) * 30, Math.max(Math.sin(t), -0.2) * 30, -8]
}

/** Quarto/ambiente que contém um ponto do plano. */
function roomAt(rooms: ReturnType<typeof useStore.getState>['doc']['rooms'], x: number, z: number) {
  for (const r of Object.values(rooms)) if (pointInPoly({ x, y: z }, roomPoly(r))) return r
  return null
}

/**
 * Sonda de reflexos: captura a própria cena (cubemap) a partir do ambiente em que a câmera está e a usa como
 * iluminação indireta aproximada e reflexo dos materiais brilhantes. Evita reflexos de objetos inexistentes.
 */
function Probe({ res, ambient }: { res: number; ambient: boolean }) {
  const { gl, scene, camera } = useThree()
  const doc = useStore((s) => s.doc)
  const night = useStore((s) => s.night)
  const mode = useStore((s) => s.mode)
  const r = useRenderSettings()
  const st = useRef<{ rt: THREE.WebGLCubeRenderTarget | null; pm: THREE.PMREMGenerator | null; target: THREE.WebGLRenderTarget | null; timer: any; room: string; t: number }>({ rt: null, pm: null, target: null, timer: 0, room: '', t: 0 })

  const capture = () => {
    const s = st.current
    if (!ambient && useStore.getState().dragging) {
      s.timer = setTimeout(capture, 500)
      return
    }
    if (!s.rt || s.rt.width !== res) {
      s.rt?.dispose()
      s.rt = new THREE.WebGLCubeRenderTarget(res, { type: THREE.HalfFloatType, generateMipmaps: false })
    }
    if (!s.pm) s.pm = new THREE.PMREMGenerator(gl)
    const doc = useStore.getState().doc
    const room = focusRoom(camera)
    let pos: THREE.Vector3
    if (room) {
      const poly = roomPoly(room)
      const c = polyCentroid(poly)
      pos = new THREE.Vector3(c.x, Math.min(1.5, room.ceilingHeight * 0.55), c.y)
      const b = bounds(poly)
      boxUniforms.uBoxMin.value.set(b.minX, 0, b.minY)
      boxUniforms.uBoxMax.value.set(b.maxX, room.ceilingHeight, b.maxY)
      boxUniforms.uBoxPos.value.copy(pos)
    } else {
      const b = bounds(Object.values(doc.walls).flatMap((w) => [w.a, w.b]))
      pos = new THREE.Vector3((b.minX + b.maxX) / 2, 4, (b.minY + b.maxY) / 2)
    }
    boxUniforms.uBoxOn.value = room ? 1 : 0
    s.room = room?.id ?? ''
    const cam = new THREE.CubeCamera(0.1, 250, s.rt)
    cam.position.copy(pos)
    scene.userData.probeCapture = true
    // forros temporários: o reflexo mostra o teto mesmo quando ele está oculto na vista de edição
    const lids = Object.values(doc.rooms).map((rm) => {
      const geo = new THREE.ShapeGeometry(new THREE.Shape(roomPoly(rm).map((p) => new THREE.Vector2(p.x, p.y))))
      const mesh = new THREE.Mesh(geo, getThreeMaterial(rm.ceiling, 'world', { side: THREE.DoubleSide }))
      mesh.rotation.x = Math.PI / 2
      mesh.position.y = rm.ceilingHeight + 0.002
      scene.add(mesh)
      return mesh
    })
    const hidden: THREE.Object3D[] = []
    scene.traverse((o) => {
      if (o.userData.planarReflection && o.visible) {
        o.visible = false
        hidden.push(o)
      }
    })
    const prevTM = gl.toneMapping
    const prevTarget = gl.getRenderTarget()
    gl.toneMapping = THREE.NoToneMapping
    try {
      cam.update(gl, scene)
      const target = s.pm.fromCubemap(s.rt.texture)
      const old = s.target
      s.target = target
      if (ambient) {
        scene.environment = target.texture
        setEnvForCustom(target.texture)
      }
      boxUniforms.uEnvDiffuse.value = scene.environmentIntensity
      setReflectionEnv(target.texture)
      old?.dispose()
    } catch (e) {
      console.warn('Falha ao capturar a sonda de reflexo', e)
    } finally {
      lids.forEach((m) => {
        scene.remove(m)
        m.geometry.dispose()
      })
      hidden.forEach((o) => (o.visible = true))
      scene.userData.probeCapture = false
      gl.toneMapping = prevTM
      gl.setRenderTarget(prevTarget)
    }
  }

  // recaptura quando o projeto, a hora ou o modo mudam (com atraso para agrupar alterações)
  const key = `${r.date}|${r.lat}|${r.north}|${r.sunMode}|${r.sunAlt}|${r.sunAz}|${doc.settings.hour}|${night}|${mode}|${res}|${r.skyIntensity}`
  useEffect(() => {
    clearTimeout(st.current.timer)
    st.current.timer = setTimeout(capture, 450)
    const t2 = setTimeout(capture, 2200)
    return () => {
      clearTimeout(st.current.timer)
      clearTimeout(t2)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.items, doc.walls, doc.rooms, doc.openings, key])

  // mudou de ambiente (passeio / tour): recaptura
  useFrame(({ clock }) => {
    const s = st.current
    if (clock.elapsedTime - s.t < 0.5) return
    s.t = clock.elapsedTime
    const id = focusRoom(camera)?.id ?? ''
    if (id !== s.room) {
      s.room = id
      clearTimeout(s.timer)
      s.timer = setTimeout(capture, 250)
    }
  })

  useEffect(
    () => () => {
      const s = st.current
      clearTimeout(s.timer)
      if (ambient) scene.environment = null
      setReflectionEnv(null)
      s.target?.dispose()
      s.rt?.dispose()
      s.pm?.dispose()
      s.target = null
      s.rt = null
      s.pm = null
    },
    [scene],
  )
  return null
}

function GenericEnv({ intensity }: { intensity: number }) {
  const { gl, scene } = useThree()
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl)
    const env = new RoomEnvironment()
    const rt = pm.fromScene(env, 0.04)
    scene.environment = rt.texture
    setEnvForCustom(rt.texture)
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

function WindowLight({ pos, dir, w, h, color, intensity }: { pos: [number, number, number]; dir: [number, number, number]; w: number; h: number; color: string; intensity: number }) {
  const ref = useRef<THREE.RectAreaLight>(null)
  useLayoutEffect(() => {
    ref.current?.lookAt(pos[0] + dir[0], pos[1] + dir[1], pos[2] + dir[2])
  }, [pos, dir])
  return <rectAreaLight ref={ref} position={pos} args={[color, intensity, w, h]} />
}

/** Luz natural: um painel de luz (área) por janela, voltado para o ambiente, com cor e força do céu. */
function WindowLights({ max, sky }: { max: number; sky: ReturnType<typeof useSky> }) {
  const doc = useStore((s) => s.doc)
  const r = useRenderSettings()
  const list = useMemo(() => {
    const out: { id: string; pos: [number, number, number]; dir: [number, number, number]; w: number; h: number }[] = []
    for (const o of Object.values(doc.openings)) {
      if (o.type !== 'window') continue
      const wl = doc.walls[o.wallId]
      if (!wl) continue
      const L = Math.hypot(wl.b.x - wl.a.x, wl.b.y - wl.a.y) || 1
      const tx = (wl.b.x - wl.a.x) / L
      const ty = (wl.b.y - wl.a.y) / L
      const nx = -ty
      const ny = tx
      const cx = wl.a.x + tx * o.offset
      const cy = wl.a.y + ty * o.offset
      const off = wl.thickness / 2 + 0.35
      const rA = roomAt(doc.rooms, cx + nx * off, cy + ny * off)
      const rB = roomAt(doc.rooms, cx - nx * off, cy - ny * off)
      if ((rA && rB) || (!rA && !rB)) continue
      const s = rA ? 1 : -1
      out.push({ id: o.id, pos: [cx + nx * s * (wl.thickness / 2 - 0.02), o.sill + o.height / 2, cy + ny * s * (wl.thickness / 2 - 0.02)], dir: [nx * s, -0.12, ny * s], w: o.width * 0.92, h: o.height * 0.92 })
    }
    return out.slice(0, max)
  }, [doc.openings, doc.walls, doc.rooms, max])
  if (!list.length || !r.windowLight) return null
  const col = sky.night > 0.7 ? '#4a5f95' : sky.alt < 10 ? '#ffd7b0' : '#dbe8ff'
  const k = 3.2 * sky.sky * r.skyIntensity + 1.6 * sky.direct
  if (k < 0.03) return null
  return (
    <>
      {list.map((w) => (
        <WindowLight key={w.id} pos={w.pos} dir={w.dir} w={w.w} h={w.h} color={col} intensity={k} />
      ))}
    </>
  )
}

export function Lighting() {
  const q = useQuality()
  const r = useRenderSettings()
  useEffect(() => setGlassType(r.glass ?? 'clear'), [r.glass])
  const sky = useSky()
  const sunI = useStore((s) => s.doc.settings.sunIntensity)
  const amb = useStore((s) => s.doc.settings.ambient)
  const walls = useStore((s) => s.doc.walls)
  const c = useMemo(() => {
    const pts = Object.values(walls).flatMap((w) => [w.a, w.b])
    const b = bounds(pts)
    return { cx: (b.minX + b.maxX) / 2, cz: (b.minY + b.maxY) / 2, r: Math.max(b.maxX - b.minX, b.maxY - b.minY, 6) }
  }, [walls])
  const res = r.shadowRes === 'auto' ? q.shadowRes : r.shadowRes
  const usingProbe = q.probe && r.reflections
  const [dx, dy, dz] = sky.dir
  const dist = Math.max(30, c.r * 1.6)
  const sunOn = sky.direct > 0.02 && sky.alt > -1
  const frustum = c.r * 0.75 + 7
  const radius = 1 + r.shadowSoft * 5 * (res >= 4096 ? 1.6 : 1)
  // mesmo no modo edição, a posição do sol segue a hora do projeto
  return (
    <>
      <ambientLight intensity={amb * (usingProbe ? 0.1 : 0.22) * (0.25 + sky.sky * 0.75)} color={sky.night > 0.5 ? '#6e7fb0' : '#f3f6ff'} />
      <hemisphereLight args={[sky.night > 0.5 ? '#2a3350' : '#cfe3ff', '#8f8478', (usingProbe ? 0.12 : 0.35) * (0.3 + sky.sky) * amb]} />
      {/* rebote do piso: ilumina o forro e a parte baixa das paredes, como acontece num ambiente real */}
      <hemisphereLight args={['#000000', '#fff1e0', 0.3 * (0.15 + sky.sky * 0.85) * amb]} />
      {/* de baixo para cima e sem sombra: só alcança superfícies voltadas para baixo (o forro) */}
      <directionalLight position={[0, -10, 0]} color="#fff0e0" intensity={0.55 * (0.15 + sky.sky * 0.85) * amb} />
      <directionalLight
        key={res}
        position={[c.cx + dx * dist, Math.max(c.r * 0.2, dy * dist), c.cz + dz * dist]}
        color={sky.sunColor}
        intensity={sunOn ? sunI * 3.1 * sky.direct : 0}
        castShadow={sunOn}
        shadow-mapSize={[res, res]}
        shadow-camera-left={-frustum}
        shadow-camera-right={frustum}
        shadow-camera-top={frustum}
        shadow-camera-bottom={-frustum}
        shadow-camera-near={1}
        shadow-camera-far={dist * 2 + r.shadowDist}
        shadow-bias={-0.0003}
        shadow-normalBias={0.025}
        shadow-radius={radius}
        target-position={[c.cx, 0, c.cz]}
      />
      {sky.night > 0.4 && <directionalLight position={[c.cx - dx * 30, 40, c.cz - dz * 30]} color="#8fa8ff" intensity={0.28 * sky.night} />}
      <Sky distance={450000} sunPosition={[dx * 100, Math.max(dy * 100, -5), dz * 100]} turbidity={sky.alt > 15 ? 3.5 : 9} rayleigh={sky.alt > 5 ? 1.2 : 2.6} mieCoefficient={0.005} mieDirectionalG={0.85} />
      {sky.night > 0.5 && <Stars radius={300} depth={40} count={2500} factor={5} fade speed={0} />}
      {usingProbe ? <Probe res={q.probeRes} ambient /> : <GenericEnv intensity={(0.25 + sky.sky * 0.5) * r.skyIntensity} />}
      {!usingProbe && r.reflections && r.quality !== 'fast' && <Probe res={128} ambient={false} />}
      {usingProbe && <EnvIntensity v={r.skyIntensity} />}
      {q.windowLights > 0 && <WindowLights max={q.windowLights} sky={sky} />}
    </>
  )
}

function EnvIntensity({ v }: { v: number }) {
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    scene.environmentIntensity = v * 0.28
  }, [scene, v])
  return null
}
