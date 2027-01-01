import { DEMO, SOURCE } from './env'
import { lang, listed, locale, t, useLang } from './lang'
import { DEMO_SAY, REALM_SAY, SAY, empire } from './phrases'
import { court } from './bridge'
import { useCourt } from './store'
import { AGENT_BY_ID } from './data/agents'
import { act } from './motion'
import { sound } from './audio/ambience'
import { hush } from './voice'
import { canHear, closeEar, ear, record, transcribe } from './ears'
import { alreadySaid, asksState, concerned, isQuestion, sentenceOf, understand, type Heard, verdict, withoutNo } from './orders'
import { busy, execute, setMuted, disperse, dismiss, holdDivan, reassemble, say, sealFerman, sendChat, sultanSaid, summon } from './controller'
import { goldLine, noPayFor, settleGold, since, watchChest } from './gold'
import { survey } from './realm'
import type { Petition, Subject, Word } from './types'

// Ruling by voice. An order is always read back and only goes to a real agent after a clear yes.
// Petitions (arz) are questions agents stopped on: one at a time they come before the throne and wait.

const S = () => useCourt.getState()
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** the device that listened, when there is something to say about it */
const heardFrom = () => (ear.device ? t(` (“${ear.device}”)`, ` from “${ear.device}”`) : '')

/** the microphone was used, so answers may be spoken too */
let byVoice = false
/** bumped whenever a new matter starts: what was under way before it no longer counts */
let matter = 0

// ---------- the microphone ----------

export async function toggleEar() {
  if (S().ear === 'open') return closeEar(true)
  if (S().ear !== 'off' || S().letterbox) return
  // who speaks to the court wants to hear it answer
  if (S().muted) setMuted(false)
  await listen(true)
}

let calledOff = false
export function stopEar() {
  calledOff = true
  closeEar(false)
}

/** `pressed`: the Sultan opened it himself, so silence deserves a word. */
async function listen(pressed = false, again = false) {
  if (!canHear || S().ear !== 'off') return
  calledOff = false
  hush()
  sound.duck(true)
  S().set({ ear: 'asking', earNote: null })
  let text = ''
  try {
    const audio = await record(() => S().set({ ear: 'open' }))
    if (!audio) {
      if (pressed && !calledOff) S().set({ earNote: t(`Hiçbir şey duymadım${heardFrom()}. Konuştuğunuz mikrofon bu mu?`, `I heard nothing${heardFrom()}. Is that the microphone you speak into?`) })
      return
    }
    S().set({ ear: 'thinking' })
    byVoice = true
    text = await transcribe(audio)
  } catch (e) {
    const { name, message } = e as Error
    const inOrca = /Electron/.test(navigator.userAgent)
    S().set({
      earNote:
        name === 'NotAllowedError'
          ? inOrca
            ? t(`Burada mikrofona izin yok. Bir daha basıp “İzin ver”i seçin. Soran olmazsa ${location.host} adresini Chrome ya da Safari’de açın.`, `The microphone is not allowed here. Press again and choose Allow. If nothing asks: open ${location.host} in Chrome or Safari.`)
            : t('Bu sayfada mikrofona izin yok. Adresin yanındaki simgeden izin verin, sonra yeniden basın.', 'The microphone is not allowed for this page. Allow it from the icon beside the address, then press again.')
          : name === 'NotFoundError'
            ? t('Bu bilgisayarda mikrofon yok.', 'This computer has no microphone.')
            : `${t('Duyamadım', 'I could not hear')}: ${message}`,
    })
    return
  } finally {
    sound.duck(false)
    S().set({ ear: 'off' })
  }
  if (text) await heard(text)
  // noise only: stay open once more before troubling the Sultan
  else if (pressed && !again) await listen(true, true)
  else if (pressed) S().set({ earNote: t(`Ses var ama söz duymadım${heardFrom()}. Yaklaşın ya da başka bir mikrofon seçin.`, `I heard sound but no words${heardFrom()}. Come closer, or choose another microphone.`) })
}

/** Listen again after the court has spoken, but only in a conversation that began by voice. */
async function listenBack(mine: number) {
  if (byVoice && mine === matter && S().live === 'off' && !S().muted && (S().order || S().petition || S().sentence)) await listen()
}

/** Free conversation begins: whoever was talking stops, what lies open for a decision stays. */
export function giveFloor() {
  matter++
  hush()
  welcomed = true
  if (S().audienceId && !S().order && !S().petition && !S().sentence) dismiss()
}

/** Everything the Sultan says ends up here. */
export async function heard(text: string) {
  void sultanSaid(text)
  const { order, petition } = S()
  const v = verdict(text)
  if (S().sentence) {
    if (v === 'yes') return carryOut()
    if (v === 'no') return spare()
  }
  if (order) {
    if (v === 'yes') return sendOrder()
    if (v === 'no') return cancelOrder()
    const fixed = withoutNo(text)
    const u = understand(fixed, lang())
    if (u.kind === 'summon') return propose(u.to, order.text)
    if (u.kind !== 'order') return court_(u)
    // "to whom?" answered with the name of the work
    const named = order.to ? null : (u.to ?? whose(fixed))
    if (named && fixed.split(/\s+/).length <= 3) return propose(named, order.text)
    return propose(u.to ?? order.to, u.text, u.to && u.to !== order.to ? undefined : order.answers)
  }
  if (await toTheCellat(text)) return
  const u = understand(text, lang())
  if (petition) {
    if (v && petition.yesNo) return answer(v)
    if (u.kind === 'order' && (!u.to || u.to === petition.agentId)) return propose(petition.agentId, v ? text : u.text, petition)
  }
  if (u.kind === 'summon') return void summon(u.to)
  if (u.kind !== 'order') return court_(u)
  if (v) return // a stray yes with nothing to answer
  // whoever's work it is comes, also when somebody else is standing here
  const to = u.to ?? whose(u.text) ?? S().audienceId
  // a question about nobody's work in particular is for the Sadrazam
  return isQuestion(u.text) ? reply(to ?? 'sadrazam', u.text) : propose(to, u.text)
}

const people = () =>
  Object.values(S().agents)
    .filter((a) => a.id !== 'sadrazam' && a.real !== null)
    .map((a) => ({
      id: a.id,
      name: `${a.real?.name.split(' · ').slice(1).join(' ') ?? ''}|${a.report.title}`,
      said: [a.report.summary, ...a.report.bullets, ...a.chat.map((m) => m.text)],
      at: Date.parse(a.report.updatedAt) || 0,
    }))
const whose = (text: string) => concerned(text, people())

/** They answer from their own work at once; what they have not said yet can be asked of the agent, after a yes. */
async function reply(id: string, text: string) {
  const a = S().agents[id]
  if (!a || id === 'sadrazam' || a.real === null) return propose(id, text)
  if (asksState(text)) {
    dropMatter()
    return void summon(id, tellOf(id))
  }
  const line = alreadySaid(text, a.chat.filter((m) => m.from === 'agent').map((m) => m.text))
  if (!line) return propose(id, text, undefined, t('Bunu henüz konuşmadık, Hünkârım. Ajana sorayım mı?', 'We have not spoken of that yet, my Sultan. Shall I ask the agent?'))
  const short = line.length > 260 ? `${line.slice(0, 258).replace(/\s+\S*$/, '')}…` : line
  return propose(id, text, undefined, t(`Hünkârım, en son şunu söylemiştim: ${short} Ajana bir daha sorayım mı?`, `My Sultan, this is what I last said: ${short} Shall I ask the agent again?`))
}

/** Their own account of the work. */
function tellOf(id: string) {
  const a = S().agents[id]
  return SAY.hail(a?.brief ?? a?.report.summary ?? '')
}

async function court_(u: Exclude<Heard, { kind: 'order' | 'summon' }>) {
  const { kind } = u
  const one = u.kind === 'report' ? (u.to ?? S().audienceId) : null
  dropMatter()
  if (kind === 'report') return one ? void summon(one, tellOf(one)) : void holdDivan()
  if (kind === 'gold') return void showGold()
  if (kind === 'realm') return void summon('sadrazam', tellOf('sadrazam'))
  if (kind === 'greet') return void say(S().audienceId ?? 'sadrazam', t('Sağ olun, Hünkârım. Emrinizdeyiz.', 'Long life to you, my Sultan. We are at your service.'))
  if (kind === 'praise') return void say(S().audienceId ?? 'sadrazam', t('Sizin sayenizde, Hünkârım.', 'By your grace, my Sultan.'))
  if (kind === 'hush') {
    hush()
    S().set({ caption: null })
  }
  if (kind === 'divan') void holdDivan()
  if (kind === 'disperse') disperse()
  if (kind === 'gather') reassemble()
  if (kind === 'dismiss') dismiss()
  if (kind === 'petitions') nextPetition()
}

// ---------- orders ----------

/** Put an order before the Sultan once more: who, and exactly what. */
export async function propose(to: string | null, text: string, answers?: Petition, spoken?: string) {
  const mine = ++matter
  if (!to) {
    S().set({ order: { to: null, text }, petition: null, sentence: null })
    await say('sadrazam', t('Kime buyurdunuz, Hünkârım?', 'To whom, my Sultan?'))
    return listenBack(mine)
  }
  // the Sadrazam carries no work of his own: he only answers
  if (to === 'sadrazam' && !answers) {
    S().set({ order: null, petition: null })
    await summon(to, '')
    return mine === matter ? sendChat(to, text) : undefined
  }
  if (S().agents[to]?.real === null && !answers) {
    S().set({ order: null, petition: null })
    await summon(to, t('Hünkârım, arkamda henüz bir ajan yok. Bir ajan başlatın, taşıyayım.', 'My Sultan, no agent stands behind me yet. Start an agent and I will carry it.'))
    return
  }
  const shown = { to, text, answers }
  S().set({ order: shown, petition: null, sentence: null })
  // the words are on the paper: nobody reads the Sultan's own words back to him
  const heardOut = await summon(to, spoken ?? (answers ? t('Cevabınızı ileteyim mi, Hünkârım?', 'Shall I pass it on, my Sultan?') : t('Hemen başlatayım mı, Hünkârım?', 'Shall I begin, my Sultan?')))
  if (heardOut && S().order === shown) await listenBack(mine)
}

/** Sent once, and only from here: the order leaves the table before it leaves the palace. */
export async function sendOrder() {
  const o = S().order
  if (!o?.to || !o.text.trim()) return
  if (S().live === 'on') return void sendQuietly()
  if (o.answers) return sendAnswer(o.answers, o.text.trim(), true)
  matter++
  S().set({ order: null })
  if (await sealFerman(o.to, o.text.trim(), { share: false, spoken: t('Emredersiniz, Hünkârım! Bitince huzurunuza gelirim.', 'As you command, my Sultan! I will come when it is done.') })) awaited.add(o.to)
  if (S().audienceId === o.to && !S().order) dismiss()
}

/** The same without the set phrases: in free conversation they answer in their own words. True when it arrived. */
export async function sendQuietly() {
  const o = S().order
  if (!o?.to || !o.text.trim()) return false
  matter++
  S().set({ order: null })
  let id: string | undefined
  if (o.answers) {
    const p = o.answers
    try {
      await court.answerPetition(p.id, o.text.trim())
      id = p.id
      S().set({ petitions: S().petitions.filter((x) => x.id !== p.id) })
      S().setStatus(o.to, 'working', t('Cevabınız üzerine çalışıyor', 'On your answer'))
      sound.seal()
      act(o.to, 'bow', 1.4)
    } catch (e) {
      S().pushNews({ agentId: o.to, title: t('Cevap ulaşmadı', 'The answer did not arrive'), body: (e as Error).message, kind: 'notice' })
    }
  } else id = await sealFerman(o.to, o.text.trim(), { share: false, spoken: '' })
  if (id) awaited.add(o.to)
  if (S().audienceId === o.to) dismiss()
  return !!id
}

export async function cancelOrder() {
  const o = S().order
  if (!o) return
  matter++
  hush()
  S().set({ order: null, petition: o.answers ?? null })
  if (o.answers) return
  const who = o.to ?? 'sadrazam'
  if (S().live === 'on') return S().audienceId === who ? dismiss() : undefined
  await say(who, t('Nasıl isterseniz, Hünkârım.', 'As you wish, my Sultan.'))
  if (S().audienceId === who && !S().order) dismiss()
}

export const editOrder = (text: string) => {
  const o = S().order
  if (o) S().set({ order: { ...o, text } })
}

/** The Sultan turned to something else: nothing half said may be sent later. */
export function dropMatter() {
  matter++
  closeEar(false)
  const p = S().petition ?? S().order?.answers
  if (p) held.add(p.id)
  S().set({ order: null, petition: null, sentence: null })
}

// ---------- the Cellat ----------

export const loadSubjects = async () => S().set({ subjects: await court.listSubjects().catch(() => S().subjects) })

/** "Cellat, micro'yu sil": true when it was a matter for him. */
export async function toTheCellat(text: string) {
  const here = S().audienceId === 'cellat'
  // asked of the palace only when it sounds like him at all
  if (!sentenceOf(text, [], true)) return false
  await loadSubjects()
  const s = sentenceOf(text, S().subjects, here)
  if (!s) return false
  if (s.unclear.length || !s.on.length) {
    const mine = ++matter
    S().set({ order: null, petition: null, sentence: null })
    const several = s.unclear.length && S().subjects.length > 0
    void summon('cellat', several ? t(`"${s.unclear.join(', ')}" kimdir, bilemedim Hünkârım. Listeden gösterin.`, `I am not sure who "${s.unclear.join(', ')}" is, my Sultan. Show me on the list.`) : t('Kimi, Hünkârım? Listeden gösterin.', 'Whom, my Sultan? Show me on the list.')).then(() => mine === matter && S().audienceId === 'cellat' && S().set({ audienceTab: 'heads' }))
    return true
  }
  void condemn(s.act === 'head' ? (s.on.some((a) => a.status === 'working') ? 'stop' : 'remove') : s.act, s.on)
  return true
}

const named = (on: Subject[]) => listed(on.map((a) => a.workspace))

/** He names them and asks. Nothing happens before a yes. */
export async function condemn(act: 'stop' | 'remove', on: Subject[]) {
  if (busy()) return
  const mine = ++matter
  const who = act === 'stop' ? on.filter((a) => a.status === 'working') : on
  S().set({ order: null, petition: null, sentence: null })
  if (!who.length) return void summon('cellat', SAY.rests(named(on)))
  const shown = { act, on: who }
  S().set({ sentence: shown })
  const heardOut = await summon('cellat', S().realm ? { text: REALM_SAY.ask(), fact: named(who) } : SAY[act](named(who)))
  if (heardOut && S().sentence === shown) await listenBack(mine)
}

/** A paper on the Cellat's wall is clicked. What rests falls at once (it can be pardoned); a running job is asked about first. */
export async function behead(a: Subject) {
  if (busy() || S().letterbox || S().sentence) return
  if (a.status === 'working') return condemn('stop', [a])
  matter++
  S().set({ order: null, petition: null, sentence: { act: 'remove', on: [a] } })
  return carryOut()
}

export async function spare() {
  if (!S().sentence) return
  matter++
  hush()
  S().set({ sentence: null })
  if (S().live === 'on') return dismiss()
  await say('cellat', SAY.spared())
  if (S().audienceId === 'cellat' && !S().sentence) dismiss()
}

/** Only from here, and only once per yes. */
export async function carryOut() {
  const s = S().sentence
  if (!s || busy()) return
  matter++
  closeEar(false)
  hush()
  S().set({ sentence: null })
  const done: Subject[] = []
  const told: Subject[] = []
  await Promise.all(
    s.on.map((a) =>
      court.sentence(a.sessionId, s.act).then(
        (r) => {
          done.push(a)
          if (r.told) told.push(a)
        },
        (e: Error) => S().pushNews({ agentId: 'cellat', title: t(`${a.name} kaçtı`, `${a.name} got away`), body: e.message, kind: 'notice' }),
      ),
    ),
  )
  // no show when nothing came of it
  if (!done.length || (s.act === 'stop' && !told.length)) {
    if (done.length) S().pushNews({ agentId: 'cellat', title: t('Durduracak iş kalmamış', 'Nothing left to stop'), body: t(`${named(done)} çoktan bitirmiş.`, `${named(done)} had already finished.`), kind: 'notice' })
    return dismiss()
  }
  const { realm } = S()
  await execute(realm ? named(done) : `${named(done)} (${s.act === 'stop' ? t('işi durduruldu', 'work stopped') : t('saraydan gönderildi', 'sent away')})`)
  await refreshCourt()
  // the warrant, to show around; whoever may see the chamber has the clip instead
  if (realm && !S().clip) S().set({ sealed: { id: done[0].sessionId, to: 'cellat', text: t(`${named(done)}: ${done[0].since}. Kellesi alına!`, `${named(done)}: ${done[0].since}. Off with its head!`), sealedAt: new Date().toISOString(), death: true } })
  // Orca can only tell a running agent to stop: look whether it really did
  let still = told
  for (let i = 0; i < 15 && still.length; i++) {
    await loadSubjects()
    still = told.filter((a) => S().subjects.find((x) => x.sessionId === a.sessionId)?.status === 'working')
    if (still.length) await sleep(2000)
  }
  for (const a of told) if (a.seat) noPayFor(S().agents[a.seat])
  if (still.length) S().pushNews({ agentId: 'cellat', title: t('Dur dedik, hâlâ çalışıyor', 'Told to stop, still at work'), body: t(`${named(still)} uzun bir adımı bitiriyor olabilir. Sürerse ${SOURCE} içinden durdurun.`, `${named(still)} may be finishing one long step. If it goes on, stop it in ${SOURCE}.`), kind: 'notice' })
  else if (told.length) S().pushNews({ agentId: 'cellat', title: t('Durdu', 'It has stopped'), body: t(`${named(told)} işi bıraktı. Dosyalar olduğu gibi duruyor.`, `${named(told)} put the work down. Files are as they were left.`), kind: 'notice' })
}

export async function pardon(a: Subject) {
  try {
    await court.sentence(a.sessionId, 'pardon')
    await refreshCourt()
  } catch (e) {
    S().pushNews({ agentId: 'cellat', title: t('Affedilemedi', 'No pardon'), body: (e as Error).message, kind: 'notice' })
  }
}

/** Another language: what is being said is broken off, and everything written is fetched anew. */
useLang.subscribe((now, before) => {
  if (now.lang === before.lang) return
  matter++
  closeEar(false)
  hush()
  S().set({ order: null, petition: null, sentence: null, idea: null, feed: [], caption: null })
  if (S().audienceId) dismiss(false)
  void refreshCourt()
})

/** Seats may have changed hands. */
export async function refreshCourt() {
  await loadSubjects()
  await court.listAgents().then((l) => S().setAgents(l)).catch(() => {})
  await court.listPetitions().then((l) => S().set({ petitions: l })).catch(() => {})
}

// ---------- petitions ----------

/** put off by the Sultan: they wait until asked for */
const held = new Set<string>()
/** agents working on an order given here: they come and tell when it is done */
const awaited = new Set<string>()
const reports: string[] = []

/** Another court: nothing of the last one is open any more, and the Sultan is welcomed again. */
export function startOver() {
  dropMatter()
  held.clear()
  awaited.clear()
  reports.length = 0
  welcomed = false
}

export async function loadPetitions() {
  S().set({ petitions: await court.listPetitions().catch(() => []) })
  setInterval(tick, 2500)
}

export function addPetition(p: Petition) {
  S().set({ petitions: [...S().petitions.filter((x) => x.id !== p.id && (x.live || x.agentId !== p.agentId)), p] })
}

/** The agent went back to work: its old question is no longer open. One it is holding its breath for still is. */
export const agentMoved = (id: string) => petitionGone((p) => p.agentId === id && !p.live)

export function petitionGone(gone: (p: Petition) => boolean) {
  if (!S().petitions.some(gone)) return
  S().set({ petitions: S().petitions.filter((p) => !gone(p)) })
  const mine = S().petition ?? S().order?.answers
  if (mine && gone(mine) && !sending) {
    matter++
    closeEar(false)
    S().set({ petition: null, order: null })
    if (S().audienceId === mine.agentId) dismiss()
  }
}

/** True when this one was sent out by the Sultan and will come to report by himself. */
export function workDone(id: string) {
  if (!awaited.delete(id)) return false
  if (!reports.includes(id)) reports.push(id)
  finishedAt = performance.now()
  return true
}
let finishedAt = 0

function free() {
  const s = S()
  return useLang.getState().chosen && !busy() && !s.showSetup && !s.showOwn && !s.showHelp && !s.knock && s.divan.phase === 'idle' && !s.audienceId && !s.order && !s.petition && !s.sentence && s.ear === 'off' && s.live === 'off' && !s.idea && !s.caption && !s.fermanOpen && !s.opening && !s.clip && !s.sealed && !s.letterbox && !s.dispersed && s.area === 'hall' && !document.hidden && (s.muted || (navigator.userActivation?.hasBeenActive ?? true)) // their voice needs a first click
}

/** The Defterdar's count, with the Sultan's eyes on the chest. */
export async function showGold() {
  if (busy() || S().walking || S().area !== 'hall') return
  if (S().audienceId) dismiss(false)
  const done = watchChest()
  act('defterdar', 'work', 3)
  await say('defterdar', goldLine(), { look: false })
  done()
}

let welcomed = false
/** On the web page: the same words for everyone, and whose empire it is written under them. */
function visitors(): Word {
  const { realm } = S()
  if (!realm) return { text: DEMO_SAY.welcome() }
  const n = (x: number) => x.toLocaleString(locale())
  const { works, stars } = survey(realm)
  return { text: DEMO_SAY.welcome(), fact: `${empire(realm.login)} · ${t(`${n(works.length)} proje · ${n(stars)} yıldız`, `${n(works.length)} ${works.length === 1 ? 'project' : 'projects'} · ${n(stars)} ${stars === 1 ? 'star' : 'stars'}`)}` }
}
/** On entering: what was finished meanwhile, what is under way and what waits for a word. */
function welcome(): string | null {
  const a = Object.values(S().agents).filter((x) => x.id !== 'sadrazam')
  const name = (x: (typeof a)[number]) => x.real?.name.split(' · ').slice(1).join(' ') || nameOf(x.id)
  const on = [...new Set(a.filter((x) => x.status === 'working').map(name))]
  const asks = S().petitions.length
  // back within minutes and nothing new: no speech
  if (!since.finished.length && !asks && Date.now() - since.last < 30 * 60_000) return null
  const h = new Date().getHours()
  const n = since.finished.length
  const these = listed([...new Set(since.finished)])
  return [
    h < 5 || h >= 18 ? t('Hayırlı akşamlar, Hünkârım.', 'Good evening, my Sultan.') : h < 11 ? t('Hayırlı sabahlar, Hünkârım.', 'Good morning, my Sultan.') : t('Hoş geldiniz, Hünkârım.', 'Welcome, my Sultan.'),
    n ? t(`Siz yokken ${n} iş bitti: ${these}.`, `While you were away ${n} ${n === 1 ? 'job was' : 'jobs were'} finished: ${these}.`) : since.last ? t('Siz yokken biten iş olmadı.', 'Nothing was finished while you were away.') : '',
    on.length ? t(`Şu an iş başında: ${listed(on)}.`, `At work now: ${listed(on)}.`) : t('Şu an herkes emrinizi bekliyor.', 'Everyone awaits your command.'),
    asks ? t(`${asks} arz cevabınızı bekliyor.`, asks === 1 ? 'One petition waits for your answer.' : `${asks} petitions wait for your answer.`) : '',
  ]
    .filter(Boolean)
    .join(' ')
}

let calm = 0
function tick() {
  settleGold((id, line) => say(id, line), !busy() && !S().audienceId && !S().caption && !S().order && !S().petition && S().live === 'off')
  if (!free()) return void (calm = 0)
  if (++calm < 2) return // a moment of quiet between visitors
  if (!welcomed) {
    welcomed = true
    // who has already begun on the web page needs no welcome
    const line = !DEMO ? welcome() : S().deeds.length ? '' : visitors()
    if (line)
      return void summon('sadrazam', line).then(async (heardOut) => {
        await sleep(700)
        if (heardOut && S().audienceId === 'sadrazam' && !S().order) dismiss()
      })
  }
  // who finished with a question brings the question, not the report
  if (reports.length && performance.now() - finishedAt > 2000) {
    const id = reports.shift()!
    if (!S().petitions.some((p) => p.agentId === id)) return void summon(id)
  }
  const p = S().petitions.find((x) => !held.has(x.id))
  if (p) void present(p)
}

/** The Sultan asks who is waiting. */
export function nextPetition() {
  const p = S().petitions.find((x) => !held.has(x.id)) ?? S().petitions[0]
  if (!p || busy()) return
  held.delete(p.id)
  void present(p)
}

async function present(p: Petition) {
  const mine = ++matter
  S().set({ petition: p, order: null, sentence: null })
  // the Sadrazam speaks for an agent without a courtier
  const own = p.agentId !== 'sadrazam'
  // answered while they were still on the way: then there is nothing left to ask
  const heardOut = await summon(p.agentId, p.word ?? SAY.petition(p.text, own ? undefined : p.from), () => S().petition === p)
  if (heardOut && S().petition === p) await listenBack(mine)
}

export function later() {
  dropMatter()
  dismiss()
}

export async function answer(v: 'yes' | 'no') {
  const p = S().petition
  if (p) await sendAnswer(p, `${v === 'yes' ? t('Evet.', 'Yes.') : t('Hayır.', 'No.')} ("${p.text}")`, v === 'yes')
}

let sending = false
export async function sendAnswer(p: Petition, text: string, gladly = false) {
  if (sending || !text) return
  sending = true
  const mine = ++matter
  closeEar(false)
  hush()
  S().set({ order: null, petition: null, petitions: S().petitions.filter((x) => x.id !== p.id) })
  try {
    await court.answerPetition(p.id, text)
    sound.seal()
    S().setStatus(p.agentId, 'working', `${t('Cevabınız', 'Your answer')}: ${text.length > 34 ? text.slice(0, 32) + '…' : text}`)
    awaited.add(p.agentId)
    act(p.agentId, 'bow', 1.4)
    await sleep(500)
    await say(p.agentId, gladly ? SAY.gladly() : SAY.asYouSay())
  } catch (e) {
    S().pushNews({ agentId: p.agentId, title: t('Cevap ulaşmadı', 'The answer did not arrive'), body: (e as Error).message, kind: 'notice' })
    void court.listPetitions().then((l) => S().set({ petitions: l })).catch(() => {})
  } finally {
    sending = false
    if (mine === matter && S().audienceId === p.agentId) dismiss()
  }
}

export const nameOf = (id: string) => AGENT_BY_ID[id]?.title ?? id

// Standing up, sitting down or going through a door ends an audience; nothing half decided stays behind.
useCourt.subscribe((s, prev) => {
  if (prev.audienceId && !s.audienceId && ((s.sentence && prev.audienceId === 'cellat') || s.order?.to === prev.audienceId || s.petition?.agentId === prev.audienceId)) queueMicrotask(() => {
    if (!S().audienceId) dropMatter()
  })
})
