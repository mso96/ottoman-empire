import { useEffect, useRef } from 'react'
import { t } from '../lang'
import { useCourt } from '../store'
import { AGENT_BY_ID } from '../data/agents'

const status = (): Record<string, string> => ({ idle: t('Dinleniyor', 'At ease'), working: t('Çalışıyor', 'Working'), waiting: t('Sözünüzü bekliyor', 'Awaits your word'), done: t('İşini bitirdi', 'Has finished') })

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
            {snap?.real?.name ?? snap?.carries ?? a.role}
          </small>
          <em className={`st st--${snap?.status ?? 'idle'}`}>{news ? t('Size haberi var', 'Has news for you') : `${status()[snap?.status ?? 'idle']}${snap?.note && snap.note !== snap.carries ? ` · ${snap.note}` : ''}`}</em>
          <i>{t('Çağırmak için tıklayın', 'Click to summon')}</i>
        </>
      )}
    </div>
  )
}
