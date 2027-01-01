import { useRef } from 'react'
import { touch } from '../env'
import { t } from '../lang'
import { useCourt } from '../store'
import { DOORS, player, sit, standUp, goThroughDoor } from '../walk'
import { Icon } from './icons'

/** Bottom centre: get up, sit back down, go through a door. */
export function WalkBar() {
  const walking = useCourt((s) => s.walking)
  const area = useCourt((s) => s.area)
  const door = useCourt((s) => s.door)
  const busy = useCourt((s) => s.letterbox || s.fermanOpen || s.showHelp || !!s.knock || !!s.caption || s.divan.phase !== 'idle')
  const clip = useCourt((s) => !!s.clip)
  const locked = useCourt((s) => s.door === 'cellat' && !s.unlocked)
  const label = DOORS.find((d) => d.area === area && d.to === door)?.label
  return (
    <>
    {walking && touch && !busy && !clip && <Stick />}
    <div className="walkbar">
      {walking && label && (
        <button className="gbtn gbtn--main" onClick={goThroughDoor}>
          {locked && <Icon.lock />}
          {label}
          {!touch && <kbd>E</kbd>}
        </button>
      )}
      {!busy && (
        <button className="gbtn" onClick={walking ? sit : standUp}>
          {walking ? t('Tahta otur', 'Take the throne') : t('Ayağa kalk', 'Stand up')}
        </button>
      )}
      {walking && !busy && <small>{area === 'cellat' ? wall() : touch ? t('Bakmak için sürükleyin', 'Drag to look') : t('Yürümek için WASD · bakmak için sürükleyin', 'WASD to walk · drag to look')}</small>}
    </div>
    </>
  )
}

const wall = () => t(`Duvardaki bir kâğıda ${touch ? 'dokunun' : 'tıklayın'}: kellesi gitsin${touch ? '' : ' · yürümek için WASD'}`, `${touch ? 'Tap' : 'Click'} a paper on the wall: off with its head${touch ? '' : ' · WASD to walk'}`)

/** For fingers: push it the way you want to go. */
function Stick() {
  const knob = useRef<HTMLSpanElement>(null)
  const to = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 2)
    let y = (e.clientY - r.top - r.height / 2) / (r.height / 2)
    const d = Math.hypot(x, y)
    if (d > 1) (x /= d), (y /= d)
    player.stick = { x, y: -y }
    if (knob.current) knob.current.style.transform = `translate(${x * 34}px, ${y * 34}px)`
  }
  const stop = () => {
    player.stick = { x: 0, y: 0 }
    if (knob.current) knob.current.style.transform = ''
  }
  return (
    <div
      className="stick"
      aria-hidden
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        to(e)
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && to(e)}
      onPointerUp={stop}
      onPointerCancel={stop}
    >
      <span ref={knob} />
    </div>
  )
}
