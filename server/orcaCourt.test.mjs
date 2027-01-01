// node --test server/   (a stand-in `orca`, so no real agent hears any of this)
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isYesNo, leadIn, STOP, orcaCourt, plain, question } from './orcaCourt.mjs'

const dir = mkdtempSync(join(tmpdir(), 'court-'))
const state = join(dir, 'state.json')
const sent = join(dir, 'sent.json')
const cli = join(dir, 'orca')
writeFileSync(cli, `#!/usr/bin/env node
const fs = require('fs'), a = process.argv.slice(2), st = JSON.parse(fs.readFileSync(${JSON.stringify(state)}))
const out = (result) => console.log(JSON.stringify({ ok: true, result }))
if (a[1] === 'list') out({ agents: st.agents })
if (a[1] === 'read') out({ entries: st.entries })
if (a[1] === 'send') { fs.writeFileSync(${JSON.stringify(sent)}, JSON.stringify(a)); out({ status: 'accepted', receipt: { requestId: 'r1' } }) }
if (a[1] === 'wait') { out(st.wait); process.exitCode = st.wait.status === 'done' ? 0 : 2 }
`, { mode: 0o755 })
const agent = (id, s = 'done') => ({ orcaSessionId: id, kind: 'chat', agent: 'claude', state: s, workspace: `ws-${id}`, title: `Work ${id}`, updatedAt: Date.now() })
const base = { agents: [agent('a', 'working'), agent('b')], entries: [{ kind: 'message', role: 'user', text: 'do it' }, { kind: 'message', role: 'assistant', text: 'Built it. Shall I ship it?' }], wait: { status: 'done', outcome: 'success' } }
const set = (p = {}) => writeFileSync(state, JSON.stringify({ ...base, ...p }))
set()

const handler = orcaCourt(cli, { file: join(dir, 'court.json'), pollMs: 150, quickReplyMs: 1000 })
const server = createServer((q, s) => handler(q, s, () => s.end('app')))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const url = `http://127.0.0.1:${server.address().port}/court`
const post = (path, body, headers = {}) => fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) })
test.after(() => (server.closeAllConnections(), server.close()))

test('seats real agents and leaves the rest empty', async () => {
  const l = await (await fetch(`${url}/agents`)).json()
  assert.deepEqual(l.map((a) => a.status), ['working', 'working', 'done', 'idle', 'idle', 'idle'])
  assert.equal(l[1].real.sessionId, 'a')
  assert.equal(l[3].real, null)
})
test('a message goes out word for word and the answer comes back', async () => {
  const text = `-x "quotes" $(rm) 'and' \`ticks\``
  const r = await (await post('/agents/mimar/messages', { text })).json()
  const args = JSON.parse(readFileSync(sent))
  assert.equal(args[3], 'orca_session_id:a')
  assert.equal(args[5], ` ${text}`)
  assert.equal(r.text, 'Built it. Shall I ship it?')
})
test('a slow agent answers later', async () => {
  set({ wait: { status: 'timed_out', stage: 'running' } })
  assert.match((await (await post('/agents/mimar/messages', { text: 'hi' })).json()).text, /I am on it/)
  set()
})
test('no order without an agent behind it, and none from other pages', async () => {
  assert.equal((await post('/fermans', { to: 'katip', text: 'x' })).status, 409)
  assert.equal((await post('/fermans', { to: 'sadrazam', text: 'x' })).status, 409)
  assert.equal((await post('/fermans', { to: 'mimar', text: 'x' }, { Origin: 'http://evil.test' })).status, 403)
  assert.equal((await fetch(`${url}/fermans`, { method: 'POST', body: '{}' })).status, 415)
})
test('an open question is a petition, answered once and only while it is open', async () => {
  const list = async () => (await fetch(`${url}/petitions`)).json()
  const [p, ...rest] = await list()
  assert.equal(rest.length, 0) // the working agent has none
  assert.deepEqual([p.agentId, p.text, p.context, p.yesNo], ['muneccim', 'Shall I ship it?', 'Built it.', true])
  assert.equal((await post(`/petitions/${encodeURIComponent('muneccim.b.1')}`, { answer: 'Evet' })).status, 409)
  assert.equal((await post(`/petitions/${encodeURIComponent('toString.b.1')}`, { answer: 'Evet' })).status, 409)
  assert.equal((await post(`/petitions/${encodeURIComponent(p.id)}`, { answer: ' ' })).status, 400)
  writeFileSync(sent, '[]')
  assert.equal((await post(`/petitions/${encodeURIComponent(p.id)}`, { answer: 'Evet, çıkar.' })).status, 200)
  assert.deepEqual(JSON.parse(readFileSync(sent)).slice(3, 6), ['orca_session_id:b', '--text', 'Evet, çıkar.'])
  assert.deepEqual(await list(), [])
  assert.equal((await post(`/petitions/${encodeURIComponent(p.id)}`, { answer: 'Evet' })).status, 409)
})
test('no petition once the Sultan has written in Orca, and none that are days old', async () => {
  const b = { ...agent('b'), updatedAt: Date.now() + 1000 }
  set({ agents: [agent('a', 'working'), b], entries: [...base.entries, { kind: 'message', role: 'user', text: 'yes' }] })
  assert.deepEqual(await (await fetch(`${url}/petitions`)).json(), [])
  set({ agents: [agent('a', 'working'), { ...b, updatedAt: Date.now() - 5 * 86_400_000 }] })
  assert.deepEqual(await (await fetch(`${url}/petitions`)).json(), [])
  set()
})
test('finishing work is announced', async () => {
  const ctl = new AbortController()
  const res = await fetch(`${url}/events`, { signal: ctl.signal })
  setTimeout(() => set({ agents: [{ ...agent('a'), updatedAt: Date.now() + 5 }, agent('b')] }), 200)
  let got = ''
  for await (const c of res.body) if ((got += Buffer.from(c)).includes('"type":"petition"')) break
  ctl.abort()
  assert.match(got, /"type":"notice","agentId":"mimar".*"finished":true/)
  assert.match(got, /"type":"petition","agentId":"mimar"/)
})
test('text is fit to speak: no markdown, no passwords', () => {
  assert.equal(plain('**Açıldı**: https://a.b.com/x (şifre aynı: poke-837f). Use `my_var`.'), 'Açıldı: a.b.com (şifre aynı: •••). Use my_var.')
  assert.equal(plain('API key: `abc123` and sk-ant-REDACTED'), 'API key: ••• and •••')
  assert.equal(plain('- **Şifre:** `poke-837f`\n- **Password**: hunter2'), 'Şifre: ••• Password: •••')
  assert.equal(question('Done.\n\nGeçeyim mi?'), 'Geçeyim mi?')
  assert.equal(question('Is it? Yes.'), null)
  assert.equal(leadIn('Testler geçti.\n\nYayınlayayım mı?'), 'Testler geçti.')
  assert.equal(leadIn('- bir\n- iki\n\nYayınlayayım mı?'), '')
  assert.deepEqual(['Yayınlayayım mı?', 'A mı yoksa B mi?', 'Hangisi olsun?', 'Shall I?', 'Bu nesne kalsın mı?'].map(isYesNo), [true, false, false, true, true])
})

test('the Cellat stops only who is working, sends away without deleting, and pardons', async () => {
  set()
  const all = async () => (await fetch(`${url}/subjects`)).json()
  const before = await all()
  const b = before.find((s) => s.sessionId === 'b')
  assert.deepEqual([b.workspace, b.away, !!b.seat], ['ws-b', false, true])
  writeFileSync(sent, '[]')
  assert.deepEqual(await (await post('/subjects/b', { do: 'stop' })).json(), { told: false })
  assert.equal(readFileSync(sent, 'utf8'), '[]') // at rest: nothing is said to it
  assert.deepEqual(await (await post('/subjects/a', { do: 'stop' })).json(), { told: true })
  assert.deepEqual(JSON.parse(readFileSync(sent)).slice(2, 7), ['--id', 'orca_session_id:a', '--text', STOP.en, '--now'])
  assert.equal((await post('/subjects/a', { do: 'delete' })).status, 400)
  assert.equal((await post('/subjects/nobody', { do: 'stop' })).status, 404)
  await post('/subjects/b', { do: 'remove' })
  const gone = (await all()).find((s) => s.sessionId === 'b')
  assert.deepEqual([gone.away, gone.seat], [true, null])
  const seated = async () => (await (await fetch(`${url}/agents`)).json()).some((x) => x.real?.sessionId === 'b')
  assert.equal(await seated(), false)
  await post('/subjects/b', { do: 'pardon' })
  assert.equal(await seated(), true)
})

test('the palace answers in the language that was asked for, and never in both', async () => {
  set()
  const read = async (path) => (await fetch(url + path)).text()
  const [tr, en, unsaid] = await Promise.all([read('/agents?lang=tr'), read('/agents?lang=en'), read('/agents')])
  assert.match(tr, /Henüz ajan yok/)
  assert.match(tr, /Ülkenin hâli/)
  assert.doesNotMatch(tr, /No agent|At work|State of|Nothing said|Still working|You asked/)
  assert.match(en, /No agent yet/)
  assert.doesNotMatch(en, /[ğışĞİŞ]/)
  assert.equal(JSON.parse(unsaid)[3].note, 'No agent yet')
  for (const l of [tr, en]) assert.doesNotMatch(l, /"tr":|"en":/)
  const council = await (await post('/divan?lang=tr', {})).json()
  assert.match(council.speeches.map((s) => s.line).join(' '), /üzerinde çalışıyorum/)
  assert.doesNotMatch(JSON.stringify(council), /I am at work|"tr":/)
  const refused = async (q) => (await (await post(`/fermans${q}`, { to: 'katip', text: 'x' })).json()).error
  assert.match(await refused('?lang=tr'), /henüz bir ajan taşımıyor/)
  assert.match(await refused(''), /carries no agent yet/)
  // two pages open at once, each in its own language
  const ctl = new AbortController()
  const until = async (q) => {
    let got = ''
    for await (const c of (await fetch(`${url}/events${q}`, { signal: ctl.signal })).body) if ((got += Buffer.from(c)).includes('"finished":true')) return got
  }
  const pages = Promise.all([until('?lang=tr'), until('?lang=en')])
  await new Promise((r) => setTimeout(r, 250))
  set({ agents: [{ ...agent('a'), updatedAt: Date.now() + 9 }, agent('b')] })
  const [inTurkish, inEnglish] = await pages
  ctl.abort()
  assert.match(inTurkish, /ws-a işi bitti/)
  assert.match(inEnglish, /ws-a is finished/)
  assert.doesNotMatch(inTurkish + inEnglish, /"tr":/)
  set()
})

test('the Sadrazam answers with his own mind, knows the work, and sends nothing to agents', async (t) => {
  let asked
  const answers = ['Önce Mimar, Hünkârım.']
  const own = orcaCourt(cli, { file: join(dir, 'court2.json'), pollMs: 150, ask: async (...of) => ((asked = of), answers.pop() ?? Promise.reject(new Error('down'))) })
  const s = createServer((q, r) => own(q, r, () => r.end()))
  await new Promise((r) => s.listen(0, '127.0.0.1', r))
  t.after(() => (s.closeAllConnections(), s.close()))
  const say = (text, q = '?lang=tr') => fetch(`http://127.0.0.1:${s.address().port}/court/agents/sadrazam/messages${q}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) }).then((r) => r.json())
  const before = readFileSync(sent, 'utf8')
  assert.equal((await say('önce ne yapayım?')).text, 'Önce Mimar, Hünkârım.')
  assert.equal(asked[0], 'önce ne yapayım?')
  assert.match(asked[1], /Mimar Sinan: .*ws-a/)
  assert.equal(asked[2], 'tr')
  assert.match((await say('peki?')).text, /Emir vermek için/)
  assert.match((await say('and now?', '?lang=en')).text, /agents serve you/)
  assert.match(asked[1], /Architect Sinan: .*ws-a/)
  assert.doesNotMatch(asked[1], /Mimar Sinan|Sadrazam|Hazine/)
  assert.equal(readFileSync(sent, 'utf8'), before)
})
