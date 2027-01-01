import { useCourt } from '../store'
import { AGENTS } from '../data/agents'
import { tagEls } from '../tags'

/** Who stands there and which agent is behind them. */
export function NameTags() {
  const agents = useCourt((s) => s.agents)
  const hidden = useCourt((s) => s.letterbox || s.fermanOpen || s.showHelp || !s.ready)
  return (
    <div className={`tags ${hidden ? 'tags--hidden' : ''}`} aria-hidden>
      {AGENTS.map((a) => {
        const s = agents[a.id]
        return (
          <div key={a.id} className="tag" ref={(el) => void (el ? tagEls.set(a.id, el) : tagEls.delete(a.id))}>
            <b lang="tr">{a.title}</b>
            <small>
              <i className={`dot dot--${s?.status ?? 'idle'}`} />
              {s?.real?.name ?? (a.id === 'sadrazam' ? 'All agents' : s?.real === null ? 'No agent yet' : a.role)}
            </small>
          </div>
        )
      })}
    </div>
  )
}
