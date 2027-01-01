// The packaged palace: one small web server on this computer that shows the built page and lets it reach the agents.
// Keys and everything it remembers stay in ~/.ottoman, readable by you alone.
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createReadStream, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { homedir } from 'node:os'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { connector } from './connect.mjs'
import { goldCounter } from './gold.mjs'
import { fromPalace, json, orcaCourt } from './orcaCourt.mjs'
import { langOf, refusal, why } from './tongues.mjs'
import { vizier } from './vizier.mjs'
import { courtVoice } from './voice.mjs'

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream', '.bin': 'application/octet-stream', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm', '.woff2': 'font/woff2' }
/** Asks each service whether it knows the key, before the key is kept. */
const TRY = {
  elevenlabs: { url: 'https://api.elevenlabs.io/v1/models', head: (k) => ({ 'xi-api-key': k }) },
  openai: { url: 'https://api.openai.com/v1/models', head: (k) => ({ Authorization: `Bearer ${k}` }) },
}

export function palace(source, { home = process.env.OTTOMAN_HOME ?? join(homedir(), '.ottoman'), dist = fileURLToPath(new URL('../dist', import.meta.url)), check = tryKey, claude = null } = {}) {
  mkdirSync(home, { recursive: true, mode: 0o700 })
  const keysFile = join(home, 'keys.json')
  let kept = {}
  try {
    kept = JSON.parse(readFileSync(keysFile, 'utf8'))
  } catch {
    /* first run */
  }
  const keep = (more) => {
    kept = { ...kept, ...more }
    writeFileSync(keysFile, JSON.stringify(kept, null, 2) + '\n', { mode: 0o600 })
    chmodSync(keysFile, 0o600)
    wire()
  }
  const gate = claude ? connector(claude, home) : null
  let mind = null
  let voice = null
  function wire() {
    mind = kept.openai ? vizier(kept.openai) : null
    voice = kept.elevenlabs ? courtVoice(kept.elevenlabs, { dir: join(home, 'voices'), liveFile: join(home, 'live.json') }) : null
  }
  wire()
  const court = orcaCourt(source, {
    file: join(home, 'court.json'),
    gold: goldCounter({ file: join(home, 'gold.json') }),
    ask: (q, state, lang) => (mind ? mind(q, state, lang) : Promise.resolve(null)),
  })

  const reply = (res, code, data) => {
    res.writeHead(code, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(data))
  }
  async function setup(req, res) {
    // keys go in here and never come out again
    if (!fromPalace(req)) return reply(res, 403, { error: 'Not from the palace' })
    if (req.method === 'POST') {
      if (!/^application\/json/.test(req.headers['content-type'] ?? '')) return reply(res, 415, { error: 'JSON only' })
      try {
        const body = await json(req)
        for (const name of Object.keys(TRY)) {
          if (!(name in body)) continue
          const key = String(body[name] ?? '').trim()
          if (key) await check(name, key)
          keep({ [name]: key || undefined })
        }
        if (gate && typeof body.comes === 'boolean') await (body.comes ? gate.connect() : gate.disconnect())
        if (body.ready) keep({ ready: true })
      } catch (e) {
        return reply(res, e.status ?? 502, { error: why(e, langOf(req)) })
      }
    }
    const agents = await source.list().then((l) => l.length, () => null)
    reply(res, 200, { source: source.label, agents, elevenlabs: !!kept.elevenlabs, openai: !!kept.openai, comes: gate ? gate.connected() : null })
  }
  function page(req, res) {
    const path = decodeURIComponent(new URL(req.url, 'http://palace').pathname)
    let file = normalize(join(dist, path === '/' ? 'index.html' : path))
    // the packed palace keeps its pictures as WebP (tools/slim.mjs)
    if (/\.(jpe?g|png)$/.test(file) && !existsSync(file)) file = file.slice(0, -extname(file).length) + '.webp'
    if (!file.startsWith(dist + sep) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404)
      return res.end('No such door')
    }
    if (file === join(dist, 'index.html')) {
      const about = { court: '/court', voice: kept.elevenlabs ? '/voice' : null, source: source.label, ready: !!kept.ready }
      res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-store' })
      return res.end(readFileSync(file, 'utf8').replace('<head>', `<head><script>window.__OTTOMAN=${JSON.stringify(about).replace(/</g, '\\u003c')}</script>`))
    }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Content-Length': statSync(file).size, 'Cache-Control': path.startsWith('/assets/') ? 'max-age=31536000, immutable' : 'no-cache' })
    createReadStream(file).pipe(res)
  }

  return createServer((req, res) => {
    const gone = () => reply(res, 404, { error: 'No such door' })
    const at = req.url.split('?')[0]
    if (at === '/setup') return void setup(req, res)
    if (at.startsWith('/court')) return void court(req, res, gone)
    if (at.startsWith('/voice')) return void (voice ? voice(req, res, gone) : gone())
    try {
      page(req, res)
    } catch {
      gone()
    }
  })
}

async function tryKey(name, key) {
  const r = await fetch(TRY[name].url, { headers: TRY[name].head(key), signal: AbortSignal.timeout(12_000) }).catch(() => null)
  if (!r) throw refusal('Hizmete ulaşılamadı. İnternet bağlantınız açık mı?', 'The service could not be reached. Are you online?', 502)
  if (r.status === 401 || r.status === 403) throw refusal('Bu anahtar kabul edilmedi. Boşluksuz olarak yeniden kopyalayın.', 'This key is not accepted. Copy it again, without spaces.', 400)
}
