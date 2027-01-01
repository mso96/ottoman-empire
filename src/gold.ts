import { DEMO } from './env'
import { locale, t } from './lang'
import { DEMO_SAY } from './phrases'
import type { AgentSnapshot, Word } from './types'
import { court } from './bridge'
import { useCourt } from './store'
import { CHESTS, chestsOpen } from './data/hall'
import { act } from './motion'
import { lookAt, rig } from './camera'
import { sound } from './audio/ambience'
import { AGENTS } from './data/agents'

// The treasury. A token spent is a piece of gold: it comes in while the agents work, and the Defterdar throws it
// into the chest, with the Sultan's eyes on it when a job is finished. Finished jobs are counted beside it, also
// those finished while the palace was closed.

interface Ledger {
  total: number
  /** agent -> what it had last finished, so nothing is counted twice */
  seen: Record<string, string>
  last: number
}
const KEY = 'saray.gold'
const S = () => useCourt.getState()
let ledger: Ledger = { total: 0, seen: {}, last: 0 }
let real = false
/** jobs finished and not yet celebrated */
let waiting = 0
/** tokens as last counted, and today's */
let counted = 0
let today = 0
/** gold that comes in while they work is thrown in by the handful */
const HANDFUL = 150_000
/** for the Sadrazam's welcome */
export const since = { finished: [] as string[], last: 0 }

const nameOf = (a: AgentSnapshot) => a.real?.name.split(' · ').slice(1).join(' ') || a.report.title
/** What it ended on. Orca touches the time of a chat when it restarts, so the words count, not the clock. */
const mark = (a: AgentSnapshot) => {
  let h = 5381
  for (const c of [a.report.summary, ...a.report.bullets].join('|')) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0
  return h.toString(36)
}
const save = () => {
  if (!real) return
  try {
    localStorage.setItem(KEY, JSON.stringify(ledger))
  } catch {
    /* private mode */
  }
}

/** Finished since it was last looked at? */
function count(a: AgentSnapshot) {
  if (!a.real || a.status === 'working') return false
  const m = mark(a)
  if (ledger.seen[a.real.sessionId] === m) return false
  ledger.seen[a.real.sessionId] = m
  ledger.total++
  return true
}

export function openLedger(list: AgentSnapshot[]) {
  real = list.some((a) => a.real !== undefined)
  void countGold(true)
  setInterval(() => void countGold(), 12_000)
  if (!real) return void (ledger.total = 14) // the made-up court has some to show
  try {
    ledger = { ...ledger, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    /* start anew */
  }
  since.last = ledger.last
  const before = ledger.total
  const done = list.filter(count)
  if (since.last) {
    since.finished = done.map(nameOf)
    waiting = ledger.total - before
  }
  ledger.last = Date.now()
  save()
}

/** A courtier's news from the court. */
export function noteWork(a: AgentSnapshot) {
  if (count(a)) waiting++
  ledger.last = Date.now()
  save()
}
async function countGold(first = false) {
  if (document.hidden && !first) return
  const from = court
  const g = await from.countGold().catch(() => null)
  if (!g || from !== court) return
  counted = Math.max(counted, g.tokens)
  today = g.today
  // what is already there simply lies there; only new gold is thrown in
  if (!S().gold) S().set({ gold: counted })
}
/** Another court has come, with a treasury of its own. */
export function recount() {
  counted = today = waiting = 0
  S().set({ gold: 0, pour: null })
  void countGold(true)
}
export const addJobs = (n = 1) => {
  ledger.total += n
  waiting += n
  save()
}
/** Stopped by the Cellat: that is not finished work. */
export function noPayFor(a: AgentSnapshot | undefined) {
  if (!a?.real) return
  ledger.seen[a.real.sessionId] = mark(a)
  save()
}

export const chestAt = () => {
  const [x, z] = CHESTS[chestsOpen(S()) - 1]
  return [x, 0.55, z] as [number, number, number]
}

let pours = 0
/** Eyes on the chest, a little closer; returns how to look away again. */
export function watchChest() {
  const had = rig.zoom
  lookAt(chestAt())
  const mine = rig.focus
  rig.zoom = Math.min(had, 0.5)
  return () => {
    if (rig.zoom === Math.min(had, 0.5)) rig.zoom = had
    if (rig.focus === mine) lookAt(null)
  }
}

/** Called every now and then: throw in what has been earned, when there is someone to see it. */
export function settleGold(say: (id: string, line: string) => Promise<void>, quiet: boolean) {
  const s = S()
  const more = s.gold ? counted - s.gold : 0
  if ((!waiting && more < HANDFUL) || s.area !== 'hall' || s.letterbox || s.opening || s.showHelp || s.knock || document.hidden || s.pour) return
  const n = waiting
  waiting = 0
  const before = ledger.total - n
  const coins = n ? Math.min(56, 26 + n * 10) : 16
  const pour = { id: ++pours, n: coins }
  s.set({ gold: s.gold + more, pour })
  sound.coins(n ? coins : 9)
  act('defterdar', 'work', 2.4)
  if (n && quiet && !s.walking) {
    setTimeout(watchChest(), 3600)
  }
  setTimeout(() => S().pour === pour && S().set({ pour: null }), 3200)
  const round = [10, 25, 50, 100, 250, 500, 1000].find((r) => before < r && before + n >= r)
  if (round && quiet)
    setTimeout(() => {
      sound.davul()
      AGENTS.filter((a) => a.id !== 'cellat').forEach((a) => act(a.id, 'bow', 1.8))
      void say('sadrazam', DEMO ? DEMO_SAY.full() : t(`${round} iş tamamlandı, Hünkârım! Hazineniz dolup taşıyor.`, `${round} jobs are done, my Sultan! Your treasury overflows.`))
    }, 3300)
}

const inWords = (n: number) => {
  const say = (x: number) => x.toLocaleString(locale(), { maximumFractionDigits: 1 })
  return n >= 1e9 ? `${say(n / 1e9)} ${t('milyar', 'billion')}` : n >= 1e6 ? `${say(n / 1e6)} ${t('milyon', 'million')}` : n >= 1e3 ? `${say(Math.round(n / 1e3))} ${t('bin', 'thousand')}` : String(n)
}
export function goldLine(): string | Word {
  const { realm, agents } = S()
  if (realm && agents.defterdar?.word) return agents.defterdar.word
  if (DEMO) return DEMO_SAY.treasury()
  const g = S().gold
  const jobs = ledger.total
  return t(
    `Hazinenizde ${inWords(g)} altın var, Hünkârım.${today ? ` Bugün ${inWords(today)} altın girdi.` : ''}${jobs ? ` Bu sarayda ${jobs} iş bitti.` : ''}`,
    `Your treasury holds ${inWords(g)} pieces of gold, my Sultan.${today ? ` ${inWords(today)} came in today.` : ''}${jobs ? ` ${jobs} ${jobs === 1 ? 'job has' : 'jobs have'} been finished in this palace.` : ''}`,
  )
}
