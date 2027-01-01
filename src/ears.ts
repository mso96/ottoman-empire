import { VOICE_API } from './env'
import { lang, t } from './lang'
// The microphone: opens on demand, closes by itself when the Sultan falls silent, and asks the server
// what was said (server/voice.mjs). Nothing is recorded outside of that.

const API = VOICE_API
export const canHear = !!API && typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

const START_MS = 8000
const QUIET_MS = 1600
/** a click, a knock or the last of the music is not speech: this much sound is, and a short word gets a longer wait */
const SPEECH_MS = 300
const SHORT_MS = 900
const SHORT_WAIT_MS = 2600
/** the press itself and the palace falling silent */
const DEAF_MS = 450
const MAX_MS = 60_000

/** 0..1, for the meter on the button */
export const ear = { level: 0, device: '' }
let finish: ((keep: boolean) => void) | null = null

/** Stop now: with what was said so far, or forgetting it. */
export const closeEar = (keep: boolean) => finish?.(keep)

/** Record one utterance; null when nothing was said or it was called off. `onOpen`: permission given, speak now. */
export async function record(onOpen: () => void): Promise<Blob | null> {
  finish?.(false)
  let called: boolean | null = null
  finish = (keep) => (called = keep)
  const mine = finish
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
  } catch (e) {
    if (finish === mine) finish = null
    throw e
  }
  if (called !== null) {
    stream.getTracks().forEach((t) => t.stop())
    return null
  }
  ear.device = stream.getAudioTracks()[0]?.label ?? ''
  const ctx = new AudioContext()
  const meter = ctx.createAnalyser()
  meter.fftSize = 1024
  ctx.createMediaStreamSource(stream).connect(meter)
  const data = new Float32Array(meter.fftSize)
  const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((m) => MediaRecorder.isTypeSupported(m))
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
  const parts: Blob[] = []
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data)
  return new Promise((resolve) => {
    const t0 = performance.now()
    let floor = 0.01
    let loud = 0
    let voiced = 0
    let before = t0
    let spoke = false
    let lastLoud = t0
    let over = false
    const end = (keep: boolean) => {
      if (over) return
      over = true
      clearInterval(timer)
      if (finish === end) finish = null
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        void ctx.close()
        ear.level = 0
        resolve(keep && spoke && parts.length ? new Blob(parts, { type: rec.mimeType || 'audio/webm' }) : null)
      }
      rec.stop()
    }
    finish = end
    rec.start()
    onOpen()
    const timer = setInterval(() => {
      const now = performance.now()
      const dt = Math.min(now - before, 200)
      before = now
      meter.getFloatTimeDomainData(data)
      let sum = 0
      for (const x of data) sum += x * x
      const rms = Math.sqrt(sum / data.length)
      ear.level += (Math.min(1, rms * 9) - ear.level) * 0.5
      // a room that hums is quiet too: compare with the quietest it has been lately
      floor = rms < floor ? rms : Math.min(0.03, floor * 1.004 + 1e-6)
      if (now - t0 < DEAF_MS) return
      if (rms > Math.max(0.008, floor * 3)) {
        lastLoud = now
        loud += dt
        voiced += dt
        if (loud >= SPEECH_MS) spoke = true
      } else if (!spoke && now - lastLoud > 400) loud = voiced = 0
      if (now - t0 > MAX_MS || (spoke ? now - lastLoud > (voiced < SHORT_MS ? SHORT_WAIT_MS : QUIET_MS) : now - t0 > START_MS)) end(true)
    }, 50)
  })
}

export async function transcribe(audio: Blob): Promise<string> {
  const r = await fetch(`${API}/hear?lang=${lang()}`, { method: 'POST', headers: { 'Content-Type': audio.type }, body: audio })
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? `${t('kulak cevap vermedi', 'hearing failed')}: ${r.status}`)
  return ((await r.json()) as { text: string }).text
}
