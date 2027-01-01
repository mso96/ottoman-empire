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
