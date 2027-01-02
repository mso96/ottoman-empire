import * as THREE from 'three'
import { asset } from '../env'

const loader = new THREE.TextureLoader()
const pictures = new Map<string, { first: THREE.Texture; copies: THREE.Texture[] }>()

/** A picture from public/, laid `rx` by `ry` times over a thing. However many ways it is laid, the graphics card keeps it once. */
export function picture(url: string, rx: number, ry: number, { colour, fine }: { colour: boolean; fine: number }) {
  const dress = (t: THREE.Texture) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(rx, ry)
    t.anisotropy = fine
    if (colour) t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  const known = pictures.get(url)
  if (known) {
    const copy = dress(known.first.clone())
    if (known.first.image) copy.needsUpdate = true
    else known.copies.push(copy)
    return copy
  }
  const copies: THREE.Texture[] = []
  const first = dress(loader.load(asset(url), () => copies.forEach((c) => (c.needsUpdate = true))))
  pictures.set(url, { first, copies })
  return first
}
