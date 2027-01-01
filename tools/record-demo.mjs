// Records what the court says on the web page, once and in both languages: node --env-file=.env.local tools/record-demo.mjs [--count]
// Uses ElevenLabs credits for lines that are new; the rest is already in demo/voices.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import { speakLine } from '../server/voice.mjs'

const vite = await createServer({ configFile: false, appType: 'custom', server: { middlewareMode: true, hmr: false }, logLevel: 'error' })
const { demoLines, lineId } = await vite.ssrLoadModule('/src/demoLines.ts')
const { setLang } = await vite.ssrLoadModule('/src/lang.ts')
const lines = ['tr', 'en'].flatMap((l) => (setLang(l), demoLines()))
await vite.close()
const OUT = 'demo/voices'
mkdirSync(OUT, { recursive: true })
const ids = lines.map((l) => lineId(l.who, l.text))
if (new Set(ids).size !== ids.length) throw new Error('Two lines share a name')
const fresh = lines.filter((_, i) => !existsSync(join(OUT, `${ids[i]}.json`)))
console.log(`${lines.length} lines, ${fresh.length} new, ${fresh.reduce((n, l) => n + l.text.length, 0)} characters to record`)
if (!process.argv.includes('--count')) {
  const dir = mkdtempSync(join(tmpdir(), 'voices-'))
  const waiting = [...fresh]
  const record = async () => {
    for (let l; (l = waiting.shift()); ) writeFileSync(join(OUT, `${lineId(l.who, l.text)}.json`), await speakLine(process.env.ELEVENLABS_API_KEY, l.who, l.text, dir))
  }
  // three at a time; what is recorded stays recorded if one fails
  await Promise.all([record(), record(), record()])
  rmSync(dir, { recursive: true })
  for (const f of readdirSync(OUT)) if (!ids.includes(f.slice(0, -5))) rmSync(join(OUT, f))
  writeFileSync('src/demoVoices.json', JSON.stringify(ids.sort(), null, 1) + '\n')
}
process.exit()
