import { AGENTS } from './data/agents'
import { demoPetitions, divanLines, ideas, initialSnapshots, mentions, mentionTitle, notices, repliesOf, subjects } from './bridge/mockData'
import { DEMO_SAY, REALM_SAY, SAY } from './phrases'

// What is said in the palace on the web page. It has no voices of its own to call, so every line is recorded
// beforehand (tools/record-demo.mjs) and has to read the same here as where it is spoken.

const SPEAKS: Record<string, (keyof typeof REALM_SAY)[]> = {
  sadrazam: ['realm', 'campaign'],
  defterdar: ['treasury'],
  mimar: ['site', 'goOn'],
  muneccim: ['stars', 'dark'],
  katip: ['gaps', 'clean', 'trouble', 'nameless', 'thought'],
  cellat: ['block', 'alive', 'ask'],
}

/** Everything the web page may need in the language of the palace, each line once. */
export function demoLines(): { who: string; text: string }[] {
  const { title, body } = DEMO_SAY.done()
  const l: [string, string][] = [
    ['sadrazam', DEMO_SAY.welcome()],
    ['defterdar', DEMO_SAY.treasury()],
    ['sadrazam', DEMO_SAY.full()],
    ['cellat', SAY.hail(DEMO_SAY.after())],
    ['cellat', SAY.spared()],
    ['cellat', SAY.blow()],
    ['sadrazam', SAY.dismissed()],
    ...Object.entries(SPEAKS).flatMap(([who, l]) => l.map((k): [string, string] => [who, REALM_SAY[k]()])),
    ...[SAY.behead(), SAY.decree(), SAY.open()].map((s): [string, string] => ['sultan', s]),
    ...subjects().flatMap((s): [string, string][] => [['cellat', SAY.remove(s.workspace)], ...(s.status === 'working' ? [['cellat', SAY.stop(s.workspace)] as [string, string]] : [])]),
    ...['sadrazam', 'katip'].flatMap((who): [string, string][] => [[who, SAY.gladly()], [who, SAY.asYouSay()]]),
    ...demoPetitions().flatMap((p): [string, string][] => [[p.agentId, SAY.petition(p.text)], [p.agentId, SAY.gladly()], [p.agentId, SAY.asYouSay()]]),
    ...initialSnapshots().map((a): [string, string] => [a.id, SAY.hail(a.report.summary)]),
    ...notices().map((n): [string, string] => [n.agentId, SAY.hail(`${n.title}. ${n.body}`)]),
    ...mentions().map((m): [string, string] => ['muneccim', SAY.hail(`${mentionTitle(m.author)}. ${m.text}`)]),
    ...ideas().map((i): [string, string] => ['katip', SAY.idea(i.text)]),
    ...Object.entries(divanLines()).flatMap(([who, ls]) => ls.map((s): [string, string] => [who, s])),
    ...AGENTS.flatMap((a): [string, string][] => [[a.id, SAY.obey()], [a.id, SAY.hail(`${title}. ${body}`)], ...repliesOf(a.id).map((s): [string, string] => [a.id, s])]),
  ]
  return [...new Map(l.map(([who, text]) => [`${who}|${text}`, { who, text }])).values()]
}

/** the name of a recorded line's file */
export function lineId(who: string, text: string) {
  let a = 0x811c9dc5
  let b = 0x1000193
  for (const c of `${who}|${text}`) {
    a = Math.imul(a ^ c.codePointAt(0)!, 0x01000193) >>> 0
    b = Math.imul(b + c.codePointAt(0)!, 0x85ebca6b) >>> 0
  }
  return a.toString(36) + b.toString(36)
}
