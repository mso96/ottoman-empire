import { AGENT_BY_ID } from './data/agents'
import { ADDRESS } from './env'
import { lang, letters, locale, t } from './lang'
import { empire } from './phrases'
import { survey, type Realm } from './realm'
import { useCourt, type SealedFerman } from './store'

// Pictures to show around: a ferman (parchment, tuğra-like calligraphy, the decree, a wax seal), and on the web page
// the whole empire of a GitHub page.

/** What is written on them: where the palace stands, and on the web page also whose it is. */
export const address = () => {
  const { realm } = useCourt.getState()
  return ADDRESS && realm ? `${ADDRESS}/${realm.login}` : ADDRESS
}

const W = 1080
const H = 1350

function parchment(ctx: CanvasRenderingContext2D) {
  const g = ctx.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 900)
  g.addColorStop(0, '#f6e7c4')
  g.addColorStop(0.7, '#e9d3a2')
  g.addColorStop(1, '#c9a46a')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  // fibres and stains
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = `rgba(${110 + Math.random() * 60},${70 + Math.random() * 40},30,${Math.random() * 0.05})`
    ctx.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 3, 1)
  }
  for (let i = 0; i < 9; i++) {
    const x = Math.random() * W
    const y = Math.random() * H
    const s = ctx.createRadialGradient(x, y, 0, x, y, 60 + Math.random() * 140)
    s.addColorStop(0, 'rgba(140,90,40,.10)')
    s.addColorStop(1, 'rgba(140,90,40,0)')
    ctx.fillStyle = s
    ctx.fillRect(0, 0, W, H)
  }
}

function frame(ctx: CanvasRenderingContext2D) {
  ctx.strokeStyle = '#9b7a3c'
  ctx.lineWidth = 3
  ctx.strokeRect(54, 54, W - 108, H - 108)
  ctx.strokeStyle = '#1f5a5a'
  ctx.lineWidth = 10
  ctx.strokeRect(72, 72, W - 144, H - 144)
  ctx.strokeStyle = '#c9a04a'
  ctx.lineWidth = 2
  ctx.strokeRect(86, 86, W - 172, H - 172)
  // corner rosettes
  for (const [x, y] of [
    [86, 86],
    [W - 86, 86],
    [86, H - 86],
    [W - 86, H - 86],
  ]) {
    ctx.save()
    ctx.translate(x, y)
    ctx.fillStyle = '#c9a04a'
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4)
      ctx.beginPath()
      ctx.ellipse(0, 14, 5, 14, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
}

function seal(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.save()
  ctx.translate(x, y)
  // blob edge
  ctx.beginPath()
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2
    const rr = r * (1 + Math.sin(a * 7) * 0.035 + Math.sin(a * 3 + 1) * 0.04)
    ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr)
  }
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r * 1.1)
  g.addColorStop(0, '#c4302b')
  g.addColorStop(0.6, '#8e1a17')
  g.addColorStop(1, '#5a0d0b')
  ctx.fillStyle = g
  ctx.shadowColor = 'rgba(60,20,10,.5)'
  ctx.shadowBlur = 18
  ctx.shadowOffsetY = 6
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.strokeStyle = 'rgba(40,5,5,.45)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.74, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,190,170,.22)'
  ctx.font = `700 ${r * 0.62}px Amiri, serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('ص', 0, -r * 0.05)
  ctx.restore()
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const out: string[] = []
  let line = ''
  for (const w of text.split(/\s+/)) {
    const next = line ? `${line} ${w}` : w
    if (ctx.measureText(next).width > maxW && line) {
      out.push(line)
      line = w
    } else line = next
  }
  if (line) out.push(line)
  return out
}

const png = async (c: HTMLCanvasElement, type = 'image/png') => URL.createObjectURL(await new Promise<Blob>((r) => c.toBlob((b) => r(b!), type, 0.92)))

export async function fermanCard(f: SealedFerman): Promise<string> {
  const { realm } = useCourt.getState()
  const sultan = realm ? `Sultan ${realm.login}` : t('Sultan', 'The Sultan')
  await document.fonts?.load('700 120px Amiri').catch(() => undefined)
  await letters(f.text)
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')!
  parchment(ctx)
  frame(ctx)
  ctx.textAlign = 'center'
  // calligraphic heading in gold with a dark outline
  ctx.font = '700 150px Amiri, serif'
  ctx.lineWidth = 6
  ctx.strokeStyle = 'rgba(70,40,10,.55)'
  ctx.strokeText('فرمان', W / 2, 290)
  const gold = ctx.createLinearGradient(0, 160, 0, 300)
  gold.addColorStop(0, '#f3d27a')
  gold.addColorStop(0.5, '#b8862e')
  gold.addColorStop(1, '#e6bf5e')
  ctx.fillStyle = gold
  ctx.fillText('فرمان', W / 2, 290)
  ctx.fillStyle = '#5a3c18'
  ctx.font = 'italic 40px "Cormorant Garamond", serif'
  ctx.fillText(f.death ? t('İdam fermanıdır', 'A death warrant, by order of the Sultan') : t('Sultan’ın fermanıdır', 'By imperial decree of the Sultan'), W / 2, 370)
  const a = AGENT_BY_ID[f.to]
  ctx.font = '600 30px Manrope, sans-serif'
  ctx.fillStyle = '#1f5a5a'
  ctx.fillText(`${t('', 'to ')}${a?.to ?? f.to}${f.death ? '' : `, ${a?.role ?? ''}`}`.toLocaleUpperCase(lang()), W / 2, 440)
  // ornament line
  ctx.strokeStyle = '#b8862e'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(240, 480)
  ctx.lineTo(W - 240, 480)
  ctx.stroke()
  // the decree itself
  ctx.fillStyle = '#2b1a0a'
  let size = 64
  let lines: string[]
  do {
    ctx.font = `600 ${size}px "Cormorant Garamond", serif`
    lines = wrap(ctx, `“${f.text}”`, W - 260)
    size -= 4
  } while (lines.length * size * 1.25 > 470 && size > 30)
  const lh = (size + 4) * 1.25
  const y0 = 560 + (470 - lines.length * lh) / 2 + lh * 0.7
  lines.forEach((l, i) => ctx.fillText(l, W / 2, y0 + i * lh))
  // date and signature
  ctx.font = 'italic 34px "Cormorant Garamond", serif'
  ctx.fillStyle = '#5a3c18'
  const d = new Date(f.sealedAt)
  ctx.fillText(`${t('Mühür tarihi:', 'Sealed')} ${d.toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })} · ${sultan}`, W / 2, 1110)
  seal(ctx, W / 2, 1200, 74)
  ctx.font = '600 22px Manrope, sans-serif'
  ctx.fillStyle = 'rgba(70,45,20,.55)'
  ctx.textAlign = 'right'
  ctx.fillText('Ottoman Empire', W - 110, H - 104)
  // below the frame, clear of the seal
  ctx.textAlign = 'center'
  ctx.fillText(address(), W / 2, H - 20)
  return png(c)
}

/** What an empire is measured by; the heads taken here are missing from it. */
export function measures(realm: Realm) {
  const gone = useCourt.getState().subjects.filter((a) => a.away).map((a) => a.sessionId)
  const { works, asleep, stars } = survey(realm, new Set(gone))
  const all: [number | null, string, string][] = [
    [works.length, t('Proje', 'Projects'), t('proje', works.length === 1 ? 'project' : 'projects')],
    [stars, t('Yıldız', 'Stars'), t('yıldız', stars === 1 ? 'star' : 'stars')],
    [realm.commits, t('Altın', 'Gold'), t('altın', 'gold')],
    gone.length ? [gone.length, t('Kelle', 'Heads taken'), t('kelle', gone.length === 1 ? 'head' : 'heads')] : [asleep.length, t('Uykuda', 'Asleep'), t('uykuda', 'asleep')],
  ]
  return all.flatMap(([n, label, word]) => (n ? [{ n: n.toLocaleString(locale(), n < 1e5 ? {} : { notation: 'compact' }), label, word }] : []))
}
/** the words that go with the picture */
export const boast = (realm: Realm) =>
  `${empire(realm.login)}: ${measures(realm).map((m) => `${m.n} ${m.word}`).join(', ')} 👑 ${t('Sizinki nasıl?', 'What does yours look like?')}`

const loaded = (src: string) =>
  new Promise<HTMLImageElement | null>((done) => {
    const i = new Image()
    i.onload = () => done(i)
    i.onerror = () => done(null)
    i.src = src
  })

/** The empire as a picture: the court by lamplight, whose it is, and what it counts. */
export async function empireCard(realm: Realm): Promise<string> {
  const { login, since } = realm
  const [court] = await Promise.all([loaded('/court.jpg'), letters(login)])
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#1a0d05'
  ctx.fillRect(0, 0, W, H)
  if (court) ctx.drawImage(court, 0, 0, W, H)
  const shade = (from: number, to: number, dark: number) => {
    const g = ctx.createLinearGradient(0, from, 0, to)
    g.addColorStop(0, `rgba(10,4,1,${dark})`)
    g.addColorStop(1, 'rgba(10,4,1,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, Math.min(from, to), W, Math.abs(to - from))
  }
  shade(0, 560, 0.97)
  shade(H, 820, 0.96)
  ctx.textAlign = 'center'
  const line = (text: string, y: number, size: number, color: string, face = (px: number) => `600 ${px}px "Cormorant Garamond", serif`, wide = W - 120) => {
    ctx.font = face(size)
    ctx.font = face(Math.min(size, (size * wide) / ctx.measureText(text).width))
    ctx.fillStyle = color
    ctx.fillText(text, W / 2, y)
  }
  const sans = (px: number) => `600 ${px}px Manrope, sans-serif`
  ctx.shadowColor = 'rgba(0,0,0,.7)'
  ctx.shadowBlur = 26
  line(login, 176, 168, '#ffe9bd')
  line(empire(login).slice(login.length + 1), 276, 96, '#ffe9bd')
  line(t(`${since} yılından beri tahtta`, `On the throne since ${since}`), 340, 40, '#f0dfba', (px) => `italic 500 ${px}px "Cormorant Garamond", serif`)
  const all = measures(realm)
  all.forEach((m, i) => {
    const x = (W * (i + 0.5)) / all.length
    ctx.fillStyle = '#ffe9bd'
    ctx.font = `600 ${m.n.length > 5 ? 76 : 96}px "Cormorant Garamond", serif`
    ctx.fillText(m.n, x, 1156)
    ctx.fillStyle = '#e3bf6a'
    ctx.font = sans(27)
    ctx.fillText(m.label, x, 1214)
  })
  ctx.fillStyle = 'rgba(227,191,106,.55)'
  ctx.fillRect(90, 1252, W - 180, 1.5)
  line(address(), 1306, 30, 'rgba(247,236,212,.92)', sans)
  return png(c, 'image/jpeg')
}
