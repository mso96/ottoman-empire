import { DEMO, FILES, VOICE_API } from './env'
import { lineId } from './demoLines'
import { lang, useLang } from './lang'
import recorded from './demoVoices.json'
import { AGENT_BY_ID } from './data/agents'
import { motion } from './motion'
import { sound } from './audio/ambience'

// Spoken lines. With an ElevenLabs key the dev server speaks for each person in their own voice
// (server/voice.mjs) and the letters' timings move the mouth; otherwise the browser's speech engine does.

let enabled = true
let voices: SpeechSynthesisVoice[] = []
const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
if (synth) {
  const load = () => (voices = synth.getVoices())
  load()
  synth.addEventListener?.('voiceschanged', load)
}

useLang.subscribe((now, before) => {
  if (now.lang !== before.lang) hush()
})

export function setVoiceEnabled(v: boolean) {
  enabled = v
  if (!v) hush()
}

/** The palace speaks its own language, but a real agent may have written in the other one. */
const isTurkish = (text: string) => {
  const letters = text.match(/[ğışçöüİĞŞÇÖÜ]/g)?.length ?? 0
  return lang() === 'tr' ? letters > 0 || !/(?:^|\s)(?:the|is|are|and|you|to|of)(?=\s)/i.test(text) : letters > 2
}

function pickVoice(turkish: boolean) {
  if (turkish) {
    const tr = voices.filter((v) => v.lang.startsWith('tr'))
    const v = tr.find((x) => /Cem|Ahmet|Tolga/.test(x.name)) ?? tr[0]
    if (v) return v
  }
  const en = voices.filter((v) => v.lang.startsWith('en'))
  const pref = ['Daniel', 'Arthur', 'Oliver', 'Fred', 'Google UK English Male', 'Microsoft Ryan', 'Alex']
  for (const name of pref) {
    const v = en.find((x) => x.name.includes(name))
    if (v) return v
  }
  return en[0] ?? voices[0]
}

/** Animate the mouth for roughly as long as the line would take, even without audio. */
function mouthTimer(id: string, text: string, ms: number) {
  const m = motion(id)
  const syll = Math.max(4, Math.round(text.length / 3))
  const per = ms / syll
  let i = 0
  const t = setInterval(() => {
    m.mouth = i % 2 ? 0.15 : 0.6 + Math.random() * 0.4
    if (++i > syll) {
      clearInterval(t)
      m.mouth = 0
    }
  }, per)
  return () => {
    clearInterval(t)
    m.mouth = 0
  }
}

export function lineDuration(text: string) {
  return Math.max(2600, text.length * 62)
}

/** The line in progress, so it can be cut short. */
let cut: (() => void) | null = null

export async function speak(id: string, text: string): Promise<void> {
  cut?.()
  if (!enabled) return timed(id, text)
  let stopped = false
  const stop = (cut = () => void (stopped = true))
  const line = await fetchLine(id, text)
  if (stopped) return
  if (!enabled) return timed(id, text)
  if (cut === stop) cut = null
  // on the web page a line that was not recorded is only written
  if (!line) return DEMO ? timed(id, text) : browserVoice(id, text)
  return new Promise((resolve) => {
    const src = sound.voice(line.buffer, line.gain, () => finish())
    // no click on the page yet: browsers allow no sound, so the subtitle does the talking
    if (!src) return void timed(id, text).then(resolve)
    const m = motion(id)
    let raf = 0
    let i = 0
    const follow = () => {
      const t = src.time()
      while (i < line.ends.length && line.ends[i] < t) i++
      m.mouth = i < line.chars.length && line.starts[i] <= t ? openness(line.chars[i]) : 0
      raf = requestAnimationFrame(follow)
    }
    follow()
    const finish = () => {
      cancelAnimationFrame(raf)
      clearTimeout(late)
      m.mouth = 0
      if (cut === end) cut = null
      resolve()
    }
    const end = (cut = () => src.stop())
    // a sound card that went away never reports the end
    const late = setTimeout(finish, line.buffer.duration * 1000 + 1500)
  })
}

/** Fetch lines before they are needed, so nobody waits for them. */
export function prepare(lines: { id: string; text: string }[]) {
  if (enabled) lines.forEach((l) => void fetchLine(l.id, l.text))
}

// ---------- the court's own voices ----------

interface Line {
  buffer: AudioBuffer
  gain: number
  chars: string[]
  starts: number[]
  ends: number[]
}
const API = VOICE_API
const lines = new Map<string, Promise<Line | null>>()

function fetchLine(id: string, text: string): Promise<Line | null> {
  if (DEMO ? !(recorded as string[]).includes(lineId(id, text)) : !API) return Promise.resolve(null)
  const key = `${id}|${text}`
  let p = lines.get(key)
  if (!p) {
    p = load(id, text).catch((e) => {
      console.warn('The court voice did not arrive; the browser speaks instead.', e)
      lines.delete(key)
      return null
    })
    lines.set(key, p)
    if (lines.size > 40) lines.delete(lines.keys().next().value!)
  }
  return p
}

async function load(id: string, text: string): Promise<Line> {
  const r = DEMO ? await fetch(`${FILES}/voices/${lineId(id, text)}.json`) : await fetch(API!, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ who: id, text }) })
  if (!r.ok) throw new Error(`voice ${r.status}`)
  const j = (await r.json()) as { audio: string; chars: string[]; starts: number[]; ends: number[] }
  const buffer = await sound.decode(Uint8Array.from(atob(j.audio), (c) => c.charCodeAt(0)).buffer)
  // the library's voices are recorded at very different levels
  const d = buffer.getChannelData(0)
  let sum = 0
  let n = 0
  for (let i = 0; i < d.length; i += 8) if (Math.abs(d[i]) > 0.01) (sum += d[i] * d[i]), n++
  const gain = Math.min(4, Math.max(0.5, 0.15 / (Math.sqrt(sum / Math.max(1, n)) || 0.15)))
  return { buffer, gain, chars: j.chars, starts: j.starts, ends: j.ends }
}

/** How far the mouth opens for a letter. */
function openness(c: string) {
  if (/[aâ]/i.test(c)) return 1
  if (/[eoö]/i.test(c)) return 0.75
  if (/[ıiîuüû]/i.test(c)) return 0.45
  if (/[mbp\s.,!?;:…]/i.test(c)) return 0
  return 0.25
}

// ---------- without them ----------

function timed(id: string, text: string): Promise<void> {
  const ms = lineDuration(text)
  const stop = mouthTimer(id, text, ms)
  return new Promise((r) =>
    setTimeout(() => {
      stop()
      r()
    }, ms),
  )
}

function browserVoice(id: string, text: string): Promise<void> {
  const a = AGENT_BY_ID[id]
  const ms = lineDuration(text)
  if (!synth) return timed(id, text)
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text)
    const v = pickVoice(isTurkish(text))
    if (v) {
      u.voice = v
      u.lang = v.lang
    }
    u.pitch = a?.voice.pitch ?? 0.8
    u.rate = a?.voice.rate ?? 0.92
    u.volume = 1
    const m = motion(id)
    let stopTimer = () => {}
    let gotBoundary = false
    u.onboundary = () => {
      gotBoundary = true
      m.mouth = 1
      setTimeout(() => (m.mouth = 0.25), 110)
    }
    u.onstart = () => {
      // some voices never send boundaries: fall back to a timed mouth
      setTimeout(() => {
        if (!gotBoundary) stopTimer = mouthTimer(id, text, ms)
      }, 400)
    }
    const done = () => {
      stopTimer()
      m.mouth = 0
      resolve()
    }
    u.onend = done
    u.onerror = done
    synth.cancel()
    synth.speak(u)
    // safety net if the engine never reports the end
    setTimeout(done, ms + 6000)
  })
}

export function hush() {
  cut?.()
  cut = null
  synth?.cancel()
}
