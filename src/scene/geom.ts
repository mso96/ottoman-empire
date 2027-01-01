import * as THREE from 'three'

/** Box whose UVs are in world units / `tile`, so textures keep their real size on any wall. */
export function uvBox(w: number, h: number, d: number, tile = 1, tileY = tile) {
  const g = new THREE.BoxGeometry(w, h, d)
  const uv = g.attributes.uv as THREE.BufferAttribute
  // face order: +x, -x, +y, -y, +z, -z (4 vertices each)
  const dims: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ]
  for (let f = 0; f < 6; f++) {
    const [fw, fh] = dims[f]
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i
      uv.setXY(k, (uv.getX(k) * fw) / tile, (uv.getY(k) * fh) / tileY)
    }
  }
  return g
}

export function uvPlane(w: number, h: number, tile = 1) {
  const g = new THREE.PlaneGeometry(w, h)
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) * w) / tile, (uv.getY(k) * h) / tile)
  return g
}

const archCache = new Map<string, THREE.BufferGeometry>()
/** Spandrel panel with a pointed (Ottoman) arch opening. Origin at bottom centre. */
export function archPanel(span: number, spring: number, top: number, depth = 0.35) {
  const key = `${span}|${spring}|${top}|${depth}`
  let g = archCache.get(key)
  if (g) return g
  const half = span / 2
  const open = half - 0.12
  const rise = Math.min(top - spring - 0.25, open * 1.25)
  const s = new THREE.Shape()
  s.moveTo(-half, 0)
  s.lineTo(-open, 0)
  s.lineTo(-open, spring)
  // two arcs meeting in a point
  s.quadraticCurveTo(-open, spring + rise * 0.85, 0, spring + rise)
  s.quadraticCurveTo(open, spring + rise * 0.85, open, spring)
  s.lineTo(open, 0)
  s.lineTo(half, 0)
  s.lineTo(half, top)
  s.lineTo(-half, top)
  s.closePath()
  g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 })
  g.translate(0, 0, -depth / 2)
  // planar UVs in metres
  const pos = g.attributes.position as THREE.BufferAttribute
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 2, pos.getY(i) / 2)
  archCache.set(key, g)
  return g
}

/** Build instance matrices from simple transforms. */
export function matrices(items: { p: [number, number, number]; r?: number; s?: number | [number, number, number] }[]) {
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  return items.map(({ p, r = 0, s = 1 }) => {
    e.set(0, r, 0)
    q.setFromEuler(e)
    const sc = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s)
    return m.clone().compose(new THREE.Vector3(...p), q, sc)
  })
}

/** Pointed-arch outline (bottom-left -> up -> apex -> down -> bottom-right), as points. */
export function pointedArch(cx: number, bottom: number, width: number, height: number, segs = 12) {
  const half = width / 2
  const spring = bottom + height - half * 1.15
  const apex = bottom + height
  const pts: THREE.Vector2[] = [new THREE.Vector2(cx - half, bottom), new THREE.Vector2(cx - half, spring)]
  const left = new THREE.QuadraticBezierCurve(new THREE.Vector2(cx - half, spring), new THREE.Vector2(cx - half, spring + (apex - spring) * 0.85), new THREE.Vector2(cx, apex))
  const right = new THREE.QuadraticBezierCurve(new THREE.Vector2(cx, apex), new THREE.Vector2(cx + half, spring + (apex - spring) * 0.85), new THREE.Vector2(cx + half, spring))
  pts.push(...left.getPoints(segs).slice(1), ...right.getPoints(segs).slice(1), new THREE.Vector2(cx + half, bottom))
  return pts
}

/**
 * A wall slab in its own frame: runs along +x from 0 to `length`, up from 0 to `height`,
 * thickness along z (centred). Holes are pointed arches. UVs are in metres / tile.
 */
export function wallWithHoles(length: number, height: number, depth: number, holes: { x: number; y: number; w: number; h: number }[], tile = 2) {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.lineTo(length, 0)
  s.lineTo(length, height)
  s.lineTo(0, height)
  s.closePath()
  for (const h of holes) {
    const pts = pointedArch(h.x, h.y, h.w, h.h)
    s.holes.push(new THREE.Path(pts.reverse()))
  }
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 12 })
  g.translate(0, 0, -depth / 2)
  const pos = g.attributes.position as THREE.BufferAttribute
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / tile, pos.getY(i) / tile + pos.getZ(i) / tile)
  g.computeVertexNormals()
  return g
}
