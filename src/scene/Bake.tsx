import * as THREE from 'three'
import { useLayoutEffect, useRef, type ReactNode } from 'react'

/** more than this and a crowd of copies is drawn as a crowd, not written out one by one */
const CROWD = 20_000

const triangles = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3

/** Everything in `meshes` as one piece, in the frame of `inverse`. Packed models keep their numbers small and scaled
 *  (they could not hold a place in the room), so they are written out in full. */
function weld(meshes: THREE.Mesh[], inverse: THREE.Matrix4) {
  const parts = meshes.flatMap((mesh) => {
    const to = inverse.clone().multiply(mesh.matrixWorld)
    const crowd = mesh as THREE.InstancedMesh
    if (!crowd.isInstancedMesh) return [{ g: mesh.geometry, to }]
    return Array.from({ length: crowd.count }, (_, i) => {
      const one = new THREE.Matrix4()
      crowd.getMatrixAt(i, one)
      return { g: mesh.geometry, to: to.clone().multiply(one) }
    })
  })
  const vertices = parts.reduce((n, p) => n + p.g.attributes.position.count, 0)
  const position = new Float32Array(vertices * 3)
  const normal = new Float32Array(vertices * 3)
  const uv = new Float32Array(vertices * 2)
  const index = new Uint32Array(parts.reduce((n, p) => n + triangles(p.g) * 3, 0))
  const v = new THREE.Vector3()
  const straight = new THREE.Matrix3()
  let first = 0
  let at = 0
  for (const { g, to } of parts) {
    const { position: p, normal: n, uv: t } = g.attributes
    straight.getNormalMatrix(to)
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(to).toArray(position, (first + i) * 3)
      v.fromBufferAttribute(n, i).applyNormalMatrix(straight).toArray(normal, (first + i) * 3)
      if (t) {
        uv[(first + i) * 2] = t.getX(i)
        uv[(first + i) * 2 + 1] = t.getY(i)
      }
    }
    // a mirrored place turns triangles inside out: turn them back
    const [b, c] = to.determinant() < 0 ? [2, 1] : [1, 2]
    const count = triangles(g) * 3
    for (let i = 0; i < count; i += 3) for (const k of [0, b, c]) index[at++] = first + (g.index ? g.index.getX(i + k) : i + k)
    first += p.count
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(position, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(normal, 3))
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  out.setIndex(new THREE.BufferAttribute(vertices < 65536 ? new Uint16Array(index) : index, 1))
  return out
}

/**
 * A room is made of hundreds of small things that never move. This welds those that share a material into one piece each,
 * once, after they mount, and takes the small things themselves out of the scene: every one of them costs the computer
 * the same as a whole wall. What is not `shaded` takes no shadows from others.
 */
export function Bake({ shaded = true, children }: { shaded?: boolean; children: ReactNode }) {
  const root = useRef<THREE.Group>(null!)
  const out = useRef<THREE.Group>(null!)
  useLayoutEffect(() => {
    const small = root.current
    small.updateWorldMatrix(true, true)
    const inverse = small.matrixWorld.clone().invert()
    const groups = new Map<string, THREE.Mesh[]>()
    const left: THREE.Object3D[] = []
    small.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const crowd = mesh as THREE.InstancedMesh
      if (Array.isArray(mesh.material) || (crowd.isInstancedMesh && triangles(mesh.geometry) * crowd.count > CROWD)) return void left.push(mesh)
      const key = `${mesh.material.uuid}:${mesh.castShadow}:${mesh.renderOrder}`
      if (groups.has(key)) groups.get(key)!.push(mesh)
      else groups.set(key, [mesh])
    })
    const made = [...groups.values()].map((meshes) => {
      const one = new THREE.Mesh(weld(meshes, inverse), meshes[0].material)
      one.castShadow = meshes[0].castShadow
      one.renderOrder = meshes[0].renderOrder
      one.receiveShadow = shaded
      return one
    })
    // what could not be welded keeps its place, without the rest around it
    const homes = left.map((o) => ({ o, parent: o.parent!, matrix: o.matrix.clone() }))
    for (const { o } of homes) {
      o.applyMatrix4(inverse.clone().multiply(o.parent!.matrixWorld))
      out.current.add(o)
    }
    out.current.add(...made)
    const parent = small.parent!
    parent.remove(small)
    return () => {
      for (const m of made) {
        m.removeFromParent()
        m.geometry.dispose()
      }
      for (const { o, parent: home, matrix } of homes) {
        home.add(o)
        matrix.decompose(o.position, o.quaternion, o.scale)
      }
      parent.add(small)
    }
  }, [])
  return (
    <>
      <group ref={root}>{children}</group>
      <group ref={out} />
    </>
  )
}
