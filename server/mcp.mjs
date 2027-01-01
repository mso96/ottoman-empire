// How an agent comes before the throne by itself: a small MCP server that Claude Code starts beside each agent.
// The palace keeps its own copy of this file in ~/.ottoman (server/connect.mjs), so it must stand alone: no imports but Node's.
//
// - ask_the_sultan stays open until the answer is given; then the agent goes on in the same turn.
// - If the palace is closed, or nobody answers, the agent is told to ask in its chat as usual.
import { readFileSync } from 'node:fs'
import { request } from 'node:http'
import { basename, dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const home = process.env.OTTOMAN_HOME ?? dirname(fileURLToPath(import.meta.url))
/** Claude Code gives up on a silent call after 30 minutes. */
const PATIENCE = Number(process.env.OTTOMAN_PATIENCE_MS) || 25 * 60_000
const VERSIONS = ['2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25']
const IN_CHAT = 'Do not call this again for the same question: ask it the way you usually do in the chat.'

const TOOLS = [
  {
    name: 'ask_the_sultan',
    title: 'Ask the Sultan',
    description: 'Ask your user one question and wait for the answer. The user is the Sultan in the Ottoman palace, a 3D view of their agents: your courtier steps before the throne and reads the question aloud. Use it when you cannot go on without a decision that is theirs to make. The call returns their answer, and you go on with your work.',
    inputSchema: {
      type: 'object',
      properties: {
        question: { type: 'string', description: 'One short question in the language your user speaks with you. It is read aloud: no markdown, no code, no paths.' },
        context: { type: 'string', description: 'One sentence the user needs to decide, if any.' },
        yes_or_no: { type: 'boolean', description: 'True when "yes" or "no" is a full answer.' },
      },
      required: ['question'],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'tell_the_sultan',
    title: 'Bring news to the Sultan',
    description: 'Tell your user one piece of news without waiting for an answer: something important you found or finished in the middle of longer work. The end of your turn is announced by itself, so do not use it for that, nor for routine progress.',
    inputSchema: { type: 'object', properties: { news: { type: 'string', description: 'One or two short sentences in the language your user speaks with you, no markdown.' } }, required: ['news'] },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
]

const out = (m) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n')
const calls = new Map() // request id -> the open request to the palace

const who = () => ({
  sessions: [process.env.ORCA_AGENT_SESSION_ID, process.env.CLAUDE_CODE_SESSION_ID].filter(Boolean),
  workspace: basename(process.env.CLAUDE_PROJECT_DIR || process.cwd()),
})
function palace(id, path, body) {
  return new Promise((resolve, reject) => {
    const { port } = JSON.parse(readFileSync(join(home, 'open.json'), 'utf8'))
    const req = request({ host: 'localhost', autoSelectFamily: true, port, path, method: 'POST', headers: { 'Content-Type': 'application/json' } }, (res) => {
      let s = ''
      res.on('data', (d) => (s += d))
      res.on('end', () => {
        try {
          const j = JSON.parse(s)
          res.statusCode === 200 ? resolve(j) : reject(new Error(j.error))
        } catch (e) {
          reject(e)
        }
      })
      res.on('error', reject)
    })
    req.on('error', reject)
    calls.set(id, req)
    req.end(JSON.stringify({ ...who(), ...body }))
  }).finally(() => calls.delete(id))
}

async function call(id, name, args = {}) {
  if (name === 'tell_the_sultan') {
    if (!args.news?.trim?.()) return { text: 'There is no news in it.', isError: true }
    return palace(id, '/court/news', { text: args.news }).then(() => ({ text: 'The Sultan has been told.' }), (e) => ({ text: `The Sultan was not told (${why(e)}). Mention it at the end of your turn instead.` }))
  }
  if (name !== 'ask_the_sultan') return { text: 'No such tool.', isError: true }
  if (!args.question?.trim?.()) return { text: 'There is no question in it.', isError: true }
  let late = false
  const timer = setTimeout(() => ((late = true), calls.get(id)?.destroy(new Error('no answer'))), PATIENCE)
  try {
    const { answer } = await palace(id, '/court/arz', { question: args.question, context: args.context, yesNo: args.yes_or_no })
    return { text: `Your user, the Sultan, answered: ${answer}` }
  } catch (e) {
    return { text: late ? `The Sultan has not answered yet. ${IN_CHAT}` : `The Sultan could not be asked (${why(e)}). ${IN_CHAT}` }
  } finally {
    clearTimeout(timer)
  }
}
const why = (e) => (['ENOENT', 'ECONNREFUSED', 'ECONNRESET'].includes(e.code) ? 'the palace is closed' : e.message || 'the palace did not answer')

const rl = createInterface({ input: process.stdin })
rl.on('line', async (line) => {
  let m
  try {
    m = JSON.parse(line)
  } catch {
    return
  }
  const { id, method, params = {} } = m
  if (method === 'notifications/cancelled') return void calls.get(params.requestId)?.destroy(new Error('cancelled'))
  if (id === undefined || !method) return
  if (method === 'initialize') {
    return out({ id, result: { protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS.at(-1), capabilities: { tools: {} }, serverInfo: { name: 'empire', version: '1.0.0' }, instructions: 'Your user may be watching you from the Ottoman palace. When you need a decision from them in the middle of your work, use ask_the_sultan instead of AskUserQuestion or ending your turn: they answer at once and you go on. If it says the palace is closed, ask the way you usually do.' } })
  }
  if (method === 'ping') return out({ id, result: {} })
  if (method === 'tools/list') return out({ id, result: { tools: TOOLS } })
  if (method === 'tools/call') {
    const { text, isError = false } = await call(id, params.name, params.arguments)
    return out({ id, result: { content: [{ type: 'text', text }], isError } })
  }
  out({ id, error: { code: -32601, message: 'Method not found' } })
})
// the agent is gone: what it asked is gone with it
rl.on('close', () => process.exit(0))
