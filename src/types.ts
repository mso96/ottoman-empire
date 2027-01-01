// Shared types. Everything the 3D palace shows comes through these shapes,
// so a real backend only has to produce them (see src/bridge).

export type Status = 'idle' | 'working' | 'waiting' | 'done'

export type Anim = 'idle' | 'walk' | 'talk' | 'bow' | 'kneel' | 'execute' | 'work'

/** A rigged character file. Clip names are matched loosely if not given (idle, walk, talk, bow, kneel...). */
export interface ModelRef {
  url?: string // default: /models/<agent id>.glb
  scale?: number
  clips?: Partial<Record<Anim, string>>
}

export type Mood = 'content' | 'wrathful' | 'melancholy' | 'festive'

/** What is said, and under it what it is about: a recorded voice knows no names and no numbers. */
export interface Word {
  text: string
  fact?: string
}

export interface Metric {
  label: string
  value: string
  delta?: string
  up?: boolean
}

export interface Report {
  title: string
  updatedAt: string // ISO
  summary: string
  bullets: string[]
  metrics?: Metric[]
  series?: { label: string; values: number[]; unit?: string }
}

export interface ChatMessage {
  id: string
  from: 'sultan' | 'agent' | 'system'
  text: string
  at: string // ISO
}

export interface AgentDef {
  id: string
  title: string // palace title: "Sadrazam", "Grand Vizier"
  to: string // whom a word goes to: "Sadrazam'a", "the Grand Vizier"
  role: string // agent role, e.g. "Chief of Staff"
  duty: string
  /** Where they stand in the hall, metres (x, z). The throne is at the origin, the hall opens toward +z. */
  spot: [number, number]
  pose: 'stand' | 'kneel'
  /** height of the eyes, metres */
  eye?: number
  council?: boolean
  colors: { robe: string; inner: string } // for their crest in the UI
  voice: { pitch: number; rate: number }
  model?: ModelRef
}

export interface AgentSnapshot {
  id: string
  status: Status
  note: string // short line under the badge
  report: Report
  chat: ChatMessage[]
  /** what they answer to "what did you do today?" */
  brief?: string
  /** in an empire made of a GitHub page: what stands over their head, and what they say before the throne */
  carries?: string
  word?: Word
  /** The real agent behind the courtier; null when nobody is there. Left out by the mock court. */
  real?: { name: string; sessionId: string } | null
}

/** Every agent the Cellat can reach, with or without a courtier. */
export interface Subject {
  sessionId: string
  name: string // "Claude · my-project"
  agent: string
  workspace: string
  title: string
  /** the courtier who carries it */
  seat: string | null
  status: Status
  /** sent away from the palace; the chat itself is untouched */
  away: boolean
  /** a GitHub project: how long nobody has touched it */
  since?: string
}

export interface FermanDraft {
  to: string // agent id
  text: string
}

export interface Ferman extends FermanDraft {
  id: string
  sealedAt: string
  state: 'carrying' | 'delivered' | 'done'
}

export interface Idea {
  id: string
  text: string
  why: string
  suggestedFor: string // agent id who should take it
}

/** A question an agent stopped on: it waits for the Sultan's answer. */
export interface Petition {
  id: string
  agentId: string
  /** the work it is about, e.g. the workspace */
  from: string
  text: string
  /** what they said just before it */
  context: string
  /** can yes or no be the whole answer? */
  yesNo: boolean
  at: string
  /** the agent is waiting for the answer in the middle of its work */
  live?: boolean
  /** how it is brought, when not in its own words */
  word?: Word
  /** where it can be read in full */
  url?: string
}

export interface DivanSpeech {
  agentId: string
  line: string
  fact?: string
}

export interface DivanSummary {
  id: string
  heldAt: string
  speeches: DivanSpeech[]
  decisions: string[]
  summary: string
}

/** Events pushed by the court (mock timer or real server-sent events). */
export type CourtEvent =
  | { type: 'snapshot'; agentId: string; snapshot: AgentSnapshot }
  | { type: 'status'; agentId: string; status: Status; note: string }
  | { type: 'report'; agentId: string; report: Report }
  | { type: 'message'; agentId: string; message: ChatMessage }
  /** `finished`: the work they were on is done */
  | { type: 'notice'; agentId: string; title: string; body: string; finished?: boolean }
  | { type: 'petition'; agentId: string; petition: Petition }
  /** the agent left before it was answered */
  | { type: 'withdrawn'; id: string }
  | { type: 'execution'; agentId: string; target: string }
  | { type: 'mention'; author: string; text: string }
