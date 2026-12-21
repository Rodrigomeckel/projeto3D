import { Suspense, useEffect, useRef } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Grid } from '@react-three/drei'
import * as THREE from 'three'
import { useStore } from '../store/useStore'
import { Architecture } from './Architecture'
import { Furniture } from './Furniture'
import { Lighting } from '../lighting/Lighting'
import { BuildingContext } from './Context'
import { CameraRig } from '../camera/CameraRig'
import { sceneApi } from './sceneApi'
import { setMaxAnisotropy } from '../materials/textures'
import { floorClick } from './interaction'
import { ItemGizmo } from './ItemGizmo'

function Bridge() {
  const { gl, scene, camera } = useThree()
  const root = useRef<THREE.Group>(null)
  useEffect(() => {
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
  }, [gl, scene, camera])
  useEffect(() => {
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
      <ItemGizmo />
      {/* chão de interação (fora dos ambientes) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} onClick={(e) => floorClick(e, null)} visible={false}>
        <planeGeometry args={[400, 400]} />
        <meshBasicMaterial />
      </mesh>
      {showGrid && mode !== 'presentation' && mode !== 'render' && (
        <Grid position={[0, -0.001, 0]} args={[60, 60]} cellSize={1} sectionSize={5} cellColor="#2b3140" sectionColor="#3d4558" fadeDistance={45} fadeStrength={1.5} infiniteGrid={false} />
      )}
    </>
  )
}

export function Scene3D() {
  const mode = useStore((s) => s.mode)
  const exposure = useStore((s) => s.doc.settings.exposure)
  const layout = useStore((s) => s.layout)
  const visible = !(mode === 'edit' || mode === 'maquete') || layout !== 'plan'
  const high = mode === 'render' || mode === 'presentation' || mode === 'walk'
  const bgDay = mode === 'edit' || mode === 'maquete'
  return (
    <Canvas
      frameloop={visible ? 'always' : 'never'}
      shadows="percentage"
      dpr={high ? [1, 2] : [1, 1.5]}
      camera={{ fov: 45, near: 0.05, far: 600, position: [10, 8, 12] }}
      gl={{ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: exposure }}
      onPointerMissed={(e) => {
        const s = useStore.getState()
        if (s.tool === 'select' && e.button === 0 && !s.dragging) s.select([])
      }}
    >
      {bgDay && <color attach="background" args={['#161a22']} />}
      <Suspense fallback={null}>
        <Lighting quality={high ? 'high' : 'edit'} />
        <BuildingContext />
        <Bridge />
        <CameraRig />
      </Suspense>
    </Canvas>
  )
}
