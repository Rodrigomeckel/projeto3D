import { useContext, useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../store/useStore'
import { useQuality, useRenderSettings } from './hooks'
import { Pipeline, type PipelineOpts } from './pipeline'
import { BASE_EXPOSURE } from './presets'
import { focalToFov, useRenderUI, VariantCtx } from './ui'
import { sceneApi } from '../scene/sceneApi'

export function usePipelineOpts(): PipelineOpts {
  const q = useQuality()
  const r = useRenderSettings()
  const exposure = useStore((s) => s.doc.settings.exposure)
  const ui = useRenderUI()
  const dof = (ui.camDof || r.photo.dof) && q.dof
  return { q, ao: r.ao, aoIntensity: r.aoIntensity, photo: r.photo, exposure, camEv: ui.camEv, dof, focus: ui.camDof ? ui.focus : r.photo.focus, aperture: ui.camDof ? ui.aperture : r.photo.aperture }
}

function PostRunner() {
  const { gl, scene, camera, size } = useThree()
  const opts = usePipelineOpts()
  const pipe = useRef<Pipeline | null>(null)
  const variantRef = useRef(useContext(VariantCtx))
  const optsRef = useRef(opts)
  optsRef.current = opts
  useEffect(() => {
    const prev = gl.toneMapping
    gl.toneMapping = THREE.NoToneMapping
    const p = new Pipeline(gl, scene, camera, optsRef.current, size.width, size.height)
    pipe.current = p
    if (!variantRef.current) sceneApi.pipeline = p
    return () => {
      if (!variantRef.current) sceneApi.pipeline = null
      p.dispose()
      pipe.current = null
      gl.toneMapping = prev
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera])
  useEffect(() => {
    pipe.current?.setSize(size.width, size.height)
  }, [size.width, size.height, gl])
  useFrame((_, dt) => {
    const p = pipe.current
    if (!p) return
    p.apply(optsRef.current)
    p.render(dt)
  }, 1)
  return null
}

/** Mantém exposição do renderizador e aplica distância focal / correção de perspectiva vertical. */
function CameraOptics({ active }: { active: boolean }) {
  const { gl, camera, size } = useThree()
  const exposure = useStore((s) => s.doc.settings.exposure)
  const r = useRenderSettings()
  const focal = useRenderUI((s) => s.focal)
  const shift = useRenderUI((s) => s.shift)
  const camEv = useRenderUI((s) => s.camEv)
  const applied = useRef(0)
  useEffect(() => {
    gl.toneMappingExposure = active ? exposure * BASE_EXPOSURE * Math.pow(2, r.photo.ev + camEv) : exposure * BASE_EXPOSURE
  }, [gl, exposure, active, r.photo.ev, camEv])
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    if (!cam.isPerspectiveCamera) return
    cam.fov = active ? focalToFov(focal) : 45
    cam.updateProjectionMatrix()
    applied.current = 0
  }, [camera, focal, active, size.width, size.height])
  useFrame(() => {
    const cam = camera as THREE.PerspectiveCamera
    if (!cam.isPerspectiveCamera) return
    const s = active ? shift : 0
    if (s !== 0) {
      cam.projectionMatrix.elements[9] = s * 2
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
      applied.current = s
    } else if (applied.current !== 0) {
      cam.updateProjectionMatrix()
      applied.current = 0
    }
  }, -1)
  return null
}

/** Mede o desempenho e recomenda reduzir a qualidade quando não há fluidez. */
function PerfMonitor({ active, level }: { active: boolean; level: string }) {
  const acc = useRef({ t: 0, n: 0, ema: 60, slow: 0 })
  useFrame((_, dt) => {
    const a = acc.current
    a.t += dt
    a.n++
    if (a.t >= 0.6) {
      const fps = a.n / a.t
      a.ema = a.ema * 0.5 + fps * 0.5
      a.t = 0
      a.n = 0
      const ui = useRenderUI.getState()
      const rounded = Math.round(a.ema)
      if (rounded !== ui.fps) ui.set({ fps: rounded })
      if (active && a.ema < 20 && level !== 'fast') a.slow += 0.6
      else a.slow = Math.max(0, a.slow - 1.2)
      const order = ['fast', 'medium', 'high', 'ultra']
      const next = order[Math.max(0, order.indexOf(level) - 1)]
      const msg = a.slow > 4 ? `O computador está renderizando a ${rounded} quadros/s no modo “${level}”. Recomendação: reduza para “${next}”.` : null
      if (msg !== ui.recommend) ui.set({ recommend: msg })
    }
  })
  return null
}

export function PostFX() {
  const q = useQuality()
  return (
    <>
      <CameraOptics active={q.active} />
      <PerfMonitor active={q.active} level={q.level} />
      {q.active && q.post && <PostRunner />}
    </>
  )
}
