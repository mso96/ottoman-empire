import { useCourt } from '../store'
import { setMuted } from '../controller'

export function Help() {
  const show = useCourt((s) => s.showHelp && !s.showSetup)
  const set = useCourt((s) => s.set)
  if (!show) return null
  const enter = (withSound: boolean) => {
    try {
      localStorage.setItem('saray.helpSeen', 'true')
    } catch {
      /* ignore */
    }
    setMuted(!withSound)
    set({ showHelp: false })
  }
  return (
    <div className="scrim">
      <div className="welcome gold" role="dialog" aria-label="Welcome">
        <p className="eyebrow">Hoş geldiniz, Hünkârım</p>
        <h1>The Divan awaits</h1>
        <p>You sit on the throne. Every agent of yours stands in this hall, ready to report.</p>
        <ul className="keys">
          <li>
            <kbd>Move the mouse</kbd> to look around, <kbd>Scroll</kbd> to lean in.
          </li>
          <li>
            <b>Stand up</b> to walk: <kbd>W A S D</kbd> to move, drag to look, <kbd>Shift</kbd> to hurry, <kbd>E</kbd> at a door.
          </li>
          <li>Click anyone to summon them before the throne for their report, or to speak with them.</li>
          <li>
            Press <kbd>M</kbd> and talk with them as you would with people. An order is only sent when you say <i>evet</i>.
          </li>
          <li>An agent waiting for your answer brings it as an <b>Arz</b>. Say or press <i>olur</i> or <i>olmaz</i>.</li>
          <li>When someone steps forward and bows, they have news.</li>
          <li>
            <b>Divan</b> opens the council. <b>Ferman</b> seals a decree you can share.
          </li>
          <li>The Kâtip whispers ideas: decree them, or hand them to the Cellat.</li>
          <li>
            <kbd>F</kbd> ferman · <kbd>V</kbd> divan · <kbd>Esc</kbd> dismiss
          </li>
        </ul>
        <div className="welcome__foot">
          <button className="gbtn gbtn--main" onClick={() => enter(true)}>
            Enter with sound
          </button>
          <button className="gbtn" onClick={() => enter(false)}>
            Enter quietly
          </button>
        </div>
      </div>
    </div>
  )
}
