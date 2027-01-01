import * as THREE from 'three'
import { asset } from '../env'

// Real CC0 2K PBR sets (Poly Haven) in public/tex2k; Ottoman patterns are painted
// at 2K on canvases, each with a height-derived normal map so they catch the light.

const loader = new THREE.TextureLoader()
let maxAniso = 8
export function setMaxAnisotropy(n: number) {
  maxAniso = Math.min(16, n)
}

const cache = new Map<string, THREE.Texture>()
function load(url: string, rx: number, ry: number, color: boolean) {
  const key = `${url}|${rx}|${ry}`
  let t = cache.get(key)
  if (!t) {
    t = loader.load(asset(url))
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(rx, ry)
    t.anisotropy = maxAniso
    if (color) t.colorSpace = THREE.SRGBColorSpace
    cache.set(key, t)
  }
  return t
}

export type PBRName = 'marble_tiles' | 'marble_01' | 'painted_plaster_wall' | 'velour_velvet' | 'lacquered_cherry_wood' | 'dirty_carpet' | 'rough_wood' | 'dungeon_wall' | 'dungeon_floor'

export function pbr(name: PBRName, rx = 1, ry = rx, withColor = true) {
  const base = `/tex2k/${name}`
  return {
    ...(withColor ? { map: load(`${base}_diff.jpg`, rx, ry, true) } : {}),
    normalMap: load(`${base}_nor_gl.jpg`, rx, ry, false),
    roughnessMap: load(`${base}_rough.jpg`, rx, ry, false),
  }
}

// ---------- canvas helpers ----------

type Paint = (g: CanvasRenderingContext2D, s: number, height: boolean) => void

function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

function toTexture(c: HTMLCanvasElement, color: boolean, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(rx, ry)
  t.anisotropy = maxAniso
  if (color) t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** Turn a grey height canvas into a tangent-space normal map. */
function heightToNormal(h: HTMLCanvasElement, strength = 2) {
  const w = h.width
  const ht = h.height
  const src = h.getContext('2d')!.getImageData(0, 0, w, ht).data
  const out = makeCanvas(w, ht)
  const g = out.getContext('2d')!
  const img = g.createImageData(w, ht)
  const at = (x: number, y: number) => src[(((y + ht) % ht) * w + ((x + w) % w)) * 4] / 255
  for (let y = 0; y < ht; y++)
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength
      const nz = 1 / Math.sqrt(dx * dx + dy * dy + 1)
      const i = (y * w + x) * 4
      img.data[i] = (-dx * nz * 0.5 + 0.5) * 255
      img.data[i + 1] = (dy * nz * 0.5 + 0.5) * 255
      img.data[i + 2] = nz * 255
      img.data[i + 3] = 255
    }
  g.putImageData(img, 0, 0)
  return out
}

/** Paint once in colour and once as height, return {map, normalMap}. */
function painted(size: number, paint: Paint, strength = 2, rx = 1, ry = 1, w = size, h = size) {
  const c = makeCanvas(w, h)
  paint(c.getContext('2d')!, size, false)
  const hc = makeCanvas(w, h)
  paint(hc.getContext('2d')!, size, true)
  // soften height so the normals are not jagged
  const blur = makeCanvas(w, h)
  const bg = blur.getContext('2d')!
  bg.filter = 'blur(1.5px)'
  bg.drawImage(hc, 0, 0)
  return { map: toTexture(c, true, rx, ry), normalMap: toTexture(heightToNormal(blur, strength), false, rx, ry) }
}

function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

const COBALT = '#1b3a8a'
const TURQ = '#1d9a93'
const BOLE = '#b5322a'
const SAGE = '#3d7a4e'
const SLIP = '#f3eee2'
const GOLD = '#d2a64a'

/** colour in colour pass, grey level in height pass */
const pick = (height: boolean, color: string, level: number) => (height ? `rgb(${level},${level},${level})` : color)

function petal(g: CanvasRenderingContext2D, x: number, y: number, len: number, w: number, a: number, fill: string) {
  g.save()
  g.translate(x, y)
  g.rotate(a)
  g.beginPath()
  g.moveTo(0, 0)
  g.bezierCurveTo(w, len * 0.3, w * 0.6, len * 0.85, 0, len)
  g.bezierCurveTo(-w * 0.6, len * 0.85, -w, len * 0.3, 0, 0)
  g.fillStyle = fill
  g.fill()
  g.restore()
}

function hatayi(g: CanvasRenderingContext2D, x: number, y: number, r: number, H: boolean) {
  for (let i = 0; i < 8; i++) petal(g, x, y, r, r * 0.42, (i / 8) * Math.PI * 2, pick(H, COBALT, 150))
  for (let i = 0; i < 8; i++) petal(g, x, y, r * 0.62, r * 0.26, (i / 8) * Math.PI * 2 + Math.PI / 8, pick(H, TURQ, 160))
  for (let i = 0; i < 6; i++) petal(g, x, y, r * 0.34, r * 0.16, (i / 6) * Math.PI * 2, pick(H, SLIP, 150))
  g.beginPath()
  g.arc(x, y, r * 0.14, 0, Math.PI * 2)
  g.fillStyle = pick(H, BOLE, 210) // bole red stands proud of the glaze
  g.fill()
}

function saz(g: CanvasRenderingContext2D, x: number, y: number, len: number, a: number, H: boolean) {
  g.save()
  g.translate(x, y)
  g.rotate(a)
  g.beginPath()
  g.moveTo(0, 0)
  g.bezierCurveTo(len * 0.25, -len * 0.24, len * 0.75, -len * 0.2, len, 0)
  g.bezierCurveTo(len * 0.7, len * 0.1, len * 0.3, len * 0.13, 0, 0)
  g.fillStyle = pick(H, SAGE, 150)
  g.fill()
  g.strokeStyle = pick(H, COBALT, 140)
  g.lineWidth = len * 0.028
  g.stroke()
  // serrated vein
  g.beginPath()
  g.moveTo(len * 0.05, 0)
  g.quadraticCurveTo(len * 0.5, -len * 0.08, len * 0.95, 0)
  g.strokeStyle = pick(H, SLIP, 150)
  g.lineWidth = len * 0.012
  g.stroke()
  g.restore()
}

function tulip(g: CanvasRenderingContext2D, x: number, y: number, s: number, a: number, H: boolean) {
  g.save()
  g.translate(x, y)
  g.rotate(a)
  g.beginPath()
  g.moveTo(0, s * 0.6)
  g.quadraticCurveTo(0, 0, 0, -s * 0.1)
  g.strokeStyle = pick(H, SAGE, 145)
  g.lineWidth = s * 0.08
  g.stroke()
  petal(g, 0, -s * 0.1, -s * 0.75, s * 0.28, 0, pick(H, BOLE, 210))
  petal(g, -s * 0.12, -s * 0.12, -s * 0.6, s * 0.18, 0.35, pick(H, BOLE, 205))
  petal(g, s * 0.12, -s * 0.12, -s * 0.6, s * 0.18, -0.35, pick(H, BOLE, 205))
  g.restore()
}

/** Iznik tiles, 4x4 per texture. */
export function iznik() {
  return painted(
    2048,
    (g, s, H) => {
      const r = rng(7)
      const n = 4
      const t = s / n
      g.fillStyle = pick(H, SLIP, 140)
      g.fillRect(0, 0, s, s)
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          const x = i * t
          const y = j * t
          const cx = x + t / 2
          const cy = y + t / 2
          // ogival lattice
          g.beginPath()
          g.moveTo(cx, y)
          g.bezierCurveTo(x + t * 0.95, y + t * 0.1, x + t * 0.95, y + t * 0.9, cx, y + t)
          g.bezierCurveTo(x + t * 0.05, y + t * 0.9, x + t * 0.05, y + t * 0.1, cx, y)
          g.fillStyle = pick(H, 'rgba(29,154,147,0.14)', 142)
          g.fill()
          g.strokeStyle = pick(H, COBALT, 150)
          g.lineWidth = t * 0.03
          g.stroke()
          for (let k = 0; k < 4; k++) saz(g, cx, cy, t * 0.36, (k / 4) * Math.PI * 2 + Math.PI / 4, H)
          hatayi(g, cx, cy, t * 0.17, H)
          for (let k = 0; k < 4; k++) {
            const a = (k / 4) * Math.PI * 2
            tulip(g, cx + Math.cos(a) * t * 0.33, cy + Math.sin(a) * t * 0.33, t * 0.1, a + Math.PI / 2, H)
          }
          for (const [px, py] of [
            [x, y],
            [x + t, y],
            [x, y + t],
            [x + t, y + t],
          ])
            hatayi(g, px, py, t * 0.1, H)
          // little blue dots (çintemani-ish) on the ground
          for (let k = 0; k < 10; k++) {
            g.beginPath()
            g.arc(x + r() * t, y + r() * t, t * 0.008, 0, Math.PI * 2)
            g.fillStyle = pick(H, COBALT, 150)
            g.fill()
          }
        }
      // grout lines sink in
      g.strokeStyle = pick(H, '#9d968a', 40)
      g.lineWidth = 6
      for (let i = 0; i <= n; i++) {
        g.beginPath()
        g.moveTo(i * t, 0)
        g.lineTo(i * t, s)
        g.moveTo(0, i * t)
        g.lineTo(s, i * t)
        g.stroke()
      }
      if (!H)
        for (let i = 0; i < 4000; i++) {
          g.fillStyle = `rgba(255,255,255,${r() * 0.05})`
          g.fillRect(r() * s, r() * s, 2 + r() * 8, 2 + r() * 8)
        }
    },
    3,
  )
}

/** Cobalt cloud-band border, one row. */
export function tileBand() {
  return painted(
    1024,
    (g, s, H) => {
      const h = s / 4
      g.fillStyle = pick(H, COBALT, 150)
      g.fillRect(0, 0, s, h)
      g.fillStyle = pick(H, SLIP, 160)
      g.fillRect(0, 0, s, h * 0.1)
      g.fillRect(0, h * 0.9, s, h * 0.1)
      for (let i = 0; i < 4; i++) {
        const x = (i + 0.5) * (s / 4)
        hatayi(g, x, h / 2, h * 0.32, H)
        g.strokeStyle = pick(H, SLIP, 175)
        g.lineWidth = h * 0.05
        g.beginPath()
        g.moveTo(x + h * 0.45, h * 0.25)
        g.bezierCurveTo(x + h * 0.9, h * 0.15, x + h * 0.7, h * 0.85, x + h * 1.2, h * 0.7)
        g.stroke()
      }
      g.strokeStyle = pick(H, '#9d968a', 50)
      g.lineWidth = 4
      for (let i = 0; i <= 4; i++) {
        g.beginPath()
        g.moveTo((i * s) / 4, 0)
        g.lineTo((i * s) / 4, h)
        g.stroke()
      }
    },
    2,
    1,
    1,
    1024,
    256,
  )
}

/** Uşak-style medallion carpet. */
/** A hand-knotted Uşak-style rug: madder field, indigo medallion, dense flowers, abrash and wear. */
export function carpet(seed = 1, field = '#74231f', accent = '#1f2b48') {
  const N = 1024 // one pixel ~ one knot
  const c = makeCanvas(N, N)
  const g = c.getContext('2d')!
  const r = rng(seed)
  const IVORY = '#d6c49c'
  const OCHRE = '#a8803e'
  const GREEN = '#4c5a3a'
  const ROSE = '#a4433a'
  const INK = '#1a1410'
  g.fillStyle = field
  g.fillRect(0, 0, N, N)

  const flower = (x: number, y: number, size: number, cols: string[]) => {
    const k = 4 + Math.floor(r() * 3)
    const a0 = r() * Math.PI
    for (let i = 0; i < k; i++) petal(g, x, y, size, size * 0.42, a0 + (i / k) * Math.PI * 2, cols[0])
    for (let i = 0; i < k; i++) petal(g, x, y, size * 0.55, size * 0.22, a0 + (i / k) * Math.PI * 2 + Math.PI / k, cols[1])
    g.beginPath()
    g.arc(x, y, size * 0.16, 0, Math.PI * 2)
    g.fillStyle = cols[2]
    g.fill()
  }
  const vine = (x0: number, y0: number, x1: number, y1: number, col: string, w: number) => {
    g.beginPath()
    g.moveTo(x0, y0)
    g.bezierCurveTo(x0 + (x1 - x0) * 0.3 + (r() - 0.5) * 60, y0 + (r() - 0.5) * 60, x1 - (x1 - x0) * 0.3 + (r() - 0.5) * 60, y1 + (r() - 0.5) * 60, x1, y1)
    g.strokeStyle = col
    g.lineWidth = w
    g.stroke()
  }

  // field: scrolling vines with leaves and many small flowers
  const B = N * 0.13
  for (let i = 0; i < 70; i++) {
    // short curling tendrils, not long scratches
    const x = B + r() * (N - 2 * B)
    const y = B + r() * (N - 2 * B)
    vine(x, y, x + (r() - 0.5) * 90, y + (r() - 0.5) * 90, i % 2 ? '#8a6a36' : GREEN, 2)
  }
  for (let i = 0; i < 160; i++) {
    const x = B + r() * (N - 2 * B)
    const y = B + r() * (N - 2 * B)
    petal(g, x, y, 12 + r() * 10, 4, r() * Math.PI * 2, GREEN)
  }
  const palettes = [
    [IVORY, ROSE, accent],
    [OCHRE, IVORY, field],
    [accent, IVORY, OCHRE],
    [ROSE, OCHRE, IVORY],
  ]
  for (let i = 0; i < 260; i++) flower(B + r() * (N - 2 * B), B + r() * (N - 2 * B), 7 + r() * 9, palettes[i % 4])

  // star medallion with an inner field and a flower ring
  const cx = N / 2
  const star = (rr: number, inset: number, fill: string, stroke: string, lw: number) => {
    g.save()
    g.translate(cx, cx)
    g.scale(1, 1.35)
    g.beginPath()
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI * 2
      const q = rr * (i % 2 ? inset : 1)
      g.lineTo(Math.cos(a) * q, Math.sin(a) * q)
    }
    g.closePath()
    g.fillStyle = fill
    g.fill()
    g.lineWidth = lw
    g.strokeStyle = stroke
    g.stroke()
    g.restore()
  }
  star(N * 0.25, 0.86, IVORY, INK, 3)
  star(N * 0.243, 0.86, accent, IVORY, 1.5)
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2
    const d = Math.sqrt(r()) * N * 0.19
    flower(cx + Math.cos(a) * d, cx + Math.sin(a) * d * 1.35, 5 + r() * 6, palettes[(i + 1) % 4])
  }
  g.beginPath()
  g.ellipse(cx, cx, N * 0.075, N * 0.1, 0, 0, Math.PI * 2)
  g.fillStyle = field
  g.fill()
  g.strokeStyle = OCHRE
  g.lineWidth = 3
  g.stroke()
  flower(cx, cx, N * 0.05, [OCHRE, IVORY, accent])
  // pendants at both ends of the medallion
  for (const dy of [-1, 1]) {
    g.beginPath()
    g.ellipse(cx, cx + dy * N * 0.37, N * 0.04, N * 0.03, 0, 0, Math.PI * 2)
    g.fillStyle = accent
    g.fill()
    g.strokeStyle = IVORY
    g.lineWidth = 2
    g.stroke()
    flower(cx, cx + dy * N * 0.37, 10, [IVORY, ROSE, OCHRE])
  }
  // quarter medallions in the corners of the field
  g.save()
  g.beginPath()
  g.rect(B, B, N - 2 * B, N - 2 * B)
  g.clip()
  for (const [x, y] of [
    [B, B],
    [N - B, B],
    [B, N - B],
    [N - B, N - B],
  ]) {
    g.beginPath()
    g.ellipse(x, y, N * 0.15, N * 0.19, 0, 0, Math.PI * 2)
    g.fillStyle = accent
    g.fill()
    g.lineWidth = 3
    g.strokeStyle = IVORY
    g.stroke()
    for (let i = 0; i < 16; i++) flower(x + (r() - 0.5) * N * 0.22, y + (r() - 0.5) * N * 0.3, 5 + r() * 4, palettes[i % 4])
  }
  g.restore()

  // borders: guard, main border with a meander and rosettes, guard
  const band = (p0: number, p1: number, col: string) => {
    g.fillStyle = col
    g.fillRect(p0, p0, N - 2 * p0, p1 - p0)
    g.fillRect(p0, N - p1, N - 2 * p0, p1 - p0)
    g.fillRect(p0, p0, p1 - p0, N - 2 * p0)
    g.fillRect(N - p1, p0, p1 - p0, N - 2 * p0)
  }
  band(0, N * 0.012, INK)
  band(N * 0.012, N * 0.03, IVORY)
  band(N * 0.03, N * 0.11, accent)
  band(N * 0.11, N * 0.125, IVORY)
  band(N * 0.125, N * 0.13, INK)
  const mid = N * 0.07
  for (let i = 0; i < 4; i++) {
    g.save()
    g.translate(N / 2, N / 2)
    g.rotate((i * Math.PI) / 2)
    g.translate(-N / 2, -N / 2)
    // meander
    g.beginPath()
    for (let x = mid; x <= N - mid; x += 4) g.lineTo(x, mid + Math.sin(x * 0.06) * N * 0.022)
    g.strokeStyle = OCHRE
    g.lineWidth = 3
    g.stroke()
    for (let x = mid + 20; x < N - mid; x += 52) flower(x, mid + Math.sin(x * 0.06) * N * 0.022, 9, [IVORY, ROSE, OCHRE])
    // guard stripe dots
    for (let x = N * 0.03; x < N * 0.97; x += 10) {
      g.fillStyle = x % 20 < 10 ? ROSE : accent
      g.fillRect(x, N * 0.018, 5, 5)
    }
    g.restore()
  }

  // knot-level life: per-knot colour jitter, abrash (wool batches), wear and grime
  const img = g.getImageData(0, 0, N, N)
  const d = img.data
  const abrash = Array.from({ length: N }, (_, y) => 1 + Math.sin(y * 0.021 + seed) * 0.035 + Math.sin(y * 0.0057 + seed * 3) * 0.05)
  const wear: [number, number, number][] = Array.from({ length: 7 }, () => [N * (0.2 + r() * 0.6), N * (0.2 + r() * 0.6), N * (0.06 + r() * 0.12)])
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4
      const j = 1 + (Math.random() - 0.5) * 0.16
      let k = abrash[y] * j
      let wearAmt = 0
      for (const [wx, wy, wr] of wear) {
        const q = 1 - Math.hypot(x - wx, y - wy) / wr
        if (q > 0) wearAmt = Math.max(wearAmt, q * q)
      }
      // worn pile is paler and shows the warp
      k *= 1 - wearAmt * 0.12
      const lum = (d[i] + d[i + 1] + d[i + 2]) / 3
      for (let ch = 0; ch < 3; ch++) d[i + ch] = Math.min(255, (d[i + ch] * (1 - wearAmt * 0.35) + (lum * 0.9 + 18) * wearAmt * 0.35) * k)
    }
  }
  g.putImageData(img, 0, 0)
  const out = makeCanvas(2048, 2048)
  const o = out.getContext('2d')!
  o.imageSmoothingEnabled = true
  o.drawImage(c, 0, 0, 2048, 2048)
  return toTexture(out, true)
}

/** The inside of the dome: navy and red with gold ribs and medallions. UV: u around, v from crown to rim. */
export function domePainting() {
  const w = 4096
  const h = 2048
  const c = makeCanvas(w, h)
  const g = c.getContext('2d')!
  const grd = g.createLinearGradient(0, 0, 0, h)
  grd.addColorStop(0, '#0f1f4a')
  grd.addColorStop(0.55, '#14275a')
  grd.addColorStop(1, '#5a1b1c')
  g.fillStyle = grd
  g.fillRect(0, 0, w, h)
  const ribs = 16
  for (let i = 0; i < ribs; i++) {
    const x = (i / ribs) * w
    g.fillStyle = GOLD
    g.fillRect(x - 6, 0, 12, h)
    // medallions between ribs
    for (const [v, rad] of [
      [0.32, 70],
      [0.58, 110],
      [0.82, 85],
    ]) {
      const mx = x + w / ribs / 2
      const my = v * h
      g.save()
      g.translate(mx, my)
      g.scale(1, 1.3)
      g.beginPath()
      for (let k = 0; k <= 16; k++) {
        const a = (k / 16) * Math.PI * 2
        const rr = rad * (k % 2 ? 0.72 : 1)
        g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
      }
      g.closePath()
      g.fillStyle = v > 0.7 ? '#1c3373' : '#7d1f22'
      g.fill()
      g.lineWidth = 6
      g.strokeStyle = GOLD
      g.stroke()
      g.restore()
      for (let k = 0; k < 8; k++) petal(g, mx, my, rad * 0.6, rad * 0.22, (k / 8) * Math.PI * 2, GOLD)
    }
    // rumi scrolls along the ribs
    g.strokeStyle = 'rgba(210,166,74,0.6)'
    g.lineWidth = 4
    for (let k = 0; k < 14; k++) {
      const y = (k / 14) * h
      g.beginPath()
      g.arc(x + 30, y + 40, 26, -Math.PI / 2, Math.PI / 2)
      g.arc(x - 30, y + 92, 26, -Math.PI / 2, Math.PI / 2, true)
      g.stroke()
    }
  }
  // gold rings
  for (const v of [0.08, 0.45, 0.7, 0.97]) {
    g.fillStyle = GOLD
    g.fillRect(0, v * h - 8, w, 16)
  }
  // sunburst crown
  const crown = g.createLinearGradient(0, 0, 0, h * 0.09)
  crown.addColorStop(0, '#f3d27e')
  crown.addColorStop(1, '#b9862e')
  g.fillStyle = crown
  g.fillRect(0, 0, w, h * 0.075)
  const t = toTexture(c, true)
  t.wrapT = THREE.ClampToEdgeWrapping
  return t
}

const CALLIGRAPHY = 'العدل أساس الملك' // "Justice is the foundation of the state"

/** Gold calligraphy on green, a band that wraps the base of the dome. */
export async function calligraphyBand(repeats = 4) {
  try {
    await document.fonts.load('140px Amiri')
  } catch {
    /* fall back to whatever Arabic font the system has */
  }
  const w = 4096
  const h = 320
  const c = makeCanvas(w, h)
  const g = c.getContext('2d')!
  g.fillStyle = '#0f3b2c'
  g.fillRect(0, 0, w, h)
  g.fillStyle = GOLD
  g.fillRect(0, 0, w, 14)
  g.fillRect(0, h - 14, w, 14)
  g.font = '150px Amiri, "Geeza Pro", "Noto Naskh Arabic", serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.direction = 'rtl'
  for (let i = 0; i < repeats; i++) {
    const x = ((i + 0.5) * w) / repeats
    g.shadowColor = 'rgba(0,0,0,0.5)'
    g.shadowBlur = 8
    g.fillStyle = '#e9c46e'
    g.fillText(CALLIGRAPHY, x, h / 2 + 10)
    g.shadowBlur = 0
    // rosette between inscriptions
    const sx = (i * w) / repeats
    for (let k = 0; k < 8; k++) petal(g, sx, h / 2, 60, 22, (k / 8) * Math.PI * 2, GOLD)
  }
  // seen from inside the drum, so flip it to read correctly
  return toTexture(c, true, -1, 1)
}

/** Painted frieze (kalemişi) for the top of the walls and arch faces. */
export function frieze() {
  const w = 2048
  const h = 512
  const c = makeCanvas(w, h)
  const g = c.getContext('2d')!
  g.fillStyle = '#efe4cc'
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#7a1f1e'
  g.fillRect(0, 0, w, 40)
  g.fillRect(0, h - 40, w, 40)
  g.fillStyle = GOLD
  g.fillRect(0, 40, w, 8)
  g.fillRect(0, h - 48, w, 8)
  for (let i = 0; i < 8; i++) {
    const x = (i + 0.5) * (w / 8)
    g.strokeStyle = '#1c2f5e'
    g.lineWidth = 10
    g.beginPath()
    g.moveTo(x - 128, h / 2)
    g.bezierCurveTo(x - 80, h / 2 - 150, x + 80, h / 2 + 150, x + 128, h / 2)
    g.stroke()
    for (let k = 0; k < 8; k++) petal(g, x, h / 2, 70, 26, (k / 8) * Math.PI * 2, k % 2 ? '#7a1f1e' : '#1c2f5e')
    g.beginPath()
    g.arc(x, h / 2, 16, 0, Math.PI * 2)
    g.fillStyle = GOLD
    g.fill()
  }
  return toTexture(c, true)
}

/** Ottoman round-glass window (revzen): plaster lattice holding coloured glass. Used as emissive. */
export function stainedGlass() {
  const s = 1024
  const c = makeCanvas(s, s)
  const g = c.getContext('2d')!
  g.fillStyle = '#1b130c'
  g.fillRect(0, 0, s, s)
  const cols = ['#c0392b', '#1e8449', '#2e5aa8', '#e2b13c', '#ffffff', '#8e44ad', '#16a085']
  const r = rng(3)
  const step = 64
  for (let y = step / 2; y < s; y += step)
    for (let x = step / 2 + ((y / step) % 2) * (step / 2); x < s; x += step) {
      g.beginPath()
      g.arc(x, y, step * 0.36, 0, Math.PI * 2)
      g.fillStyle = cols[Math.floor(r() * cols.length)]
      g.fill()
    }
  // central rosette of the window
  for (let k = 0; k < 12; k++) petal(g, s / 2, s / 2, 260, 70, (k / 12) * Math.PI * 2, k % 2 ? '#c0392b' : '#e2b13c')
  g.beginPath()
  g.arc(s / 2, s / 2, 70, 0, Math.PI * 2)
  g.fillStyle = '#2e5aa8'
  g.fill()
  return toTexture(c, true)
}

export function softSprite() {
  const s = 256
  const c = makeCanvas(s, s)
  const g = c.getContext('2d')!
  const r = rng(5)
  for (let i = 0; i < 40; i++) {
    const x = s / 2 + (r() - 0.5) * s * 0.4
    const y = s / 2 + (r() - 0.5) * s * 0.4
    const rad = s * (0.15 + r() * 0.25)
    const grd = g.createRadialGradient(x, y, 0, x, y, rad)
    grd.addColorStop(0, 'rgba(255,255,255,0.12)')
    grd.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grd
    g.fillRect(0, 0, s, s)
  }
  return toTexture(c, false)
}

export function radial(inner = 'rgba(255,214,150,0.9)') {
  const s = 256
  const c = makeCanvas(s, s)
  const g = c.getContext('2d')!
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
  grd.addColorStop(0, inner)
  grd.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, s, s)
  return toTexture(c, true)
}
