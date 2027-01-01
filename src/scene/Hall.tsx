import * as THREE from 'three'
import { useEffect, useMemo, useState } from 'react'
import { MeshReflectorMaterial, RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { env } from './env'
import { HALL } from '../data/hall'
import { useCourt } from '../store'
import { M } from './materials'
import { calligraphyBand, pbr } from './textures'
import { arabesque, art, coffer, CRIMSON, gilding, IVORY, lattice, NIGHTBLUE } from './art'
import { matrices, uvBox, uvPlane } from './geom'
import { Instanced } from './Instanced'
import { Bake } from './Bake'

// The Imperial Hall: tiled and gilded walls with galleries, a colonnaded raised sofa that opens
// into a further room, great painted arches and a dome.

const W = HALL.halfWidth
const TOP = HALL.wallH

/** Materials shared by every bay, built once. */
let cached: ReturnType<typeof build> | undefined
function build() {
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p)
  const tiles = (name: string, rx = 1, ry = 1) => std({ map: art(name, rx, ry), roughness: 0.18, metalness: 0, envMapIntensity: 1.1 })
  const gild = (rx: number) => {
    const t = gilding(rx)
    return std({ map: t.map, bumpMap: t.bump, bumpScale: 3, metalness: 0.85, roughness: 0.3, color: '#ffffff' })
  }
  const paint = (t: THREE.Texture, extra: THREE.MeshStandardMaterialParameters = {}) => std({ map: t, roughness: 0.6, ...extra })
  return {
    gold: M.gold(),
    // wide flat pieces: polished, they would mirror a window as one glaring bar
    leaf: std({ color: '#cfa04a', metalness: 1, roughness: 0.55, envMapIntensity: 0.75 }),
    gild: gild(3),
    gildLong: gild(20),
    panels: ['panel_cypress', 'panel_lattice', 'panel_red', 'panel_blue'].map((n) => tiles(n)),
    strip: tiles('tile_tulip', 1, 2.4),
    field: tiles('tile_field', 2, 1),
    inscription: std({ map: art('inscription', 1, 1), roughness: 0.3, metalness: 0.2 }),
    red: std({ color: '#7c1d1c', roughness: 0.45 }),
    blue: std({ color: '#14285a', roughness: 0.45 }),
    ivory: paint(arabesque(IVORY, 2, 1.5, 2)),
    ivoryWide: paint(arabesque(IVORY, 5, 8, 1)),
    crimson: paint(arabesque(NIGHTBLUE, 4, 0.22, 0.22)),
    cove: paint(arabesque(CRIMSON, 9, 3, 18), { side: THREE.DoubleSide }),
    ceiling: paint(coffer(1, 1), { side: THREE.DoubleSide, metalness: 0.2 }),
    ceilingShape: paint(coffer(1 / 4.4, 1 / 4.4), { side: THREE.DoubleSide, metalness: 0.2 }),
    dome: paint(arabesque(NIGHTBLUE, 11, 16, 4), { side: THREE.BackSide, metalness: 0.2 }),
    drum: paint(arabesque(CRIMSON, 12, 24, 1), { side: THREE.BackSide }),
    shamsa: std({ map: art('shamsa'), roughness: 0.4, metalness: 0.35, side: THREE.DoubleSide }),
    shamsa2: std({ map: art('shamsa2'), roughness: 0.4, metalness: 0.35, side: THREE.DoubleSide }),
    tughra: std({ map: art('tughra'), roughness: 0.5 }),
    sky: new THREE.MeshBasicMaterial({ color: '#8fb4e6' }),
    lattice: std({ map: lattice(), transparent: true, alphaTest: 0.4, metalness: 0.7, roughness: 0.35 }),
    column: std({ ...pbr('marble_01', 1, 3), color: '#8d97a8', roughness: 0.28 }),
    sofa: M.velvet('#7c101c'),
    cushion: M.velvet('#c9a14e'),
  }
}
const mats = () => (cached ??= build())

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)

/** A lobed, pointed arch outline from x=-half to half: springs at `spring`, apex at `apex`. */
function lobed(half: number, spring: number, apex: number, lobes = 3, depth = 0.16, segs = 48) {
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * 2 - 1
    const y = spring + (apex - spring) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 1.7)), 0.62)
    const scallop = lobes ? Math.abs(Math.sin(Math.abs(t) * Math.PI * lobes)) * depth * (Math.abs(t) < 0.97 ? 1 : 0) : 0
    pts.push(new THREE.Vector2(t * half, y + scallop))
  }
  return pts
}

/** Wall slab with the arch shapes cut out of its lower edge. */
function spandrel(width: number, bottom: number, top: number, arches: { x: number; pts: THREE.Vector2[] }[], depth = 0.35) {
  const s = new THREE.Shape()
  s.moveTo(-width / 2, bottom)
  for (const a of arches) for (const p of a.pts) s.lineTo(a.x + p.x, Math.max(bottom, p.y))
  s.lineTo(width / 2, bottom)
  s.lineTo(width / 2, top)
  s.lineTo(-width / 2, top)
  s.closePath()
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 4 })
}

function mouldingFor(x: number, pts: THREE.Vector2[], radius: number) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(x + p.x, p.y, 0)))
  return new THREE.TubeGeometry(curve, 96, radius, 8, false)
}

// ---------- floor ----------

function Floor() {
  const quality = useCourt((s) => s.quality)
  const len = HALL.end - HALL.back
  const geo = useMemo(() => uvPlane(W * 2, len, 2.4).rotateX(-Math.PI / 2), [len])
  const maps = useMemo(() => pbr('marble_tiles', 1, 1), [])
  return (
    <mesh geometry={geo} position={[0, 0, (HALL.end + HALL.back) / 2]} receiveShadow>
      {quality === 'high' ? (
        <MeshReflectorMaterial {...maps} resolution={1024} blur={[260, 90]} mixBlur={0.9} mixStrength={1.3} depthScale={0.6} minDepthThreshold={0.4} maxDepthThreshold={1.2} roughness={0.5} metalness={0.05} color="#a8957c" mirror={0.4} />
      ) : (
        <meshStandardMaterial {...maps} color="#a8957c" roughness={0.4} />
      )}
    </mesh>
  )
}

// ---------- side walls ----------

/** A gallery balustrade of gilded balusters between two rails, centred on x, standing at y. */
function Railing({ width, y, z = 0 }: { width: number; y: number; z?: number }) {
  const m = mats()
  const baluster = useMemo(
    () => new THREE.LatheGeometry([[0.02, 0], [0.07, 0.04], [0.035, 0.14], [0.09, 0.3], [0.03, 0.5], [0.06, 0.66], [0.04, 0.72]].map(([r, h]) => new THREE.Vector2(r, h)), 10),
    [],
  )
  const items = useMemo(() => matrices(Array.from({ length: Math.floor(width / 0.24) }, (_, i) => ({ p: [-width / 2 + 0.12 + i * 0.24, y + 0.08, z] as [number, number, number] }))), [width, y, z])
  return (
    <group>
      <Instanced geometry={baluster} material={m.gold} items={items} castShadow={false} />
      <mesh geometry={box(width, 0.09, 0.2)} material={m.gold} position={[0, y + 0.05, z]} />
      <mesh geometry={box(width, 0.12, 0.24)} material={m.gild} position={[0, y + 0.86, z]} />
    </group>
  )
}

/** A gilded picture frame around a w x h rectangle. */
function Frame({ w, h, t = 0.14, position }: { w: number; h: number; t?: number; position: [number, number, number] }) {
  const m = mats()
  const [hGeo, vGeo] = useMemo(() => [box(w + t * 2, t, t), box(t, h, t)], [w, h, t])
  return (
    <group position={position}>
      <mesh geometry={hGeo} material={m.gild} position={[0, h / 2 + t / 2, 0]} />
      <mesh geometry={hGeo} material={m.gild} position={[0, -h / 2 - t / 2, 0]} />
      <mesh geometry={vGeo} material={m.leaf} position={[-w / 2 - t / 2, 0, 0]} />
      <mesh geometry={vGeo} material={m.leaf} position={[w / 2 + t / 2, 0, 0]} />
    </group>
  )
}

/** A tall arched window: sky, lattice, gilded surround. */
function Window({ w, h, position }: { w: number; h: number; position: [number, number, number] }) {
  const m = mats()
  const { pane, moulding } = useMemo(() => {
    const pts = lobed(w / 2, h - w * 0.55, h, 0, 0, 32)
    const s = new THREE.Shape()
    s.moveTo(-w / 2, 0)
    pts.forEach((p) => s.lineTo(p.x, p.y))
    s.lineTo(w / 2, 0)
    s.closePath()
    const pane = new THREE.ShapeGeometry(s)
    const uv = pane.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + w / 2) / w, uv.getY(i) / h)
    const full = [new THREE.Vector2(-w / 2, 0), ...pts, new THREE.Vector2(w / 2, 0)]
    return { pane, moulding: mouldingFor(0, full, 0.085) }
  }, [w, h])
  return (
    <group position={position}>
      <mesh geometry={pane} material={m.sky} position={[0, 0, 0.01]} />
      <mesh geometry={pane} material={m.lattice} position={[0, 0, 0.04]} />
      <mesh geometry={moulding} material={m.gold} position={[0, 0, 0.08]} />
      <mesh geometry={box(w + 0.4, 0.14, 0.3)} material={m.gild} position={[0, -0.07, 0.1]} />
    </group>
  )
}

const BAY = 5
/** One five-metre stretch of wall. Local: x along the wall, y up, z into the room. */
function Bay({ index }: { index: number }) {
  const m = mats()
  const g = useMemo(
    () => ({
      back: uvPlane(BAY, TOP, 1),
      dado: uvBox(BAY, 0.9, 0.18, 1.6),
      band: box(BAY, 0.26, 0.24),
      lacquer: box(BAY, 3.9, 0.06),
      panel: new THREE.PlaneGeometry(3.1, 3.3),
      strip: new THREE.PlaneGeometry(0.5, 3.3),
      text: (() => {
        const p = new THREE.PlaneGeometry(BAY, 0.7)
        const uv = p.attributes.uv
        for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.9 + 0.05)
        return p
      })(),
      cornice: box(BAY, 0.3, 0.62),
      upper: new THREE.PlaneGeometry(BAY, TOP - 6.2),
      pilaster: box(0.3, 4.2, 0.16),
      upperPilaster: box(0.24, TOP - 7.4, 0.12),
      medallion: new THREE.CircleGeometry(0.62, 40),
    }),
    [],
  )
  return (
    <group>
      <mesh geometry={g.back} material={M.plaster()} position={[0, TOP / 2, -0.02]} receiveShadow />
      <mesh geometry={g.dado} material={M.darkMarble()} position={[0, 0.45, 0.09]} />
      <mesh geometry={g.band} material={m.gild} position={[0, 1.03, 0.12]} />
      <mesh geometry={g.lacquer} material={index % 2 ? m.blue : m.red} position={[0, 3.1, 0.03]} />
      <mesh geometry={g.panel} material={m.panels[((index % 4) + 4) % 4]} position={[0, 3.05, 0.09]} receiveShadow />
      <Frame w={3.1} h={3.3} position={[0, 3.05, 0.11]} />
      {[-2.02, 2.02].map((x) => (
        <group key={x}>
          <mesh geometry={g.strip} material={m.strip} position={[x, 3.05, 0.08]} />
          <Frame w={0.5} h={3.3} t={0.07} position={[x, 3.05, 0.09]} />
        </group>
      ))}
      <mesh geometry={g.pilaster} material={m.leaf} position={[-BAY / 2, 3.05, 0.08]} />
      <mesh geometry={g.band} material={m.gild} position={[0, 5.15, 0.12]} />
      <mesh geometry={g.text} material={m.inscription} position={[0, 5.63, 0.08]} />
      <mesh geometry={g.cornice} material={m.gild} position={[0, 6.13, 0.2]} castShadow />
      <mesh geometry={g.upper} material={m.ivory} position={[0, 6.2 + (TOP - 6.2) / 2, 0.02]} receiveShadow />
      <Railing width={BAY - 0.3} y={6.28} z={0.36} />
      <Window w={2.3} h={3.8} position={[0, 7.45, 0.03]} />
      <mesh geometry={g.upperPilaster} material={m.gild} position={[-BAY / 2, 7.4 + (TOP - 7.4) / 2, 0.07]} />
      <mesh geometry={g.medallion} material={index % 2 ? m.shamsa : m.shamsa2} position={[0, 11.95, 0.07]} />
      {[-1.85, 1.85].map((x) => (
        <mesh key={x} geometry={g.medallion} material={m.shamsa2} position={[x, 9.6, 0.06]} scale={0.62} />
      ))}
    </group>
  )
}

function SideWalls() {
  const n = Math.round((HALL.end - HALL.back) / BAY)
  return (
    <>
      {([-1, 1] as const).map((side) =>
        Array.from({ length: n }, (_, i) => (
          <group key={`${side}:${i}`} position={[side * W, 0, HALL.back + BAY * (i + 0.5)]} rotation={[0, (-side * Math.PI) / 2, 0]}>
            <Bay index={i} />
          </group>
        )),
      )}
    </>
  )
}

/** The wall behind the throne: the same tiled, gilded bays as the side walls. */
function BackWall() {
  const w = (W * 2) / 5
  return (
    <group position={[0, 0, HALL.back]}>
      {[-2, -1, 0, 1, 2].map((i) => (
        <group key={i} position={[i * w, 0, 0]} scale={[w / BAY, 1, 1]}>
          <Bay index={i + 3} />
        </group>
      ))}
    </group>
  )
}

// ---------- the colonnaded sofa ----------

const BAYS = [-11.2, -5.6, 0, 5.6, 11.2]
const SPRING = 4.7
const APEX = 6.5

function Colonnade() {
  const m = mats()
  const geo = useMemo(() => {
    const arches = BAYS.map((x) => ({ x, pts: lobed(2.66, SPRING, x === 0 ? APEX + 0.25 : APEX) }))
    return {
      wall: spandrel(W * 2, SPRING, 7.5, arches),
      mouldings: arches.map((a) => mouldingFor(a.x, a.pts, 0.085)),
      shaft: new THREE.CylinderGeometry(0.17, 0.2, SPRING - 1.1, 24),
      plinth: box(0.5, 0.62, 0.5),
      ring: new THREE.CylinderGeometry(0.24, 0.24, 0.1, 24),
      capital: new THREE.CylinderGeometry(0.36, 0.19, 0.46, 8),
      finial: new THREE.LatheGeometry([[0, 0], [0.16, 0.02], [0.08, 0.16], [0.2, 0.34], [0.05, 0.52], [0.09, 0.62], [0, 0.8]].map(([r, h]) => new THREE.Vector2(r, h)), 12),
      // the wall slab's UVs are in metres
    }
  }, [])
  const xs = [-13.75, -8.4, -2.8, 2.8, 8.4, 13.75]
  const spandrelMat = useMemo(() => {
    const mat = m.ivory.clone()
    mat.map = arabesque(IVORY, 8, 0.36, 0.36)
    return mat
  }, [m])
  return (
    <group position={[0, 0, HALL.front]}>
      {xs.map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh geometry={geo.plinth} material={m.column} position={[0, 0.81, 0]} castShadow />
          <mesh geometry={geo.ring} material={m.gold} position={[0, 1.15, 0]} />
          <mesh geometry={geo.shaft} material={m.column} position={[0, 1.1 + (SPRING - 1.1) / 2, 0]} castShadow />
          <mesh geometry={geo.ring} material={m.gold} position={[0, SPRING - 0.45, 0]} />
          <mesh geometry={geo.capital} material={m.gold} position={[0, SPRING - 0.2, 0]} />
          <mesh geometry={geo.finial} material={m.gold} position={[0, SPRING + 0.75, -0.3]} />
        </group>
      ))}
      <mesh geometry={geo.wall} material={spandrelMat} position={[0, 0, -0.17]} castShadow receiveShadow />
      {geo.mouldings.map((t, i) => (
        <mesh key={i} geometry={t} material={m.gold} position={[0, 0, -0.2]} />
      ))}
      <mesh geometry={box(W * 2, 0.45, 0.75)} material={m.gildLong} position={[0, 7.7, -0.05]} />
      <Railing width={W * 2} y={7.95} z={-0.3} />
      {/* the Sultan's cypher over the middle arch */}
      <group position={[0, 7.12, -0.3]} rotation={[0, Math.PI, 0]}>
        <mesh material={m.tughra}>
          <planeGeometry args={[1.25, 0.94]} />
        </mesh>
        <Frame w={1.25} h={0.94} t={0.08} position={[0, 0, 0.02]} />
      </group>
      {/* low balustrades close the outer bays */}
      {[-11.2, 11.2].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <Railing width={5} y={0.5} />
        </group>
      ))}
    </group>
  )
}

/** The raised room seen through the arches: red divans under two tiers of windows. */
function Sofa() {
  const m = mats()
  const depth = HALL.end - HALL.front
  const platform = useMemo(() => uvBox(W * 2, HALL.daisTop, depth, 2), [depth])
  const rug = art('carpet_lotto', 3, 1)
  return (
    <group>
      <mesh geometry={platform} material={M.marble()} position={[0, HALL.daisTop / 2, HALL.front + depth / 2]} receiveShadow />
      <mesh geometry={box(W * 2, 0.08, 0.1)} material={m.gold} position={[0, HALL.daisTop, HALL.front - 0.03]} />
      <mesh position={[0, HALL.daisTop + 0.01, HALL.front + 5.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[24, 8]} />
        <meshStandardMaterial map={rug} roughness={0.95} />
      </mesh>
      <group position={[0, 0, HALL.end]} rotation={[0, Math.PI, 0]}>
        <mesh material={m.field} position={[0, 2.6, 0]}>
          <planeGeometry args={[W * 2, 5.2]} />
        </mesh>
        <mesh material={m.ivoryWide} position={[0, 5 + (TOP - 5) / 2, -0.01]}>
          <planeGeometry args={[W * 2, TOP - 5]} />
        </mesh>
        <mesh geometry={box(W * 2, 0.3, 0.4)} material={m.gildLong} position={[0, 5.15, 0.1]} />
        {[-11.2, -5.6, 0, 5.6, 11.2].map((x) => (
          <group key={x}>
            <Window w={2.8} h={3.3} position={[x, 1.6, 0.06]} />
            <Window w={2.1} h={3.4} position={[x, 5.7, 0.06]} />
            <mesh material={m.shamsa} position={[x, 10.6, 0.05]}>
              <circleGeometry args={[1, 48]} />
            </mesh>
          </group>
        ))}
        {[-8.4, -2.8, 2.8, 8.4].map((x, i) => (
          <group key={x} position={[x, 3, 0.07]}>
            <mesh material={m.panels[i]}>
              <planeGeometry args={[1.7, 3]} />
            </mesh>
            <Frame w={1.7} h={3} t={0.1} position={[0, 0, 0.02]} />
          </group>
        ))}
        {/* divans */}
        <RoundedBox args={[W * 2 - 1, 0.45, 1.3]} radius={0.12} position={[0, 0.72, 0.75]} material={m.sofa} />
        <RoundedBox args={[W * 2 - 1, 0.6, 0.35]} radius={0.14} position={[0, 1.2, 0.25]} material={m.sofa} />
        {Array.from({ length: 14 }, (_, i) => (
          <RoundedBox key={i} args={[0.75, 0.55, 0.24]} radius={0.11} position={[-12.4 + i * 1.9, 1.2, 0.56]} rotation={[-0.2, 0, 0]} material={i % 2 ? m.cushion : m.sofa} />
        ))}
      </group>
    </group>
  )
}

// ---------- vaults, great arches and the dome ----------

/** A great painted arch spanning the hall, like a proscenium. */
function GreatArch({ z }: { z: number }) {
  const m = mats()
  const geo = useMemo(() => {
    const pts = lobed(W - 1.1, 7.6, 12.7, 0, 0, 80)
    const full = [new THREE.Vector2(-W + 1.1, 6.2), ...pts, new THREE.Vector2(W - 1.1, 6.2)]
    return {
      wall: spandrel(W * 2, 6.2, TOP, [{ x: 0, pts: full }], 0.7),
      inner: mouldingFor(0, pts, 0.2),
      outer: mouldingFor(0, pts.map((p) => new THREE.Vector2(p.x * 1.05, p.y + 0.42)).filter((p) => p.y < TOP - 0.15), 0.08),
      pier: box(1.1, 6.2, 0.7),
    }
  }, [])
  return (
    <group position={[0, 0, z]}>
      <mesh geometry={geo.wall} material={m.crimson} position={[0, 0, -0.35]} castShadow />
      {[-0.4, 0.4].map((dz) => (
        <group key={dz}>
          <mesh geometry={geo.inner} material={m.gold} position={[0, 0, dz]} />
          <mesh geometry={geo.outer} material={m.gold} position={[0, 0, dz]} />
        </group>
      ))}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (W - 0.55), 0, 0]}>
          <mesh geometry={geo.pier} material={m.ivory} position={[0, 3.1, 0]} castShadow />
          <mesh geometry={box(1.35, 0.35, 0.95)} material={m.gild} position={[0, 6.2, 0]} />
          <mesh geometry={box(1.3, 0.9, 0.9)} material={M.darkMarble()} position={[0, 0.45, 0]} />
        </group>
      ))}
    </group>
  )
}

function Ceiling() {
  const m = mats()
  const { cx, cz, r, spring } = HALL.dome
  const [script, setScript] = useState<THREE.Texture | null>(null)
  useEffect(() => void calligraphyBand(6).then(setScript), [])
  const len = HALL.end - HALL.back
  const flat = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(-W + 1.7, HALL.back)
    s.lineTo(W - 1.7, HALL.back)
    s.lineTo(W - 1.7, HALL.end)
    s.lineTo(-W + 1.7, HALL.end)
    s.closePath()
    const hole = new THREE.Path()
    hole.absarc(cx, cz, r, 0, Math.PI * 2, true)
    s.holes.push(hole)
    return new THREE.ShapeGeometry(s, 64).rotateX(Math.PI / 2)
  }, [cx, cz, r])
  // a curved cove carries the walls up into the ceiling
  const cove = useMemo(() => new THREE.CylinderGeometry(1.7, 1.7, len, 20, 1, true, 0, Math.PI / 2), [len])
  const windows = useMemo(
    () =>
      Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2
        return { a, p: [cx + Math.sin(a) * (r - 0.06), spring + 0.95, cz + Math.cos(a) * (r - 0.06)] as [number, number, number] }
      }),
    [cx, cz, r, spring],
  )
  const midz = (HALL.end + HALL.back) / 2
  return (
    <group>
      <mesh geometry={flat} material={m.ceilingShape} position={[0, TOP, 0]} />
      {/* cove: quarter cylinders along both long walls */}
      <mesh geometry={cove} material={m.cove} position={[W - 1.7, TOP - 1.7, midz]} rotation={[-Math.PI / 2, 0, 0]} />
      <group position={[-W + 1.7, TOP - 1.7, midz]} scale={[-1, 1, 1]}>
        <mesh geometry={cove} material={m.cove} rotation={[-Math.PI / 2, 0, 0]} />
      </group>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh geometry={box(0.3, 0.3, len)} material={m.gildLong} position={[s * (W - 0.1), TOP - 1.75, midz]} />
          <mesh geometry={box(0.3, 0.14, len)} material={m.gold} position={[s * (W - 1.7), TOP - 0.05, midz]} />
        </group>
      ))}
      {/* medallions on the flat ceiling */}
      {[-9.4, 9.4].flatMap((x) =>
        [0, 8.8, 17.6, 24.2, 33].map((z) => (
          <group key={`${x}:${z}`} position={[x, TOP - 0.03, z]} rotation={[Math.PI / 2, 0, 0]}>
            <mesh material={m.shamsa2}>
              <circleGeometry args={[1.6, 56]} />
            </mesh>
            <mesh material={m.gold}>
              <torusGeometry args={[1.66, 0.08, 8, 56]} />
            </mesh>
          </group>
        )),
      )}
      {/* drum, windows, calligraphy */}
      <mesh material={m.drum} position={[cx, spring + 0.95, cz]}>
        <cylinderGeometry args={[r, r, 1.9, 72, 1, true]} />
      </mesh>
      {script && (
        <mesh position={[cx, spring + 2.3, cz]}>
          <cylinderGeometry args={[r - 0.04, r - 0.04, 0.85, 72, 1, true]} />
          <meshStandardMaterial map={script} side={THREE.BackSide} roughness={0.35} metalness={0.3} emissive="#3a2a10" emissiveMap={script} />
        </mesh>
      )}
      {windows.map((w, i) => (
        <group key={i} position={w.p} rotation={[0, w.a + Math.PI, 0]}>
          <Window w={0.9} h={1.5} position={[0, -0.72, 0]} />
        </group>
      ))}
      {[0.02, 1.9, 2.75].map((y) => (
        <mesh key={y} material={m.gold} position={[cx, spring + y, cz]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[r - 0.05, 0.13, 10, 96]} />
        </mesh>
      ))}
      <mesh material={m.dome} position={[cx, spring + 2.75, cz]} scale={[1, 0.62, 1]}>
        <sphereGeometry args={[r, 72, 32, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {/* sixteen gilded ribs meeting at the crown medallion */}
      {Array.from({ length: 16 }, (_, i) => (
        <mesh key={i} material={m.gold} position={[cx, spring + 2.75, cz]} rotation={[0, (i / 16) * Math.PI * 2, 0]} scale={[1, 0.62, 1]}>
          <torusGeometry args={[r - 0.05, 0.06, 6, 48, Math.PI / 2]} />
        </mesh>
      ))}
      <mesh material={m.shamsa} position={[cx, spring + 2.75 + r * 0.62 * 0.93, cz]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[3, 72]} />
      </mesh>
    </group>
  )
}

const SKY_DAY = new THREE.Color('#8fb4e6')
const SKY_NIGHT = new THREE.Color('#101a3a')

export function Hall() {
  // the windows show the hour
  useFrame(() => void mats().sky.color.lerpColors(SKY_DAY, SKY_NIGHT, env.night))
  return (
    <group>
      <Floor />
      <Bake>
        <SideWalls />
        <BackWall />
        <Colonnade />
        <Sofa />
        <GreatArch z={3.4} />
        <GreatArch z={22.4} />
      </Bake>
      <Ceiling />
    </group>
  )
}
