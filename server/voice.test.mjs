// The voice route against a stand-in ElevenLabs: nothing is spent.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { courtVoice, spoken } from './voice.mjs'

const asked = []
const heard = []
let broken = false
const eleven = createServer((q, s) => {
  let b = ''
  q.on('data', (d) => (b += d)).on('end', () => {
    if (q.url === '/v1/speech-to-text') {
      heard.push(b)
      return s.end(JSON.stringify({ text: ' Mimar, testleri koş. ', language_code: 'tur' }))
    }
    asked.push({ url: q.url, key: q.headers['xi-api-key'], ...JSON.parse(b) })
    s.statusCode = broken ? 401 : 200
    s.end(JSON.stringify({ audio_base64: 'QUJD', alignment: { characters: ['a'], character_start_times_seconds: [0], character_end_times_seconds: [0.1] } }))
  })
})
await new Promise((r) => eleven.listen(0, '127.0.0.1', r))
const handler = courtVoice('secret-key', { dir: mkdtempSync(join(tmpdir(), 'voice-')), api: `http://127.0.0.1:${eleven.address().port}` })
const server = createServer((q, s) => handler(q, s, () => s.end('app')))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const say = (body, headers = {}) => fetch(`http://127.0.0.1:${server.address().port}/voice`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) })
test.after(() => [eleven, server].forEach((s) => (s.closeAllConnections(), s.close())))

test('a line is spoken once and then remembered', async () => {
  const [a, b] = await Promise.all([say({ who: 'katip', text: 'Merhaba' }), say({ who: 'katip', text: 'Merhaba' })])
  assert.equal((await a.json()).audio, 'QUJD')
  assert.equal(b.status, 200)
  await say({ who: 'katip', text: 'Merhaba' })
  assert.equal(asked.length, 1)
  assert.equal(asked[0].key, 'secret-key')
})
test('passwords are not sent out to be read aloud', async () => {
  await say({ who: 'mimar', text: 'Hazır. Şifre: hunter2go tamam' })
  assert.ok(!JSON.stringify(asked).includes('hunter2go'))
})
test('strangers, unknown people and other pages get nothing', async () => {
  const n = asked.length
  assert.equal((await say({ who: 'toString', text: 'x' })).status, 400)
  assert.equal((await say({ who: 'katip', text: '' })).status, 400)
  assert.equal((await say({ who: 'katip', text: 'x' }, { Origin: 'http://evil.example' })).status, 403)
  assert.equal(asked.length, n)
})
test('a refusal is passed on without the key, and not remembered', async () => {
  broken = true
  const r = await say({ who: 'cellat', text: 'Emredersiniz' })
  assert.equal(r.status, 502)
  assert.ok(!(await r.text()).includes('secret-key'))
  broken = false
  assert.equal((await say({ who: 'cellat', text: 'Emredersiniz' })).status, 200)
})
test('the microphone is heard, from this page only', async () => {
  const hear = (body, headers = {}, q = '?lang=tr') => fetch(`http://127.0.0.1:${server.address().port}/voice/hear${q}`, { method: 'POST', headers: { 'Content-Type': 'audio/webm', ...headers }, body })
  assert.deepEqual(await (await hear('SOUND')).json(), { text: 'Mimar, testleri koş.', language: 'tur' })
  assert.ok(heard[0].includes('SOUND') && heard[0].includes('scribe_v2') && heard[0].includes('Defterdar'))
  assert.equal((await hear('SOUND', { Origin: 'http://evil.example' })).status, 403)
  assert.equal((await hear('SOUND', { 'Content-Type': 'text/plain' })).status, 415)
  assert.equal((await hear('')).status, 400)
  assert.equal(heard.length, 1)
  assert.match(heard[0], /language_code"\s+tur\s/)
  await hear('SOUND', {}, '?lang=en')
  assert.match(heard[1], /language_code"\s+eng\s/)
  assert.ok(heard[1].includes('Treasurer') && !heard[1].includes('Defterdar'))
})
test('long answers are cut at the end of a sentence', () => {
  const s = spoken('Bu bir cümle. '.repeat(60))
  assert.ok(s.length <= 420 && s.endsWith('.'))
})
