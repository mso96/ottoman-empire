import * as THREE from 'three'
import { useMemo, type ReactNode } from 'react'
import { HALL } from '../data/hall'
import { M } from './materials'
import { arabesque, art, gilding, NIGHTBLUE } from './art'
import { matrices, pointedArch, uvBox } from './geom'
import { Instanced } from './Instanced'
import { Bake } from './Bake'
import { brocade, chased } from './throneArt'
import { pbr } from './textures'

// The Sultan's throne: a broad seat of chased, jewelled gold like the Topkapı feast-day throne,
// under a domed canopy hung with real Ottoman velvet, on a stepped marble dais.
// Everything here is in dais space: y 0 is the top of the dais, the hall lies toward +z.

type V3 = [number, number, number]
const v2 = (x: number, y: number) => new THREE.Vector2(x, y)

function velvetTwoSided(color: string) {
  const v = M.velvet(color).clone()
  v.side = THREE.DoubleSide
  return v
}

let cached: ReturnType<typeof build> | undefined
function build() {
  const t = gilding(1)
  t.map.repeat.set(0.9, 1)
  t.bump.repeat.set(0.9, 1)
  const inner = new THREE.MeshStandardMaterial({ map: arabesque(NIGHTBLUE, 21, 5, 2), roughness: 0.5, metalness: 0.2, side: THREE.BackSide })
  const gem = (color: string) => new THREE.MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: 0.12, metalness: 0.55, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03, flatShading: true })
  return {
    gold: M.gold(),
    body: chased('#5c0a12', 3, 1.7),
    canopy: chased('#0d2058', 8, 0.95),
    band: new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 3, metalness: 0.85, roughness: 0.3 }),
    crimson: brocade('throne_crimson', 0.62, 1.36),
    crimsonWide: brocade('throne_crimson', 0.9, 1.97),
    blue: brocade('throne_blue', 0.52, 0.79),
    velvet: velvetTwoSided('#7a0f1c'),
    inner,
    marble: new THREE.MeshStandardMaterial({ ...pbr('marble_01', 1, 1), color: '#efe8dc', roughness: 0.55, envMapIntensity: 1.1 }),
    rug: new THREE.MeshStandardMaterial({ map: art('carpet_red'), roughness: 0.95 }),
    runner: new THREE.MeshStandardMaterial({ map: art('carpet_ushak'), roughness: 0.95 }),
    emerald: gem('#0a8a4e'),
    ruby: gem('#b80f2c'),
    pearl: new THREE.MeshPhysicalMaterial({ color: '#f4ead9', roughness: 0.22, clearcoat: 0.8, sheen: 0.5, sheenColor: new THREE.Color('#ffd9e6') }),
  }
}
const mats = () => (cached ??= build())

// ---------- shapes ----------

/** Smooth turned work: the points are joined by a curve, not straight cuts. */
function turned(pts: [number, number][], seg = 24, steps = pts.length * 4) {
  const c = new THREE.CatmullRomCurve3(pts.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'centripetal')
  return new THREE.LatheGeometry(c.getPoints(steps).map((p) => v2(Math.max(0, p.x), p.y)), seg)
}

/** A stuffed cushion: fat in the middle, drawn in at the seams, corners pulled out a little. */
function pillow(w: number, h: number, d: number, n = 20) {
  const g = new THREE.BoxGeometry(2, 2, 2, n, 2, n)
  const p = g.attributes.position as THREE.BufferAttribute
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const puff = Math.pow(Math.max(0, 1 - x ** 4), 0.42) * Math.pow(Math.max(0, 1 - z ** 4), 0.42)
    const pull = 1 - 0.05 * (1 - x * x) * Math.abs(z) ** 3
    const pull2 = 1 - 0.05 * (1 - z * z) * Math.abs(x) ** 3
    const wrinkle = 1 + 0.02 * Math.sin(x * 19 + z * 7) * (1 - puff)
    p.setXYZ(i, (x * pull2 * w) / 2, ((y * h) / 2) * (0.06 + 0.94 * puff) * wrinkle, (z * pull * d) / 2)
    uv.setXY(i, (x * w) / 2, (z * d) / 2)
  }
  g.computeVertexNormals()
  return g
}

/** The cord sewn round a cushion's seam. */
function piping(w: number, d: number, r = 0.012) {
  const pts: THREE.Vector3[] = []
  const n = 14
  const side = (a: V3, b: V3) => {
    for (let i = 0; i < n; i++) {
      const t = i / n
      pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * t, 0, a[2] + (b[2] - a[2]) * t).multiplyScalar(1 - 0.05 * Math.sin(t * Math.PI)))
    }
  }
  const [x, z] = [w / 2, d / 2]
  side([-x, 0, -z], [x, 0, -z])
  side([x, 0, -z], [x, 0, z])
  side([x, 0, z], [-x, 0, z])
  side([-x, 0, z], [-x, 0, -z])
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.2), 84, r, 6, true)
}

/** Half of the back's outline, from the arm up to the point of the crest. */
function crest(k = 1, cy = 1.35): THREE.Vector2[] {
  const c = new THREE.CurvePath<THREE.Vector2>()
  c.add(new THREE.CubicBezierCurve(v2(1.2, 1.24), v2(1.3, 1.5), v2(1.06, 1.62), v2(0.98, 1.5)))
  c.add(new THREE.CubicBezierCurve(v2(0.98, 1.5), v2(0.9, 1.42), v2(0.84, 1.74), v2(0.6, 1.8)))
  c.add(new THREE.CubicBezierCurve(v2(0.6, 1.8), v2(0.5, 1.7), v2(0.46, 2.0), v2(0.3, 2.06)))
  c.add(new THREE.CubicBezierCurve(v2(0.3, 2.06), v2(0.2, 2.1), v2(0.06, 2.2), v2(0, 2.42)))
  const pts: THREE.Vector2[] = []
  c.curves.forEach((q, i) => pts.push(...(q as THREE.CubicBezierCurve).getPoints(12).slice(i ? 1 : 0)))
  return pts.map((p) => v2(p.x * k, cy + (p.y - cy) * k))
}
const outline = (k: number, bottom: number) => {
  const half = crest(k)
  const x = half[0].x
  return [v2(-x, bottom), ...half.map((p) => v2(-p.x, p.y)), ...half.slice(0, -1).reverse(), v2(x, bottom)]
}

const extrude = (s: THREE.Shape, depth: number, bevel = 0.02, fine = true) =>
  new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: fine ? 3 : 2, curveSegments: fine ? 14 : 8 }).translate(0, 0, -depth / 2)

const tube = (pts: THREE.Vector2[], r: number, closed = false) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x, p.y, 0)), closed, 'centripetal'), pts.length * 2, r, 6, closed)

/** Evenly spaced points along an outline. */
function along(pts: THREE.Vector2[], gap: number) {
  const path = new THREE.CurvePath<THREE.Vector2>()
  for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve(pts[i - 1], pts[i]))
  return path.getSpacedPoints(Math.max(1, Math.round(path.getLength() / gap)))
}

/** A curtain: hangs full from its rail and, if `tie` is given, is gathered to the post at that height. */
function drape(width: number, height: number, folds: number, tie?: number, dir = 1) {
  // ten cuts to a fold; down its length only a tied curtain bends
  const nx = Math.min(120, folds * 10)
  const ny = tie ? 40 : 10
  const g = new THREE.PlaneGeometry(1, 1, nx, ny)
  const p = g.attributes.position as THREE.BufferAttribute
  const uv = g.attributes.uv as THREE.BufferAttribute
  const s = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5
    const v = 0.5 - p.getY(i)
    let w = width
    let deep = 0.045 + 0.03 * v
    let sag = 0
    if (tie) {
      const above = s(0, tie, v)
      const below = s(tie, 1, v)
      w = v < tie ? width * (1 - 0.84 * above ** 1.6) : width * (0.16 + 0.42 * below)
      deep = 0.05 + (v < tie ? 0.03 * above : 0.05 * below)
      sag = v < tie ? Math.sin((v / tie) * Math.PI) * 0.16 * u : 0
    }
    const a = u * folds * Math.PI * 2
    p.setXYZ(i, dir * u * w, -v * height - sag, Math.sin(a + Math.sin(u * 9) * 0.6) * deep + Math.sin(a * 0.31 + v * 2) * 0.03)
    uv.setXY(i, u * width * 1.5 * dir, -v * height)
  }
  g.computeVertexNormals()
  return g
}

/** The canopy's roof: a rounded rectangle at the eaves that swells and draws up into a point. */
function roofPoint(a: number, t: number, hx: number, hz: number): V3 {
  const c = Math.cos(a)
  const s = Math.sin(a)
  const box = (Math.abs(c) ** 7 + Math.abs(s) ** 7) ** (-1 / 7)
  const round = Math.min(1, t * 1.7)
  const k = box * (1 - round) + round
  const prof = [[1, 0], [1.02, 0.14], [0.98, 0.34], [0.86, 0.58], [0.64, 0.82], [0.38, 1.02], [0.17, 1.2], [0.06, 1.42], [0.03, 1.62]]
  const f = t * (prof.length - 1)
  const i = Math.min(prof.length - 2, Math.floor(f))
  const q = f - i
  const smooth = (n: number) => {
    const [p0, p1, p2, p3] = [prof[Math.max(0, i - 1)][n], prof[i][n], prof[i + 1][n], prof[Math.min(prof.length - 1, i + 2)][n]]
    return 0.5 * (2 * p1 + (p2 - p0) * q + (2 * p0 - 5 * p1 + 4 * p2 - p3) * q * q + (3 * p1 - p0 - 3 * p2 + p3) * q ** 3)
  }
  const r = smooth(0) * k
  return [c * r * hx, smooth(1), s * r * hz]
}
const RIBS = 16
function roof(hx: number, hz: number) {
  const nu = RIBS * 6
  const nv = 24
  const pos: number[] = []
  const uv: number[] = []
  const index: number[] = []
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const t = j / nv
      const [x, y, z] = roofPoint((i / nu) * Math.PI * 2, t, hx, hz)
      const gore = 1 + 0.045 * Math.abs(Math.sin((i / 6) * Math.PI)) * Math.sin(Math.min(1, t * 1.25) * Math.PI)
      pos.push(x * gore, y, z * gore)
      uv.push((i / nu) * RIBS * 0.45, t * 1.97)
      if (i < nu && j < nv) {
        const a = j * (nu + 1) + i
        index.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2)
      }
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
function rib(i: number, hx: number, hz: number) {
  const pts = Array.from({ length: 26 }, (_, j) => new THREE.Vector3(...roofPoint((i / RIBS) * Math.PI * 2, j / 25, hx * 1.004, hz * 1.004)))
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.022, 6)
}

/** A twisted, fluted column shaft. */
function twisted(r: number, h: number) {
  const g = new THREE.CylinderGeometry(1, 1, h, 56, 48, true)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i))
    const y = p.getY(i)
    const k = r * (1 + 0.13 * Math.abs(Math.sin(a * 4 + y * 5.5)) - 0.12 * (y / h + 0.5))
    p.setXYZ(i, Math.cos(a) * k, y, Math.sin(a) * k)
  }
  g.computeVertexNormals()
  return g
}

/** Lobed arch outline between two posts. */
function lobedArch(half: number, spring: number, apex: number, lobes: number) {
  return Array.from({ length: 73 }, (_, i) => {
    const t = (i / 72) * 2 - 1
    const y = spring + (apex - spring) * Math.pow(Math.max(0, 1 - Math.abs(t) ** 1.8), 0.6)
    return v2(t * half, y + (Math.abs(t) < 0.985 ? Math.abs(Math.sin(t * Math.PI * lobes)) * 0.1 : 0))
  })
}
function spandrel(width: number, half: number, spring: number, apex: number, top: number, lobes: number) {
  const pts = lobedArch(half, spring, apex, lobes)
  const s = new THREE.Shape([v2(-width / 2, spring), ...pts, v2(width / 2, spring), v2(width / 2, top), v2(-width / 2, top)])
  return { wall: extrude(s, 0.09, 0.008), edge: tube(pts, 0.03) }
}

const GEM = new THREE.LatheGeometry([v2(0, 0), v2(1, 0), v2(0.98, 0.18), v2(0.62, 0.52), v2(0, 0.56)], 8).rotateX(Math.PI / 2)
const BEZEL = new THREE.TorusGeometry(1.08, 0.16, 5, 14)
const PEARL = new THREE.SphereGeometry(1, 10, 7)
const LEAF = extrude(new THREE.Shape().moveTo(0, 0).bezierCurveTo(0.16, 0.04, 0.13, 0.2, 0, 0.34).bezierCurveTo(-0.13, 0.2, -0.16, 0.04, 0, 0) as unknown as THREE.Shape, 0.02, 0.012, false)
const TASSEL = turned([[0.004, 0], [0.02, -0.02], [0.03, -0.05], [0.014, -0.075], [0.03, -0.1], [0.038, -0.2], [0.04, -0.24], [0, -0.24]], 14)

interface Stone {
  p: V3
  s: number
  /** turn from facing +z */
  r?: number
}
const place = (list: Stone[]) => matrices(list.map(({ p, s, r }) => ({ p, s, r })))

function Jewels({ emerald, ruby, pearl }: { emerald: Stone[]; ruby: Stone[]; pearl: Stone[] }) {
  const m = mats()
  const it = useMemo(() => ({ e: place(emerald), r: place(ruby), p: place(pearl), b: place([...emerald, ...ruby]) }), [emerald, ruby, pearl])
  return (
    <>
      <Instanced geometry={GEM} material={m.emerald} items={it.e} castShadow={false} />
      <Instanced geometry={GEM} material={m.ruby} items={it.r} castShadow={false} />
      <Instanced geometry={BEZEL} material={m.gold} items={it.b} castShadow={false} />
      <Instanced geometry={PEARL} material={m.pearl} items={it.p} castShadow={false} />
    </>
  )
}

// ---------- the seat ----------

const SEAT_Z = -1.55
const HALF = 1.13
const FRONT = 0.78
const SEAT = 0.54

const armProfile = () => {
  const s = new THREE.Shape()
  s.moveTo(-0.74, SEAT - 0.05)
  s.lineTo(-0.74, 1.3)
  s.bezierCurveTo(-0.55, 1.3, -0.42, 0.98, -0.1, 0.96)
  s.bezierCurveTo(0.2, 0.94, 0.4, 1.0, 0.52, 1.06)
  s.bezierCurveTo(0.74, 1.14, 0.84, 0.94, 0.7, 0.86)
  s.bezierCurveTo(0.6, 0.8, 0.6, 0.66, FRONT - 0.06, SEAT - 0.05)
  s.closePath()
  return s
}

function Seat() {
  const m = mats()
  const g = useMemo(() => {
    const ring = new THREE.Shape(outline(1, 0.45))
    ring.holes.push(new THREE.Path(outline(0.84, 0.6).reverse()))
    const panel = new THREE.ShapeGeometry(new THREE.Shape(outline(0.86, 0.58)), 20)
    const niche = new THREE.Shape(pointedArch(0, 0, 0.4, 0.27))
    niche.holes.push(new THREE.Path(pointedArch(0, 0.03, 0.33, 0.21).reverse()))
    return {
      ring: extrude(ring, 0.1, 0.022),
      panel,
      edgeOut: tube(outline(1.005, 0.45), 0.024),
      edgeIn: tube(outline(0.835, 0.6), 0.016),
      rear: extrude(new THREE.Shape(outline(0.98, 0.45)), 0.02, 0),
      arm: extrude(armProfile(), 0.13, 0.025).rotateY(-Math.PI / 2),
      body: uvBox(HALF * 2 + 0.1, 0.34, FRONT * 2),
      band: uvBox(HALF * 2 + 0.24, 0.085, FRONT * 2 + 0.14, 0.4, 0.085),
      thin: uvBox(HALF * 2 + 0.2, 0.05, FRONT * 2 + 0.1, 0.4, 0.05),
      niche: extrude(niche, 0.02, 0.008),
      foot: turned([[0, 0], [0.07, 0], [0.1, 0.02], [0.115, 0.06], [0.08, 0.1], [0.05, 0.115], [0.09, 0.13], [0.1, 0.14], [0, 0.14]], 24),
      cushion: pillow(2.12, 0.26, 1.5),
      cushionCord: piping(2.12, 1.5, 0.014),
      backPillow: pillow(1.36, 0.32, 0.78),
      backCord: piping(1.36, 0.78),
      side: pillow(0.62, 0.26, 0.56),
      sideCord: piping(0.62, 0.56, 0.01),
      bolster: turned([[0, -0.6], [0.05, -0.585], [0.13, -0.55], [0.165, -0.46], [0.175, -0.2], [0.178, 0.1], [0.17, 0.42], [0.14, 0.54], [0.05, 0.585], [0, 0.6]]).rotateX(Math.PI / 2),
      button: turned([[0, 0.03], [0.03, 0.025], [0.045, 0.005], [0.03, -0.01], [0, -0.01]], 16).rotateX(Math.PI / 2),
      finial: turned([[0.05, 0], [0.065, 0.02], [0.04, 0.05], [0.03, 0.08], [0.075, 0.13], [0.09, 0.19], [0.06, 0.25], [0.02, 0.29], [0.028, 0.31], [0, 0.35]]),
    }
  }, [])
  const jewels = useMemo(() => {
    const emerald: Stone[] = []
    const ruby: Stone[] = []
    const pearl: Stone[] = []
    // round the frame of the back
    along(outline(0.92, 0.66), 0.088).forEach((p, i) => {
      const at: V3 = [p.x, p.y, -0.63]
      if (i % 4 === 0) emerald.push({ p: at, s: 0.031 })
      else if (i % 4 === 2) ruby.push({ p: at, s: 0.025 })
      else pearl.push({ p: at, s: 0.014 })
    })
    emerald.push({ p: [0, 2.2, -0.62], s: 0.075 })
    ruby.push({ p: [-0.62, 1.7, -0.625], s: 0.045 }, { p: [0.62, 1.7, -0.625], s: 0.045 }, { p: [-1.09, 1.5, -0.625], s: 0.04 }, { p: [1.09, 1.5, -0.625], s: 0.04 })
    // niches along the front
    for (let i = -2; i <= 2; i++) (i % 2 ? emerald : ruby).push({ p: [i * 0.45, 0.31, FRONT + 0.005], s: 0.05 })
    for (let i = 0; i <= 44; i++) pearl.push({ p: [-HALF - 0.04 + (i / 44) * (HALF * 2 + 0.08), 0.485, FRONT + 0.075], s: 0.014 })
    // the arms, outside and in front
    for (const s of [-1, 1]) {
      const r = (s * Math.PI) / 2
      for (let i = 0; i < 5; i++) (i % 2 ? ruby : emerald).push({ p: [s * (HALF + 0.095), 0.76 + (i === 0 ? 0.25 : i === 1 ? 0.08 : 0), -0.6 + i * 0.27], s: 0.036, r })
      emerald.push({ p: [s * (HALF + 0.095), 0.97, 0.63], s: 0.05, r })
      ruby.push({ p: [s * HALF, 0.76, FRONT - 0.09], s: 0.034 })
    }
    return { emerald, ruby, pearl }
  }, [])
  const L = HALF
  return (
    <group position={[0, 0, SEAT_Z]}>
      <Bake>
        {/* the back: jewelled frame round a panel of crimson velvet */}
        <mesh geometry={g.ring} material={m.body} position={[0, 0, -0.7]} castShadow />
        <mesh geometry={g.rear} material={m.body} position={[0, 0, -0.75]} castShadow />
        <mesh geometry={g.panel} material={m.crimson} position={[0, 0, -0.68]} />
        <mesh geometry={g.edgeOut} material={m.gold} position={[0, 0, -0.645]} castShadow />
        <mesh geometry={g.edgeIn} material={m.gold} position={[0, 0, -0.64]} />
        {[-L, L].map((x) => (
          <group key={x} position={[x, 0, 0]}>
            <mesh geometry={g.arm} material={m.body} castShadow />
            <mesh geometry={g.finial} material={m.gold} position={[0, 1.09, 0.62]} castShadow />
          </group>
        ))}
        {/* the box under the seat */}
        <mesh geometry={g.body} material={m.body} position={[0, 0.31, 0]} castShadow receiveShadow />
        <mesh geometry={g.band} material={m.band} position={[0, 0.5, 0]} castShadow />
        <mesh geometry={g.thin} material={m.band} position={[0, 0.155, 0]} castShadow />
        {[-2, -1, 0, 1, 2].map((i) => (
          <mesh key={i} geometry={g.niche} material={m.gold} position={[i * 0.45, 0.185, FRONT + 0.012]} />
        ))}
        {[-L, 0, L].flatMap((x) => [-0.66, 0.68].map((z) => <mesh key={`${x}${z}`} geometry={g.foot} material={m.gold} position={[x, 0, z]} castShadow />))}
        {/* cushions */}
        <mesh geometry={g.cushion} material={m.crimson} position={[0, 0.63, 0.03]} castShadow />
        <mesh geometry={g.cushionCord} material={m.gold} position={[0, 0.63, 0.03]} />
        <group position={[0, 1.08, -0.45]} rotation={[1.32, 0, 0]}>
          <mesh geometry={g.backPillow} material={m.blue} castShadow />
          <mesh geometry={g.backCord} material={m.gold} />
          {[[-0.67, -0.38], [0.67, -0.38]].map(([x, z]) => (
            <mesh key={x} geometry={TASSEL} material={m.gold} position={[x, 0, -z]} rotation={[-1.32, 0, 0]} />
          ))}
        </group>
        {[-1, 1].map((s) => (
          <group key={s}>
            <group position={[s * 0.88, 0.89, -0.02]}>
              <mesh geometry={g.bolster} material={m.crimson} castShadow />
              <mesh geometry={g.button} material={m.gold} position={[0, 0, 0.6]} />
              <mesh geometry={TASSEL} material={m.gold} position={[0, 0, 0.625]} />
            </group>
            <group position={[s * 0.62, 1.0, -0.3]} rotation={[1.18, 0, s * 0.42]}>
              <mesh geometry={g.side} material={m.crimson} castShadow />
              <mesh geometry={g.sideCord} material={m.gold} />
            </group>
          </group>
        ))}
      </Bake>
      <Jewels {...jewels} />
    </group>
  )
}

function Footstool() {
  const m = mats()
  const g = useMemo(
    () => ({
      box: uvBox(0.86, 0.12, 0.42),
      band: uvBox(0.92, 0.05, 0.48, 0.3, 0.05),
      foot: turned([[0, 0], [0.035, 0], [0.05, 0.03], [0.03, 0.06], [0.045, 0.08], [0, 0.08]], 18),
      top: pillow(0.84, 0.12, 0.42, 20),
      cord: piping(0.84, 0.42, 0.009),
    }),
    [],
  )
  return (
    <group position={[0, 0.012, -0.36]}>
      <Bake>
        <mesh geometry={g.box} material={m.body} position={[0, 0.13, 0]} castShadow />
        <mesh geometry={g.band} material={m.band} position={[0, 0.195, 0]} castShadow />
        {[-0.36, 0.36].flatMap((x) => [-0.15, 0.15].map((z) => <mesh key={`${x}${z}`} geometry={g.foot} material={m.gold} position={[x, 0, z]} />))}
        <mesh geometry={g.top} material={m.crimson} position={[0, 0.25, 0]} castShadow />
        <mesh geometry={g.cord} material={m.gold} position={[0, 0.25, 0]} />
      </Bake>
    </group>
  )
}

// ---------- the canopy ----------

const PX = 2.55
const ZF = 0.05
const ZB = -3.05
const SPRING = 2.72
const EAVES = 3.72

function Canopy() {
  const m = mats()
  const cz = (ZF + ZB) / 2
  const depth = ZF - ZB
  const g = useMemo(
    () => ({
      pedestal: uvBox(0.36, 0.5, 0.36),
      cap: uvBox(0.44, 0.07, 0.44, 0.4, 0.07),
      foot: turned([[0.17, 0], [0.175, 0.03], [0.14, 0.06], [0.15, 0.1], [0.105, 0.15], [0.12, 0.18], [0.09, 0.22]]),
      shaft: twisted(0.095, 1.62),
      knot: turned([[0.085, 0], [0.12, 0.03], [0.13, 0.06], [0.12, 0.09], [0.085, 0.12]]),
      capital: turned([[0.085, 0], [0.12, 0.03], [0.095, 0.07], [0.11, 0.14], [0.16, 0.2], [0.15, 0.24], [0.2, 0.31], [0.22, 0.34]]),
      abacus: uvBox(0.44, 0.1, 0.44, 0.4, 0.1),
      front: spandrel(PX * 2, PX - 0.12, SPRING, SPRING + 0.62, EAVES, 7),
      side: spandrel(depth, depth / 2 - 0.12, SPRING, SPRING + 0.5, EAVES, 4),
      cornice: uvBox(PX * 2 + 0.36, 0.2, 0.3, 1, 0.2),
      corniceSide: uvBox(0.3, 0.2, depth + 0.3, 1, 0.2),
      lip: uvBox(PX * 2 + 0.52, 0.05, 0.42, 1, 0.05),
      lipSide: uvBox(0.42, 0.05, depth + 0.42, 1, 0.05),
      roof: roof(PX + 0.06, depth / 2 + 0.06),
      ceiling: roof(PX - 0.02, depth / 2 - 0.02),
      ribs: Array.from({ length: RIBS }, (_, i) => rib(i, PX + 0.06, depth / 2 + 0.06)),
      alem: turned([[0.05, 0], [0.09, 0.03], [0.05, 0.08], [0.12, 0.17], [0.05, 0.27], [0.03, 0.31], [0.07, 0.37], [0.03, 0.44], [0.015, 0.52], [0.012, 0.6]], 24),
      moon: new THREE.TorusGeometry(0.1, 0.018, 10, 40, Math.PI * 1.62).rotateZ(-Math.PI * 1.31 + Math.PI),
      curtain: [drape(1.15, 3.1, 7, 0.52, 1), drape(1.15, 3.1, 7, 0.52, -1)],
      back: drape(PX * 2 - 0.1, 3.35, 17),
      tie: new THREE.TorusGeometry(0.13, 0.025, 10, 28).rotateX(Math.PI / 2).scale(1, 1, 0.8),
      rope: new THREE.CylinderGeometry(0.008, 0.008, 1, 6).translate(0, -0.5, 0),
      drop: turned([[0, 0], [0.03, -0.02], [0.09, -0.09], [0.1, -0.14], [0.06, -0.21], [0.02, -0.25], [0, -0.26]], 20),
    }),
    [depth],
  )
  const leaves = useMemo(() => {
    const out: { p: V3; r: number; s: number }[] = []
    const row = (n: number, at: (t: number) => V3, r: number) => {
      for (let i = 0; i < n; i++) out.push({ p: at((i + 0.5) / n), r, s: i % 2 ? 0.72 : 1 })
    }
    const y = EAVES + 0.24
    row(25, (t) => [-PX - 0.1 + t * (PX * 2 + 0.2), y, ZF + 0.12], 0)
    for (const s of [-1, 1]) row(15, (t) => [s * (PX + 0.12), y, ZB - 0.1 + t * (depth + 0.2)], Math.PI / 2)
    return matrices(out)
  }, [depth])
  const jewels = useMemo(() => {
    const emerald: Stone[] = []
    const ruby: Stone[] = []
    const pearl: Stone[] = []
    const n = 25
    for (let i = 0; i < n; i++) (i % 2 ? ruby : emerald).push({ p: [-PX + ((i + 0.5) / n) * PX * 2, EAVES - 0.07, ZF + 0.055], s: 0.034 })
    lobedArch(PX - 0.12, SPRING, SPRING + 0.62, 7).forEach((p, i) => i % 2 === 0 && pearl.push({ p: [p.x, p.y - 0.035, ZF + 0.04], s: 0.016 }))
    for (const x of [-PX, PX]) for (const z of [ZF, ZB]) emerald.push({ p: [x, 0.27, z + 0.185], s: 0.06 }, { p: [x + 0.185 * Math.sign(-x), 0.27, z], s: 0.06, r: (Math.sign(-x) * Math.PI) / 2 })
    emerald.push({ p: [0, EAVES - 0.2, ZF + 0.055], s: 0.085 })
    return { emerald, ruby, pearl }
  }, [])
  const part = (geometry: THREE.BufferGeometry, material: THREE.Material, position: V3, key?: string | number, rotY = 0): ReactNode => (
    <mesh key={key} geometry={geometry} material={material} position={position} rotation={[0, rotY, 0]} castShadow receiveShadow />
  )
  return (
    <>
      <Bake>
        {[-PX, PX].flatMap((x) =>
          [ZF, ZB].map((z) => (
            <group key={`${x}${z}`} position={[x, 0, z]}>
              {part(g.pedestal, m.canopy, [0, 0.27, 0])}
              {part(g.cap, m.band, [0, 0.035, 0])}
              {part(g.cap, m.band, [0, 0.54, 0])}
              {part(g.foot, m.gold, [0, 0.57, 0])}
              {part(g.shaft, m.gold, [0, 1.59, 0])}
              {part(g.knot, m.gold, [0, 1.53, 0])}
              {part(g.capital, m.gold, [0, 2.34, 0])}
              {part(g.abacus, m.band, [0, 2.71, 0])}
            </group>
          )),
        )}
        {part(g.front.wall, m.canopy, [0, 0, ZF], 'f')}
        {part(g.front.edge, m.gold, [0, 0, ZF + 0.05], 'fe')}
        {part(g.front.wall, m.canopy, [0, 0, ZB], 'b')}
        {part(g.front.edge, m.gold, [0, 0, ZB + 0.05], 'be')}
        {[-PX, PX].map((x) => (
          <group key={x}>
            {part(g.side.wall, m.canopy, [x, 0, cz], 'w', Math.PI / 2)}
            {part(g.side.edge, m.gold, [x + Math.sign(x) * 0.05, 0, cz], 'e', Math.PI / 2)}
            {part(g.side.edge, m.gold, [x - Math.sign(x) * 0.05, 0, cz], 'e2', Math.PI / 2)}
            {part(g.corniceSide, m.band, [x, EAVES + 0.1, cz], 'c')}
            {part(g.lipSide, m.gold, [x, EAVES + 0.22, cz], 'l')}
          </group>
        ))}
        {[ZF, ZB].map((z) => (
          <group key={z}>
            {part(g.cornice, m.band, [0, EAVES + 0.1, z])}
            {part(g.lip, m.gold, [0, EAVES + 0.22, z])}
          </group>
        ))}
        {part(g.roof, m.crimsonWide, [0, EAVES + 0.24, cz], 'roof')}
        <mesh geometry={g.ceiling} material={m.inner} position={[0, EAVES + 0.2, cz]} />
        {g.ribs.map((r, i) => part(r, m.gold, [0, EAVES + 0.24, cz], `r${i}`))}
        {part(g.alem, m.gold, [0, EAVES + 1.82, cz], 'alem')}
        {part(g.moon, m.gold, [0, EAVES + 2.5, cz], 'moon')}
        {/* velvet: a cloth of honour behind the seat, curtains tied to the front columns */}
        <mesh geometry={g.back} material={m.velvet} position={[-PX + 0.05, 3.4, ZB + 0.16]} castShadow receiveShadow />
        {[-1, 1].map((s) => (
          <group key={s} position={[s * (PX - 0.02), 0, ZF - 0.14]}>
            <mesh geometry={g.curtain[s < 0 ? 0 : 1]} material={m.crimson} position={[0, 3.2, 0]} castShadow receiveShadow />
            <mesh geometry={g.tie} material={m.gold} position={[-s * 0.09, 1.56, 0]} />
            {[-0.05, 0.03].map((x, i) => (
              <mesh key={i} geometry={TASSEL} material={m.gold} position={[-s * 0.09 + x, 1.52 - i * 0.05, 0.12]} scale={1.5} />
            ))}
          </group>
        ))}
        {/* the hanging emerald pendant of the Topkapı thrones */}
        {part(g.rope, m.gold, [0, EAVES + 1.2, cz + 0.2], 'rope')}
        {part(g.drop, m.gold, [0, EAVES + 0.22, cz + 0.2], 'drop')}
        <mesh geometry={TASSEL} material={m.pearl} position={[0, EAVES - 0.03, cz + 0.2]} />
      </Bake>
      <Instanced geometry={LEAF} material={m.gold} items={leaves} castShadow={false} />
      <Jewels {...jewels} />
    </>
  )
}

// ---------- the dais ----------

function Dais() {
  const m = mats()
  const top = HALL.daisTop
  const g = useMemo(() => {
    /** a step with a rounded lip */
    const step = (w: number, h: number, d: number) => {
      const s = new THREE.Shape()
      s.moveTo(0, 0)
      s.lineTo(d - 0.03, 0)
      s.lineTo(d - 0.03, h - 0.06)
      s.absarc(d - 0.03, h - 0.03, 0.03, -Math.PI / 2, Math.PI / 2, false)
      s.lineTo(0, h)
      s.closePath()
      const e = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 10 }).rotateY(-Math.PI / 2).translate(w / 2, 0, 0)
      const uv = e.attributes.uv as THREE.BufferAttribute
      const p = e.attributes.position as THREE.BufferAttribute
      const n = e.attributes.normal as THREE.BufferAttribute
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i)) / 3, (Math.abs(n.getY(i)) > 0.7 ? p.getZ(i) : p.getY(i)) / 3)
      return e
    }
    const inlay = (w: number) => uvBox(w, 0.07, 0.012, 0.5, 0.07)
    // the carpet that runs down the steps: top, nose and riser in one strip
    const line = [v2(0.45, top), v2(0.605, top), v2(0.63, top - 0.03), v2(0.6, top - 0.06), v2(0.6, top * 0.66), v2(1.0, top * 0.66), v2(1.03, top * 0.66 - 0.03), v2(1.0, top * 0.66 - 0.06), v2(1.0, top * 0.33), v2(1.4, top * 0.33), v2(1.43, top * 0.33 - 0.03), v2(1.4, top * 0.33 - 0.06), v2(1.4, 0), v2(2.1, 0)]
    const w = 1.9
    const pos: number[] = []
    const uv: number[] = []
    const idx: number[] = []
    let len = 0
    line.forEach((p, i) => {
      if (i) len += p.distanceTo(line[i - 1])
      const a = line[Math.max(0, i - 1)]
      const b = line[Math.min(line.length - 1, i + 1)]
      const nx = -(b.y - a.y)
      const ny = b.x - a.x
      const l = 0.014 / Math.hypot(nx, ny)
      for (const s of [-1, 1]) {
        pos.push((s * w) / 2, p.y + ny * l + 0.004, p.x + nx * l)
        uv.push((s + 1) / 2, 1 - len / (w * 2))
      }
      if (i) idx.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1)
    })
    const runner = new THREE.BufferGeometry()
    runner.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    runner.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    runner.setIndex(idx)
    return {
      top: step(9, top, 4.63),
      mid: step(9, top * 0.66, 0.43),
      low: step(9, top * 0.33, 0.43),
      inlay: inlay(8.9),
      runner: runner.toNonIndexed(),
      rod: new THREE.CylinderGeometry(0.013, 0.013, 2.06, 10).rotateZ(Math.PI / 2),
      knob: new THREE.SphereGeometry(0.028, 14, 10),
      rug: new THREE.PlaneGeometry(3.3, 4.95).rotateX(-Math.PI / 2).rotateY(Math.PI / 2),
    }
  }, [top])
  g.runner.computeVertexNormals()
  return (
    <group position={[0, -top, 0]}>
      <Bake>
        <mesh geometry={g.top} material={m.marble} position={[0, 0, -4]} castShadow receiveShadow />
        <mesh geometry={g.mid} material={m.marble} position={[0, 0, 0.6]} castShadow receiveShadow />
        <mesh geometry={g.low} material={m.marble} position={[0, 0, 1.0]} castShadow receiveShadow />
        {[[top * 0.83, 0.605], [top * 0.49, 1.005], [top * 0.165, 1.405]].map(([y, z]) => (
          <mesh key={y} geometry={g.inlay} material={m.band} position={[0, y - 0.018, z]} />
        ))}
        {[[top * 0.66, 0.628], [top * 0.33, 1.028], [0, 1.428]].map(([y, z]) => (
          <group key={y} position={[0, y + 0.03, z]}>
            <mesh geometry={g.rod} material={m.gold} />
            <mesh geometry={g.knob} material={m.gold} position={[-1.04, 0, 0]} />
            <mesh geometry={g.knob} material={m.gold} position={[1.04, 0, 0]} />
          </group>
        ))}
      </Bake>
      <mesh geometry={g.runner} material={m.runner} receiveShadow />
      <mesh geometry={g.rug} material={m.rug} position={[0, top + 0.01, -1.5]} receiveShadow />
    </group>
  )
}

export function Throne() {
  return (
    <>
      <group position={[0, HALL.daisTop, 0]}>
        <Dais />
        <Seat />
        <Footstool />
        <Canopy />
      </group>
    </>
  )
}
