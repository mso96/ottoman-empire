// One token spent, one piece of gold. Adds up the token counts Claude writes beside its answers on this computer.
// Only the counts are used, never the words. What was counted is remembered in server/.gold.json, because Claude
// deletes old transcripts after a while and spent gold should not vanish with them.
import { readFileSync, writeFileSync } from 'node:fs'
import { open, readdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const CHUNK = 4 << 20
const dayOf = (t) => new Date(t).toLocaleDateString('sv')

export function goldCounter({ dir = join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), 'projects'), file = fileURLToPath(new URL('./.gold.json', import.meta.url)) } = {}) {
  /** read: how far each transcript was read; answers: tokens per answer (an answer is written several times); days */
  let book = { read: {}, answers: {}, days: {}, total: 0 }
  try {
    book = { ...book, ...JSON.parse(readFileSync(file, 'utf8')) }
  } catch {
    /* first count */
  }

  function line(l) {
    if (!l.includes('"usage"') || !l.includes('"assistant"')) return
    let d
    try {
      d = JSON.parse(l)
    } catch {
      return
    }
    const u = d.type === 'assistant' && d.message?.usage
    if (!u || !d.message.id) return
    // what was new: text read again from the cache is not counted
    const n = (u.input_tokens ?? 0) + (u.output_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)
    const id = `${d.message.id}|${d.requestId ?? ''}`
    const more = n - (book.answers[id] ?? 0)
    if (more <= 0) return
    book.answers[id] = n
    book.total += more
    const day = dayOf(d.timestamp ?? Date.now())
    book.days[day] = (book.days[day] ?? 0) + more
  }

  async function readOn(path, name) {
    const f = await open(path)
    try {
      const { size } = await f.stat()
      let at = book.read[name] ?? 0
      if (size < at) at = 0 // written anew; answers already counted stay counted once
      let rest = Buffer.alloc(0)
      while (at + rest.length < size) {
        const buf = Buffer.allocUnsafe(Math.min(CHUNK, size - at - rest.length))
        const { bytesRead } = await f.read(buf, 0, buf.length, at + rest.length)
        if (!bytesRead) break
        const all = Buffer.concat([rest, buf.subarray(0, bytesRead)])
        const end = all.lastIndexOf(10) + 1
        for (const l of all.toString('utf8', 0, end).split('\n')) line(l)
        at += end
        rest = all.subarray(end) // a line still being written is read next time
      }
      book.read[name] = at
    } finally {
      await f.close()
    }
  }

  let running = null
  async function count() {
    const before = book.total
    const names = await readdir(dir, { recursive: true }).catch(() => [])
    for (const n of names) if (n.endsWith('.jsonl')) await readOn(join(dir, n), n).catch(() => {})
    if (book.total !== before) writeFileSync(file, JSON.stringify(book))
    return { tokens: book.total, today: book.days[dayOf(Date.now())] ?? 0 }
  }
  return () => (running ??= count().finally(() => (running = null)))
}
