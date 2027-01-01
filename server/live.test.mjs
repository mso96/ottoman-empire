import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LABELS, liveConfig, liveCourt } from './live.mjs'
import { VOICES } from './voice.mjs'

test('the live court can keep quiet, asks before acting and records no voice', () => {
  const c = liveConfig(VOICES)
  const { prompt } = c.conversation_config.agent
  const names = prompt.tools.map((t) => t.name)
  // beside `tools`, `built_in_tools` is silently ignored by the service
  assert.ok(names.includes('skip_turn') && names.includes('end_call') && !prompt.built_in_tools)
  assert.ok(names.includes('emir_hazirla') && names.includes('emri_gonder'))
  assert.equal(c.conversation_config.tts.supported_voices.length, Object.keys(LABELS.tr).length)
  assert.equal(c.platform_settings.auth.enable_auth, true)
  assert.equal(c.platform_settings.privacy.record_voice, false)
})

test('each language has its own court, and neither speaks the other', () => {
  const [tr, en] = ['tr', 'en'].map((l) => liveConfig(VOICES, l))
  assert.notEqual(tr.name, en.name)
  assert.deepEqual([tr, en].map((c) => c.conversation_config.agent.language), ['tr', 'en'])
  assert.doesNotMatch(JSON.stringify(en), /[ğışĞİŞ]|Hünkâr|Sadrazam|Defterdar|Muneccim|Cellat/)
  assert.match(JSON.stringify(en), /Grand Vizier/)
  assert.deepEqual(Object.values(LABELS.tr), Object.values(LABELS.en))
  assert.doesNotMatch(tr.conversation_config.agent.prompt.prompt, /Grand Vizier|Executioner|my Sultan/)
})

test('the agent is made once, and only the signed address leaves the server', async () => {
  const calls = []
  const srv = createServer((req, res) => {
    calls.push(`${req.method} ${req.url}`)
    res.end(JSON.stringify(req.url.includes('signed') ? { signed_url: 'wss://x' } : { agent_id: 'a1' }))
  }).listen(0)
  await new Promise((r) => srv.once('listening', r))
  const open = liveCourt('KEY', VOICES, { api: `http://127.0.0.1:${srv.address().port}`, file: join(mkdtempSync(join(tmpdir(), 'live-')), 'live.json') })
  const [a] = await Promise.all([open(), open()])
  await open()
  assert.equal(calls.filter((c) => c.startsWith('POST')).length, 1)
  // the English court is another one, made when it is first needed
  await open('en')
  await open('en')
  srv.close()
  assert.equal(calls.filter((c) => c.startsWith('POST')).length, 2)
  assert.equal(calls.filter((c) => c.startsWith('PATCH')).length, 0)
  assert.equal(a.url, 'wss://x')
  assert.ok(!JSON.stringify(a).includes('KEY'))
})
