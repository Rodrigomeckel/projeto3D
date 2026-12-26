import * as THREE from 'three'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { WebGLPathTracer } from 'three-gpu-pathtracer'
import { sceneApi } from '../scene/sceneApi'
import { useStore } from '../store/useStore'
import { skyState } from './solar'
import { DEFAULT_RENDER } from './presets'
import { Cancelled, type Ctl } from './exporter'
import { useRenderUI } from './ui'

export interface PTOpts {
  width: number
  height: number
  samples: number
  bounces: number
  format: 'png' | 'jpeg' | 'webp'
  quality: number
  /** elemento onde o canvas do path tracer é exibido enquanto converge (pré-visualização ao vivo) */
  host?: HTMLElement | null
}

let finishReq = false
let hostEl: HTMLElement | null = null
export const setPtHost = (el: HTMLElement | null) => { hostEl = el }
/** Encerra a convergência agora e salva o que já foi calculado. */
export const finishPathTrace = () => { finishReq = true }

export const ptSupported = () => {
  try {
    const c = document.createElement('canvas')
    const gl = c.getContext('webgl2')
    return !!gl && !!gl.getExtension('EXT_color_buffer_float')
  } catch {
    return false
  }
}

/** Céu físico (Preetham/Hosek via three Sky) renderizado em textura equirretangular HDR, sem disco solar (o sol é uma luz direcional). */
function makeSkyEquirect(renderer: THREE.WebGLRenderer, dir: [number, number, number], night: number, horizonDark = 0): THREE.Texture {
  const sky = new Sky()
  sky.scale.setScalar(450000)
  const u = sky.material.uniforms as Record<string, { value: any }>
  if (!u) throw new Error('sky')
  u.turbidity.value = 4
  u.rayleigh.value = 1.2 + (1 - Math.min(1, dir[1] * 3)) * 1.5
  u.mieCoefficient.value = 0.005
  u.mieDirectionalG.value = 0.8
  u.sunPosition.value.set(dir[0], dir[1], dir[2])
  if (u.showSunDisc) u.showSunDisc.value = false
  const scene = new THREE.Scene()
  scene.add(sky)
  const cubeRT = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, generateMipmaps: false })
  const cam = new THREE.CubeCamera(0.1, 1e7, cubeRT)
  cam.update(renderer, scene)
  const W = 1024
  const H = 512
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false })
  const quad = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: { tCube: { value: cubeRT.texture }, uK: { value: 1 - night * 0.97 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `uniform samplerCube tCube; uniform float uK; varying vec2 vUv;
        void main(){
          float lon=(vUv.x-0.5)*6.28318530718; float lat=(vUv.y-0.5)*3.14159265359;
          vec3 d=vec3(cos(lat)*cos(lon), sin(lat), cos(lat)*sin(lon));
          vec3 c=textureCube(tCube, d).rgb;
          // abaixo do horizonte: cor de solo suave (evita céu "vazando" por baixo)
          float g=smoothstep(0.0,-0.08,d.y);
          c=mix(c, vec3(0.12,0.11,0.10)*dot(c,vec3(0.33)) + vec3(0.02), g);
          gl_FragColor=vec4(c*uK,1.0);
        }`,
      depthTest: false,
    }),
  )
  const prev = renderer.getRenderTarget()
  renderer.setRenderTarget(rt)
  quad.render(renderer)
  renderer.setRenderTarget(prev)
  quad.material.dispose()
  quad.dispose()
  cubeRT.dispose()
  sky.geometry.dispose()
  sky.material.dispose()
  // o path tracer precisa de uma DataTexture (lê os pixels para montar a distribuição de importância do céu)
  const data = new Float32Array(W * H * 4)
  renderer.readRenderTargetPixels(rt, 0, 0, W, H, data)
  rt.dispose()
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType)
  tex.mapping = THREE.EquirectangularReflectionMapping
  tex.colorSpace = THREE.LinearSRGBColorSpace
  tex.minFilter = THREE.LinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.generateMipmaps = false
  tex.needsUpdate = true
  return tex
}

const visibleChain = (o: THREE.Object3D) => {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false
  return true
}

const glassFor = (t: string) => {
  const P: Record<string, { color: string; trans: number; rough: number }> = {
    clear: { color: '#f4fbfd', trans: 1, rough: 0.0 },
    smoke: { color: '#556068', trans: 0.85, rough: 0.02 },
    reflective: { color: '#b9ccd6', trans: 0.6, rough: 0.0 },
    frosted: { color: '#f2f7f8', trans: 1, rough: 0.45 },
  }
  const g = P[t] ?? P.clear
  return new THREE.MeshPhysicalMaterial({ color: g.color, transmission: g.trans, roughness: g.rough, ior: 1.5, thickness: 0.02, metalness: t === 'reflective' ? 0.35 : 0, side: THREE.DoubleSide })
}

/** Monta uma cópia "limpa" da cena para o path tracer: só malhas físicas visíveis + luzes pontuais/spot/direcional. */
/**
 * O path tracer junta todas as malhas num único buffer e usa o formato de cor da primeira (RGBA).
 * Malhas com cor RGB (gramado, vegetação) embaralhariam os vértices, então são convertidas aqui.
 */
function rgbaColors(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const col = geo.attributes.color
  if (!col || col.itemSize === 4) return geo
  const data = new Float32Array(col.count * 4)
  for (let i = 0; i < col.count; i++) data.set([col.getX(i), col.getY(i), col.getZ(i), 1], i * 4)
  const out = new THREE.BufferGeometry() // compartilha os demais atributos com a geometria original
  for (const [name, attr] of Object.entries(geo.attributes)) out.setAttribute(name, attr)
  out.setIndex(geo.index)
  out.setAttribute('color', new THREE.BufferAttribute(data, 4))
  return out
}

function buildScene(night: number, dir: [number, number, number], sunColor: string, sunI: number) {
  const src = sceneApi.scene!
  src.updateMatrixWorld(true)
  const dst = new THREE.Scene()
  const mats = new Map<THREE.Material, THREE.Material>()
  const glassMat = useStore.getState().doc.render?.glass ?? 'clear'
  let nMesh = 0
  const box = new THREE.Box3()
  src.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (mesh.isMesh && !(mesh as unknown as { isInstancedMesh?: boolean }).isInstancedMesh && !(mesh as unknown as { isSkinnedMesh?: boolean }).isSkinnedMesh) {
      if (!visibleChain(mesh) || mesh.type === 'Reflector' || (mesh as unknown as { isReflector?: boolean }).isReflector) return
      if (mesh.userData?.noPT) return
      let m = mesh.material as THREE.Material | THREE.Material[]
      const first = Array.isArray(m) ? m[0] : m
      if (!first || first.visible === false) return
      const t = first.type
      if (t === 'ShaderMaterial' || t === 'RawShaderMaterial' || t === 'LineBasicMaterial' || t === 'PointsMaterial' || t === 'SpriteMaterial') return
      if ((first as THREE.MeshBasicMaterial).wireframe || first.depthTest === false) return
      const conv = (mm: THREE.Material): THREE.Material => {
        let r = mats.get(mm)
        if (r) return r
        const mt = mm as THREE.MeshStandardMaterial
        if (mm.type === 'MeshBasicMaterial') {
          if (mm.transparent && mm.opacity < 0.9) r = mm // sobreposições: serão ignoradas abaixo
          else r = new THREE.MeshStandardMaterial({ color: (mm as THREE.MeshBasicMaterial).color, map: (mm as THREE.MeshBasicMaterial).map, roughness: 1, metalness: 0 })
        } else if ((mm.type === 'MeshPhysicalMaterial' || mm.type === 'MeshStandardMaterial') && mm.transparent && mt.opacity < 0.7 && mt.opacity > 0.05 && (mt.metalness ?? 0) < 0.8 && mt.roughness <= 0.7 && !mt.map) {
          r = glassFor(glassMat) // vidro de janelas/móveis
        } else r = mm
        mats.set(mm, r)
        return r
      }
      if (first.type === 'MeshBasicMaterial' && first.transparent && (first as THREE.MeshBasicMaterial).opacity < 0.9) return
      m = Array.isArray(m) ? m.map(conv) : conv(m)
      // o gerador do path tracer exige geometria indexada e um material por malha: normaliza aqui
      let geo = mesh.geometry
      if (!geo.index || geo.groups.length) {
        geo = geo.clone()
        geo.clearGroups()
        if (!geo.index) {
          const n = geo.attributes.position.count
          const ix = new (n > 65535 ? Uint32Array : Uint16Array)(n)
          for (let k = 0; k < n; k++) ix[k] = k
          geo.setIndex(new THREE.BufferAttribute(ix, 1))
        }
        if (Array.isArray(m)) m = m[0]
      }
      if (Array.isArray(m)) m = m[0]
      geo = rgbaColors(geo)
      const c = new THREE.Mesh(geo, m)
      c.matrixAutoUpdate = false
      c.matrix.copy(mesh.matrixWorld)
      dst.add(c)
      nMesh++
      if (geo.boundingBox === null) geo.computeBoundingBox()
    }
    const L = o as any
    if (L.isLight && visibleChain(L) && L.intensity > 0) {
      if (L.type === 'PointLight' || L.type === 'SpotLight') {
        const c = L.type === 'SpotLight' ? new THREE.SpotLight(L.color, L.intensity, (L as THREE.SpotLight).distance, (L as THREE.SpotLight).angle, (L as THREE.SpotLight).penumbra, 2) : new THREE.PointLight(L.color, L.intensity, L.distance, 2)
        const wp = new THREE.Vector3()
        L.getWorldPosition(wp)
        c.position.copy(wp)
        if (L.type === 'SpotLight') {
          const tp = new THREE.Vector3()
          ;(L as THREE.SpotLight).target.getWorldPosition(tp)
          ;(c as THREE.SpotLight).target.position.copy(tp)
          dst.add((c as THREE.SpotLight).target)
        }
        dst.add(c)
      }
    }
  })
  box.makeEmpty()
  dst.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.boundingBox ??= (m.geometry.computeBoundingBox(), m.geometry.boundingBox) ; if (m.geometry.boundingBox) box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrix)) } })
  // sol (luz direcional): vem da posição do céu
  if (sunI > 0.001) {
    const sun = new THREE.DirectionalLight(sunColor, sunI)
    const ctr = new THREE.Vector3()
    box.getCenter(ctr)
    sun.position.set(ctr.x + dir[0] * 60, ctr.y + dir[1] * 60, ctr.z + dir[2] * 60)
    sun.target.position.copy(ctr)
    dst.add(sun, sun.target)
  }
  if (night > 0.4) {
    const moon = new THREE.DirectionalLight('#9db4ff', 0.6 * night)
    moon.position.set(-dir[0] * 40, 40, -dir[2] * 40)
    dst.add(moon)
  }
  dst.updateMatrixWorld(true)
  return { dst, nMesh }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

/**
 * Renderização por PATH TRACING (three-gpu-pathtracer, WebGL2): luz que rebate de verdade (iluminação global),
 * sombras suaves físicas, reflexos exatos em espelhos/metais e vidro com transmissão. A imagem converge a cada amostra.
 */
export async function renderPathTraced(opts: PTOpts, onProgress: (p: number, label: string) => void, ctl: Ctl): Promise<Blob> {
  const main = sceneApi.camera as THREE.PerspectiveCamera | undefined
  if (!main || !sceneApi.scene) throw new Error('A cena 3D ainda não está pronta.')
  if (!ptSupported()) throw new Error('Este navegador/placa de vídeo não suporta renderização com texturas de ponto flutuante (EXT_color_buffer_float).')
  const S = useStore.getState()
  const r = S.doc.render ?? DEFAULT_RENDER
  const hour = S.night ? 22 : S.doc.settings.hour
  const sky = skyState(r, hour)
  const canvas = document.createElement('canvas')
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance', alpha: false })
  renderer.setPixelRatio(1)
  renderer.setSize(opts.width, opts.height, false)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = S.doc.settings.exposure * Math.pow(2, r.photo.ev + useRenderUI.getState().camEv) * 0.9
  renderer.outputColorSpace = THREE.SRGBColorSpace
  let tracer: any = null
  let envTex: THREE.Texture | null = null
  finishReq = false
  const host = opts.host ?? hostEl
  if (host) {
    canvas.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block'
    host.appendChild(canvas)
  }
  try {
    onProgress(0.02, 'Montando a cena para o path tracer')
    await sleep(30)
    const sunI = sky.direct > 0.02 ? S.doc.settings.sunIntensity * sky.direct * 2.6 : 0
    const { dst, nMesh } = buildScene(sky.night, sky.dir, sky.sunColor, sunI)
    if (!nMesh) throw new Error('Não há objetos na cena para renderizar.')
    envTex = makeSkyEquirect(renderer, sky.dir, sky.night)
    dst.environment = envTex
    dst.background = envTex
    dst.environmentIntensity = Math.max(0.02, (0.25 + sky.sky * 0.75) * r.skyIntensity * 1.1)
    dst.backgroundIntensity = Math.max(0.05, 0.3 + sky.sky * 0.7)
    // câmera: mesma pose / lente / deslocamento vertical da vista atual
    const cam = new THREE.PerspectiveCamera(main.fov, opts.width / opts.height, main.near, Math.max(main.far, 500))
    main.updateMatrixWorld(true)
    cam.position.copy(main.getWorldPosition(new THREE.Vector3()))
    cam.quaternion.copy(main.getWorldQuaternion(new THREE.Quaternion()))
    cam.updateProjectionMatrix()
    const shift = useRenderUI.getState().shift
    cam.projectionMatrix.elements[9] = shift * 2
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    cam.updateMatrixWorld(true)

    tracer = new WebGLPathTracer(renderer)
    tracer.renderScale = 1
    tracer.synchronizeRenderSize = true
    tracer.rasterizeScene = false
    tracer.dynamicLowRes = false
    tracer.renderDelay = 0
    tracer.minSamples = 1
    tracer.fadeDuration = 0
    tracer.bounces = opts.bounces
    tracer.transmissiveBounces = 8
    tracer.filterGlossyFactor = 0.5
    tracer.multipleImportanceSampling = true
    tracer.tiles.set(opts.width * opts.height > 1.2e6 ? 3 : opts.width * opts.height > 4e5 ? 2 : 1, opts.width * opts.height > 1.2e6 ? 3 : opts.width * opts.height > 4e5 ? 2 : 1)
    onProgress(0.05, 'Construindo a estrutura de aceleração (BVH)')
    await sleep(30)
    tracer.setScene(dst, cam)
    tracer.updateCamera()
    onProgress(0.1, 'Compilando shaders do path tracer (pode levar alguns segundos)')
    await sleep(30)
    let guard = 0
    while (tracer.isCompiling && guard++ < 6000) {
      if (ctl.cancel) throw new Cancelled()
      tracer.renderSample()
      await nextFrame()
    }
    const target = opts.samples
    while (tracer.samples < target && !(finishReq && tracer.samples >= 1)) {
      if (ctl.cancel) throw new Cancelled()
      tracer.renderSample()
      const s = tracer.samples
      onProgress(0.12 + 0.86 * Math.min(1, s / target), `Convergindo a iluminação: ${Math.floor(s)} / ${target} amostras`)
      await nextFrame()
    }
    tracer.renderSample()
    const type = opts.format === 'png' ? 'image/png' : opts.format === 'webp' ? 'image/webp' : 'image/jpeg'
    onProgress(0.99, 'Codificando a imagem')
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob((b) => res(b), type, opts.quality))
    if (!blob) throw new Error('Não foi possível codificar a imagem.')
    return blob
  } finally {
    try {
      tracer?.dispose()
    } catch {
      /* ignore */
    }
    envTex?.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    if (host && canvas.parentElement === host) host.removeChild(canvas)
  }
}
