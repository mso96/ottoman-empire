import { useEffect, useRef, useState } from 'react'
import { useCourt } from '../store'
import { palace } from '../env'
import { visitCellat } from '../walk'
import { closeDivan, disperse, holdDivan, openFerman, reassemble, setMood, setMuted, setVoice } from '../controller'
import { nextPetition, showGold } from '../command'
import { env } from '../scene/env'
import { clock } from './format'
import { Icon } from './icons'
import type { Mood } from '../types'

const MOOD_LABEL: Record<Mood, string> = { content: 'Content', festive: 'Festive', melancholy: 'Melancholy', wrathful: 'Wrathful' }

const coins = new Intl.NumberFormat('en', { notation: 'compact', minimumFractionDigits: 1, maximumFractionDigits: 1 })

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
  const cinematic = useCourt((s) => s.letterbox)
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
  const [hours, setHours] = useState(env.hours)
  useEffect(() => {
    const t = setInterval(() => setHours(env.hours), 5000)
    return () => clearInterval(t)
  }, [])
  const night = hours < 6 || hours > 19.5

  return (
    <div className={`hud ${cinematic ? 'hud--hidden' : ''}`}>
      <div className="hud__corner hud__corner--left">
        <div className="tugra" title="Ottoman">
          <span>۞</span>
          <b>Ottoman</b>
          <small>
            {night ? <Icon.moon /> : <Icon.sun />} {clock(hours)}
          </small>
        </div>
        <button key={Math.floor(gold / 1e5)} className="gbtn hud__gold" onClick={() => void showGold()} title={`${gold.toLocaleString('en')} gold: one for every token spent`} aria-label={`Treasury: ${gold} gold`}>
          <Icon.coin /> {coins.format(gold)}
        </button>
      </div>
      <div className="hud__corner hud__corner--right">
        {waiting > 0 && phase === 'idle' && (
          <button className="gbtn gbtn--wax hud__arz" onClick={nextPetition} title="Questions waiting for your answer">
            Arz <b>{waiting}</b>
          </button>
        )}
        <button className="gbtn gbtn--main" onClick={() => openFerman()} title="Write a ferman (F)">
          <Icon.scroll /> Ferman
        </button>
        <button className="gbtn gbtn--main" onClick={() => (phase === 'idle' ? void holdDivan() : closeDivan())} title="Call the council (V)">
          <Icon.council /> {phase === 'idle' ? 'Divan' : 'End Divan'}
        </button>
        <button className="gbtn gbtn--icon" onClick={() => setMuted(!muted)} aria-label={muted ? 'Turn sound on' : 'Mute'} title={muted ? 'Sound is off' : 'Sound is on'}>
          {muted ? <Icon.mute /> : <Icon.sound />}
        </button>
        <div className="menu" ref={menu}>
          <button className="gbtn gbtn--icon" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="More" title="More">
            <Icon.more />
          </button>
          {open && (
            <div className="menu__list" role="menu">
              <button role="menuitem" onClick={() => pick(() => (dispersed ? reassemble() : disperse()))}>
                {dispersed ? 'Call everyone back' : 'Send everyone out'}
              </button>
              <button role="menuitem" onClick={() => pick(visitCellat)}>
                The Cellat's wall
              </button>
              <button role="menuitem" onClick={() => setMood()}>
                Mood <b>{MOOD_LABEL[mood]}</b>
              </button>
              <button role="menuitemcheckbox" aria-checked={voice} onClick={() => setVoice(!voice)}>
                Voices <b>{voice ? 'On' : 'Subtitles only'}</b>
              </button>
              <button role="menuitem" onClick={() => changeQuality(quality === 'high' ? 'low' : 'high')}>
                Picture <b>{quality === 'high' ? 'Best' : 'Fast'}</b>
              </button>
              {palace && (
                <button role="menuitem" onClick={() => pick(() => set({ showSetup: true }))}>
                  Agents and keys
                </button>
              )}
              <button role="menuitem" onClick={() => pick(() => set({ showHelp: true }))}>
                How it works
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
