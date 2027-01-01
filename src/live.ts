import { VOICE_API } from './env'
import { lang, t, useLang, type Lang } from './lang'
import { useCourt } from './store'
import { court } from './bridge'
import { motion } from './motion'
import { lookAt } from './camera'
import { inChamber } from './data/chamber'
import { sound } from './audio/ambience'
import { agreed, sentenceOf } from './orders'
import { dismiss, disperse, headOf, holdDivan, reassemble, setMuted, summon } from './controller'
import { carryOut, dropMatter, giveFloor, loadSubjects, sendQuietly, stopEar, toggleEar } from './command'
import { goldLine, watchChest } from './gold'
import { ear } from './ears'
import { hideSecrets } from './secrets.mjs'

// Free conversation: the microphone stays open, the court hears, understands and answers by itself
// (server/live.mjs), and falls silent when the Sultan speaks. What it may do is listed in `tools` below;
// an order still leaves only after a clear yes, which is checked here and not left to its judgement.

const S = () => useCourt.getState()
const API = VOICE_API
const RATE = 16_000

interface Talk {
  ws: WebSocket
  end: () => void
}
let talk: Talk | null = null
let attempt = 0

/** M: start talking, or stop. */
export async function toggleTalk() {
  if (S().live !== 'off') return endTalk()
  if (S().ear !== 'off') return toggleEar()
  if (S().letterbox) return
  if (S().muted) setMuted(false)
  const mine = ++attempt
  S().set({ live: 'opening', earNote: null })
  giveFloor()
  sound.duck(true)
  try {
    const mic = await openMic()
    if (mine !== attempt) return mic.close()
    let pass: { url: string; voices: Record<string, string> }
    try {
      const r = await fetch(`${API}/live?lang=${lang()}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? `${r.status}`)
      pass = await r.json()
    } catch (e) {
      // no free conversation today: one sentence at a time still works
      console.warn('Free conversation is not available:', (e as Error).message)
      mic.close()
      if (mine !== attempt) return
      S().set({ live: 'off' })
      return toggleEar()
    }
    if (mine !== attempt) return mic.close()
    talk = open(pass.url, pass.voices, mic)
  } catch (e) {
    if (mine !== attempt) return
    sound.duck(false)
    const { name, message } = e as Error
    S().set({
      live: 'off',
      earNote:
        name === 'NotAllowedError'
          ? t(`Burada mikrofona izin yok. Bir daha basıp “İzin ver”i seçin. Soran olmazsa ${location.host} adresini Chrome’da açın.`, `The microphone is not allowed here. Press again and choose Allow. If nothing asks: open ${location.host} in Chrome.`)
          : name === 'NotFoundError'
            ? t('Bu bilgisayarda mikrofon yok.', 'This computer has no microphone.')
            : `${t('Konuşmaya başlayamadık', 'We could not begin to talk')}: ${message}`,
    })
  }
}

export function endTalk() {
  attempt++
  stopEar()
  talk?.end()
  talk = null
  if (S().live !== 'off') S().set({ live: 'off' })
  sound.duck(false)
}

// another language is another conversation
useLang.subscribe((now, before) => {
  if (now.lang !== before.lang && S().live !== 'off') endTalk()
})

// ---------- the microphone ----------

const WORKLET = `registerProcessor('sultan', class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Int16Array(1600); this.n = 0; this.s = 0 }
  process([[ch]]) {
    if (ch) for (const x of ch) {
      this.s += x * x
      this.b[this.n++] = Math.max(-1, Math.min(1, x)) * 32767
      if (this.n === 1600) { this.port.postMessage({ pcm: this.b.slice().buffer, level: Math.sqrt(this.s / 1600) }); this.n = 0; this.s = 0 }
    }
    return true
  }
})`

async function openMic() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
  ear.device = stream.getAudioTracks()[0]?.label ?? ''
  const ctx = new AudioContext({ sampleRate: RATE })
  const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }))
  const close = () => {
    stream.getTracks().forEach((t) => t.stop())
    void ctx.close().catch(() => {})
    ear.level = 0
  }
  try {
    await ctx.audioWorklet.addModule(url)
  } catch (e) {
    close()
    throw e
  } finally {
    URL.revokeObjectURL(url)
  }
  const node = new AudioWorkletNode(ctx, 'sultan', { numberOfOutputs: 0 })
  ctx.createMediaStreamSource(stream).connect(node)
  return {
    close,
    onPiece(f: (pcm: ArrayBuffer) => void) {
      node.port.onmessage = (e: MessageEvent<{ pcm: ArrayBuffer; level: number }>) => {
        ear.level += (Math.min(1, e.data.level * 9) - ear.level) * 0.5
        f(e.data.pcm)
      }
    },
  }
}

const to64 = (b: ArrayBuffer) => {
  let s = ''
  for (const x of new Uint8Array(b)) s += String.fromCharCode(x)
  return btoa(s)
}
const fromPcm = (b64: string) => {
  const raw = atob(b64)
  const out = new Float32Array(raw.length >> 1)
  for (let i = 0; i < out.length; i++) {
    const v = raw.charCodeAt(i * 2) | (raw.charCodeAt(i * 2 + 1) << 8)
    out[i] = (v > 32767 ? v - 65536 : v) / 32768
  }
  return out
}

// ---------- what the court knows ----------

const state = () => t({ working: 'ÇALIŞIYOR', waiting: 'SULTANDAN CEVAP BEKLİYOR', done: 'bitti, emir bekliyor', idle: 'dinleniyor' }, { working: 'AT WORK', waiting: 'WAITS FOR THE SULTAN’S ANSWER', done: 'finished, awaits an order', idle: 'at rest' })
/** whose words are whose, in what the service sends (LABELS in server/live.mjs) */
const LABELS: Record<Lang, Record<string, string>> = {
  tr: { mimar: 'Mimar', muneccim: 'Muneccim', defterdar: 'Defterdar', katip: 'Katip', cellat: 'Cellat', sadrazam: 'Sadrazam' },
  en: { mimar: 'Architect', muneccim: 'Astrologer', defterdar: 'Treasurer', katip: 'Scribe', cellat: 'Executioner', sadrazam: 'Vizier' },
}
const label = (id: string) => LABELS[lang()][id]
/** they carry an agent; the Sadrazam knows them all */
const SEATED = ['mimar', 'muneccim', 'defterdar', 'katip', 'cellat']
function lineOf(id: string) {
  const a = S().agents[id]
  if (!a || a.real === null) return `- ${label(id)}: ${t('ajan taşımıyor', 'carries no agent')}.`
  const ask = S().petitions.find((p) => p.agentId === id)
  const asked = a.chat.filter((m) => m.from === 'sultan').at(-1)?.text
  const work = `"${a.real?.name ?? a.report.title}"`
  return hideSecrets(`- ${label(id)}: ${t(`${work} işi`, `the work ${work}`)} (${a.report.title}), ${state()[a.status]}. ${a.brief ?? a.report.summary}${asked ? ` ${t('Son emir', 'Last order')}: ${asked.slice(0, 160)}` : ''}${ask ? ` ${t('SULTANA SORUSU VAR', 'HAS A QUESTION FOR THE SULTAN')}: ${ask.text}` : ''}`)
}
const realm = () => [...SEATED.map(lineOf), `${t('Hazine', 'Treasury')}: ${goldLine()} (${t('harcanan her token bir altın', 'every token spent is a piece of gold')})`].join('\n')

// ---------- what the court may do ----------

/** what the Sultan said since a paper was put before them */
let since: string[] = []
const allowed = () => since.some(agreed)
const notYet = () => t('Gönderilmedi: Sultan henüz açıkça onaylamadı. Kısaca sor ve cevabını bekle.', 'Not sent: the Sultan has not clearly agreed yet. Ask briefly and wait for the answer.')
const wrong = (tr: string, en: string): never => {
  throw new Error(t(tr, en))
}

const tools: Record<string, (p: Record<string, string>) => Promise<string> | string> = {
  ajana_bak({ kim }) {
    const a = S().agents[kim]
    if (!a || a.real === null) return t('Bu saraylı ajan taşımıyor.', 'This courtier carries no agent.')
    return hideSecrets([`${t('Durum', 'State')}: ${state()[a.status]}. ${a.report.summary}`, ...a.report.bullets, t('Son konuşma:', 'Said lately:'), ...a.chat.filter((m) => m.from !== 'system').slice(-10).map((m) => `${m.from === 'sultan' ? 'Sultan' : t('Ajan', 'Agent')}: ${m.text}`)].join('\n')).slice(0, 6000)
  },
  async sadrazama_sor({ soru }) {
    if (!soru?.trim()) return wrong('soru yok.', 'there is no question.')
    const said = await court.sendMessage('sadrazam', soru.trim())
    S().pushChat('sadrazam', said)
    return `${t('Şimdi yalnız şunu söyle; başına sonuna tek kelime ekleme', 'Now say only this, without a word before or after it')}:\n<${label('sadrazam')}>${said.text}</${label('sadrazam')}>`
  },
  emir_hazirla({ kim, metin, cevap }) {
    if (!SEATED.includes(kim) || !metin?.trim()) return wrong('kime ve ne olduğu belli değil.', 'it is not clear to whom, and what.')
    if (S().agents[kim]?.real === null) return wrong('bu saraylı ajan taşımıyor, emir gidemez.', 'this courtier carries no agent, so no order can go out.')
    const answers = String(cevap) !== 'true' ? undefined : S().petitions.find((p) => p.agentId === kim)
    S().set({ order: { to: kim, text: metin.trim(), answers }, petition: null, sentence: null })
    since = []
    void summon(kim, '')
    return t('Kâğıtta, gönderilmedi. Şimdi yalnız şunu söyle: "Hemen başlatayım mı?"', 'It is on the paper, not sent. Now say only this: "Shall I begin?"')
  },
  async emri_gonder() {
    if (!S().order) return wrong('kâğıtta emir yok. Önce emir_hazirla ile yaz, sonra yeniden sor.', 'there is no order on the paper. Write it with emir_hazirla first, then ask again.')
    if (!allowed()) return notYet()
    since = []
    return (await sendQuietly()) ? t('Gerçek ajana gitti. Yalnız şunu söyle: "Başladım, Hünkârım."', 'It went to the real agent. Say only this: "I have begun, my Sultan."') : wrong('emir ajana ulaşmadı.', 'the order did not reach the agent.')
  },
  vazgec() {
    dropMatter()
    if (S().audienceId) dismiss()
    return t('İptal edildi, hiçbir şey gitmedi.', 'Called off. Nothing was sent.')
  },
  async cellat_hazirla({ eylem, kimler }) {
    await loadSubjects()
    const s = sentenceOf(`cellat ${kimler} ${eylem === 'durdur' ? 'durdur' : 'sil'}`, S().subjects, true)
    if (!s || s.unclear.length || !s.on.length) {
      const all = S().subjects.filter((a) => !a.away).map((a) => `${a.workspace}${a.seat ? ` (${a.seat})` : ''}`).join(', ')
      return wrong(`kim olduğu anlaşılmadı. Ajanlar: ${all}`, `it is not clear who is meant. Agents: ${all}`)
    }
    const on = eylem === 'durdur' ? s.on.filter((a) => a.status === 'working') : s.on
    if (!on.length) return t('Durduracak iş yok: zaten dinleniyor.', 'Nothing to stop: it is already at rest.')
    S().set({ sentence: { act: eylem === 'durdur' ? 'stop' : 'remove', on }, order: null, petition: null })
    since = []
    void summon('cellat', '')
    return t(`Hazır, uygulanmadı: ${on.map((a) => a.name).join(', ')}. Cellat kısaca onay istesin.`, `Ready, not carried out: ${on.map((a) => a.name).join(', ')}. Let the Executioner briefly ask for a yes.`)
  },
  cellat_uygula() {
    if (!S().sentence) return wrong('hazırlanmış ceza yok.', 'no sentence has been prepared.')
    if (!allowed()) return notYet()
    since = []
    void carryOut()
    return t('Başladı, sahnesi oynuyor. Hiç konuşma, skip_turn kullan.', 'It has begun, and its scene is playing. Say nothing, use skip_turn.')
  },
  goster({ ne }) {
    if (ne === 'hazine') setTimeout(watchChest(), 7000)
    else if (ne === 'dagit') disperse()
    else if (ne === 'topla') reassemble()
    else if (ne === 'divan') {
      endTalk()
      void holdDivan()
    } else return wrong('böyle bir şey yok.', 'there is no such thing.')
    return t('Oldu.', 'Done.')
  },
}

// ---------- the conversation ----------

const MUTTER = /skip_turn|stay(ing)? (quiet|silent)|not (directed|addressed)|(saraya|bana|bize) (söylenm|değil|yönelik)|sessiz kal|^\s*(bu|this|sultan) .{0,60}(soru|söz|utterance|sounds)/i
const ID: Record<string, string> = Object.fromEntries(Object.values(LABELS).flatMap((l) => Object.entries(l).map(([id, name]) => [name, id])))
const TAG = new RegExp(`<(${Object.keys(ID).join('|')})>([\\s\\S]*?)(?:</\\1>|$)`, 'g')
/** "<Mimar>…</Mimar> …" as who says what */
export function parts(text: string) {
  const out: { id: string; text: string }[] = []
  const add = (id: string, t: string) => {
    const clean = t.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
    if (clean) out.push({ id, text: clean })
  }
  let at = 0
  for (const m of text.matchAll(TAG)) {
    add('sadrazam', text.slice(at, m.index))
    add(ID[m[1]], m[2])
    at = m.index + m[0].length
  }
  add('sadrazam', text.slice(at))
  return out
}

function open(url: string, voices: Record<string, string>, mic: Awaited<ReturnType<typeof openMic>>): Talk {
  const ws = new WebSocket(url)
  const voice = sound.liveVoice()
  let over = false
  let rate = RATE
  let raf = 0
  /** who speaks from when on, in the order it will be heard */
  let turns: { id: string; at: number; text?: string }[] = []
  let speaking: string | null = null
  let shown = ''
  let silencedBelow = 0
  /** what is said just before something is done is only thinking aloud: it is not played */
  let doing = 0
  let deafUntil = 0
  /** a voice under no name is held back until the text shows whether it was meant for the Sultan */
  let unnamed = true
  let current = 'sadrazam'
  let held: Float32Array<ArrayBuffer>[] = []
  const aside = () => doing > 0 || performance.now() < deafUntil
  const send = (m: object) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m))

  const quiet = () => {
    if (speaking) motion(speaking).mouth = 0
    if (speaking && S().caption?.agentId === speaking) S().set({ caption: null })
    if (speaking && !S().audienceId) lookAt(null)
    speaking = null
    shown = ''
  }
  const frame = () => {
    raf = requestAnimationFrame(frame)
    const t = voice.now()
    while (turns.length > 1 && turns[1].at <= t) turns.shift()
    const turn = turns[0]
    if (!turn || t < turn.at || t > voice.until() + 0.15) {
      if (speaking && t > voice.until() + 0.35) quiet()
      return
    }
    if (speaking !== turn.id) {
      if (speaking) motion(speaking).mouth = 0
      speaking = turn.id
      shown = ''
      if (!S().walking && !S().letterbox && !inChamber(motion(turn.id).pos.x)) lookAt(headOf(turn.id))
    }
    if (turn.text && shown !== turn.text && !S().letterbox) S().set({ caption: { agentId: turn.id, text: (shown = turn.text) } })
    motion(turn.id).mouth = Math.min(1, voice.level() * 7)
  }
  raf = requestAnimationFrame(frame)

  // while a scene plays the court does not listen: it would hear the scene
  mic.onPiece((pcm) => send({ user_audio_chunk: to64(S().letterbox ? new ArrayBuffer(pcm.byteLength) : pcm) }))
  ws.onopen = () => send({ type: 'conversation_initiation_client_data', dynamic_variables: { saray: realm() } })

  // the court hears of changes while it talks
  const told: Record<string, string> = Object.fromEntries(SEATED.map((id) => [id, lineOf(id)]))
  const news = setInterval(() => {
    const fresh = SEATED.filter((id) => lineOf(id) !== told[id])
    if (!fresh.length) return
    fresh.forEach((id) => (told[id] = lineOf(id)))
    send({ type: 'contextual_update', text: `${t('Sarayın hâli değişti (sorulmadan söz etme)', 'The state of the palace has changed (do not bring it up unasked)')}:\n${fresh.map((id) => told[id]).join('\n')}` })
  }, 3000)
  // nobody pays for a forgotten microphone
  let away = 0
  const hidden = () => {
    clearTimeout(away)
    if (document.hidden) away = window.setTimeout(endTalk, 30_000)
  }
  document.addEventListener('visibilitychange', hidden)

  ws.onmessage = async (m) => {
    const d = JSON.parse(m.data)
    switch (d.type) {
      case 'ping':
        return send({ type: 'pong', event_id: d.ping_event.event_id })
      case 'conversation_initiation_metadata':
        rate = Number(/\d+/.exec(d.conversation_initiation_metadata_event.agent_output_audio_format)?.[0] ?? RATE)
        return S().set({ live: 'on' })
      case 'user_transcript':
        since.push(d.user_transcription_event.user_transcript)
        unnamed = true
        held = []
        return
      case 'agent_speaker': {
        if (d.agent_speaker_event.event_id < silencedBelow) return
        const id = voices[d.agent_speaker_event.voice_id] ?? 'sultan'
        unnamed = id === 'sultan'
        if (unnamed) return
        current = id
        turns.push({ id, at: Math.max(voice.now(), voice.until()) })
        return
      }
      case 'audio': {
        if (d.audio_event.event_id < silencedBelow || aside()) return
        const pcm = fromPcm(d.audio_event.audio_base_64)
        if (unnamed) return void held.push(pcm)
        if (!turns.length) turns.push({ id: current, at: voice.now() })
        return voice.push(pcm, rate)
      }
      case 'agent_response': {
        // thinking aloud about keeping quiet is not for the Sultan's ears
        if (MUTTER.test(d.agent_response_event.agent_response)) {
          silencedBelow = d.agent_response_event.event_id + 1 || silencedBelow
          voice.stop()
          turns = []
          return quiet()
        }
        // the Sadrazam forgot to give his name
        if (unnamed && held.length && !/<\w+>/.test(d.agent_response_event.agent_response)) {
          turns.push({ id: 'sadrazam', at: Math.max(voice.now(), voice.until()) })
          held.forEach((p) => voice.push(p, rate))
          unnamed = false
        }
        held = []
        // the text comes whole, the voices one after the other: match them in order, from the end
        const text: string = d.agent_response_event.agent_response
        const say = parts(/<\w+>/.test(text) ? (text.match(TAG) ?? []).join(' ') : text)
        const mine = turns.slice(-say.length)
        mine.forEach((t, i) => {
          const s = say.slice(i).find((x) => x.id === t.id)
          if (s) t.text = s.text
        })
        return
      }
      case 'interruption':
        silencedBelow = d.interruption_event.event_id
        voice.stop()
        turns = []
        return quiet()
      case 'client_tool_call': {
        const { tool_name, tool_call_id, parameters } = d.client_tool_call
        // the speaker is announced only when it changes, so after a tool the same one may simply go on
        doing++
        held = []
        voice.stop()
        turns = []
        quiet()
        let failed = false
        let result: string
        try {
          result = Object.hasOwn(tools, tool_name) ? await tools[tool_name](parameters ?? {}) : wrong(`${tool_name} diye bir şey yok.`, `there is no ${tool_name}.`)
        } catch (e) {
          failed = true
          result = `${t('Hata', 'Error')}: ${(e as Error).message}`
        }
        doing--
        deafUntil = performance.now() + 150
        return send({ type: 'client_tool_result', tool_call_id, result, is_error: failed })
      }
    }
  }
  const end = () => {
    if (over) return
    over = true
    clearInterval(news)
    clearTimeout(away)
    document.removeEventListener('visibilitychange', hidden)
    cancelAnimationFrame(raf)
    quiet()
    mic.close()
    voice.close()
    ws.close()
  }
  ws.onclose = (e) => {
    if (over) return
    // let the last words be heard
    const rest = Math.max(0, voice.until() - voice.now())
    mic.close()
    setTimeout(() => {
      if (over) return
      const early = S().live === 'opening'
      endTalk()
      if (early || (e.code !== 1000 && e.code !== 1005)) S().set({ earNote: t(`Konuşma bitti: ${e.reason || 'hat kesildi'}. Sürdürmek için M’ye basın.`, `The conversation ended: ${e.reason || 'the line was cut'}. Press M to go on.`) })
    }, rest * 1000)
  }
  return { ws, end }
}

export const canTalk = !!API && typeof AudioWorkletNode !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
