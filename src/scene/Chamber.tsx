import * as THREE from 'three'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { letters, t, useLang } from '../lang'
import { useCourt } from '../store'
import type { Subject } from '../types'
import { behead, loadSubjects } from '../command'
import { BLOCK, BLOCK_TOP, CHAMBER as C } from '../data/chamber'
import { M } from './materials'
import { pbr } from './textures'
import { uvPlane } from './geom'
import { Instanced } from './Instanced'
import { Bake } from './Bake'
import { Door } from './Door'

// The Cellat's chamber under the palace: rough stone, a low vault, fire, iron, the block,
// and on the far wall the parchments of every idea that ended here.

const R = C.halfWidth
const SPRING = 2.3
const RISE = 0.5
const LENGTH = C.front - C.back
const MID = (C.front + C.back) / 2
const RIBS = [-3.7, 0.4, 4.6, 8.7]

const flameGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
/** One flame: noise rising through a teardrop, on a card that turns to the eye. */
const flameMat = (seed: number) =>
  new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, seed: { value: seed } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv;
      vec4 o = modelMatrix * vec4(0.,0.,0.,1.);
      vec3 toEye = cameraPosition - o.xyz; toEye.y = 0.; toEye = normalize(toEye);
      vec3 side = vec3(toEye.z, 0., -toEye.x);
      float w = length(modelMatrix[0].xyz), h = length(modelMatrix[1].xyz);
      gl_Position = projectionMatrix * viewMatrix * vec4(o.xyz + side * position.x * w + vec3(0.,1.,0.) * position.y * h, 1.); }`,
    fragmentShader: `varying vec2 vUv; uniform float t, seed;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ return n(p)*.55 + n(p*2.1)*.29 + n(p*4.3)*.16; }
      void main(){
        vec2 p = vec2(vUv.x*2.-1., vUv.y);
        float f = fbm(vec2(p.x*2.2 + seed*9., p.y*2.6 - t*2.4 + seed*5.));
        p.x += (f-.5) * 1.25 * p.y;
        float body = mix(.62, .02, pow(p.y, .8)) * smoothstep(-.02, .16, p.y);
        float d = 1. - abs(p.x) / max(body, .001);
        float a = smoothstep(0., .75, d + (f-.55)*1.1*p.y) * smoothstep(1., .55, p.y);
        vec3 c = mix(vec3(1.,.16,.02), vec3(1.,.5,.1), smoothstep(.1,.55,a));
        c = mix(c, vec3(1.,.86,.5), smoothstep(.6,1.,a) * (1.-p.y*.7));
        gl_FragColor = vec4(c * 1.7, a * .9);
      }`,
  })

/** A fire and the light it throws, never quite still. */
function Fire({ at, size, light, seed, tongues = 1 }: { at: [number, number, number]; size: number; light: number; seed: number; tongues?: number }) {
  const l = useRef<THREE.PointLight>(null!)
  const mats = useMemo(() => Array.from({ length: tongues }, (_, i) => flameMat(seed + i * 0.37)), [seed, tongues])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + seed * 7
    const n = Math.sin(t * 9) * 0.5 + Math.sin(t * 14.3 + 1) * 0.3 + Math.sin(t * 23.7) * 0.2
    mats.forEach((m) => (m.uniforms.t.value = t))
    l.current.intensity = light * (1 + n * 0.16)
    l.current.position.x = Math.sin(t * 5.3) * 0.03
  })
  return (
    <group position={at}>
      {mats.map((m, i) => (
        <mesh
          key={i}
          geometry={flameGeo}
          material={m}
          position={tongues > 1 ? [Math.cos(i * 2.1) * size * 0.3, 0, Math.sin(i * 2.1) * size * 0.3] : [0, 0, 0]}
          scale={[size * (1.15 - (i % 3) * 0.12), size * (1.9 - (i % 3) * 0.4), 1]}
        />
      ))}
      <pointLight ref={l} position={[0, size, 0]} color="#ffab66" intensity={light} distance={11} decay={1.5} />
    </group>
  )
}

/** The end grain of the block: rings, cracks and old cuts. */
function endGrain() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  g.fillStyle = '#8f7048'
  g.fillRect(0, 0, 512, 512)
  for (let r = 6; r < 380; r += 6 + ((r * 7) % 5)) {
    g.strokeStyle = `rgba(66,40,18,${0.25 + ((r * 13) % 7) / 18})`
    g.lineWidth = 1 + ((r * 3) % 4) * 0.6
    g.beginPath()
    for (let a = 0; a <= 64; a++) {
      const t = (a / 64) * Math.PI * 2
      const q = r * (1 + 0.035 * Math.sin(t * 3 + 1) + 0.02 * Math.sin(t * 7))
      g.lineTo(268 + Math.cos(t) * q, 246 + Math.sin(t) * q)
    }
    g.stroke()
  }
  for (let i = 0; i < 26; i++) {
    const [x, y, t, len] = [120 + ((i * 97) % 270), 130 + ((i * 61) % 250), 0.1 + ((i * 29) % 10) * 0.05, 50 + ((i * 41) % 90)]
    g.strokeStyle = i % 3 ? 'rgba(38,20,8,.75)' : 'rgba(196,160,112,.6)'
    g.lineWidth = 2 + (i % 3)
    g.beginPath()
    g.moveTo(x - Math.cos(t) * len * 0.5, y - Math.sin(t) * len * 0.5)
    g.lineTo(x + Math.cos(t) * len * 0.5, y + Math.sin(t) * len * 0.5)
    g.stroke()
  }
  const v = g.createRadialGradient(290, 260, 20, 290, 260, 190)
  v.addColorStop(0, 'rgba(52,8,5,.85)')
  v.addColorStop(0.6, 'rgba(60,12,6,.55)')
  v.addColorStop(1, 'rgba(60,12,6,0)')
  g.fillStyle = v
  g.fillRect(0, 0, 512, 512)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.75 })
}

function Torch({ x, z, seed }: { x: number; z: number; seed: number }) {
  const s = Math.sign(x)
  return (
    <group position={[x, 1.95, z]}>
      <mesh material={M.iron()} position={[0, -0.1, 0]} rotation={[0, 0, s * 0.45]}>
        <cylinderGeometry args={[0.05, 0.025, 0.55, 10]} />
      </mesh>
      <mesh material={M.iron()} position={[s * 0.16, -0.2, 0]}>
        <boxGeometry args={[0.3, 0.04, 0.05]} />
      </mesh>
      <mesh material={M.iron()} position={[-s * 0.12, 0.13, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.075, 0.014, 8, 20]} />
      </mesh>
      <Fire at={[-s * 0.13, 0.14, 0]} size={0.3} light={9} seed={seed} />
    </group>
  )
}

const LINK = new THREE.TorusGeometry(0.035, 0.009, 6, 14).scale(1, 1.45, 1)
/** Hanging chains, all in one draw. */
function Chains({ from }: { from: [number, number, number, number][] }) {
  const items = useMemo(() => {
    const o = new THREE.Object3D()
    return from.flatMap(([x, y, z, n]) =>
      Array.from({ length: n }, (_, i) => {
        o.position.set(x + Math.sin(i * 0.7 + x) * 0.006, y - i * 0.078, z)
        o.rotation.set(0, i % 2 ? Math.PI / 2 : 0.2, 0)
        o.updateMatrix()
        return o.matrix.clone()
      }),
    )
  }, [from])
  return <Instanced geometry={LINK} material={M.iron()} items={items} />
}

/** Straw strewn about the block. */
function Straw() {
  const { geo, mat, items } = useMemo(() => {
    let n = 77
    const rnd = () => ((n = (n * 9301 + 49297) % 233280) / 233280)
    const o = new THREE.Object3D()
    const items = Array.from({ length: 1500 }, () => {
      const a = rnd() * Math.PI * 2
      const d = Math.sqrt(rnd()) * 1.55
      o.position.set(Math.cos(a) * d, 0.012 + rnd() * 0.045, Math.sin(a) * d)
      o.rotation.set((rnd() - 0.5) * 0.35, rnd() * Math.PI, (rnd() - 0.5) * 0.35)
      o.scale.setScalar(0.6 + rnd() * 0.8)
      o.updateMatrix()
      return o.matrix.clone()
    })
    return { geo: new THREE.BoxGeometry(0.2, 0.005, 0.007), mat: new THREE.MeshStandardMaterial({ color: '#a88a4c', roughness: 0.95 }), items }
  }, [])
  return <Instanced geometry={geo} material={mat} items={items} />
}

/** Blades on the wall: a crescent axe or a curved kılıç. */
function Weapon({ kind, x, y, turn }: { kind: 'axe' | 'sword'; x: number; y: number; turn: number }) {
  const blade = useMemo(() => {
    const s = new THREE.Shape()
    if (kind === 'axe') {
      s.moveTo(0, -0.07)
      s.quadraticCurveTo(0.12, -0.1, 0.2, -0.24)
      s.quadraticCurveTo(0.33, 0, 0.2, 0.24)
      s.quadraticCurveTo(0.12, 0.1, 0, 0.07)
    } else {
      s.moveTo(-0.022, 0)
      s.quadraticCurveTo(-0.05, 0.45, 0.14, 0.86)
      s.quadraticCurveTo(0.03, 0.45, 0.026, 0)
    }
    s.closePath()
    return new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.006, bevelSegments: 1, curveSegments: 14 })
  }, [kind])
  return (
    <group position={[x, y, 0.07]} rotation={[0, 0, turn]}>
      <mesh material={STEEL} geometry={blade} position={[0, kind === 'axe' ? 0.45 : 0, 0]} />
      <mesh material={kind === 'axe' ? M.wood() : M.brass()} position={[0, kind === 'axe' ? 0 : -0.09, 0.005]}>
        <cylinderGeometry args={[0.018, 0.02, kind === 'axe' ? 1.25 : 0.17, 10]} />
      </mesh>
      {kind === 'sword' && (
        <mesh material={M.brass()} position={[0, 0, 0.005]}>
          <boxGeometry args={[0.2, 0.025, 0.035]} />
        </mesh>
      )}
    </group>
  )
}
const STEEL = new THREE.MeshStandardMaterial({ color: '#9a9a9e', metalness: 1, roughness: 0.34 })

/** One idea's death warrant, stamped once it is done. */
export function warrant(text: string, stamped = true) {
  const c = document.createElement('canvas')
  c.width = 384
  c.height = 512
  const g = c.getContext('2d')!
  g.fillStyle = '#cdb27c'
  g.fillRect(0, 0, 384, 512)
  const v = g.createRadialGradient(192, 256, 120, 192, 256, 340)
  v.addColorStop(0, 'rgba(0,0,0,0)')
  v.addColorStop(1, 'rgba(60,30,8,.65)')
  g.fillStyle = v
  g.fillRect(0, 0, 384, 512)
  g.fillStyle = '#2a170b'
  g.textAlign = 'center'
  g.font = '600 34px "Cormorant Garamond", Georgia, serif'
  const words = text.split(' ')
  const lines: string[] = ['']
  for (const w of words) {
    const next = `${lines[lines.length - 1]} ${w}`.trim()
    if (g.measureText(next).width > 310) lines.push(w)
    else lines[lines.length - 1] = next
  }
  lines.slice(0, 6).forEach((l, i) => g.fillText(l, 192, 110 + i * 42))
  if (stamped) {
    const mark = t('İNFAZ EDİLDİ', 'EXECUTED')
    const face = (px: number) => `700 ${px}px "Cormorant Garamond", Georgia, serif`
    g.translate(192, 405)
    g.rotate(-0.14)
    g.strokeStyle = g.fillStyle = '#8e1410'
    g.lineWidth = 6
    g.strokeRect(-135, -40, 270, 76)
    g.font = face(42)
    g.font = face(Math.min(42, (42 * 244) / g.measureText(mark).width))
    g.fillText(mark, 0, 13)
  }
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return new THREE.MeshStandardMaterial({ map, roughness: 0.95, side: THREE.DoubleSide })
}

const before = () =>
  t(['Ödeme ekranında hile.', 'Kendiliğinden başlayan sesli video.', 'Clippy II adlı sohbet robotu.'], ['A dark pattern on the paywall.', 'Autoplay with sound.', 'A chatbot named Clippy II.'])
const standing = (s: Subject['status']) =>
  ({ working: t('ÇALIŞIYOR', 'AT WORK'), waiting: t('SİZİ BEKLİYOR', 'WAITS FOR YOU'), done: t('BİTTİ', 'FINISHED'), idle: t('DİNLENİYOR', 'AT REST') })[s]
/** A job that is still alive, for the wall. */
function jobPaper(a: Subject) {
  const mat = warrant('', false)
  const map = mat.map as THREE.CanvasTexture
  const g = (map.image as HTMLCanvasElement).getContext('2d')!
  const face = (px: number, weight = 600) => `${weight} ${px}px "Cormorant Garamond", Georgia, serif`
  const wrap = (text: string, px: number, max: number, y: number, weight?: number) => {
    g.font = face(px, weight)
    const lines = ['']
    for (const w of text.split(/\s+/)) {
      const next = `${lines.at(-1)} ${w}`.trim()
      if (g.measureText(next).width > 320 && lines.at(-1)) lines.push(w)
      else lines[lines.length - 1] = next
    }
    if (lines.length > max) lines[max - 1] += '…'
    lines.slice(0, max).forEach((l, i) => g.fillText(l, 192, y + i * px, 330))
    return y + Math.min(max, lines.length) * px
  }
  g.fillStyle = '#2a170b'
  const y = wrap(a.workspace, 52, 2, 100, 700)
  if (a.title !== a.workspace) wrap(a.title, 34, 3, y + 14)
  g.fillStyle = a.status === 'working' ? '#1f5a34' : '#6b4a22'
  g.font = face(32, 700)
  g.fillText(a.since ?? standing(a.status), 192, 372, 340)
  g.fillStyle = '#8e1410'
  g.fillRect(52, 400, 280, 62)
  g.fillStyle = '#f6e6c4'
  g.font = face(36, 700)
  g.fillText(a.status === 'working' ? t('DURDUR', 'STOP IT') : t('KELLESİNİ AL', 'OFF WITH IT'), 192, 443)
  map.needsUpdate = true
  return mat
}

function Paper({ mat, at, size = 1, tilt, onCut, label }: { mat: THREE.MeshStandardMaterial; at: [number, number]; size?: number; tilt: number; onCut?: () => void; label?: string }) {
  const root = useRef<THREE.Group>(null!)
  const [hot, setHot] = useState(false)
  useEffect(() => () => mat.map?.dispose(), [mat])
  useEffect(() => {
    if (!hot) return
    document.body.style.cursor = 'pointer'
    return () => void (document.body.style.cursor = '')
  }, [hot])
  useFrame((_, dt) => {
    const k = 1 - Math.exp(-12 * dt)
    root.current.scale.setScalar(THREE.MathUtils.lerp(root.current.scale.x, size * (hot ? 1.08 : 1), k))
    root.current.position.z = THREE.MathUtils.lerp(root.current.position.z, hot ? 0.14 : 0.04, k)
  })
  return (
    <group ref={root} name={label} position={[at[0], at[1], 0.04]} rotation={[0.04, 0, tilt]} scale={size}>
      <mesh
        material={mat}
        onPointerOver={onCut && (() => setHot(true))}
        onPointerOut={onCut && (() => setHot(false))}
        onClick={
          onCut &&
          ((e) => {
            e.stopPropagation()
            // dragging to look around is not an order
            if (e.delta < 6) onCut()
          })
        }
      >
        <planeGeometry args={[0.84, 1.12]} />
      </mesh>
      <mesh material={M.iron()} position={[0, 0.52, 0.01]}>
        <sphereGeometry args={[0.02, 8, 6]} />
      </mesh>
    </group>
  )
}

const tiltOf = (i: number) => ((i * 37) % 7) * 0.012 - 0.036
const ORDER = { working: 0, waiting: 1, done: 2, idle: 3 }

/** Left: every open job, one click from the axe. Right: what has already ended here. */
function Warrants() {
  const feed = useCourt((s) => s.feed)
  const subjects = useCourt((s) => s.subjects)
  const realm = useCourt((s) => !!s.realm)
  useEffect(() => {
    void loadSubjects()
    const timer = setInterval(() => void loadSubjects(), 6000)
    return () => clearInterval(timer)
  }, [])
  const [inked, setInked] = useState(false)
  useEffect(() => void letters().then(() => setInked(true)), [])
  // painted anew only when something on them has changed
  const key = useLang((s) => s.lang) + inked + JSON.stringify(subjects.map((a) => [a.sessionId, a.workspace, a.title, a.status, a.away, a.since]))
  const jobs = useMemo(() => {
    const open = subjects.filter((a) => !a.away).sort((a, b) => ORDER[a.status] - ORDER[b.status])
    return open.slice(0, 8).map((a) => ({ id: a.sessionId, mat: jobPaper(a) }))
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const texts = useMemo(() => {
    const cut = feed.filter((n) => n.kind === 'execution').map((n) => n.body)
    const gone = subjects.filter((a) => a.away && !cut.some((c) => c.includes(a.workspace))).map((a) => a.name)
    // where the projects are real, so are the dead
    return [...cut, ...gone, ...(realm ? [] : before())].slice(0, 4)
  }, [feed, key, realm]) // eslint-disable-line react-hooks/exhaustive-deps
  const mats = useMemo(() => texts.map((text) => warrant(text)), [texts])
  const cut = (id: string) => {
    const a = useCourt.getState().subjects.find((x) => x.sessionId === id)
    if (a && !a.away) void behead(a)
  }
  return (
    <>
      {jobs.map(({ id, mat }, i) => (
        <Paper key={id} label={`job:${id}`} mat={mat} at={[-2.55 + (i % 4) * 0.98, 2.72 - Math.floor(i / 4) * 1.24]} tilt={tiltOf(i)} onCut={() => cut(id)} />
      ))}
      {mats.map((m, i) => (
        <Paper key={i} mat={m} size={0.74} at={[1.62 + (i % 2) * 0.76, 2.6 - Math.floor(i / 2) * 0.98]} tilt={tiltOf(i + 3)} />
      ))}
    </>
  )
}

export function Chamber() {
  const m = useMemo(() => {
    const wall = new THREE.MeshStandardMaterial({ ...pbr('dungeon_wall', 1, 1), color: '#cfc4b6' })
    const vault = wall.clone()
    vault.side = THREE.BackSide
    const floor = new THREE.MeshStandardMaterial({ ...pbr('dungeon_floor', 1, 1), color: '#8d8278' })
    const log = new THREE.MeshStandardMaterial({ ...pbr('rough_wood', 1, 1), color: '#a88562' })
    const oak = new THREE.MeshStandardMaterial({ ...pbr('rough_wood', 1, 1), color: '#6e5038' })
    const grit = new THREE.MeshStandardMaterial({ color: '#8b8d8c', roughness: 0.95 })
    const embers = new THREE.MeshStandardMaterial({ color: '#3a1006', emissive: '#ff4a10', emissiveIntensity: 1.6, roughness: 1, flatShading: true })
    return { wall, vault, floor, log, oak, grit, end: endGrain(), embers }
  }, [])
  const g = useMemo(() => {
    const scaleUv = (geo: THREE.BufferGeometry, u: number, v: number) => {
      const uv = geo.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v)
      return geo
    }
    const end = new THREE.Shape()
    end.moveTo(-R, 0)
    end.lineTo(R, 0)
    end.lineTo(R, SPRING)
    end.absellipse(0, SPRING, R, R * RISE, 0, Math.PI, false, 0)
    end.closePath()
    const endGeo = scaleUv(new THREE.ShapeGeometry(end, 32), 0.4, 0.4)
    return {
      floor: uvPlane(R * 2, LENGTH, 2.6).rotateX(-Math.PI / 2),
      side: uvPlane(LENGTH, SPRING, 2.5),
      vault: scaleUv(new THREE.CylinderGeometry(R, R, LENGTH, 40, 1, true, Math.PI / 2, Math.PI), 4.4, LENGTH / 2.5),
      end: endGeo,
      rib: scaleUv(new THREE.TorusGeometry(R - 0.02, 0.2, 8, 40, Math.PI), 6, 0.4),
      pier: scaleUv(new THREE.BoxGeometry(0.5, SPRING, 0.55), 0.3, 1),
      log: scaleUv(new THREE.CylinderGeometry(0.34, 0.41, BLOCK_TOP, 32), 1.6, 0.45),
      course: scaleUv(new THREE.BoxGeometry(0.22, 0.17, LENGTH), 5, 0.12),
      ember: new THREE.IcosahedronGeometry(0.07, 0),
    }
  }, [])
  const embers = useMemo(() => {
    const o = new THREE.Object3D()
    return Array.from({ length: 60 }, (_, i) => {
      const a = i * 2.4
      const d = Math.sqrt(i / 60) * 0.36
      o.position.set(Math.cos(a) * d, 0.86 + (0.36 - d) * 0.25, Math.sin(a) * d)
      o.rotation.set(i, i * 2, 0)
      o.scale.setScalar(0.7 + ((i * 13) % 7) / 10)
      o.updateMatrix()
      return o.matrix.clone()
    })
  }, [])
  const [bx, bz] = [BLOCK[0] - C.x, BLOCK[1]]
  return (
    <group position={[C.x, 0, 0]}>
      <mesh geometry={g.floor} material={m.floor} position={[0, 0, MID]} receiveShadow />
      <Bake>
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={g.side} material={m.wall} position={[s * R, SPRING / 2, MID]} rotation={[0, (-s * Math.PI) / 2, 0]} />
        ))}
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={g.course} material={m.wall} position={[s * (R - 0.05), SPRING, MID]} />
        ))}
        <mesh geometry={g.vault} material={m.vault} position={[0, SPRING, MID]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, RISE]} />
        <mesh geometry={g.end} material={m.wall} position={[0, 0, C.back]} />
        <mesh geometry={g.end} material={m.wall} position={[0, 0, C.front]} rotation={[0, Math.PI, 0]} />
        {RIBS.map((z) => (
          <group key={z} position={[0, 0, z]}>
            <mesh geometry={g.rib} material={m.wall} position={[0, SPRING, 0]} scale={[1, RISE, 1]} />
            {[-1, 1].map((s) => (
              <mesh key={s} geometry={g.pier} material={m.wall} position={[s * (R - 0.2), SPRING / 2, 0]} />
            ))}
          </group>
        ))}
      </Bake>
      <Door to="hall" position={[0, 0, C.back + 0.08]} rotation={0} plain />

      {/* the block, its stain and the straw */}
      <group position={[bx, 0, bz]}>
        <mesh geometry={g.log} material={m.log} position={[0, BLOCK_TOP / 2, 0]} castShadow receiveShadow />
        <mesh material={m.end} position={[0, BLOCK_TOP + 0.001, 0]} rotation={[-Math.PI / 2, 0, 0.6]} receiveShadow>
          <circleGeometry args={[0.34, 40]} />
        </mesh>
        {[0.1, 0.44].map((y) => (
          <mesh key={y} material={M.iron()} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.412 - y * 0.13, 0.014, 8, 40]} />
          </mesh>
        ))}
        <Straw />
      </group>

      {/* brazier */}
      <group position={[-2.9, 0, 5.6]}>
        <mesh material={M.iron()} position={[0, 0.78, 0]} castShadow>
          <cylinderGeometry args={[0.46, 0.26, 0.24, 20, 1, false]} />
        </mesh>
        {[0, 1, 2].map((i) => (
          <mesh key={i} material={M.iron()} position={[Math.cos(i * 2.09) * 0.3, 0.34, Math.sin(i * 2.09) * 0.3]} rotation={[Math.sin(i * 2.09) * 0.16, 0, -Math.cos(i * 2.09) * 0.16]}>
            <cylinderGeometry args={[0.022, 0.03, 0.72, 8]} />
          </mesh>
        ))}
        <Instanced geometry={g.ember} material={m.embers} items={embers} />
        <Fire at={[0, 0.9, 0]} size={0.55} light={17} seed={1} tongues={5} />
        {/* irons left in the coals */}
        {[0.5, 1.1, -0.4].map((a) => (
          <mesh key={a} material={M.iron()} position={[Math.cos(a) * 0.45, 1.05, Math.sin(a) * 0.45]} rotation={[Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1]}>
            <cylinderGeometry args={[0.012, 0.012, 0.9, 6]} />
          </mesh>
        ))}
      </group>
      <Torch x={-R + 0.32} z={-1.6} seed={2} />
      <Torch x={R - 0.32} z={-1.6} seed={3} />
      <Torch x={R - 0.32} z={6.6} seed={4} />

      {/* blades along the right-hand wall, on two oak rails */}
      <group position={[R - 0.02, 0, 2.5]} rotation={[0, -Math.PI / 2, 0]}>
        {[1.15, 1.75].map((y) => (
          <mesh key={y} material={m.oak} position={[0, y, 0.03]}>
            <boxGeometry args={[3.3, 0.1, 0.06]} />
          </mesh>
        ))}
        <Weapon kind="axe" x={-1.35} y={1.4} turn={0.05} />
        <Weapon kind="sword" x={-0.75} y={1.15} turn={0.1} />
        <Weapon kind="axe" x={-0.1} y={1.4} turn={-0.05} />
        <Weapon kind="sword" x={0.55} y={1.15} turn={0.02} />
        <Weapon kind="axe" x={1.15} y={1.4} turn={0.08} />
      </group>

      {/* grindstone in its frame */}
      <group position={[-3.4, 0, 1.4]} rotation={[0, 0.5, 0]}>
        <mesh material={m.grit} position={[0, 0.72, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.38, 0.38, 0.12, 32]} />
        </mesh>
        <mesh material={M.iron()} position={[0, 0.72, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.025, 0.025, 0.56, 8]} />
        </mesh>
        {[-0.2, 0.2].flatMap((z) =>
          [-1, 1].map((s) => (
            <mesh key={`${z}${s}`} material={m.oak} position={[s * 0.2, 0.36, z]} rotation={[0, 0, s * 0.5]}>
              <boxGeometry args={[0.07, 0.86, 0.06]} />
            </mesh>
          )),
        )}
      </group>
      <Chains from={[[-1.9, 4.1, 1.8, 24], [-1.5, 4.2, 2.1, 17], [2.3, 4.0, 7.6, 22], [2.6, 3.9, 7.4, 15], [-R + 0.12, 2.0, 3.4, 9], [-R + 0.12, 2.0, 4.0, 9]]} />
      {[3.4, 4.0].map((z) => (
        <mesh key={z} material={M.iron()} position={[-R + 0.12, 1.24, z]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.065, 0.014, 8, 20]} />
        </mesh>
      ))}

      <group position={[0, 0, C.front - 0.02]} rotation={[0, Math.PI, 0]}>
        <Warrants />
        {/* a candle's worth of light to read them by */}
        <pointLight position={[0, 1.6, 1.5]} color="#ffc890" intensity={3.2} distance={4.5} decay={1.6} />
      </group>

      {/* cold daylight through a high grating, so the smoke-dark room has a second colour */}
      <spotLight position={[1.4, 4.35, -2.6]} target-position={[bx, 0, bz]} color="#8fb0e0" intensity={26} angle={0.4} penumbra={0.9} distance={12} decay={1.4} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0008} />
    </group>
  )
}
