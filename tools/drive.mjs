// Drives the running app in headless Chrome and takes screenshots.
//   node tools/drive.mjs <outDir> <query> <step>...
// steps: wait:ms | shot:name | fps | js:code   (code sees `c` = controller, `w` = walk, `m` = motion, `S` = store)
// MIC=file.wav: what the page hears when it opens the microphone
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const [out, query, ...steps] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const dir = mkdtempSync(join(tmpdir(), 'saray-'))
const port = 9300 + Math.floor(Math.random() * 600)
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--use-angle=metal', '--force-prefers-reduced-motion', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--window-size=1440,897', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, ...(process.env.MIC ? ['--disable-features=AudioServiceSandbox,AudioServiceOutOfProcess', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${process.env.MIC}%noloop`] : []), 'about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let page
for (let i = 0; i < 60 && !page; i++) {
  await sleep(250)
  page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null)
}
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((r) => (ws.onopen = r))
let n = 0
const wait = new Map()
ws.onmessage = ({ data }) => {
  const d = JSON.parse(data)
  if (d.id) wait.get(d.id)?.(d.result ?? d.error)
  if (d.method === 'Runtime.exceptionThrown') console.log('EXC', d.params.exceptionDetails.exception?.description?.slice(0, 400))
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') console.log('ERR', d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 400))
}
const send = (method, params = {}) => new Promise((r) => (wait.set(++n, r), ws.send(JSON.stringify({ id: n, method, params }))))
const js = async (code) => {
  // BASE=…: the built palace, which has no modules to reach into
  const r = await send('Runtime.evaluate', { expression: process.env.BASE ? `(async()=>{${code}})()` : `(async()=>{const [c,w,m,s]=await Promise.all(['controller','walk','motion','store'].map(f=>import('/src/'+f+'.ts')));const S=s.useCourt;${code}})()`, awaitPromise: true, returnByValue: true })
  return r.exceptionDetails ? 'THROW ' + r.exceptionDetails.exception?.description : r.result?.value
}
await send('Runtime.enable')
await send('Page.enable')
await send('Page.navigate', { url: `${process.env.BASE ?? 'http://localhost:5317'}/?nohelp&muted&${query}` })
for (const step of steps) {
  const i = step.indexOf(':')
  const [k, v] = i < 0 ? [step, ''] : [step.slice(0, i), step.slice(i + 1)]
  if (k === 'wait') await sleep(+v)
  if (k === 'js') { const r = await js(v); if (r !== undefined) console.log(JSON.stringify(r)) }
  if (k === 'shot') writeFileSync(join(out, `${v}.jpg`), Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 86 })).data, 'base64'))
  if (k === 'fps') console.log('fps', await js(`return new Promise(r=>{let n=0,t=performance.now();const f=()=>{n++;const d=performance.now()-t;d>4000?r(Math.round(n/d*10000)/10):requestAnimationFrame(f)};requestAnimationFrame(f)})`))
}
ws.close()
chrome.kill()
await sleep(400)
rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
process.exit(0)
