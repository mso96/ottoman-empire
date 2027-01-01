import { t } from '../lang'
import { useCourt } from '../store'
import { AGENT_BY_ID } from '../data/agents'
import { acceptIdea, rejectIdea } from '../controller'
import { Icon } from './icons'

/** The Kâtip leans in with an idea. */
export function KatipWhisper() {
  const idea = useCourt((s) => s.idea)
  const hidden = useCourt((s) => s.letterbox || s.fermanOpen || !!s.order || !!s.petition)
  const set = useCourt((s) => s.set)
  if (!idea || hidden) return null
  const to = AGENT_BY_ID[idea.suggestedFor]
  return (
    <aside className="whisper gold" aria-label={t('Kâtip’in fikri', 'The Scribe’s idea')}>
      <p className="eyebrow">{t('Kâtip fısıldıyor', 'The Scribe whispers')}</p>
      <p className="whisper__text">{idea.text}</p>
      <small>
        {idea.why} {to && t(`${to.title} yapsın.`, `For ${to.to}.`)}
      </small>
      <div className="whisper__row">
        <button className="gbtn gbtn--main" onClick={() => void acceptIdea(idea)}>
          {t('Ferman olsun', 'So be it')}
        </button>
        <button className="gbtn gbtn--danger" onClick={() => void rejectIdea(idea)}>
          <Icon.axe /> {t('Cellat’a ver', 'To the Executioner')}
        </button>
        <button className="gbtn gbtn--quiet" onClick={() => set({ idea: null })}>
          {t('Sonra', 'Later')}
        </button>
      </div>
    </aside>
  )
}
