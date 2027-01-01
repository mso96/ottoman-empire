import type { CourtBridge } from './types'
import type { CourtEvent, DivanSummary, Idea, Petition, Status, Subject } from '../types'
import { t } from '../lang'
import { DEMO_SAY } from '../phrases'
import { demoPetitions, divanDecisions, divanLines, divanSummary, ideas, initialSnapshots, mentions, mockReply, notices, subjects, uid } from './mockData'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]

const notes = (): Record<Status, string[]> => ({
  idle: [t('Şadırvanın başında dinleniyor', 'Resting by the fountain'), t('Emir bekliyor', 'Waiting for orders')],
  working: [t('İş başında', 'On it'), t('İşe gömüldü', 'Deep in work'), t('Yarısı bitti', 'Halfway there')],
  waiting: [t('Sözünüzü bekliyor', 'Needs your word'), t('Sultanı bekliyor', 'Waiting for the Sultan')],
  done: [t('Bitirdi', 'Finished'), t('Raporu hazır', 'Report ready')],
})

export class MockCourt implements CourtBridge {
  readonly name = 'Mock court'
  private ideaIndex = Math.floor(Math.random() * ideas().length)
  private noticeIndex = 0

  async listAgents() {
    await wait(150)
    return initialSnapshots()
  }

  async sendMessage(agentId: string) {
    await wait(900 + Math.random() * 900)
    return { id: uid(), from: 'agent' as const, text: mockReply(agentId), at: new Date().toISOString() }
  }

  private emit: (e: CourtEvent) => void = () => {}
  /** What was ordered comes back finished after a while, and its courtier with it. */
  private finish(agentId: string) {
    setTimeout(() => {
      this.emit({ type: 'status', agentId, status: 'done', note: notes().done[0] })
      this.emit({ type: 'notice', agentId, ...DEMO_SAY.done(), finished: true })
    }, 26_000)
  }
  async issueFerman({ to }: { to: string }) {
    await wait(200)
    this.finish(to)
    return { id: uid('ferman') }
  }

  async holdDivan(): Promise<DivanSummary> {
    await wait(300)
    const speeches = Object.entries(divanLines()).map(([agentId, lines]) => ({ agentId, line: pick(lines) }))
    return {
      id: uid('divan'),
      heldAt: new Date().toISOString(),
      speeches,
      decisions: divanDecisions(),
      summary: divanSummary(),
    }
  }

  async nextIdea(): Promise<Idea> {
    const all = ideas()
    const idea = all[this.ideaIndex++ % all.length]
    return { ...idea, id: uid('idea') }
  }

  /** the words follow the language of the palace, what was done stays done */
  private answered = new Set<string>()
  async listPetitions(): Promise<Petition[]> {
    return demoPetitions().filter((p) => !this.answered.has(p.id))
  }
  async answerPetition(id: string) {
    await wait(200)
    const p = demoPetitions().find((p) => p.id === id)
    if (p && !this.answered.has(id)) this.finish(p.agentId)
    this.answered.add(id)
  }

  private fate = new Map<string, Partial<Subject>>()
  async listSubjects(): Promise<Subject[]> {
    return subjects().map((s) => ({ ...s, ...this.fate.get(s.sessionId) }))
  }
  async sentence(id: string, act: 'stop' | 'remove' | 'pardon') {
    await wait(200)
    const s = (await this.listSubjects()).find((s) => s.sessionId === id)
    const told = act !== 'pardon' && s?.status === 'working'
    if (s) this.fate.set(id, { away: act === 'remove' || (act === 'stop' && s.away), status: told ? 'done' : s.status })
    return { told }
  }

  private spent = 62_400_000
  async countGold() {
    this.spent += 30_000
    return { tokens: this.spent, today: 3_100_000 }
  }

  async resolveIdea() {
    await wait(100)
  }

  subscribe(onEvent: (e: CourtEvent) => void) {
    this.emit = onEvent
    const ids = ['sadrazam', 'defterdar', 'mimar', 'muneccim', 'cellat']
    const statusTimer = setInterval(() => {
      const status = pick<Status>(['idle', 'working', 'working', 'done', 'waiting'])
      onEvent({ type: 'status', agentId: pick(ids), status, note: pick(notes()[status]) })
    }, 14_000)
    const noticeTimer = setInterval(() => {
      const all = notices()
      onEvent({ type: 'notice', ...all[this.noticeIndex++ % all.length] })
    }, 48_000)
    let mentionIndex = 0
    const mentionTimer = setInterval(() => onEvent({ type: 'mention', ...mentions()[mentionIndex++ % mentions().length] }), 75_000)
    const first = setTimeout(() => onEvent({ type: 'notice', ...notices()[this.noticeIndex++] }), 9_000)
    return () => {
      clearInterval(statusTimer)
      clearInterval(noticeTimer)
      clearTimeout(first)
      clearInterval(mentionTimer)
    }
  }
}
