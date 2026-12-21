import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { useStore } from '../store/useStore'
import { getFixedMaterial } from '../materials/textures'
import { getMaterialDef } from '../materials/library'
import { pointInPoly, roomFloorPoly, roomPoly } from '../utils/poly'
import { sceneApi } from '../scene/sceneApi'
import { useQuality, useRenderSettings } from './hooks'

let busy = false

/** Reflexo planar real (a cena é renderizada pelo ponto de vista espelhado). */
function makeReflector(geo: THREE.BufferGeometry, res: number, tint: THREE.ColorRepresentation, strength: number): Reflector {
  const shader = {
    name: 'StudioReflector',
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uStrength: { value: strength } },
    vertexShader: (Reflector as unknown as { ReflectorShader: { vertexShader: string } }).ReflectorShader.vertexShader,
    fragmentShader: /* glsl */ `
      uniform vec3 color; uniform float uStrength; uniform sampler2D tDiffuse; varying vec4 vUv;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec4 base = texture2DProj( tDiffuse, vUv );
        gl_FragColor = vec4( base.rgb * color, uStrength );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }
  const r = new Reflector(geo, { shader, textureWidth: res, textureHeight: res, clipBias: 0.002, color: new THREE.Color(tint), multisample: 0 })
  const mat = r.material as THREE.ShaderMaterial
  mat.transparent = strength < 1
  mat.depthWrite = strength >= 1
  const orig = r.onBeforeRender.bind(r)
  r.onBeforeRender = (renderer, scene, camera, g, m, grp) => {
    if (busy || scene.overrideMaterial || scene.userData.probeCapture) return
    busy = true
    try {
      orig(renderer, scene, camera, g, m, grp)
    } finally {
      busy = false
    }
  }
  r.renderOrder = 2
  return r
}

function disposeReflector(r: Reflector) {
  r.geometry.dispose()
  ;(r.material as THREE.Material).dispose()
  ;(r as unknown as { dispose?: () => void }).dispose?.()
  r.getRenderTarget().dispose()
}

/** Espelhos dos móveis com reflexo planar (apenas os mais próximos da câmera). */
function Mirrors({ max, res }: { max: number; res: number }) {
  const items = useStore((s) => s.doc.items)
  const [list, setList] = useState<Reflector[]>([])
  const scan = useRef(0)
  const all = useRef<{ mesh: THREE.Mesh; refl: Reflector | null }[]>([])
  const { camera } = useThree()
  const mirrorMat = useMemo(() => getFixedMaterial('mirror'), [])

  // varre a cena em busca de peças de espelho
  useEffect(() => {
    const t = setTimeout(() => {
      const found: THREE.Mesh[] = []
      sceneApi.modelRoot?.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.isMesh && m.material === mirrorMat) found.push(m)
      })
      all.current.forEach((a) => a.refl && disposeReflector(a.refl))
      all.current = found.map((mesh) => ({ mesh, refl: null }))
      scan.current = 0
    }, 700)
    return () => clearTimeout(t)
  }, [items, mirrorMat])

  const build = (mesh: THREE.Mesh): Reflector | null => {
    mesh.updateWorldMatrix(true, false)
    const g = mesh.geometry
    g.computeBoundingBox()
    const bb = g.boundingBox!
    const size = bb.getSize(new THREE.Vector3())
    const center = bb.getCenter(new THREE.Vector3())
    const arr = [size.x, size.y, size.z]
    const k = arr.indexOf(Math.min(...arr))
    const i = (k + 1) % 3
    const j = (k + 2) % 3
    const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)]
    const rot = new THREE.Matrix3().setFromMatrix4(mesh.matrixWorld)
    const nrm = axes[k].clone().applyMatrix3(rot).normalize()
    const sc = new THREE.Vector3()
    mesh.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), sc)
    const wc = center.clone().applyMatrix4(mesh.matrixWorld)
    // sentido da face: o lado que está dentro de um ambiente; empate = frente (+Z) do objeto
    const rooms = Object.values(useStore.getState().doc.rooms)
    const inside = (p: THREE.Vector3) => rooms.some((r) => pointInPoly({ x: p.x, y: p.z }, roomPoly(r)))
    const pos = wc.clone().addScaledVector(nrm, 0.5)
    const neg = wc.clone().addScaledVector(nrm, -0.5)
    let sign = 1
    if (inside(pos) !== inside(neg)) sign = inside(pos) ? 1 : -1
    else {
      const front = new THREE.Vector3(0, 0, 1).applyMatrix3(rot)
      sign = nrm.dot(front) >= 0 ? 1 : -1
    }
    const N = nrm.clone().multiplyScalar(sign)
    const X = axes[i].clone().applyMatrix3(rot).normalize()
    const Y = new THREE.Vector3().crossVectors(N, X).normalize()
    X.crossVectors(Y, N).normalize()
    const w = arr[i] * Math.abs(i === 0 ? sc.x : i === 1 ? sc.y : sc.z)
    const h = arr[j] * Math.abs(j === 0 ? sc.x : j === 1 ? sc.y : sc.z)
    const geo = new THREE.PlaneGeometry(w * 0.98, h * 0.98)
    const refl = makeReflector(geo, res, '#e3e8ec', 1)
    const basis = new THREE.Matrix4().makeBasis(X, Y, N)
    refl.quaternion.setFromRotationMatrix(basis)
    refl.position.copy(wc).addScaledVector(N, (arr[k] * 0.5 * Math.abs(k === 0 ? sc.x : k === 1 ? sc.y : sc.z)) + 0.0025)
    return refl
  }

  // escolhe os espelhos mais próximos
  useFrame(({ clock }) => {
    if (clock.elapsedTime - scan.current < 1 || !all.current.length) return
    scan.current = clock.elapsedTime
    const sorted = [...all.current].sort((a, b) => {
      const pa = new THREE.Vector3().setFromMatrixPosition(a.mesh.matrixWorld).distanceTo(camera.position)
      const pb = new THREE.Vector3().setFromMatrixPosition(b.mesh.matrixWorld).distanceTo(camera.position)
      return pa - pb
    })
    const chosen = sorted.slice(0, max)
    let changed = false
    for (const a of all.current) {
      const on = chosen.includes(a)
      if (on && !a.refl) {
        a.refl = build(a.mesh)
        changed = true
      } else if (!on && a.refl) {
        disposeReflector(a.refl)
        a.refl = null
        changed = true
      }
    }
    if (changed) setList(all.current.map((a) => a.refl).filter(Boolean) as Reflector[])
  })
  useEffect(
    () => () => {
      all.current.forEach((a) => a.refl && disposeReflector(a.refl))
      all.current = []
    },
    [],
  )
  return (
    <>
      {list.map((r) => (
        <primitive key={r.uuid} object={r} />
      ))}
    </>
  )
}

/** Reflexo planar no piso polido (mármore, porcelanato polido) do ambiente onde está a câmera. */
function FloorReflection({ res }: { res: number }) {
  const doc = useStore((s) => s.doc)
  const { camera } = useThree()
  const [roomId, setRoomId] = useState<string | null>(null)
  const last = useRef(0)
  useFrame(({ clock }) => {
    if (clock.elapsedTime - last.current < 0.6) return
    last.current = clock.elapsedTime
    let id: string | null = null
    for (const r of Object.values(doc.rooms)) if (pointInPoly({ x: camera.position.x, y: camera.position.z }, roomPoly(r))) id = r.id
    if (id !== roomId) setRoomId(id)
  })
  const room = roomId ? doc.rooms[roomId] : null
  const def = room ? getMaterialDef(room.floor.id) : null
  const rough = room ? (room.floor.roughness ?? def!.roughness) : 1
  const polished = !!room && rough <= 0.3 && def!.category !== 'Pintura' && def!.category !== 'Vidro'
  const refl = useMemo(() => {
    if (!room || !polished) return null
    const poly = roomFloorPoly(room, Object.values(doc.walls))
    if (poly.length < 3) return null
    const shape = new THREE.Shape(poly.map((p) => new THREE.Vector2(p.x, -p.y)))
    const geo = new THREE.ShapeGeometry(shape)
    const r = makeReflector(geo, res, '#ffffff', Math.min(0.35, 0.08 + (0.3 - rough) * 1.1))
    r.rotation.x = -Math.PI / 2
    r.position.y = 0.004
    return r
  }, [room, polished, rough, res, doc.walls])
  useEffect(
    () => () => {
      if (refl) disposeReflector(refl)
    },
    [refl],
  )
  if (!refl) return null
  return <primitive object={refl} />
}

export function Reflections() {
  const q = useQuality()
  const r = useRenderSettings()
  if (!q.active || !r.reflections) return null
  return (
    <>
      {q.mirrors > 0 && <Mirrors max={q.mirrors} res={q.reflRes} />}
      {q.floorRefl && <FloorReflection res={q.reflRes} />}
    </>
  )
}
