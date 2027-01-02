import { useEffect, useRef, useState } from 'react'
import { useCourt } from '../store'
import { palace } from '../env'
import { lang, locale, setLang, t } from '../lang'
import { empire } from '../phrases'
import { visitCellat } from '../walk'
import { closeDivan, disperse, holdDivan, openFerman, reassemble, setMood, setMuted, setVoice } from '../controller'
import { DEMO } from '../env'
import { nextPetition, showGold } from '../command'
import { clock, useHours } from './format'
import { mine } from './useName'
import { Icon } from './icons'
import { install, REPO } from './Own'
import type { Mood } from '../types'

const moods = (): Record<Mood, string> => ({ content: t('Huzurlu', 'Content'), festive: t('Şenlikli', 'Festive'), melancholy: t('Hüzünlü', 'Melancholy'), wrathful: t('Öfkeli', 'Wrathful') })

/** The hall is built anew for another picture quality; a fresh page does that without a black screen. */
function changeQuality(quality: 'high' | 'low') {
  useCourt.getState().set({ quality })
  const url = new URL(location.href)
  url.searchParams.delete('quality')
  location.replace(url)
}

/** Small gold-edged controls in the corners. They fade back when not in use. */
export function Hud() {
  const muted = useCourt((s) => s.muted)
  const voice = useCourt((s) => s.voice)
  const quality = useCourt((s) => s.quality)
  const mood = useCourt((s) => s.mood)
  const dispersed = useCourt((s) => s.dispersed)
  const phase = useCourt((s) => s.divan.phase)
  const waiting = useCourt((s) => (s.petition || s.order ? 0 : s.petitions.length))
  const gold = useCourt((s) => s.gold)
  const realm = useCourt((s) => s.realm)
  const cinematic = useCourt((s) => s.letterbox)
  const unlocked = useCourt((s) => s.unlocked)
  const set = useCourt((s) => s.set)
  const [open, setOpen] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  const pick = (f: () => void) => {
    setOpen(false)
    f()
  }
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !menu.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', away)
    window.addEventListener('keydown', away)
    return () => {
      window.removeEventListener('pointerdown', away)
      window.removeEventListener('keydown', away)
    }
  }, [open])
  const hours = useHours()
  const night = hours < 6 || hours > 19.5

  return (
    <div className={`hud ${cinematic ? 'hud--hidden' : ''}`}>
      <div className="hud__corner hud__corner--left">
        <div className="tugra">
          <b>{realm ? empire(realm.login) : 'Ottoman Empire'}</b>
          <small>
            {night ? <Icon.moon /> : <Icon.sun />} {clock(hours)}
          </small>
        </div>
        <button key={Math.floor(gold / 1e5)} className="gbtn hud__gold" onClick={() => void showGold()} title={`${gold.toLocaleString(locale())} ${realm ? t('altın: her commit için bir tane', 'gold: one for every commit') : t('altın: harcanan her token için bir tane', 'gold: one for every token spent')}`} aria-label={t(`Hazine: ${gold} altın`, `Treasury: ${gold} gold`)}>
          <Icon.coin /> {realm?.commits === null ? '…' : gold < 1000 ? gold : gold.toLocaleString(lang(), { notation: 'compact', minimumFractionDigits: 1, maximumFractionDigits: 1 })}
        </button>
      </div>
      <div className="hud__corner hud__corner--right">
        {waiting > 0 && phase === 'idle' && (
          <button className="gbtn gbtn--wax hud__arz" onClick={nextPetition} title={t('Cevabınızı bekleyen sorular', 'Questions waiting for your answer')}>
            {t('Arz', 'Petitions')} <b>{waiting}</b>
          </button>
        )}
        <button className="gbtn gbtn--main" onClick={() => openFerman()} title={t('Ferman yaz (F)', 'Write a decree (F)')}>
          <Icon.scroll /> {t('Ferman', 'Decree')}
        </button>
        <button className="gbtn gbtn--main" onClick={() => (phase === 'idle' ? void holdDivan() : closeDivan())} title={t('Divanı topla (V)', 'Call the council (V)')}>
          <Icon.council /> {phase === 'idle' ? t('Divan', 'Council') : t('Divanı bitir', 'End it')}
        </button>
        <button className="gbtn gbtn--icon" onClick={() => setMuted(!muted)} aria-label={muted ? t('Sesi aç', 'Turn sound on') : t('Sesi kapat', 'Mute')} title={muted ? t('Ses kapalı', 'Sound is off') : t('Ses açık', 'Sound is on')}>
          {muted ? <Icon.mute /> : <Icon.sound />}
        </button>
        <div className="menu" ref={menu}>
          <button className="gbtn gbtn--icon" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={t('Diğer', 'More')} title={t('Diğer', 'More')}>
            <Icon.more />
          </button>
          {open && (
            <div className="menu__list" role="menu">
              <button role="menuitem" onClick={() => pick(() => (dispersed ? reassemble() : disperse()))}>
                {dispersed ? t('Herkesi geri çağır', 'Call everyone back') : t('Herkesi dışarı gönder', 'Send everyone out')}
              </button>
              <button role="menuitem" onClick={() => pick(visitCellat)}>
                {t('Cellat’ın duvarı', 'The Executioner’s wall')} {!unlocked && <b>{t('Kilitli', 'Locked')}</b>}
              </button>
              <button role="menuitem" onClick={() => setMood()}>
                {t('Ruh hâli', 'Mood')} <b>{moods()[mood]}</b>
              </button>
              <button role="menuitemcheckbox" aria-checked={voice} onClick={() => setVoice(!voice)}>
                {t('Sesler', 'Voices')} <b>{voice ? t('Açık', 'On') : t('Yalnız yazı', 'Subtitles only')}</b>
              </button>
              <button role="menuitem" onClick={() => changeQuality(quality === 'high' ? 'low' : 'high')}>
                {t('Görüntü', 'Picture')} <b>{quality === 'high' ? t('En iyi', 'Best') : t('Hızlı', 'Fast')}</b>
              </button>
              <button role="menuitem" onClick={() => setLang(t('en', 'tr'))}>
                {t('Dil', 'Language')} <b>{t('Türkçe', 'English')}</b>
              </button>
              {DEMO && (
                <button role="menuitem" onClick={() => pick(() => set({ showOwn: true }))}>
                  {realm && realm.login.toLowerCase() === mine().toLowerCase() ? t('İmparatorluğunuzu gösterin', 'Show your empire') : t('Kendi imparatorluğunuz', 'Your own empire')}
                </button>
              )}
              {palace && (
                <button role="menuitem" onClick={() => pick(() => set({ showSetup: true }))}>
                  {t('Ajanlar ve anahtarlar', 'Agents and keys')}
                </button>
              )}
              <button role="menuitem" onClick={() => pick(() => set({ showHelp: true }))}>
                {t('Nasıl oynanır', 'How to play')}
              </button>
              {DEMO && (
                <button role="menuitem" onClick={() => pick(install)}>
                  {t('Bilgisayarınıza kurun', 'Install it')} <b>npx</b>
                </button>
              )}
              <a role="menuitem" href={REPO} target="_blank" rel="noreferrer" onClick={() => setOpen(false)}>
                GitHub <b>{t('Açık kaynak', 'Open source')}</b>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
