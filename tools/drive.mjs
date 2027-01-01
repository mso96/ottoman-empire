// Drives the running app in headless Chrome and takes screenshots.
//   node tools/drive.mjs <outDir> <query> <step>...
// steps: wait:ms | until:words on a button | shot:name | fps | tap:x,y | tap:words on a button | key:e | type:text | js:code   (code sees `c` = controller, `w` = walk, `m` = motion, `S` = store)
// PHONE=1: an upright phone with fingers
// MOTION=1: with the way down the hall and every fade (otherwise the page is told to keep still)
// SIZE=1920x1080: another window
// SOUND=1: with the court's voices on (the browser itself stays silent)
// MIC=file.wav: what the page hears when it opens the microphone
// BASE=http://…: another palace than the one on 5317; a built one has no modules to reach into, DEV=1 says that this one has
// BEFORE=file.js: runs in the page before its own code does
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const [out, query, ...steps] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const dir = mkdtempSync(join(tmpdir(), 'saray-'))
const port = 9300 + Math.floor(Math.random() * 600)
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--use-angle=metal', ...(process.env.MOTION ? [] : ['--force-prefers-reduced-motion']), '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--window-size=1440,897', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, ...(process.env.MIC ? ['--disable-features=AudioServiceSandbox,AudioServiceOutOfProcess', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${process.env.MIC}%noloop`] : []), 'about:blank'], { stdio: 'ignore' })
// cut short from outside: leave no browser behind
for (const sig of ['SIGALRM', 'SIGTERM', 'SIGINT']) process.on(sig, () => (chrome.kill(), process.exit(1)))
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
// after an edit Vite serves a file under another address: reach the copy the page itself runs on
const MODULE = `const module=(f)=>import(performance.getEntriesByType('resource').map((e)=>e.name).find((n)=>n.includes('/src/'+f+'.ts?t='))??'/src/'+f+'.ts');`
const js = async (code) => {
  // BASE=…: the built palace, which has no modules to reach into
  const r = await send('Runtime.evaluate', { expression: process.env.BASE && !process.env.DEV ? `(async()=>{${code}})()` : `(async()=>{${MODULE}const [c,w,m,s]=await Promise.all(['controller','walk','motion','store'].map(module));const S=s.useCourt;${code}})()`, awaitPromise: true, returnByValue: true })
  return r.exceptionDetails ? 'THROW ' + r.exceptionDetails.exception?.description : r.result?.value
}
await send('Runtime.enable')
await send('Page.enable')
if (process.env.BEFORE) await send('Page.addScriptToEvaluateOnNewDocument', { source: readFileSync(process.env.BEFORE, 'utf8') })
if (process.env.SIZE) {
  const [width, height] = process.env.SIZE.split('x').map(Number)
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
}
if (process.env.PHONE) {
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 })
}
await send('Page.navigate', { url: `${process.env.BASE ?? 'http://localhost:5317'}/?${process.env.HELP ? '' : 'nohelp&'}${process.env.SOUND ? '' : 'muted&'}${query}` })
for (const step of steps) {
  const i = step.indexOf(':')
  const [k, v] = i < 0 ? [step, ''] : [step.slice(0, i), step.slice(i + 1)]
  if (k === 'wait') await sleep(+v)
  if (k === 'until') for (let i = 0; i < 100 && !(await js(`return [...document.querySelectorAll('button')].some(b=>b.textContent.includes(${JSON.stringify(v)})&&!b.disabled&&b.getClientRects().length)`)); i++) await sleep(250)
  if (k === 'js') { const r = await js(v); if (r !== undefined) console.log(JSON.stringify(r)) }
  if (k === 'shot') writeFileSync(join(out, `${v}.jpg`), Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 86 })).data, 'base64'))
  // the keyboard itself, so that what a key writes lands where it would for a person
  if (k === 'key') {
    const one = v.length === 1
    const of = { key: v, code: one ? `Key${v.toUpperCase()}` : v, windowsVirtualKeyCode: one ? v.toUpperCase().charCodeAt(0) : { Enter: 13, Escape: 27 }[v] }
    await send('Input.dispatchKeyEvent', { type: 'keyDown', ...of, ...(one ? { text: v } : v === 'Enter' ? { text: '\r' } : {}) })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...of })
  }
  if (k === 'type') await send('Input.insertText', { text: v })
  if (k === 'tap') {
    // a real click: x,y or the words on a button
    const at = /^[\d.]+,[\d.]+$/.test(v) ? v.split(',').map(Number) : await js(`const b=[...document.querySelectorAll('button')].find(b=>b.textContent.includes(${JSON.stringify(v)})&&!b.disabled&&b.getClientRects().length);if(!b)return null;const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]`)
    if (!at) console.log('no button:', v)
    else if (process.env.PHONE) {
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at[0], y: at[1] }] })
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    } else for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 })
  }
  if (k === 'fps') console.log('fps', await js(`return new Promise(r=>{let n=0,t=performance.now();const f=()=>{n++;const d=performance.now()-t;d>4000?r(Math.round(n/d*10000)/10):requestAnimationFrame(f)};requestAnimationFrame(f)})`))
}
ws.close()
chrome.kill()
await sleep(400)
rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
process.exit(0)
