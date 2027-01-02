import * as THREE from 'three'
import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { softSprite } from './textures'

// The incense over a censer: soft puffs that rise, curl and thin out. They are all drawn in one go.

const PUFFS = 22
const material = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { map: { value: softSprite() }, color: { value: new THREE.Color('#e9ddd0') } },
  // `puff` is where it is and how wide, `look` how it is turned and how thick
  vertexShader: `attribute vec4 puff; attribute vec2 look; varying vec2 vUv; varying float vThick;
    void main(){
      vUv = uv; vThick = look.y;
      float c = cos(look.x), s = sin(look.x);
      vec4 at = modelViewMatrix * vec4(puff.xyz, 1.0);
      at.xy += mat2(c, s, -s, c) * position.xy * puff.w;
      gl_Position = projectionMatrix * at;
    }`,
  fragmentShader: `uniform sampler2D map; uniform vec3 color; varying vec2 vUv; varying float vThick;
    void main(){ vec4 t = texture2D(map, vUv); gl_FragColor = vec4(color * t.rgb, t.a * vThick); }`,
})

export function Smoke() {
  const { geometry, puff, look, seeds } = useMemo(() => {
    const plane = new THREE.PlaneGeometry(1, 1)
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.index = plane.index
    geometry.attributes = { position: plane.attributes.position, uv: plane.attributes.uv }
    geometry.instanceCount = PUFFS
    const puff = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4).setUsage(THREE.DynamicDrawUsage)
    const look = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 2), 2).setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('puff', puff)
    geometry.setAttribute('look', look)
    // as far as the smoke ever goes
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2.7, 0), 2.6)
    return { geometry, puff, look, seeds: Array.from({ length: PUFFS }, (_, i) => ({ t: i / PUFFS, a: Math.random() * 6, s: 0.6 + Math.random() * 0.6 })) }
  }, [])
  useFrame(({ clock }, dt) => {
    const now = clock.elapsedTime
    seeds.forEach((sd, i) => {
      sd.t = (sd.t + dt * 0.07 * sd.s) % 1
      const { t, a } = sd
      puff.setXYZW(i, Math.sin(now * 0.6 + a + t * 6) * t * 0.45, 1 + t * 3.4, Math.cos(now * 0.5 + a + t * 5) * t * 0.3, 0.18 + t * 1.3)
      look.setXY(i, a + t * 2, Math.sin(t * Math.PI) * 0.22)
    })
    puff.needsUpdate = look.needsUpdate = true
  })
  return <mesh geometry={geometry} material={material} />
}
