import { locale, t } from '../lang'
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
        <span className="drum" /> {t('Divan toplanıyor…', 'The council gathers…')}
      </div>
    )
  if (divan.phase !== 'summary' || !divan.summary) return null
  const s = divan.summary
  return (
    <div className="scrim scrim--soft">
      <div className="summary gold" role="dialog" aria-label={t('Divan özeti', 'Council summary')}>
        <p className="eyebrow">{t('Divan-ı Hümayun', 'Imperial Council')} · {new Date(s.heldAt).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}</p>
        <h2>{t('Divan sözünü söyledi', 'The council has spoken')}</h2>
        <p className="summary__lede">{s.summary}</p>
        <div className="summary__cols">
          <div>
            <h4>{t('Söylenenler', 'What was said')}</h4>
            <ul className="said">
              {s.speeches.map((sp) => (
                <li key={sp.agentId}>
                  <Crest id={sp.agentId} size={26} />
                  <span>
                    <b>{AGENT_BY_ID[sp.agentId]?.title}:</b> {sp.fact ?? sp.line}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4>{t('Mührünüzü bekleyenler', 'For your seal')}</h4>
            {!s.decisions.length && <p className="muted">{t('Sizi bekleyen bir şey yok.', 'Nothing waits for you.')}</p>}
            <ol className="decisions">
              {s.decisions.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ol>
          </div>
        </div>
        <div className="summary__foot">
          {canRecord() && (
            <button className="gbtn" disabled={!!recording} onClick={() => void recordDivanRecap()} title={t('Altyazılı, 30 saniyelik dikey video', 'A 30-second vertical video with subtitles')}>
              {t('30 sn özet çek', 'Record 30 s recap')}
            </button>
          )}
          <button className="gbtn gbtn--main" onClick={closeDivan}>
            {t('Divanı kapat', 'Adjourn')}
          </button>
        </div>
      </div>
    </div>
  )
}
