import type { CourtBridge } from './types'
import type { AgentSnapshot, ChatMessage, CourtEvent, DivanSummary, FermanDraft, Idea, Petition, Subject } from '../types'

/**
 * Talks to a server that fronts your real agents. Endpoints (all JSON):
 *   GET  /agents                       -> AgentSnapshot[]
 *   POST /agents/:id/messages {text}   -> ChatMessage   (the agent's reply)
 *   POST /fermans {to, text}           -> {id}
 *   POST /divan                        -> DivanSummary
 *   GET  /ideas/next                   -> Idea, or 204 when there is none
 *   POST /ideas/:id {verdict}          -> 204
 *   GET  /petitions                    -> Petition[]    (questions waiting for an answer)
 *   POST /petitions/:id {answer}       -> {id}, or 409 when it is no longer open
 *   GET  /subjects                     -> Subject[]     (every agent, for the Cellat)
 *   POST /subjects/:id {do}            -> {told}        (do: stop, remove or pardon)
 *   GET  /gold                         -> {tokens, today}  (spent so far; optional)
 *   GET  /events                       -> text/event-stream, each `data:` is a CourtEvent
 */
export class HttpCourt implements CourtBridge {
  readonly name: string
  constructor(private base: string) {
    this.name = `Live court (${base})`
  }

  private async call<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(this.base + path, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    })
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `${init?.method ?? 'GET'} ${path} failed: ${res.status}`)
    return res.status === 204 ? (undefined as T) : res.json()
  }

  listAgents() {
    return this.call<AgentSnapshot[]>('/agents')
  }
  sendMessage(agentId: string, text: string) {
    return this.call<ChatMessage>(`/agents/${encodeURIComponent(agentId)}/messages`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    })
  }
  issueFerman(ferman: FermanDraft) {
    return this.call<{ id: string }>('/fermans', { method: 'POST', body: JSON.stringify(ferman) })
  }
  holdDivan(tongue?: 'tr') {
    return this.call<DivanSummary>('/divan', { method: 'POST', body: JSON.stringify({ tongue }) })
  }
  async nextIdea() {
    return (await this.call<Idea | undefined>('/ideas/next')) ?? null
  }
  async resolveIdea(idea: Idea, verdict: 'accept' | 'reject') {
    await this.call<void>(`/ideas/${encodeURIComponent(idea.id)}`, {
      method: 'POST',
      body: JSON.stringify({ verdict }),
    })
  }
  listPetitions() {
    return this.call<Petition[]>('/petitions')
  }
  async answerPetition(id: string, answer: string) {
    await this.call(`/petitions/${encodeURIComponent(id)}`, { method: 'POST', body: JSON.stringify({ answer }) })
  }
  listSubjects() {
    return this.call<Subject[]>('/subjects')
  }
  sentence(sessionId: string, act: 'stop' | 'remove' | 'pardon') {
    return this.call<{ told: boolean }>(`/subjects/${encodeURIComponent(sessionId)}`, { method: 'POST', body: JSON.stringify({ do: act }) })
  }
  countGold() {
    return this.call<{ tokens: number; today: number }>('/gold')
  }
  subscribe(onEvent: (e: CourtEvent) => void) {
    const es = new EventSource(this.base + '/events')
    es.onmessage = (m) => {
      try {
        onEvent(JSON.parse(m.data) as CourtEvent)
      } catch {
        /* ignore malformed events */
      }
    }
    return () => es.close()
  }
}
