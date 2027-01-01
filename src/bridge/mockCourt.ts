import type { CourtBridge } from './types'
import type { CourtEvent, DivanSummary, Idea, Petition, Status, Subject } from '../types'
import { DIVAN_DECISIONS, DIVAN_LINES, IDEAS, MENTIONS, NOTICES, initialSnapshots, mockReply, uid } from './mockData'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]

const NOTES: Record<Status, string[]> = {
  idle: ['Resting by the fountain', 'Waiting for orders'],
  working: ['On it', 'Deep in work', 'Halfway there'],
  waiting: ['Needs your word', 'Waiting for the Sultan'],
  done: ['Finished', 'Report ready'],
}

export class MockCourt implements CourtBridge {
  readonly name = 'Mock court'
  private ideaIndex = Math.floor(Math.random() * IDEAS.length)
  private noticeIndex = 0

  async listAgents() {
    await wait(150)
    return initialSnapshots()
  }

  async sendMessage(agentId: string, text: string) {
    await wait(900 + Math.random() * 900)
    return { id: uid(), from: 'agent' as const, text: mockReply(agentId, text), at: new Date().toISOString() }
  }

  async issueFerman() {
    await wait(200)
    return { id: uid('ferman') }
  }

  async holdDivan(): Promise<DivanSummary> {
    await wait(300)
    const speeches = Object.entries(DIVAN_LINES).map(([agentId, lines]) => ({ agentId, line: pick(lines) }))
    return {
      id: uid('divan'),
      heldAt: new Date().toISOString(),
      speeches,
      decisions: DIVAN_DECISIONS,
      summary: 'A good day for the realm: revenue up 21%, build 1.8 ready, templates next. Two decisions wait for your seal.',
    }
  }

  async nextIdea(): Promise<Idea> {
    const idea = IDEAS[this.ideaIndex++ % IDEAS.length]
    return { ...idea, id: uid('idea') }
  }

  private petitions: Petition[] = [
    { id: 'p1', agentId: 'mimar', from: 'the new build', text: 'Yeni sürüm hazır, mağazaya göndereyim mi?', context: 'Bütün testler geçti. İki ekran yenilendi.', yesNo: true, at: new Date().toISOString() },
    { id: 'p2', agentId: 'defterdar', from: 'pricing', text: 'Yıllık plan için hangi fiyatı deneyelim?', context: 'Üç fiyat hazırladım: 29, 39 ve 49 dolar.', yesNo: false, at: new Date().toISOString() },
  ]
  async listPetitions() {
    return this.petitions
  }
  async answerPetition(id: string) {
    await wait(200)
    this.petitions = this.petitions.filter((p) => p.id !== id)
  }

  private subjects: Subject[] = (
    [
      ['m1', 'Claude', 'new-build', 'Release 1.8', 'mimar', 'working'],
      ['m2', 'Codex', 'pricing', 'Three prices to test', 'defterdar', 'idle'],
      ['m3', 'Claude', 'trend-watch', 'What people post about', 'muneccim', 'done'],
      ['m4', 'Codex', 'micro', 'Small fixes', null, 'working'],
      ['m5', 'Gemini', 'Old Landing Page', 'First draft of the site', null, 'idle'],
    ] as const
  ).map(([sessionId, agent, workspace, title, seat, status]) => ({ sessionId, agent, workspace, title, seat, status, name: `${agent} · ${workspace}`, away: false }))
  async listSubjects() {
    return this.subjects
  }
  async sentence(id: string, act: 'stop' | 'remove' | 'pardon') {
    await wait(200)
    const told = act !== 'pardon' && this.subjects.some((s) => s.sessionId === id && s.status === 'working')
    this.subjects = this.subjects.map((s) => (s.sessionId === id ? { ...s, away: act === 'remove' || (act === 'stop' && s.away), status: told ? 'done' : s.status } : s))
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
    const ids = ['sadrazam', 'defterdar', 'mimar', 'muneccim', 'cellat']
    const statusTimer = setInterval(() => {
      const status = pick<Status>(['idle', 'working', 'working', 'done', 'waiting'])
      onEvent({ type: 'status', agentId: pick(ids), status, note: pick(NOTES[status]) })
    }, 14_000)
    const noticeTimer = setInterval(() => {
      const n = NOTICES[this.noticeIndex++ % NOTICES.length]
      onEvent({ type: 'notice', ...n })
    }, 48_000)
    let mentionIndex = 0
    const mentionTimer = setInterval(() => onEvent({ type: 'mention', ...MENTIONS[mentionIndex++ % MENTIONS.length] }), 75_000)
    const first = setTimeout(() => onEvent({ type: 'notice', ...NOTICES[this.noticeIndex++] }), 9_000)
    return () => {
      clearInterval(statusTimer)
      clearInterval(noticeTimer)
      clearTimeout(first)
      clearInterval(mentionTimer)
    }
  }
}
