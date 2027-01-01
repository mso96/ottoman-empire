import { useEffect } from 'react'
import { DEMO, touch } from '../env'
import { t } from '../lang'
import { useCourt } from '../store'
import { nextPetition } from '../command'
import { dismiss, holdDivan, openFerman, summon } from '../controller'
import { visitCellat } from '../walk'

const DEEDS = [
  { id: 'arz', text: () => t('Bir arza cevap verin', 'Answer a petition'), go: nextPetition },
  { id: 'ferman', text: () => t('Ferman mühürleyin', 'Seal a decree'), go: () => openFerman() },
  { id: 'divan', text: () => t('Divanı toplayın', 'Call the council'), go: () => void holdDivan() },
  { id: 'head', text: () => t('Cellat’a bir kelle verin', 'Give the Executioner a head'), go: () => (useCourt.getState().unlocked ? (dismiss(false), visitCellat()) : void summon('cellat')) },
] as const
type Deed = (typeof DEEDS)[number]['id']

/** On the web page: four things to do on your first day, then how to rule your own agents. */
export function Quest() {
  const done = useCourt((s) => s.deeds)
  const hidden = useCourt((s) => s.letterbox || s.showHelp || s.showOwn || !!s.knock || !s.ready || !!s.idea || s.fermanOpen || !!s.sealed || !!s.petition || s.divan.phase !== 'idle' || s.area === 'cellat' || (touch && (!!s.audienceId || s.walking)))
  useEffect(
    () =>
      useCourt.subscribe((s, p) => {
        const now: Deed[] = []
        if (s.petitions.length < p.petitions.length) now.push('arz')
        if (s.sealed && !p.sealed && !s.sealed.death) now.push('ferman')
        if (s.divan.phase === 'summary' && p.divan.phase !== 'summary') now.push('divan')
        if (p.execution && !s.execution) now.push('head')
        const fresh = now.filter((d) => !s.deeds.includes(d))
        if (fresh.length) s.set({ deeds: [...s.deeds, ...fresh] })
      }),
    [],
  )
  const next = DEEDS.find((d) => !done.includes(d.id))
  const all = done.length === DEEDS.length
  useEffect(() => {
    // let the last scene end before the curtain
    if (!all) return
    const t = setInterval(() => {
      const s = useCourt.getState()
      if (s.letterbox || s.sealed || s.clip || s.caption || s.divan.phase !== 'idle') return
      clearInterval(t)
      s.set({ showOwn: true })
    }, 1200)
    return () => clearInterval(t)
  }, [all])
  if (!DEMO || hidden || all) return null
  return (
    <section className="quest" aria-label={t('Sultan olarak ilk gününüz', 'Your first day as Sultan')}>
      <b>
        {t('İlk gününüz', 'Your first day')} <i>{done.length}/{DEEDS.length}</i>
      </b>
      <ol>
        {DEEDS.map((d) => (
          <li key={d.id} className={done.includes(d.id) ? 'quest--done' : d === next ? 'quest--next' : ''}>
            <button disabled={done.includes(d.id)} onClick={d.go}>
              {d.text()}
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}
