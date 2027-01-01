import * as THREE from 'three'
import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { wide } from '../fov'
import { useCourt } from '../store'
import { moveEscort } from '../escort'
import { DOORS, floorHeight, player, goThroughDoor, walkable } from '../walk'

const EYE_STANDING = 1.68
const MOVE = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift']

/** On your feet: WASD or arrows to walk, drag to look around. */
export function WalkCamera() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const dom = useThree((s) => s.gl.domElement)
  const dir = useMemo(() => new THREE.Vector3(), [])

  useEffect(() => {
    let drag: { id: number; x: number; y: number } | null = null
    const down = (e: PointerEvent) => (drag ??= { id: e.pointerId, x: e.clientX, y: e.clientY })
    const up = (e: PointerEvent) => drag?.id === e.pointerId && (drag = null)
    const move = (e: PointerEvent) => {
      if (drag?.id !== e.pointerId) return
      player.yaw += (e.clientX - drag.x) * 0.004
      player.pitch = THREE.MathUtils.clamp(player.pitch + (e.clientY - drag.y) * 0.003, -0.8, 1.2)
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
    }
    const keydown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.metaKey || e.ctrlKey) return
      const k = e.key.toLowerCase()
      if (MOVE.includes(k)) {
        player.keys.add(k)
        e.preventDefault()
      }
      if (k === 'e') {
        // not to be written into the guard's question
        e.preventDefault()
        goThroughDoor()
      }
    }
    const keyup = (e: KeyboardEvent) => player.keys.delete(e.key.toLowerCase())
    const blur = () => player.keys.clear()
    dom.addEventListener('pointerdown', down)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    window.addEventListener('pointermove', move)
    window.addEventListener('keydown', keydown)
    window.addEventListener('keyup', keyup)
    window.addEventListener('blur', blur)
    return () => {
      player.keys.clear()
      player.stick = { x: 0, y: 0 }
      window.removeEventListener('pointercancel', up)
      dom.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('keydown', keydown)
      window.removeEventListener('keyup', keyup)
      window.removeEventListener('blur', blur)
    }
  }, [dom])

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const s = useCourt.getState()
    const has = (a: string, b: string) => (player.keys.has(a) || player.keys.has(b) ? 1 : 0)
    const forward = has('w', 'arrowup') - has('s', 'arrowdown') + player.stick.y
    const strafe = has('d', 'arrowright') - has('a', 'arrowleft') + player.stick.x
    let moving = false
    if (forward || strafe) {
      const speed = (player.keys.has('shift') ? 6 : 3) * dt * Math.min(1, 1 / Math.hypot(forward, strafe))
      const dx = (Math.sin(player.yaw) * forward - Math.cos(player.yaw) * strafe) * speed
      const dz = (Math.cos(player.yaw) * forward + Math.sin(player.yaw) * strafe) * speed
      // slide along whatever is in the way
      if (walkable(s.area, player.x + dx, player.z)) player.x += dx
      if (walkable(s.area, player.x, player.z + dz)) player.z += dz
      moving = true
    }
    moveEscort(dt)
    const bob = moving ? Math.sin(clock.elapsedTime * 8.5) * 0.025 : 0
    const y = EYE_STANDING + floorHeight(s.area, player.x, player.z) + bob
    camera.position.set(player.x, THREE.MathUtils.lerp(camera.position.y, y, 1 - Math.exp(-12 * dt)), player.z)
    dir.set(Math.sin(player.yaw) * Math.cos(player.pitch), Math.sin(player.pitch), Math.cos(player.yaw) * Math.cos(player.pitch))
    camera.lookAt(dir.add(camera.position))
    camera.fov += (wide(62, camera.aspect) - camera.fov) * (1 - Math.exp(-5 * dt))
    camera.updateProjectionMatrix()
    const near = DOORS.find((d) => d.area === s.area && Math.hypot(d.x - player.x, d.z - player.z) < 2.4)?.to ?? null
    if (near !== s.door) s.set({ door: near })
  })
  return null
}
