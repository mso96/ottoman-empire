// A stand-in `claude`, so no real agent hears any of this.
import test from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { claudeSource, newEnough, said } from './claudeSource.mjs'

const dir = mkdtempSync(join(tmpdir(), 'claude-'))
const projects = join(dir, 'projects')
const work = join(dir, 'my-app')
mkdirSync(join(projects, '-my-app'), { recursive: true })
mkdirSync(work)
const state = join(dir, 'state.json')
const calls = join(dir, 'calls.jsonl')
const slow = join(dir, 'slow')
const cli = join(dir, 'claude')
writeFileSync(calls, '')
writeFileSync(slow, '0')
writeFileSync(cli, `#!/usr/bin/env node
const fs = require('fs'), a = process.argv.slice(2)
if (a[0] === 'agents') { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, +fs.readFileSync(${JSON.stringify(slow)}, 'utf8')); console.log(fs.readFileSync(${JSON.stringify(state)}, 'utf8')); process.exit() }
fs.appendFileSync(${JSON.stringify(calls)}, JSON.stringify(a) + '\\n')
if (a[0] === '--resume') console.log('backgrounded · ' + a[1].slice(0, 8))
`, { mode: 0o755 })

const ID = { bg: 'aaaaaaaa-0000-4000-8000-000000000001', term: 'bbbbbbbb-0000-4000-8000-000000000002', shut: 'cccccccc-0000-4000-8000-000000000003', robot: 'dddddddd-0000-4000-8000-000000000004' }
const line = (type, content, more = {}) => JSON.stringify({ type, message: { role: type, content }, cwd: work, entrypoint: 'cli', timestamp: new Date().toISOString(), ...more }) + '\n'
const file = (id) => join(projects, '-my-app', `${id}.jsonl`)
const talk = (id, more) => writeFileSync(file(id), line('user', 'build it', more) + line('assistant', [{ type: 'text', text: 'Built. Ship it?' }, { type: 'tool_use', name: 'Bash' }], more) + line('user', [{ type: 'tool_result', content: 'x' }], more))
for (const id of [ID.bg, ID.term, ID.shut]) talk(id)
talk(ID.robot, { entrypoint: 'sdk-cli' })
const now = (bg = {}, term = {}) => writeFileSync(state, JSON.stringify([
  { id: ID.bg.slice(0, 8), sessionId: ID.bg, cwd: work, kind: 'background', startedAt: 1, name: 'builder', state: 'done', status: 'idle', pid: 1, ...bg },
  { sessionId: ID.term, cwd: work, kind: 'interactive', startedAt: 1, status: 'busy', pid: 2, ...term },
]))
const said_ = () => readFileSync(calls, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l))
const fresh = () => (now(), writeFileSync(calls, ''), claudeSource(cli, { dir: projects, patienceMs: 40, settleMs: 5 }))
const until = async (f) => { for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 30)) }

test('sees background agents, terminals and closed conversations, not programs', async () => {
  const s = fresh()
  const l = await s.list()
  assert.deepEqual(l.map((a) => a.id).sort(), [ID.bg, ID.term, ID.shut])
  const bg = l.find((a) => a.id === ID.bg)
  assert.deepEqual([bg.workspace, bg.title, bg.state, bg.lastAssistantMessage], ['my-app', 'builder', 'done', 'Built. Ship it?'])
  assert.equal(l.find((a) => a.id === ID.term).state, 'working')
  assert.deepEqual((await s.read(bg)).map((e) => e.text), ['build it', 'Built. Ship it?'])
})
test('a closing question is a petition; a permission prompt is not', async () => {
  const s = fresh()
  const state = async (bg) => (now(bg), (await s.list()).find((a) => a.id === ID.bg).state)
  assert.equal(await state({ state: 'blocked' }), 'done')
  assert.equal(await state({ state: 'blocked', status: 'waiting', waitingFor: 'permission prompt' }), 'waiting')
  await assert.rejects(s.send({ id: ID.bg }, 'go'), /permission/)
})
test('an order reaches a resting agent in its own conversation, word for word', async () => {
  const s = fresh()
  const text = `--help "quotes" $(rm) \`x\``
  assert.equal((await s.send({ id: ID.bg }, text)).id, ID.bg)
  assert.deepEqual(said_(), [['stop', 'aaaaaaaa'], ['--resume', ID.bg, '--bg', '--', text]])
})
test('two orders in a row: the second waits for the first', async () => {
  const s = fresh()
  await s.send({ id: ID.bg }, 'one')
  assert.equal((await s.send({ id: ID.bg }, 'two')).queued, true)
  await new Promise((r) => setTimeout(r, 250))
  assert.equal(said_().length, 2)
  appendFileSync(file(ID.bg), line('user', 'one') + line('assistant', [{ type: 'text', text: 'Done one.' }]))
  await until(() => said_().length === 4)
  assert.equal(said_().at(-1).at(-1), 'two')
  await s.stop({ id: ID.bg })
})
test('on a busy computer a waiting order is still carried only once', async () => {
  const s = fresh()
  await s.send({ id: ID.bg }, 'one')
  await s.send({ id: ID.bg }, 'two')
  // looking around now takes longer than the pause between two looks
  writeFileSync(slow, '150')
  appendFileSync(file(ID.bg), line('user', 'one') + line('assistant', [{ type: 'text', text: 'Done one.' }]))
  await until(() => said_().length >= 4)
  await new Promise((r) => setTimeout(r, 700))
  writeFileSync(slow, '0')
  assert.deepEqual(said_().map((a) => a.at(-1)), ['aaaaaaaa', 'one', 'aaaaaaaa', 'two'])
})
test('a terminal is only watched', async () => {
  const s = fresh()
  await assert.rejects(s.send({ id: ID.term }, 'go'), /terminal/)
  await assert.rejects(s.stop({ id: ID.term }), /Esc/)
  assert.equal(said_().length, 0)
})
test('odds and ends', () => {
  assert.ok(newEnough('2.1.257') && newEnough('2.2.0') && newEnough('3.0.0') && !newEnough('2.1.256') && !newEnough(null))
  assert.equal(said('broken {"type":"user"\n' + line('user', '<command-name>/clear</command-name>')).entries.length, 0)
})
