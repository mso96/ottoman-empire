import * as THREE from 'three'
import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { useAnimations, useGLTF } from '@react-three/drei'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { AGENTS, AGENT_BY_ID } from '../data/agents'
import type { Anim, ModelRef } from '../types'
import { SLOWMO, home, motion, step } from '../motion'
import { floorHeight } from '../walk'
import { outOfSight } from '../escort'
import { inChamber } from '../data/chamber'
import { asset } from '../env'
import { modelExists, modelUrl } from '../models'
import { useCourt } from '../store'
import { summon } from '../controller'
import { placeTag, tops } from '../tags'
import { GUARDS } from '../data/hall'
import { Bake } from './Bake'
import { radial } from './textures'
import { M } from './materials'
import { art } from './art'

// Each courtier is either their rigged model (if /models/<id>.glb exists) or, until then,
// a quiet pool of light where they stand. Nothing is drawn in code to look like a person.

function useCourtierModel(id: string): string | null | undefined {
  const own = modelUrl(id, AGENT_BY_ID[id]?.model?.url)
  const [url, setUrl] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    let alive = true
    void (async () => {
      if (await modelExists(own)) return alive && setUrl(own)
      if (await modelExists('/models/courtier.glb')) return alive && setUrl('/models/courtier.glb')
      if (alive) setUrl(null)
    })()
    return () => {
      alive = false
    }
  }, [own])
  return url
}

const POOL_TEX = radial('rgba(255,210,140,1)')
const poolGeo = new THREE.PlaneGeometry(1.6, 1.6).rotateX(-Math.PI / 2)
// what a click finds them by: never drawn, a click does not mind
const HIT = new THREE.MeshBasicMaterial()
const hitGeo = new THREE.CylinderGeometry(0.5, 0.5, 1.95, 10).translate(0, 0.975, 0)

function Courtier({ id }: { id: string }) {
  const url = useCourtierModel(id)
  const root = useRef<THREE.Group>(null!)
  const pool = useRef<THREE.Mesh>(null!)
  const poolMat = useMemo(
    () => new THREE.MeshBasicMaterial({ map: POOL_TEX, color: id === 'cellat' ? '#ff5a3c' : '#ffcf8a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.2 }),
    [id],
  )
  const hover = useCourt((s) => s.hoverId === id)
  const speaking = useCourt((s) => s.caption?.agentId === id)
  const status = useCourt((s) => s.agents[id]?.status)
  const hasNews = useCourt((s) => s.news.includes(id))
  const present = useCourt((s) => !s.dispersed || id === 'katip')
  const set = useCourt((s) => s.set)
  const animRef = useRef<Anim>('idle')
  const pose = AGENT_BY_ID[id].pose

  useFrame(({ clock, camera, size }, dt) => {
    const m = motion(id)
    // on foot with the Sultan the escort moves them, otherwise they walk to where they were sent
    const led = m.pace !== undefined
    const walking = led ? m.pace! > 0.25 : step(m, Math.min(dt, 0.5))
    root.current.position.copy(m.pos)
    if (!inChamber(m.pos.x)) root.current.position.y = floorHeight(useCourt.getState().area === 'cellat' ? 'hall' : useCourt.getState().area, m.pos.x, m.pos.z)
    root.current.rotation.y = m.rotY
    const now = performance.now() / 1000
    if (m.action && now < m.actionUntil) animRef.current = m.action
    else {
      m.action = null
      animRef.current = walking ? 'walk' : speaking || m.mouth > 0 ? 'talk' : led ? 'idle' : pose === 'kneel' && m.pos.distanceTo(home(id)) < 0.3 ? 'kneel' : status === 'working' ? 'work' : 'idle'
    }
    // the light pool tells you who's there and who wants your attention
    const t = clock.elapsedTime
    let o = url ? 0.12 : 0.28
    if (hasNews || status === 'waiting') o += 0.22 + Math.sin(t * 2.4) * 0.12
    if (hover) o += 0.35
    if (speaking) o += 0.45 + Math.sin(t * 6) * 0.05
    if (!present) o = 0
    poolMat.opacity += (o - poolMat.opacity) * (1 - Math.exp(-6 * dt))
    root.current.visible = (poolMat.opacity > 0.01 || !!url) && !outOfSight(id)
    placeTag(id, root.current.position, camera, size, present && root.current.visible && inChamber(m.pos.x) === (useCourt.getState().area === 'cellat'))
  })

  return (
    <group ref={root}>
      <mesh ref={pool} geometry={poolGeo} material={poolMat} position={[0, 0.03, 0]} renderOrder={2} />
      {url && present && (
        <ModelBoundary>
          <Suspense fallback={null}>
            <RiggedCourtier url={url} model={AGENT_BY_ID[id].model} id={id} animRef={animRef} />
          </Suspense>
        </ModelBoundary>
      )}
      <mesh
        geometry={hitGeo}
        material={HIT}
        visible={false}
        onPointerOver={(e) => {
          e.stopPropagation()
          set({ hoverId: id })
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          set({ hoverId: null })
          document.body.style.cursor = ''
        }}
        onClick={(e) => {
          e.stopPropagation()
          void summon(id)
        }}
      />
    </group>
  )
}

// ---------- rigged model ----------

const CLIP_GUESS: Record<Anim, RegExp> = {
  idle: /idle|stand|breath/i,
  walk: /walk/i,
  talk: /talk|speak|convers|explain/i,
  bow: /bow|greet|salute/i,
  kneel: /kneel|sit/i,
  execute: /attack|swing|slash|chop|execut/i,
  work: /writ|typ|work|count|idle/i,
}
const MOUTH_KEYS = ['jawOpen', 'mouthOpen', 'viseme_aa', 'viseme_O', 'A', 'aa', 'MouthOpen']
/** What throws a shadow worth drawing: the body and its clothes, not the lashes and the teeth. */
const THROWS = /Robe|Skin|Muslin|Trim|Trousers/
const BLINK_KEYS = ['eyeBlinkLeft', 'eyeBlinkRight', 'eyesClosed', 'blink', 'Blink']

/** The petition in their hand: a rolled paper with a red ribbon and seal. */
function makeArz() {
  const g = new THREE.Group()
  const paper = new THREE.MeshStandardMaterial({ color: '#efe0b8', roughness: 0.85 })
  const red = new THREE.MeshStandardMaterial({ color: '#9c1f1c', roughness: 0.45 })
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.3, 20), paper)
  const flap = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.3, 20, 1, true, 0, 2.2), paper)
  const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.0255, 0.0255, 0.022, 20), red)
  ribbon.position.y = 0.07
  const wax = new THREE.Mesh(new THREE.SphereGeometry(0.016, 14, 10).scale(1, 1, 0.5), red)
  wax.position.set(0, 0.07, 0.027)
  g.add(roll, flap, ribbon, wax)
  g.traverse((o) => (o.castShadow = true))
  return g
}

function RiggedCourtier({ url, model, id, animRef }: { url: string; model?: ModelRef; id: string; animRef: React.MutableRefObject<Anim> }) {
  const gltf = useGLTF(url)
  const { scene, scale, faces } = useMemo(() => {
    const s = cloneSkinned(gltf.scene)
    const faces: { mesh: THREE.Mesh; mouth: number[]; blink: number[] }[] = []
    let bones: THREE.Skeleton | undefined
    s.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      // a copy comes with a skeleton for every part of the figure, each worked out anew for every frame: one is enough
      const part = o as THREE.SkinnedMesh
      if (part.isSkinnedMesh) {
        bones ??= part.skeleton
        if (part.skeleton !== bones && part.skeleton.bones.every((b, i) => b === bones!.bones[i])) part.bind(bones, part.bindMatrix)
      }
      mesh.castShadow = !id.startsWith('extra:') && THROWS.test((mesh.material as THREE.Material).name) // the door guards stand in the walls' shade
      mesh.receiveShadow = true
      if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
        const dict = mesh.morphTargetDictionary
        const mouth = MOUTH_KEYS.filter((k) => k in dict).map((k) => dict[k])
        const blink = BLINK_KEYS.filter((k) => k in dict).map((k) => dict[k])
        if (mouth.length || blink.length) faces.push({ mesh, mouth, blink })
      }
    })
    // normalise to ~1.78 m unless the agent says otherwise
    const box = new THREE.Box3().setFromObject(s)
    const h = box.max.y - box.min.y
    const scale = model?.scale ?? (h > 0.1 ? 1.78 / h : 1)
    tops.set(id, box.max.y * scale)
    return { scene: s, scale, faces }
  }, [gltf.scene, model?.scale])
  const petitioner = useCourt((s) => s.petition?.agentId === id || s.order?.answers?.agentId === id)
  useEffect(() => {
    const hand = scene.getObjectByName('mixamorigLeftHand')
    if (!petitioner || !hand) return
    const arz = makeArz()
    scene.updateWorldMatrix(true, true)
    const s = hand.getWorldScale(new THREE.Vector3()).x || 1
    arz.scale.setScalar(1 / s)
    arz.position.set(0, 0.085 / s, 0.03 / s)
    arz.rotation.z = Math.PI / 2
    hand.add(arz)
    return () => void arz.removeFromParent()
  }, [petitioner, scene])
  const group = useRef<THREE.Group>(null!)
  const { actions, names, mixer } = useAnimations(gltf.animations, group)
  const current = useRef<string | null>(null)
  const blinkAt = useRef(0)

  const clipFor = (a: Anim) => {
    const named = model?.clips?.[a]
    if (named && actions[named]) return named
    return names.find((n) => CLIP_GUESS[a].test(n)) ?? names.find((n) => CLIP_GUESS.idle.test(n)) ?? names[0]
  }

  useFrame(({ clock }) => {
    const clip = clipFor(animRef.current)
    if (clip && clip !== current.current && actions[clip]) {
      const next = actions[clip]!
      const prev = current.current ? actions[current.current] : null
      next.reset().fadeIn(0.35).play()
      // people standing about should not breathe in step
      if (animRef.current === 'idle') next.time = Math.random() * next.getClip().duration
      if (animRef.current === 'bow' || animRef.current === 'execute') next.setLoop(THREE.LoopOnce, 1).clampWhenFinished = true
      prev?.fadeOut(0.35)
      current.current = clip
    }
    // steps keep up with the ground
    const pace = motion(id).pace
    if (clip && animRef.current === 'walk' && actions[clip]) actions[clip]!.timeScale = pace === undefined ? 1 : THREE.MathUtils.clamp(pace / 1.25, 0.6, 2.4)
    mixer.timeScale = id === 'cellat' && useCourt.getState().slowmo ? SLOWMO : 1
    // lip-sync and blinking on whatever face shapes the model has
    const m = motion(id)
    const t = clock.elapsedTime
    if (t > blinkAt.current + 3 + Math.random() * 3) blinkAt.current = t
    const blink = t - blinkAt.current < 0.12 ? 1 : 0
    for (const f of faces) {
      const inf = f.mesh.morphTargetInfluences!
      for (const i of f.mouth) inf[i] += (m.mouth * 0.7 - inf[i]) * 0.5
      for (const i of f.blink) inf[i] = blink
    }
  })

  return (
    <group ref={group} scale={scale}>
      <primitive object={scene} />
    </group>
  )
}

export class ModelBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(e: unknown) {
    console.warn('A character model failed to load.', e)
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

// ---------- palace life (only when their models exist) ----------

function Extra({ url, path, pause = 0, face, scale }: { url: string; path: [number, number][]; pause?: number; face?: number; scale?: number }) {
  const [ok, setOk] = useState(false)
  useEffect(() => void modelExists(url).then(setOk), [url])
  const id = useMemo(() => `extra:${url}:${path[0].join()}`, [url, path])
  const root = useRef<THREE.Group>(null!)
  const anim = useRef<Anim>('idle')
  const leg = useRef(0)
  const waitUntil = useRef(0)
  const start = useMemo(() => new THREE.Vector3(path[0][0], 0, path[0][1]), [path])
  useFrame((_, dt) => {
    if (!ok) return
    const m = motion(id, start)
    if (face !== undefined) m.face = face
    if (path.length > 1 && !m.target && performance.now() / 1000 > waitUntil.current) {
      leg.current = (leg.current + 1) % path.length
      const [x, z] = path[leg.current]
      m.target = new THREE.Vector3(x, 0, z)
      m.speed = 1.1
      m.onArrive = () => (waitUntil.current = performance.now() / 1000 + pause)
    }
    const walking = step(m, Math.min(dt, 0.5))
    anim.current = walking ? 'walk' : 'idle'
    root.current.position.copy(m.pos)
    root.current.rotation.y = m.rotY
  })
  if (!ok) return null
  return (
    <group ref={root}>
      <ModelBoundary>
        <Suspense fallback={null}>
          <RiggedCourtier url={url} id={id} animRef={anim} model={scale ? { scale } : undefined} />
        </Suspense>
      </ModelBoundary>
    </group>
  )
}

/** Two janissaries at every door of the hall, one in scarlet and one in navy. */
export function Guards() {
  return (
    <>
      {GUARDS.map(([x, z], i) => (
        <Extra key={i} url={asset(`/models/guard${(i % 2) + 1}.glb`)} path={[[x, z]]} face={x > 0 ? -Math.PI / 2 : Math.PI / 2} scale={1} />
      ))}
    </>
  )
}

const SERVANT_PATH: [number, number][] = [
  [10.5, 24.5],
  [6.5, 8],
  [3.2, 2.2],
  [6.5, 8],
]

const placeRug = new THREE.PlaneGeometry(1.05, 1.55).rotateX(-Math.PI / 2)
let place: THREE.MeshStandardMaterial | undefined
const placeMat = () => (place ??= new THREE.MeshStandardMaterial({ map: art('carpet_lotto'), color: '#8d8684', roughness: 0.95 }))
const placeCushion = new THREE.CylinderGeometry(0.42, 0.46, 0.14, 24)

/** Where each courtier belongs: a small rug facing the throne (the Kâtip has a cushion). */
export function Places() {
  return (
    <Bake>
      {AGENTS.map((a) => {
        const rot = Math.atan2(-a.spot[0], -1.35 - a.spot[1])
        return a.id === 'cellat' ? null : a.pose === 'kneel' ? (
          <mesh key={a.id} geometry={placeCushion} material={M.velvet('#5a1f2a')} position={[a.spot[0], 0.07, a.spot[1]]} castShadow receiveShadow />
        ) : (
          <mesh key={a.id} geometry={placeRug} material={placeMat()} position={[a.spot[0], 0.024, a.spot[1]]} rotation={[0, rot, 0]} receiveShadow />
        )
      })}
    </Bake>
  )
}

export function Court() {
  const ready = useCourt((s) => s.ready)
  const area = useCourt((s) => s.area)
  if (!ready) return null
  return (
    <>
      {AGENTS.map((a) => (
        <Courtier key={a.id} id={a.id} />
      ))}
      {area === 'hall' && <Extra url="/models/servant.glb" path={SERVANT_PATH} pause={3} />}
    </>
  )
}
