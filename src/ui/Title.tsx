import { useProgress } from '@react-three/drei'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { setMuted } from '../controller'
import { sitDown, takeTheThrone } from '../entrance'
import { DEMO, touch } from '../env'
import { guess, letters, locale, setLang, t, useLang, type Lang } from '../lang'
import { empire } from '../phrases'
import { readName } from '../realm'
import { useCourt } from '../store'
import { clock, useHours } from './format'
import { Icon } from './icons'
import { install, REPO } from './Own'
import { mine, useName } from './useName'

const TONGUES: Record<Lang, { name: string; welcome: string }> = {
  tr: { name: 'Türkçe', welcome: 'Hoş geldiniz, Hünkârım' },
  en: { name: 'English', welcome: 'Welcome, my Sultan' },
}
const other = (l: Lang): Lang => (l === 'tr' ? 'en' : 'tr')
/** about as many files as the hall is made of: the count is not known before the first ones are open */
const FILES = 90

/** the GitHub name in the address, or the one that came in last */
const known = () => (DEMO ? (readName(location.pathname.slice(1)) ?? mine()) : '')

/** The start screen: the hall itself behind the name, one button to the throne. The language is asked once. */
export function Title() {
  const { lang, chosen } = useLang()
  const opening = useCourt((s) => s.opening)
  const built = useCourt((s) => s.built)
  const [called, setCalled] = useState(false)
  const [open, setOpen] = useState(false)
  const name = useName(known(), DEMO && !touch)
  const [gone, setGone] = useState(false)
  const [lettered, setLettered] = useState(false)
  const done = useLoaded(built)
  const in_ = opening === 'title'

  // the name waits for its own letters, but not for long
  useEffect(() => void Promise.race([letters(), new Promise((r) => setTimeout(r, 1500))]).then(() => setLettered(true)), [])
  useEffect(() => {
    if (open && built) takeTheThrone()
  }, [open, built])
  useEffect(() => {
    if (opening || !built) return
    const timer = setTimeout(() => setGone(true), 1200)
    return () => clearTimeout(timer)
  }, [opening, built])
  useEffect(() => {
    if (opening !== 'way') return
    const key = (e: KeyboardEvent) => e.repeat || sitDown()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [opening])
  if (gone && !opening) return null

  const enter = async (aloud: boolean, as?: string) => {
    // at once, in the click itself: after waiting for an answer the browser would not allow any sound
    setMuted(!aloud)
    setCalled(true)
    if (await name.open(as)) setOpen(true)
    else setCalled(false)
  }
  const whose = (in_ && chosen && name.login) || null
  return (
    <div className={`title ${built ? 'title--built' : ''} ${opening === 'way' ? 'title--way' : !in_ && built ? 'title--out' : ''}`} onClick={opening === 'way' ? sitDown : undefined}>
      <div className="title__still" />
      <div className="title__shade" />
      <div className={`title__in ${lettered ? '' : 'title__in--blank'}`}>
        <i className="tughra" aria-hidden />
        {whose ? (
          <h1 style={{ '--chars': empire(whose).length, '--word': Math.max(whose.length, 14) } as CSSProperties}>
            {/* too long for a phone: on a line of its own */}
            {whose} <span className={empire(whose).length > 14 ? 'low' : ''}>{empire(whose).slice(whose.length + 1)}</span>
          </h1>
        ) : (
          <h1>Ottoman Empire</h1>
        )}
        {in_ && !chosen && (
          <div className="tongues" role="group" aria-label="Türkçe / English">
            {[guess, other(guess)].map((l, i) => (
              <button key={l} lang={l} autoFocus={i === 0} onClick={() => setLang(l)}>
                <b>{TONGUES[l].name}</b>
                <small>{TONGUES[l].welcome}</small>
              </button>
            ))}
          </div>
        )}
        {in_ && chosen && (
          <form
            className="title__menu"
            key={lang}
            onSubmit={(e) => {
              e.preventDefault()
              if (!called) void enter(true)
            }}
          >
            <p>{DEMO ? t('GitHub sayfanız bir saray olsun. Sultan sizsiniz.', 'Your GitHub is the palace. You are the Sultan.') : t('Yapay zekâ ajanlarınızın saray simülasyonu. Sultan sizsiniz.', 'A palace simulation of your AI agents. You are the Sultan.')}</p>
            <div className="title__gate">
              {DEMO && name.field}
              <button className="title__go" autoFocus={!DEMO} disabled={called}>
                {name.asking && !name.empty ? t('Projeler okunuyor…', 'Reading the projects…') : called ? t('Kapılar açılıyor…', 'The gates are opening…') : t('Tahta çık', 'Take the throne')}
              </button>
            </div>
            {name.why && (
              <small role="alert">
                {name.why}
                <button type="button" onClick={() => void enter(true, '')}>
                  {t('Adsız gir', 'Go in without a name')}
                </button>
              </small>
            )}
            <div className="title__more">
              <button type="button" disabled={called} onClick={() => void enter(false)}>
                {t('Sessiz gir', 'Enter quietly')}
              </button>
              <button type="button" onClick={() => useCourt.setState({ showHelp: true })}>
                {t('Nasıl oynanır', 'How to play')}
              </button>
              <button type="button" lang={other(lang)} onClick={() => setLang(other(lang))}>
                {TONGUES[other(lang)].name}
              </button>
            </div>
          </form>
        )}
      </div>
      {/* that it can be had: in the corner, so that the throne stays the one loud button */}
      {in_ && chosen && (
        <div className="title__links">
          {DEMO && (
            <button className="gbtn" onClick={install}>
              <Icon.terminal /> {t('npx ile kurun', 'Install with npx')}
            </button>
          )}
          <a className="gbtn" href={REPO} target="_blank" rel="noreferrer">
            <Icon.github /> GitHub
          </a>
        </div>
      )}
      {opening !== 'way' && <p className="title__foot">{built ? <Outside named={!name.empty} /> : <Building done={done} words={chosen} />}</p>}
      <div className="title__bar" style={{ transform: `scaleX(${done})` }} />
      {opening === 'way' && <Arrival />}
    </div>
  )
}

/** 0..1, never backwards although new files keep turning up */
function useLoaded(built: boolean) {
  const { loaded, total } = useProgress()
  const most = useRef(0)
  most.current = built ? 1 : Math.max(most.current, Math.min(0.98, loaded / Math.max(total, FILES)))
  return most.current
}

function Building({ done, words }: { done: number; words: boolean }) {
  const now = [
    t('Kandiller yakılıyor', 'Lighting the lamps'),
    t('Halılar seriliyor', 'Rolling out the carpets'),
    t('Altınlar sayılıyor', 'Counting the gold'),
    t('Cellat baltasını biliyor', 'The Executioner sharpens his axe'),
    t('Divan toplanıyor', 'The council gathers'),
  ]
  const percent = `${Math.round(done * 100)}`
  return (
    <>
      {words && now[Math.min(now.length - 1, Math.floor(done * now.length))]} {t(`%${percent}`, `${percent}%`)}
    </>
  )
}

/** What goes on in there, before the Sultan goes in. */
function Outside({ named }: { named: boolean }) {
  const hours = useHours()
  const here = useHere()
  const asks = useCourt((s) => s.petitions.length)
  const { chosen } = useLang()
  if (!chosen) return null
  if (DEMO) return named ? t('Yalnız herkese açık sayfa okunur. GitHub’da hiçbir şey değişmez.', 'Only the public page is read. Nothing changes on GitHub.') : t('Ad yazmazsanız uydurma bir saray açılır.', 'Without a name, a made-up palace opens.')
  return [t('Topkapı Sarayı', 'Topkapı Palace'), clock(hours), here, asks ? t(`${asks} arz bekliyor`, asks === 1 ? '1 petition waits' : `${asks} petitions wait`) : ''].filter(Boolean).join(' · ')
}

/** Written over the way to the throne, like the start of a mission. */
function Arrival() {
  const hours = useHours()
  const here = useHere()
  const realm = useCourt((s) => s.realm)
  return (
    <>
      <div className="arrival">
        <b>{realm ? empire(realm.login) : t('Topkapı Sarayı', 'Topkapı Palace')}</b>
        <span>
          {new Date().toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })}, {clock(hours)}
        </span>
        <span>{here || t('Divan sizi bekliyor', 'The council awaits')}</span>
      </div>
      <small className="arrival__skip">{touch ? t('Geçmek için dokunun', 'Tap to skip') : t('Geçmek için tıklayın', 'Click to skip')}</small>
    </>
  )
}

function useHere() {
  const n = useCourt((s) => Object.values(s.agents).filter((a) => a.real).length)
  const works = useCourt((s) => s.realm?.repos.length)
  if (works) return t(`${works} proje huzurda`, works === 1 ? '1 project in attendance' : `${works} projects in attendance`)
  return n ? t(`${n} ajan huzurda`, n === 1 ? '1 agent in attendance' : `${n} agents in attendance`) : ''
}
