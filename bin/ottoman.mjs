#!/usr/bin/env node
// npx ottoman-empire: opens the palace for the agents on this computer.
import { spawn } from 'node:child_process'
import { parseArgs } from 'node:util'
import { claudeSource, claudeVersion, findClaude, newEnough } from '../server/claudeSource.mjs'
import { findOrca, orcaSource } from '../server/orcaSource.mjs'

const { values: v } = parseArgs({ options: { port: { type: 'string', default: '5317' }, source: { type: 'string' }, 'no-open': { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } })
if (v.help) {
  console.log(`Ottoman Empire: your AI agents, as the court of a palace.

  --source claude|orca   where your agents are (found by itself)
  --port 5317            another port
  --no-open              do not open the browser

Everything runs on this computer. Keys and settings are kept in ~/.ottoman`)
  process.exit()
}
const orca = v.source === 'claude' ? null : findOrca()
const claude = orca ? null : findClaude()
if (v.source === 'orca' && !orca) fail('Orca was not found on this computer.')
if (!orca && !claude) fail('No agents found. Ottoman Empire needs Claude Code: https://code.claude.com/docs/en/setup')
if (claude) {
  const version = claudeVersion(claude)
  if (!newEnough(version)) fail(`Claude Code ${version ?? ''} is too old for the palace. Run: claude update`)
}
const { palace } = await import('../server/palace.mjs')
const { announce } = await import('../server/connect.mjs')
const server = palace(orca ? orcaSource(orca) : claudeSource(claude), { claude: claude ?? findClaude() })
let port = Number(v.port)
const last = port + 10
server.on('error', (e) => (e.code === 'EADDRINUSE' && port < last ? server.listen(++port, '127.0.0.1') : fail(e.message)))
server.on('listening', () => {
  announce(port)
  const url = `http://localhost:${port}`
  console.log(`\n  The palace is open: ${url}\n  Agents from: ${orca ? 'Orca' : 'Claude Code'}\n  Close it with Ctrl+C.\n`)
  if (!v['no-open']) {
    const [cmd, ...args] = process.platform === 'darwin' ? ['open', url] : process.platform === 'win32' ? ['cmd', '/c', 'start', '', url] : ['xdg-open', url]
    spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref()
  }
})
server.listen(port, '127.0.0.1')

function fail(why) {
  console.error(`\n  ${why}\n`)
  process.exit(1)
}
