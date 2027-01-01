// Agents that live in Orca, reached through its `orca` command.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { refusal, two } from './tongues.mjs'

const APP = '/Applications/Orca.app/Contents/Resources/bin/orca'
export function findOrca() {
  const cmd = process.env.ORCA_CLI_COMMAND
  if (cmd) return cmd
  return existsSync(APP) ? APP : null
}

/** Said to a working agent when the Sultan has it stopped: Orca has no command that forces it. */
export const STOP = two(
  'Dur. Şu an yaptığın işi hemen bırak ve yeni bir adım başlatma. Dosyaları olduğu gibi bırak: hiçbir şeyi silme, geri alma. Nerede kaldığını tek cümleyle yaz ve benden haber bekle.',
  'Stop. Drop what you are doing right now and start no new step. Leave the files as they are: delete nothing, undo nothing. Say in one sentence where you stopped, and wait to hear from me.',
)

export function orcaSource(orca = findOrca()) {
  const run = (args, timeout = 30_000) =>
    new Promise((resolve, reject) =>
      execFile(orca, [...args, '--json'], { timeout, maxBuffer: 32 << 20 }, (err, out) => {
        let j
        try {
          j = JSON.parse(out)
        } catch {
          return reject(err?.killed ? refusal('Orca zamanında cevap vermedi', 'Orca did not answer in time', 502) : refusal('Orca cevap vermedi', 'Orca did not answer', 502))
        }
        j.ok === false ? reject(j.error?.message ? new Error(j.error.message) : refusal('Orca kabul etmedi', 'Orca refused', 502)) : resolve(j.result)
      }),
    )
  const at = (a) => `orca_session_id:${a.id}`
  return {
    label: 'Orca',
    list: async () => (await run(['agent', 'list'])).agents.filter((a) => a.kind === 'chat').map((a) => ({ ...a, id: a.orcaSessionId })),
    read: async (a) => (await run(['agent', 'read', at(a), '--limit', '60'])).entries.filter((e) => e.kind === 'message' && e.text?.trim()),
    send: async (a, text) => ({ requestId: (await run(['agent', 'send', '--id', at(a), '--text', text.startsWith('-') ? ` ${text}` : text])).receipt?.requestId }),
    wait: (requestId, seconds) => run(['agent', 'wait', requestId, '--timeout', String(seconds)], seconds * 1000 + 12_000),
    stop: (a, lang = 'tr') => run(['agent', 'send', '--id', at(a), '--text', STOP[lang], '--now']),
  }
}
