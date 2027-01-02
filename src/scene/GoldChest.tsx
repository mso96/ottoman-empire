import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { asset } from '../env'
import { useCourt } from '../store'
import { CHESTS, chestsFull, chestsOpen } from '../data/hall'
import { motion } from '../motion'
import { Bake } from './Bake'
import { Instanced } from './Instanced'

// The chests: the gold in them rises with every token spent, thrown in by the Defterdar.

const FILE = asset('/props/treasure_chest/treasure_chest.gltf')
const coin = new THREE.CylinderGeometry(0.036, 0.036, 0.007, 10)
const GOLD = new THREE.MeshStandardMaterial({ color: '#e9b949', metalness: 1, roughness: 0.27, envMapIntensity: 1.35 })
const W = 0.43
const D = 0.215

/** One bed of coins, domed in the middle; it is lifted and swelled as the chest fills. */
function bed() {
  let n = 4177
  const rnd = () => ((n = (n * 9301 + 49297) % 233280) / 233280)
  const o = new THREE.Object3D()
  return Array.from({ length: 620 }, () => {
    const x = (rnd() * 2 - 1) * W
    const z = (rnd() * 2 - 1) * D
    const dome = (1 - (x / W) ** 2) * (1 - (z / D) ** 2)
    o.position.set(x, dome * 0.13 * (1 - rnd() * rnd() * 0.35), z)
    o.rotation.set((rnd() - 0.5) * 1.1, rnd() * 3, (rnd() - 0.5) * 1.1)
    o.updateMatrix()
    return o.matrix.clone()
  })
}

function Chest({ index, coins }: { index: number; coins: THREE.Matrix4[] }) {
  const [x, z, turn] = CHESTS[index]
  const { scene } = useGLTF(FILE)
  const fill = useCourt((s) => Math.min(1, Math.max(0, chestsFull(s) - index)))
  const heap = useRef<THREE.Group>(null!)
  const level = useRef(fill)
  const object = useMemo(() => {
    const object = scene.clone(true)
    const lid = object.getObjectByName('treasure_chest_lid')
    const lock = object.getObjectByName('treasure_chest_lock')
    if (lid && lock) lid.attach(lock)
    lid?.rotateX(-1.9)
    object.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true
    })
    return object
  }, [scene])
  useFrame((_, dt) => {
    level.current += (fill - level.current) * (1 - Math.exp(-1.6 * dt))
    const f = level.current
    heap.current.visible = f > 0.005
    heap.current.position.y = 0.3 + 0.14 * Math.sqrt(f)
    heap.current.scale.y = 0.7 + f * 1.5
  })
  return (
    <group position={[x, 0.02, z]} rotation={[0, turn, 0]}>
      <group scale={1.35}>
        <Bake>
          <primitive object={object} />
        </Bake>
      </group>
      <group ref={heap}>
        <mesh material={GOLD} position={[0, -0.02, 0]}>
          <boxGeometry args={[W * 2, 0.06, D * 2]} />
        </mesh>
        <Instanced geometry={coin} material={GOLD} items={coins} castShadow={false} />
      </group>
    </group>
  )
}

const FLYING = 56
/** The throw: from the Defterdar's hands when he stands near, otherwise falling from above. */
function Pour() {
  const pour = useCourt((s) => s.pour)
  const mesh = useRef<THREE.InstancedMesh>(null!)
  const flight = useRef<{ t: number; items: { from: THREE.Vector3; to: THREE.Vector3; at: number; spin: number }[] } | null>(null)
  const o = useMemo(() => new THREE.Object3D(), [])
  useEffect(() => {
    if (!pour) return
    const s = useCourt.getState()
    const [x, z, turn] = CHESTS[chestsOpen(s) - 1]
    const m = motion('defterdar').pos
    const near = Math.hypot(m.x - x, m.z - z) < 3.2
    const count = Math.min(FLYING, pour.n)
    flight.current = {
      t: 0,
      items: Array.from({ length: count }, (_, i) => {
        const u = (Math.random() * 2 - 1) * 0.3
        const v = (Math.random() * 2 - 1) * 0.12
        const from = near ? new THREE.Vector3(m.x, 1.12, m.z).lerp(new THREE.Vector3(x, 1.12, z), 0.24) : new THREE.Vector3(x, 2.4, z)
        from.x += (Math.random() - 0.5) * 0.16
        from.y += (Math.random() - 0.5) * 0.1
        return { from, to: new THREE.Vector3(x + u * Math.cos(turn) + v * Math.sin(turn), 0.5, z - u * Math.sin(turn) + v * Math.cos(turn)), at: 0.15 + (i / count) * 1.5, spin: Math.random() * 9 }
      }),
    }
  }, [pour])
  useFrame((_, dt) => {
    const f = flight.current
    mesh.current.visible = !!f
    if (!f) return
    f.t += Math.min(dt, 0.05)
    let busy = false
    for (let i = 0; i < FLYING; i++) {
      const c = f.items[i]
      const k = c ? (f.t - c.at) / 0.55 : 2
      if (k < 1) busy = true
      if (k < 0 || k >= 1) o.scale.setScalar(0)
      else {
        o.scale.setScalar(1)
        o.position.lerpVectors(c.from, c.to, k)
        o.position.y += Math.sin(k * Math.PI) * 0.34 - k * (1 - k) * 0.2
        o.rotation.set(c.spin + k * 9, c.spin, k * 7)
      }
      o.updateMatrix()
      mesh.current.setMatrixAt(i, o.matrix)
    }
    mesh.current.instanceMatrix.needsUpdate = true
    if (!busy) flight.current = null
  })
  return <instancedMesh ref={mesh} args={[coin, GOLD, FLYING]} frustumCulled={false} castShadow />
}

export function GoldChests() {
  const open = useCourt(chestsOpen)
  const coins = useMemo(bed, [])
  return (
    <>
      {CHESTS.slice(0, open).map((_, i) => (
        <Chest key={i} index={i} coins={coins} />
      ))}
      <Pour />
    </>
  )
}
