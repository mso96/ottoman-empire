import * as THREE from 'three'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { FOUNTAIN, HALL } from '../data/hall'
import { useCourt } from '../store'
import { M } from './materials'
import { softSprite } from './textures'
import { uvBox } from './geom'
import { env } from './env'
import { Throne } from './Throne'

const lathe = (pts: [number, number][], seg = 32) =>
  new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    seg,
  )

// ---------- carpets & cushions ----------

/** Warm point lights that wake up at dusk (no shadows, cheap). */
function LampLights() {
  const quality = useCourt((s) => s.quality)
  const refs = useRef<THREE.PointLight[]>([])
  const spots: [number, number, number, number][] = [
    [HALL.dome.cx, 6.6, HALL.dome.cz, 90],
    [-9.2, 6.6, 6.5, 30],
    [9.2, 6.6, 6.5, 30],
    [-9.2, 6.6, 19.5, 30],
    [9.2, 6.6, 19.5, 30],
    [0, 6, HALL.front + 6, 45],
    [-4.5, 3.6, 0.8, 9],
    [4.5, 3.6, 0.8, 9],
  ]
  useFrame(({ clock }) => {
    const flicker = 1 + Math.sin(clock.elapsedTime * 9) * 0.03 + Math.sin(clock.elapsedTime * 23) * 0.02
    refs.current.forEach((l, i) => {
      if (l) l.intensity = spots[i][3] * (0.25 + env.night * 0.9) * flicker
    })
  })
  const list = quality === 'low' ? spots.slice(0, 1) : spots
  return (
    <>
      {list.map(([x, y, z], i) => (
        <pointLight key={i} ref={(l) => void (refs.current[i] = l!)} position={[x, y, z]} color="#ffb766" distance={i === 0 ? 34 : 18} decay={1.4} />
      ))}
    </>
  )
}

// ---------- incense ----------

const SMOKE_TEX = softSprite()
function Censer({ at }: { at: [number, number, number] }) {
  const g = useMemo(
    () =>
      lathe([
        [0.0, 0],
        [0.16, 0.0],
        [0.1, 0.06],
        [0.05, 0.4],
        [0.18, 0.5],
        [0.24, 0.62],
        [0.2, 0.72],
        [0.12, 0.78],
        [0.14, 0.86],
        [0.04, 0.98],
        [0.0, 1.02],
      ]),
    [],
  )
  const N = 22
  const puffs = useRef<THREE.Sprite[]>([])
  const seeds = useMemo(() => Array.from({ length: N }, (_, i) => ({ t: i / N, a: Math.random() * 6, s: 0.6 + Math.random() * 0.6 })), [])
  const mats = useMemo(
    () => Array.from({ length: N }, () => new THREE.SpriteMaterial({ map: SMOKE_TEX, color: '#e9ddd0', transparent: true, depthWrite: false, opacity: 0 })),
    [],
  )
  useFrame(({ clock }, dt) => {
    const t0 = clock.elapsedTime
    seeds.forEach((sd, i) => {
      sd.t = (sd.t + dt * 0.07 * sd.s) % 1
      const p = puffs.current[i]
      if (!p) return
      const t = sd.t
      const curl = Math.sin(t0 * 0.6 + sd.a + t * 6) * t * 0.45
      p.position.set(curl, 1.0 + t * 3.4, Math.cos(t0 * 0.5 + sd.a + t * 5) * t * 0.3)
      const sc = 0.18 + t * 1.3
      p.scale.set(sc, sc, sc)
      mats[i].opacity = Math.sin(t * Math.PI) * 0.22
      mats[i].rotation = sd.a + t * 2
    })
  })
  return (
    <group position={at}>
      <mesh geometry={g} material={M.brass()} castShadow />
      {seeds.map((_, i) => (
        <sprite key={i} ref={(s) => void (puffs.current[i] = s!)} material={mats[i]} />
      ))}
    </group>
  )
}

// ---------- selsebil (cascade wall fountain) ----------

function Selsebil() {
  const [fx, fz] = FOUNTAIN
  const g = useMemo(
    () => ({
      panel: uvBox(0.35, 4.6, 3.0, 1.4),
      frame: uvBox(0.4, 0.25, 3.3, 1),
      bowl: new THREE.SphereGeometry(0.26, 24, 12, 0, Math.PI, 0, Math.PI / 2).rotateZ(-Math.PI / 2).rotateY(Math.PI / 2),
      basin: uvBox(1.2, 0.6, 3.2, 1),
      water: new THREE.PlaneGeometry(0.9, 2.9),
    }),
    [],
  )
  const bowls = useMemo(() => {
    const out: [number, number][] = []
    for (let row = 0; row < 4; row++) {
      const n = row % 2 ? 2 : 3
      for (let k = 0; k < n; k++) out.push([3.3 - row * 0.75, (k - (n - 1) / 2) * 0.8])
    }
    return out
  }, [])
  // droplets falling from bowl lip to bowl
  const COUNT = 260
  const state = useMemo(() => {
    const pos = new Float32Array(COUNT * 3)
    const vel = new Float32Array(COUNT * 3)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return { pos, vel, geo }
  }, [])
  const respawn = (i: number) => {
    const [y, z] = bowls[Math.floor(Math.random() * bowls.length)]
    state.pos.set([0.42 + Math.random() * 0.04, y - 0.02, z + (Math.random() - 0.5) * 0.25], i * 3)
    state.vel.set([0.12 + Math.random() * 0.08, 0, 0], i * 3)
  }
  useMemo(() => {
    for (let i = 0; i < COUNT; i++) respawn(i)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    for (let i = 0; i < COUNT; i++) {
      const j = i * 3
      state.vel[j + 1] -= 9.8 * dt
      state.pos[j] += state.vel[j] * dt
      state.pos[j + 1] += state.vel[j + 1] * dt
      if (state.pos[j + 1] < 0.6 || Math.random() < 0.004) respawn(i)
    }
    state.geo.attributes.position.needsUpdate = true
  })
  // it is made to be seen from the throne; the start screen sees it from the side
  const sits = useCourt((s) => !s.opening)
  return (
    <group position={[fx, 0, fz]} visible={sits}>
      <mesh geometry={g.panel} material={M.marble()} position={[0.1, 2.3, 0]} castShadow receiveShadow />
      <mesh geometry={g.frame} material={M.gold()} position={[0.12, 4.65, 0]} />
      {bowls.map(([y, z], i) => (
        <mesh key={i} geometry={g.bowl} material={M.marble()} position={[0.3, y, z]} castShadow />
      ))}
      <mesh geometry={g.basin} material={M.darkMarble()} position={[0.75, 0.3, 0]} castShadow receiveShadow />
      <mesh geometry={g.water} material={M.water()} rotation={[-Math.PI / 2, 0, 0]} position={[0.75, 0.56, 0]} />
      <points geometry={state.geo} frustumCulled={false}>
        <pointsMaterial color="#d8f0f2" size={0.025} transparent opacity={0.85} depthWrite={false} />
      </points>
    </group>
  )
}

// ---------- the executioner's block by the door ----------

export function Furnishings() {
  return (
    <>
      <Throne />
      <LampLights />
      <Censer at={[-3.3, HALL.daisTop, -1.7]} />
      <Censer at={[3.3, HALL.daisTop, -1.7]} />
      <Selsebil />
    </>
  )
}
