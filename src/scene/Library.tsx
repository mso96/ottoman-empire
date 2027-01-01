import * as THREE from 'three'
import { useMemo } from 'react'
import { MeshReflectorMaterial, RoundedBox } from '@react-three/drei'
import { useCourt } from '../store'
import { summon } from '../controller'
import { M, lampGlass } from './materials'
import { pbr } from './textures'
import { arabesque, art, CRIMSON, IVORY, lattice, NIGHTBLUE } from './art'
import { matrices, uvPlane } from './geom'
import { Instanced } from './Instanced'
import { Bake } from './Bake'
import { Door } from './Door'

// The library of Ahmed III: a small domed room with three alcoves, tiled walls, bronze-grilled
// book cabinets (books lie flat, as Ottoman books did), low divans and a reading stand.

const H = 5.2 // wall height
const R = 3.9 // dome radius

function useMats() {
  return useMemo(() => {
    const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p)
    const grille = lattice()
    grille.repeat.set(2, 2)
    return {
      panels: ['panel_blue', 'panel_red', 'panel_cypress', 'panel_lattice'].map((n) => std({ map: art(n), roughness: 0.34 })),
      tulip: std({ map: art('tile_tulip', 2, 1.2), roughness: 0.34 }),
      field: std({ map: art('tile_field', 2, 1), roughness: 0.34 }),
      upper: std({ map: arabesque(IVORY, 21, 3, 1), roughness: 0.6 }),
      ceiling: std({ map: arabesque(CRIMSON, 22, 4, 4), roughness: 0.55, side: THREE.DoubleSide }),
      dome: std({ map: arabesque(NIGHTBLUE, 23, 10, 3), roughness: 0.5, metalness: 0.2, side: THREE.BackSide }),
      drum: std({ map: arabesque(CRIMSON, 24, 14, 1), side: THREE.BackSide }),
      shamsa: std({ map: art('shamsa'), roughness: 0.4, metalness: 0.35, side: THREE.DoubleSide }),
      inscription: std({ map: art('inscription'), roughness: 0.3, metalness: 0.2 }),
      grille: std({ map: grille, transparent: true, alphaTest: 0.4, metalness: 0.8, roughness: 0.35 }),
      window: new THREE.MeshBasicMaterial({ color: '#a9c4e8' }),
      books: ['#6e2a1e', '#23403a', '#1f2c52', '#8a6a34', '#4a2418'].map((c) => std({ color: c, roughness: 0.55 })),
      pages: std({ color: '#bda878', roughness: 0.9 }),
      sofa: M.velvet('#7c101c'),
      cushion: M.velvet('#c9a14e'),
      rug: std({ map: art('carpet_red'), color: '#b9b2ae', roughness: 0.95 }),
      rug2: std({ map: art('carpet_lotto'), color: '#b9b2ae', roughness: 0.95 }),
    }
  }, [])
}
type Mats = ReturnType<typeof useMats>

/** Gilded frame around a w x h rectangle, facing +z. */
function Frame({ w, h, t = 0.07 }: { w: number; h: number; t?: number }) {
  return (
    <group position={[0, 0, 0.02]}>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh material={M.gold()} position={[0, (s * (h + t)) / 2, 0]}>
            <boxGeometry args={[w + t * 2, t, t]} />
          </mesh>
          <mesh material={M.gold()} position={[(s * (w + t)) / 2, 0, 0]}>
            <boxGeometry args={[t, h, t]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** A cabinet of stacked books behind a bronze grille. */
function Cabinet({ m, seed }: { m: Mats; seed: number }) {
  const { covers, pages } = useMemo(() => {
    const covers: { p: [number, number, number]; s: [number, number, number] }[][] = m.books.map(() => [])
    const pages: { p: [number, number, number]; s: [number, number, number] }[] = []
    let n = seed * 37
    const rnd = () => ((n = (n * 9301 + 49297) % 233280) / 233280)
    for (let shelf = 0; shelf < 4; shelf++) {
      for (let col = 0; col < 3; col++) {
        let y = 0.06 + shelf * 0.55
        const count = 2 + Math.floor(rnd() * 5)
        for (let i = 0; i < count; i++) {
          const w = 0.3 + rnd() * 0.09
          const t = 0.045 + rnd() * 0.035
          const x = -0.45 + col * 0.45 + (rnd() - 0.5) * 0.03
          covers[Math.floor(rnd() * m.books.length)].push({ p: [x, y + t / 2, 0.14], s: [w, t, 0.24] })
          pages.push({ p: [x, y + t / 2, 0.152], s: [w - 0.03, t - 0.016, 0.22] })
          y += t + 0.004
        }
      }
    }
    return { covers: covers.map((c) => matrices(c)), pages: matrices(pages) }
  }, [m, seed])
  const cube = useMemo(() => new THREE.BoxGeometry(1, 1, 1), [])
  return (
    <group>
      <mesh material={M.wood()} position={[0, 1.12, 0.01]}>
        <boxGeometry args={[1.5, 2.3, 0.04]} />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} material={M.wood()} position={[0, 0.03 + i * 0.55, 0.14]}>
          <boxGeometry args={[1.44, 0.05, 0.28]} />
        </mesh>
      ))}
      {covers.map((items, i) => items.length > 0 && <Instanced key={i} geometry={cube} material={m.books[i]} items={items} />)}
      <Instanced geometry={cube} material={m.pages} items={pages} />
      <mesh material={m.grille} position={[0, 1.12, 0.3]}>
        <planeGeometry args={[1.45, 2.25]} />
      </mesh>
      <group position={[0, 1.12, 0.3]}>
        <Frame w={1.45} h={2.25} t={0.09} />
      </group>
    </group>
  )
}

/** One straight wall, `width` wide, facing +z: dado, tiles or cabinet, inscription, window. */
function Wall({ m, width, kind, index }: { m: Mats; width: number; kind: 'books' | 'tiles' | 'window'; index: number }) {
  return (
    <group>
      <mesh material={m.upper} position={[0, H / 2, -0.01]} receiveShadow>
        <planeGeometry args={[width, H]} />
      </mesh>
      <mesh material={M.darkMarble()} position={[0, 0.3, 0.05]}>
        <boxGeometry args={[width, 0.6, 0.1]} />
      </mesh>
      <mesh material={M.gold()} position={[0, 0.63, 0.07]}>
        <boxGeometry args={[width, 0.07, 0.12]} />
      </mesh>
      <mesh material={index % 2 ? m.field : m.tulip} position={[0, 1.95, 0.005]}>
        <planeGeometry args={[width, 2.5]} />
      </mesh>
      {kind === 'books' && (
        <group position={[0, 0.7, 0.02]}>
          <Cabinet m={m} seed={index + 3} />
        </group>
      )}
      {kind === 'tiles' && (
        <group position={[0, 1.95, 0.03]}>
          <mesh material={m.panels[index % 4]}>
            <planeGeometry args={[Math.min(2.2, width - 0.3), 2.2]} />
          </mesh>
          <Frame w={Math.min(2.2, width - 0.3)} h={2.2} />
        </group>
      )}
      {kind === 'window' && (
        <group position={[0, 1.95, 0.03]}>
          <mesh material={m.window}>
            <planeGeometry args={[1.5, 2.1]} />
          </mesh>
          <mesh material={m.grille} position={[0, 0, 0.03]}>
            <planeGeometry args={[1.5, 2.1]} />
          </mesh>
          <Frame w={1.5} h={2.1} t={0.11} />
        </group>
      )}
      <mesh material={m.inscription} position={[0, 3.55, 0.03]}>
        <planeGeometry args={[width, 0.5]} />
      </mesh>
      {[3.26, 3.84, H - 0.08].map((y) => (
        <mesh key={y} material={M.gold()} position={[0, y, 0.06]}>
          <boxGeometry args={[width, 0.09, 0.12]} />
        </mesh>
      ))}
      <group position={[0, 4.5, 0.02]}>
        <mesh material={m.window}>
          <circleGeometry args={[0.4, 32]} />
        </mesh>
        <mesh material={m.grille} position={[0, 0, 0.02]}>
          <circleGeometry args={[0.4, 32]} />
        </mesh>
        <mesh material={M.gold()}>
          <torusGeometry args={[0.43, 0.05, 8, 40]} />
        </mesh>
      </group>
    </group>
  )
}

function Divan({ m, width }: { m: Mats; width: number }) {
  return (
    <group>
      <RoundedBox args={[width, 0.35, 0.75]} radius={0.1} position={[0, 0.22, 0.45]} material={m.sofa} />
      {Array.from({ length: Math.floor(width / 0.85) }, (_, i) => (
        <RoundedBox key={i} args={[0.6, 0.45, 0.2]} radius={0.09} position={[-width / 2 + 0.45 + i * 0.85, 0.58, 0.18]} rotation={[-0.2, 0, 0]} material={i % 2 ? m.sofa : m.cushion} />
      ))}
    </group>
  )
}

/** Walls as [x, z, turn, width, kind], following the cross-shaped plan clockwise from the door. */
const WALLS: [number, number, number, number, 'books' | 'tiles' | 'window'][] = [
  // the entrance side
  [-2.75, -4, 0, 2.5, 'books'],
  [2.75, -4, 0, 2.5, 'books'],
  [0, -4.02, 0, 3.2, 'tiles'],
  // far alcove
  [0, 6, Math.PI, 5, 'window'],
  [-2.5, 5, Math.PI / 2, 2, 'books'],
  [2.5, 5, -Math.PI / 2, 2, 'books'],
  [-3.25, 4, Math.PI, 1.5, 'tiles'],
  [3.25, 4, Math.PI, 1.5, 'tiles'],
  // side alcoves
  [-6, 0, Math.PI / 2, 5, 'window'],
  [6, 0, -Math.PI / 2, 5, 'window'],
  [-5, -2.5, 0, 2, 'books'],
  [5, -2.5, 0, 2, 'books'],
  [-5, 2.5, Math.PI, 2, 'books'],
  [5, 2.5, Math.PI, 2, 'books'],
  // the remaining corners of the main square
  [-4, -3.25, Math.PI / 2, 1.5, 'tiles'],
  [4, -3.25, -Math.PI / 2, 1.5, 'tiles'],
  [-4, 3.25, Math.PI / 2, 1.5, 'tiles'],
  [4, 3.25, -Math.PI / 2, 1.5, 'tiles'],
]

export function Library() {
  const m = useMats()
  const quality = useCourt((s) => s.quality)
  const floor = useMemo(() => uvPlane(12, 10, 2).rotateX(-Math.PI / 2), [])
  const maps = useMemo(() => pbr('marble_tiles', 1, 1), [])
  const ceiling = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(-6, -4)
    s.lineTo(6, -4)
    s.lineTo(6, 6)
    s.lineTo(-6, 6)
    s.closePath()
    const hole = new THREE.Path()
    hole.absarc(0, 0, R, 0, Math.PI * 2, true)
    s.holes.push(hole)
    const g = new THREE.ShapeGeometry(s, 48).rotateX(Math.PI / 2)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 12, uv.getY(i) / 12)
    return g
  }, [])
  return (
    <group>
      <mesh geometry={floor} position={[0, 0, 1]} receiveShadow>
        {quality === 'high' ? (
          <MeshReflectorMaterial {...maps} resolution={512} blur={[200, 80]} mixBlur={0.9} mixStrength={1} roughness={0.55} color="#b3a08a" mirror={0.3} />
        ) : (
          <meshStandardMaterial {...maps} color="#b3a08a" roughness={0.4} />
        )}
      </mesh>
      <mesh material={m.rug} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0.2]}>
        <planeGeometry args={[5, 6.8]} />
      </mesh>
      {[-4.8, 4.8].map((x) => (
        <mesh key={x} material={m.rug2} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.014, 0]}>
          <planeGeometry args={[1.9, 3.6]} />
        </mesh>
      ))}
      <Bake>
        {WALLS.map(([x, z, turn, width, kind], i) => (
          <group key={i} position={[x, 0, z]} rotation={[0, turn, 0]}>
            <Wall m={m} width={width} kind={kind} index={i} />
          </group>
        ))}
      </Bake>
      {([[0, 6, Math.PI], [-6, 0, Math.PI / 2], [6, 0, -Math.PI / 2]] as const).map(([x, z, turn]) => (
        <group key={`${x}${z}`} position={[x, 0, z]} rotation={[0, turn, 0]}>
          <Divan m={m} width={4.4} />
        </group>
      ))}
      <Door to="hall" position={[0, 0, -3.92]} rotation={0} />

      {/* dome on a drum, with a shamsa at its crown */}
      <mesh geometry={ceiling} material={m.ceiling} position={[0, H, 0]} />
      <mesh material={m.drum} position={[0, H + 0.5, 0]}>
        <cylinderGeometry args={[R, R, 1, 56, 1, true]} />
      </mesh>
      <mesh material={m.dome} position={[0, H + 1, 0]} scale={[1, 0.7, 1]}>
        <sphereGeometry args={[R, 56, 24, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2
        return (
          <group key={i} position={[Math.sin(a) * (R - 0.04), H + 0.5, Math.cos(a) * (R - 0.04)]} rotation={[0, a + Math.PI, 0]}>
            <mesh material={m.window}>
              <planeGeometry args={[0.5, 0.65]} />
            </mesh>
            <mesh material={m.grille} position={[0, 0, 0.02]}>
              <planeGeometry args={[0.5, 0.65]} />
            </mesh>
            <Frame w={0.5} h={0.65} t={0.05} />
          </group>
        )
      })}
      {[0.02, 1].map((y) => (
        <mesh key={y} material={M.gold()} position={[0, H + y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[R - 0.03, 0.08, 8, 72]} />
        </mesh>
      ))}
      {Array.from({ length: 12 }, (_, i) => (
        <mesh key={i} material={M.gold()} position={[0, H + 1, 0]} rotation={[0, (i / 12) * Math.PI * 2, 0]} scale={[1, 0.7, 1]}>
          <torusGeometry args={[R - 0.03, 0.035, 6, 32, Math.PI / 2]} />
        </mesh>
      ))}
      <mesh material={m.shamsa} position={[0, H + 1 + R * 0.7 * 0.93, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.5, 56]} />
      </mesh>

      {/* lamp */}
      <group position={[0, 3.9, 0]}>
        <mesh material={M.brass()} position={[0, 1.9, 0]}>
          <cylinderGeometry args={[0.015, 0.015, 3.6, 6]} />
        </mesh>
        <mesh material={M.brass()} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.7, 0.03, 8, 48]} />
        </mesh>
        {Array.from({ length: 12 }, (_, i) => (
          <mesh key={i} material={lampGlass} position={[Math.cos((i / 12) * Math.PI * 2) * 0.7, 0.1, Math.sin((i / 12) * Math.PI * 2) * 0.7]} scale={[1, 1.6, 1]}>
            <sphereGeometry args={[0.055, 10, 8]} />
          </mesh>
        ))}
      </group>
      <pointLight position={[0, 3.6, 0]} color="#ffd2a0" intensity={22} distance={14} decay={1.4} />
      {[[-4.6, 0], [4.6, 0], [0, 4.6]].map(([x, z]) => (
        <pointLight key={`${x}${z}`} position={[x, 2.8, z]} color="#cfe0ff" intensity={6} distance={7} decay={1.5} />
      ))}

      <ReadingStand m={m} />
    </group>
  )
}

/** An open book on a folding stand. Click it for the Müneccimbaşı's research. */
function ReadingStand({ m }: { m: Mats }) {
  return (
    <group
      position={[0, 0, 0.4]}
      onClick={(e) => {
        if (e.delta > 4) return
        e.stopPropagation()
        void summon('muneccim')
      }}
      onPointerOver={() => (document.body.style.cursor = 'pointer')}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      {[-1, 1].map((s) => (
        <mesh key={s} material={M.wood()} position={[0, 0.42, 0]} rotation={[s * 0.62, 0, 0]} castShadow>
          <boxGeometry args={[0.55, 1, 0.05]} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.16, 0.9, 0]} rotation={[-0.35, 0, s * 0.18]}>
          <mesh material={m.books[0]} position={[0, -0.02, 0]}>
            <boxGeometry args={[0.33, 0.02, 0.46]} />
          </mesh>
          <mesh material={m.pages} castShadow>
            <boxGeometry args={[0.3, 0.035, 0.43]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
