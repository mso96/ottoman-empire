import * as THREE from 'three'
import { Suspense, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { asset } from '../env'
import { HALL } from '../data/hall'
import { M, lampGlass } from './materials'
import { art } from './art'
import { matrices } from './geom'
import { Bake } from './Bake'
import { Instanced } from './Instanced'

// What fills the hall: crystal chandeliers, tall vases, brass candelabra and real Ottoman carpets.

// ---------- carpets ----------

const pile = new Map<string, THREE.MeshStandardMaterial>()
const carpet = (name: string) => {
  if (!pile.has(name)) pile.set(name, new THREE.MeshStandardMaterial({ map: art(name), color: '#a9a2a0', roughness: 0.95, envMapIntensity: 0.35 }))
  return pile.get(name)!
}

/** A museum carpet laid on the floor. `turn` lays its length along the hall (0) or across it. */
function Rug({ name, size, at, turn = 0, y = 0.012 }: { name: string; size: [number, number]; at: [number, number]; turn?: number; y?: number }) {
  return (
    <mesh material={carpet(name)} position={[at[0], y, at[1]]} rotation={[-Math.PI / 2, 0, turn]} receiveShadow>
      <planeGeometry args={size} />
    </mesh>
  )
}

function Carpets() {
  return (
    <group>
      <Rug name="carpet_ushak" size={[9.6, 19]} at={[0, 12]} />
      <Rug name="carpet_red" size={[5.2, 8]} at={[0, 2.4]} turn={Math.PI / 2} y={0.016} />
      {[-7.6, 7.6].map((x) => (
        <group key={x}>
          <Rug name="carpet_lotto" size={[4.4, 7.4]} at={[x, 6]} />
          <Rug name="carpet_red" size={[4.4, 7]} at={[x, 14]} />
          <Rug name="carpet_lotto" size={[4.4, 7.4]} at={[x, 22]} />
        </group>
      ))}
      {[-11.9, 11.9].map((x) => (
        <group key={x}>
          {[2, 11, 20].map((z) => (
            <Rug key={z} name="carpet_red" size={[3.2, 8]} at={[x, z]} y={0.01} />
          ))}
        </group>
      ))}
    </group>
  )
}

// ---------- crystal chandelier ----------

const CRYSTAL = new THREE.OctahedronGeometry(0.045, 0).scale(1, 1.7, 1)
const crystalMat = new THREE.MeshStandardMaterial({ color: '#f4f8ff', metalness: 0.92, roughness: 0.06, envMapIntensity: 2.6, emissive: '#ffd9a0', emissiveIntensity: 0.12, flatShading: true })
const CUP = new THREE.SphereGeometry(0.06, 10, 8).scale(1, 1.6, 1)

/** Tiers of brass rings draped with strands of cut glass, lamps on every tier. */
function Crystal({ at, radius = 1.9, chain = 4 }: { at: [number, number, number]; radius?: number; chain?: number }) {
  const data = useMemo(() => {
    const k = radius / 1.9
    const tiers = [
      { R: 0.45 * k, y: 2.5 * k },
      { R: 1.05 * k, y: 1.7 * k },
      { R: 1.9 * k, y: 0.7 * k },
      { R: 1.15 * k, y: 0.2 * k },
    ]
    const crystals: { p: [number, number, number]; s: number; r: number }[] = []
    const lamps: { p: [number, number, number] }[] = []
    const strand = (a: THREE.Vector3, b: THREE.Vector3, sag: number) => {
      const n = Math.max(3, Math.round(a.distanceTo(b) / 0.11))
      for (let i = 0; i <= n; i++) {
        const t = i / n
        const p = a.clone().lerp(b, t)
        p.y -= Math.sin(t * Math.PI) * sag
        crystals.push({ p: [p.x, p.y, p.z], s: 0.8 + ((i * 7) % 5) * 0.09, r: i })
      }
    }
    const on = (tier: { R: number; y: number }, a: number) => new THREE.Vector3(Math.cos(a) * tier.R, tier.y, Math.sin(a) * tier.R)
    tiers.forEach((t, ti) => {
      const n = Math.round(10 + t.R * 8)
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2
        const next = ((i + 1) / n) * Math.PI * 2
        lamps.push({ p: [Math.cos(a) * t.R, t.y + 0.1, Math.sin(a) * t.R] })
        strand(on(t, a), on(t, next), 0.28 * k)
        const below = tiers[ti + 1]
        if (below && i % 2 === 0) strand(on(t, a), on(below, a), 0.22 * k)
        // pendants
        for (let d = 1; d <= 3; d++) crystals.push({ p: [Math.cos(a) * t.R, t.y - d * 0.1, Math.sin(a) * t.R], s: d === 3 ? 1.6 : 0.9, r: d })
      }
    })
    // the basket underneath
    for (let i = 0; i < 24; i++) strand(on(tiers[3], (i / 24) * Math.PI * 2), new THREE.Vector3(0, -0.55 * k, 0), 0.25 * k)
    return { tiers, crystals: matrices(crystals), lamps: matrices(lamps), k }
  }, [radius])
  const g = useRef<THREE.Group>(null!)
  useFrame(({ clock }) => (g.current.rotation.y = Math.sin(clock.elapsedTime * 0.17) * 0.05))
  return (
    <group position={at}>
      <group ref={g}>
        <Bake>
          {data.tiers.map((t, i) => (
            <mesh key={i} material={M.brass()} position={[0, t.y, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[t.R, 0.035, 6, 48]} />
            </mesh>
          ))}
          <mesh material={M.gold()} position={[0, data.k * 1.4, 0]}>
            <cylinderGeometry args={[0.05, 0.05, data.k * 3, 10]} />
          </mesh>
          <Instanced geometry={CRYSTAL} material={crystalMat} items={data.crystals} castShadow={false} receiveShadow={false} />
          <Instanced geometry={CUP} material={lampGlass} items={data.lamps} castShadow={false} receiveShadow={false} />
          <mesh material={crystalMat} position={[0, -data.k * 0.75, 0]}>
            <icosahedronGeometry args={[0.2 * data.k, 1]} />
          </mesh>
          <mesh material={M.brass()} position={[0, data.k * 3 + chain / 2, 0]}>
            <cylinderGeometry args={[0.03, 0.03, chain, 6]} />
          </mesh>
        </Bake>
      </group>
    </group>
  )
}

// ---------- props from Poly Haven ----------

/** A downloaded model scaled to `height`, standing with its base at the given point. */
export function Prop({ name, height, at, rot = 0 }: { name: string; height: number; at: [number, number, number]; rot?: number }) {
  const { scene } = useGLTF(asset(`/props/${name}/${name}.gltf`))
  const { object, scale, lift } = useMemo(() => {
    const object = scene.clone(true)
    object.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true
    })
    const b = new THREE.Box3().setFromObject(object)
    const scale = height / Math.max(0.001, b.max.y - b.min.y)
    return { object, scale, lift: -b.min.y * scale }
  }, [scene, height])
  return (
    <group position={[at[0], at[1] + lift, at[2]]} rotation={[0, rot, 0]} scale={scale}>
      <primitive object={object} />
    </group>
  )
}

const STAND = new THREE.LatheGeometry(
  [[0, 0], [0.42, 0], [0.44, 0.08], [0.26, 0.16], [0.18, 0.4], [0.3, 0.58], [0.34, 0.66], [0, 0.66]].map(([r, y]) => new THREE.Vector2(r, y)),
  24,
)

/** A man-high porcelain vase on a carved stand, as they stand beside the thrones. */
function Vase({ at, height = 1.5 }: { at: [number, number, number]; height?: number }) {
  return (
    <group position={at}>
      <mesh geometry={STAND} material={M.oldGold()} castShadow />
      <Prop name="antique_ceramic_vase_01" height={height} at={[0, 0.66, 0]} />
    </group>
  )
}

export function Ornaments() {
  const { cz } = HALL.dome
  return (
    <group>
      <Bake>
        <Carpets />
      </Bake>
      <Crystal at={[0, 7.6, cz]} radius={2.3} chain={11} />
      {[-9.2, 9.2].flatMap((x) => [6.5, 19.5].map((z) => <Crystal key={`${x}${z}`} at={[x, 7.4, z]} radius={1.1} chain={4.2} />))}
      <Suspense fallback={null}>
        <Bake shaded={false}>
          {[-1, 1].map((s) => (
            <group key={s}>
              <Vase at={[s * 3.95, HALL.daisTop, -0.5]} height={1.1} />
              <Vase at={[s * 12.4, 0, 7.5]} height={1.7} />
              <Vase at={[s * 12.4, 0, 17.5]} height={1.7} />
              <Vase at={[s * 4.3, HALL.daisTop, HALL.front + 1.2]} height={1.3} />
              {[2.5, 12.5, 22.5].map((z) => (
                <group key={z}>
                  <Prop name="brass_vase_01" height={1.25} at={[s * 12.9, 0, z]} />
                  <Prop name="Chandelier_03" height={1.5} at={[s * 11.6, 5.2, z + 2.5]} />
                </group>
              ))}
            </group>
          ))}
        </Bake>
      </Suspense>
    </group>
  )
}
