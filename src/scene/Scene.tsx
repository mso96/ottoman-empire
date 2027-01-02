import * as THREE from 'three'
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { Canvas, events, useThree } from '@react-three/fiber'
import { useCourt, type Area } from '../store'
import { EYE } from '../data/hall'
import { setMaxAnisotropy } from './textures'
import { Lighting } from './Lighting'
import { Hall } from './Hall'
import { Furnishings } from './Furnishings'
import { Ornaments } from './Ornaments'
import { setArtAnisotropy } from './art'
import { Court, Guards, ModelBoundary, Places } from './Court'
import { SeatedCamera } from './SeatedCamera'
import { Effects } from './Effects'
import { WalkCamera } from './WalkCamera'
import { Library } from './Library'
import { GoldChests } from './GoldChest'
import { Door } from './Door'
import { Treasury } from './Treasury'
import { Chamber } from './Chamber'
import { BlockLight, Execution } from './Execution'
import { Beat, Pace, paceOf } from './Pace'
import { prepare, settled } from './prepare'
import { HALL } from '../data/hall'

type Store = Parameters<typeof events>[0]
/** a click only finds what is in the room one is in */
const pointer = (store: Store) => ({
  ...events(store),
  filter: (hits: THREE.Intersection[]) =>
    hits.filter((h) => {
      for (let o = h.object.parent; o; o = o.parent) if (!o.visible) return false
      return true
    }),
})

/** What stands in each room. Made once: nothing in them is thought over again when the Sultan walks about. */
const ROOMS: Record<Area, ReactNode> = {
  hall: (
    <>
      <Hall />
      <Furnishings />
      <Ornaments />
      <Places />
      <Guards />
      <GoldChests />
      <Door to="library" position={[HALL.halfWidth - 0.45, 0, 10]} rotation={-Math.PI / 2} />
      <Door to="treasury" position={[-(HALL.halfWidth - 0.45), 0, 20]} rotation={Math.PI / 2} />
      <Door to="cellat" position={[HALL.halfWidth - 0.45, 0, 20]} rotation={-Math.PI / 2} plain />
    </>
  ),
  library: <Library />,
  treasury: <Treasury />,
  cellat: (
    <>
      <Chamber />
      <BlockLight />
      <ModelBoundary>
        <Execution />
      </ModelBoundary>
    </>
  ),
}

export function Scene() {
  const quality = useCourt((s) => s.quality)
  const area = useCourt((s) => s.area)
  const door = useCourt((s) => s.door)
  const walking = useCourt((s) => s.walking)
  const inner = useCourt((s) => s.built && s.unlocked)
  const [step, setStep] = useState(0)
  const { dpr, plain, last } = paceOf(quality, step)
  // a room is built while the Sultan stands at its door, and stays. The Cellat's comes with a cut: it is ready beforehand
  // for those who may see it, and for nobody else is anything of it even fetched.
  const [rooms] = useState(() => new Set<Area>(['hall']))
  rooms.add(area)
  if (door && door !== 'cellat') rooms.add(door)
  if (inner) rooms.add('cellat')
  return (
    <Canvas
      key={quality}
      frameloop="never"
      shadows="percentage"
      dpr={dpr}
      events={pointer}
      camera={{ fov: 58, near: 0.05, far: 120, position: EYE }}
      gl={{ antialias: false, powerPreference: 'high-performance', toneMapping: THREE.NoToneMapping, stencil: false }}
      onCreated={({ gl, scene }) => {
        scene.visible = false
        // asking every shader how it went makes the page wait for it
        gl.debug.checkShaderErrors = import.meta.env.DEV
        setMaxAnisotropy(gl.capabilities.getMaxAnisotropy())
        setArtAnisotropy(gl.capabilities.getMaxAnisotropy())
      }}
    >
      <Beat />
      <Pace step={step} last={last} move={(by) => setStep((s) => s + by)} />
      <Lighting />
      <SeatedCamera />
      {walking && <WalkCamera />}
      <Suspense fallback={null}>
        <Court />
      </Suspense>
      {(Object.keys(ROOMS) as Area[]).map((of) => rooms.has(of) && <Room key={of} of={of} />)}
      <Effects plain={plain} />
    </Canvas>
  )
}

/** A room of the palace, seen only from within. */
function Room({ of }: { of: Area }) {
  const here = useCourt((s) => s.area === of)
  const group = useRef<THREE.Group>(null!)
  const get = useThree((s) => s.get)
  useEffect(() => {
    void (async () => {
      const { gl, scene } = get()
      const { built, area } = useCourt.getState()
      // everything is made for the light it stands in. The first room also waits for the people, though not for ever.
      const start = performance.now()
      await settled(() => !!scene.environment && (built || useCourt.getState().ready || performance.now() - start > 5000))
      if (!group.current) return
      if (built || area === of) await prepare(gl, scene, get().camera, group.current)
      if (built || area !== of) return
      // the first room is ready: the curtain lifts
      scene.visible = true
      for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame)
      useCourt.setState({ built: true })
    })()
  }, [get, of])
  return (
    <group ref={group} visible={here} userData={{ room: of }}>
      <Suspense fallback={null}>{ROOMS[of]}</Suspense>
    </group>
  )
}
