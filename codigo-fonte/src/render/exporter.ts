import * as THREE from 'three'
import { sceneApi } from '../scene/sceneApi'
import { useStore } from '../store/useStore'
import { putRender, type RenderRecord } from '../projects/db'
import { uid } from '../utils/id'
import { DEFAULT_RENDER, QUALITY, type QualityCfg } from './presets'
import { Pipeline, type PipelineOpts } from './pipeline'
import { useRenderUI } from './ui'
import type { QualityLevel } from '../types'

export class Cancelled extends Error {
  constructor() {
    super('Renderização cancelada')
  }
}
export interface Ctl {
  cancel: boolean
}
export interface StillOpts {
  width: number
  height: number
  format: 'png' | 'jpeg' | 'webp'
  quality: number
  samples: number
  name?: string
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0))
const raf = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

export function maxRenderSize(): number {
  const gl = sceneApi.gl
  if (!gl) return 4096
  return Math.min(gl.capabilities.maxTextureSize, 16384)
}

export function webpSupported(): boolean {
  try {
    return document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp')
  } catch {
    return false
  }
}

const ORDER: QualityLevel[] = ['fast', 'medium', 'high', 'ultra', 'cinematic']
/** A exportação usa pelo menos o nível médio (precisa do pós-processamento para o tone mapping). */
export function exportQuality(): { cfg: QualityCfg; level: QualityLevel } {
  const r = useStore.getState().doc.render ?? DEFAULT_RENDER
  const level = ORDER[Math.max(1, ORDER.indexOf(r.quality))]
  return { cfg: QUALITY[level], level }
}

export function currentPipelineOpts(cfg: QualityCfg, lite = false): PipelineOpts {
  const s = useStore.getState()
  const r = s.doc.render ?? DEFAULT_RENDER
  const ui = useRenderUI.getState()
  const dof = (ui.camDof || r.photo.dof) && cfg.dof
  return { q: cfg, ao: r.ao, aoIntensity: r.aoIntensity, photo: r.photo, exposure: s.doc.settings.exposure, camEv: ui.camEv, dof, focus: ui.camDof ? ui.focus : r.photo.focus, aperture: ui.camDof ? ui.aperture : r.photo.aperture, lite }
}

const halton = (i: number, b: number) => {
  let f = 1
  let r = 0
  while (i > 0) {
    f /= b
    r += f * (i % b)
    i = Math.floor(i / b)
  }
  return r
}

function applyShift(cam: THREE.PerspectiveCamera, shift: number) {
  if (shift !== 0) {
    cam.projectionMatrix.elements[9] = shift * 2
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  }
}

interface Saved {
  size: THREE.Vector2
  ratio: number
  aspect: number
}

async function beginOffscreen(w: number, h: number): Promise<Saved> {
  const { gl, camera } = sceneApi
  if (!gl || !camera) throw new Error('A cena 3D ainda não está pronta.')
  const max = maxRenderSize()
  if (w > max || h > max) throw new Error(`Este computador/navegador suporta no máximo ${max} px por lado (pedido: ${w}×${h}).`)
  useRenderUI.getState().set({ exporting: true })
  await raf()
  await raf()
  const saved: Saved = { size: gl.getSize(new THREE.Vector2()), ratio: gl.getPixelRatio(), aspect: (camera as THREE.PerspectiveCamera).aspect }
  gl.setPixelRatio(1)
  gl.setSize(w, h, false)
  return saved
}

function endOffscreen(s: Saved) {
  const { gl, camera } = sceneApi
  if (gl) {
    gl.setPixelRatio(s.ratio)
    gl.setSize(s.size.x, s.size.y, false)
  }
  if (camera) {
    const c = camera as THREE.PerspectiveCamera
    c.clearViewOffset()
    c.aspect = s.aspect
    c.updateProjectionMatrix()
  }
  useRenderUI.getState().set({ exporting: false })
}

const mimeOf = (f: StillOpts['format']) => (f === 'png' ? 'image/png' : f === 'jpeg' ? 'image/jpeg' : 'image/webp')

/**
 * Renderiza a cena novamente na resolução pedida (independente do tamanho da tela), com pipeline completo
 * (sombras, AO, reflexos, tone mapping) e suavização por acúmulo de subquadros deslocados (supersampling).
 */
export async function renderStill(o: StillOpts, onProgress: (p: number, label: string) => void, ctl: Ctl): Promise<Blob> {
  const { gl, scene, camera } = sceneApi
  if (!gl || !scene || !camera) throw new Error('A cena 3D ainda não está pronta.')
  const cam = camera as THREE.PerspectiveCamera
  const { cfg } = exportQuality()
  const shift = useRenderUI.getState().shift
  const saved = await beginOffscreen(o.width, o.height)
  let pipe: Pipeline | null = null
  const prevTM = gl.toneMapping
  try {
    onProgress(0.02, 'Preparando a cena…')
    cam.aspect = o.width / o.height
    cam.updateProjectionMatrix()
    gl.toneMapping = THREE.NoToneMapping
    pipe = new Pipeline(gl, scene, cam, currentPipelineOpts(cfg), o.width, o.height)
    const acc = document.createElement('canvas')
    acc.width = o.width
    acc.height = o.height
    const ctx = acc.getContext('2d')!
    const n = Math.max(1, Math.round(o.samples))
    // quadros de aquecimento (sombras, sonda, AO)
    for (let i = 0; i < 2; i++) {
      cam.setViewOffset(o.width, o.height, 0, 0, o.width, o.height)
      applyShift(cam, shift)
      pipe.render(0.016)
      await tick()
    }
    for (let k = 0; k < n; k++) {
      if (ctl.cancel) throw new Cancelled()
      const jx = n === 1 ? 0 : halton(k + 1, 2) - 0.5
      const jy = n === 1 ? 0 : halton(k + 1, 3) - 0.5
      cam.setViewOffset(o.width, o.height, jx, jy, o.width, o.height)
      applyShift(cam, shift)
      pipe.render(0.016)
      ctx.globalAlpha = 1 / (k + 1)
      ctx.drawImage(gl.domElement, 0, 0, o.width, o.height)
      onProgress(0.08 + 0.84 * ((k + 1) / n), `Subquadro ${k + 1} de ${n}`)
      await tick()
    }
    onProgress(0.95, 'Codificando a imagem…')
    await tick()
    const blob: Blob | null = await new Promise((res) => acc.toBlob(res, mimeOf(o.format), o.quality))
    if (!blob) throw new Error('O navegador não conseguiu codificar a imagem (tente uma resolução menor ou outro formato).')
    onProgress(1, 'Concluído')
    return blob
  } finally {
    pipe?.dispose()
    gl.toneMapping = prevTM // também ao cancelar
    endOffscreen(saved)
  }
}

// ---------------------------------------------------------------- panorama 360°
const EQUI_FRAG = /* glsl */ `
  uniform samplerCube tCube; uniform float uExposure; varying vec2 vUv;
  vec3 aces(vec3 x){ x *= uExposure; return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
  vec3 srgb(vec3 c){ return mix(c*12.92, 1.055*pow(c, vec3(1.0/2.4))-0.055, step(0.0031308, c)); }
  void main(){
    float lon = (vUv.x - 0.5) * 6.28318530718;
    float lat = (vUv.y - 0.5) * 3.14159265359;
    vec3 dir = vec3(sin(lon)*cos(lat), sin(lat), -cos(lon)*cos(lat));
    gl_FragColor = vec4(srgb(aces(textureCube(tCube, dir).rgb)), 1.0);
  }`

export async function renderPanorama(pos: [number, number, number], width: number, onProgress: (p: number, label: string) => void, ctl: Ctl, format: 'jpeg' | 'png' = 'jpeg', quality = 0.93): Promise<Blob> {
  const { gl, scene } = sceneApi
  if (!gl || !scene) throw new Error('A cena 3D ainda não está pronta.')
  const height = Math.round(width / 2)
  const face = Math.max(256, Math.min(2048, Math.round(width / 4)))
  const saved = await beginOffscreen(width, height)
  let rt: THREE.WebGLCubeRenderTarget | null = null
  try {
    onProgress(0.05, 'Capturando as 6 faces…')
    rt = new THREE.WebGLCubeRenderTarget(face, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
    const cube = new THREE.CubeCamera(0.05, 600, rt)
    cube.position.set(...pos)
    const prevTM = gl.toneMapping
    gl.toneMapping = THREE.NoToneMapping
    for (let i = 0; i < 2; i++) {
      cube.update(gl, scene)
      await tick()
      if (ctl.cancel) throw new Cancelled()
    }
    onProgress(0.6, 'Projetando em 360° (equiretangular)…')
    const mat = new THREE.ShaderMaterial({
      uniforms: { tCube: { value: rt.texture }, uExposure: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: EQUI_FRAG,
      depthTest: false,
      depthWrite: false,
    })
    const s = useStore.getState()
    const r = s.doc.render ?? DEFAULT_RENDER
    mat.uniforms.uExposure.value = s.doc.settings.exposure * Math.pow(2, r.photo.ev) * 0.9
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
    const qs = new THREE.Scene()
    qs.add(quad)
    gl.setRenderTarget(null)
    gl.render(qs, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1))
    gl.toneMapping = prevTM
    const out = document.createElement('canvas')
    out.width = width
    out.height = height
    out.getContext('2d')!.drawImage(gl.domElement, 0, 0, width, height)
    quad.geometry.dispose()
    mat.dispose()
    onProgress(0.9, 'Codificando…')
    await tick()
    const blob: Blob | null = await new Promise((res) => out.toBlob(res, format === 'png' ? 'image/png' : 'image/jpeg', quality))
    if (!blob) throw new Error('Falha ao codificar o panorama.')
    onProgress(1, 'Concluído')
    return blob
  } finally {
    rt?.dispose()
    endOffscreen(saved)
  }
}

// ---------------------------------------------------------------- galeria
export async function saveToGallery(kind: RenderRecord['kind'], name: string, blob: Blob, w?: number, h?: number): Promise<RenderRecord> {
  const rec: RenderRecord = { id: uid('rnd'), projectId: useStore.getState().doc.id, kind, name, mime: blob.type, width: w, height: h, createdAt: Date.now(), blob }
  await putRender(rec)
  return rec
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export const safeName = (s: string) => s.replace(/[^\p{L}\p{N} ._-]/gu, '').trim().replace(/\s+/g, '-') || 'imagem'
