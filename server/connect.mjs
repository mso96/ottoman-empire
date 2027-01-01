// Lets Claude Code's agents come before the throne by themselves. Done only when the Sultan asks for it in the palace:
// adds the "empire" MCP server to Claude Code for this user, and allows its two tools, which would otherwise stop
// a background agent at a permission prompt. Both can be taken out again.
import { execFile } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { configDir } from './claudeSource.mjs'
import { refusal } from './tongues.mjs'

export const ottomanHome = () => process.env.OTTOMAN_HOME ?? join(homedir(), '.ottoman')
const RULE = 'mcp__empire'
const settingsFile = () => join(configDir(), 'settings.json')

/** Where the agents find the palace that is open now. */
export function announce(port, home = ottomanHome()) {
  mkdirSync(home, { recursive: true, mode: 0o700 })
  writeFileSync(join(home, 'open.json'), JSON.stringify({ port, pid: process.pid }) + '\n')
}

function readSettings() {
  if (!existsSync(settingsFile())) return {}
  try {
    return JSON.parse(readFileSync(settingsFile(), 'utf8'))
  } catch {
    throw refusal(`Claude Code'un ayarları okunamadı, bu yüzden hiçbir şey değiştirilmedi: ${settingsFile()}`, `Claude Code's settings could not be read, so nothing was changed: ${settingsFile()}`)
  }
}
function writeSettings(s) {
  // whole or not at all
  const tmp = `${settingsFile()}.ottoman`
  writeFileSync(tmp, JSON.stringify(s, null, 2) + '\n', { mode: 0o600 })
  renameSync(tmp, settingsFile())
}
const allowed = (s) => (Array.isArray(s.permissions?.allow) ? s.permissions.allow : [])

export function connector(claude, home = ottomanHome()) {
  const copy = join(home, 'mcp.mjs')
  const mark = join(home, 'mcp.json')
  const run = (...args) => new Promise((resolve, reject) => execFile(claude, args, { timeout: 30_000, cwd: home }, (err, out, note) => (err ? reject(new Error((note || out || err.message).trim().split('\n')[0].slice(0, 200))) : resolve(out))))
  const place = () => copyFileSync(fileURLToPath(new URL('./mcp.mjs', import.meta.url)), copy)
  const connected = () => existsSync(mark)
  // a newer palace brings a newer helper
  if (connected()) place()
  return {
    connected,
    async connect() {
      const s = readSettings()
      place()
      await run('mcp', 'remove', '--scope', 'user', 'empire').catch(() => {})
      // there from the first word on, or an agent that asks early uses Claude Code's own question box
      await run('mcp', 'add-json', '--scope', 'user', 'empire', JSON.stringify({ type: 'stdio', command: 'node', args: [copy], alwaysLoad: true }))
      if (!allowed(s).includes(RULE)) writeSettings({ ...s, permissions: { ...s.permissions, allow: [...allowed(s), RULE] } })
      writeFileSync(mark, '{}\n')
    },
    async disconnect() {
      const s = readSettings()
      await run('mcp', 'remove', '--scope', 'user', 'empire').catch((e) => {
        if (!/no mcp server|not found/i.test(e.message)) throw e
      })
      if (allowed(s).includes(RULE)) writeSettings({ ...s, permissions: { ...s.permissions, allow: allowed(s).filter((r) => r !== RULE) } })
      rmSync(mark, { force: true })
    },
  }
}
