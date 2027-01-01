import { useEffect } from 'react'
import { useCourt } from '../store'
import { visitCellat } from '../walk'
import { condemn, loadSubjects, nameOf, pardon } from '../command'

const WORDS = { working: 'Working', waiting: 'Waits for you', done: 'Finished', idle: 'At rest' }

/** The Cellat's list: every agent there is, with or without a courtier. */
export function Heads() {
  const list = useCourt((s) => s.subjects)
  useEffect(() => {
    void loadSubjects()
    const t = setInterval(() => void loadSubjects(), 6000)
    return () => clearInterval(t)
  }, [])
  const here = list.filter((a) => !a.away)
  const away = list.filter((a) => a.away)
  return (
    <div className="heads">
      <button className="gbtn gbtn--main" onClick={visitCellat}>
        Go to his wall
      </button>
      {!list.length && <p className="muted">No agents are open.</p>}
      <ul>
        {here.map((a) => (
          <li key={a.sessionId}>
            <div>
              <b>{a.name}</b>
              <small>
                <i className={`dot dot--${a.status}`} />
                {WORDS[a.status]}
                {a.seat && <span lang="tr"> · {nameOf(a.seat)}</span>}
              </small>
              {a.title !== a.workspace && <small className="heads__title">{a.title}</small>}
            </div>
            {a.status === 'working' && (
              <button className="gbtn" onClick={() => void condemn('stop', [a])} aria-label={`Stop ${a.name}`}>
                Stop
              </button>
            )}
            <button className="gbtn gbtn--danger" onClick={() => void condemn('remove', [a])} aria-label={`Remove ${a.name}`}>
              Remove
            </button>
          </li>
        ))}
      </ul>
      {away.length > 0 && (
        <>
          <p className="muted">Sent away</p>
          <ul>
            {away.map((a) => (
              <li key={a.sessionId}>
                <div>
                  <b>{a.name}</b>
                </div>
                <button className="gbtn" onClick={() => void pardon(a)} aria-label={`Pardon ${a.name}`}>
                  Pardon
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
