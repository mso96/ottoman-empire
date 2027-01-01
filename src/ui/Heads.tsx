import { useEffect } from 'react'
import { t } from '../lang'
import { useCourt } from '../store'
import { visitCellat } from '../walk'
import { condemn, loadSubjects, nameOf, pardon } from '../command'

const words = () => ({ working: t('Çalışıyor', 'Working'), waiting: t('Sizi bekliyor', 'Waits for you'), done: t('Bitti', 'Finished'), idle: t('Dinleniyor', 'At rest') })

/** The Cellat's list: every agent there is, with or without a courtier. */
export function Heads() {
  const list = useCourt((s) => s.subjects)
  const unlocked = useCourt((s) => s.unlocked)
  const realm = useCourt((s) => !!s.realm)
  useEffect(() => {
    void loadSubjects()
    const t = setInterval(() => void loadSubjects(), 6000)
    return () => clearInterval(t)
  }, [])
  const here = list.filter((a) => !a.away)
  const away = list.filter((a) => a.away)
  return (
    <div className="heads">
      {unlocked && (
        <button className="gbtn gbtn--main" onClick={visitCellat}>
          {t('Duvarına git', 'Go to his wall')}
        </button>
      )}
      {!list.length && <p className="muted">{realm ? t('Proje yok.', 'There are no projects.') : t('Açık ajan yok.', 'No agents are open.')}</p>}
      <ul>
        {here.map((a) => (
          <li key={a.sessionId}>
            <div>
              <b>{a.name}</b>
              <small>
                <i className={`dot dot--${a.status}`} />
                {a.since ?? words()[a.status]}
                {a.seat && ` · ${nameOf(a.seat)}`}
              </small>
              {a.title !== a.workspace && <small className="heads__title">{a.title}</small>}
            </div>
            {a.status === 'working' && (
              <button className="gbtn" onClick={() => void condemn('stop', [a])} aria-label={t(`Durdur: ${a.name}`, `Stop ${a.name}`)}>
                {t('Durdur', 'Stop')}
              </button>
            )}
            <button className="gbtn gbtn--danger" onClick={() => void condemn('remove', [a])} aria-label={t(`Kellesini al: ${a.name}`, `Remove ${a.name}`)}>
              {t('Kellesini al', 'Remove')}
            </button>
          </li>
        ))}
      </ul>
      {away.length > 0 && (
        <>
          <p className="muted">{t('Gönderilenler', 'Sent away')}</p>
          <ul>
            {away.map((a) => (
              <li key={a.sessionId}>
                <div>
                  <b>{a.name}</b>
                </div>
                <button className="gbtn" onClick={() => void pardon(a)} aria-label={t(`Affet: ${a.name}`, `Pardon ${a.name}`)}>
                  {t('Affet', 'Pardon')}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
