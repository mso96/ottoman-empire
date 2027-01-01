import { useEffect, useRef, useState } from 'react'
import { t } from '../lang'
import { useCourt } from '../store'
import { AGENT_BY_ID } from '../data/agents'
import { dismiss, execute, openFerman, sendChat } from '../controller'
import { condemn, loadSubjects, toTheCellat } from '../command'
import { speak } from './MicButton'
import { Heads } from './Heads'
import { canHear } from '../ears'
import { Crest } from './Crest'
import { Icon } from './icons'
import { ago } from './format'
import type { Report } from '../types'

/** The courtier standing before the throne: their report, or a conversation. */
export function AudienceCard() {
  const id = useCourt((s) => s.audienceId)
  const snap = useCourt((s) => (s.audienceId ? s.agents[s.audienceId] : undefined))
  const tab = useCourt((s) => s.audienceTab)
  const letterbox = useCourt((s) => s.letterbox)
  const paper = useCourt((s) => !!s.order || !!s.petition || !!s.sentence)
  const set = useCourt((s) => s.set)
  useEffect(() => {
    if (!id || paper) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !useCourt.getState().fermanOpen && useCourt.getState().ear !== 'open' && dismiss()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [id, paper])
  if (!id || !snap || letterbox || paper) return null
  const a = AGENT_BY_ID[id]
  return (
    <aside className="audience gold" aria-label={t(`${a.title} huzurda`, `Audience with ${a.to}`)}>
      <header>
        <Crest id={id} size={38} />
        <div>
          <h3>{a.title}</h3>
          <small>
            {snap.real || snap.carries ? <b className="real">{snap.real?.name ?? snap.carries}</b> : a.role}
          </small>
        </div>
        <button className="x" onClick={() => dismiss()} aria-label={t('Gönder', 'Dismiss')}>
          <Icon.close />
        </button>
      </header>
      <nav className="tabs">
        {id === 'cellat' && (
          <button className={tab === 'heads' ? 'on' : ''} onClick={() => set({ audienceTab: 'heads' })}>
            {snap.carries ? t('Projeler', 'Projects') : t('Ajanlar', 'Agents')}
          </button>
        )}
        <button className={tab === 'report' ? 'on' : ''} onClick={() => set({ audienceTab: 'report' })}>
          {t('Rapor', 'Report')}
        </button>
        <button className={tab === 'chat' ? 'on' : ''} onClick={() => set({ audienceTab: 'chat' })}>
          {t('Konuş', 'Speak')}
        </button>
      </nav>
      {tab === 'heads' && id === 'cellat' ? <Heads /> : tab !== 'chat' ? <ReportView r={snap.report} /> : <Chat id={id} />}
      <footer>
        {snap.real !== null && (
          <button className="gbtn gbtn--main" onClick={() => openFerman(id)}>
            <Icon.scroll /> {t('Ferman', 'Decree')}
          </button>
        )}
        {id !== 'cellat' && snap.status === 'waiting' && snap.real === undefined && (
          <button className="gbtn gbtn--danger" onClick={() => void execute(snap.note || a.duty)} title={t('Bunu Cellat’a verin', 'Hand this to the Executioner')}>
            <Icon.axe /> {t('Cellat’a ver', 'To the Executioner')}
          </button>
        )}
        {id !== 'cellat' && snap.real && (
          <button className="gbtn gbtn--danger" onClick={() => void hand(snap.real!.sessionId)} title={t('Bu ajanı durdurur; dinleniyorsa saraydan gönderir', 'Stop this agent, or send it away when it is at rest')}>
            <Icon.axe /> {t('Cellat’a ver', 'To the Executioner')}
          </button>
        )}
        <button className="gbtn" onClick={() => dismiss()}>
          {t('Çekilebilirsin', 'Dismiss')}
        </button>
      </footer>
    </aside>
  )
}

async function hand(sessionId: string) {
  await loadSubjects()
  const a = useCourt.getState().subjects.find((x) => x.sessionId === sessionId)
  if (a) await condemn(a.status === 'working' ? 'stop' : 'remove', [a])
}

function ReportView({ r }: { r: Report }) {
  return (
    <div className="report">
      <p className="report__title">
        {r.title} <small>{ago(r.updatedAt)}</small>
      </p>
      <p>{r.summary}</p>
      {r.metrics && (
        <div className="metrics">
          {r.metrics.map((m) => (
            <div key={m.label}>
              <small>{m.label}</small>
              <b>{m.value}</b>
              {m.delta && <em className={m.up ? 'up' : 'down'}>{m.delta}</em>}
            </div>
          ))}
        </div>
      )}
      <ul>
        {r.bullets.map((b) => (
          <li key={b}>{b}</li>
        ))}
      </ul>
    </div>
  )
}

function Chat({ id }: { id: string }) {
  const chat = useCourt((s) => s.agents[id]?.chat ?? [])
  const typing = useCourt((s) => s.typing[id])
  const [text, setText] = useState('')
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight })
  }, [chat.length, typing])
  const send = () => {
    const said = text.trim()
    // the Cellat takes heads by name; anything else goes to the agent he carries
    if (id === 'cellat' && said) void toTheCellat(said).then((his) => {
        if (!his) void sendChat(id, said)
      })
    else void sendChat(id, said)
    setText('')
  }
  return (
    <div className="chat">
      <div className="chat__list" ref={list}>
        {chat.length === 0 && <p className="muted">{t(`${AGENT_BY_ID[id].to} bir şey söyleyin.`, `Say something to ${AGENT_BY_ID[id].to}.`)}</p>}
        {chat.map((m) => (
          <p key={m.id} className={`msg msg--${m.from}`}>
            {m.text}
          </p>
        ))}
        {typing && <p className="msg msg--agent msg--typing">…</p>}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Buyurun, Hünkârım', 'Speak, my Sultan')} autoFocus />
        {canHear && (
          <button type="button" className="gbtn gbtn--icon" onClick={speak} aria-label={t('Sesli söyle', 'Speak aloud')} title={t('Sesli söyle (M)', 'Speak aloud (M)')}>
            <Icon.mic />
          </button>
        )}
        <button className="gbtn gbtn--icon" disabled={!text.trim()} aria-label={t('Gönder', 'Send')}>
          <Icon.send />
        </button>
      </form>
    </div>
  )
}
