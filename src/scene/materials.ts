import * as THREE from 'three'
import { carpet, domePainting, frieze, iznik, pbr, stainedGlass, tileBand } from './textures'

const cache = new Map<string, THREE.Material>()
function memo<T extends THREE.Material>(key: string, make: () => T): T {
  let m = cache.get(key)
  if (!m) {
    m = make()
    cache.set(key, m)
  }
  return m as T
}

let _iznik: ReturnType<typeof iznik> | null = null
let _band: ReturnType<typeof tileBand> | null = null

export const M = {
  // metals: no texture needed, the HDRI does the work
  gold: () => memo('gold', () => new THREE.MeshStandardMaterial({ color: '#d9ad55', metalness: 1, roughness: 0.22 })),
  oldGold: () => memo('oldGold', () => new THREE.MeshStandardMaterial({ color: '#b48a3e', metalness: 1, roughness: 0.38 })),
  brass: () => memo('brass', () => new THREE.MeshStandardMaterial({ color: '#b98d45', metalness: 1, roughness: 0.32 })),
  iron: () => memo('iron', () => new THREE.MeshStandardMaterial({ color: '#2a2725', metalness: 0.9, roughness: 0.55 })),
  // stone
  floor: () =>
    memo('floor', () => new THREE.MeshStandardMaterial({ ...pbr('marble_tiles', 1, 1), color: '#f2ece2', roughness: 1, envMapIntensity: 1.1 })),
  marble: () => memo('marble', () => new THREE.MeshStandardMaterial({ ...pbr('marble_01', 1, 1), color: '#ffffff', roughness: 1, envMapIntensity: 1.1 })),
  darkMarble: () => memo('darkMarble', () => new THREE.MeshStandardMaterial({ ...pbr('marble_01', 1, 1), color: '#6f6157', roughness: 0.9 })),
  plaster: () => memo('plaster', () => new THREE.MeshStandardMaterial({ ...pbr('painted_plaster_wall', 1, 1), color: '#f0e3cb' })),
  // patterned surfaces
  iznik: () =>
    memo('iznik', () => {
      _iznik ??= iznik()
      return new THREE.MeshStandardMaterial({ map: _iznik.map, normalMap: _iznik.normalMap, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.14, metalness: 0 })
    }),
  band: () =>
    memo('band', () => {
      _band ??= tileBand()
      return new THREE.MeshStandardMaterial({ map: _band.map, normalMap: _band.normalMap, roughness: 0.16 })
    }),
  frieze: () => memo('frieze', () => new THREE.MeshStandardMaterial({ map: frieze(), roughness: 0.75 })),
  dome: () => memo('dome', () => new THREE.MeshStandardMaterial({ map: domePainting(), roughness: 0.55, metalness: 0.15, side: THREE.BackSide })),
  glass: () =>
    memo('glass', () => {
      const t = stainedGlass()
      return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 1.6, roughness: 0.3 })
    }),
  carpet: (k: 'red' | 'blue' = 'red') =>
    memo(`carpet${k}`, () => {
      const weave = pbr('dirty_carpet', 6, 6, false)
      return new THREE.MeshStandardMaterial({
        map: k === 'red' ? carpet(1) : carpet(9, '#22304d', '#6e231e'),
        normalMap: weave.normalMap,
        normalScale: new THREE.Vector2(0.6, 0.6),
        roughness: 0.95,
      })
    }),
  velvet: (color: string) =>
    memo(`velvet${color}`, () => {
      const t = pbr('velour_velvet', 2, 2, false)
      return new THREE.MeshPhysicalMaterial({
        color,
        normalMap: t.normalMap,
        roughnessMap: t.roughnessMap,
        roughness: 0.9,
        sheen: 1,
        sheenRoughness: 0.35,
        sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.45),
      })
    }),
  wood: () => memo('wood', () => new THREE.MeshStandardMaterial({ ...pbr('lacquered_cherry_wood', 1, 1), color: '#8a5a3a' })),
  water: () =>
    // no real see-through glass (transmission): for that the whole room is drawn a second time, behind one small basin
    memo('water', () => new THREE.MeshStandardMaterial({ color: '#7fb6b8', roughness: 0.04, transparent: true, opacity: 0.55 })),
  // the Cellat's door stands in a dark corner: paler than they look there
  oldOak: () => memo('oldOak', () => new THREE.MeshStandardMaterial({ ...pbr('lacquered_cherry_wood', 1, 1), color: '#f0c6a0', roughness: 1.6 })),
  blackIron: () => memo('blackIron', () => new THREE.MeshStandardMaterial({ color: '#8d857c', metalness: 0.45, roughness: 0.6 })),
  /** his fire, seen through the gaps */
  fireglow: () => memo('fireglow', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff5a1c').multiplyScalar(1.6) })),
  dark: () => memo('dark', () => new THREE.MeshStandardMaterial({ color: '#0d0a08', roughness: 1 })),
  paper: () => memo('paper', () => new THREE.MeshStandardMaterial({ color: '#ecdcb4', roughness: 0.9, side: THREE.DoubleSide })),
}

/** Lamps glow brighter at night; the day cycle writes this. */
export const lampGlass = new THREE.MeshStandardMaterial({
  color: '#ffd28a',
  emissive: '#ffad4a',
  emissiveIntensity: 2,
  roughness: 0.25,
})
export const flame = new THREE.MeshBasicMaterial({ color: '#ffcf7a', toneMapped: false })
