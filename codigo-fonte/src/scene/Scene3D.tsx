import { Suspense, useContext, useEffect, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import type { StoreApi } from 'zustand'
import { Grid } from '@react-three/drei'
import * as THREE from 'three'
import { StoreCtx, useStore, type Store } from '../store/useStore'
import { VariantCtx, useRenderUI } from '../render/ui'
import { Architecture } from './Architecture'
import { Furniture } from './Furniture'
import { Lighting } from '../lighting/Lighting'
import { Outdoor } from './Outdoor'
import { CameraRig } from '../camera/CameraRig'
import { sceneApi } from './sceneApi'
import { setMaxAnisotropy } from '../materials/textures'
import { floorClick } from './interaction'
import { ItemGizmo } from './ItemGizmo'
import { ResizeHandles } from './ResizeHandles'
import { PostFX } from '../render/PostFX'
import { Reflections } from '../render/Reflections'
import { useQuality } from '../render/hooks'
import { SequencePlayer } from '../render/sequence'

function Bridge() {
  const { gl, scene, camera } = useThree()
  const root = useRef<THREE.Group>(null)
  const variant = useContext(VariantCtx)
  useEffect(() => {
    if (variant) return
    sceneApi.gl = gl
    sceneApi.scene = scene
    sceneApi.camera = camera
    setMaxAnisotropy(gl.capabilities.getMaxAnisotropy())
    const onLost = (e: Event) => {
      e.preventDefault()
      useStore.getState().set({ webglError: 'O contexto gráfico (WebGL) foi perdido. Tente recarregar a cena.' })
    }
    const onRestored = () => useStore.getState().set({ webglError: null })
    gl.domElement.addEventListener('webglcontextlost', onLost)
    gl.domElement.addEventListener('webglcontextrestored', onRestored)
    return () => {
      gl.domElement.removeEventListener('webglcontextlost', onLost)
      gl.domElement.removeEventListener('webglcontextrestored', onRestored)
    }
  }, [gl, scene, camera, variant])
  useEffect(() => {
    if (variant) return
    sceneApi.modelRoot = root.current
    return () => {
      sceneApi.modelRoot = null
    }
  })
  const mode = useStore((s) => s.mode)
  const showGrid = useStore((s) => s.showGrid)
  return (
    <>
      <group ref={root} name="studio-model">
        <Architecture />
        <Furniture />
      </group>
      {!variant && <ItemGizmo />}
      {!variant && <ResizeHandles />}
      {/* chão de interação (fora dos ambientes) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} onClick={(e) => floorClick(e, null)} visible={false}>
        <planeGeometry args={[400, 400]} />
        <meshBasicMaterial />
      </mesh>
      {showGrid && mode !== 'presentation' && mode !== 'render' && mode !== 'walk' && (
        <Grid position={[0, -0.001, 0]} args={[60, 60]} cellSize={1} sectionSize={5} cellColor="#2b3140" sectionColor="#3d4558" fadeDistance={45} fadeStrength={1.5} infiniteGrid={false} />
      )}
    </>
  )
}

/** Na cena variante, a câmera acompanha a câmera principal (mesmo enquadramento e lente). */
function SyncCamera() {
  const { camera } = useThree()
  useFrame(() => {
    const src = sceneApi.camera as THREE.PerspectiveCamera | null
    const c = camera as THREE.PerspectiveCamera
    if (!src || !c.isPerspectiveCamera) return
    c.position.copy(src.position)
    c.quaternion.copy(src.quaternion)
    if (c.fov !== src.fov || c.aspect !== src.aspect) {
      c.fov = src.fov
      c.aspect = src.aspect
      c.updateProjectionMatrix()
    }
    c.projectionMatrix.copy(src.projectionMatrix)
    c.projectionMatrixInverse.copy(src.projectionMatrixInverse)
  }, -2)
  return null
}

export function Scene3D({ variant }: { variant?: StoreApi<Store> }) {
  const mode = useStore((s) => s.mode)
  const exposure = useStore((s) => s.doc.settings.exposure)
  const layout = useStore((s) => s.layout)
  const exporting = useRenderUI((s) => s.exporting)
  const visible = (!(mode === 'edit' || mode === 'maquete') || layout !== 'plan') && !exporting
  const q = useQuality()
  const bgDay = mode === 'edit' || mode === 'maquete'
  return (
    <Canvas
      frameloop={visible ? 'always' : 'never'}
      shadows="percentage"
      dpr={q.active ? q.dpr : [1, 1.5]}
      camera={{ fov: 45, near: 0.05, far: 600, position: [10, 8, 12] }}
      gl={{ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: exposure }}
      onPointerMissed={(e) => {
        const s = useStore.getState()
        if (s.tool === 'select' && e.button === 0 && !s.dragging) s.select([])
      }}
    >
      {bgDay && <color attach="background" args={['#161a22']} />}
      <StoreCtx.Provider value={variant ?? null}>
      <VariantCtx.Provider value={!!variant}>
      <Suspense fallback={null}>
        <Lighting />
        <PostFX />
        <Reflections />
        <SequencePlayer />
        <Outdoor />
        <Bridge />
        {variant ? <SyncCamera /> : <CameraRig />}
      </Suspense>
      </VariantCtx.Provider>
      </StoreCtx.Provider>
    </Canvas>
  )
}
