// All sound is synthesized with Web Audio: no files to download, nothing to license.
// Fountain = filtered noise, birds/crickets = short sweeps, oud = Karplus-Strong plucks in maqam Hicaz.

let ctx: AudioContext | null = null
let master: GainNode
let music: GainNode
let fx: GainNode
let fountainGain: GainNode
let reverb: ConvolverNode
let started = false
let muted = true
let speaking = 0
/** the Sultan has the floor: no music into the microphone */
let ducked = false
let isNight = false
let timers: number[] = []
let recordTap: MediaStreamAudioDestinationNode | null = null

// Mood picks the maqam and the pace of the oud.
export type MusicMood = 'content' | 'wrathful' | 'melancholy' | 'festive'
const MAQAM: Record<MusicMood, number[]> = {
  content: [0, 2, 3.5, 5, 7, 9, 10, 12, 14, 15.5, 17], // Rast
  wrathful: [0, 1, 4, 5, 7, 8, 10, 12, 13, 16, 17], // Hicaz
  melancholy: [0, 1.5, 3, 4, 7, 8, 10, 12, 13.5, 15, 16], // Saba
  festive: [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17], // Çargah
}
const PACE: Record<MusicMood, number> = { content: 1, wrathful: 0.8, melancholy: 1.45, festive: 0.55 }
let mood: MusicMood = 'content'

function ensure() {
  if (ctx) return ctx
  ctx = new AudioContext()
  master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)
  reverb = ctx.createConvolver()
  reverb.buffer = impulse(ctx, 2.8)
  const wet = ctx.createGain()
  wet.gain.value = 0.35
  reverb.connect(wet).connect(master)
  music = ctx.createGain()
  music.gain.value = 0.5
  music.connect(master)
  music.connect(reverb)
  fx = ctx.createGain()
  fx.gain.value = 0.8
  fx.connect(master)
  fx.connect(reverb)
  return ctx
}

function impulse(c: AudioContext, seconds: number) {
  const len = c.sampleRate * seconds
  const b = c.createBuffer(2, len, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3)
  }
  return b
}

function noiseBuffer(c: AudioContext, seconds = 4, brown = false) {
  const len = c.sampleRate * seconds
  const b = c.createBuffer(1, len, c.sampleRate)
  const d = b.getChannelData(0)
  let last = 0
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1
    if (brown) {
      last = (last + 0.02 * w) / 1.02
      d[i] = last * 3.5
    } else d[i] = w
  }
  return b
}

function startFountain(c: AudioContext) {
  const src = c.createBufferSource()
  src.buffer = noiseBuffer(c, 6)
  src.loop = true
  const bp = c.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = 1400
  bp.Q.value = 0.6
  const hp = c.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = 350
  fountainGain = c.createGain()
  fountainGain.gain.value = 0.05
  // gentle burble
  const lfo = c.createOscillator()
  const lfoGain = c.createGain()
  lfo.frequency.value = 0.35
  lfoGain.gain.value = 300
  lfo.connect(lfoGain).connect(bp.frequency)
  lfo.start()
  src.connect(bp).connect(hp).connect(fountainGain).connect(master)
  src.start()
}

function chirp(c: AudioContext) {
  const t0 = c.currentTime + 0.05
  const pan = c.createStereoPanner()
  pan.pan.value = Math.random() * 1.6 - 0.8
  pan.connect(fx)
  const notes = 2 + Math.floor(Math.random() * 4)
  const base = 2600 + Math.random() * 1800
  for (let i = 0; i < notes; i++) {
    const o = c.createOscillator()
    const g = c.createGain()
    const t = t0 + i * (0.09 + Math.random() * 0.07)
    o.frequency.setValueAtTime(base * (0.9 + Math.random() * 0.3), t)
    o.frequency.exponentialRampToValueAtTime(base * (1.2 + Math.random() * 0.5), t + 0.07)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.035, t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09)
    o.connect(g).connect(pan)
    o.start(t)
    o.stop(t + 0.12)
  }
}

function cricket(c: AudioContext) {
  const t0 = c.currentTime + 0.05
  const pan = c.createStereoPanner()
  pan.pan.value = Math.random() * 1.6 - 0.8
  pan.connect(fx)
  for (let i = 0; i < 3; i++) {
    const o = c.createOscillator()
    const g = c.createGain()
    const t = t0 + i * 0.06
    o.frequency.value = 4400 + Math.random() * 200
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.012, t + 0.01)
    g.gain.linearRampToValueAtTime(0, t + 0.04)
    o.connect(g).connect(pan)
    o.start(t)
    o.stop(t + 0.05)
  }
}

// ---- oud ----
const ksCache = new Map<number, AudioBuffer>()
function pluck(c: AudioContext, freq: number) {
  const key = Math.round(freq * 10)
  let b = ksCache.get(key)
  if (!b) {
    const sr = c.sampleRate
    const len = Math.floor(sr * 2.2)
    b = c.createBuffer(1, len, sr)
    const d = b.getChannelData(0)
    const period = Math.round(sr / freq)
    const ring = new Float32Array(period)
    for (let i = 0; i < period; i++) ring[i] = Math.random() * 2 - 1
    let idx = 0
    for (let i = 0; i < len; i++) {
      const next = (idx + 1) % period
      const val = 0.4985 * (ring[idx] + ring[next]) // slight damping = nylon/gut warmth
      d[i] = ring[idx]
      ring[idx] = val
      idx = next
    }
    ksCache.set(key, b)
  }
  return b
}

const D3 = 146.83
let degree = 0

function playNote(c: AudioContext, semis: number, when: number, gain: number) {
  const src = c.createBufferSource()
  src.buffer = pluck(c, D3 * Math.pow(2, semis / 12))
  const g = c.createGain()
  g.gain.value = gain
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 2400
  src.connect(lp).connect(g).connect(music)
  src.start(when)
}

function phrase(c: AudioContext) {
  let t = c.currentTime + 0.1
  const notes = 4 + Math.floor(Math.random() * 6)
  for (let i = 0; i < notes; i++) {
    const scale = MAQAM[mood]
    degree = Math.max(0, Math.min(scale.length - 1, degree + Math.round((Math.random() - 0.5) * 3)))
    const semis = scale[degree]
    const tremolo = Math.random() < 0.18
    if (tremolo) {
      for (let k = 0; k < 6; k++) playNote(c, semis, t + k * 0.07, 0.11)
      t += 0.6
    } else {
      playNote(c, semis, t, 0.16)
      t += [0.32, 0.45, 0.45, 0.7, 1.0][Math.floor(Math.random() * 5)] * PACE[mood]
    }
  }
  // resolve to the tonic or the fifth
  playNote(c, Math.random() < 0.6 ? 0 : 7, t + 0.2, 0.15)
  playNote(c, -12, t + 0.2, 0.08)
  return t + 1.6 - c.currentTime
}

function loop(fn: () => number) {
  const run = () => {
    const next = fn()
    timers.push(window.setTimeout(run, next * 1000))
  }
  run()
}

function startLoops(c: AudioContext) {
  startFountain(c)
  loop(() => {
    if (isNight) cricket(c)
    else chirp(c)
    return isNight ? 0.6 + Math.random() * 1.5 : 2.5 + Math.random() * 6
  })
  loop(() => phrase(c) + (2 + Math.random() * 5) * PACE[mood])
}

export const sound = {
  setMuted(m: boolean) {
    muted = m
    if (m && !ctx) return
    const c = ensure()
    if (!m) {
      void c.resume()
      if (!started) {
        started = true
        startLoops(c)
      }
    }
    master.gain.cancelScheduledValues(c.currentTime)
    master.gain.setTargetAtTime(m ? 0 : 0.9, c.currentTime, 0.3)
  },
  setNight(n: boolean) {
    isNight = n
  },
  /** 0..1, louder when the camera is near the fountain. */
  setFountain(level: number) {
    if (ctx && fountainGain) fountainGain.gain.setTargetAtTime(0.015 + level * 0.12, ctx.currentTime, 0.5)
  },
  chime() {
    if (muted || !ctx) return
    const t = ctx.currentTime
    ;[1, 2.76, 5.4].forEach((r, i) => {
      const o = ctx!.createOscillator()
      const g = ctx!.createGain()
      o.frequency.value = 880 * r
      g.gain.setValueAtTime(0.08 / (i + 1), t)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6)
      o.connect(g).connect(fx)
      o.start(t)
      o.stop(t + 1.7)
    })
  },
  thud(freq = 90, len = 0.4, vol = 0.5) {
    if (muted || !ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.frequency.setValueAtTime(freq * 1.8, t)
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.08)
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    o.connect(g).connect(fx)
    o.start(t)
    o.stop(t + len + 0.05)
  },
  noise(len = 0.3, freq = 2000, vol = 0.2) {
    if (muted || !ctx) return
    const t = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = noiseBuffer(ctx, len + 0.1)
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.setValueAtTime(freq, t)
    f.frequency.exponentialRampToValueAtTime(freq * 0.3, t + len)
    const g = ctx.createGain()
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    src.connect(f).connect(g).connect(fx)
    src.start(t)
  },
  /** a handful of coins landing on coins */
  coins(n = 26) {
    if (muted || !ctx) return
    for (let i = 0; i < n; i++) {
      const t = ctx.currentTime + 0.55 + (i / n) * 1.5 + Math.random() * 0.06
      const f = 2300 + Math.random() * 2600
      ;[1, 1.52, 2.31].forEach((r, k) => {
        const o = ctx!.createOscillator()
        const g = ctx!.createGain()
        o.frequency.value = f * r
        g.gain.setValueAtTime(0.022 / (k + 1), t)
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1 + Math.random() * 0.16)
        o.connect(g).connect(fx)
        o.start(t)
        o.stop(t + 0.3)
      })
    }
  },
  seal() {
    this.thud(70, 0.5, 0.7)
    this.noise(0.15, 900, 0.15)
  },
  /** the axe; through a door only its weight is heard, and the iron rings rattle */
  chop(behindDoor = false) {
    this.noise(0.25, behindDoor ? 420 : 4000, behindDoor ? 0.6 : 0.25)
    if (behindDoor) setTimeout(() => this.noise(0.18, 3400, 0.06), 190)
    setTimeout(() => this.thud(behindDoor ? 90 : 55, 0.6, 0.8), 120)
  },
  davul() {
    ;[0, 0.45, 0.9, 1.15].forEach((d) => setTimeout(() => this.thud(60, 0.7, 0.6), d * 1000))
  },
  /**
   * The Sultan comes down the hall: low horns swell under the drums of the mehter, and both stop at the blow with which
   * he sits, `len` seconds from now. Returns how to cut it short.
   */
  entrance(len: number) {
    if (muted || !ctx) return () => {}
    const c = ctx
    const t0 = c.currentTime + 0.05
    const end = t0 + len
    const out = c.createGain()
    out.connect(fx)
    const drum = (at: number, freq: number, vol: number, ring: number) => {
      const o = c.createOscillator()
      const g = c.createGain()
      o.frequency.setValueAtTime(freq * 2.1, at)
      o.frequency.exponentialRampToValueAtTime(freq, at + 0.07)
      g.gain.setValueAtTime(vol, at)
      g.gain.exponentialRampToValueAtTime(0.0001, at + ring)
      o.connect(g).connect(out)
      o.start(at)
      o.stop(at + ring + 0.05)
    }
    const hiss = noiseBuffer(c, 2)
    const rattle = (at: number, freq: number, vol: number, ring: number) => {
      const src = c.createBufferSource()
      const f = c.createBiquadFilter()
      const g = c.createGain()
      src.buffer = hiss
      f.type = 'highpass'
      f.frequency.value = freq
      g.gain.setValueAtTime(vol, at)
      g.gain.exponentialRampToValueAtTime(0.0001, at + ring)
      src.connect(f).connect(g).connect(out)
      src.start(at, Math.random() * 0.3, ring + 0.05)
    }
    // düm, tek-tek, düm, tek: counted back from the last blow
    const beat = 0.5
    const beats = Math.floor((len - 0.1) / beat)
    for (let i = 0; i < beats; i++) {
      const left = beats - i
      const at = end - left * beat
      const loud = 0.3 + 0.7 * (i / beats)
      const k = ((-left % 4) + 4) % 4
      if (k === 0 || k === 2) {
        drum(at, 58, 0.5 * loud, 0.55)
        if (k === 0) rattle(at, 6000, 0.1 * loud, 0.5)
      } else {
        drum(at, 170, 0.24 * loud, 0.14)
        rattle(at, 2600, 0.1 * loud, 0.09)
        if (k === 1) {
          drum(at + beat / 2, 170, 0.17 * loud, 0.12)
          rattle(at + beat / 2, 2600, 0.07 * loud, 0.08)
        }
      }
    }
    drum(end, 46, 0.8, 1.7)
    rattle(end, 4800, 0.18, 1.9)
    // the horns: D, A, D, each a little out of tune with itself
    const horns = c.createBiquadFilter()
    const swell = c.createGain()
    horns.type = 'lowpass'
    horns.frequency.setValueAtTime(220, t0)
    horns.frequency.exponentialRampToValueAtTime(1300, end)
    swell.gain.setValueAtTime(0.02, t0)
    swell.gain.exponentialRampToValueAtTime(0.34, end - 0.3)
    swell.gain.setTargetAtTime(0, end, 0.35)
    horns.connect(swell).connect(out)
    for (const f of [73.42, 73.9, 110, 110.6, 146.83, 147.5]) {
      const o = c.createOscillator()
      const g = c.createGain()
      o.type = 'sawtooth'
      o.frequency.value = f
      g.gain.value = 0.3
      o.connect(g).connect(horns)
      o.start(t0)
      o.stop(end + 2.5)
    }
    return () => {
      out.gain.setTargetAtTime(0, c.currentTime, 0.12)
      setTimeout(() => out.disconnect(), 900)
    }
  },
  setMood(m: MusicMood) {
    mood = m
    if (m === 'festive') this.davul()
    if (m === 'wrathful') this.thud(48, 1.4, 0.7)
  },
  /** whoosh for camera cuts and slow motion */
  whoosh(len = 0.9) {
    this.noise(len, 900, 0.22)
  },
  decode(data: ArrayBuffer) {
    return ensure().decodeAudioData(data)
  },
  /** Someone speaks in the hall: clear and close, with a little of the dome's echo, the oud held down meanwhile. */
  voice(buffer: AudioBuffer, gain: number, onEnd: () => void) {
    if (muted || !ctx || ctx.state !== 'running') return null
    const c = ctx
    const src = c.createBufferSource()
    src.buffer = buffer
    const g = c.createGain()
    g.gain.value = gain
    const echo = c.createGain()
    echo.gain.value = 0.16
    src.connect(g).connect(master)
    g.connect(echo).connect(reverb)
    speaking++
    music.gain.setTargetAtTime(ducked ? 0 : 0.16, c.currentTime, 0.15)
    src.onended = () => {
      if (--speaking === 0) music.gain.setTargetAtTime(ducked ? 0 : 0.5, c.currentTime, 0.6)
      onEnd()
    }
    const t0 = c.currentTime
    src.start()
    return { time: () => c.currentTime - t0, stop: () => src.stop() }
  },
  /** Hush the music while the Sultan speaks into the microphone. */
  duck(on: boolean) {
    ducked = on
    if (ctx) music.gain.setTargetAtTime(on ? 0 : speaking ? 0.16 : 0.5, ctx.currentTime, 0.1)
  },
  /** A voice that arrives in pieces while it is being spoken. */
  liveVoice() {
    const c = ensure()
    void c.resume()
    const g = c.createGain()
    const meter = c.createAnalyser()
    meter.fftSize = 512
    const echo = c.createGain()
    echo.gain.value = 0.12
    g.connect(meter)
    g.connect(master)
    g.connect(echo).connect(reverb)
    const data = new Float32Array(meter.fftSize)
    const playing = new Set<AudioBufferSourceNode>()
    let next = 0
    return {
      now: () => c.currentTime,
      /** when what has arrived so far will have been said */
      until: () => next,
      push(pcm: Float32Array<ArrayBuffer>, rate: number) {
        const b = c.createBuffer(1, pcm.length, rate)
        b.copyToChannel(pcm, 0)
        const src = c.createBufferSource()
        src.buffer = b
        src.connect(g)
        // the first piece gets a breath of lead, so that the next ones are in time
        if (next < c.currentTime + 0.02) next = c.currentTime + 0.18
        src.start(next)
        next += b.duration
        playing.add(src)
        src.onended = () => playing.delete(src)
      },
      level() {
        meter.getFloatTimeDomainData(data)
        let sum = 0
        for (const x of data) sum += x * x
        return Math.sqrt(sum / data.length)
      },
      stop() {
        for (const p of playing) p.stop()
        playing.clear()
        next = 0
      },
      close() {
        this.stop()
        g.disconnect()
      },
    }
  },
  /** An audio stream of everything the palace plays, for recording clips. */
  async recordStream(): Promise<MediaStream | null> {
    const c = ctx ?? ensure()
    // when the sound card stands still, waiting for its sound would cut the film short
    const at = c.currentTime
    await new Promise((r) => setTimeout(r, 150))
    if (c.currentTime === at) return null
    if (!recordTap) {
      recordTap = c.createMediaStreamDestination()
      master.connect(recordTap)
    }
    return recordTap.stream
  },
  stopAll() {
    timers.forEach(clearTimeout)
    timers = []
  },
}
