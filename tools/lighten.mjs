// Takes the weight off the models for good: node tools/lighten.mjs [file…]   (without a file: all of public/models and public/props)
// As they come out of Blender or from Poly Haven they are made for a still picture: 98,000 triangles, 18 separate parts and a
// 2048 px photograph of the teeth for a man who stands as tall as a hand on the screen. A page that draws twelve of them sixty
// times a second needs them lighter. A model that has been through here carries a mark and is left alone the next time.
import { existsSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Logger, NodeIO, TextureInfo } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, prune, reorder, sparse, textureCompress } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'

const MARK = 'lightened'

// How much of each part's triangles may stay, by the name of its material. Faces and hands are looked at from two metres.
const PERSON = { Skin: 0.62, Beard: 0.6, FurHair: 0.6, Lashes: 1, Brows: 1, Eyes: 0.4, Teeth: 0.35, Tongue: 0.5, RobeInner: 0.34, RobeOuter: 0.38, Muslin: 0.36, Gold: 0.8, Emerald: 1, Ruby: 1, Plume: 1, '*': 0.4 }
// the guards stand at the doors and never speak
const GUARD = { Skin: 0.3, Beard: 0.7, Lashes: 0, Brows: 1, Eyes: 0.12, Teeth: 0, Tongue: 0, RobeInner: 0.17, RobeOuter: 0.22, Muslin: 0.2, Gold: 0.5, '*': 0.25 }
// [share that stays, greatest error as a part of the whole], and the widest a picture may be
const PROPS = {
  treasure_chest: { keep: 0.17, error: 0.004, px: 1024 },
  Chandelier_03: { keep: 0.2, error: 0.01, px: 1024 },
  antique_ceramic_vase_01: { keep: 0.35, error: 0.003, px: 1024 },
  brass_vase_01: { keep: 0.13, error: 0.004, px: 1024 },
  brass_candleholders: { keep: 0.25, error: 0.005, px: 512 },
  brass_goblets: { keep: 0.4, error: 0.005, px: 512 },
  brass_pot_01: { keep: 0.5, error: 0.004, px: 512 },
  brass_vase_02: { keep: 0.35, error: 0.004, px: 512 },
  brass_vase_03: { keep: 0.7, error: 0.004, px: 512 },
}
// Stone, plaster and velvet lie in tiles of a metre or two. Only what is looked at from close by keeps its 2048 px.
const SURFACE = /^(marble_tiles_diff|dungeon_\w+)$/

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

const at = join(dirname(fileURLToPath(import.meta.url)), '..', 'public')
const all = () => [...readdirSync(join(at, 'models')).filter((f) => f.endsWith('.glb')).map((f) => join(at, 'models', f)), ...readdirSync(join(at, 'props')).map((d) => join(at, 'props', d, `${d}.gltf`)).filter(existsSync)]
const given = process.argv.slice(2)
for (const file of given.length ? given : all()) await lighten(file)
if (!given.length)
  for (const f of readdirSync(join(at, 'tex2k')).filter((f) => f.endsWith('.jpg') && !SURFACE.test(f.slice(0, -4)))) {
    const file = join(at, 'tex2k', f)
    if ((await sharp(file).metadata()).width <= 1024) continue
    writeFileSync(file, await sharp(file).resize(1024, 1024, { fit: 'fill' }).jpeg({ quality: 90, chromaSubsampling: '4:4:4' }).toBuffer())
    console.log(`${f}: 1024 px`)
  }

async function lighten(file) {
  const name = basename(file).replace(/\.\w+$/, '')
  const doc = (await io.read(file)).setLogger(new Logger(Logger.Verbosity.ERROR))
  const root = doc.getRoot()
  const asset = root.getAsset()
  if (asset.extras?.[MARK]) return console.log(`${name}: already light`)
  const before = count(root)
  const person = root.listSkins().length > 0
  const guard = /^guard/.test(name)
  const prop = PROPS[name]
  if (person) {
    still(root)
    const keep = guard ? GUARD : PERSON
    for (const { mesh, prim, material } of primitives(root)) {
      const share = keep[material.getName()] ?? keep['*']
      if (!share) {
        mesh.removePrimitive(prim)
        prim.dispose()
      } else if (share < 1) simplify(prim, share, guard ? 0.02 : 0.006)
    }
    // the flat-coloured small things share one picture of their colours, and so one draw
    if (guard) for (const m of root.listMaterials()) if (/Muslin|Trousers/.test(m.getName())) m.setNormalTexture(null)
    await palette(doc)
    await doc.transform(
      shrink(/teeth/i, 256),
      shrink(/_eye/i, 512),
      shrink(/skin_n$/i, guard ? 512 : 1024),
      ...(guard ? [shrink(/skin$/i, 1024)] : []),
    )
  } else if (name === 'mahkum') {
    for (const { prim, material } of primitives(root)) simplify(prim, { CSkin: 0.5, CBeard: 0.55, CLinen: 0.4, CRope: 0.4 }[material.getName()] ?? 1, 0.004)
  } else if (prop) {
    for (const { prim } of primitives(root)) simplify(prim, prop.keep, prop.error)
    for (const m of root.listMaterials()) seeThrough(m)
    await doc.transform(shrink(/./, prop.px))
  }
  // what nobody points to any more goes, and the rest is put in the order a graphics card reads fastest
  await doc.transform(dedup(), prune({ keepExtras: true, keepLeaves: true }), reorder({ encoder: MeshoptEncoder, target: 'performance' }), sparse())
  asset.extras = { ...asset.extras, [MARK]: 1 }
  const size = statSync(file).size
  await io.write(file, doc)
  const after = count(root)
  console.log(`${name}: ${before.triangles} → ${after.triangles} triangles, ${before.parts} → ${after.parts} parts, ${before.tracks} → ${after.tracks} tracks, ${(size / 1e6).toFixed(1)} → ${(statSync(file).size / 1e6).toFixed(1)} MB`)
}

function primitives(root) {
  return root.listMeshes().flatMap((mesh) => mesh.listPrimitives().map((prim) => ({ mesh, prim, material: prim.getMaterial() })))
}

function count(root) {
  const prims = primitives(root)
  return {
    triangles: prims.reduce((n, { prim }) => n + prim.getIndices().getCount() / 3, 0),
    parts: prims.length,
    tracks: root.listAnimations().reduce((n, a) => n + a.listChannels().length, 0),
  }
}

/** Joints that never move in any clip need no track: twelve people have a thousand of them to work out for every frame. */
function still(root) {
  const moves = new Map()
  const key = (c) => c.getTargetNode().getName() + ':' + c.getTargetPath()
  const channels = root.listAnimations().flatMap((a) => a.listChannels())
  for (const c of channels) {
    const node = c.getTargetNode()
    const path = c.getTargetPath()
    const rest = { translation: node.getTranslation(), rotation: node.getRotation(), scale: node.getScale() }[path]
    const out = c.getSampler().getOutput()
    const el = []
    let moved = !rest
    for (let i = 0; rest && i < out.getCount() && !moved; i++) {
      out.getElement(i, el)
      // a turn and its opposite number are the same turn
      const sign = path === 'rotation' && el.reduce((n, v, k) => n + v * rest[k], 0) < 0 ? -1 : 1
      moved = el.some((v, k) => Math.abs(v * sign - rest[k]) > 1e-4)
    }
    if (moved) moves.set(key(c), true)
  }
  for (const a of root.listAnimations())
    for (const c of a.listChannels()) {
      if (moves.has(key(c))) continue
      const s = c.getSampler()
      a.removeChannel(c)
      c.dispose()
      if (!a.listChannels().some((o) => o.getSampler() === s)) {
        a.removeSampler(s)
        s.dispose()
      }
    }
}

function read(accessor, size) {
  const n = accessor.getCount()
  const out = new Float32Array(n * size)
  const el = []
  for (let i = 0; i < n; i++) {
    accessor.getElement(i, el)
    for (let k = 0; k < size; k++) out[i * size + k] = el[k]
  }
  return out
}

/** Fewer triangles for the same shape: the corners that stay are the old ones, so skin weights and face shapes stay right. */
function simplify(prim, share, error) {
  if (share >= 1) return
  const position = read(prim.getAttribute('POSITION'), 3)
  const normal = read(prim.getAttribute('NORMAL'), 3)
  const uv = prim.getAttribute('TEXCOORD_0') && read(prim.getAttribute('TEXCOORD_0'), 2)
  const n = position.length / 3
  const extra = new Float32Array(n * 5)
  for (let i = 0; i < n; i++) {
    extra.set(normal.subarray(i * 3, i * 3 + 3), i * 5)
    if (uv) extra.set(uv.subarray(i * 2, i * 2 + 2), i * 5 + 3)
  }
  const index = new Uint32Array(prim.getIndices().getArray())
  const target = Math.ceil((index.length / 3) * share) * 3
  const [out] = MeshoptSimplifier.simplifyWithAttributes(index, position, 3, extra, 5, [0.5, 0.5, 0.5, 0.6, 0.6], null, target, error, ['RegularizeLight'])
  const [remap, unique] = MeshoptSimplifier.compactMesh(out)
  prim.getIndices().setArray(unique < 65536 ? new Uint16Array(out) : out)
  for (const part of [prim, ...prim.listTargets()])
    for (const name of part.listSemantics()) {
      const a = part.getAttribute(name)
      const size = a.getElementSize()
      const old = a.getArray()
      const now = new old.constructor(unique * size)
      for (let i = 0; i < n; i++) if (remap[i] !== 0xffffffff) for (let k = 0; k < size; k++) now[remap[i] * size + k] = old[i * size + k]
      // parts share their numbers only within themselves
      part.setAttribute(name, a.clone().setSparse(false).setArray(now))
    }
}

/** Parts of one figure that differ only in a flat colour become one part, painted from a strip with all those colours. */
async function palette(doc) {
  const root = doc.getRoot()
  const flat = (m) => m.getAlphaMode() === 'OPAQUE' && !m.listExtensions().length && !m.getBaseColorTexture() && !m.getNormalTexture() && !m.getMetallicRoughnessTexture() && !m.getEmissiveTexture()
  for (const mesh of root.listMeshes()) {
    const list = mesh.listPrimitives().filter((p) => flat(p.getMaterial()) && !p.listTargets().length)
    if (list.length < 2) continue
    const N = list.length
    const colour = Buffer.alloc(N * 3)
    const metal = Buffer.alloc(N * 3)
    const srgb = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))
    list.forEach((p, i) => {
      const m = p.getMaterial()
      m.getBaseColorFactor().slice(0, 3).forEach((v, k) => (colour[i * 3 + k] = srgb(v)))
      metal[i * 3 + 1] = Math.round(m.getRoughnessFactor() * 255)
      metal[i * 3 + 2] = Math.round(m.getMetallicFactor() * 255)
    })
    const one = doc.createPrimitive()
    const counts = list.map((p) => p.getAttribute('POSITION').getCount())
    const total = counts.reduce((a, b) => a + b, 0)
    for (const name of ['POSITION', 'NORMAL', 'JOINTS_0', 'WEIGHTS_0']) {
      const first = list[0].getAttribute(name)
      const size = first.getElementSize()
      const array = new (first.getArray().constructor)(total * size)
      let to = 0
      for (const p of list) {
        const a = p.getAttribute(name)
        if (a.getArray().constructor !== array.constructor || a.getNormalized() !== first.getNormalized()) throw new Error(`${name} comes in two kinds`)
        array.set(a.getArray(), to)
        to += a.getArray().length
      }
      one.setAttribute(name, first.clone().setArray(array))
    }
    const uv = new Float32Array(total * 2)
    const index = []
    let from = 0
    list.forEach((p, i) => {
      for (let v = 0; v < counts[i]; v++) uv.set([(i + 0.5) / N, 0.5], (from + v) * 2)
      for (const v of p.getIndices().getArray()) index.push(from + v)
      from += counts[i]
    })
    one.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uv).setBuffer(root.listBuffers()[0]))
    one.setIndices(doc.createAccessor().setType('SCALAR').setArray(total < 65536 ? new Uint16Array(index) : new Uint32Array(index)).setBuffer(root.listBuffers()[0]))
    const material = doc.createMaterial('Trim').setDoubleSided(true)
    const png = async (b) => new Uint8Array(await sharp(b, { raw: { width: N, height: 1, channels: 3 } }).png().toBuffer())
    material.setBaseColorTexture(doc.createTexture('trim').setMimeType('image/png').setImage(await png(colour)))
    material.setMetallicRoughnessTexture(doc.createTexture('trim_orm').setMimeType('image/png').setImage(await png(metal)))
    for (const info of [material.getBaseColorTextureInfo(), material.getMetallicRoughnessTextureInfo()]) info.setMagFilter(TextureInfo.MagFilter.NEAREST).setMinFilter(TextureInfo.MinFilter.NEAREST)
    for (const p of list) {
      mesh.removePrimitive(p)
      p.dispose()
    }
    mesh.addPrimitive(one.setMaterial(material))
  }
}

function shrink(pattern, px) {
  return textureCompress({ encoder: sharp, pattern, resize: [px, px], quality: 88 })
}

/** Real glass makes the page draw the whole room once more behind it. Lamp shades five metres up are as good as half clear. */
function seeThrough(material) {
  const glass = material.getExtension('KHR_materials_transmission')
  if (!glass) return
  const [r, g, b] = material.getBaseColorFactor()
  material.setExtension('KHR_materials_transmission', null).setBaseColorFactor([r, g, b, 1 - glass.getTransmissionFactor() * 0.8])
  glass.dispose()
}
