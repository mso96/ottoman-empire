// Makes the built palace light enough to download: node tools/slim.mjs [dist]
// Works on the built copy only. The originals in public/ stay as they are.
// Pictures become WebP beside their old name (server/palace.mjs hands out x.webp when x.jpg is asked for),
// models and props are packed with meshopt, which the page already knows how to open.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { extname, join, relative, sep } from 'node:path'
import { Logger, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { dedup, quantize, reorder, resample, textureCompress } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'

// --site: for a plain web host (npm run demo). Names really change to .webp, the recorded voices come along,
// and phones get a copy with smaller pictures under lite/.
const site = process.argv.includes('--site')
const dist = process.argv[2] ?? 'dist'
const lite = join(dist, 'lite')
const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]))
const size = () => files(dist).reduce((n, f) => n + statSync(f).size, 0)
const before = size()

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

/** a few at a time */
async function each(list, work, hands = 6) {
  const left = [...list]
  await Promise.all(Array.from({ length: hands }, async () => { while (left.length) await work(left.shift()) }))
}

await each(files(dist).filter((f) => /\.(glb|gltf)$/.test(f)), async (f) => {
  const doc = (await io.read(f)).setLogger(new Logger(Logger.Verbosity.ERROR))
  // one grid for the whole figure: its clothes and body share a skeleton and must not drift apart
  // without a skeleton the parts are moved by the page (the condemned man's head), so their places stay untouched
  const pattern = doc.getRoot().listSkins().length ? /.*/ : /^(?!POSITION)/
  await doc.transform(dedup(), resample(), reorder({ encoder: MeshoptEncoder }), quantize({ pattern, quantizationVolume: 'scene', quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 14, quantizeWeight: 8 }))
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER })
  await io.write(f, doc)
  if (site && f.endsWith('.glb')) {
    await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 80 }))
    mkdirSync(join(lite, 'models'), { recursive: true })
    await io.write(join(lite, relative(dist, f)), doc)
  }
})
if (site) {
  for (const f of files(join(dist, 'props')).filter((f) => f.endsWith('.gltf'))) writeFileSync(f, readFileSync(f, 'utf8').replace(/\.(jpe?g|png)"/g, '.webp"').replace(/"image\/(jpeg|png)"/g, '"image/webp"'))
  for (const d of ['props', 'art', 'tex2k']) cpSync(join(dist, d), join(lite, d), { recursive: true })
  await each(files(lite).filter((f) => /\.(jpe?g|png)$/.test(f)), async (f) => {
    const { width, height } = await sharp(f).metadata()
    // the drawings are halved; stone and cloth keep 1024 px, things that stand about 512
    const most = { props: 512, tex2k: 1024 }[relative(lite, f).split(sep)[0]]
    const by = most ? Math.min(1, most / width) : 0.5
    if (by < 1) writeFileSync(f, await sharp(f).resize({ width: Math.max(256, Math.round(width * by)), height: Math.max(256, Math.round(height * by)), fit: 'fill' }).toBuffer())
  })
  if (existsSync('demo/voices')) cpSync('demo/voices', join(dist, 'voices'), { recursive: true })
}

await each(files(dist).filter((f) => /\.(jpe?g|png)$/.test(f)), async (f) => {
  // normal maps lean on exact colour, so they are packed more gently
  const exact = /_nor_gl/.test(f)
  const out = await sharp(f).webp({ quality: exact ? 88 : 82, smartSubsample: true, effort: 6 }).toBuffer()
  if (!site && out.length >= statSync(f).size) return
  writeFileSync(f.slice(0, -extname(f).length) + '.webp', out)
  rmSync(f)
})

// what a shared link shows stays a .jpg: not every app opens the others. court.jpg lies under the picture of an empire (src/share.ts)
if (site) for (const f of ['preview.jpg', 'court.jpg']) if (existsSync(join('demo', f))) cpSync(join('demo', f), join(dist, f))

// The room's light is blurred before use: half the width lights it the same.
for (const f of files(dist).filter((f) => f.endsWith('_2k.hdr'))) writeFileSync(f, halve(readFileSync(f)))

console.log(`${(before / 1e6).toFixed(1)} MB → ${(size() / 1e6).toFixed(1)} MB`)

/** A Radiance picture at half its width and height. */
function halve(buf) {
  let at = 0
  const line = () => {
    const end = buf.indexOf(10, at)
    const s = buf.toString('latin1', at, end)
    at = end + 1
    return s
  }
  while (line() !== '') {
    /* header */
  }
  const [, h, w] = line().match(/^-Y (\d+) \+X (\d+)$/).map(Number)
  const px = new Float32Array(w * h * 3)
  const row = new Uint8Array(w * 4)
  for (let y = 0; y < h; y++) {
    if (buf[at] !== 2 || buf[at + 1] !== 2) throw new Error('Unknown kind of .hdr')
    at += 4
    for (let c = 0; c < 4; c++)
      for (let x = 0; x < w; ) {
        let n = buf[at++]
        if (n > 128) {
          n -= 128
          row.fill(buf[at++], c * w + x, c * w + x + n)
        } else {
          row.set(buf.subarray(at, at + n), c * w + x)
          at += n
        }
        x += n
      }
    for (let x = 0; x < w; x++) {
      const e = row[3 * w + x]
      const k = e ? 2 ** (e - 136) : 0
      for (let c = 0; c < 3; c++) px[(y * w + x) * 3 + c] = row[c * w + x] * k
    }
  }
  const W = w / 2
  const H = h / 2
  const out = [Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${H} +X ${W}\n`, 'latin1')]
  for (let y = 0; y < H; y++) {
    const planes = Buffer.alloc(W * 4)
    for (let x = 0; x < W; x++) {
      const rgb = [0, 1, 2].map((c) => [0, 1].flatMap((j) => [0, 1].map((i) => px[((y * 2 + j) * w + x * 2 + i) * 3 + c])).reduce((a, b) => a + b) / 4)
      const top = Math.max(...rgb)
      if (top < 1e-32) continue
      const e = Math.floor(Math.log2(top)) + 1
      rgb.forEach((v, c) => (planes[c * W + x] = Math.min(255, v * 2 ** (8 - e))))
      planes[3 * W + x] = e + 128
    }
    out.push(Buffer.from([2, 2, W >> 8, W & 255]))
    for (let c = 0; c < 4; c++)
      for (let x = 0; x < W; x += 128) {
        const part = planes.subarray(c * W + x, c * W + Math.min(W, x + 128))
        out.push(Buffer.from([part.length]), part)
      }
  }
  return Buffer.concat(out)
}
