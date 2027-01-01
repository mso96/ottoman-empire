// Agents that run in Claude Code itself, for palaces without Orca. Uses its own commands: `claude agents --json` to see
// them, `claude --resume <id> --bg` to give an order, `claude stop` to end a turn. What was said is read from the
// transcripts Claude Code keeps on this computer.
//
// - A background agent, or a conversation that was closed, takes orders. One that is open in a terminal is only watched:
//   Claude Code would answer in a copy of it, which nobody is looking at.
// - An order for a busy agent waits here until its turn is over (sent meanwhile, it too would start a copy).
import { execFile, execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { open, readdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, delimiter, join } from 'node:path'
import { refusal } from './tongues.mjs'

export const configDir = () => process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude')
/** closed conversations older than this stay out of the palace */
const RECENT = 3 * 86_400_000
const MOST = 14

export function findClaude() {
  if (process.env.OTTOMAN_CLAUDE) return process.env.OTTOMAN_CLAUDE
  const dirs = [...(process.env.PATH ?? '').split(delimiter), join(homedir(), '.local/bin'), join(homedir(), '.claude/local'), '/opt/homebrew/bin', '/usr/local/bin']
  const name = process.platform === 'win32' ? 'claude.exe' : 'claude'
  return dirs.filter(Boolean).map((d) => join(d, name)).find((p) => existsSync(p)) ?? null
}
/** Continuing a conversation in place needs 2.1.257. */
export function claudeVersion(claude) {
  try {
    return /\d+\.\d+\.\d+/.exec(execFileSync(claude, ['--version'], { encoding: 'utf8', timeout: 15_000 }))?.[0] ?? null
  } catch {
    return null
  }
}
export const newEnough = (v) => {
  const [a, b, c] = String(v ?? '0').split('.').map(Number)
  return a > 2 || (a === 2 && (b > 1 || (b === 1 && c >= 257)))
}

/** What people said in a piece of transcript: no tool calls, no machine notes. */
export function said(text) {
  const out = { entries: [], title: null, cwd: null, entrypoint: null }
  for (const l of text.split('\n')) {
    if (!/"type":"(user|assistant|ai-title)"/.test(l)) continue
    let d
    try {
      d = JSON.parse(l)
    } catch {
      continue
    }
    if (d.type === 'ai-title') out.title = d.aiTitle ?? out.title
    if (!['user', 'assistant'].includes(d.type)) continue
    out.cwd = d.cwd ?? out.cwd
    out.entrypoint = d.entrypoint ?? out.entrypoint
    if (d.isSidechain || d.isMeta || d.isCompactSummary || !d.message) continue
    const c = d.message.content
    const t = (typeof c === 'string' ? c : (c ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('\n')).trim()
    if (!t || (d.type === 'user' && /^<[a-z]+[a-z-]*>|^\[Request interrupted/.test(t))) continue
    out.entries.push({ kind: 'message', role: d.type, text: t, at: Date.parse(d.timestamp) || 0 })
  }
  return out
}

export function claudeSource(claude = findClaude(), { dir = join(configDir(), 'projects'), patienceMs = 3000, settleMs = 1500 } = {}) {
  // started from inside an agent, its variables must not leak into the ones we command
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^CLAUDE(CODE$|_CODE_)/.test(k)))
  const run = (args, cwd) =>
    new Promise((resolve, reject) => {
      const p = execFile(claude, args, { cwd, env, timeout: 40_000, maxBuffer: 16 << 20 }, (err, out, note) =>
        err ? reject(Object.assign(new Error((note || err.message).trim().split('\n')[0].slice(0, 240)), { status: 502 })) : resolve({ out, note }),
      )
      p.stdin?.end()
    })

  // ---------- transcripts ----------
  const files = new Map() // session id -> { path, size, mtime, info }
  async function look(id, path, st) {
    const had = files.get(id)
    if (had && had.size === st.size && had.mtime === st.mtimeMs) return had.info
    const f = await open(path)
    let info
    try {
      // the end is enough, unless it is one long tool result
      for (let span = 512 << 10; ; span *= 4) {
        const from = Math.max(0, st.size - span)
        const buf = Buffer.alloc(st.size - from)
        await f.read(buf, 0, buf.length, from)
        const s = buf.toString('utf8')
        info = said(from ? s.slice(s.indexOf('\n') + 1) : s)
        const roles = new Set(info.entries.map((e) => e.role))
        if (!from || roles.size === 2 || span > 30 << 20) break
      }
    } finally {
      await f.close()
    }
    info.title ??= had?.info.title ?? null
    files.set(id, { path, size: st.size, mtime: st.mtimeMs, info })
    return info
  }
  async function transcripts() {
    const found = []
    for (const d of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
      if (!d.isDirectory()) continue
      for (const n of await readdir(join(dir, d.name)).catch(() => [])) {
        if (!/^[0-9a-f-]{36}\.jsonl$/.test(n)) continue
        const path = join(dir, d.name, n)
        const st = await stat(path).catch(() => null)
        if (st) found.push({ id: n.slice(0, 36), path, st })
      }
    }
    return found
  }

  // ---------- who is there ----------
  /** orders just handed over: until the agent is seen to start, it still looks at rest, and a second order would cut it off */
  const handed = new Map()
  function starting(r, info) {
    const at = handed.get(r.id)
    if (!at) return r
    const since = (info?.entries ?? []).filter((e) => e.at > at)
    if (Date.now() - at > 45_000 || (since.length && (r.state !== 'done' || since.some((e) => e.role === 'assistant')))) {
      handed.delete(r.id)
      return r
    }
    return { ...r, state: 'working' }
  }
  const STATE = { working: 'working', blocked: 'waiting' }
  function row(s, info) {
    const own = s.kind === 'background'
    // ended on a question: that is a petition, not a locked door
    const asks = own ? s.state === 'blocked' && !s.waitingFor && s.status !== 'waiting' : false
    const state = own ? (asks ? 'done' : (STATE[s.state] ?? 'done')) : s.status === 'busy' ? 'working' : s.status === 'waiting' ? 'waiting' : 'done'
    const last = info?.entries.at(-1)
    return {
      id: s.sessionId,
      short: s.id ?? null,
      kind: 'chat',
      agent: 'claude',
      workspace: basename(s.cwd) || s.cwd,
      cwd: s.cwd,
      title: (own && s.name) || info?.title || s.name || '',
      state,
      running: !!s.pid,
      // in someone's terminal
      open: s.kind === 'interactive',
      updatedAt: last?.at || s.startedAt || 0,
      lastAssistantMessage: info?.entries.findLast((e) => e.role === 'assistant')?.text,
    }
  }
  async function list() {
    const live = JSON.parse((await run(['agents', '--json', '--all'])).out).filter((s) => s.sessionId)
    const all = await transcripts()
    const by = new Map(all.map((t) => [t.id, t]))
    const info = (t) => (t ? look(t.id, t.path, t.st).catch(() => null) : null)
    const rows = await Promise.all(live.map(async (s) => {
      const i = await info(by.get(s.sessionId))
      return starting(row(s, i), i)
    }))
    const known = new Set(rows.map((r) => r.id))
    const closed = all.filter((t) => !known.has(t.id) && Date.now() - t.st.mtimeMs < RECENT).sort((a, b) => b.st.mtimeMs - a.st.mtimeMs)
    for (const t of closed.slice(0, MOST)) {
      const i = await info(t)
      // runs started by programs are not conversations
      if (!i?.cwd || !i.entries.length || /^sdk/.test(i.entrypoint ?? '')) continue
      rows.push(row({ kind: 'closed', sessionId: t.id, cwd: i.cwd, startedAt: t.st.mtimeMs }, i))
    }
    rows.sort((a, b) => (b.state === 'working') - (a.state === 'working') || b.updatedAt - a.updatedAt)
    return rows.filter((r, i) => r.running || i < MOST)
  }

  // ---------- orders ----------
  const queue = new Map() // session id -> words waiting for the end of its turn
  let timer = null
  const again = async (id) => {
    const a = (await list()).find((r) => r.id === id)
    if (!a) throw refusal('Bu ajan artık orada değil', 'That agent is no longer there', 404)
    return a
  }
  async function deliver(a, text) {
    if (!existsSync(a.cwd)) throw refusal(`Klasörü artık yok: ${a.cwd}`, `Its folder is gone: ${a.cwd}`)
    // a resting process is put away first: otherwise Claude Code answers in a copy
    // (always: in the first moments after waking, the list does not show its process yet)
    if (a.short) {
      await run(['stop', a.short]).catch(() => {})
      // Claude Code lets go of it about a second later; sooner, and it makes a copy after all
      await new Promise((r) => setTimeout(r, settleMs))
    }
    const at = Date.now()
    const { out } = await run(['--resume', a.id, '--bg', '--', text], a.cwd)
    const short = /backgrounded · ([0-9a-f]{8})/.exec(out)?.[1]
    // a conversation that Claude Code would not continue in place goes on under a new id
    const now = short && !a.id.startsWith(short) ? (await list()).find((r) => r.short === short)?.id : a.id
    handed.set(now ?? a.id, at)
    return { requestId: now ?? a.id, id: now ?? a.id }
  }
  let going = false
  async function flush() {
    // the last round is not back yet: two at once would carry the same words twice
    if (going) return
    going = true
    for (const [id, words] of queue) {
      try {
        const a = await again(id)
        if (a.state === 'working') continue
        queue.delete(id)
        await deliver(a, words.join('\n\n'))
      } catch (e) {
        queue.delete(id)
        console.warn(`An order did not arrive: ${e.message}`)
      }
    }
    going = false
    if (!queue.size && timer) timer = void clearInterval(timer) ?? null
  }

  return {
    label: 'Claude Code',
    list,
    read: async (a) => files.get(a.id)?.info.entries.slice(-60) ?? [],
    async send({ id }, text) {
      const a = await again(id)
      if (a.open) throw refusal('Bir terminalde açık, oradan yalnız siz konuşabilirsiniz. İçine /background yazın, saray ona emir verebilsin.', 'It is open in a terminal, so only you can speak to it there. Type /background in it, and the palace can command it.')
      if (a.state === 'waiting') throw refusal(`İzin istiyor. Şununla açın: claude attach ${a.short}`, `It asks for a permission. Open it with: claude attach ${a.short}`)
      if (a.state !== 'working') return deliver(a, text)
      queue.set(id, [...(queue.get(id) ?? []), text])
      timer ??= setInterval(() => void flush(), patienceMs)
      return { requestId: null, queued: true }
    },
    async wait(id, seconds) {
      const end = Date.now() + seconds * 1000
      let quiet = 0
      while (Date.now() < end) {
        await new Promise((r) => setTimeout(r, 900))
        const a = await again(id)
        // its last words reach the transcript a moment after the turn is over
        const spoke = files.get(id)?.info.entries.at(-1)?.role === 'assistant'
        if (a.state !== 'working' && (spoke || ++quiet > 3)) return { status: 'done', outcome: 'success' }
      }
      return { status: 'pending' }
    },
    async stop({ id }) {
      const a = await again(id)
      if (a.open) throw refusal('Bir terminalde açık. Durdurmak için orada Esc’e basın.', 'It is open in a terminal. Press Esc there to stop it.')
      queue.delete(id)
      handed.delete(id)
      if (a.short) await run(['stop', a.short])
    },
  }
}
