import * as THREE from 'three'
import { asset } from '../env'

// Ornament. Tiles, carpets, illuminations and the tughra are real 16th-century works (public domain
// photographs, see README); the painted plaster, coffers and gilding are drawn here.

let aniso = 8
export const setArtAnisotropy = (n: number) => void (aniso = Math.min(16, n))

function finish(t: THREE.Texture, rx: number, ry: number, color = true) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(rx, ry)
  t.anisotropy = aniso
  if (color) t.colorSpace = THREE.SRGBColorSpace
  return t
}

const loader = new THREE.TextureLoader()
const cache = new Map<string, THREE.Texture>()
export function art(name: string, rx = 1, ry = 1) {
  const key = `${name}:${rx}:${ry}`
  let t = cache.get(key)
  if (!t) {
    t = finish(loader.load(asset(`/art/${name}.jpg`)), rx, ry)
    cache.set(key, t)
  }
  return t
}

export function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}

export function rng(seed: number) {
  let s = seed * 9301 + 49297
  return () => (s = (s * 9301 + 49297) % 233280) / 233280
}

type G = CanvasRenderingContext2D

export function petal(g: G, x: number, y: number, len: number, w: number, a: number, fill: string, edge?: string) {
  g.save()
  g.translate(x, y)
  g.rotate(a)
  g.beginPath()
  g.moveTo(0, 0)
  g.bezierCurveTo(w, len * 0.25, w * 0.8, len * 0.8, 0, len)
  g.bezierCurveTo(-w * 0.8, len * 0.8, -w, len * 0.25, 0, 0)
  g.fillStyle = fill
  g.fill()
  if (edge) {
    g.strokeStyle = edge
    g.lineWidth = 2
    g.stroke()
  }
  g.restore()
}

export function bloom(g: G, x: number, y: number, r: number, cols: string[]) {
  for (let i = 0; i < 8; i++) petal(g, x, y, r, r * 0.4, (i / 8) * Math.PI * 2, cols[0], cols[2])
  for (let i = 0; i < 8; i++) petal(g, x, y, r * 0.6, r * 0.24, (i / 8) * Math.PI * 2 + Math.PI / 8, cols[1])
  g.beginPath()
  g.arc(x, y, r * 0.18, 0, Math.PI * 2)
  g.fillStyle = cols[2]
  g.fill()
}

/** A curling rumi vine: spiral stem with split leaves. */
export function scroll(g: G, x: number, y: number, r: number, dir: number, a0: number, stem: string, leaf: string, w: number) {
  g.beginPath()
  const pts: [number, number, number][] = []
  for (let i = 0; i <= 40; i++) {
    const t = i / 40
    const a = a0 + dir * t * Math.PI * 2.4
    const rr = r * (1 - t * 0.78)
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr, a])
  }
  pts.forEach(([px, py], i) => g[i ? 'lineTo' : 'moveTo'](px, py))
  g.strokeStyle = stem
  g.lineWidth = w
  g.lineCap = 'round'
  g.stroke()
  for (let i = 4; i < 36; i += 6) {
    const [px, py, a] = pts[i]
    petal(g, px, py, r * 0.34 * (1 - i / 55), r * 0.09, a + dir * 0.5 - Math.PI / 2, leaf)
  }
}

export interface Palette {
  ground: string
  stem: string
  leaf: string
  flower: string[]
  gold: string
}

export const IVORY: Palette = { ground: '#c9d3dc', stem: '#2b4a7c', leaf: '#3f679b', flower: ['#1f3b72', '#e8ecef', '#b88a35'], gold: '#b88f3a' }
export const CRIMSON: Palette = { ground: '#6e1a1c', stem: '#e0b451', leaf: '#c89838', flower: ['#e9dcc0', '#1f3f78', '#e6bd5c'], gold: '#e0b451' }
export const NIGHTBLUE: Palette = { ground: '#14244a', stem: '#dcae4c', leaf: '#b98b32', flower: ['#d9cbaa', '#9b2a24', '#eac568'], gold: '#e0b451' }

/** Symmetrical palace ornament: one quadrant painted, then mirrored, so it tiles and reads as designed. */
export function arabesque(p: Palette, seed = 1, rx = 1, ry = 1) {
  const Q = 512
  const [q, g] = canvas(Q, Q)
  const r = rng(seed)
  g.fillStyle = p.ground
  g.fillRect(0, 0, Q, Q)
  scroll(g, 150, 160, 140, 1, r() * 6, p.stem, p.leaf, 7)
  scroll(g, 370, 370, 130, -1, r() * 6, p.stem, p.leaf, 7)
  scroll(g, 390, 130, 100, -1, r() * 6, p.stem, p.leaf, 5)
  scroll(g, 130, 395, 96, 1, r() * 6, p.stem, p.leaf, 5)
  for (let i = 0; i < 26; i++) bloom(g, 30 + r() * (Q - 60), 30 + r() * (Q - 60), 9 + r() * 13, p.flower)
  bloom(g, 150, 160, 44, p.flower)
  bloom(g, 370, 370, 38, p.flower)
  // half motifs on the mirror lines join into full ones
  bloom(g, 0, 0, 92, p.flower)
  bloom(g, Q, Q, 70, p.flower)
  bloom(g, Q, 0, 44, p.flower)
  bloom(g, 0, Q, 44, p.flower)
  g.strokeStyle = p.gold
  g.lineWidth = 4
  for (const rr of [112, 126]) {
    g.beginPath()
    g.arc(0, 0, rr, 0, Math.PI / 2)
    g.stroke()
  }
  const [c, o] = canvas(Q * 2, Q * 2)
  for (const [sx, sy] of [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ]) {
    o.save()
    o.translate(Q, Q)
    o.scale(sx, sy)
    o.drawImage(q, -Q, -Q)
    o.restore()
  }
  return finish(new THREE.CanvasTexture(c), rx, ry)
}

/** A gilded, painted coffer for ceilings (one square per repeat). */
export function coffer(rx = 1, ry = 1) {
  const S = 1024
  const [c, g] = canvas(S, S)
  const inner = arabesque(CRIMSON, 7).image as HTMLCanvasElement
  const blue = arabesque(NIGHTBLUE, 3).image as HTMLCanvasElement
  g.drawImage(blue, 0, 0, S, S)
  const star = (rad: number, inset: number) => {
    g.beginPath()
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI * 2
      const q = rad * (i % 2 ? inset : 1)
      g.lineTo(S / 2 + Math.cos(a) * q, S / 2 + Math.sin(a) * q)
    }
    g.closePath()
  }
  g.save()
  star(S * 0.44, 0.8)
  g.clip()
  g.drawImage(inner, 0, 0, S, S)
  g.restore()
  const beam = (w: number, col: string) => {
    g.strokeStyle = col
    g.lineWidth = w
    star(S * 0.44, 0.8)
    g.stroke()
    g.strokeRect(w / 2, w / 2, S - w, S - w)
  }
  beam(44, '#6b4a17')
  beam(30, '#d9ab4a')
  beam(8, '#f4d98a')
  for (let i = 0; i < 40; i++) {
    const t = (i + 0.5) / 40
    for (const [x, y] of [
      [t * S, 15],
      [t * S, S - 15],
      [15, t * S],
      [S - 15, t * S],
    ]) {
      g.fillStyle = '#7a1c1a'
      g.beginPath()
      g.arc(x, y, 6, 0, Math.PI * 2)
      g.fill()
    }
  }
  return finish(new THREE.CanvasTexture(c), rx, ry)
}

/** Carved and gilded moulding: palmettes and pearls, with a matching bump. */
export function gilding(rx = 1) {
  const W = 1024
  const H = 128
  const draw = (height: boolean) => {
    const [c, g] = canvas(W, H)
    const v = (col: string, l: number) => (height ? `rgb(${l},${l},${l})` : col)
    g.fillStyle = v('#9c742c', 60)
    g.fillRect(0, 0, W, H)
    for (let x = 0; x <= W; x += 128) {
      for (let i = -3; i <= 3; i++) petal(g, x, H - 26, 72 - Math.abs(i) * 9, 11, Math.PI + i * 0.36, v('#e8c063', 215), v('#7a5518', 90))
      bloom(g, x + 64, H / 2 + 4, 26, [v('#e2b654', 200), v('#f6dc92', 235), v('#8a6420', 110)])
    }
    for (const y of [9, H - 9]) {
      g.fillStyle = v('#f0cd74', 200)
      g.fillRect(0, y - 8, W, 16)
      for (let x = 8; x < W; x += 16) {
        g.fillStyle = v('#fbe6a6', 255)
        g.beginPath()
        g.arc(x, y, 6, 0, Math.PI * 2)
        g.fill()
      }
    }
    return c
  }
  return {
    map: finish(new THREE.CanvasTexture(draw(false)), rx, 1),
    bump: finish(new THREE.CanvasTexture(draw(true)), rx, 1, false),
  }
}

/** Gilded window lattice, transparent between the bars. */
export function lattice() {
  const W = 512
  const H = 768
  const [c, g] = canvas(W, H)
  g.strokeStyle = '#c99a3c'
  g.lineWidth = 11
  for (let x = 0; x <= W; x += 128) {
    for (let y = 0; y <= H; y += 128) {
      g.beginPath()
      g.arc(x + 64, y + 64, 56, 0, Math.PI * 2)
      g.stroke()
      g.beginPath()
      g.moveTo(x + 64, y)
      g.lineTo(x + 128, y + 64)
      g.lineTo(x + 64, y + 128)
      g.lineTo(x, y + 64)
      g.closePath()
      g.stroke()
    }
  }
  g.lineWidth = 22
  g.strokeRect(0, 0, W, H)
  return finish(new THREE.CanvasTexture(c), 1, 1)
}
