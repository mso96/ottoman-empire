import { useEffect, useRef } from 'react'
import { useCourt } from '../store'
import { AGENT_BY_ID } from '../data/agents'

const STATUS: Record<string, string> = { idle: 'At ease', working: 'Working', waiting: 'Awaits your word', done: 'Has finished' }

/** A small gold-edged label that follows the pointer over a courtier. */
export function HoverLabel() {
  const id = useCourt((s) => s.hoverId)
  const snap = useCourt((s) => (s.hoverId ? s.agents[s.hoverId] : undefined))
  const news = useCourt((s) => (s.hoverId ? s.news.includes(s.hoverId) : false))
  const hidden = useCourt((s) => s.letterbox || !!s.audienceId)
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (el.current) el.current.style.transform = `translate(${e.clientX + 18}px, ${e.clientY + 14}px)`
    }
    window.addEventListener('pointermove', move)
    return () => window.removeEventListener('pointermove', move)
  }, [])
  const a = id ? AGENT_BY_ID[id] : null
  return (
    <div ref={el} className={`hover ${a && !hidden ? 'hover--on' : ''}`} aria-hidden>
      {a && (
        <>
          <b>{a.title}</b>
          <small>
            {snap?.real?.name ?? `${a.epithet} · ${a.role}`}
          </small>
          <em className={`st st--${snap?.status ?? 'idle'}`}>{news ? 'Has news for you' : `${STATUS[snap?.status ?? 'idle']}${snap?.note ? ` · ${snap.note}` : ''}`}</em>
          <i>Click to summon</i>
        </>
      )}
    </div>
  )
}
