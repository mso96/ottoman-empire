import * as THREE from 'three'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * Walls are made of hundreds of small static meshes. This merges those that share a material into
 * one draw call each, once, after they mount. Instanced meshes are left as they are.
 */
export function Bake({ children }: { children: ReactNode }) {
  const root = useRef<THREE.Group>(null!)
  const out = useRef<THREE.Group>(null!)
  useLayoutEffect(() => {
    root.current.updateWorldMatrix(true, true)
    const inverse = root.current.matrixWorld.clone().invert()
    const groups = new Map<string, { material: THREE.Material; cast: boolean; geos: THREE.BufferGeometry[]; sources: THREE.Mesh[] }>()
    root.current.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh || (o as THREE.InstancedMesh).isInstancedMesh || Array.isArray(mesh.material)) return
      const key = `${mesh.material.uuid}:${mesh.castShadow}`
      let g = groups.get(key)
      if (!g) groups.set(key, (g = { material: mesh.material, cast: mesh.castShadow, geos: [], sources: [] }))
      const m = inverse.clone().multiply(mesh.matrixWorld)
      let geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
      for (const name of Object.keys(geo.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') geo.deleteAttribute(name)
      geo = geo.applyMatrix4(m)
      // a mirrored transform turns triangles inside out: turn them back
      if (m.determinant() < 0) {
        for (const a of Object.values(geo.attributes) as THREE.BufferAttribute[]) {
          for (let i = 0; i < a.count; i += 3) {
            for (let k = 0; k < a.itemSize; k++) {
              const t = a.getComponent(i + 1, k)
              a.setComponent(i + 1, k, a.getComponent(i + 2, k))
              a.setComponent(i + 2, k, t)
            }
          }
        }
      }
      g.geos.push(geo)
      g.sources.push(mesh)
    })
    const made: THREE.Mesh[] = []
    for (const g of groups.values()) {
      const merged = mergeGeometries(g.geos, false)
      g.geos.forEach((x) => x.dispose())
      if (!merged) continue
      const mesh = new THREE.Mesh(merged, g.material)
      mesh.castShadow = g.cast
      mesh.receiveShadow = true
      out.current.add(mesh)
      made.push(mesh)
      g.sources.forEach((s) => (s.visible = false))
    }
    const sources = [...groups.values()].flatMap((g) => g.sources)
    return () => {
      made.forEach((m) => {
        m.removeFromParent()
        m.geometry.dispose()
      })
      sources.forEach((s) => (s.visible = true))
    }
  }, [])
  return (
    <>
      <group ref={root}>{children}</group>
      <group ref={out} />
    </>
  )
}
