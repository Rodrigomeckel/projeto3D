import { updateOpening } from '../store/actions'
import { memo, useMemo, type ReactElement } from 'react'
import * as THREE from 'three'
import type { Opening, Wall } from '../types'
import { OPENING_STYLE_BY_ID } from '../furniture/catalog'
import { getFixedMaterial, getThreeMaterial } from '../materials/textures'
import { wallLength, DEG } from '../utils/geometry'
import { entityClick } from './interaction'

/**
 * Porta ou janela em geometria 3D real. O grupo é filho do grupo da parede:
 * eixo X = ao longo da parede (a→b), Z+ = face A.
 */
export const OpeningMesh = memo(function OpeningMesh({ o, wall }: { o: Opening; wall: Wall; selected: boolean }) {
  const L = wallLength(wall)
  const style = OPENING_STYLE_BY_ID[o.style]
  const kind = style?.kind ?? (o.type === 'door' ? 'swing' : 'slidingWin')
  const frameMat = useMemo(() => getThreeMaterial(o.mat), [o.mat])
  const glass = getFixedMaterial('glass')
  const metal = getFixedMaterial('metal')
  const w = o.width
  const h = o.height
  const t = wall.thickness
  const y0 = o.type === 'door' ? 0 : o.sill
  const fr = 0.045 // espessura do batente
  const click = (e: Parameters<typeof entityClick>[0]) => entityClick(e, o.id, 'opening')

  const children: ReactElement[] = []
  const box = (key: string, sx: number, sy: number, sz: number, x: number, y: number, z: number, mat: THREE.Material, cast = true) => (
    <mesh key={key} position={[x, y, z]} castShadow={cast} receiveShadow onClick={click} material={mat}>
      <boxGeometry args={[sx, sy, sz]} />
    </mesh>
  )

  // batente (moldura nos 4 lados; porta sem soleira)
  const frameDepth = t + 0.02
  children.push(box('fl', fr, h, frameDepth, -w / 2 + fr / 2, h / 2, 0, frameMat))
  children.push(box('fr', fr, h, frameDepth, w / 2 - fr / 2, h / 2, 0, frameMat))
  children.push(box('ft', w, fr, frameDepth, 0, h - fr / 2, 0, frameMat))
  if (o.type === 'window') children.push(box('fb', w, fr, frameDepth, 0, fr / 2, 0, frameMat))
  if (o.type === 'window') {
    // peitoril saliente
    children.push(box('sill', w + 0.08, 0.03, t + 0.06, 0, -0.015, 0.0, getFixedMaterial('white'), false))
  }

  const iw = w - fr * 2
  const ih = o.type === 'door' ? h - fr : h - fr * 2
  const iy = o.type === 'door' ? (h - fr) / 2 : h / 2
  const hingeSide = o.hinge === 'left' ? -1 : 1

  const leaf = (key: string, lw: number, lh: number, x: number, y: number, z: number, glassy = false, thick = o.leaf ?? 0.04) => {
    const p: ReactElement[] = []
    const f = 0.05
    if (glassy) {
      p.push(box(`${key}-a`, f, lh, thick, -lw / 2 + f / 2, 0, 0, frameMat))
      p.push(box(`${key}-b`, f, lh, thick, lw / 2 - f / 2, 0, 0, frameMat))
      p.push(box(`${key}-c`, lw, f, thick, 0, lh / 2 - f / 2, 0, frameMat))
      p.push(box(`${key}-d`, lw, f, thick, 0, -lh / 2 + f / 2, 0, frameMat))
      p.push(
        <mesh key={`${key}-g`} onClick={click} material={glass}>
          <boxGeometry args={[lw - f * 2, lh - f * 2, 0.006]} />
        </mesh>,
      )
    } else {
      p.push(box(`${key}-s`, lw, lh, thick, 0, 0, 0, frameMat))
      p.push(box(`${key}-h`, 0.02, 0.14, 0.03, hingeSide * -(lw / 2 - 0.06), 0, thick / 2 + 0.01, metal, false))
    }
    return (
      <group key={key} position={[x, y, z]}>
        {p}
      </group>
    )
  }

  const swingDeg = o.openAngle * o.swing

  switch (kind) {
    case 'swing':
    case 'entry': {
      const pivotX = hingeSide * (iw / 2)
      children.push(
        <group key="leaf" position={[pivotX, iy, 0]} rotation={[0, -hingeSide * swingDeg * DEG, 0]}>
          {leaf('l', iw, ih, -hingeSide * (iw / 2), 0, 0)}
          {/* maçaneta */}
          {box('knob', 0.12, 0.025, 0.07, -hingeSide * (iw - 0.1), -0.05, 0, metal, false)}
        </group>,
      )
      break
    }
    case 'double': {
      for (const s of [-1, 1] as const) {
        children.push(
          <group key={`dl${s}`} position={[s * (iw / 2), iy, 0]} rotation={[0, s * -swingDeg * DEG, 0]}>
            {leaf(`l${s}`, iw / 2, ih, -s * (iw / 4), 0, 0)}
            {box(`k${s}`, 0.1, 0.025, 0.07, -s * (iw / 2 - 0.08), -0.05, 0, metal, false)}
          </group>,
        )
      }
      break
    }
    case 'sliding': {
      const slide = (o.openAngle / 90) * (iw * 0.9) * hingeSide * -1
      children.push(leaf('sl', iw * 0.52, ih, -hingeSide * iw * 0.24 + slide, iy, t / 2 - 0.03))
      children.push(box('track', iw, 0.03, 0.06, 0, h - fr - 0.02, t / 2 - 0.03, metal, false))
      break
    }
    case 'balcony': {
      const slide = (o.openAngle / 90) * (iw * 0.48)
      children.push(leaf('b1', iw / 2, ih, -iw * 0.25 - slide, iy, -0.02, true, 0.05))
      children.push(leaf('b2', iw / 2, ih, iw * 0.25, iy, 0.02, true, 0.05))
      break
    }
    case 'casement': {
      for (const s of [-1, 1] as const) {
        const a = (o.openAngle * DEG * s * (o.swing === 1 ? -1 : 1)) * -1
        children.push(
          <group key={`c${s}`} position={[s * (iw / 2), iy, 0]} rotation={[0, a, 0]}>
            {leaf(`cl${s}`, iw / 2, ih, -s * (iw / 4), 0, 0, true, 0.04)}
          </group>,
        )
      }
      break
    }
    case 'tilt': {
      const a = o.openAngle * DEG * 0.4
      children.push(
        <group key="tilt" position={[0, iy - ih / 2 + 0.01, 0]} rotation={[-a, 0, 0]}>
          {leaf('tl', iw, ih - 0.02, 0, (ih - 0.02) / 2, 0, true, 0.03)}
        </group>,
      )
      break
    }
    case 'fixed': {
      children.push(
        <mesh key="fx" position={[0, iy, 0]} onClick={click} material={glass}>
          <boxGeometry args={[iw, ih, 0.012]} />
        </mesh>,
      )
      if (iw > 1.2) children.push(box('mull', 0.04, ih, 0.04, 0, iy, 0, frameMat))
      break
    }
    case 'slidingWin':
    default: {
      const slide = (o.openAngle / 90) * (iw * 0.48)
      children.push(leaf('w1', iw / 2 + 0.015, ih, -iw * 0.25 - slide, iy, -0.02, true, 0.035))
      children.push(leaf('w2', iw / 2 + 0.015, ih, iw * 0.25, iy, 0.02, true, 0.035))
      break
    }
  }

  const toggle = (e: { stopPropagation: () => void }) => {
    e.stopPropagation()
    if (o.type === 'door' || o.type === 'window') void updateOpening(o.id, { openAngle: o.openAngle > 1 ? 0 : 90 })
  }
  return (
    <group position={[o.offset - L / 2, y0, 0]} onDoubleClick={toggle}>
      {children}
    </group>
  )
})
