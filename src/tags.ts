import * as THREE from 'three'

// The small name above each head. The scene knows where the heads are, the page draws the text:
// each frame the courtier calls placeTag and the matching element is moved.

export const tagEls = new Map<string, HTMLElement>()
/** top of each model, turban included, metres */
export const tops = new Map<string, number>()
/** where each tag is now, so that one further back is lifted clear of those in front */
const spots = new Map<string, { x: number; y: number; w: number; h: number; d: number }>()
const lifts = new Map<string, number>()
const p = new THREE.Vector3()

export function placeTag(id: string, at: THREE.Vector3, camera: THREE.Camera, size: { width: number; height: number }, seen: boolean) {
  const el = tagEls.get(id)
  if (!el) return
  const d = p.set(at.x, at.y + (tops.get(id) ?? 1.9) + 0.1, at.z).distanceTo(camera.position)
  p.project(camera)
  const on = seen && p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.1 && d > 0.9 && d < 26
  el.style.opacity = on ? '1' : '0'
  if (!on) return void spots.delete(id)
  const s = THREE.MathUtils.clamp(5.5 / d, 0.72, 1.15)
  // stays readable when the head touches the top of the picture
  const y = Math.max(((1 - p.y) / 2) * size.height, 104)
  const x = ((p.x + 1) / 2) * size.width
  const w = el.offsetWidth * s + 6
  const h = el.offsetHeight * s + 4
  let up = y
  const near = [...spots].filter(([k, o]) => k !== id && o.d < d && Math.abs(o.x - x) < (o.w + w) / 2).sort((a, b) => b[1].y - a[1].y)
  for (const [, o] of near) if (up > o.y - o.h && up - h < o.y) up = o.y - o.h
  const lift = (lifts.get(id) ?? 0) + (y - up - (lifts.get(id) ?? 0)) * 0.15
  lifts.set(id, lift)
  spots.set(id, { x, y: up, w, h, d })
  el.style.transform = `translate(${x.toFixed(1)}px, ${(y - lift).toFixed(1)}px) translate(-50%, -100%) scale(${s.toFixed(3)})`
  el.style.zIndex = String(1000 - Math.round(d * 10))
}
