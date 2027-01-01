import { useCourt } from '../store'
import { AGENT_BY_ID } from '../data/agents'
import { closeDivan, recordDivanRecap } from '../controller'
import { canRecord } from '../record'
import { Crest } from './Crest'

export function DivanSummary() {
  const divan = useCourt((s) => s.divan)
  const recording = useCourt((s) => s.recording)
  if (divan.phase === 'gathering')
    return (
      <div className="banner gold">
        <span className="drum" /> The council gathers…
      </div>
    )
  if (divan.phase !== 'summary' || !divan.summary) return null
  const s = divan.summary
  return (
    <div className="scrim scrim--soft">
      <div className="summary gold" role="dialog" aria-label="Divan summary">
        <p className="eyebrow">Divan-ı Hümayun · {new Date(s.heldAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
        <h2>The council has spoken</h2>
        <p className="summary__lede">{s.summary}</p>
        <div className="summary__cols">
          <div>
            <h4>What was said</h4>
            <ul className="said">
              {s.speeches.map((sp) => (
                <li key={sp.agentId}>
                  <Crest id={sp.agentId} size={26} />
                  <span>
                    <b>{AGENT_BY_ID[sp.agentId]?.title}:</b> {sp.line}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4>For your seal</h4>
            {!s.decisions.length && <p className="muted">Nothing waits for you.</p>}
            <ol className="decisions">
              {s.decisions.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ol>
          </div>
        </div>
        <div className="summary__foot">
          {canRecord() && (
            <button className="gbtn" disabled={!!recording} onClick={() => void recordDivanRecap()} title="A 30-second vertical video with subtitles">
              Record 30 s recap
            </button>
          )}
          <button className="gbtn gbtn--main" onClick={closeDivan}>
            Adjourn
          </button>
        </div>
      </div>
    </div>
  )
}
