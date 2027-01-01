import { CHESTS, GUARDS, HALL, chestsOpen } from './data/hall'
import { BLOCK, CHAMBER } from './data/chamber'
import { HEAPS, TREASURY, VITRINES } from './data/treasury'
import { useCourt, type Area } from './store'
import { home, motion } from './motion'
import { attend, dismissEscort, escortThroughDoor } from './escort'
import { AGENTS } from './data/agents'
import { t } from './lang'

// Getting up from the throne: where the Sultan stands, where they may walk, and the doors between rooms.

export const player = { x: 0, z: 1.4, yaw: 0, pitch: 0, keys: new Set<string>(), stick: { x: 0, y: 0 } }

export interface Door {
  area: Area
  to: Area
  /** what the button at the door says */
  label: string
  /** where you stand to use it */
  x: number
  z: number
  /** where you appear on the other side */
  arrive: { x: number; z: number; yaw: number }
}

export const DOORS: Door[] = [
  { area: 'hall', to: 'library', get label() { return t('Kütüphaneye gir', 'Enter the Library') }, x: HALL.halfWidth - 1.1, z: 10, arrive: { x: 0, z: -2.6, yaw: 0 } },
  { area: 'library', to: 'hall', get label() { return t('Divan salonuna dön', 'Back to the hall') }, x: 0, z: -3.6, arrive: { x: HALL.halfWidth - 2.2, z: 10, yaw: -Math.PI / 2 } },
  { area: 'hall', to: 'treasury', get label() { return t('Hazineye gir', 'Enter the Treasury') }, x: -(HALL.halfWidth - 1.1), z: 20, arrive: { x: 0, z: -2.6, yaw: 0 } },
  { area: 'treasury', to: 'hall', get label() { return t('Divan salonuna dön', 'Back to the hall') }, x: 0, z: -3.6, arrive: { x: -(HALL.halfWidth - 2.2), z: 20, yaw: Math.PI / 2 } },
  { area: 'hall', to: 'cellat', get label() { return t('Cellat’ın odasına gir', 'Enter the Executioner’s chamber') }, x: HALL.halfWidth - 1.1, z: 20, arrive: { x: CHAMBER.x, z: -2.6, yaw: 0 } },
  { area: 'cellat', to: 'hall', get label() { return t('Divan salonuna dön', 'Back to the hall') }, x: CHAMBER.x, z: -3.5, arrive: { x: HALL.halfWidth - 2.2, z: 20, yaw: -Math.PI / 2 } },
]

type Circle = [number, number, number]
const HALL_POSTS: Circle[] = [
  // canopy posts, colonnade, vases, guards
  ...GUARDS.map(([x, z]) => [x, z, 0.3] as Circle),
  ...([-2.55, 2.55].flatMap((x) => [[x, 0.05, 0.24], [x, -3.05, 0.24]]) as Circle[]),
  ...([-13.75, -8.4, -2.8, 2.8, 8.4, 13.75].map((x) => [x, HALL.front, 0.4]) as Circle[]),
  ...([-1, 1].flatMap((s) => [[s * 3.95, -0.5, 0.4], [s * 3.3, -1.7, 0.25], [s * 12.4, 7.5, 0.5], [s * 12.4, 17.5, 0.5], [s * 4.3, HALL.front + 1.2, 0.45]]) as Circle[]),
]

/** May the Sultan stand at (x, z) in this room? */
export function walkable(area: Area, x: number, z: number) {
  if (!open(area, x, z)) return false
  if (area !== 'hall') return true
  // those walking with the Sultan make way; anyone standing at their post does not
  return !AGENTS.some((a) => {
    const m = motion(a.id)
    return m.pace === undefined && m.pos.distanceTo(home(a.id)) < 30 && Math.hypot(x - m.pos.x, z - m.pos.z) < 0.55
  })
}

/** Is this floor, and not a wall or furniture? */
export function open(area: Area, x: number, z: number) {
  const hit = ([cx, cz, r]: Circle) => Math.hypot(x - cx, z - cz) < r + 0.25
  if (area === 'library') {
    // a cross: square room with three alcoves, bookcases on the outer walls
    const main = Math.abs(x) < 3.6 && z > -3.8 && z < 3.6
    const north = Math.abs(x) < 2.3 && z >= 3.6 && z < 5.6
    const sides = Math.abs(z) < 2.3 && Math.abs(x) >= 3.6 && Math.abs(x) < 5.6
    return (main || north || sides) && !hit([0, 0.4, 0.5])
  }
  if (area === 'cellat') {
    const lx = x - CHAMBER.x
    if (Math.abs(lx) > CHAMBER.halfWidth - 0.8 || z < CHAMBER.back + 0.35 || z > CHAMBER.front - 0.6) return false
    const m = motion('cellat').pos
    return ![[BLOCK[0], BLOCK[1], 0.5], [CHAMBER.x - 2.9, 5.6, 0.45], [CHAMBER.x - 3.4, 1.4, 0.4], [m.x, m.z, 0.35]].some((c) => hit(c as Circle))
  }
  if (area === 'treasury') {
    if (Math.abs(x) > TREASURY.halfWidth - 0.75 || z < TREASURY.back + 0.2 || z > TREASURY.front - 0.6) return false
    const solid: Circle[] = [
      ...VITRINES.map(([vx, vz]) => [vx, vz, 0.55] as Circle),
      ...HEAPS.map(([hx, hz, r]) => [hx, hz, r - 0.2] as Circle),
      [TREASURY.desk.x, TREASURY.desk.z, 0.8],
      [-3.5, 6.3, 0.6],
      [3.5, 6.6, 0.6],
      [-3.9, 1.3, 0.6],
    ]
    return !solid.some(hit)
  }
  if (Math.abs(x) > HALL.halfWidth - 0.9 || z < -4.3 || z > HALL.end - 2) return false
  if (Math.abs(x) > HALL.halfWidth - 1.6 && z > 2.6 && z < 4.2) return false // arch piers
  if (Math.abs(x) > HALL.halfWidth - 1.6 && z > 21.6 && z < 23.2) return false
  if ((Math.abs(x) < 1.45 && z < -0.6 && z > -2.6 || Math.abs(x) < 0.65 && z < 0 && z > -0.7)) return false // the throne
  if (CHESTS.slice(0, chestsOpen(useCourt.getState().gold)).some(([cx, cz]) => hit([cx, cz, 0.5]))) return false
  return !HALL_POSTS.some(hit)
}

export function floorHeight(area: Area, x: number, z: number) {
  if (area !== 'hall') return 0
  const ramp = (d: number) => Math.min(1, Math.max(0, d / 0.5)) * HALL.daisTop
  if (Math.abs(x) < 4.5) {
    const dais = ramp(1.2 - z)
    if (dais > 0) return dais
  }
  return ramp(z - (HALL.front - 0.45))
}

export function standUp() {
  const s = useCourt.getState()
  if (s.walking) return
  Object.assign(player, { x: 0, z: 0.9, yaw: 0, pitch: 0.05 })
  s.set({ walking: true, audienceId: null })
  attend()
}

export function sit() {
  const s = useCourt.getState()
  if (!s.walking && s.area === 'hall') return
  player.keys.clear()
  dismissEscort(s.area)
  s.set({ walking: false, area: 'hall', door: null, audienceId: null })
}

/** Straight to the Cellat's wall, alone: the jobs that may end there hang within reach. */
export function visitCellat() {
  const s = useCourt.getState()
  if (s.letterbox || s.execution) return
  if (!s.unlocked) return s.set({ knock: visitCellat })
  sit()
  Object.assign(player, { x: CHAMBER.x, z: 5.8, yaw: 0, pitch: 0.13 })
  s.set({ walking: true, area: 'cellat', door: null, audienceId: null, hoverId: null, caption: null })
}

export function goThroughDoor() {
  const s = useCourt.getState()
  const door = DOORS.find((d) => d.area === s.area && d.to === s.door)
  if (!door || !s.walking) return
  if (door.to === 'cellat' && !s.unlocked) return s.set({ knock: () => (s.set({ door: 'cellat' }), goThroughDoor()) })
  Object.assign(player, { x: door.arrive.x, z: door.arrive.z, yaw: door.arrive.yaw, pitch: 0.05 })
  escortThroughDoor(door.to)
  s.set({ area: door.to, door: null, audienceId: null, hoverId: null, caption: null })
}

/** ?walk=x,z,yawDegrees and ?area=library start you on your feet (screenshots, links). */
export function walkFromUrl() {
  const q = new URLSearchParams(location.search)
  const area = q.get('area') as Area | null
  const w = q.get('walk')
  if (!area && w === null) return
  if (area === 'cellat' && !useCourt.getState().unlocked) return
  const [x, z, yaw] = (w || '').split(',').map(Number)
  Object.assign(player, { x: (x || 0) + (area === 'cellat' ? CHAMBER.x : 0), z: Number.isFinite(z) ? z : area && area !== 'hall' ? -2.6 : 1.4, yaw: ((yaw || 0) * Math.PI) / 180, pitch: 0.08 })
  useCourt.getState().set({ walking: true, area: area ?? 'hall' })
  attend(false)
}
