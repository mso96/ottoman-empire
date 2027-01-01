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
  assert.equal(c.conversation_config.tts.supported_voices.length, Object.keys(LABELS).length)
  assert.equal(c.platform_settings.auth.enable_auth, true)
  assert.equal(c.platform_settings.privacy.record_voice, false)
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
  srv.close()
  assert.equal(calls.filter((c) => c.startsWith('POST')).length, 1)
  assert.equal(a.url, 'wss://x')
  assert.ok(!JSON.stringify(a).includes('KEY'))
})
