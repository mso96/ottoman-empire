import * as THREE from 'three'
import { useProgress } from '@react-three/drei'

const frame = () => new Promise(requestAnimationFrame)
/** time for a picture in between: a slow machine gets less to do at once */
const SLICE = 8

/** No file on its way any more, for as long as React may hold back what has come. `also`: what else has to be there. */
export async function settled(also = () => true) {
  for (let since = performance.now(); performance.now() - since < 350; ) {
    await frame()
    if (useProgress.getState().active || !also()) since = performance.now()
  }
}

/** Does something with the scene as it will be when the Sultan is in `room`: no other room, and nobody out of sight. */
function inside<T>(scene: THREE.Scene, room: THREE.Object3D, work: () => T) {
  const all = scene.children
  scene.children = all.filter((o) => !o.userData.room || o === room)
  const hidden: THREE.Object3D[] = []
  scene.traverse((o) => void (o.visible || hidden.push(o)))
  hidden.forEach((o) => (o.visible = true))
  try {
    return work()
  } finally {
    hidden.forEach((o) => (o.visible = false))
    scene.children = all
  }
}

/**
 * Has the graphics card make everything it needs to draw a room before it is seen. Left to the first look, this work holds
 * up the page for seconds: for someone who was never here, longer than all the files take to arrive.
 */
export async function prepare(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, room: THREE.Object3D) {
  // the effects have the room drawn into a picture of their own, and everything is made for the kind of picture it is drawn into
  const there = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
  const drawThere = <T>(work: () => T) => {
    const before = gl.getRenderTarget()
    gl.setRenderTarget(there)
    try {
      return inside(scene, room, work)
    } finally {
      gl.setRenderTarget(before)
    }
  }

  // the shaders, all at once and on the side (Safari makes them one after another, which takes it ten seconds the first time)
  const shaders = Promise.race([drawThere(() => gl.compileAsync(scene, camera)), new Promise((r) => setTimeout(r, 20_000))])

  const materials = new Set<THREE.Material>()
  inside(scene, room, () => scene.traverse((o) => [(o as THREE.Mesh).material ?? []].flat().forEach((m) => m.visible && materials.add(m))))

  // meanwhile the pictures, a few with every frame
  let since = performance.now()
  for (const p of new Set([...materials].flatMap((m) => Object.values(m).filter((v) => v instanceof THREE.Texture)))) {
    gl.initTexture(p)
    if (performance.now() - since < SLICE) continue
    await frame()
    since = performance.now()
  }
  await shaders
  gl.info.programs?.forEach((p) => p.getUniforms())

  // the last of it is only made when a thing is drawn: each is, once, as a single dot
  const above = new THREE.OrthographicCamera(-80, 80, 80, -80, 0.1, 200)
  above.position.y = 100
  above.lookAt(0, 0, 0)
  above.updateMatrixWorld()
  const dot = new Uint16Array(4)
  for (let left = [...materials], many = 2; left.length; await frame()) {
    const now = new Set(left.splice(0, many))
    since = performance.now()
    materials.forEach((m) => (m.visible = now.has(m)))
    try {
      drawThere(() => gl.render(scene, above))
    } finally {
      materials.forEach((m) => (m.visible = true))
    }
    // ask for the dot: the answer comes when it is done
    gl.readRenderTargetPixels(there, 0, 0, 1, 1, dot)
    many = performance.now() - since < SLICE ? many * 2 : Math.max(1, many >> 1)
  }
  there.dispose()
}
