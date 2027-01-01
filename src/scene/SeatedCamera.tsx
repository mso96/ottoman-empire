import * as THREE from 'three'
import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { wide } from '../fov'
import { useGLTF } from '@react-three/drei'
import { rig } from '../camera'
import { env } from './env'
import { useModelUrl } from '../models'
import { useCourt } from '../store'
import { lead } from '../entrance'

const smooth = (x: number) => x * x * (3 - 2 * x)
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

/** First-person head on the throne: look around with the pointer, within a seated range. */
export function SeatedCamera() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const look = useRef({ yaw: 0, pitch: 0.08 })
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const lastPointer = useRef(new THREE.Vector2())

  useEffect(() => {
    camera.position.copy(rig.eye)
    // ?look=x,y aims the head for screenshots (-1..1 like the pointer)
    const look = new URLSearchParams(location.search).get('look')
    if (look) {
      const [x, y] = look.split(',').map(Number)
      rig.pointer.set(x || 0, y || 0)
    }
    // a finger drags the view along and leaves it there
    let finger: { id: number; x: number; y: number } | null = null
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && (e.target as HTMLElement)?.tagName === 'CANVAS') finger = { id: e.pointerId, x: e.clientX, y: e.clientY }
    }
    const up = (e: PointerEvent) => finger?.id === e.pointerId && (finger = null)
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') {
        if (finger?.id !== e.pointerId) return
        const dx = e.clientX - finger.x
        const dy = e.clientY - finger.y
        if (Math.hypot(dx, dy) > 2) rig.pointerMovedAt = performance.now()
        rig.pointer.x = THREE.MathUtils.clamp(rig.pointer.x - (dx / Math.min(window.innerWidth, 600)) * 1.3, -1, 1)
        rig.pointer.y = THREE.MathUtils.clamp(rig.pointer.y + (dy / window.innerHeight) * 1.6, -1, 1)
        finger = { id: e.pointerId, x: e.clientX, y: e.clientY }
        return
      }
      const x = (e.clientX / window.innerWidth) * 2 - 1
      const y = -((e.clientY / window.innerHeight) * 2 - 1)
      if (Math.abs(x - lastPointer.current.x) + Math.abs(y - lastPointer.current.y) > 0.04) rig.pointerMovedAt = performance.now()
      lastPointer.current.set(x, y)
      rig.pointer.set(x, y)
    }
    const wheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement)?.tagName !== 'CANVAS') return
      rig.zoom = THREE.MathUtils.clamp(rig.zoom + e.deltaY * 0.0008, 0.55, 1.1)
    }
    window.addEventListener('pointerdown', down)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    window.addEventListener('pointermove', move)
    window.addEventListener('wheel', wheel, { passive: true })
    return () => {
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('wheel', wheel)
    }
  }, [camera])

  const walking = useCourt((s) => s.walking)
  useFrame((_, rawDt) => {
    if (walking) return
    if (useCourt.getState().opening) return lead(camera)
    const dt = Math.min(rawDt, 0.1)
    const shot = rig.shot
    if (shot) {
      const t = THREE.MathUtils.clamp((performance.now() / 1000 - shot.start) / shot.duration, 0, 1)
      const k = ease(t)
      camera.position.lerpVectors(shot.from, shot.to, k)
      tmp.lerpVectors(shot.lookFrom, shot.lookTo, k)
      camera.lookAt(tmp)
      if (shot.fov) camera.fov = THREE.MathUtils.lerp(camera.fov, wide(shot.fov, camera.aspect), 1 - Math.exp(-4 * dt))
      camera.updateProjectionMatrix()
      env.focus.copy(tmp)
      return
    }
    // coming back from a walk, sit down at once
    if (camera.position.distanceTo(rig.eye) > 3) camera.position.copy(rig.eye)
    camera.position.lerp(rig.eye, 1 - Math.exp(-6 * dt))

    // where does the Sultan want to look?
    let yaw: number
    let pitch: number
    const px = rig.pointer.x
    const py = rig.pointer.y
    const followFocus = rig.focus && rig.pointerMovedAt < rig.focusSetAt + 400
    if (followFocus && rig.focus) {
      tmp.copy(rig.focus).sub(rig.eye)
      yaw = Math.atan2(tmp.x, tmp.z)
      pitch = Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z))
    } else {
      // dead zone in the middle so the view rests while you read
      yaw = -Math.sign(px) * smooth(THREE.MathUtils.clamp((Math.abs(px) - 0.18) / 0.82, 0, 1)) * rig.yawLimit
      const up = smooth(THREE.MathUtils.clamp((Math.abs(py) - 0.2) / 0.8, 0, 1))
      pitch = py > 0 ? up * rig.pitchUp : -up * rig.pitchDown
      // an upright phone sees plenty of ceiling already
      pitch += camera.aspect < 0.8 ? -0.1 : 0.08
    }
    yaw = THREE.MathUtils.clamp(yaw, -rig.yawLimit, rig.yawLimit)
    pitch = THREE.MathUtils.clamp(pitch, -rig.pitchDown, rig.pitchUp)
    const k = 1 - Math.exp(-(followFocus ? 2.2 : 3.2) * dt)
    look.current.yaw += (yaw - look.current.yaw) * k
    look.current.pitch += (pitch - look.current.pitch) * k
    // a breath of head motion so it never feels like a tripod
    const t = performance.now() / 1000
    const by = Math.sin(t * 0.9) * 0.004
    const { yaw: Y, pitch: P } = look.current
    tmp.set(Math.sin(Y) * Math.cos(P), Math.sin(P) + by, Math.cos(Y) * Math.cos(P)).add(camera.position)
    camera.lookAt(tmp)
    const fov = wide(58 * rig.zoom, camera.aspect)
    camera.fov += (fov - camera.fov) * (1 - Math.exp(-5 * dt))
    camera.updateProjectionMatrix()
    // depth of field: keep whoever we look at sharp
    if (rig.focus && followFocus) env.focus.copy(rig.focus)
    else env.focus.copy(camera.position).addScaledVector(tmp.sub(camera.position).normalize(), 7)
  })

  return walking ? null : <HandsSlot />
}

/** Your own hands, rings and sleeves: drop /models/sultan-hands.glb (camera-space, metres). */
function HandsSlot() {
  const ok = useModelUrl('/models/sultan-hands.glb')
  if (!ok) return null
  return (
    <Suspense fallback={null}>
      <Hands />
    </Suspense>
  )
}

function Hands() {
  const { scene } = useGLTF('/models/sultan-hands.glb')
  const camera = useThree((s) => s.camera)
  const g = useRef<THREE.Group>(null!)
  useFrame(() => {
    // hands rest on the throne arms: keep them in body space (follow position, only part of the head turn)
    g.current.position.copy(camera.position)
    g.current.rotation.set(0, Math.PI, 0)
  })
  return (
    <group ref={g}>
      <primitive object={scene} position={[0, -0.95, 0.35]} />
    </group>
  )
}
