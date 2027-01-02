import { addAfterEffect } from '@react-three/fiber'
import { useCourt, type Clip } from './store'
import { AGENT_BY_ID } from './data/agents'
import { lang, letters, t } from './lang'
import { address } from './share'
import { sound } from './audio/ambience'

// Vertical clips (1080x1920) for X / TikTok / Reels: the 3D view is cropped to 9:16,
// subtitles and a small title are burnt in, palace sound is mixed in.
// The court's own voices are in the mix too; only the browser's fallback speech cannot be captured.

const W = 1080
const H = 1920
const MIMES = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm']

export function canRecord() {
  return typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function'
}

function source(): HTMLCanvasElement | null {
  return document.querySelector('.stage canvas')
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let line = ''
  for (const w of words) {
    const next = line ? `${line} ${w}` : w
    if (ctx.measureText(next).width > maxW && line) {
      lines.push(line)
      line = w
    } else line = next
  }
  if (line) lines.push(line)
  return lines.slice(0, 4)
}

function drawFrame(ctx: CanvasRenderingContext2D, src: HTMLCanvasElement, kind: Clip['kind'], played: number) {
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, W, H)
  // centre crop to 9:16, slightly zoomed so the edges stay clean
  const sh = src.height
  const sw = Math.min(src.width, (sh * W) / H)
  ctx.drawImage(src, (src.width - sw) / 2, 0, sw, sh, 0, 0, W, H)
  // cinematic bars and soft gradients for legibility
  const top = ctx.createLinearGradient(0, 0, 0, 360)
  top.addColorStop(0, 'rgba(0,0,0,.85)')
  top.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = top
  ctx.fillRect(0, 0, W, 360)
  const bot = ctx.createLinearGradient(0, H - 620, 0, H)
  bot.addColorStop(0, 'rgba(0,0,0,0)')
  bot.addColorStop(1, 'rgba(0,0,0,.9)')
  ctx.fillStyle = bot
  ctx.fillRect(0, H - 620, W, 620)
  // title
  ctx.textAlign = 'center'
  ctx.fillStyle = '#e3bf6a'
  ctx.font = '600 34px Manrope, sans-serif'
  ctx.fillText(kind === 'cellat' ? t('CELLAT', 'THE EXECUTIONER') : t('DİVAN-I HÜMAYUN', 'THE IMPERIAL COUNCIL'), W / 2, 120)
  ctx.fillStyle = 'rgba(243,232,210,.75)'
  ctx.font = 'italic 30px "Cormorant Garamond", serif'
  ctx.fillText(kind === 'cellat' ? t('bir fikrin sonu', 'an idea meets its end') : t('30 saniyede bugünün divanı', "today's council in 30 seconds"), W / 2, 166)
  // up here no app lays its buttons over it
  ctx.fillStyle = 'rgba(243,232,210,.9)'
  ctx.font = '600 30px Manrope, sans-serif'
  ctx.fillText(address(), W / 2, 216, W - 80)
  // subtitle
  const cap = useCourt.getState().caption
  if (cap) {
    const who = cap.agentId === 'sultan' ? t('Sultan', 'The Sultan') : (AGENT_BY_ID[cap.agentId]?.title ?? '')
    ctx.fillStyle = '#e3bf6a'
    ctx.font = '700 32px Manrope, sans-serif'
    ctx.fillText(who.toLocaleUpperCase(lang()), W / 2, H - 400)
    ctx.fillStyle = '#fbf3e2'
    ctx.font = '600 58px "Cormorant Garamond", serif'
    const lines = wrap(ctx, cap.text, W - 140)
    lines.forEach((l, i) => ctx.fillText(l, W / 2, H - 320 + i * 68))
    if (cap.fact) {
      ctx.fillStyle = '#f2cf7f'
      ctx.font = '700 36px Manrope, sans-serif'
      ctx.fillText(cap.fact, W / 2, H - 312 + lines.length * 68, W - 120)
    }
  }
  // watermark
  ctx.fillStyle = 'rgba(243,232,210,.55)'
  ctx.font = '600 26px Manrope, sans-serif'
  ctx.fillText('Ottoman Empire', W / 2, H - 52)
  // recording progress line
  ctx.fillStyle = '#e3bf6a'
  ctx.fillRect(0, H - 6, W * played, 6)
}

/** Record `ms` of the palace as a vertical clip. Resolves with the clip, or null if this browser can't. */
export async function recordClip(kind: Clip['kind'], ms: number): Promise<Clip | null> {
  const src = source()
  if (!src || !canRecord() || useCourt.getState().recording) return null
  const S = useCourt.getState
  const out = document.createElement('canvas')
  out.width = W
  out.height = H
  const ctx = out.getContext('2d')!
  S().set({ recording: { kind, until: Date.now() + ms } })
  void letters()
  const audio = S().muted ? null : await sound.recordStream()
  const video = out.captureStream(30)
  const tracks = [...video.getVideoTracks(), ...(audio?.getAudioTracks() ?? [])]
  const stream = new MediaStream(tracks)
  const mime = MIMES.find((m) => MediaRecorder.isTypeSupported(m)) ?? ''
  let rec: MediaRecorder
  try {
    rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: 8_000_000 })
  } catch (e) {
    console.warn('Recording is not available here.', e)
    S().set({ recording: null })
    return null
  }
  const chunks: Blob[] = []
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  const start = performance.now()
  // the canvas can only be read right after it was drawn: the browser takes the picture away with the next one
  const stop = addAfterEffect(() => drawFrame(ctx, src, kind, Math.min(1, (performance.now() - start) / ms)))
  rec.start(250)
  await new Promise((r) => setTimeout(r, ms))
  const done = new Promise<void>((r) => (rec.onstop = () => r()))
  rec.stop()
  await done
  stop()
  video.getTracks().forEach((t) => t.stop())
  const type = rec.mimeType || mime || 'video/webm'
  const blob = new Blob(chunks, { type })
  const ext = type.includes('mp4') ? 'mp4' : 'webm'
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')
  const clip: Clip = { url: URL.createObjectURL(blob), mime: type, kind, name: `ottoman-${kind}-${stamp}.${ext}` }
  const prev = S().clip
  if (prev) URL.revokeObjectURL(prev.url)
  S().set({ recording: null, clip })
  return clip
}

/** the words that go with it; from the web page also where it is */
const signed = (text: string) => (address() ? `${text} https://${address()}` : text)

/** Share a file with the phone's share sheet, or download it. */
export async function shareOrDownload(url: string, name: string, mime: string, text: string) {
  try {
    const blob = await (await fetch(url)).blob()
    const file = new File([blob], name, { type: mime })
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text: signed(text) })
      return 'shared'
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return 'cancelled'
  }
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  return 'downloaded'
}

export function tweet(text: string) {
  window.open(`https://x.com/intent/post?text=${encodeURIComponent(signed(text))}`, '_blank', 'noopener')
}
