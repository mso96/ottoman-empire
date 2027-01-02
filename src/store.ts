import { mock, palace, startQuality } from './env'
import { create } from 'zustand'
import lock from './lock.json'
import type { Realm } from './realm'
import type { AgentSnapshot, ChatMessage, DivanSummary, Idea, Petition, Mood, Status, Subject, Word } from './types'

export type Quality = 'high' | 'low'
export type Area = 'hall' | 'library' | 'treasury' | 'cellat'

export interface Caption extends Word {
  agentId: string | 'sultan'
}

export interface NewsItem {
  id: string
  agentId: string
  title: string
  body: string
  kind: 'notice' | 'mention' | 'ferman' | 'execution'
}

export interface SealedFerman {
  id: string
  to: string
  text: string
  sealedAt: string
  /** it took a head */
  death?: boolean
}

export interface Clip {
  url: string
  mime: string
  kind: 'cellat' | 'divan'
  name: string
}

export type DivanPhase = 'idle' | 'gathering' | 'speaking' | 'summary'

interface CourtState {
  /** which room we are in, whether on foot, and the room behind the door we stand at */
  area: Area
  walking: boolean
  door: Area | null
  ready: boolean
  /** the start screen, then the way down the hall to the throne; null: the Sultan sits */
  opening: 'title' | 'way' | null
  /** the hall stands: everything is loaded and has been drawn */
  built: boolean
  bridgeName: string
  /** on the web page: whose GitHub page fills the palace; null: the court is made up */
  realm: Realm | null
  agents: Record<string, AgentSnapshot & { unread: number }>
  typing: Record<string, boolean>

  /** who the Sultan is looking at / pointing at */
  hoverId: string | null
  /** who stands before the throne for an audience */
  audienceId: string | null
  audienceTab: 'report' | 'chat' | 'heads'
  caption: Caption | null
  letterbox: boolean
  /** agent ids with unheard news (they step forward) */
  news: string[]
  feed: NewsItem[]
  idea: Idea | null
  /** questions waiting for the Sultan; the one being heard now */
  petitions: Petition[]
  petition: Petition | null
  /** an order heard or typed, read back and not yet sent; `to` null: for whom? `answers`: it is the answer to a petition */
  order: { to: string | null; text: string; answers?: Petition } | null
  /** tokens spent, one piece of gold each; `pour`: some of it is falling into the chest now */
  gold: number
  /** how many coins to show falling */
  pour: { id: number; n: number } | null
  /** every agent, for the Cellat */
  subjects: Subject[]
  /** the Cellat asks before he acts: on whom, and what */
  sentence: { act: 'stop' | 'remove'; on: Subject[] } | null
  /** the microphone: off, asking for permission, open, or being understood */
  ear: 'off' | 'asking' | 'open' | 'thinking'
  /** talking freely with the court, without pressing anything in between */
  live: 'off' | 'opening' | 'on'
  /** why the Sultan was not heard */
  earNote: string | null
  divan: { phase: DivanPhase; summary: DivanSummary | null; speaker: number }
  fermanOpen: boolean
  fermanTo: string | null
  sealed: SealedFerman | null
  execution: { id: string; label: string; hitAt: number } | null
  slowmo: boolean
  recording: { kind: Clip['kind']; until: number } | null
  clip: Clip | null
  mood: Mood
  dispersed: boolean

  /** hours, e.g. ?time=21 to see the hall at night */
  timeOverride: number | null
  quality: Quality
  muted: boolean
  voice: boolean
  showHelp: boolean
  showSetup: boolean
  /** on the web page: your empire to show around, or how to found one; or how to have the palace on your own computer */
  showOwn: boolean | 'install'
  /** this browser knows the password of the Cellat's chamber */
  unlocked: boolean
  /** the guard at its door is asking for it; what was wanted, once it is right */
  knock: (() => void) | null
  /** on the web page: what has been done of the first day */
  deeds: string[]

  set: (p: Partial<CourtState>) => void
  setAgents: (list: AgentSnapshot[]) => void
  patchAgent: (id: string, p: Partial<AgentSnapshot & { unread: number }>) => void
  setStatus: (id: string, status: Status, note: string) => void
  pushChat: (id: string, m: ChatMessage) => void
  pushNews: (n: Omit<NewsItem, 'id'>) => void
  dropNews: (id: string) => void
}

let nid = 0
const saved = (k: string) => {
  try {
    return localStorage.getItem(`saray.${k}`)
  } catch {
    return null
  }
}
/** a page loaded again goes straight back to the throne */
const inside = () => {
  try {
    return sessionStorage.getItem('saray.in') === 'true'
  } catch {
    return false
  }
}
const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams()

export const useCourt = create<CourtState>((set, get) => ({
  area: 'hall',
  walking: false,
  door: null,
  ready: false,
  opening: params.has('nohelp') || inside() ? null : 'title',
  built: false,
  bridgeName: '',
  realm: null,
  agents: {},
  typing: {},
  hoverId: null,
  audienceId: null,
  audienceTab: 'report',
  caption: null,
  letterbox: false,
  news: [],
  feed: [],
  idea: null,
  petitions: [],
  petition: null,
  order: null,
  gold: 0,
  pour: null,
  subjects: [],
  sentence: null,
  ear: 'off',
  live: 'off',
  earNote: null,
  divan: { phase: 'idle', summary: null, speaker: -1 },
  fermanOpen: false,
  fermanTo: null,
  sealed: null,
  execution: null,
  slowmo: false,
  recording: null,
  clip: null,
  mood: (saved('mood') as Mood) ?? 'content',
  dispersed: false,
  timeOverride: params.has('time') ? Number(params.get('time')) : null,
  quality: startQuality,
  muted: params.has('muted') || saved('muted') === 'true',
  voice: !params.has('muted') && saved('voice') !== 'false',
  showOwn: false,
  unlocked: saved('cellat') === lock.hash,
  knock: null,
  deeds: [],
  showSetup: !!palace && !palace.ready && !mock,
  showHelp: false,

  set: (p) => set(p),
  setAgents: (list) => set({ agents: Object.fromEntries(list.map((a) => [a.id, { ...a, unread: 0 }])), ready: true }),
  patchAgent: (id, p) => {
    const a = get().agents[id]
    if (a) set({ agents: { ...get().agents, [id]: { ...a, ...p } } })
  },
  setStatus: (id, status, note) => get().patchAgent(id, { status, note }),
  pushChat: (id, m) => {
    const a = get().agents[id]
    if (!a) return
    const reading = get().audienceId === id && get().audienceTab === 'chat'
    get().patchAgent(id, { chat: [...a.chat, m], unread: reading ? 0 : a.unread + (m.from === 'agent' ? 1 : 0) })
  },
  pushNews: (n) => {
    const id = `n${nid++}`
    set({ feed: [...get().feed.slice(-2), { ...n, id }] })
    setTimeout(() => get().dropNews(id), 12_000)
  },
  dropNews: (id) => set({ feed: get().feed.filter((n) => n.id !== id) }),
}))

useCourt.subscribe((s, prev) => {
  try {
    if (s.quality !== prev.quality) localStorage.setItem('saray.quality', s.quality)
    if (s.muted !== prev.muted) localStorage.setItem('saray.muted', String(s.muted))
    if (s.voice !== prev.voice) localStorage.setItem('saray.voice', String(s.voice))
    if (s.mood !== prev.mood) localStorage.setItem('saray.mood', s.mood)
  } catch {
    /* private mode */
  }
})
