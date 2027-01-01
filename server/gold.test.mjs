import test from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { goldCounter } from './gold.mjs'

const root = mkdtempSync(join(tmpdir(), 'gold-'))
const dir = join(root, 'projects')
mkdirSync(join(dir, 'a'), { recursive: true })
const file = join(root, 'gold.json')
const row = (id, out, more = {}) => JSON.stringify({ type: 'assistant', requestId: 'r' + id, timestamp: new Date().toISOString(), message: { id, usage: { input_tokens: 1, output_tokens: out, cache_creation_input_tokens: 10, cache_read_input_tokens: 9999, ...more } } })

test('every answer is counted once, live, and stays counted when the transcript is gone', async () => {
  const t = join(dir, 'a', 's.jsonl')
  writeFileSync(t, [row('m1', 5), row('m1', 20), JSON.stringify({ type: 'user', message: { content: '"usage" "assistant"' } }), 'broken "usage" "assistant"', ''].join('\n'))
  const count = goldCounter({ dir, file })
  assert.deepEqual(await count(), { tokens: 31, today: 31 })
  const half = row('m2', 9)
  appendFileSync(t, half.slice(0, 40)) // still being written
  assert.equal((await count()).tokens, 31)
  appendFileSync(t, half.slice(40) + '\n')
  assert.equal((await count()).tokens, 51)
  writeFileSync(join(dir, 'a', 'resumed.jsonl'), row('m1', 20) + '\n') // a resumed chat repeats old answers
  assert.equal((await count()).tokens, 51)
  rmSync(t)
  assert.equal((await goldCounter({ dir, file })()).tokens, 51)
})
