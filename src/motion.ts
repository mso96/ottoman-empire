import * as THREE from 'three'
import type { Anim } from './types'
import { AGENT_BY_ID } from './data/agents'
import { EYE } from './data/hall'
import { CHAMBER, inChamber } from './data/chamber'

// Where each courtier is and what they are doing, outside React so walking doesn't re-render the UI.

/** how fast the world runs in slow motion */
export const SLOWMO = 0.3

export interface Motion {
  pos: THREE.Vector3
  rotY: number
  target: THREE.Vector3 | null
  speed: number
  /** one-off action (bow, execute) until this time (seconds, performance clock) */
  action: Anim | null
  actionUntil: number
  onArrive?: () => void
  /** 0..1 how open the mouth is (driven by speech) */
  mouth: number
  /** set while walking with the Sultan: how fast they are going right now (m/s) */
  pace?: number
  /** turn this way instead of toward the throne (someone is talking to them on foot) */
  face?: number
}

export const motions = new Map<string, Motion>()
const THRONE = new THREE.Vector3(EYE[0], 0, EYE[2])

/** Toward the throne; down in the Cellat's chamber, toward its door. */
export const faceThrone = (p: THREE.Vector3) => (inChamber(p.x) ? Math.atan2(CHAMBER.x - p.x, -2.6 - p.z) : Math.atan2(THRONE.x - p.x, THRONE.z - p.z))

export function home(id: string) {
  const a = AGENT_BY_ID[id]
  return new THREE.Vector3(a.spot[0], 0, a.spot[1])
}

export function motion(id: string, start?: THREE.Vector3): Motion {
  let m = motions.get(id)
  if (!m) {
    const p = start?.clone() ?? (AGENT_BY_ID[id] ? home(id) : new THREE.Vector3())
    m = { pos: p, rotY: faceThrone(p), target: null, speed: 1.3, action: null, actionUntil: 0, mouth: 0 }
    motions.set(id, m)
  }
  return m
}

export function walkTo(id: string, to: THREE.Vector3, onArrive?: () => void, speed = 1.3) {
  const m = motion(id)
  m.target = to.clone()
  m.speed = speed
  m.onArrive = onArrive
}

export function act(id: string, a: Anim, seconds: number) {
  const m = motion(id)
  m.action = a
  m.actionUntil = performance.now() / 1000 + seconds
}

/** Advance by real time; true while walking. */
export function step(m: Motion, dt: number) {
  if (!m.target) {
    const want = m.face ?? faceThrone(m.pos)
    m.rotY = damp(m.rotY, want, 4, dt)
    return false
  }
  const dx = m.target.x - m.pos.x
  const dz = m.target.z - m.pos.z
  const d = Math.hypot(dx, dz)
  const s = m.speed * dt
  if (d <= s) {
    m.pos.copy(m.target)
    m.target = null
    const cb = m.onArrive
    m.onArrive = undefined
    cb?.()
    return false
  }
  m.pos.x += (dx / d) * s
  m.pos.z += (dz / d) * s
  m.rotY = damp(m.rotY, Math.atan2(dx, dz), 8, dt)
  return true
}

function damp(a: number, b: number, l: number, dt: number) {
  let d = b - a
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return a + d * (1 - Math.exp(-l * dt))
}
