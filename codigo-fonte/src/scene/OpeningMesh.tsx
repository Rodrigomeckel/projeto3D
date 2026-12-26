import { updateOpening } from '../store/actions'
import { memo, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { Opening, Wall } from '../types'
import { OPENING_STYLE_BY_ID } from '../furniture/catalog'
import { getFixedMaterial, getThreeMaterial } from '../materials/textures'
import { wallLength } from '../utils/geometry'
import { mergeBySlot, type Part, type Slot } from '../furniture/builders'
import { buildOpening } from './openingParts'
import { beginOpeningDrag, entityClick } from './interaction'
import { pickAt } from './picking'
import { sceneApi } from './sceneApi'
import { useStore } from '../store/useStore'

/**
 * Porta ou janela em geometria 3D real. O grupo é filho do grupo da parede:
 * eixo X = ao longo da parede (a→b), Z+ = face A.
 */
export const OpeningMesh = memo(function OpeningMesh({ o, wall }: { o: Opening; wall: Wall; selected: boolean }) {
  const L = wallLength(wall)
  const style = OPENING_STYLE_BY_ID[o.style]
  const kind = style?.kind ?? (o.type === 'door' ? 'swing' : 'slidingWin')
  const frameMat = useMemo(() => getThreeMaterial(o.mat, 'world'), [o.mat])
  const paint = o.mat.id.startsWith('paint') || o.mat.id.startsWith('metal')
  const t = wall.thickness
  const y0 = o.type === 'door' ? 0 : o.sill
  const click = (e: Parameters<typeof entityClick>[0]) => entityClick(e, o.id, 'opening')

  // a geometria só muda com as medidas; abrir/fechar apenas move os grupos
  const built = useMemo(() => {
    const b = buildOpening({ type: o.type, kind, w: o.width, h: o.height, t, hinge: o.hinge, swing: o.swing, leaf: o.leaf ?? 0.04, paint })
    const merge = (parts: Part[]) => [...mergeBySlot(parts).entries()]
    return { fixed: merge(b.fixed), leaves: b.leaves.map((l) => ({ key: l.key, motion: l.motion, geos: merge(l.parts) })) }
  }, [o.type, kind, o.width, o.height, t, o.hinge, o.swing, o.leaf, paint])
  useEffect(
    () => () => {
      for (const [, g] of built.fixed) g.dispose()
      for (const l of built.leaves) for (const [, g] of l.geos) g.dispose()
    },
    [built],
  )
  const meshes = (geos: [Slot, THREE.BufferGeometry][]) =>
    geos.map(([slot, g]) => <mesh key={slot} geometry={g} material={slot === 'main' ? frameMat : getFixedMaterial(slot)} castShadow={slot !== 'glass'} receiveShadow onClick={click} />)

  const toggle = (e: { stopPropagation: () => void }) => {
    e.stopPropagation()
    if (o.type === 'door' || o.type === 'window') void updateOpening(o.id, { openAngle: o.openAngle > 1 ? 0 : 90 })
  }
  const dragStart = (e: Parameters<typeof beginOpeningDrag>[1]) => {
    const s = useStore.getState()
    if (s.tool !== 'select' || e.button !== 0 || e.shiftKey || e.ctrlKey || e.metaKey) return
    // só arrasta se a abertura for a primeira coisa visível sob o cursor
    const p = pickAt(e.nativeEvent.clientX, e.nativeEvent.clientY)
    if (!p || p.id !== o.id) return
    e.stopPropagation()
    s.select([o.id])
    beginOpeningDrag(o.id, e)
  }
  const cursor = (c: string) => {
    if (sceneApi.gl && useStore.getState().tool === 'select') sceneApi.gl.domElement.style.cursor = c
  }
  return (
    <group
      position={[o.offset - L / 2, y0, 0]}
      onDoubleClick={toggle}
      onPointerDown={dragStart}
      onPointerOver={() => cursor('move')}
      onPointerOut={() => cursor('')}
      userData={{ kind: 'opening', id: o.id }}
    >
      {meshes(built.fixed)}
      {built.leaves.map((l) => {
        const m = l.motion(o.openAngle)
        return (
          <group key={l.key} position={m.p} rotation={m.r}>
            {meshes(l.geos)}
          </group>
        )
      })}
    </group>
  )
})
