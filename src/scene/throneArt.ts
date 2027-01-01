import * as THREE from 'three'
import { asset } from '../env'
import { bloom, canvas, petal, rng, scroll } from './art'

// Chased gold over an enamel ground, the way the Topkapı thrones are worked: one drawing gives the
// colour, the relief (as a normal map) and what is metal and what is enamel.

const loader = new THREE.TextureLoader()

function grey(c: HTMLCanvasElement) {
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
  const out = new Float32Array(c.width * c.height)
  for (let i = 0; i < out.length; i++) out[i] = d[i * 4] / 255
  return out
}

/** Blur by shrinking and growing (works in every browser, unlike canvas filters). */
function soften(c: HTMLCanvasElement, by: number) {
  const [s, sg] = canvas(c.width / by, c.height / by)
  sg.imageSmoothingQuality = 'high'
  sg.drawImage(c, 0, 0, s.width, s.height)
  const [o, og] = canvas(c.width, c.height)
  og.imageSmoothingQuality = 'high'
  og.drawImage(s, 0, 0, c.width, c.height)
  return grey(o)
}

export function chased(ground: string, seed = 3, perMetre = 1.6) {
  const N = 1024
  const Q = N / 2
  const [q, g] = canvas(Q, Q)
  const r = rng(seed)
  const W = '#fff'
  const K = '#000'
  g.fillStyle = K
  g.fillRect(0, 0, Q, Q)
  scroll(g, 165, 170, 150, 1, r() * 6, W, W, 13)
  scroll(g, 365, 360, 140, -1, r() * 6, W, W, 13)
  scroll(g, 395, 120, 104, -1, r() * 6, W, W, 10)
  scroll(g, 120, 395, 104, 1, r() * 6, W, W, 10)
  const flower = [W, W, K]
  for (const [x, y, s] of [[165, 170, 52], [365, 360, 46], [395, 120, 34], [120, 395, 34]] as const) bloom(g, x, y, s, flower)
  for (let i = 0; i < 10; i++) petal(g, 40 + r() * (Q - 80), 40 + r() * (Q - 80), 46, 15, r() * 6.3, W, K)
  bloom(g, 0, 0, 104, flower)
  bloom(g, Q, Q, 84, flower)
  bloom(g, Q, 0, 54, flower)
  bloom(g, 0, Q, 54, flower)
  const [c, o] = canvas(N, N)
  for (const sx of [1, -1])
    for (const sy of [1, -1]) {
      o.save()
      o.translate(Q, Q)
      o.scale(sx, sy)
      o.drawImage(q, -Q, -Q)
      o.restore()
    }
  const mask = grey(c)
  const near = soften(c, 4)
  const far = soften(c, 14)
  const h = mask.map((m, i) => m * (0.35 + 0.35 * near[i] + 0.6 * far[i]))

  const e = new THREE.Color(ground).convertLinearToSRGB()
  const [mc, mg] = canvas(N, N)
  const [nc, ng] = canvas(N, N)
  const [oc, og] = canvas(N, N)
  const mi = mg.createImageData(N, N)
  const ni = ng.createImageData(N, N)
  const oi = og.createImageData(N, N)
  const at = (x: number, y: number) => h[((y + N) % N) * N + ((x + N) % N)]
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x
      const k = i * 4
      const m = mask[i]
      const lift = 0.62 + 0.42 * h[i]
      mi.data[k] = 255 * (e.r * (1 - m) + 0.93 * lift * m)
      mi.data[k + 1] = 255 * (e.g * (1 - m) + 0.74 * lift * m)
      mi.data[k + 2] = 255 * (e.b * (1 - m) + 0.38 * lift * m)
      const dx = (at(x - 1, y) - at(x + 1, y)) * 3.2
      const dy = (at(x, y + 1) - at(x, y - 1)) * 3.2
      const l = 1 / Math.hypot(dx, dy, 1)
      ni.data[k] = 127.5 + 127.5 * dx * l
      ni.data[k + 1] = 127.5 + 127.5 * dy * l
      ni.data[k + 2] = 127.5 + 127.5 * l
      oi.data[k + 1] = 255 * (0.2 + 0.1 * m)
      oi.data[k + 2] = 255 * m
      mi.data[k + 3] = ni.data[k + 3] = oi.data[k + 3] = 255
    }
  mg.putImageData(mi, 0, 0)
  ng.putImageData(ni, 0, 0)
  og.putImageData(oi, 0, 0)
  const tex = (cv: HTMLCanvasElement, colour = false) => {
    const t = new THREE.CanvasTexture(cv)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(perMetre, perMetre)
    t.anisotropy = 8
    if (colour) t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  const orm = tex(oc)
  return new THREE.MeshStandardMaterial({ map: tex(mc, true), normalMap: tex(nc), roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, side: THREE.DoubleSide })
}

/** Woven velvet from the Met's Ottoman pieces, with real gold thread (UVs in metres). */
export function brocade(name: 'throne_crimson' | 'throne_blue', w: number, h: number) {
  const tex = (file: string, colour = false) => {
    const t = loader.load(asset(`/art/${file}`))
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(1 / w, 1 / h)
    t.anisotropy = 8
    if (colour) t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  const orm = tex(`${name}_orm.png`)
  return new THREE.MeshPhysicalMaterial({
    map: tex(`${name}.jpg`, true),
    roughnessMap: orm,
    metalnessMap: orm,
    roughness: 1,
    metalness: 0.8,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: new THREE.Color(name === 'throne_blue' ? '#5a78c8' : '#d8485a'),
    side: THREE.DoubleSide,
  })
}
