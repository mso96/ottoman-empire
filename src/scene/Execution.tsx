import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { BLOCK, BLOCK_TOP } from '../data/chamber'
import { SLOWMO } from '../motion'
import { asset } from '../env'
import { useCourt } from '../store'
import { pbr, radial } from './textures'
import { warrant } from './Chamber'

// The condemned at the block. He carries the idea's name on the parchment nailed below him; when the axe
// lands his head parts from him, falls off the block and rolls. The model is tools/characters/condemned.py.

const URL = asset('/models/mahkum.glb')
const N = 90
const HEAD_R = 0.105
/** how it comes to rest: on its cheek, the face to the camera */
const LAID = (() => {
  const face = new THREE.Vector3(0.5, 0.16, 0.85).normalize()
  const crown = new THREE.Vector3(0.86, 0.12, -0.5).projectOnPlane(face).normalize()
  // at the block the face looks down (-y) and the crown forward (+z)
  const up = face.clone().negate()
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(up.clone().cross(crown), up, crown))
})()
/** world left of the block is local +x: he is turned to face the door */
const START = { vx: 0.32, vy: 1.7, vz: 1.15 }

export function Execution() {
  const ex = useCourt((s) => s.execution)
  const gltf = useGLTF(URL)
  const { body, head, rest } = useMemo(() => {
    const scene = gltf.scene.clone(true)
    scene.traverse((o) => {
      o.castShadow = o.receiveShadow = true
      o.frustumCulled = false
    })
    const body = scene.getObjectByName('CondemnedBody')!
    const head = scene.getObjectByName('CondemnedHead')!
    return { body, head, rest: head.position.clone() }
  }, [gltf.scene])
  // the cut to the chamber is instant, so its stone has to be on the graphics card before it
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    const maps = (['dungeon_wall', 'dungeon_floor', 'rough_wood'] as const).flatMap((n) => Object.values(pbr(n, 1, 1)))
    const timer = setInterval(() => {
      const i = maps.findIndex((t) => (t.image as HTMLImageElement | undefined)?.width)
      if (i >= 0) gl.initTexture(maps.splice(i, 1)[0])
      if (!maps.length) clearInterval(timer)
    }, 200)
    return () => clearInterval(timer)
  }, [gl])
  const root = useRef<THREE.Group>(null!)
  const pool = useRef<THREE.Mesh>(null!)
  const spot = useRef<THREE.SpotLight>(null!)
  const sim = useRef({ id: '', t: 0, v: new THREE.Vector3(), roll: 0 })
  const placard = useMemo(() => (ex ? warrant(ex.label, false) : null), [ex?.label]) // eslint-disable-line react-hooks/exhaustive-deps
  const blood = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
    const map = radial('rgba(255,255,255,1)')
    return {
      geo,
      vel: new Float32Array(N * 3),
      mat: new THREE.PointsMaterial({ size: 0.07, map, color: '#7a0806', transparent: true, opacity: 0, depthWrite: false }),
      stain: new THREE.MeshStandardMaterial({ color: '#2c0504', roughness: 0.3, map, transparent: true, depthWrite: false }),
    }
  }, [])

  useFrame(({ clock }, rawDt) => {
    // a hard pool of light on the block while it happens
    spot.current.intensity += ((ex ? 60 : 0) - spot.current.intensity) * Math.min(1, rawDt * 3)
    root.current.visible = !!ex
    if (!ex) return
    const s = sim.current
    const pos = blood.geo.attributes.position.array as Float32Array
    if (performance.now() / 1000 < ex.hitAt) {
      // alive: breathing fast, trembling
      const t = clock.elapsedTime
      s.id = ''
      body.position.set(0, 0, 0)
      body.rotation.set(0, 0, Math.sin(t * 31) * 0.0012)
      body.scale.set(1, 1 + Math.sin(t * 7) * 0.007, 1)
      head.position.copy(rest)
      head.position.y += Math.sin(t * 7) * 0.003
      head.rotation.set(0, 0, 0)
      pool.current.scale.setScalar(0.001)
      blood.mat.opacity = 0
      return
    }
    if (s.id !== ex.id) {
      s.id = ex.id
      s.t = s.roll = 0
      s.v.set(START.vx, START.vy, START.vz)
      for (let i = 0; i < N; i++) {
        pos.set([(Math.random() - 0.5) * 0.08, 0.71 + (Math.random() - 0.5) * 0.08, 0.01], i * 3)
        const a = (Math.random() - 0.5) * 1.5
        const q = 0.4 + Math.random() * 1.7
        blood.vel.set([Math.sin(a) * q, 0.3 + Math.random() * 1.9, Math.cos(a) * q], i * 3)
      }
    }
    const dt = Math.min(rawDt, 0.05) * (useCourt.getState().slowmo ? SLOWMO : 1)
    s.t += dt

    // the head: off the block, one dull bounce, then it rolls to a stop
    const p = head.position
    s.v.y -= 9.8 * dt
    p.addScaledVector(s.v, dt)
    const onBlock = Math.hypot(p.x, p.z) < 0.34 && p.y > BLOCK_TOP - 0.05
    const ground = onBlock ? BLOCK_TOP + HEAD_R : HEAD_R
    if (p.y < ground) {
      p.y = ground
      if (s.v.y < -0.8) {
        s.v.y *= -0.28
        s.v.x *= 0.75
        s.v.z *= 0.75
      } else s.v.y = 0
      const drag = Math.max(0, 1 - (0.75 * dt) / Math.max(0.001, Math.hypot(s.v.x, s.v.z)))
      s.v.x *= drag
      s.v.z *= drag
    }
    s.roll += (Math.hypot(s.v.x, s.v.z) / (HEAD_R * 1.25)) * dt
    head.rotation.set(s.roll, 0.35 * Math.min(1, s.t * 1.5), 0)
    head.quaternion.slerp(LAID, THREE.MathUtils.smoothstep(s.t, 0.5, 1.5))

    // the body jolts, then goes slack
    const jolt = Math.exp(-s.t * 9) * Math.sin(s.t * 40) * 0.02
    const slack = THREE.MathUtils.smoothstep(s.t, 0.05, 0.9)
    body.scale.set(1, 1, 1)
    body.position.set(0, -0.025 * slack + jolt, -0.05 * slack)
    body.rotation.set(0, 0, 0.07 * slack)

    for (let i = 0; i < N; i++) {
      const j = i * 3
      if (pos[j + 1] <= 0.012) continue
      blood.vel[j + 1] -= 9.8 * dt
      pos[j] += blood.vel[j] * dt
      pos[j + 1] = Math.max(0.012, pos[j + 1] + blood.vel[j + 1] * dt)
      pos[j + 2] += blood.vel[j + 2] * dt
    }
    blood.geo.attributes.position.needsUpdate = true
    blood.mat.opacity = 0.95
    pool.current.scale.setScalar(0.001 + 0.17 * THREE.MathUtils.smoothstep(s.t, 0.1, 2.4))
  })

  return (
    <>
      <spotLight ref={spot} position={[BLOCK[0] - 0.6, 4.1, BLOCK[1] - 1.2]} target-position={[BLOCK[0], 0.6, BLOCK[1]]} angle={0.42} penumbra={0.7} decay={1.2} distance={9} color="#ffc48a" intensity={0} />
      <group ref={root} position={[BLOCK[0], 0, BLOCK[1]]} rotation={[0, Math.PI, 0]} visible={false}>
        <primitive object={body} />
        <primitive object={head} />
        {placard && (
          <mesh material={placard} position={[0.205, 0.27, 0.35]} rotation={[-0.1, 0.53, 0.05]}>
            <planeGeometry args={[0.27, 0.36]} />
          </mesh>
        )}
        <mesh ref={pool} material={blood.stain} position={[0, BLOCK_TOP + 0.004, 0.09]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2, 2]} />
        </mesh>
        <points geometry={blood.geo} material={blood.mat} frustumCulled={false} />
      </group>
    </>
  )
}
if (useCourt.getState().unlocked) useGLTF.preload(URL)
