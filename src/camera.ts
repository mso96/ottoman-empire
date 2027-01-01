import * as THREE from 'three'
import { EYE } from './data/hall'

// The Sultan's head. Seated mode follows the pointer within limits; a "focus" turns the head
// toward a point (someone speaking); a "shot" takes the camera away for a cutscene.

export interface Shot {
  from: THREE.Vector3
  to: THREE.Vector3
  lookFrom: THREE.Vector3
  lookTo: THREE.Vector3
  start: number
  duration: number
  fov?: number
}

/** One point of a longer way: where the head is at that second and which way it turns. yaw 0 looks from the throne down the hall, PI at the throne. */
export interface Step {
  at: number
  pos: [number, number, number]
  yaw: number
  pitch: number
  fov: number
}

/** Somewhere along the way: gently through every step, at rest at both ends. */
export function along(way: Step[], t: number) {
  let i = 0
  while (i < way.length - 2 && way[i + 1].at <= t) i++
  const [a, b] = [way[i], way[i + 1]]
  const len = b.at - a.at
  const x = Math.min(1, Math.max(0, (t - a.at) / len))
  const flow = (of: (s: Step) => number) => {
    const slope = (k: number) => (k <= 0 || k >= way.length - 1 ? 0 : (of(way[k + 1]) - of(way[k - 1])) / (way[k + 1].at - way[k - 1].at))
    const [p, q, m, n] = [of(a), of(b), slope(i) * len, slope(i + 1) * len]
    return p + x * (m + x * (3 * (q - p) - 2 * m - n + x * (2 * (p - q) + m + n)))
  }
  return { x: flow((s) => s.pos[0]), y: flow((s) => s.pos[1]), z: flow((s) => s.pos[2]), yaw: flow((s) => s.yaw), pitch: flow((s) => s.pitch), fov: flow((s) => s.fov) }
}

export const rig = {
  eye: new THREE.Vector3(...EYE),
  pointer: new THREE.Vector2(0, 0), // -1..1
  pointerMovedAt: 0,
  focus: null as THREE.Vector3 | null,
  focusSetAt: 0,
  shot: null as Shot | null,
  zoom: 1, // 1 = normal, <1 = closer
  yawLimit: THREE.MathUtils.degToRad(75),
  pitchUp: THREE.MathUtils.degToRad(58),
  pitchDown: THREE.MathUtils.degToRad(28),
}

/** Turn the Sultan's head toward a point (e.g. whoever is speaking). */
export function lookAt(p: THREE.Vector3 | [number, number, number] | null) {
  rig.focus = p ? (Array.isArray(p) ? new THREE.Vector3(...p) : p.clone()) : null
  rig.focusSetAt = performance.now()
}

/** Cinematic move: camera glides from one framing to another. */
export function playShot(from: [number, number, number], to: [number, number, number], lookFrom: [number, number, number], lookTo: [number, number, number], duration: number, fov?: number) {
  rig.shot = {
    from: new THREE.Vector3(...from),
    to: new THREE.Vector3(...to),
    lookFrom: new THREE.Vector3(...lookFrom),
    lookTo: new THREE.Vector3(...lookTo),
    start: performance.now() / 1000,
    duration,
    fov,
  }
}

export function endShot() {
  rig.shot = null
}
