import * as THREE from 'three'
import { sceneApi } from '../scene/sceneApi'
import { useStore } from '../store/useStore'
import { useRenderUI, fovToFocal } from './ui'
import type { SavedCamera } from '../types'
import { addCamera } from './actions'

export interface CamPose {
  position: [number, number, number]
  target: [number, number, number]
}

/** Lê a pose atual da câmera 3D. */
export function readPose(): CamPose | null {
  const { camera, controls } = sceneApi
  if (!camera) return null
  const p = camera.position
  let t: THREE.Vector3
  if (controls?.target) t = controls.target.clone()
  else {
    const d = new THREE.Vector3()
    camera.getWorldDirection(d)
    t = p.clone().addScaledVector(d, 3)
  }
  return { position: [p.x, p.y, p.z], target: [t.x, t.y, t.z] }
}

export function applyPose(pose: CamPose) {
  const { camera, controls } = sceneApi
  if (!camera) return
  camera.position.set(...pose.position)
  if (controls?.target) {
    controls.target.set(...pose.target)
    controls.update()
  }
  camera.lookAt(...pose.target)
  camera.updateMatrixWorld()
}

export function applyCamera(c: SavedCamera) {
  applyPose(c)
  useRenderUI.getState().set({ focal: c.focal, shift: c.shift, camEv: c.ev, camDof: c.dof, focus: c.focus, aperture: c.aperture })
}

export function saveCurrentCamera(name: string, kind: SavedCamera['kind'] = 'interna', roomId?: string): SavedCamera | null {
  const pose = readPose()
  if (!pose) return null
  const ui = useRenderUI.getState()
  return addCamera({ name, kind, ...pose, focal: ui.focal, shift: ui.shift, ev: ui.camEv, dof: ui.camDof, focus: ui.focus, aperture: ui.aperture, roomId })
}

/** Altura, inclinação (pitch), rotação (yaw) e distância ao alvo da câmera atual. */
export function readAngles() {
  const pose = readPose()
  if (!pose) return null
  const p = new THREE.Vector3(...pose.position)
  const t = new THREE.Vector3(...pose.target)
  const d = t.clone().sub(p)
  const dist = d.length()
  const pitch = (Math.asin(THREE.MathUtils.clamp(d.y / (dist || 1), -1, 1)) * 180) / Math.PI
  const yaw = ((Math.atan2(d.x, -d.z) * 180) / Math.PI + 360) % 360
  return { height: p.y, pitch, yaw, dist }
}

export function setAngles(a: Partial<{ height: number; pitch: number; yaw: number; dist: number }>) {
  const cur = readAngles()
  const pose = readPose()
  if (!cur || !pose) return
  const n = { ...cur, ...a }
  const p = new THREE.Vector3(...pose.position)
  p.y = n.height
  const pr = (n.pitch * Math.PI) / 180
  const yr = (n.yaw * Math.PI) / 180
  const dir = new THREE.Vector3(Math.sin(yr) * Math.cos(pr), Math.sin(pr), -Math.cos(yr) * Math.cos(pr))
  const t = p.clone().addScaledVector(dir, n.dist)
  applyPose({ position: [p.x, p.y, p.z], target: [t.x, t.y, t.z] })
}

/** Corrige a perspectiva vertical: câmera na horizontal (pitch 0) com deslocamento da lente. */
export function levelCamera() {
  const a = readAngles()
  if (!a) return
  const ui = useRenderUI.getState()
  setAngles({ pitch: 0 })
  if (Math.abs(ui.shift) < 0.001) ui.set({ shift: 0.1 })
}

export const currentFocal = () => (sceneApi.camera && (sceneApi.camera as THREE.PerspectiveCamera).fov ? fovToFocal((sceneApi.camera as THREE.PerspectiveCamera).fov) : 29)
export const noop = () => useStore.getState()
