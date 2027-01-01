import { useEffect, useRef, useState } from 'react'
import { AGENTS, AGENT_BY_ID } from '../data/agents'
import { useCourt } from '../store'
import { sealFerman } from '../controller'
import { sound } from '../audio/ambience'
import { WaxSeal } from './icons'
import { Crest } from './Crest'

type Stage = 'write' | 'stamp' | 'roll'

export function FermanModal() {
  const open = useCourt((s) => s.fermanOpen)
  const initialTo = useCourt((s) => s.fermanTo)
  const set = useCourt((s) => s.set)
  const agents = useCourt((s) => s.agents)
  // with a live court, only those with an agent behind them can take an order
  const takers = AGENTS.filter((a) => agents[a.id]?.real !== null)
  const [to, setTo] = useState<string>('sadrazam')
  const [text, setText] = useState('')
  const [stage, setStage] = useState<Stage>('write')
  const area = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (open) {
      setTo((takers.find((a) => a.id === (initialTo ?? 'sadrazam')) ?? takers[0] ?? AGENTS[0]).id)
      setText('')
      setStage('write')
      setTimeout(() => area.current?.focus(), 50)
    }
  }, [open, initialTo]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && stage === 'write' && set({ fermanOpen: false })
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [open, stage, set])

  if (!open) return null
  const target = AGENT_BY_ID[to]
  const real = agents[to]?.real

  const seal = () => {
    if (!text.trim() || !takers.length) return
    setStage('stamp')
    setTimeout(() => sound.seal(), 380)
    setTimeout(() => setStage('roll'), 1250)
    setTimeout(() => {
      set({ fermanOpen: false })
      void sealFerman(to, text.trim())
    }, 2050)
  }

  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && stage === 'write' && set({ fermanOpen: false })}>
      <div className={`ferman ferman--${stage}`} role="dialog" aria-label="Write a ferman">
        <div className="ferman__paper">
          <div className="ferman__crown">۞</div>
          <h2>Ferman</h2>
          <p className="ferman__lede">By order of the Sultan, to</p>
          <div className="ferman__to" role="radiogroup" aria-label="Recipient">
            {takers.map((a) => (
              <button key={a.id} role="radio" aria-checked={to === a.id} className={to === a.id ? 'on' : ''} onClick={() => setTo(a.id)} disabled={stage !== 'write'}>
                <Crest id={a.id} size={22} />
                {a.title}
              </button>
            ))}
          </div>
          <textarea
            ref={area}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`What shall the ${target.title} do?`}
            rows={4}
            disabled={stage !== 'write'}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) seal()
            }}
          />
          <div className="ferman__foot">
            <small>
              {real ? `Sealed and sent as your message to ${real.name}.` : `Sealed with wax and handed to the ${target.title}, ${target.role}.`}
            </small>
            <button className="gbtn gbtn--wax" onClick={seal} disabled={!text.trim() || !takers.length || stage !== 'write'}>
              Seal it
            </button>
          </div>
          <div className="ferman__seal">
            <WaxSeal size={110} />
          </div>
        </div>
      </div>
    </div>
  )
}
