import { useEffect, useRef } from 'react'
import { useCourt } from '../store'
import { toggleEar } from '../command'
import { canTalk, endTalk, toggleTalk } from '../live'
import { canHear, ear } from '../ears'
import { Icon } from './icons'

/** Talk with the court: press (or M) once and speak freely; press again to stop. */
export const speak = () => void (canTalk ? toggleTalk() : toggleEar())

export function MicButton() {
  const live = useCourt((s) => s.live)
  const ears = useCourt((s) => s.ear)
  const state = live === 'on' ? 'open' : live === 'opening' ? 'asking' : ears
  const hidden = useCourt((s) => s.letterbox || !s.ready || (s.live === 'off' && (s.fermanOpen || s.showHelp || s.showSetup)))
  const deciding = useCourt((s) => !!s.order || !!s.petition?.yesNo)
  const note = useCourt((s) => s.earNote)
  const set = useCourt((s) => s.set)
  const ring = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!canHear || hidden) return
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key.toLowerCase() === 'm' && !e.repeat) {
        e.preventDefault()
        speak()
      }
      if (e.key === 'Escape') endTalk()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [hidden])
  useEffect(() => {
    if (state !== 'open') return
    let raf = 0
    const draw = () => {
      if (ring.current) ring.current.style.transform = `scale(${1 + ear.level * 0.55})`
      raf = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [state])
  if (!canHear || hidden) return null
  return (
    <div className={`mic mic--${state}`}>
      {state === 'off' && note && (
        <div className="mic__note" role="alert">
          {note}
          <button onClick={() => set({ earNote: null })}>OK</button>
        </div>
      )}
      {state !== 'off' && <p aria-live="polite">{state === 'thinking' ? 'One moment…' : state === 'asking' ? live === 'opening' ? 'The court is listening in…' : 'Allow the microphone' : live === 'on' ? 'Speak freely' : deciding ? 'Say evet or hayır' : 'Speak, Hünkârım'}</p>}
      <button className="mic__button" onClick={speak} disabled={live === 'off' && (state === 'thinking' || state === 'asking')} aria-label={state === 'open' ? 'Stop talking' : 'Talk with the court'} title="Talk with the court (M)">
        <span ref={ring} />
        <Icon.mic />
      </button>
    </div>
  )
}
