import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { X, Download } from 'lucide-react'
import { useStore } from '../store/useStore'
import { getRender } from '../projects/db'
import { saveFile } from './jobs'
import { useRenderUI } from './ui'

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }'
const FS = `
precision highp float; varying vec2 vUv; uniform sampler2D map; uniform float yaw; uniform float pitch; uniform float fov; uniform float aspect;
const float PI=3.14159265359;
void main(){
  vec2 p=(vUv-.5)*2.; float t=tan(fov*.5);
  vec3 d=normalize(vec3(p.x*t*aspect,p.y*t,-1.));
  float cp=cos(pitch), sp=sin(pitch);
  d=vec3(d.x, d.y*cp - d.z*sp, d.y*sp + d.z*cp);
  float cy=cos(yaw), sy=sin(yaw);
  d=vec3(d.x*cy + d.z*sy, d.y, -d.x*sy + d.z*cy);
  float lon=atan(d.x,-d.z), lat=asin(clamp(d.y,-1.,1.));
  gl_FragColor=texture2D(map, vec2(lon/(2.*PI)+.5, lat/PI+.5));
}`

export function PanoViewer() {
  const id = useRenderUI((s) => s.panoView)
  const set = useRenderUI((s) => s.set)
  const panos = useStore((s) => s.doc.panos ?? [])
  const pano = panos.find((p) => p.id === id)
  const ref = useRef<HTMLCanvasElement>(null)
  const view = useRef({ yaw: 0, pitch: 0, fov: 75 })
  const [spots, setSpots] = useState<{ id: string; name: string; x: number; y: number; vis: boolean }[]>([])
  const [blob, setBlob] = useState<Blob | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const redraw = useRef<() => void>(() => {})

  useEffect(() => {
    if (!pano?.renderId || !ref.current) return
    let dead = false
    let renderer: THREE.WebGLRenderer | null = null
    let tex: THREE.Texture | null = null
    let url = ''
    setErr(null)
    getRender(pano.renderId).then((rec) => {
      if (dead) return
      if (!rec) return setErr('A imagem deste panorama não está mais na galeria. Gere-o novamente.')
      setBlob(rec.blob)
      url = URL.createObjectURL(rec.blob)
      const img = new Image()
      img.onload = () => {
        if (dead || !ref.current) return
        const c = ref.current
        renderer = new THREE.WebGLRenderer({ canvas: c, antialias: false, preserveDrawingBuffer: true })
        tex = new THREE.Texture(img)
        tex.colorSpace = THREE.NoColorSpace
        tex.minFilter = THREE.LinearFilter
        tex.generateMipmaps = false
        tex.needsUpdate = true
        const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { map: { value: tex }, yaw: { value: 0 }, pitch: { value: 0 }, fov: { value: 1 }, aspect: { value: 1 } }, depthTest: false })
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
        mesh.frustumCulled = false
        const scene = new THREE.Scene()
        scene.add(mesh)
        const cam = new THREE.Camera()
        const draw = () => {
          if (!renderer) return
          const w = c.clientWidth
          const h = c.clientHeight
          renderer.setSize(w, h, false)
          const v = view.current
          mat.uniforms.yaw.value = v.yaw
          mat.uniforms.pitch.value = v.pitch
          mat.uniforms.fov.value = (v.fov * Math.PI) / 180
          mat.uniforms.aspect.value = w / h
          renderer.render(scene, cam)
          // hotspots
          const out: typeof spots = []
          for (const o of panos) {
            if (o.id === pano.id || !o.renderId) continue
            const dx = o.position[0] - pano.position[0]
            const dz = o.position[2] - pano.position[2]
            const lon = Math.atan2(dx, -dz)
            let rel = lon - v.yaw
            while (rel > Math.PI) rel -= 2 * Math.PI
            while (rel < -Math.PI) rel += 2 * Math.PI
            const t = Math.tan(((v.fov * Math.PI) / 180) / 2)
            // direção horizontal (pitch aplicado aproximadamente): projeta no plano da imagem
            const x = Math.tan(rel) / (t * (w / h))
            const dy = -Math.tan(v.pitch) / t
            out.push({ id: o.id, name: o.name, x: (x * 0.5 + 0.5) * w, y: (dy * 0.5 + 0.5) * h + h * 0.0, vis: Math.abs(rel) < Math.PI / 2 && Math.abs(x) < 1 })
          }
          setSpots(out)
        }
        redraw.current = draw
        draw()
      }
      img.onerror = () => setErr('Não foi possível abrir a imagem do panorama.')
      img.src = url
    })
    const ro = new ResizeObserver(() => redraw.current())
    ro.observe(ref.current)
    return () => {
      dead = true
      ro.disconnect()
      redraw.current = () => {}
      tex?.dispose()
      renderer?.dispose()
      renderer?.forceContextLoss()
      if (url) URL.revokeObjectURL(url)
    }
  }, [pano?.id, pano?.renderId])

  if (!pano) return null
  let drag: { x: number; y: number } | null = null
  return (
    <div className="absolute inset-0 z-40 bg-black" data-testid="pano-viewer">
      <canvas
        ref={ref}
        className="h-full w-full cursor-grab touch-none"
        onPointerDown={(e) => { drag = { x: e.clientX, y: e.clientY }; (e.target as Element).setPointerCapture(e.pointerId) }}
        onPointerMove={(e) => {
          if (!drag) return
          const k = (view.current.fov * Math.PI) / 180 / (ref.current?.clientHeight || 600)
          view.current.yaw -= (e.clientX - drag.x) * k
          view.current.pitch = Math.max(-1.45, Math.min(1.45, view.current.pitch + (e.clientY - drag.y) * k))
          drag = { x: e.clientX, y: e.clientY }
          redraw.current()
        }}
        onPointerUp={() => (drag = null)}
        onWheel={(e) => { view.current.fov = Math.max(25, Math.min(110, view.current.fov + e.deltaY * 0.05)); redraw.current() }}
      />
      {spots.filter((s) => s.vis).map((s) => (
        <button key={s.id} data-testid="pano-hotspot" onClick={() => { view.current.yaw = 0; set({ panoView: s.id }) }} className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/60 bg-black/55 px-3 py-1 text-[12px] text-white backdrop-blur hover:bg-[var(--accent)]" style={{ left: s.x, top: s.y }}>
          ➜ {s.name}
        </button>
      ))}
      <div className="absolute left-4 top-4 rounded-lg bg-black/50 px-3 py-1.5 text-[13px]">🌐 {pano.name} <span className="text-white/50">· arraste para olhar · roda do mouse = zoom</span></div>
      <div className="absolute right-4 top-4 flex gap-1.5">
        {blob && (
          <button className="btn" onClick={() => saveFile(pano.name + '-360', blob)}><Download size={14} /> Baixar equirretangular</button>
        )}
        <button className="btn btn-primary" data-testid="pano-close" onClick={() => set({ panoView: null })}><X size={14} /> Fechar</button>
      </div>
      {err && <div className="absolute inset-0 grid place-items-center text-[13px] text-amber-300">{err}</div>}
    </div>
  )
}
