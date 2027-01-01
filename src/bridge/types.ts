import type { AgentSnapshot, ChatMessage, CourtEvent, DivanSummary, FermanDraft, Idea, Petition, Subject } from '../types'

/**
 * The only thing the palace knows about your agents.
 * MockCourt fakes it; HttpCourt talks to your server (see README "Connecting real agents").
 * What it writes itself is in the language of the palace (src/lang.ts); the agents' own words stay as they are.
 */
export interface CourtBridge {
  readonly name: string
  /** Current state of every agent. */
  listAgents(): Promise<AgentSnapshot[]>
  /** Send a chat message from the Sultan; resolves with the agent's reply. */
  sendMessage(agentId: string, text: string): Promise<ChatMessage>
  /** A sealed decree. The agent should start working on it. */
  issueFerman(ferman: FermanDraft): Promise<{ id: string }>
  /** Run the council meeting and return what was said. */
  holdDivan(): Promise<DivanSummary>
  /** The Kâtip's next idea, or null when he has none. */
  nextIdea(): Promise<Idea | null>
  /** The Sultan accepted ("Ferman olsun") or rejected (handed to the Cellat) an idea. */
  resolveIdea(idea: Idea, verdict: 'accept' | 'reject'): Promise<void>
  /** Questions agents stopped on, waiting for the Sultan. */
  listPetitions(): Promise<Petition[]>
  /** The Sultan's answer, word for word. Fails if the question is no longer open. */
  answerPetition(id: string, answer: string): Promise<void>
  /** Every agent there is, also those without a courtier and those sent away. */
  listSubjects(): Promise<Subject[]>
  /** stop: a working agent is told to stop (`told`). remove: it leaves the palace, nothing is deleted. pardon: it may return. */
  sentence(sessionId: string, act: 'stop' | 'remove' | 'pardon'): Promise<{ told: boolean }>
  /** Tokens spent so far, which are the Sultan's gold. */
  countGold(): Promise<{ tokens: number; today: number }>
  /** Live events. Returns an unsubscribe function. */
  subscribe(onEvent: (e: CourtEvent) => void): () => void
}
