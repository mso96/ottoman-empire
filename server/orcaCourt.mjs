// The real court: your own agents, seen as courtiers. Runs on this computer only, and speaks the CourtBridge HTTP
// contract (README). Where the agents come from is a source: orcaSource.mjs or claudeSource.mjs.
//
// - Mimar, Müneccimbaşı, Defterdar, Kâtip and the Cellat each carry one Orca chat. The Sadrazam watches over all of them.
// - Who carries which chat is kept in server/court.json (created on first run, yours to edit).
// - Nothing is sent to an agent unless the Sultan writes to them, seals a ferman or says yes to the Kâtip.
// - What is written here is a pair, two('Türkçe', 'English'); the page gets the one it asks for (tongues.mjs).
import { hideSecrets } from '../src/secrets.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { findOrca, orcaSource, STOP } from './orcaSource.mjs'
import { goldCounter } from './gold.mjs'
import { both, inTongue, langOf, refusal, two, why } from './tongues.mjs'

const SEATS = ['mimar', 'muneccim', 'defterdar', 'katip', 'cellat']
const TITLES = { sadrazam: two('Sadrazam', 'Grand Vizier'), mimar: two('Mimar Sinan', 'Architect Sinan'), muneccim: two('Müneccimbaşı', 'Astrologer'), defterdar: two('Defterdar', 'Treasurer'), katip: two('Kâtip', 'Scribe'), cellat: two('Cellat', 'Executioner') }
const NAMES = { claude: 'Claude', codex: 'Codex', grok: 'Grok', gemini: 'Gemini' }
const COURT_FILE = new URL('./court.json', import.meta.url)

/** Express-style handler for everything under /court. */
export function orcaCourt(from = orcaSource(), { file = COURT_FILE, pollMs = 4000, quickReplyMs = 20_000, gold = goldCounter(), ask = null } = {}) {
  const source = typeof from === 'string' ? orcaSource(from) : from

  /** seat -> id */
  let seats = {}
  try {
    seats = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    /* first run */
  }
  let agents = [] // rows of `orca agent list`, without those sent away from the palace
  let everyone = []
  const talks = new Map() // session id -> { at, entries }
  const listeners = new Map() // open pages -> their language
  const answered = new Set() // petitions the Sultan has already answered
  /** questions agents are holding their breath for (server/mcp.mjs): petition id -> { who, petition, give } */
  const asks = new Map()
  const told = new Map() // who -> when they last brought news
  const emit = (e) => listeners.forEach((lang, res) => res.write(`data: ${JSON.stringify(inTongue(e, lang))}\n\n`))

  /** sent away by the Cellat: still in Orca, just not in the palace */
  const away = () => seats.away ?? []
  const carried = (seat) => agents.find((a) => a.id === seats[seat])
  const seatOf = (id) => SEATS.find((s) => seats[s] === id)

  function assign() {
    const before = JSON.stringify(seats)
    const live = new Set(agents.map((a) => a.id))
    for (const s of SEATS) if (!live.has(seats[s])) delete seats[s]
    const waiting = agents.filter((a) => !seatOf(a.id)).sort((a, b) => (b.state === 'working') - (a.state === 'working') || b.updatedAt - a.updatedAt)
    for (const s of SEATS) if (!seats[s] && waiting.length) seats[s] = waiting.shift().id
    if (JSON.stringify(seats) !== before) writeFileSync(file, JSON.stringify(seats, null, 2) + '\n')
  }

  async function refresh() {
    everyone = await source.list()
    agents = everyone.filter((a) => !away().includes(a.id))
    assign()
  }

  async function talk(a, fresh = false) {
    const had = talks.get(a.id)
    if (!fresh && had?.at === a.updatedAt) return had.entries
    const entries = await source.read(a)
    talks.set(a.id, { at: a.updatedAt, entries })
    return entries
  }

  const nameOf = (a) => `${NAMES[a.agent] ?? a.agent} · ${a.workspace}`
  const asking = (a) => [...asks.values()].some((x) => x.who === a.id)
  const status = (a) => (asking(a) ? 'waiting' : a.state === 'working' ? 'working' : ['done', 'idle'].includes(a.state) ? (Date.now() - a.updatedAt < 86_400_000 ? 'done' : 'idle') : 'waiting')

  async function snapshot(seat) {
    if (seat === 'sadrazam') return overview()
    const a = carried(seat)
    if (!a) {
      const at = new Date().toISOString()
      const none = two('Henüz ajan yok', 'No agent yet')
      return { id: seat, status: 'idle', note: none, real: null, chat: [], report: { title: none, updatedAt: at, summary: two(`Arkamda henüz bir ajan yok. ${source.label} içinde bir tane başlatın, taşıyayım.`, `No agent stands behind me yet. Start one in ${source.label} and I will carry it.`), bullets: [] } }
    }
    const entries = await talk(a).catch(() => [])
    const said = entries.findLast((e) => e.role === 'assistant')?.text ?? a.lastAssistantMessage ?? ''
    const asked = entries.findLast((e) => e.role === 'user' && !e.text.startsWith('/'))?.text
    const st = status(a)
    const q = st === 'working' ? null : question(said)
    const now = clip(plain(asked ?? title(a)), 44)
    const words = clip(firstWords(said), 240)
    return {
      id: seat,
      status: st,
      note: st === 'working' ? two(`İş başında: ${now}`, `On it: ${now}`) : clip(title(a), 48),
      brief: brief(a, asked, said),
      real: { name: nameOf(a), sessionId: a.id },
      report: {
        title: title(a),
        updatedAt: new Date(a.updatedAt).toISOString(),
        summary: st === 'working' ? two(`Hâlâ çalışıyorum. ${words}`.trim(), `Still working. ${words}`.trim()) : words || two('Henüz bir şey söylemedim.', 'Nothing said yet.'),
        bullets: [asked && two(`Emriniz: ${clip(plain(asked), 140)}`, `You asked: ${clip(plain(asked), 140)}`), q && two(`Size soruyor: ${clip(q, 180)}`, `Asks you: ${clip(q, 180)}`), ...points(said)].filter(Boolean).slice(0, 5),
      },
      chat: entries.slice(-14).map((e, i) => ({ id: `${a.id}-${a.updatedAt}-${i}`, from: e.role === 'user' ? 'sultan' : 'agent', text: clip(plain(e.text), 700), at: new Date(a.updatedAt).toISOString() })),
    }
  }

  /** The honest answer to "what did you do today?": what is under way, what was finished today, or nothing. */
  function brief(a, asked, said) {
    const days = Math.floor((Date.now() - a.updatedAt) / 86_400_000)
    const last = clip(firstWords(said), 170)
    const order = asked && clip(plain(asked), 110)
    const w = a.workspace
    if (status(a) === 'working') return two(`${w} üzerinde çalışıyorum. ${order ? `Son emriniz: ${order}` : ''}`.trim(), `I am at work on ${w}. ${order ? `Your last order: ${order}` : ''}`.trim())
    if (status(a) === 'waiting') return two(`${w} işinde sizden bir cevap bekliyorum.`, `On ${w} I wait for your answer.`)
    if (days < 1) return two(`${w} işinde son verdiğiniz emri bitirdim. ${last}`.trim(), `I have finished your last order on ${w}. ${last}`.trim())
    return two(`${w} işinde ${days} gündür yeni bir emir almadım. ${last ? `En son: ${last}` : ''}`.trim(), `I have had no new order on ${w} for ${days} ${days === 1 ? 'day' : 'days'}. ${last ? `The last word was: ${last}` : ''}`.trim())
  }
  function realm() {
    const names = (s) => agents.filter((a) => status(a) === s).map((a) => a.workspace)
    const [on, wait, done] = ['working', 'waiting', 'done'].map(names)
    const n = agents.length
    if (!n) return two('Şu an açık ajan yok.', 'No agents are open.')
    return two(
      [`${n} ajanınız var.`, on.length ? `Şu an iş başında: ${on.join(', ')}.` : 'Şu an hepsi dinleniyor.', done.length && `Son bir günde biten: ${done.join(', ')}.`, wait.length && `Cevabınızı bekleyen: ${wait.join(', ')}.`].filter(Boolean).join(' '),
      [`${n} ${n === 1 ? 'agent serves' : 'agents serve'} you.`, on.length ? `At work now: ${on.join(', ')}.` : 'All of them are at rest.', done.length && `Finished within a day: ${done.join(', ')}.`, wait.length && `Waiting for your answer: ${wait.join(', ')}.`].filter(Boolean).join(' '),
    )
  }

  /** All the Sadrazam knows, for his own mind. */
  async function everything(lang) {
    const courtiers = await Promise.all(
      SEATS.filter(carried).map(async (seat) => {
        const s = await snapshot(seat)
        const talked = s.chat.slice(-5).map((m) => `  ${m.from === 'sultan' ? 'Sultan' : two('Ajan', 'Agent')[lang]}: ${clip(m.text, 400)}`)
        return [`${TITLES[seat][lang]}: ${s.real.name} (${s.report.title}). ${s.brief[lang]}`, ...talked].join('\n')
      }),
    )
    const rest = agents.filter((a) => !seatOf(a.id)).map((a) => `${a.workspace} (${status(a)})`)
    return [realm()[lang], ...courtiers, rest.length && `${two('Saraylısı olmayan ajanlar', 'Agents without a courtier')[lang]}: ${rest.join(', ')}`].filter(Boolean).join('\n\n')
  }

  function overview() {
    const by = (s) => agents.filter((a) => status(a) === s)
    const working = by('working')
    const waiting = by('waiting')
    const extra = agents.filter((a) => !seatOf(a.id))
    return {
      id: 'sadrazam',
      status: waiting.length ? 'waiting' : working.length ? 'working' : 'idle',
      note: working.length ? two(`${agents.length} ajandan çalışan: ${working.length}`, `${working.length} of ${agents.length} at work`) : two('Herkes dinleniyor', 'All quiet'),
      brief: realm(),
      real: null,
      chat: [],
      report: {
        title: two('Ülkenin hâli', 'State of the realm'),
        updatedAt: new Date().toISOString(),
        summary: realm(),
        metrics: [
          { label: two('Ajan', 'Agents'), value: String(agents.length) },
          { label: two('Çalışan', 'Working'), value: String(working.length) },
          { label: two('Bekleyen', 'Waiting'), value: String(waiting.length) },
        ],
        bullets: [...SEATS.map((s) => carried(s) && both((l) => `${TITLES[s][l]}: ${carried(s).workspace}, ${WORDS[status(carried(s))][l]}`)), extra.length && both((l) => `${{ tr: 'Saraylısı olmayan', en: 'Without a courtier' }[l]}: ${extra.map((a) => a.workspace).join(', ')}`)].filter(Boolean),
      },
    }
  }

  // ---------- watching for changes, only while the palace is open ----------
  let timer = null
  let busy = false
  async function tick() {
    if (busy) return
    busy = true
    try {
      const before = new Map(agents.map((a) => [a.id, a]))
      await refresh()
      let changed = false
      for (const seat of SEATS) {
        const a = carried(seat)
        const old = a && before.get(a.id)
        if (!a || (old && old.updatedAt === a.updatedAt && old.state === a.state)) continue
        changed = true
        const s = await snapshot(seat)
        emit({ type: 'snapshot', agentId: seat, snapshot: s })
        if (!old || old.state === a.state) continue
        if (s.status === 'waiting') emit({ type: 'notice', agentId: seat, title: two(`${a.workspace} sözünüzü bekliyor`, `${a.workspace} waits for your word`), body: two(`Cevap vermek için ${source.label} içinde açın.`, `Open it in ${source.label} to answer.`) })
        else if (old.state === 'working') {
          emit({ type: 'notice', agentId: seat, title: two(`${a.workspace} işi bitti`, `${a.workspace} is finished`), body: s.report.summary, finished: true })
          const p = await petition(seat)
          if (p) emit({ type: 'petition', agentId: seat, petition: p })
        }
      }
      if (changed || before.size !== agents.length) emit({ type: 'snapshot', agentId: 'sadrazam', snapshot: overview() })
    } catch {
      /* Orca is restarting; try again on the next tick */
    } finally {
      busy = false
    }
  }
  const watch = () => {
    if (listeners.size && !timer) timer = setInterval(tick, pollMs)
    if (!listeners.size && timer) timer = void clearInterval(timer) ?? null
  }

  /** Put the Sultan's words into the agent's chat, exactly as written. */
  async function send(seat, text) {
    const a = carried(seat)
    if (!a) throw refusal(`${TITLES[seat]?.tr ?? seat} henüz bir ajan taşımıyor`, `The ${TITLES[seat]?.en ?? seat} carries no agent yet`)
    const r = await source.send(a, text)
    // the conversation may go on under a new id: whoever carried it still does
    if (r.id && r.id !== a.id) {
      seats[seat] = r.id
      writeFileSync(file, JSON.stringify(seats, null, 2) + '\n')
      await refresh()
    }
    return { a: carried(seat) ?? a, requestId: r.requestId, queued: r.queued }
  }

  const routes = {
    async 'GET agents'() {
      await refresh()
      return Promise.all(['sadrazam', ...SEATS].map(snapshot))
    },
    async 'POST messages'(body, seat, lang) {
      const text = String(body.text ?? '').trim()
      if (!text) throw refusal('Söylenecek bir şey yok', 'Nothing to say', 400)
      const at = () => new Date().toISOString()
      if (seat === 'sadrazam') {
        await refresh()
        // his own mind first; without it, or if it fails, the plain count
        const wise = ask && (await ask(text, await everything(lang), lang).catch((e) => void console.warn(`Sadrazam: ${e.message}`)))
        if (wise) return { id: randomUUID(), from: 'agent', text: wise, at: at() }
        const all = realm()
        return { id: randomUUID(), from: 'agent', text: two(`${all.tr} Emir vermek için o işi taşıyana söyleyin.`, `${all.en} To give an order, speak to the one who carries that work.`), at: at() }
      }
      const { a, requestId, queued } = await send(seat, text)
      if (queued) return { id: randomUUID(), from: 'agent', text: two('Emredersiniz. Elimde bir iş var; biter bitmez sıra sizin emrinizde.', 'As you command. I am in the middle of something; your word is next, as soon as this is done.'), at: at() }
      const seconds = Math.max(1, Math.round(quickReplyMs / 1000))
      const turn = requestId ? await source.wait(requestId, seconds).catch(() => null) : null
      if (turn?.status === 'refused') throw turn.message ? new Error(turn.message) : refusal('Ajan sözünüzü kabul etmedi', 'The agent refused the message', 502)
      if (turn?.status === 'done' && turn.outcome === 'success') {
        const said = (await talk(a, true)).findLast((e) => e.role === 'assistant')?.text
        if (said) return { id: randomUUID(), from: 'agent', text: clip(plain(said), 700), at: at() }
      }
      return { id: randomUUID(), from: 'agent', text: two('Emredersiniz. Başladım; bitince öne çıkarım.', 'As you command. I am on it, and will step forward when it is done.'), at: at() }
    },
    async 'POST fermans'(body) {
      const { requestId } = await send(String(body.to), String(body.text ?? '').trim())
      return { id: requestId ?? randomUUID() }
    },
    async 'POST divan'() {
      await refresh()
      const speeches = [{ agentId: 'sadrazam', line: realm() }]
      const decisions = []
      for (const seat of SEATS) {
        const a = carried(seat)
        if (!a) continue
        const s = await snapshot(seat)
        speeches.push({ agentId: seat, line: s.brief })
        const q = s.status === 'working' ? null : question((await talk(a).catch(() => [])).findLast((e) => e.role === 'assistant')?.text ?? a.lastAssistantMessage ?? '')
        if (q) decisions.push(`${a.workspace}: ${clip(q, 180)}`)
      }
      return { id: randomUUID(), heldAt: new Date().toISOString(), speeches, decisions, summary: realm() }
    },
    /** Agents that ended on a question and still wait for the Sultan's answer. */
    async 'GET petitions'() {
      await refresh()
      const ended = await Promise.all(SEATS.map((s) => (carried(s) && asking(carried(s)) ? null : petition(s))))
      return [...[...asks.values()].map(brought), ...ended.filter(Boolean)]
    },
    /** The answer goes to the chat only if that very question is still open there. */
    async 'POST petitions'(body, id) {
      const answer = String(body.answer ?? '').trim()
      if (!answer) throw refusal('Söylenecek bir şey yok', 'Nothing to say', 400)
      const live = asks.get(id)
      if (live) {
        asks.delete(id)
        live.give(answer)
        await show(live.who)
        return { id }
      }
      await refresh()
      const seat = id.split('.')[0]
      const p = SEATS.includes(seat) ? await petition(seat, true) : null
      if (p?.id !== id) throw refusal('Bu soru artık açık değil', 'That question is no longer open')
      answered.add(id)
      try {
        await send(seat, answer)
      } catch (e) {
        answered.delete(id)
        throw e
      }
      return { id }
    },
  }

  const subject = (a) => ({
    sessionId: a.id,
    name: nameOf(a),
    agent: NAMES[a.agent] ?? a.agent,
    workspace: a.workspace,
    title: clip(plain(title(a)), 60),
    seat: seatOf(a.id) ?? null,
    status: status(a),
    away: away().includes(a.id),
  })
  /**
   * What the Cellat may do. Orca has no command that kills or deletes a chat, so:
   * stop = tell the running turn to stop (whether it did shows in its status), remove = send it away from the palace.
   * Chats and files are never deleted.
   */
  async function sentence(id, act, lang) {
    await refresh()
    const a = everyone.find((x) => x.id === id)
    if (!a) throw refusal('Bu ajan artık açık değil', 'That agent is no longer open', 404)
    if (!['stop', 'remove', 'pardon'].includes(act)) throw refusal('Cellat bunu bilmez', 'The Executioner does not know that', 400)
    const told = act !== 'pardon' && a.state === 'working'
    if (told) await source.stop(a, lang)
    if (act !== 'stop') {
      seats.away = act === 'remove' ? [...new Set([...away(), id])] : away().filter((x) => x !== id)
      writeFileSync(file, JSON.stringify(seats, null, 2) + '\n')
      await refresh()
      emit({ type: 'snapshot', agentId: 'sadrazam', snapshot: overview() })
    }
    return { told }
  }

  // ---------- agents that come by themselves (server/mcp.mjs) ----------
  /** Who stands at the door: the agent's id here, if the palace knows it. */
  async function visitor(body) {
    await refresh()
    const ids = Array.isArray(body.sessions) ? body.sessions.map(String) : []
    const a = everyone.find((x) => ids.includes(x.id))
    return { who: a?.id ?? null, from: a?.workspace ?? (clip(plain(String(body.workspace ?? '')), 60) || two('Bir ajan', 'An agent')), away: !!a && away().includes(a.id) }
  }
  /** Without a courtier of its own, the Sadrazam speaks for it. */
  const speaker = (who) => (who && seatOf(who)) || 'sadrazam'
  const brought = (x) => ({ ...x.petition, agentId: speaker(x.who) })
  async function show(who) {
    const seat = speaker(who)
    emit({ type: 'snapshot', agentId: seat, snapshot: await snapshot(seat) })
    if (seat !== 'sadrazam') emit({ type: 'snapshot', agentId: 'sadrazam', snapshot: overview() })
  }
  const closed = () => Object.assign(new Error('the Sultan is not in the palace'), { status: 409 })
  /** Stays open until the Sultan answers; if the agent leaves first, its question leaves with it. */
  async function arz(body, res) {
    const text = clip(plain(String(body.question ?? '')), 420)
    if (!text) throw Object.assign(new Error('There is no question in it'), { status: 400 })
    if (!listeners.size) throw closed()
    const { who, from, away } = await visitor(body)
    if (away) throw Object.assign(new Error('the Sultan sent this agent away'), { status: 409 })
    if (res.destroyed) return null
    const id = `arz.${randomUUID()}`
    return new Promise((give) => {
      const x = { who, give, petition: { id, from, text, context: clip(plain(String(body.context ?? '')), 300), yesNo: typeof body.yesNo === 'boolean' ? body.yesNo : isYesNo(text), at: new Date().toISOString(), live: true } }
      asks.set(id, x)
      res.on('close', () => {
        if (!asks.delete(id)) return
        emit({ type: 'withdrawn', id })
        void show(who).catch(() => {})
      })
      emit({ type: 'petition', agentId: speaker(who), petition: brought(x) })
      void show(who).catch(() => {})
    })
  }
  async function news(body) {
    const text = clip(plain(String(body.text ?? '')), 300)
    if (!text) throw Object.assign(new Error('There is no news in it'), { status: 400 })
    if (!listeners.size) throw closed()
    const { who, from, away } = await visitor(body)
    if (away) throw Object.assign(new Error('the Sultan sent this agent away'), { status: 409 })
    const key = who ?? String(body.workspace)
    if (Date.now() - (told.get(key) ?? 0) < 60_000) throw Object.assign(new Error('you brought news a moment ago'), { status: 429 })
    told.set(key, Date.now())
    emit({ type: 'notice', agentId: speaker(who), title: both((l) => `${inTongue(from, l)} ${{ tr: 'haber getirdi', en: 'brings news' }[l]}`), body: text })
    return {}
  }

  async function petition(seat, fresh = false) {
    const a = carried(seat)
    if (!a || !['done', 'idle'].includes(a.state) || Date.now() - a.updatedAt > PETITION_DAYS * 86_400_000) return null
    const id = `${seat}.${a.id}.${a.updatedAt}`
    if (answered.has(id)) return null
    const last = (await talk(a, fresh).catch(() => [])).at(-1)
    const q = last?.role === 'assistant' ? question(last.text) : null
    if (!q) return null
    return { id, agentId: seat, from: a.workspace, text: q, context: clip(leadIn(last.text), 220), yesNo: isYesNo(q), at: new Date(a.updatedAt).toISOString() }
  }

  return async function handler(req, res, next) {
    const url = new URL(req.url, 'http://court')
    const lang = langOf(req)
    const parts = url.pathname.split('/').filter(Boolean)
    if (parts[0] !== 'court') return next()
    const reply = (code, data) => {
      res.statusCode = code
      res.setHeader('Content-Type', 'application/json')
      res.end(data === undefined ? '' : JSON.stringify(inTongue(data, lang)))
    }
    // These routes can put words into your agents' chats: only this computer, only the palace's own page.
    if (!fromPalace(req)) return reply(403, { error: 'Not from the palace' })
    if (req.method === 'POST' && !/^application\/json/.test(req.headers['content-type'] ?? '')) return reply(415, { error: 'JSON only' })

    const [, what, seat, tail] = parts
    try {
      if (req.method === 'GET' && what === 'events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' })
        res.write(': open\n\n')
        listeners.set(res, lang)
        watch()
        req.on('close', () => (listeners.delete(res), watch()))
        return
      }
      const body = req.method === 'POST' ? await json(req) : {}
      if (req.method === 'GET' && what === 'agents') return reply(200, await routes['GET agents']())
      if (req.method === 'POST' && what === 'agents' && tail === 'messages') return reply(200, await routes['POST messages'](body, decodeURIComponent(seat), lang))
      if (req.method === 'POST' && what === 'fermans') return reply(200, await routes['POST fermans'](body))
      if (req.method === 'POST' && what === 'divan') return reply(200, await routes['POST divan']())
      if (req.method === 'GET' && what === 'petitions') return reply(200, await routes['GET petitions']())
      if (req.method === 'POST' && what === 'petitions' && seat) return reply(200, await routes['POST petitions'](body, decodeURIComponent(seat)))
      if (req.method === 'GET' && what === 'gold') return reply(200, await gold())
      if (req.method === 'GET' && what === 'subjects') return reply(200, (await refresh(), everyone.map(subject)))
      if (req.method === 'POST' && what === 'subjects' && seat) return reply(200, await sentence(decodeURIComponent(seat), body.do, lang))
      if (req.method === 'POST' && what === 'arz') {
        const answer = await arz(body, res)
        return answer === null ? undefined : reply(200, { answer })
      }
      if (req.method === 'POST' && what === 'news') return reply(200, await news(body))
      if (what === 'ideas') return reply(204) // real agents bring petitions; the Kâtip keeps his own ideas to himself
      reply(404, { error: 'No such door' })
    } catch (e) {
      reply(e.status ?? 502, { error: why(e, lang) })
    }
  }
}

/** Older questions than this are taken as forgotten, not as waiting. */
const PETITION_DAYS = 3

const WORDS = { working: two('çalışıyor', 'working'), waiting: two('sizi bekliyor', 'waiting for you'), done: two('bugün bitirdi', 'finished today'), idle: two('dinleniyor', 'at rest') }

/** Asked from this computer, by the palace's own page. */
export function fromPalace(req) {
  const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
  const host = String(req.headers.host ?? '')
  const okHost = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)
  const origin = req.headers.origin
  return local && okHost && (!origin || origin === `http://${host}`) && req.headers['sec-fetch-site'] !== 'cross-site'
}

export function json(req) {
  return new Promise((resolve, reject) => {
    let s = ''
    req.on('data', (d) => {
      s += d
      if (s.length > 100_000) req.destroy()
    })
    req.on('end', () => {
      try {
        resolve(JSON.parse(s || '{}'))
      } catch {
        reject(Object.assign(new Error('Bad JSON'), { status: 400 }))
      }
    })
  })
}

// ---------- an agent's markdown, made fit to be spoken ----------


export function plain(s = '') {
  return hideSecrets(s)
    .replace(/\[Image[^\]]*\]/g, ' ')
    .replace(/@"[^"]*"/g, ' ')
    .replace(/^\s*-{3,}\s*$/gm, ' ')
    .replace(/<([a-z_-]+)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s*\|.*\|\s*$/gm, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+.*$/gm, ' ')
    .replace(/^\s*(?:[-*]|\d+\.)\s+/gm, '')
    .replace(/https?:\/\/(?:www\.)?([^\s/)]+)[^\s)]*/g, '$1')
    .replace(/\*{1,3}|`{1,3}|(?<!\w)_{1,3}|_{1,3}(?!\w)/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}
export const clip = (s, n) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…`)
const sentences = (s) => s.match(/[^.!?…]+(?:[.!?…]+(?=\s|$)|[.!?…](?=\S)[^.!?…]*)*[.!?…]*/g)?.map((x) => x.trim()).filter(Boolean) ?? []
const firstWords = (s) => sentences(plain(s)).slice(0, 2).join(' ')
/** The question the agent ended on, if it did. */
export function question(s) {
  const last = sentences(plain(s)).at(-1) ?? ''
  return last.endsWith('?') && last.length < 260 ? last : null
}
/** Can "yes" be the whole answer? */
export const isYesNo = (q) => !/(?<!\p{L})(yoksa|hangi\p{L}*|ne|neyi|nasıl|kim\p{L}*|kaç|nere\p{L}*|or|which|what|how|who|where|when|why)(?!\p{L})/iu.test(q)
/** What leads up to the closing question: its own paragraph, or the one before unless that is a list or a table. */
export function leadIn(s) {
  const paras = s.trim().split(/\n\s*\n/)
  const own = sentences(plain(paras.at(-1))).slice(0, -1)
  if (own.length) return own.slice(-2).join(' ')
  const prev = paras.at(-2) ?? ''
  return /^\s*(?:[-*|#>]|\d+[.)]|```)/m.test(prev) ? '' : sentences(plain(prev)).slice(-2).join(' ')
}
const points = (s) => [...s.replace(/```[\s\S]*?```/g, '').matchAll(/^\s*(?:[-*]|\d+\.)\s+(.+)$/gm)].map((m) => clip(plain(`• ${m[1]}`).slice(2), 110)).slice(0, 3)
/** Chat titles can be a pasted path or an attachment tag; then the workspace name says more. */
const title = (a) => (!a.title || /^[@"/<]|^https?:/.test(a.title) ? a.workspace : a.title)

export { findOrca, hideSecrets, STOP }
