import { t } from '../lang'
import { useCourt } from '../store'
import { AGENT_BY_ID } from '../data/agents'

/** Cinematic subtitles, with letterbox bars during cutscenes. */
export function Captions() {
  const cap = useCourt((s) => s.caption)
  const letterbox = useCourt((s) => s.letterbox)
  const recording = useCourt((s) => s.recording)
  const who = cap ? (cap.agentId === 'sultan' ? t('Sultan', 'The Sultan') : AGENT_BY_ID[cap.agentId]?.title) : ''
  return (
    <>
      <div className={`bars ${letterbox ? 'bars--on' : ''}`} aria-hidden>
        <i />
        <i />
      </div>
      {recording && (
        <div className="rec" role="status">
          <span /> {t('Dikey video çekiliyor', 'Recording a vertical clip')}
        </div>
      )}
      <div className={`caption ${cap ? 'caption--on' : ''} ${cap?.agentId === 'sultan' ? 'caption--sultan' : ''}`} aria-live="polite">
        {cap && (
          <>
            <b>{who}</b>
            <p key={cap.text}>{cap.text}</p>
            {cap.fact && <small key={cap.fact}>{cap.fact}</small>}
          </>
        )}
      </div>
    </>
  )
}
