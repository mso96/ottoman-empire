import * as THREE from 'three'
import { useMemo } from 'react'
import { useCourt } from '../store'
import { goThroughDoor } from '../walk'
import { art } from './art'
import { Bake } from './Bake'
import { M } from './materials'
import { summon } from '../controller'
import type { Area } from '../store'

const picture = new Map<string, THREE.MeshStandardMaterial>()
/** the medallion glows a little: the doors stand in the shade of the galleries */
const pictures = (name: 'shamsa' | 'tughra') => {
  const map = art(name)
  if (!picture.has(name)) picture.set(name, new THREE.MeshStandardMaterial(name === 'shamsa' ? { map, metalness: 0.1, roughness: 0.65, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.12 } : { map, roughness: 0.5 }))
  return picture.get(name)!
}

/** A tall gilded double door with the tughra over it. Faces local +z. Walk up and press E, or click. */
export function Door({ to, position, rotation, plain = false }: { to: Area; position: [number, number, number]; rotation: number; plain?: boolean }) {
  const set = useCourt((s) => s.set)
  const metal = plain ? M.blackIron() : M.gold()
  const frame = plain ? M.darkMarble() : M.gold()
  const studs = useMemo(() => {
    const out: [number, number][] = []
    for (let x = -1.05; x <= 1.06; x += 0.35) if (Math.abs(x) > 0.1) for (let y = 0.35; y < 3.3; y += 0.42) if (Math.hypot(Math.abs(x) - 0.62, y - 2.45) > (plain ? 0 : 0.5)) out.push([x, y])
    return out
  }, [plain])
  const stud = useMemo(() => new THREE.SphereGeometry(0.035, 8, 6), [])
  return (
    <group
      position={position}
      rotation={[0, rotation, 0]}
      onClick={(e) => {
        const s = useCourt.getState()
        if (e.delta > 4) return
        if (!s.walking) {
          // from the throne, his door calls the Cellat out
          if (to === 'cellat') {
            e.stopPropagation()
            void summon('cellat')
          }
          return
        }
        e.stopPropagation()
        set({ door: to })
        goThroughDoor()
      }}
    >
      <Bake>
        <mesh material={plain ? M.oldOak() : M.wood()} position={[0, 1.75, 0]}>
          <boxGeometry args={[2.5, 3.5, 0.12]} />
        </mesh>
        <mesh material={to === 'cellat' ? M.fireglow() : M.dark()} position={[0, 1.75, 0.065]}>
          <boxGeometry args={[to === 'cellat' ? 0.012 : 0.03, 3.5, 0.01]} />
        </mesh>
        {to === 'cellat' && (
          <mesh material={M.fireglow()} position={[0, 0.03, 0.065]}>
            <boxGeometry args={[2.46, 0.022, 0.01]} />
          </mesh>
        )}
        {/* each leaf: a gilded frame and a medallion */}
        {[-0.62, 0.62].map((x) => (
          <group key={x} position={[x, 0, 0.075]}>
            {[-0.53, 0.53].map((dx) => (
              <mesh key={dx} material={metal} position={[dx, 1.75, 0]}>
                <boxGeometry args={[0.04, 3.24, 0.03]} />
              </mesh>
            ))}
            {[0.13, 1.82, 3.37].map((y) => (
              <mesh key={y} material={metal} position={[0, y, 0]}>
                <boxGeometry args={[1.1, 0.04, 0.03]} />
              </mesh>
            ))}
            {!plain && (
              <>
            <mesh material={pictures('shamsa')} position={[0, 2.45, 0.005]}>
              <circleGeometry args={[0.4, 40]} />
            </mesh>
            <mesh material={metal} position={[0, 2.45, 0.01]}>
              <torusGeometry args={[0.41, 0.022, 8, 48]} />
            </mesh>
              </>
            )}
          </group>
        ))}
        {studs.map(([x, y]) => (
          <mesh key={`${x}:${y}`} geometry={stud} material={metal} position={[x, y, 0.08]} />
        ))}
        {[-1.42, 1.42].map((x) => (
          <mesh key={x} material={frame} position={[x, 1.85, 0.08]}>
            <boxGeometry args={[0.3, 3.7, 0.24]} />
          </mesh>
        ))}
        <mesh material={frame} position={[0, 3.66, 0.08]}>
          <boxGeometry args={[3.14, 0.34, 0.28]} />
        </mesh>
        {!plain && (
        <mesh material={pictures('tughra')} position={[0, 4.4, 0.1]}>
          <planeGeometry args={[1.5, 1.12]} />
        </mesh>
        )}
        {[-0.18, 0.18].map((x) => (
          <mesh key={x} material={plain ? metal : M.brass()} position={[x, 1.5, 0.12]}>
            <torusGeometry args={[0.11, 0.022, 10, 24]} />
          </mesh>
        ))}
      </Bake>
    </group>
  )
}
