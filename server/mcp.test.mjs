// An agent comes before the throne by itself: the real helper, a stand-in agent and a stand-in Claude Code.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { announce, connector } from './connect.mjs'
import { orcaCourt } from './orcaCourt.mjs'

const home = mkdtempSync(join(tmpdir(), 'mcp-'))
const rows = [{ id: 'a', agent: 'claude', state: 'working', workspace: 'my-app', title: 'Build', updatedAt: Date.now() }]
const source = { label: 'Claude Code', list: async () => rows, read: async () => [], send: async () => assert.fail('nothing may be sent to a chat'), wait: async () => null, stop: async () => {} }
const handler = orcaCourt(source, { file: join(home, 'court.json'), pollMs: 100_000, gold: async () => ({}) })
const server = createServer((q, s) => handler(q, s, () => s.end()))
await new Promise((r) => server.listen(0, '::1', r)) // where Vite listens; the packaged palace is on 127.0.0.1
const url = `http://[::1]:${server.address().port}/court`
announce(server.address().port, home)
const post = (path, body, headers = {}) => fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) })

function agent(session, env = {}) {
  const p = spawn(process.execPath, [new URL('./mcp.mjs', import.meta.url).pathname], { env: { PATH: process.env.PATH, OTTOMAN_HOME: home, CLAUDE_CODE_SESSION_ID: session, CLAUDE_PROJECT_DIR: '/x/stranger', ...env }, stdio: ['pipe', 'pipe', 'inherit'] })
  const open = new Map()
  let n = 0
  createInterface({ input: p.stdout }).on('line', (l) => { const m = JSON.parse(l); open.get(m.id)?.(m) })
  const ask = (method, params) => new Promise((r) => (open.set(++n, r), p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n')))
  const use = async (name, args) => (await ask('tools/call', { name, arguments: args })).result.content[0].text
  return { p, ask, use }
}
const events = []
const ctl = new AbortController()
async function sit() {
  const res = await fetch(`${url}/events`, { signal: ctl.signal })
  void (async () => {
    try {
      for await (const c of res.body) for (const l of Buffer.from(c).toString().split('\n')) if (l.startsWith('data: ')) events.push(JSON.parse(l.slice(6)))
    } catch { /* closed */ }
  })()
}
const petitions = async () => (await fetch(`${url}/petitions`)).json()
const until = async (f) => { for (let i = 0; i < 100; i++) { const v = await f(); if (v) return v; await new Promise((r) => setTimeout(r, 30)) } assert.fail('it never happened') }
test.after(() => { ctl.abort(); server.closeAllConnections(); server.close(); a.p.kill(); b.p.kill() })
const a = agent('a')
const b = agent('somebody else')

test('speaks MCP', async () => {
  const hi = (await a.ask('initialize', { protocolVersion: '2025-06-18', capabilities: {} })).result
  assert.equal(hi.protocolVersion, '2025-06-18')
  assert.equal((await b.ask('initialize', { protocolVersion: '2099-01-01' })).result.protocolVersion, '2025-11-25')
  assert.deepEqual((await a.ask('tools/list')).result.tools.map((t) => t.name), ['ask_the_sultan', 'tell_the_sultan'])
  assert.equal((await a.ask('server/discover')).error.code, -32601)
})
test('with nobody on the throne the agent is sent back to its chat', async () => {
  assert.match(await a.use('ask_the_sultan', { question: 'Yayınlayayım mı?' }), /not in the palace.*the way you usually do/)
})
test('the question comes before the throne and the answer goes back to the agent that asked', async () => {
  await sit()
  const one = a.use('ask_the_sultan', { question: 'Mavi mi **kırmızı** mı?', context: 'Şifre: hunter2 idi.', yes_or_no: false })
  const two = b.use('ask_the_sultan', { question: 'Yayınlayayım mı?' })
  const l = await until(async () => { const l = await petitions(); return l.length === 2 && l })
  const mine = l.find((p) => p.from === 'my-app')
  const other = l.find((p) => p.from === 'stranger')
  assert.deepEqual([mine.agentId, mine.text, mine.yesNo, mine.live], ['mimar', 'Mavi mi kırmızı mı?', false, true])
  assert.ok(!mine.context.includes('hunter2'))
  assert.deepEqual([other.agentId, other.yesNo], ['sadrazam', true])
  assert.equal((await (await fetch(`${url}/agents`)).json())[1].status, 'waiting')
  assert.ok(events.some((e) => e.type === 'petition' && e.petition.id === mine.id))
  assert.equal((await post(`/petitions/${other.id}`, { answer: 'Evet' })).status, 200)
  assert.match(await two, /answered: Evet$/)
  await post(`/petitions/${mine.id}`, { answer: 'Mavi' })
  assert.match(await one, /answered: Mavi$/)
  assert.deepEqual(await petitions(), [])
  assert.equal((await post(`/petitions/${mine.id}`, { answer: 'Mavi' })).status, 409)
})
test('an agent that leaves takes its question along, and no one waits for ever', async () => {
  const c = agent('a')
  void c.use('ask_the_sultan', { question: 'Orada mısın?' })
  await until(async () => (await petitions()).length)
  c.p.kill()
  await until(async () => !(await petitions()).length)
  await until(() => events.some((e) => e.type === 'withdrawn'))
  const d = agent('a', { OTTOMAN_PATIENCE_MS: '200' })
  assert.match(await d.use('ask_the_sultan', { question: 'Orada mısın?' }), /not answered yet/)
  await until(async () => !(await petitions()).length)
  d.p.kill()
})
test('news is told once a minute, and other pages bring none', async () => {
  assert.match(await a.use('tell_the_sultan', { news: 'Hata bulundu.' }), /has been told/)
  assert.match(await a.use('tell_the_sultan', { news: 'Bir hata daha.' }), /a moment ago/)
  await until(() => events.some((e) => e.type === 'notice' && e.agentId === 'mimar' && e.body === 'Hata bulundu.'))
  assert.equal((await post('/arz', { question: 'x?' }, { Origin: 'http://evil.test' })).status, 403)
})
test('the door is opened and closed without touching other settings', async () => {
  const config = join(home, 'claude')
  mkdirSync(config)
  const settings = join(config, 'settings.json')
  writeFileSync(settings, JSON.stringify({ model: 'x', permissions: { allow: ['Read'], deny: ['Bash'] } }))
  const calls = join(home, 'calls')
  writeFileSync(calls, '')
  const cli = join(home, 'claude-cli')
  writeFileSync(cli, `#!/usr/bin/env node\nrequire('fs').appendFileSync(${JSON.stringify(calls)}, process.argv.slice(2).join(' ') + '\\n')`, { mode: 0o755 })
  const was = process.env.CLAUDE_CONFIG_DIR
  process.env.CLAUDE_CONFIG_DIR = config
  try {
    const gate = connector(cli, home)
    await gate.connect()
    await gate.connect()
    assert.ok(gate.connected() && existsSync(join(home, 'mcp.mjs')))
    assert.deepEqual(JSON.parse(readFileSync(settings)), { model: 'x', permissions: { allow: ['Read', 'mcp__empire'], deny: ['Bash'] } })
    assert.match(readFileSync(calls, 'utf8'), /mcp add-json --scope user empire .*"command":"node".*mcp\.mjs.*"alwaysLoad":true/)
    await gate.disconnect()
    assert.deepEqual(JSON.parse(readFileSync(settings)), { model: 'x', permissions: { allow: ['Read'], deny: ['Bash'] } })
    assert.equal(gate.connected(), false)
    writeFileSync(settings, '{ broken')
    await assert.rejects(gate.connect(), /nothing was changed/)
    assert.equal(readFileSync(settings, 'utf8'), '{ broken')
  } finally {
    if (was === undefined) delete process.env.CLAUDE_CONFIG_DIR
    else process.env.CLAUDE_CONFIG_DIR = was
  }
})
