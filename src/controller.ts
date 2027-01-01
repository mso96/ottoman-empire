import * as THREE from 'three'
import { DEMO } from './env'
import { locale, t } from './lang'
import { DEMO_SAY, REALM_SAY, SAY } from './phrases'
import { court, seat } from './bridge'
import { useCourt } from './store'
import { AGENTS, AGENT_BY_ID } from './data/agents'
import { AUDIENCE, EYE, HALL } from './data/hall'
import { BLOCK, inChamber } from './data/chamber'
import { SLOWMO, act, faceThrone, home, motion, walkTo } from './motion'
import { endShot, lookAt, playShot } from './camera'
import { hush, prepare, setVoiceEnabled, speak } from './voice'
import { sound } from './audio/ambience'
import { recordClip } from './record'
import { readName, visit, type Realm } from './realm'
import type { CourtEvent, Idea, Mood, Word } from './types'
import { mentionTitle, uid } from './bridge/mockData'
import { addJobs, noteWork, openLedger, recount } from './gold'
import { player, sit, walkFromUrl } from './walk'
import { addPetition, agentMoved, petitionGone, dropMatter, loadPetitions, refreshCourt, startOver, workDone } from './command'

// Orchestration: turns the Sultan's clicks and the court's events into walking, bowing,
// speaking, camera moves and sounds. React only renders what the store says.

const S = () => useCourt.getState()
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const now = () => new Date().toISOString()
const v3 = (x: number, z: number) => new THREE.Vector3(x, 0, z)

export // a visitor meets the petitions first
const IDEA_FIRST_MS = DEMO ? 120_000 : 25_000
export const IDEA_EVERY_MS = 3 * 60_000
const DOOR = v3(0, 25.4)
/** the Cellat's own door, on the hall side */
const CELLAT_DOOR = v3(HALL.halfWidth - 1.2, 20)

/** Where to look to meet someone's eyes. */
export function headOf(id: string) {
  const m = motion(id)
  const kneel = AGENT_BY_ID[id]?.pose === 'kneel' && !m.target && m.pos.distanceTo(home(id)) < 0.2
  return new THREE.Vector3(m.pos.x, kneel ? 1.05 : (AGENT_BY_ID[id]?.eye ?? 1.62), m.pos.z)
}

export const busy = () => S().divan.phase === 'gathering' || S().divan.phase === 'speaking' || !!S().execution

let begun: Promise<void> | null = null
export const boot = () => (begun ??= begin())
async function begin() {
  // loaded again on the throne of a GitHub page: its court is fetched before anyone is seen; if it cannot be, back to the gate
  const login = DEMO && !S().opening && readName(location.pathname.slice(1))
  if (login) await visit(login).then(name, () => S().set({ opening: 'title' }))
  S().set({ bridgeName: court.name })
  setVoiceEnabled(S().voice && !S().muted)
  sound.setMood(S().mood)
  const list = await court.listAgents()
  openLedger(list)
  S().setAgents(list)
  AGENTS.forEach((a) => motion(a.id))
  walkFromUrl()
  leave = court.subscribe(onEvent)
  scheduleIdea(IDEA_FIRST_MS)
  scheduleLife()
  void loadPetitions()
  // ?demo=summon:mimar | divan | cellat | ferman:mimar | disperse — plays a scene, for screenshots and demos
  const demo = new URLSearchParams(location.search).get('demo')
  if (demo) setTimeout(() => runDemo(demo), 1500)
}

let leave = () => {}
/** The palace takes a name: the court is theirs from now on, and so is the address. */
function name(realm: Realm | null) {
  seat(realm)
  S().set({ realm })
  history.replaceState(null, '', `/${realm?.login ?? ''}${location.search}`)
}

/** On the web page: the projects of a GitHub page fill the palace; without a name it is the made-up court. Throws why not (realm.ts). */
export async function crown(text: string) {
  const login = readName(text)
  if (!login && text.trim()) throw new Error('none')
  const realm = login ? await visit(login) : null
  if (!realm && !S().realm) return history.replaceState(null, '', `/${location.search}`)
  await boot()
  leave()
  name(realm)
  if (S().divan.phase !== 'idle') closeDivan()
  if (S().audienceId) dismiss(false)
  startOver()
  S().set({ deeds: [], feed: [], news: [], idea: null, sealed: null, clip: null })
  recount()
  await refreshCourt()
  leave = court.subscribe(onEvent)
  scheduleIdea(IDEA_FIRST_MS)
}

function runDemo(demo: string) {
  const [what, arg] = demo.split(':')
  if (what === 'summon') void summon(arg || 'sadrazam')
  if (what === 'divan') void holdDivan()
  if (what === 'cellat') void execute(t('Masaüstü sürümünü öldürelim.', 'Kill the desktop version.'))
  if (what === 'ferman') void sealFerman(arg || 'mimar', t('Her App Store yorumuna bir saat içinde cevap veren bir ajan kurun.', 'Build an agent that answers every App Store review within the hour.'))
  if (what === 'disperse') disperse()
}

// ---------- speaking with subtitles ----------

let lineToken = 0
/** An agent speaks: subtitle on screen, browser voice if allowed, mouth moving. */
export async function say(id: string, line: string | Word, opts: { look?: boolean } = {}) {
  const token = ++lineToken
  const { text, fact } = typeof line === 'string' ? { text: line } : line
  S().set({ caption: { agentId: id, text, fact } })
  if (opts.look !== false && id !== 'sultan' && !inChamber(motion(id).pos.x)) lookAt(headOf(id))
  await speak(id, text)
  // what is only written wants a moment longer
  if (fact && token === lineToken) await sleep(900)
  if (token === lineToken) S().set({ caption: null })
}

/** The Sultan's own words from the microphone, as a subtitle. */
export async function sultanSaid(text: string) {
  const token = ++lineToken
  S().set({ caption: { agentId: 'sultan', text } })
  await sleep(2600)
  if (token === lineToken) S().set({ caption: null })
}

function sultanSays(text: string, ms = 1800) {
  const token = ++lineToken
  S().set({ caption: { agentId: 'sultan', text } })
  return Promise.all([S().voice && !S().muted ? speak('sultan', text) : null, sleep(ms)]).then(() => token === lineToken && S().set({ caption: null }))
}

// ---------- audience before the throne ----------

let audienceToken = 0
/** Calls someone before the throne to say `line`, or their report. True when they were heard out. `still`: asked on arrival, whether the line is still worth saying. */
export async function summon(id: string, line?: string | Word, still = () => true): Promise<boolean> {
  if (busy() || S().dispersed && id !== 'katip') return false
  const st = S()
  if (st.audienceId === id) {
    if (line === undefined) return true
    const t = ++audienceToken
    const m = motion(id)
    // called again while still on the way: speak on arrival
    while (m.target && t === audienceToken) await sleep(100)
    if (t !== audienceToken) return false
    act(id, 'bow', 0.9)
    if (line && still()) await say(id, line)
    return t === audienceToken
  }
  // anyone may be clicked: then whatever was being decided is put off
  if (line === undefined) dropMatter()
  if (st.audienceId) dismiss(false)
  const token = ++audienceToken
  S().set({ audienceId: id, audienceTab: id === 'cellat' ? 'heads' : 'report', hoverId: null })
  sound.chime()
  const a = AGENT_BY_ID[id]
  const m = motion(id)
  // on foot, they stay where they are and turn to you
  if (S().walking) {
    if (m.pace === undefined) m.face = Math.atan2(player.x - m.pos.x, player.z - m.pos.z)
    if (S().area === 'hall') act(id, 'bow', 1.8)
    return report(id, a.title, token, still() ? line : '')
  }
  // the Cellat comes up from his chamber
  if (inChamber(m.pos.x)) m.pos.copy(CELLAT_DOOR)
  const stop = v3(AUDIENCE[0], AUDIENCE[1])
  const far = m.pos.distanceTo(stop)
  lookAt(headOf(id))
  if (far > 0.3) {
    await new Promise<void>((resolve) => walkTo(id, stop, resolve, far > 8 ? 2.8 : 1.8))
    // keep looking at them while they walk
  }
  if (token !== audienceToken) return false
  m.rotY = faceThrone(m.pos)
  lookAt(headOf(id))
  act(id, 'bow', 1.8)
  await sleep(1300)
  return report(id, a.title, token, still() ? line : '')
}

async function report(id: string, title: string, token: number, given?: string | Word) {
  if (token !== audienceToken) return false
  if (given !== undefined) {
    if (given) await say(id, given)
    return token === audienceToken
  }
  const snap = S().agents[id]
  const fresh = S().feed.filter((n) => n.agentId === id && n.kind !== 'ferman').at(-1)
  S().set({ news: S().news.filter((n) => n !== id) })
  S().patchAgent(id, { unread: 0 })
  const after = DEMO && fresh?.kind === 'execution'
  if (snap?.word && !after) {
    await say(id, snap.word)
    return token === audienceToken
  }
  const line = after ? DEMO_SAY.after() : fresh ? `${fresh.title}. ${fresh.body}` : snap?.report.summary ?? t(`${title} emrinizde.`, `${title}, at your service.`)
  await say(id, SAY.hail(line))
  return token === audienceToken
}

export function dismiss(withBow = true) {
  const id = S().audienceId
  audienceToken++
  S().set({ audienceId: null, audienceTab: 'report' })
  lookAt(null)
  if (!id) return
  const stayed = S().walking || motion(id).face !== undefined
  motion(id).face = undefined
  if (S().caption?.agentId === id) {
    hush()
    S().set({ caption: null })
  }
  if (stayed) return
  const down = () => motion(id).pos.copy(home(id))
  const back = () => id === 'cellat' ? walkTo(id, CELLAT_DOOR, down, 2.4) : walkTo(id, S().dispersed && id !== 'katip' ? DOOR : home(id), undefined, 2.2)
  if (withBow) {
    act(id, 'bow', 1.1)
    setTimeout(back, 900)
  } else back()
}

export async function sendChat(id: string, text: string) {
  const words = text.trim()
  if (!words) return
  S().pushChat(id, { id: uid(), from: 'sultan', text: words, at: now() })
  S().set({ typing: { ...S().typing, [id]: true } })
  try {
    const reply = await court.sendMessage(id, words)
    S().pushChat(id, reply)
    void say(id, reply.text)
  } catch (e) {
    S().pushChat(id, { id: uid(), from: 'system', text: `${t('Sözünüz ulaşmadı', 'The message did not arrive')}: ${(e as Error).message}`, at: now() })
  } finally {
    S().set({ typing: { ...S().typing, [id]: false } })
  }
}

// ---------- ferman ----------

export function openFerman(to: string | null = null) {
  S().set({ fermanOpen: true, fermanTo: to ?? S().audienceId })
}

/** `share`: offer the card to post; `spoken`: what they answer. */
export async function sealFerman(to: string, text: string, { share = true, spoken = SAY.obey() } = {}) {
  let id: string
  try {
    id = (await court.issueFerman({ to, text })).id
  } catch (e) {
    S().pushNews({ agentId: to, title: t('Ferman ulaşmadı', 'The decree did not arrive'), body: (e as Error).message, kind: 'notice' })
    return
  }
  const sealedAt = now()
  if (share) S().set({ sealed: { id, to, text, sealedAt } })
  else sound.seal()
  S().pushChat(to, { id: uid(), from: 'system', text: `${t('Ferman mühürlendi', 'Decree sealed')}: “${text}”`, at: sealedAt })
  S().setStatus(to, 'working', `${t('Ferman', 'Decree')}: ${text.length > 34 ? text.slice(0, 32) + '…' : text}`)
  // the one it is addressed to bows and answers
  act(to, 'bow', 1.6)
  await sleep(700)
  if (spoken) await say(to, spoken)
  S().pushNews({ agentId: to, title: t('Fermanı aldı', 'Received the decree'), body: text, kind: 'ferman' })
  return id
}

// ---------- news ----------

function bringNews(agentId: string, title: string, body: string, kind: 'notice' | 'mention' = 'notice') {
  sound.chime()
  S().pushNews({ agentId, title, body, kind })
  const a = S().agents[agentId]
  if (a) S().patchAgent(agentId, { unread: a.unread + 1 })
  if (S().news.includes(agentId) || S().audienceId === agentId || busy() || S().dispersed) return
  S().set({ news: [...S().news, agentId] })
  // step forward a little, toward the throne, and bow: "I have news"
  const m = motion(agentId)
  if (m.target || inChamber(m.pos.x)) return
  if (m.pace !== undefined) return act(agentId, 'bow', 1.4)
  const toward = v3(EYE[0], EYE[2]).sub(m.pos).setY(0)
  const d = toward.length()
  if (d > 2.5) walkTo(agentId, m.pos.clone().addScaledVector(toward.normalize(), Math.min(1.4, d - 2.2)), () => act(agentId, 'bow', 1.4), 1.1)
  else act(agentId, 'bow', 1.4)
}

// ---------- the Cellat ----------

/** "Off with his head!" For those who know the password a short slow-motion cutscene at the block, recorded as a vertical clip; the others see his door. */
export async function execute(label: string, opts: { cutscene: boolean } = { cutscene: true }) {
  if (S().execution) return
  if (opts.cutscene) dropMatter()
  // ordered from before his wall: that is where the Sultan is afterwards, for the next one
  const stood = S().walking && S().area === 'cellat' ? { ...player, keys: player.keys } : null
  if (opts.cutscene && !document.hidden) sit()
  const exId = uid('ex')
  if (!opts.cutscene || document.hidden) {
    act('cellat', 'execute', 2.4)
    setTimeout(() => sound.chop(), 1100)
    S().pushNews({ agentId: 'cellat', title: t('İnfaz edildi', 'Executed'), body: label, kind: 'execution' })
    return
  }
  if (S().audienceId) dismiss(false)
  if (stood) {
    const [bx, bz] = BLOCK
    S().set({ area: 'cellat' })
    playShot([bx - 2.2, 2.2, bz - 6.6], [bx - 1.6, 2.1, bz - 6.4], [bx + 0.6, 1.3, bz], [bx + 0.6, 1.3, bz], 2, 46)
  }
  S().set({ letterbox: true, hoverId: null })
  const clip = S().unlocked ? recordClip('cellat', 12_500) : null
  await sultanSays(SAY.behead(), 1500)
  const cellat = motion('cellat')
  if (!inChamber(cellat.pos.x)) cellat.pos.copy(home('cellat'))
  sound.whoosh()
  await (S().unlocked ? atTheBlock(exId, label) : behindTheDoor(exId, label))
  S().set({ caption: { agentId: 'cellat', text: `${t('İnfaz edildi', 'Executed')}: ${label}` } })
  await sleep(2600)
  sound.whoosh()
  if (!stood) {
    S().set({ area: 'hall' })
    playShot([0, 2.05, -0.6], [...EYE], [0, 1.6, 6], [0, 1.6, 6], 1.2, 54)
    await sleep(1250)
  }
  endShot()
  if (stood) {
    Object.assign(player, stood)
    S().set({ walking: true, area: 'cellat' })
  }
  cellat.face = undefined
  S().set({ letterbox: false, caption: null, execution: null })
  walkTo('cellat', home('cellat'), undefined, 1.6)
  S().pushNews({ agentId: 'cellat', title: t('İnfaz edildi', 'Executed'), body: label, kind: 'execution' })
  await clip
}

/** His door from the hall: one hears it, and it shakes. */
async function behindTheDoor(id: string, label: string) {
  walkTo('cellat', home('cellat'))
  const [x, z] = [HALL.halfWidth - 0.45, 20]
  const near: [number, number, number] = [x - 6, 1.8, z + 0.15]
  const door: [number, number, number] = [x, 1.9, z]
  playShot([x - 10, 2.1, z + 0.4], near, door, door, 2.9, 46)
  S().set({ area: 'hall', execution: { id, label, hitAt: Infinity } })
  await sleep(500)
  await Promise.all([say('cellat', SAY.blow(), { look: false }), sleep(2500)])
  sound.chop(true)
  await sleep(120)
  playShot([near[0], near[1] + 0.06, near[2]], near, door, door, 0.45, 46)
  await sleep(1100)
}

/** He steps up to the block and does his work. */
async function atTheBlock(exId: string, label: string) {
  const [bx, bz] = BLOCK
  const cellat = motion('cellat')
  playShot([bx - 1.6, 2.1, bz - 6.4], [bx - 3.0, 1.75, bz - 4.0], [bx + 0.6, 1.3, bz], [bx + 0.4, 1.05, bz], 2.6, 46)
  S().set({ area: 'cellat', execution: { id: exId, label, hitAt: Infinity } })
  walkTo('cellat', v3(bx + 1.12, bz), () => (cellat.face = -Math.PI / 2), 1.3)
  await sleep(1300)
  await sleep(300)
  // the blade lands 1.42 s into the clip; its last 0.22 s and the split play at SLOWMO speed
  const SWING = 850
  const SLOW = SWING + 1200
  const HIT = SLOW + 220 / SLOWMO
  const hitAt = performance.now() / 1000 + HIT / 1000
  S().set({ execution: { id: exId, label, hitAt } })
  void say('cellat', SAY.blow(), { look: false })
  playShot([bx - 3.0, 1.75, bz - 4.0], [bx - 2.1, 1.35, bz - 2.9], [bx + 0.4, 1.05, bz], [bx + 0.35, 1.0, bz], 3.8, 40)
  setTimeout(() => act('cellat', 'execute', 4), SWING)
  setTimeout(() => {
    S().set({ slowmo: true })
    sound.whoosh(1.6)
    // close on the block for the blow itself
    playShot([bx - 1.25, 1.0, bz - 1.5], [bx - 1.05, 0.92, bz - 1.3], [bx + 0.1, 0.82, bz], [bx + 0.05, 0.74, bz - 0.05], 1.7, 44)
  }, SLOW)
  setTimeout(() => sound.chop(), HIT)
  setTimeout(() => S().set({ slowmo: false }), HIT + 1100)
  // follow the head down to the stones
  setTimeout(() => playShot([bx - 1.7, 0.95, bz - 2.6], [bx - 1.5, 0.62, bz - 2.75], [bx, 0.7, bz - 0.3], [bx - 0.3, 0.3, bz - 0.9], 1.5, 40), HIT + 1000)
  // and up to the man who did it
  setTimeout(() => playShot([bx - 0.75, 1.3, bz - 1.5], [bx - 0.55, 1.45, bz - 1.25], [bx + 1.1, 1.5, bz], [bx + 1.1, 1.6, bz], 2.2, 36), HIT + 2900)
  await sleep(5000)
}

// ---------- Kâtip's ideas ----------

let ideaTimer = 0
function scheduleIdea(ms: number) {
  clearTimeout(ideaTimer)
  ideaTimer = window.setTimeout(async () => {
    if (S().opening || S().idea || busy() || S().audienceId || S().fermanOpen || S().order || S().petition || S().sentence || S().knock || S().ear !== 'off' || S().live !== 'off') return scheduleIdea(30_000)
    const idea = await court.nextIdea().catch(() => null)
    if (!idea) return scheduleIdea(60_000)
    S().set({ idea })
    act('katip', 'bow', 0.9)
    void say('katip', S().realm ? REALM_SAY.thought() : SAY.idea(idea.text))
    scheduleIdea(IDEA_EVERY_MS)
  }, ms)
}

export async function acceptIdea(idea: Idea) {
  S().set({ idea: null })
  await court.resolveIdea(idea, 'accept')
  await sultanSays(SAY.decree(), 1400)
  sound.seal()
  await sealFerman(idea.suggestedFor, idea.text)
}

export async function rejectIdea(idea: Idea) {
  S().set({ idea: null })
  await court.resolveIdea(idea, 'reject')
  await execute(idea.text)
}

export function nextIdeaNow() {
  if (!S().idea) scheduleIdea(0)
}

// ---------- Divan ----------

export async function holdDivan() {
  if (S().divan.phase !== 'idle' || S().execution) return
  dropMatter()
  sit()
  if (S().audienceId) dismiss(false)
  if (S().dispersed) reassemble()
  S().set({ divan: { phase: 'gathering', summary: null, speaker: -1 }, letterbox: true })
  sound.davul()
  const summary = await court.holdDivan()
  prepare(summary.speeches.map((s) => ({ id: s.agentId, text: s.line })))
  await sleep(1800)
  S().set({ divan: { phase: 'speaking', summary, speaker: 0 } })
  await sultanSays(SAY.open(), 1800)
  for (let i = 0; i < summary.speeches.length; i++) {
    if (S().divan.phase !== 'speaking') break
    const sp = summary.speeches[i]
    S().set({ divan: { ...S().divan, speaker: i } })
    const m = motion(sp.agentId)
    const spot = home(sp.agentId)
    // step forward one pace to speak, then back
    const fwd = v3(EYE[0], EYE[2]).sub(spot).setY(0).normalize()
    walkTo(sp.agentId, spot.clone().addScaledVector(fwd, 0.9), () => act(sp.agentId, 'bow', 1), 1.2)
    await sleep(900)
    if (S().divan.phase !== 'speaking') break
    await say(sp.agentId, { text: sp.line, fact: sp.fact })
    await sleep(250)
    if (!m.target) walkTo(sp.agentId, spot, undefined, 1.0)
  }
  lookAt(null)
  if (S().divan.phase === 'speaking') S().set({ divan: { ...S().divan, phase: 'summary', speaker: -1 }, letterbox: false })
}

export function closeDivan() {
  hush()
  lineToken++
  S().set({ divan: { ...S().divan, phase: 'idle', speaker: -1 }, letterbox: false, caption: null })
  AGENTS.filter((a) => a.council).forEach((a) => walkTo(a.id, home(a.id), undefined, 1.2))
  lookAt(null)
}

/** The 30-second vertical recap: each speaker framed in turn with their line burnt in. */
export async function recordDivanRecap() {
  const summary = S().divan.summary
  if (!summary || S().recording) return
  sit()
  S().set({ divan: { ...S().divan, phase: 'speaking' }, letterbox: true })
  const per = Math.min(4300, 27_000 / summary.speeches.length)
  const clip = recordClip('divan', per * summary.speeches.length + 3200)
  sound.davul()
  S().set({ caption: { agentId: 'sultan', text: `${t('Divan-ı Hümayun', 'Imperial Council')} · ${new Date(summary.heldAt).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })}` } })
  playShot([0, 2.4, -1.2], [0, 2.0, 0.6], [0, 4, 12], [0, 1.6, 7], 2.6, 46)
  await sleep(2600)
  for (const sp of summary.speeches) {
    const h = headOf(sp.agentId)
    const side = h.x > 0 ? -1 : 1
    const from: [number, number, number] = [h.x + side * 1.4, 1.75, h.z - 3.4]
    const to: [number, number, number] = [h.x + side * 0.9, 1.7, h.z - 2.2]
    playShot(from, to, [h.x, h.y, h.z], [h.x, h.y - 0.05, h.z], per / 1000, 34)
    S().set({ caption: { agentId: sp.agentId, text: sp.line, fact: sp.fact } })
    act(sp.agentId, 'talk', per / 1000)
    void speak(sp.agentId, sp.line)
    await sleep(per)
  }
  S().set({ caption: { agentId: 'sultan', text: summary.decisions[0] ? `${t('Ferman', 'Decreed')}: ${summary.decisions[0]}` : t('Böyle yazıla.', 'So it is written.') } })
  playShot([0, 2.0, 0.6], [...EYE], [0, 1.6, 7], [0, 1.6, 6], 0.8, 50)
  await sleep(700)
  endShot()
  // the clip is there to be shared, and its card lies in the hall
  if (await clip) closeDivan()
  else S().set({ divan: { ...S().divan, phase: 'summary' }, letterbox: false, caption: null })
}

// ---------- dispersing and gathering the court ----------

export function disperse() {
  if (busy()) return
  dropMatter()
  if (S().audienceId) dismiss(false)
  S().set({ dispersed: true, news: [] })
  void say('sadrazam', SAY.dismissed(), { look: false })
  sound.thud(60, 0.9, 0.5)
  AGENTS.filter((a) => a.id !== 'katip' && a.id !== 'cellat').forEach((a, i) => {
    setTimeout(() => {
      act(a.id, 'bow', 1)
      setTimeout(() => walkTo(a.id, DOOR.clone().add(v3((Math.random() - 0.5) * 1.6, 0)), undefined, 1.6), 900)
    }, i * 260)
  })
}

export function reassemble() {
  S().set({ dispersed: false })
  sound.davul()
  AGENTS.filter((a) => a.id !== 'katip' && a.id !== 'cellat').forEach((a, i) => {
    const m = motion(a.id)
    if (m.pos.distanceTo(home(a.id)) > 0.3 && !m.target) m.pos.copy(DOOR)
    setTimeout(() => walkTo(a.id, home(a.id), undefined, 2), i * 350)
  })
}

// ---------- mood ----------

const MOODS: Mood[] = ['content', 'festive', 'melancholy', 'wrathful']
export function setMood(mood?: Mood) {
  const next = mood ?? MOODS[(MOODS.indexOf(S().mood) + 1) % MOODS.length]
  S().set({ mood: next })
  sound.setMood(next)
  if (next === 'wrathful' && !S().dispersed) AGENTS.forEach((a, i) => setTimeout(() => act(a.id, 'bow', 1.4), i * 90))
}

/** what the Sultan says, ready before it is needed */
const warm = () => prepare([SAY.behead(), SAY.decree(), SAY.open()].map((text) => ({ id: 'sultan', text })))
export function setMuted(muted: boolean) {
  S().set({ muted })
  sound.setMuted(muted)
  setVoiceEnabled(S().voice && !muted)
  if (!muted) warm()
}

export function setVoice(voice: boolean) {
  S().set({ voice })
  setVoiceEnabled(voice && !S().muted)
}

// ---------- idle life: whispers and small movements ----------

let lifeTimer = 0
function scheduleLife() {
  clearTimeout(lifeTimer)
  lifeTimer = window.setTimeout(() => {
    if (!document.hidden && !busy() && !S().dispersed) {
      // two neighbours lean toward each other for a moment
      const row = AGENTS.filter((a) => a.id !== 'katip' && a.id !== 'cellat' && S().audienceId !== a.id)
      const a = row[Math.floor(Math.random() * row.length)]
      const near = row.filter((b) => b.id !== a.id).sort((p, q) => dist(a.spot, p.spot) - dist(a.spot, q.spot))[0]
      if (near && dist(a.spot, near.spot) < 4.2 && !motion(a.id).target && !motion(near.id).target) {
        const ma = motion(a.id)
        const mb = motion(near.id)
        ma.rotY = Math.atan2(mb.pos.x - ma.pos.x, mb.pos.z - ma.pos.z)
        act(a.id, 'talk', 2.6)
        setTimeout(() => {
          mb.rotY = Math.atan2(ma.pos.x - mb.pos.x, ma.pos.z - mb.pos.z)
          act(near.id, 'talk', 2)
        }, 2200)
      }
      act('katip', 'work', 4)
    }
    scheduleLife()
  }, 7000 + Math.random() * 9000)
}
const dist = (p: [number, number], q: [number, number]) => Math.hypot(p[0] - q[0], p[1] - q[1])

// ---------- events from the court ----------

const BAD = /crash|bug|broke|slow|worst|refund|not great|çök|hata|bozul|bozuk|yavaş|berbat|iade|hoş değil/i

function onEvent(e: CourtEvent) {
  switch (e.type) {
    case 'status':
      S().setStatus(e.agentId, e.status, e.note)
      if (e.status === 'done') addJobs()
      break
    case 'snapshot':
      S().patchAgent(e.agentId, e.snapshot)
      noteWork(e.snapshot)
      if (e.snapshot.status === 'working') agentMoved(e.agentId)
      break
    case 'report':
      S().patchAgent(e.agentId, { report: e.report })
      break
    case 'message':
      S().pushChat(e.agentId, e.message)
      bringNews(e.agentId, t(`${AGENT_BY_ID[e.agentId]?.title ?? 'Bir saraylı'} yazıyor`, `${AGENT_BY_ID[e.agentId]?.title ?? 'A courtier'} writes`), e.message.text)
      break
    case 'petition':
      addPetition(e.petition)
      break
    case 'withdrawn':
      petitionGone((p) => p.id === e.id)
      break
    case 'notice':
      if (e.finished && workDone(e.agentId)) {
        S().pushNews({ agentId: e.agentId, title: e.title, body: e.body, kind: 'notice' })
        break
      }
      bringNews(e.agentId, e.title, e.body)
      break
    case 'execution':
      void execute(e.target, { cutscene: false })
      break
    case 'mention': {
      // the court reacts to what the world says on X
      const bad = BAD.test(e.text)
      bringNews('muneccim', mentionTitle(e.author), e.text, 'mention')
      if (busy() || S().dispersed) break
      if (bad) setTimeout(() => act('cellat', 'execute', 2.2), 1200)
      else AGENTS.filter((a) => a.council).forEach((a, i) => setTimeout(() => act(a.id, 'bow', 0.8), 600 + i * 120))
      break
    }
  }
}
