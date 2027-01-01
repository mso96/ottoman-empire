// The court's voices and its ears, from ElevenLabs. The key stays here on the server; each spoken line is kept on
// disk, so hearing it again costs nothing.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { liveCourt } from './live.mjs'
import { fromPalace, hideSecrets, json } from './orcaCourt.mjs'
import { langOf } from './tongues.mjs'

// Not the v4 turbo model: it is cheaper but makes these old voices sound decades younger and ignores speed.
const MODEL = 'eleven_multilingual_v2'
/** Older Turkish voices from the ElevenLabs library, one per person, and how unhurried each one is (1 = as recorded). */
export const VOICES = {
  sultan: { voice: 'j9K9HnBcmgA6xNWqjlX0', speed: 0.92 }, // Emin
  sadrazam: { voice: 'oafr6pIDZj0XlLA4eHub', speed: 0.88 }, // Arif Yasaroglu
  katip: { voice: 'cnssGWqE7kJax1MvsjA8', speed: 0.95 }, // Erman
  mimar: { voice: 'auSA3hZfh5IbH0t5XlxG', speed: 0.88 }, // Cemal Amca
  defterdar: { voice: 'QAABwpMjK3YR9pYW5FDO', speed: 0.92 }, // Recep Sağlık
  muneccim: { voice: 'V6jwrhELTameIoMZ1qOx', speed: 0.87 }, // Dede Hasan
  cellat: { voice: 'MbiwVON41USRcducQWYe', speed: 0.9 }, // Koyu Berat
}
const MAX = 420
/** names the ear should not mishear */
const KEYTERMS = {
  tr: ['Sadrazam', 'Mimar Sinan', 'Defterdar', 'Müneccimbaşı', 'Kâtip', 'Cellat', 'Divan', 'Hünkârım', 'ferman'],
  en: ['Grand Vizier', 'Architect Sinan', 'Treasurer', 'Astrologer', 'Scribe', 'Executioner', 'council', 'decree'],
}

/** What is said aloud of a long answer: whole sentences, up to a breath or two. */
export function spoken(text, max = MAX) {
  const s = hideSecrets(String(text)).replace(/•+/g, '…').replace(/https?:\/\/\S+/g, 'link').replace(/[*_`#>[\]]/g, '').replace(/\s+/g, ' ').trim()
  if (s.length <= max) return s
  const cut = s.slice(0, max)
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '))
  return end > 80 ? cut.slice(0, end + 1) : `${cut.replace(/\s+\S*$/, '')}…`
}

/** One line in its speaker's voice, as the page wants it. Kept in `dir`. */
export async function speakLine(key, who, text, dir, api = 'https://api.elevenlabs.io') {
  const { voice, speed } = VOICES[who]
  const id = createHash('sha256').update(`${MODEL}|${voice}|${speed}|${text}`).digest('hex').slice(0, 32)
  const file = join(dir, `${id}.json`)
  try {
    return readFileSync(file, 'utf8')
  } catch {
    /* not said before */
  }
  const r = await fetch(`${api}/v1/text-to-speech/${voice}/with-timestamps?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, model_id: MODEL, voice_settings: { stability: 0.45, similarity_boost: 0.9, speed } }),
    signal: AbortSignal.timeout(20_000),
  })
  if (!r.ok) throw new Error(`ElevenLabs answered ${r.status}`)
  const { audio_base64, alignment: a } = await r.json()
  const out = JSON.stringify({ audio: audio_base64, chars: a?.characters ?? [], starts: a?.character_start_times_seconds ?? [], ends: a?.character_end_times_seconds ?? [] })
  mkdirSync(dir, { recursive: true })
  writeFileSync(file, out)
  return out
}

export function courtVoice(key, { dir = fileURLToPath(new URL('./.voices', import.meta.url)), liveFile, api = 'https://api.elevenlabs.io' } = {}) {
  const underway = new Map()
  const live = liveCourt(key, VOICES, { api, ...(liveFile && { file: liveFile }) })

  const line = (who, text) => speakLine(key, who, text, dir, api)

  /** What the Sultan said into the microphone, in the language of the palace: left to guess, a short word is easily taken for another one. Nothing is kept. */
  async function hear(audio, type, lang) {
    const form = new FormData()
    form.set('model_id', 'scribe_v2')
    form.set('tag_audio_events', 'false')
    form.set('language_code', lang === 'tr' ? 'tur' : 'eng')
    for (const w of KEYTERMS[lang]) form.append('keyterms', w)
    form.set('file', new Blob([audio], { type }), 'order')
    const r = await fetch(`${api}/v1/speech-to-text`, { method: 'POST', headers: { 'xi-api-key': key }, body: form, signal: AbortSignal.timeout(30_000) })
    if (!r.ok) throw new Error(`ElevenLabs answered ${r.status}`)
    const j = await r.json()
    return JSON.stringify({ text: String(j.text ?? '').trim(), language: j.language_code ?? '' })
  }

  return async function handler(req, res, next) {
    const path = new URL(req.url, 'http://court').pathname
    if (path !== '/voice' && path !== '/voice/hear' && path !== '/voice/live') return next()
    const reply = (code, body) => {
      res.statusCode = code
      res.setHeader('Content-Type', 'application/json')
      res.end(body)
    }
    const no = (code, error) => reply(code, JSON.stringify({ error }))
    if (!fromPalace(req)) return no(403, 'Not from the palace')
    const type = req.headers['content-type'] ?? ''
    if (path === '/voice/hear') {
      if (req.method !== 'POST' || !/^audio\//.test(type)) return no(415, 'POST audio only')
      try {
        const parts = []
        let size = 0
        for await (const p of req) {
          if ((size += p.length) > 8_000_000) return no(413, 'Too long')
          parts.push(p)
        }
        if (!size) return no(400, 'Silence')
        return reply(200, await hear(Buffer.concat(parts), type, langOf(req)))
      } catch (e) {
        return no(502, e.message)
      }
    }
    if (req.method !== 'POST' || !/^application\/json/.test(type)) return no(415, 'POST JSON only')
    if (path === '/voice/live') return live(langOf(req)).then((s) => reply(200, JSON.stringify(s)), (e) => no(502, e.message))
    try {
      const { who, text } = await json(req)
      const say = typeof text === 'string' ? spoken(text) : ''
      if (!Object.hasOwn(VOICES, who) || !say) return no(400, 'Who says what?')
      const id = `${who}|${say}`
      if (!underway.has(id)) underway.set(id, line(who, say).finally(() => underway.delete(id)))
      reply(200, await underway.get(id))
    } catch (e) {
      no(e.status ?? 502, e.message)
    }
  }
}
