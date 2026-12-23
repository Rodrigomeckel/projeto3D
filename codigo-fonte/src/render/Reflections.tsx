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
import { focusRoom } from './focusRoom'

let busy = false

/** Reflexo planar real (a cena é renderizada pelo ponto de vista espelhado). */
function makeReflector(geo: THREE.BufferGeometry, res: number, tint: THREE.ColorRepresentation, strength: number, blur = 0, fresnel = 0): Reflector {
  const shader = {
    name: 'StudioReflector',
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uStrength: { value: strength }, uBlur: { value: blur }, uFresnel: { value: fresnel } },
    vertexShader: /* glsl */ `
      uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; varying vec3 vN;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vUv = textureMatrix * vec4( position, 1.0 );
        vW = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
        vN = normalize( mat3( modelMatrix ) * vec3( 0.0, 0.0, 1.0 ) );
        gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color; uniform float uStrength; uniform float uBlur; uniform float uFresnel; uniform sampler2D tDiffuse;
      varying vec4 vUv; varying vec3 vW; varying vec3 vN;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec2 uv = vUv.xy / vUv.w;
        vec3 base = texture2D( tDiffuse, uv ).rgb;
        if ( uBlur > 0.0 ) {
          for ( int i = 0; i < 12; i++ ) {
            float a = float( i ) * 2.39996;
            float rr = uBlur * sqrt( ( float( i ) + 0.5 ) / 12.0 );
            base += texture2D( tDiffuse, uv + vec2( cos( a ), sin( a ) ) * rr ).rgb;
          }
          base /= 13.0;
        }
        float cosT = abs( dot( normalize( cameraPosition - vW ), vN ) );
        float alpha = uStrength * mix( 1.0, 0.45 + 2.2 * pow( 1.0 - cosT, 3.0 ), uFresnel );
        gl_FragColor = vec4( base * color, clamp( alpha, 0.0, 1.0 ) );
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
    // os outros refletores mostrariam uma imagem velha dentro deste reflexo
    const hidden: THREE.Object3D[] = []
    scene.traverse((o) => {
      if (o !== r && o.userData.planarReflection && o.visible) {
        o.visible = false
        hidden.push(o)
      }
    })
    try {
      orig(renderer, scene, camera, g, m, grp)
    } finally {
      hidden.forEach((o) => (o.visible = true))
      busy = false
    }
  }
  r.renderOrder = 2
  r.userData.planarReflection = true
  return r
}

function disposeReflector(r: Reflector) {
  r.geometry.dispose()
  ;(r.material as THREE.Material).dispose()
  ;(r as unknown as { dispose?: () => void }).dispose?.()
  r.getRenderTarget().dispose()
}

/**
 * Monta o espelho no FORMATO real da peça (redondo, arco, orgânico, várias portas): usa os triângulos da face
 * visível da malha, projetados no plano do espelho.
 */
function buildMirror(mesh: THREE.Mesh, res: number): Reflector | null {
  mesh.updateWorldMatrix(true, false)
  const pos = mesh.geometry.attributes.position as THREE.BufferAttribute
  const idx = mesh.geometry.index
  const count = idx ? idx.count : pos.count
  const tris: { p: THREE.Vector3[]; n: THREE.Vector3; area: number }[] = []
  for (let i = 0; i + 2 < count; i += 3) {
    const p = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld))
    const n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0]))
    const area = n.length() / 2
    if (area > 1e-7) tris.push({ p, n: n.normalize(), area })
  }
  // direção dominante = a das maiores faces planas
  const groups: { n: THREE.Vector3; area: number }[] = []
  for (const t of tris) {
    const g = groups.find((x) => x.n.dot(t.n) > 0.999)
    if (g) g.area += t.area
    else groups.push({ n: t.n, area: t.area })
  }
  if (!groups.length) return null
  groups.sort((a, b) => b.area - a.area)
  const main = groups[0]
  const center = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3())
  // face frontal: o lado voltado para dentro de um ambiente; empate = frente (+Z) do objeto
  const rooms = Object.values(useStore.getState().doc.rooms)
  const inside = (p: THREE.Vector3) => rooms.some((r) => pointInPoly({ x: p.x, y: p.z }, roomPoly(r)))
  const plus = inside(center.clone().addScaledVector(main.n, 0.5))
  const minus = inside(center.clone().addScaledVector(main.n, -0.5))
  const front = new THREE.Vector3(0, 0, 1).applyMatrix3(new THREE.Matrix3().setFromMatrix4(mesh.matrixWorld))
  const sign = plus !== minus ? (plus ? 1 : -1) : main.n.dot(front) >= 0 ? 1 : -1
  const N = main.n.clone().multiplyScalar(sign)
  const face = tris.filter((t) => t.n.dot(N) > 0.999)
  if (!face.length) return null
  const depth = Math.max(...face.map((t) => N.dot(t.p[0])))
  const flat = face.filter((t) => depth - N.dot(t.p[0]) < 0.006)
  const up = Math.abs(N.y) > 0.9 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0)
  const X = up.clone().cross(N).normalize()
  const Y = N.clone().cross(X).normalize()
  const origin = center.clone().addScaledVector(N, depth - N.dot(center))
  const out: number[] = []
  for (const t of flat) for (const v of t.p) {
    const d = v.clone().sub(origin)
    out.push(d.dot(X), d.dot(Y), 0)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(out, 3))
  geo.computeVertexNormals()
  const refl = makeReflector(geo, res, '#e9eef1', 1)
  refl.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, N))
  refl.position.copy(origin).addScaledVector(N, 0.002)
  return refl
}

interface MirrorEntry {
  mesh: THREE.Mesh
  refl: Reflector | null
  at: THREE.Matrix4
}

/** Espelhos com reflexo planar em tempo real (os mais próximos que estão à vista). */
function Mirrors({ max, res }: { max: number; res: number }) {
  const [list, setList] = useState<Reflector[]>([])
  const last = useRef(-1)
  const all = useRef<MirrorEntry[]>([])
  const { camera } = useThree()
  const mirrorMat = useMemo(() => getFixedMaterial('mirror'), [])

  const drop = (e: MirrorEntry) => {
    if (e.refl) disposeReflector(e.refl)
    e.refl = null
  }

  useEffect(
    () => () => {
      all.current.forEach(drop)
      all.current = []
      last.current = -1
      setList([])
    },
    [res],
  )

  useFrame(({ clock }) => {
    // peça movida, removida ou redimensionada: o reflexo some e é refeito na próxima varredura
    let stale = false
    for (const e of all.current) {
      if (e.refl && (!e.mesh.parent || !e.at.equals(e.mesh.matrixWorld))) {
        e.refl.visible = false
        stale = true
      }
    }
    if (clock.elapsedTime - last.current < (stale ? 0.15 : 0.7)) return
    last.current = clock.elapsedTime
    const found: THREE.Mesh[] = []
    sceneApi.modelRoot?.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh && m.material === mirrorMat) found.push(m)
    })
    let changed = false
    all.current = all.current.filter((e) => {
      if (found.includes(e.mesh) && e.at.equals(e.mesh.matrixWorld)) return true
      changed ||= !!e.refl
      drop(e)
      return false
    })
    for (const mesh of found) if (!all.current.some((e) => e.mesh === mesh)) all.current.push({ mesh, refl: null, at: mesh.matrixWorld.clone() })

    const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const score = (e: MirrorEntry) => {
      e.mesh.geometry.computeBoundingSphere()
      const s = e.mesh.geometry.boundingSphere!.clone().applyMatrix4(e.mesh.matrixWorld)
      return s.center.distanceTo(camera.position) + (frustum.intersectsSphere(s) ? 0 : 1000)
    }
    const chosen = all.current
      .map((e) => ({ e, s: score(e) }))
      .sort((a, b) => a.s - b.s)
      .slice(0, max)
      .map((x) => x.e)
    for (const e of all.current) {
      if (chosen.includes(e) && !e.refl) {
        e.refl = buildMirror(e.mesh, res)
        changed ||= !!e.refl
      } else if (!chosen.includes(e) && e.refl) {
        drop(e)
        changed = true
      }
    }
    if (changed) setList(all.current.map((e) => e.refl).filter(Boolean) as Reflector[])
  })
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
    id = focusRoom(camera)?.id ?? null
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
    const r = makeReflector(geo, res, '#ffffff', Math.min(0.42, 0.12 + (0.3 - rough) * 1.2), 0.0015 + rough * 0.02, 1)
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
  const dragging = useStore((s) => !!s.dragging)
  if (!r.reflections) return null
  // nas vistas de edição o reflexo também é real, com resolução moderada
  const eco = r.quality === 'fast'
  const mirrors = q.active ? q.mirrors : eco ? 1 : 2
  const floor = q.active ? q.floorRefl : !eco
  const res = q.active ? q.reflRes : eco ? 384 : 512
  // enquanto um objeto é arrastado, o reflexo pausa para o movimento continuar leve
  if (dragging && !q.active) return null
  return (
    <>
      {mirrors > 0 && <Mirrors max={mirrors} res={res} />}
      {floor && <FloorReflection res={res} />}
    </>
  )
}
