// Puts the web page's heavy files (models, pictures, voices) on Cloudflare Pages, which sends them for nothing however
// many people come, and writes into .env.demo where they lie. The page itself stays where it is, with copies of its own.
//   npm run files     builds the page, uploads its files, builds it again with their address
// Needs `npx wrangler login` once. Every upload keeps its own address, so a page that is open now does not lose its files.
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { stamp } from './stamp.mjs'

const PROJECT = process.env.FILES_PROJECT ?? 'ottoman-empire-files'
const FOLDERS = ['art', 'hdri', 'lite', 'models', 'props', 'tex2k', 'voices']
const dir = mkdtempSync(join(tmpdir(), 'files-'))
for (const f of FOLDERS) cpSync(join('dist-demo', f), join(dir, f), { recursive: true })
writeFileSync(join(dir, 'ok.txt'), 'ok\n')
// any page may use them, and they never change under this address. Only some kinds of file are packed on the way: these are sent as one of them
writeFileSync(
  join(dir, '_headers'),
  ['/*', '  Access-Control-Allow-Origin: *', '  Cache-Control: public, max-age=31536000, immutable', ...['glb', 'bin', 'hdr', 'gltf'].flatMap((kind) => [`/*.${kind}`, '  ! Content-Type', '  Content-Type: application/x-protobuf']), ''].join('\n'),
)
const wrangler = (...args) => {
  const r = spawnSync('npx', ['--yes', 'wrangler@latest', 'pages', ...args], { encoding: 'utf8', env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' } })
  if (r.status) throw new Error(r.stdout + r.stderr)
  return r.stdout + r.stderr
}
if (!wrangler('project', 'list').includes(` ${PROJECT} `)) wrangler('project', 'create', PROJECT, '--production-branch', 'main', '--force')
const at = wrangler('deploy', dir, '--project-name', PROJECT, '--branch', 'main', '--commit-dirty=true').match(/https:\/\/[\w-]+\.[\w-]+\.pages\.dev/)?.[0]
if (!at) throw new Error('No address came back')
rmSync(dir, { recursive: true })

// is it really there? one of each, as a browser would ask
const some = FOLDERS.map((f) => `${f}/${readdirSync(join('dist-demo', f), { recursive: true }).find((n) => /\.\w+$/.test(n))}`)
for (let i = 0; ; i++) {
  const bad = []
  for (const f of ['ok.txt', ...some]) {
    const r = await fetch(`${at}/${f}`).catch(() => null)
    const size = r?.ok && r.headers.get('access-control-allow-origin') === '*' ? (await r.arrayBuffer()).byteLength : -1
    if (size !== (f === 'ok.txt' ? 3 : readFileSync(join('dist-demo', f)).length)) bad.push(f)
  }
  if (!bad.length) break
  // a new address takes a moment to be known, the very first one a few minutes
  if (i === 60) throw new Error(`Not there: ${bad.join(', ')}`)
  await new Promise((r) => setTimeout(r, 3000))
}
const env = readFileSync('.env.demo', 'utf8').replace(/\n*(# where its heavy files.*\n)?VITE_FILES.*(\n|$)/g, '\n').trimEnd()
writeFileSync('.env.demo', `${env}\n# where its heavy files lie, and of which files those are the copies (npm run files)\nVITE_FILES=${at}\nVITE_FILES_OF=${stamp()}\n`)
console.log(at)
