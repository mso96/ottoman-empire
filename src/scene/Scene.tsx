import * as THREE from 'three'
import { Suspense, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { PerformanceMonitor, useProgress } from '@react-three/drei'
import { useCourt } from '../store'
import { EYE } from '../data/hall'
import { setMaxAnisotropy } from './textures'
import { Lighting } from './Lighting'
import { Hall } from './Hall'
import { Furnishings } from './Furnishings'
import { Ornaments } from './Ornaments'
import { setArtAnisotropy } from './art'
import { Court, Guards } from './Court'
import { SeatedCamera } from './SeatedCamera'
import { Effects } from './Effects'
import { WalkCamera } from './WalkCamera'
import { Library } from './Library'
import { GoldChests } from './GoldChest'
import { Door } from './Door'
import { Treasury } from './Treasury'
import { Chamber } from './Chamber'
import { HALL } from '../data/hall'

export function Scene() {
  const quality = useCourt((s) => s.quality)
  const area = useCourt((s) => s.area)
  const walking = useCourt((s) => s.walking)
  const maxDpr = quality === 'high' ? Math.min(2, window.devicePixelRatio) : 1
  const [dpr, setDpr] = useState(maxDpr)
  return (
    <Canvas
      key={quality}
      shadows={quality === 'high' ? 'soft' : true}
      dpr={Math.min(dpr, maxDpr)}
      camera={{ fov: 58, near: 0.05, far: 120, position: EYE }}
      gl={{ antialias: false, powerPreference: 'high-performance', toneMapping: THREE.NoToneMapping, preserveDrawingBuffer: true, stencil: false }}
      onCreated={({ gl }) => {
        setMaxAnisotropy(gl.capabilities.getMaxAnisotropy())
        setArtAnisotropy(gl.capabilities.getMaxAnisotropy())
      }}
    >
      <PerformanceMonitor onChange={({ factor }) => setDpr(0.6 + factor * (maxDpr - 0.6))} />
      <Lighting />
      <SeatedCamera />
      {walking && <WalkCamera />}
      <Suspense fallback={null}>
        <Court />
        {/* the hall stays built while a cutscene is down in the Cellat's chamber */}
        {area === 'cellat' && <Chamber />}
        {area === 'hall' || area === 'cellat' ? (
          <group visible={area === 'hall'}>
            <Hall />
            <Furnishings />
            <Ornaments />
            <Guards />
            <GoldChests />
            <Door to="library" position={[HALL.halfWidth - 0.45, 0, 10]} rotation={-Math.PI / 2} />
            <Door to="treasury" position={[-(HALL.halfWidth - 0.45), 0, 20]} rotation={Math.PI / 2} />
            <Door to="cellat" position={[HALL.halfWidth - 0.45, 0, 20]} rotation={-Math.PI / 2} plain />
          </group>
        ) : area === 'library' ? (
          <Library />
        ) : (
          <Treasury />
        )}
        <Built />
      </Suspense>
      <Effects />
    </Canvas>
  )
}

/** Lifts the curtain once nothing is being loaded any more and the room has been drawn a few times. */
function Built() {
  const drawn = useRef(0)
  useFrame(() => {
    if (useProgress.getState().active) drawn.current = 0
    else if (++drawn.current === 8) useCourt.setState({ built: true })
  })
  return null
}
