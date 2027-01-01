import { useCourt } from '../store'
import { AGENT_BY_ID } from '../data/agents'
import { summon } from '../controller'

/** Small pills under the top edge: who has news. Clicking summons them. */
export function NewsFeed() {
  const feed = useCourt((s) => s.feed)
  const hidden = useCourt((s) => s.letterbox)
  const drop = useCourt((s) => s.dropNews)
  if (hidden || !feed.length) return null
  return (
    <div className="news">
      {feed.map((n) => (
        <button
          key={n.id}
          className={`newspill gold newspill--${n.kind}`}
          onClick={() => {
            drop(n.id)
            void summon(n.agentId)
          }}
        >
          <b>{n.kind === 'mention' ? 'On X' : AGENT_BY_ID[n.agentId]?.title}</b>
          <span>{n.title}</span>
        </button>
      ))}
    </div>
  )
}
