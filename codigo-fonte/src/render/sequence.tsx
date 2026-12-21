import { useContext } from 'react'
import { useFrame } from '@react-three/fiber'
import { sceneApi } from '../scene/sceneApi'
import { useStore } from '../store/useStore'
import type { SavedCamera, SeqStep } from '../types'
import { applyPose } from './camera'
import { useRenderUI, VariantCtx } from './ui'
import type { Ctl } from './exporter'
import { Cancelled } from './exporter'

const ease = (k: 'linear' | 'smooth', u: number) => (k === 'linear' ? u : u * u * (3 - 2 * u))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const lerp3 = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]

export function stepTimes(steps: SeqStep[], cams: SavedCamera[]) {
  const out: { id: string; start: number; move: number; hold: number }[] = []
  let t = 0
  steps.forEach((s, i) => {
    if (!cams.find((c) => c.id === s.camId)) return
    const move = out.length === 0 ? 0 : s.duration
    out.push({ id: s.id, start: t, move, hold: s.hold })
    t += move + s.hold
    void i
  })
  return { items: out, total: t }
}

export interface PoseAt {
  position: [number, number, number]
  target: [number, number, number]
  focal: number
  shift: number
  ev: number
  dof: boolean
  focus: number
  aperture: number
  index: number
}

export function evalSequence(steps: SeqStep[], cams: SavedCamera[], t: number): PoseAt | null {
  const valid = steps.filter((s) => cams.find((c) => c.id === s.camId))
  if (!valid.length) return null
  const tgt = (s: SeqStep, c: SavedCamera) => (s.poi ? (s.poi as [number, number, number]) : c.target)
  let t0 = 0
  let prev: { s: SeqStep; c: SavedCamera } | null = null
  for (let i = 0; i < valid.length; i++) {
    const s = valid[i]
    const c = cams.find((x) => x.id === s.camId)!
    const move = prev ? s.duration : 0
    const end = t0 + move + s.hold
    if (t <= end || i === valid.length - 1) {
      const rel = t - t0
      if (prev && rel < move) {
        const u = ease(s.ease, Math.max(0, rel / Math.max(0.001, move)))
        const p = prev.c
        return {
          position: lerp3(p.position, c.position, u),
          target: lerp3(tgt(prev.s, p), tgt(s, c), u),
          focal: lerp(p.focal, c.focal, u),
          shift: lerp(p.shift, c.shift, u),
          ev: lerp(p.ev, c.ev, u),
          dof: u < 0.5 ? p.dof : c.dof,
          focus: lerp(p.focus, c.focus, u),
          aperture: lerp(p.aperture, c.aperture, u),
          index: i,
        }
      }
      return { position: c.position, target: tgt(s, c), focal: c.focal, shift: c.shift, ev: c.ev, dof: c.dof, focus: c.focus, aperture: c.aperture, index: i }
    }
    t0 = end
    prev = { s, c }
  }
  return null
}

export function applyPoseAt(p: PoseAt) {
  applyPose({ position: p.position, target: p.target })
  const ui = useRenderUI.getState()
  if (ui.focal !== p.focal || ui.shift !== p.shift || ui.camEv !== p.ev || ui.camDof !== p.dof || ui.focus !== p.focus || ui.aperture !== p.aperture) ui.set({ focal: p.focal, shift: p.shift, camEv: p.ev, camDof: p.dof, focus: p.focus, aperture: p.aperture })
}

/** Reproduz a sequência de câmeras (linha do tempo) movendo a câmera 3D real. */
export function SequencePlayer() {
  const variant = useContext(VariantCtx)
  useFrame((_, dt) => {
    if (variant) return
    const ui = useRenderUI.getState()
    if (!ui.seqPlaying) return
    const d = useStore.getState().doc
    const cams = d.cameras ?? []
    const steps = d.sequence ?? []
    const { total } = stepTimes(steps, cams)
    const t = ui.seqT + Math.min(dt, 0.25)
    if (sceneApi.controls) sceneApi.controls.enabled = false
    const pose = evalSequence(steps, cams, Math.min(t, total))
    if (pose) applyPoseAt(pose)
    if (t >= total) {
      ui.set({ seqT: total, seqPlaying: false })
      if (sceneApi.controls) sceneApi.controls.enabled = true
    } else ui.set({ seqT: t })
  })
  return null
}

export function pickVideoMime(): string | null {
  if (typeof MediaRecorder === 'undefined') return null
  for (const m of ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']) if (MediaRecorder.isTypeSupported(m)) return m
  return null
}

/** Grava a reprodução da sequência (a cena real, em tempo real) em WebM. */
export async function recordSequence(onProgress: (p: number, label: string) => void, ctl: Ctl, bitrate = 8_000_000): Promise<Blob> {
  const gl = sceneApi.gl
  const mime = pickVideoMime()
  if (!gl || !mime) throw new Error('Este navegador não suporta gravação de vídeo WebM (MediaRecorder).')
  const d = useStore.getState().doc
  const { total } = stepTimes(d.sequence ?? [], d.cameras ?? [])
  if (total <= 0) throw new Error('Crie uma sequência com pelo menos uma câmera antes de exportar o vídeo.')
  const ui = useRenderUI.getState()
  const stream = (gl.domElement as HTMLCanvasElement).captureStream(30)
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate })
  const chunks: Blob[] = []
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  const done = new Promise<void>((r) => (rec.onstop = () => r()))
  ui.set({ seqT: 0, seqPlaying: true, recording: true })
  rec.start(250)
  try {
    while (useRenderUI.getState().seqPlaying) {
      if (ctl.cancel) {
        useRenderUI.getState().set({ seqPlaying: false })
        throw new Cancelled()
      }
      const t = useRenderUI.getState().seqT
      onProgress(Math.min(0.98, t / total), `Gravando ${t.toFixed(1)} s de ${total.toFixed(1)} s`)
      await new Promise((r) => setTimeout(r, 120))
    }
    await new Promise((r) => setTimeout(r, 300))
  } finally {
    if (rec.state !== 'inactive') rec.stop()
    await done
    stream.getTracks().forEach((t) => t.stop())
    useRenderUI.getState().set({ recording: false })
    if (sceneApi.controls) sceneApi.controls.enabled = true
  }
  onProgress(1, 'Concluído')
  return new Blob(chunks, { type: 'video/webm' })
}
