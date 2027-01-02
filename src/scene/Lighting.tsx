import * as THREE from 'three'
import { Suspense, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Environment } from '@react-three/drei'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { HALL } from '../data/hall'
import { useCourt } from '../store'
import { dayOfYear, lightFor, sunAt } from './sun'
import { FILES } from '../env'
import { env } from './env'
import { M, lampGlass } from './materials'
import { sound } from '../audio/ambience'

const nowHours = () => {
  const d = new Date()
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600
}

const MOOD_TINT: Record<string, string> = {
  content: '#ffffff',
  wrathful: '#ffb0a0',
  melancholy: '#b8c6ff',
  festive: '#fff0c8',
}

/** the middle of the hall, where the sun's shadow picture is centred: it holds the hall and nothing more */
const MIDDLE = (HALL.back + HALL.end) / 2

// Sun enters through the windows in the right-hand wall (x = -12) and falls across the hall.
function sunDirection(elev: number) {
  const e = THREE.MathUtils.clamp(elev, 0.18, 0.75)
  return new THREE.Vector3(Math.cos(e), Math.sin(e), -0.25).normalize() // points toward the sun
}

const shaftMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
  uniforms: { uStrength: { value: 0.3 }, uTime: { value: 0 }, uColor: { value: new THREE.Color('#ffd7a0') } },
  vertexShader: `varying vec2 vUv; varying vec3 vPos; void main(){ vUv = uv; vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform float uStrength; uniform float uTime; uniform vec3 uColor; varying vec2 vUv; varying vec3 vPos;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
    void main(){
      float edge = smoothstep(0.0,0.3,vUv.x)*smoothstep(1.0,0.7,vUv.x);
      float along = smoothstep(1.0,0.85,vUv.y)*(0.35+0.65*smoothstep(0.0,0.6,vUv.y));
      float dust = 0.65 + 0.35*noise(vec2(vUv.x*6.0, vUv.y*14.0 - uTime*0.15)) ;
      gl_FragColor = vec4(uColor*uStrength*edge*along*dust, 1.0);
    }`,
})

/** Volumetric-looking beams from each right-wall window down to the floor. */
function GodRays() {
  const quality = useCourt((s) => s.quality)
  const groups = useRef<THREE.Mesh[]>([])
  const len = 16
  // beam geometry runs along local +z from the window; lookAt() aims +z
  const geo = useMemo(() => mergeGeometries([0, Math.PI / 2, Math.PI / 4, -Math.PI / 4].map((r) => new THREE.PlaneGeometry(2.0, len).translate(0, -len / 2, 0).rotateX(-Math.PI / 2).rotateZ(r))), [])
  useFrame(({ clock }) => {
    shaftMat.uniforms.uTime.value = clock.elapsedTime
    shaftMat.uniforms.uStrength.value = 0.22 * (1 - env.night)
    const d = env.sunDir
    groups.current.forEach((g) => {
      if (!g) return
      g.visible = env.night < 0.99
      // beam runs from the window along -sunDir
      g.lookAt(g.position.clone().addScaledVector(d, -1))
    })
  })
  if (quality === 'low') return null
  return (
    <>
      {HALL.windowsZ.map((z, i) => (
        <mesh key={z} ref={(g) => void (groups.current[i] = g!)} geometry={geo} material={shaftMat} position={[-HALL.halfWidth + 0.3, 9.6, z]} />
      ))}
    </>
  )
}

export function Lighting() {
  const quality = useCourt((s) => s.quality)
  const override = useCourt((s) => s.timeOverride)
  const mood = useCourt((s) => s.mood)
  const area = useCourt((s) => s.area)
  const indoors = area !== 'hall'
  const sun = useRef<THREE.DirectionalLight>(null!)
  const hemi = useRef<THREE.HemisphereLight>(null!)
  const scene = useThree((s) => s.scene)
  const fog = useMemo(() => new THREE.FogExp2('#2a2a33', 0.006), [])
  useLayoutEffect(() => void (scene.fog = fog), [scene, fog])
  const tint = useMemo(() => new THREE.Color(), [])
  const frame = useRef(0)

  useFrame(() => {
    const hours = override ?? nowHours()
    const s = sunAt(hours, dayOfYear(new Date()))
    const l = lightFor(s.elev)
    env.hours = hours
    env.night = l.night
    const dir = sunDirection(s.elev)
    env.sunDir.copy(dir)
    tint.set(MOOD_TINT[mood] ?? '#ffffff')
    sun.current.position.set(dir.x * 40, dir.y * 40, MIDDLE + dir.z * 40)
    sun.current.target.position.set(0, 0, MIDDLE)
    sun.current.target.updateMatrixWorld()
    sun.current.color.copy(l.sunColor).multiply(tint)
    sun.current.intensity = (indoors ? 0 : 3.2) * (1 - l.night) * THREE.MathUtils.smoothstep(s.elev, -0.05, 0.1)
    // the shadows cost as much as the room itself: every other frame while the sun is in, and none at night
    if (!sun.current.shadow.map || (sun.current.intensity > 0 && ++frame.current % 2)) sun.current.shadow.needsUpdate = true
    hemi.current.intensity = 0.14 + 0.22 * l.day
    hemi.current.color.set('#dbe4f5').lerp(new THREE.Color('#33406a'), l.night).multiply(tint)
    scene.environmentIntensity = 0.22 + 0.2 * l.day
    fog.color.set('#2a2a33').lerp(new THREE.Color('#0d1020'), l.night * 0.8)
    lampGlass.emissiveIntensity = 1.4 + l.night * 4
    const glass = M.glass()
    glass.emissiveIntensity = 0.2 + 1.8 * l.day
    sound.setNight(l.night > 0.5)
  })

  const size = quality === 'high' ? 2048 : 1024
  return (
    <>
      <hemisphereLight ref={hemi} args={['#ffe2b8', '#2a1a10', 0.3]} />
      <directionalLight
        ref={sun}
        castShadow
        shadow-autoUpdate={false}
        shadow-mapSize={[size, size]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.03}
        shadow-camera-left={-27}
        shadow-camera-right={27}
        shadow-camera-top={20}
        shadow-camera-bottom={-12}
        shadow-camera-near={1}
        shadow-camera-far={90}
      />
      {!indoors && <GodRays />}
      <Suspense fallback={null}>
        <Environment files={`${FILES}/hdri/ballroom_2k.hdr`} background={false} />
      </Suspense>
    </>
  )
}
