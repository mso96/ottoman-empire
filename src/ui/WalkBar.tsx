import { useCourt } from '../store'
import { DOORS, sit, standUp, goThroughDoor } from '../walk'

/** Bottom centre: get up, sit back down, go through a door. */
export function WalkBar() {
  const walking = useCourt((s) => s.walking)
  const area = useCourt((s) => s.area)
  const door = useCourt((s) => s.door)
  const busy = useCourt((s) => s.letterbox || s.fermanOpen || s.showHelp || !!s.caption || s.divan.phase !== 'idle')
  const label = DOORS.find((d) => d.area === area && d.to === door)?.label
  return (
    <div className="walkbar">
      {walking && label && (
        <button className="gbtn gbtn--main" onClick={goThroughDoor}>
          Enter {label} <kbd>E</kbd>
        </button>
      )}
      {!busy && (
        <button className="gbtn" onClick={walking ? sit : standUp}>
          {walking ? 'Take the throne' : 'Stand up'}
        </button>
      )}
      {walking && !busy && <small>{area === 'cellat' ? 'Click a paper on the wall: off with its head · WASD to walk' : 'WASD to walk · drag to look'}</small>}
    </div>
  )
}
