import * as THREE from 'three'
import { useMemo } from 'react'
import { RoundedBox, useGLTF } from '@react-three/drei'
import { asset } from '../env'
import { useCourt } from '../store'
import { summon } from '../controller'
import { M, lampGlass } from './materials'
import { pbr } from './textures'
import { arabesque, art, CRIMSON, IVORY, NIGHTBLUE } from './art'
import { uvPlane } from './geom'
import { Instanced } from './Instanced'
import { Bake } from './Bake'
import { Unlit } from './Furnishings'
import { Door } from './Door'
import { Prop } from './Ornaments'
import { HEAPS, VITRINES, TREASURY as T } from '../data/treasury'

// The Imperial Treasury: a long vaulted room with velvet niches, glass cases, open chests,
// drifts of coin and the Defterdar's ledger.

const R = T.halfWidth // the vault spans the whole width
const SPRING = 3.6
const RISE = 0.55 // vault height as a share of its radius
const RIBS = [-4, -0.5, 3, 6.5, 10]
const BAYS = [-2.25, 1.25, 4.75, 8.25]
const LAMPS = [-1, 3, 7]
const CENTRE_Z = (T.back + T.front) / 2
const LENGTH = T.front - T.back

function useMats() {
  return useMemo(() => {
    const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p)
    const gem = (color: string, glow = 0.18) =>
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, metalness: 0.6, roughness: 0.04, envMapIntensity: 3, flatShading: true })
    return {
      wall: std({ map: arabesque(IVORY, 31, 3, 2), roughness: 0.6 }),
      vault: std({ map: arabesque(NIGHTBLUE, 32, 9, 12), roughness: 0.55, side: THREE.BackSide }),
      lunette: std({ map: arabesque(CRIMSON, 33, 5, 3), roughness: 0.55 }),
      strip: std({ map: art('tile_field', 0.5, 2), roughness: 0.4 }),
      panel: std({ map: art('panel_cypress'), roughness: 0.34 }),
      inscription: std({ map: art('inscription', 2, 1), roughness: 0.3, metalness: 0.2 }),
      shamsa: std({ map: art('shamsa2'), roughness: 0.4, metalness: 0.35 }),
      velvet: M.velvet('#7c101c'),
      green: M.velvet('#0f4034'),
      glass: std({ color: '#cfe4ff', transparent: true, opacity: 0.05, roughness: 0.12, metalness: 0.4, depthWrite: false }),
      // metal coins: a little rougher than the gilding so a heap reads as many pieces
      coin: std({ color: '#e3b64f', metalness: 1, roughness: 0.3 }),
      diamond: gem('#dfeaff', 0.22),
      emerald: gem('#0fa368'),
      ruby: gem('#c01430'),
      sapphire: gem('#1d4fc4'),
      pearl: std({ color: '#f2ead9', roughness: 0.18, metalness: 0.25 }),
      plume: std({ color: '#efe6d2', roughness: 0.9, side: THREE.DoubleSide }),
      rug: std({ map: art('carpet_ushak'), color: '#b9b2ae', roughness: 0.95 }),
    }
  }, [])
}
type Mats = ReturnType<typeof useMats>

const gemGeometry = new THREE.IcosahedronGeometry(1, 0)
const coinGeometry = new THREE.CylinderGeometry(0.055, 0.055, 0.014, 14)

/** A drift of coins: a dense cone of little discs, lying every which way. */
function Heap({ m, x, z, radius, height, seed }: { m: Mats; x: number; z: number; radius: number; height: number; seed: number }) {
  const quality = useCourt((s) => s.quality)
  const { coins, gems } = useMemo(() => {
    let n = seed * 7919
    const rnd = () => ((n = (n * 9301 + 49297) % 233280) / 233280)
    const o = new THREE.Object3D()
    const coins: THREE.Matrix4[] = []
    const count = Math.round(radius * radius * (quality === 'high' ? 1700 : 700))
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2
      const d = Math.sqrt(rnd()) * radius
      const top = height * (1 - d / radius)
      // most coins sit on the surface of the cone, where they can be seen
      o.position.set(Math.cos(a) * d, 0.01 + top * (1 - rnd() * rnd() * 0.5), Math.sin(a) * d)
      o.rotation.set((rnd() - 0.5) * 1.3, rnd() * 3, (rnd() - 0.5) * 1.3)
      o.updateMatrix()
      coins.push(o.matrix.clone())
    }
    const gems = Array.from({ length: Math.round(radius * 14) }, () => {
      const a = rnd() * Math.PI * 2
      const d = Math.sqrt(rnd()) * radius * 0.9
      return { p: [Math.cos(a) * d, height * (1 - d / radius) + 0.04, Math.sin(a) * d] as const, kind: Math.floor(rnd() * 3), s: 0.03 + rnd() * 0.025 }
    })
    return { coins, gems }
  }, [radius, height, seed, quality])
  return (
    <group position={[x, 0, z]}>
      <mesh material={m.coin} position={[0, height * 0.32, 0]}>
        <coneGeometry args={[radius * 0.86, height * 0.64, 32]} />
      </mesh>
      <Instanced key={coins.length} geometry={coinGeometry} material={m.coin} items={coins} />
      {gems.map((g, i) => (
        <mesh key={i} geometry={gemGeometry} material={[m.ruby, m.emerald, m.sapphire][g.kind]} position={[...g.p]} scale={g.s} rotation={[i, i * 2, 0]} />
      ))}
    </group>
  )
}

/** A Poly Haven chest with its lid thrown back and brimming with gold. */
function Chest({ m, at, rot }: { m: Mats; at: [number, number, number]; rot: number }) {
  const { scene } = useGLTF(asset('/props/treasure_chest/treasure_chest.gltf'))
  const object = useMemo(() => {
    const object = scene.clone(true)
    // the lid and its lock swing about the hinge, which is the lid node's own origin
    const lid = object.getObjectByName('treasure_chest_lid')
    const lock = object.getObjectByName('treasure_chest_lock')
    if (lid && lock) lid.attach(lock)
    lid?.rotateX(-1.9)
    object.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true
    })
    return object
  }, [scene])
  return (
    <group position={at} rotation={[0, rot, 0]}>
      <group scale={1.35}>
        <primitive object={object} />
      </group>
      <group position={[0, 0.42, 0]} scale={[1.45, 1, 0.75]}>
        <Heap m={m} x={0} z={0} radius={0.36} height={0.24} seed={Math.round(Math.abs(rot) * 10) + 20} />
      </group>
    </group>
  )
}

/** A ring of small stones around a centre, facing +z. */
function Halo({ material, count, radius, size, squash = 1 }: { material: THREE.Material; count: number; radius: number; size: number; squash?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2
        return <mesh key={i} geometry={gemGeometry} material={material} position={[Math.cos(a) * radius, Math.sin(a) * radius * squash, 0]} scale={size} />
      })}
    </>
  )
}

/** The great pear diamond in its two rows of brilliants. */
function GreatDiamond({ m }: { m: Mats }) {
  return (
    <group position={[0, 0.27, 0]} rotation={[-0.15, 0, 0]}>
      <mesh geometry={gemGeometry} material={m.diamond} scale={[0.1, 0.14, 0.06]} />
      <Halo material={m.diamond} count={18} radius={0.14} size={0.028} squash={1.3} />
      <Halo material={m.diamond} count={26} radius={0.19} size={0.022} squash={1.3} />
      <mesh material={M.gold()} position={[0, 0, -0.04]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 1.3]}>
        <cylinderGeometry args={[0.2, 0.2, 0.02, 40]} />
      </mesh>
    </group>
  )
}

/** A dagger set with three great emeralds. */
function EmeraldDagger({ m }: { m: Mats }) {
  return (
    <group position={[0, 0.07, 0]} rotation={[-1.25, 0, 0.8]}>
      <Prop name="ornate_medieval_dagger" height={0.7} at={[0, -0.33, 0]} />
      {[0.14, 0.21, 0.28].map((y) => (
        <mesh key={y} geometry={gemGeometry} material={m.emerald} position={[0, y, 0.04]} scale={[0.038, 0.032, 0.028]} />
      ))}
    </group>
  )
}

/** A turban ornament: emerald, pearls and a white plume. */
function Aigrette({ m }: { m: Mats }) {
  return (
    <group position={[0, 0.2, 0]}>
      <mesh geometry={gemGeometry} material={m.emerald} scale={[0.09, 0.11, 0.05]} />
      <mesh material={M.gold()} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.02]}>
        <cylinderGeometry args={[0.14, 0.14, 0.02, 8]} />
      </mesh>
      <Halo material={m.pearl} count={16} radius={0.135} size={0.022} />
      <Halo material={m.ruby} count={8} radius={0.185} size={0.022} />
      {[-0.35, 0, 0.35].map((a) => (
        <group key={a} position={[0, 0.14, -0.02]} rotation={[0, 0, a]}>
          <mesh material={m.plume} position={[0, 0.24, 0]} scale={[0.05, 0.28, 1]}>
            <circleGeometry args={[1, 16]} />
          </mesh>
          <mesh material={M.gold()} position={[0, 0.2, 0.004]}>
            <boxGeometry args={[0.008, 0.42, 0.004]} />
          </mesh>
        </group>
      ))}
      {[-0.08, 0, 0.08].map((x) => (
        <mesh key={x} material={m.pearl} position={[x, -0.2, 0]}>
          <sphereGeometry args={[0.024, 12, 10]} />
        </mesh>
      ))}
    </group>
  )
}

/** A marble pedestal with a velvet cushion under glass. */
function Vitrine({ m, x, z, children }: { m: Mats; x: number; z: number; children: React.ReactNode }) {
  return (
    <group position={[x, 0, z]} rotation={[0, Math.PI, 0]}>
      <mesh material={M.darkMarble()} position={[0, 0.45, 0]} castShadow>
        <boxGeometry args={[0.9, 0.9, 0.9]} />
      </mesh>
      {[0.06, 0.92].map((y) => (
        <mesh key={y} material={M.gold()} position={[0, y, 0]}>
          <boxGeometry args={[0.98, 0.08, 0.98]} />
        </mesh>
      ))}
      <RoundedBox args={[0.6, 0.1, 0.6]} radius={0.045} material={m.velvet} position={[0, 1.01, 0]} />
      <group position={[0, 1.06, 0]}>{children}</group>
      <mesh material={m.glass} position={[0, 1.41, 0]}>
        <boxGeometry args={[0.86, 0.9, 0.86]} />
      </mesh>
      {[-0.43, 0.43].flatMap((px) =>
        [-0.43, 0.43].map((pz) => (
          <mesh key={`${px}${pz}`} material={M.gold()} position={[px, 1.41, pz]}>
            <boxGeometry args={[0.025, 0.9, 0.025]} />
          </mesh>
        )),
      )}
      {[-0.43, 0.43].map((v) => (
        <group key={v}>
          <mesh material={M.gold()} position={[0, 1.86, v]}>
            <boxGeometry args={[0.885, 0.025, 0.025]} />
          </mesh>
          <mesh material={M.gold()} position={[v, 1.86, 0]}>
            <boxGeometry args={[0.025, 0.025, 0.885]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

const archShape = (w: number, h: number) => {
  const s = new THREE.Shape()
  s.moveTo(-w / 2, 0)
  s.lineTo(w / 2, 0)
  s.lineTo(w / 2, h)
  s.quadraticCurveTo(w / 2, h + w * 0.34, 0, h + w * 0.46)
  s.quadraticCurveTo(-w / 2, h + w * 0.34, -w / 2, h)
  s.closePath()
  return s
}
const NICHE = new THREE.ShapeGeometry(archShape(2.3, 1.9), 16)
const NICHE_RIM = new THREE.TubeGeometry(
  new THREE.CatmullRomCurve3(
    archShape(2.3, 1.9)
      .getSpacedPoints(120)
      .map((p) => new THREE.Vector3(p.x, p.y, 0)),
    true,
    'catmullrom',
    0.1,
  ),
  240,
  0.055,
  8,
  true,
)

/** One bay of side wall, facing +z: tiled dado, velvet niche with shelves, inscription. */
function Bay({ m, index }: { m: Mats; index: number }) {
  return (
    <group>
      <mesh material={m.wall} position={[0, SPRING / 2, -0.02]} receiveShadow>
        <planeGeometry args={[3.5, SPRING]} />
      </mesh>
      <mesh material={M.darkMarble()} position={[0, 0.3, 0.05]}>
        <boxGeometry args={[3.5, 0.6, 0.1]} />
      </mesh>
      <mesh material={M.gold()} position={[0, 0.63, 0.07]}>
        <boxGeometry args={[3.5, 0.06, 0.12]} />
      </mesh>
      {[-1.45, 1.45].map((x) => (
        <mesh key={x} material={m.strip} position={[x, 1.85, 0]}>
          <planeGeometry args={[0.6, 2.4]} />
        </mesh>
      ))}
      <mesh geometry={NICHE} material={index % 2 ? m.green : m.velvet} position={[0, 0.66, 0.005]} />
      <mesh geometry={NICHE_RIM} material={M.gold()} position={[0, 0.66, 0.02]} />
      {[1.02, 1.82, 2.6].map((y) => (
        <group key={y} position={[0, y, 0.19]}>
          <mesh material={M.wood()}>
            <boxGeometry args={[2.1, 0.05, 0.38]} />
          </mesh>
          <mesh material={M.gold()} position={[0, 0, 0.19]}>
            <boxGeometry args={[2.12, 0.06, 0.025]} />
          </mesh>
        </group>
      ))}
      <mesh material={m.inscription} position={[0, SPRING - 0.2, 0.02]}>
        <planeGeometry args={[3.5, 0.36]} />
      </mesh>
      <mesh material={M.gold()} position={[0, SPRING, 0.08]}>
        <boxGeometry args={[3.5, 0.09, 0.16]} />
      </mesh>
    </group>
  )
}

const SHELF_ITEMS = [
  ['brass_vase_02', 0.55],
  ['brass_pot_01', 0.34],
  ['brass_vase_01', 0.62],
  ['brass_goblets', 0.36],
  ['brass_vase_03', 0.46],
] as const

/** The brass and gold on a niche's three shelves. */
function Shelves({ seed }: { seed: number }) {
  return (
    <group>
      {[1.045, 1.845, 2.625].flatMap((y, row) =>
        [-0.65, 0, 0.65].map((x, col) => {
          const [name, height] = SHELF_ITEMS[(seed * 2 + row * 3 + col) % SHELF_ITEMS.length]
          return <Prop key={`${row}${col}`} name={name} height={height} at={[x, y, 0.2]} rot={seed + col} />
        }),
      )}
    </group>
  )
}

/** A low desk with the open ledger and a pair of scales. Click for the Defterdar's report. */
function Ledger({ m }: { m: Mats }) {
  return (
    <group
      position={[T.desk.x, 0, T.desk.z]}
      rotation={[0, Math.PI - 0.5, 0]}
      onClick={(e) => {
        if (e.delta > 4) return
        e.stopPropagation()
        void summon('defterdar')
      }}
      onPointerOver={() => (document.body.style.cursor = 'pointer')}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      <Bake>
        <RoundedBox args={[1.5, 0.1, 0.8]} radius={0.03} material={M.wood()} position={[0, 0.82, 0]} castShadow />
        <mesh material={M.gold()} position={[0, 0.76, 0]}>
          <boxGeometry args={[1.42, 0.035, 0.74]} />
        </mesh>
        {[-0.66, 0.66].flatMap((x) =>
          [-0.3, 0.3].map((z) => (
            <mesh key={`${x}${z}`} material={M.wood()} position={[x, 0.39, z]}>
              <cylinderGeometry args={[0.05, 0.035, 0.78, 10]} />
            </mesh>
          )),
        )}
        {[-1, 1].map((s) => (
          <group key={s} position={[-0.22 + s * 0.17, 0.9, 0]} rotation={[0, 0, s * 0.09]}>
            <mesh material={m.velvet} position={[0, -0.018, 0]}>
              <boxGeometry args={[0.35, 0.02, 0.48]} />
            </mesh>
            <mesh material={m.plume}>
              <boxGeometry args={[0.32, 0.03, 0.45]} />
            </mesh>
          </group>
        ))}
        {/* scales */}
        <group position={[0.45, 0.87, -0.05]}>
          <mesh material={M.brass()} position={[0, 0.28, 0]}>
            <cylinderGeometry args={[0.018, 0.06, 0.56, 10]} />
          </mesh>
          <mesh material={M.brass()} position={[0, 0.55, 0]} rotation={[0, 0, 0.1]}>
            <boxGeometry args={[0.56, 0.02, 0.02]} />
          </mesh>
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.27, 0.55 + s * 0.027, 0]}>
              <mesh material={M.brass()} position={[0, -0.13, 0]}>
                <cylinderGeometry args={[0.004, 0.004, 0.26, 4]} />
              </mesh>
              <mesh material={M.brass()} position={[0, -0.27, 0]}>
                <cylinderGeometry args={[0.11, 0.07, 0.035, 20]} />
              </mesh>
              <group position={[0, -0.25, 0]}>
                <Heap m={m} x={0} z={0} radius={0.09} height={0.06} seed={s + 5} />
              </group>
            </group>
          ))}
        </group>
      </Bake>
    </group>
  )
}

export function Treasury() {
  const m = useMats()
  const floor = useMemo(() => uvPlane(R * 2, LENGTH, 2).rotateX(-Math.PI / 2), [])
  const maps = useMemo(() => pbr('marble_tiles', 1, 1), [])
  const lunette = useMemo(() => {
    const g = new THREE.CircleGeometry(R, 48, 0, Math.PI)
    g.scale(1, RISE, 1)
    return g
  }, [])
  const sides = [
    [-R, Math.PI / 2],
    [R, -Math.PI / 2],
  ] as const
  return (
    <group>
      <mesh geometry={floor} position={[0, 0, CENTRE_Z]} receiveShadow>
        <meshStandardMaterial {...maps} color="#96856e" roughness={0.55} />
      </mesh>
      <mesh material={m.rug} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 3]}>
        <planeGeometry args={[3.2, 11]} />
      </mesh>

      <Bake>
        {sides.map(([x, turn]) =>
          BAYS.map((z, i) => (
            <group key={`${x}${z}`} position={[x, 0, z]} rotation={[0, turn, 0]}>
              <Bay m={m} index={i} />
            </group>
          )),
        )}
        {sides.map(([x, turn], side) =>
          BAYS.map((z, i) => (
            <group key={`${x}${z}`} position={[x, 0, z]} rotation={[0, turn, 0]}>
              <Shelves seed={side * 4 + i} />
            </group>
          )),
        )}

        {/* end walls, each with a lunette and a medallion */}
        {([[T.back, 0], [T.front, Math.PI]] as const).map(([z, turn]) => (
          <group key={z} position={[0, 0, z]} rotation={[0, turn, 0]}>
            <mesh material={m.wall} position={[0, SPRING / 2, 0]}>
              <planeGeometry args={[R * 2, SPRING]} />
            </mesh>
            <mesh geometry={lunette} material={m.lunette} position={[0, SPRING, 0]} />
            <mesh material={m.inscription} position={[0, SPRING - 0.2, 0.02]}>
              <planeGeometry args={[R * 2, 0.36]} />
            </mesh>
            <mesh material={M.gold()} position={[0, SPRING, 0.08]}>
              <boxGeometry args={[R * 2, 0.09, 0.16]} />
            </mesh>
            {turn !== 0 && (
              <>
                <mesh material={m.shamsa} position={[0, 2.25, 0.03]}>
                  <circleGeometry args={[1.05, 56]} />
                </mesh>
                <mesh material={M.gold()} position={[0, 2.25, 0.04]}>
                  <torusGeometry args={[1.08, 0.06, 8, 72]} />
                </mesh>
                {[-3.2, 3.2].map((x) => (
                  <mesh key={x} material={m.panel} position={[x, 1.8, 0.02]}>
                    <planeGeometry args={[2.4, 2.6]} />
                  </mesh>
                ))}
              </>
            )}
          </group>
        ))}
        {/* barrel vault and its gilded arches on pilasters */}
        <mesh material={m.vault} position={[0, SPRING, CENTRE_Z]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, RISE]}>
          <cylinderGeometry args={[R, R, LENGTH, 64, 1, true, Math.PI / 2, Math.PI]} />
        </mesh>
        {RIBS.map((z) => (
          <group key={z} position={[0, 0, z]}>
            <mesh material={M.gold()} position={[0, SPRING, 0]} scale={[1, RISE, 1]}>
              <torusGeometry args={[R - 0.04, 0.12, 10, 64, Math.PI]} />
            </mesh>
            {[-R + 0.14, R - 0.14].map((x) => (
              <group key={x} position={[x, 0, 0]}>
                <mesh material={M.darkMarble()} position={[0, SPRING / 2, 0]}>
                  <cylinderGeometry args={[0.14, 0.17, SPRING, 20]} />
                </mesh>
                {[0.12, SPRING - 0.12].map((y) => (
                  <mesh key={y} material={M.gold()} position={[0, y, 0]}>
                    <cylinderGeometry args={[0.22, 0.22, 0.24, 20]} />
                  </mesh>
                ))}
              </group>
            ))}
          </group>
        ))}

        {/* lamps down the spine of the vault */}
        {LAMPS.map((z) => (
          <group key={z} position={[0, 4.4, z]}>
            <mesh material={M.brass()} position={[0, 0.85, 0]}>
              <cylinderGeometry args={[0.012, 0.012, 1.7, 6]} />
            </mesh>
            <mesh material={M.brass()} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.45, 0.025, 8, 40]} />
            </mesh>
            {Array.from({ length: 8 }, (_, i) => (
              <mesh key={i} material={lampGlass} position={[Math.cos((i / 8) * Math.PI * 2) * 0.45, 0.08, Math.sin((i / 8) * Math.PI * 2) * 0.45]} scale={[1, 1.6, 1]}>
                <sphereGeometry args={[0.045, 10, 8]} />
              </mesh>
            ))}
          </group>
        ))}

        {VITRINES.map(([x, z], i) => (
          <Vitrine key={i} m={m} x={x} z={z}>
            {i === 0 ? <GreatDiamond m={m} /> : i === 1 ? <EmeraldDagger m={m} /> : <Aigrette m={m} />}
          </Vitrine>
        ))}

        {HEAPS.map(([x, z, radius, height], i) => (
          <Heap key={i} m={m} x={x} z={z} radius={radius} height={height} seed={i + 1} />
        ))}
        <Chest m={m} at={[-3.5, 0, 6.3]} rot={2.2} />
        <Chest m={m} at={[3.5, 0, 6.6]} rot={-2.3} />
        <Chest m={m} at={[1.7, 0, 8.9]} rot={Math.PI + 0.2} />
        <Chest m={m} at={[-3.9, 0, 1.3]} rot={Math.PI / 2} />
        {[-2.2, 2.2].map((x) => (
          <Prop key={x} name="brass_candleholders" height={1.1} at={[x, 0, 9.2]} />
        ))}
      </Bake>
      {LAMPS.map((z) => (
        <pointLight key={z} position={[0, 4.1, z]} color="#ffc98a" intensity={17} distance={11} decay={1.4} />
      ))}
      <Unlit lit={LAMPS.length} />
      <Door to="hall" position={[0, 0, T.back + 0.08]} rotation={0} />
      <Ledger m={m} />
    </group>
  )
}
