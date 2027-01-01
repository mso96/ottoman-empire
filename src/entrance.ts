import * as THREE from 'three'
import { along, rig, type Step } from './camera'
import { AGENTS } from './data/agents'
import { EYE } from './data/hall'
import { act, motion } from './motion'
import { sound } from './audio/ambience'
import { inChamber } from './data/chamber'
import { useCourt } from './store'
import { wide } from './fov'

// The start screen looks down the hall at the throne. From there the Sultan comes through the hall, between the
// bowing court, turns round and sits.

const S = () => useCourt.getState()
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

/** What the start screen shows, for a wide window and for an upright phone. public/title/*.webp are taken from here. */
const TITLE = {
  wide: { pos: [0, 4.3, 25.6], look: [0, -0.9, -2], fov: 51 },
  tall: { pos: [0, 4.2, 27], look: [0, 0.2, -2], fov: 44 },
}

/** After the start screen: low over the carpets, over the chests, round, and down. */
const WAY: Step[] = [
  { at: 2.5, pos: [0, 2.9, 17.5], yaw: Math.PI, pitch: -0.05, fov: 54 },
  { at: 4.4, pos: [0, 2.35, 8.6], yaw: Math.PI, pitch: -0.02, fov: 56 },
  { at: 5.6, pos: [0, 2.2, 3.6], yaw: Math.PI * 0.97, pitch: 0.02, fov: 58 },
  { at: 6.7, pos: [0, 2.12, 0.5], yaw: Math.PI * 0.55, pitch: 0.02, fov: 60 },
  { at: 7.9, pos: EYE, yaw: 0, pitch: 0.08, fov: 58 },
]
const LENGTH = WAY.at(-1)!.at

const now = () => performance.now() / 1000
const at = new THREE.Vector3()
const lean = new THREE.Vector2()
let start = 0
let way: Step[] | null = null
let hushed = () => {}

/** Where the camera is until the Sultan sits; called for every picture. */
export function lead(camera: THREE.PerspectiveCamera) {
  if (S().opening === 'title') {
    const { pos, look, fov } = camera.aspect < 0.8 ? TITLE.tall : TITLE.wide
    const t = calm ? 0 : now()
    if (!calm) lean.lerp(rig.pointer, 0.03)
    camera.position.set(pos[0] + Math.sin(t * 0.13) * 0.55 + lean.x * 0.9, pos[1] + Math.sin(t * 0.09) * 0.12 + lean.y * 0.3, pos[2])
    camera.lookAt(at.set(look[0], look[1], look[2]))
    camera.fov = wide(fov, camera.aspect)
    camera.updateProjectionMatrix()
    return
  }
  if (!way) {
    // on from wherever the start screen was looking
    camera.getWorldDirection(at)
    const from: Step = { at: 0, pos: camera.position.toArray(), yaw: (Math.atan2(at.x, at.z) + Math.PI * 2) % (Math.PI * 2), pitch: Math.asin(at.y), fov: camera.fov }
    const last = WAY.at(-1)!
    way = [from, ...WAY.slice(0, -1).map((s) => ({ ...s, fov: wide(s.fov, camera.aspect) })), { ...last, pitch: camera.aspect < 0.8 ? -0.1 : last.pitch, fov: wide(last.fov, camera.aspect) }]
    start = now()
  }
  const t = now() - start
  const p = along(way, t)
  camera.position.set(p.x, p.y, p.z)
  camera.lookAt(at.set(Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), Math.cos(p.yaw) * Math.cos(p.pitch)).add(camera.position))
  camera.fov = p.fov
  camera.updateProjectionMatrix()
  greet(p.x, p.z)
  if (t >= LENGTH) sitDown()
}

const greeted = new Set<string>()
/** They turn to the Sultan who comes up the hall, and bow as he passes. */
function greet(x: number, z: number) {
  for (const { id } of AGENTS) {
    const m = motion(id)
    if (m.target || inChamber(m.pos.x)) continue
    m.face = Math.atan2(x - m.pos.x, z - m.pos.z)
    if (greeted.has(id) || z - m.pos.z > 5) continue
    greeted.add(id)
    act(id, 'bow', 1.8)
  }
}

/** The button on the start screen. */
export function takeTheThrone() {
  if (S().opening !== 'title') return
  try {
    sessionStorage.setItem('saray.in', 'true')
  } catch {
    /* private mode */
  }
  S().set({ opening: 'way', letterbox: true })
  if (calm) return sitDown()
  hushed = sound.entrance(LENGTH)
}

/** Arrived, or the Sultan does not care to walk. */
export function sitDown() {
  if (S().opening !== 'way') return
  if (way && now() - start < LENGTH - 0.3) hushed()
  for (const { id } of AGENTS) {
    motion(id).face = undefined
    if (!inChamber(motion(id).pos.x)) act(id, 'bow', 1.4)
  }
  S().set({ opening: null, letterbox: false })
}
