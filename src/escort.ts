import { act, home, motion, walkTo, type Motion } from './motion'
import { useCourt, type Area } from './store'
import { DOORS, open, player } from './walk'

// When the Sultan gets up, the court comes along: two a little ahead at either hand, where you can
// see them, the rest beside and behind. They keep off your feet, go round furniture, queue through
// doors and return to their places when you sit down again. The Cellat stays in his chamber.

/** left/right of the Sultan and ahead of them, in metres */
const PLACES: Record<string, [number, number]> = {
  sadrazam: [1.35, 1.75],
  mimar: [-1.45, 1.95],
  katip: [-1.65, 0.35],
  defterdar: [1.75, 0.2],
  muneccim: [0.7, -1.35],
}
const IDS = Object.keys(PLACES)
/** closer than this and they step aside */
const ELBOW = 0.85

interface Walker {
  vx: number
  vz: number
  /** not to be seen until then: still coming through the door */
  from: number
  going: boolean
  stuck: number
}
const walkers = new Map<string, Walker>()
/** where the Sultan has been, newest last: always a way through */
const trail: { x: number; z: number }[] = []
let heading = 0
const last = { x: 0, z: 0 }
const vel = { x: 0, z: 0 }
const now = () => performance.now() / 1000

/** Waiting behind the door, or left behind in another room. */
export function outOfSight(id: string) {
  const s = useCourt.getState()
  if (s.area === 'hall') return s.walking && now() < (walkers.get(id)?.from ?? 0)
  // nobody else cares to come down here; they wait at the door
  if (s.area === 'cellat') return id !== 'cellat'
  return !walkers.has(id) || now() < walkers.get(id)!.from
}

function join(id: string, from: number) {
  const m = motion(id)
  m.target = null
  m.onArrive = undefined
  m.pace = 0
  walkers.set(id, { vx: 0, vz: 0, from, going: false, stuck: 0 })
}

/** The Sultan has risen: they bow, then fall in. */
export function attend(bow = true) {
  heading = player.yaw
  trail.length = 0
  last.x = player.x
  last.z = player.z
  walkers.clear()
  const s = useCourt.getState()
  IDS.forEach((id, i) => {
    if (s.dispersed && id !== 'katip') return
    join(id, 0)
    if (bow) act(id, 'bow', 1.2 + i * 0.12)
  })
  if (bow) return
  plan()
  for (const [id, [x, z]] of spots) if (walkers.has(id)) motion(id).pos.set(x, 0, z)
}

export function escortThroughDoor(to: Area) {
  heading = player.yaw
  trail.length = 0
  last.x = player.x
  last.z = player.z
  const back = DOORS.find((d) => d.area === to && Math.hypot(d.x - player.x, d.z - player.z) < 3)
  let i = 0
  for (const id of walkers.keys()) {
    join(id, now() + 0.7 + i * 0.75)
    motion(id).pos.set(back?.x ?? player.x, 0, back?.z ?? player.z)
    i++
  }
}

/** The Sultan sits: back to their places. */
export function dismissEscort(area: Area) {
  const doorway = DOORS.find((d) => d.area === area && d.to === 'hall')
  let i = 0
  for (const id of walkers.keys()) {
    const m = motion(id)
    m.pace = undefined
    m.face = undefined
    // from another room they come back in through its door
    if (doorway) m.pos.set(doorway.arrive.x, 0, doorway.arrive.z + (i++ - 2) * 0.7)
    walkTo(id, home(id), undefined, 2.2)
  }
  walkers.clear()
}

/** Where the narrow rooms leave space: tried in turn when someone's own place is a wall or taken. */
const SPARE: [number, number][] = [[1.7, 0.5], [-1.7, 0.5], [2.3, 1.4], [-2.3, 1.4], [1.1, 2.6], [-1.1, 2.6], [2.5, 0.2], [-2.5, 0.2]]

/** Where everyone should be now. Two never share a place. */
function plan() {
  const area = useCourt.getState().area
  const sin = Math.sin(heading)
  const cos = Math.cos(heading)
  const taken: [number, number][] = []
  const free = (side: number, ahead: number): [number, number] | null => {
    const x = player.x + cos * side + sin * ahead
    const z = player.z - sin * side + cos * ahead
    if (!open(area, x, z) || !open(area, (x + player.x) / 2, (z + player.z) / 2)) return null
    return taken.some(([a, b]) => Math.hypot(a - x, b - z) < 0.8) ? null : [x, z]
  }
  IDS.forEach((id, i) => {
    if (!walkers.has(id)) return
    const [side, ahead] = PLACES[id]
    let at = free(side, ahead) ?? free(side * 0.75, ahead - 0.7) ?? free(side, ahead - 1.6)
    for (const [a, b] of SPARE) at ??= free(a, b)
    // a passage: in single file on the path the Sultan took
    const back = trail[Math.max(0, trail.length - 3 - i * 2)]
    at ??= back ? [back.x, back.z] : [player.x - sin * 1.2, player.z - cos * 1.2]
    taken.push(at)
    spots.set(id, at)
  })
}
const spots = new Map<string, [number, number]>()

const turn = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k

/** Once a frame while the Sultan is on foot. */
export function moveEscort(dt: number) {
  const s = useCourt.getState()
  if (s.area === 'cellat') return
  // dismissed or called back while you walk about
  for (const id of IDS) {
    const wanted = !s.dispersed || id === 'katip'
    if (wanted && !walkers.has(id) && !motion(id).target) join(id, 0)
    if (!wanted && walkers.has(id)) {
      walkers.delete(id)
      Object.assign(motion(id), { pace: undefined, face: undefined })
    }
  }
  const step = Math.hypot(player.x - last.x, player.z - last.z)
  const speed = step / Math.max(dt, 1e-3)
  const ease = 1 - Math.exp(-6 * dt)
  vel.x += ((player.x - last.x) / Math.max(dt, 1e-3) - vel.x) * ease
  vel.z += ((player.z - last.z) / Math.max(dt, 1e-3) - vel.z) * ease
  // the company turns with your steps, not with every glance
  if (step > 1e-4) heading = turn(heading, player.yaw, 1 - Math.exp(-2.6 * dt))
  last.x = player.x
  last.z = player.z
  const tail = trail.at(-1)
  if (!tail || Math.hypot(tail.x - player.x, tail.z - player.z) > 0.45) trail.push({ x: player.x, z: player.z })
  if (trail.length > 60) trail.shift()

  plan()
  for (const [id, w] of walkers) {
    const m = motion(id)
    if (now() < w.from) continue
    const bowing = m.action === 'bow' && now() < m.actionUntil
    walk(id, m, w, s.area, speed, dt, bowing)
  }
}

function walk(id: string, m: Motion, w: Walker, area: Area, speed: number, dt: number, bowing: boolean) {
  const [sx, sz] = spots.get(id)!
  // aim a step ahead while on the move, so they keep level instead of trailing
  const lead = open(area, sx + vel.x * 0.5, sz + vel.z * 0.5) ? 0.5 : 0
  const tx = sx + vel.x * lead
  const tz = sz + vel.z * lead
  let dx = tx - m.pos.x
  let dz = tz - m.pos.z
  let d = Math.hypot(dx, dz)
  // left far behind (you ran, or a wall is between): come up again on your own path
  if (d > 9 || w.stuck > 2.5) {
    const back = trail[Math.max(0, trail.length - 8)] ?? { x: player.x, z: player.z }
    if (Math.sin(player.yaw) * (back.x - player.x) + Math.cos(player.yaw) * (back.z - player.z) < 0.2) m.pos.set(back.x, 0, back.z)
    w.stuck = 0
  }
  // caught behind something: follow the path you took
  if (w.stuck > 0.5 && trail.length > 1) {
    let best = 0
    trail.forEach((p, i) => Math.hypot(p.x - m.pos.x, p.z - m.pos.z) < Math.hypot(trail[best].x - m.pos.x, trail[best].z - m.pos.z) + 0.05 && (best = i))
    const p = trail[Math.min(trail.length - 1, best + 2)]
    dx = p.x - m.pos.x
    dz = p.z - m.pos.z
    d = Math.max(0.6, Math.hypot(dx, dz))
  }
  if (d > 0.5 || speed > 0.5) w.going = true
  if (d < 0.14 && speed < 0.3) w.going = false
  const want = w.going && !bowing ? Math.min(Math.max(2.4, speed * 1.5), Math.max(speed * Math.min(1, d * 2), d * 1.9)) : 0
  let vx = d > 1e-3 ? (dx / d) * want : 0
  let vz = d > 1e-3 ? (dz / d) * want : 0
  // keep an arm's length from each other
  for (const other of walkers.keys()) {
    if (other === id) continue
    const o = motion(other).pos
    const ox = m.pos.x - o.x
    const oz = m.pos.z - o.z
    const od = Math.hypot(ox, oz)
    if (od < 0.75 && od > 1e-3) {
      vx += (ox / od) * (0.75 - od) * 4
      vz += (oz / od) * (0.75 - od) * 4
    }
  }
  const k = 1 - Math.exp(-7 * dt)
  w.vx += (vx - w.vx) * k
  w.vz += (vz - w.vz) * k
  let nx = m.pos.x + w.vx * dt
  let nz = m.pos.z + w.vz * dt
  // never under the Sultan's feet
  const px = nx - player.x
  const pz = nz - player.z
  const pd = Math.hypot(px, pz)
  if (pd < ELBOW && now() > w.from + 1) {
    const out = Math.min(ELBOW - pd, 4 * dt) / Math.max(pd, 1e-3)
    nx += px * out
    nz += pz * out
  }
  const ox = m.pos.x
  const oz = m.pos.z
  const inside = !open(area, ox, oz) // coming out of a doorway: nothing to bump into yet
  if (inside || open(area, nx, oz)) m.pos.x = nx
  if (inside || open(area, m.pos.x, nz)) m.pos.z = nz
  const moved = Math.hypot(m.pos.x - ox, m.pos.z - oz) / Math.max(dt, 1e-3)
  m.pace = m.pace! + (moved - m.pace!) * (1 - Math.exp(-10 * dt))
  w.stuck = want > 0.6 && moved < want * 0.25 ? w.stuck + dt : Math.max(0, w.stuck - dt * 0.6)
  // walking they look where they go; standing they look to you
  const face = m.pace > 0.35 ? Math.atan2(w.vx, w.vz) : Math.atan2(player.x - m.pos.x, player.z - m.pos.z)
  m.rotY = turn(m.rotY, face, 1 - Math.exp(-(m.pace > 0.35 ? 7 : 3.5) * dt))
}
