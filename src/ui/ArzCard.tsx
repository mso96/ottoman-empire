import { useEffect, useState } from 'react'
import { useCourt } from '../store'
import { AGENTS } from '../data/agents'
import { answer, cancelOrder, carryOut, spare, editOrder, later, nameOf, propose, sendAnswer, sendOrder } from '../command'
import type { Petition } from '../types'
import { Crest } from './Crest'

/** The paper before the Sultan: a petition to answer, or an order read back before it is sent. */
export function ArzCard() {
  const petition = useCourt((s) => s.petition)
  const order = useCourt((s) => s.order)
  const sentence = useCourt((s) => s.sentence)
  const hidden = useCourt((s) => s.letterbox || s.fermanOpen)
  const open = !!(petition || order || sentence) && !hidden
  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || useCourt.getState().ear === 'open') return
      if (useCourt.getState().sentence) void spare()
      else if (useCourt.getState().order) void cancelOrder()
      else later()
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [open])
  if (hidden) return null
  if (sentence) return <SentencePaper />
  if (order) return <OrderPaper />
  return petition ? <PetitionPaper key={petition.id} p={petition} /> : null
}

function PetitionPaper({ p }: { p: Petition }) {
  const [text, setText] = useState('')
  return (
    <aside className="arz" aria-label={`Petition from the ${nameOf(p.agentId)}`}>
      <header>
        <Crest id={p.agentId} size={34} />
        <div>
          <b>Arz</b>
          <small>
            <span lang="tr">{nameOf(p.agentId)}</span> · {p.from}
          </small>
        </div>
      </header>
      {p.context && <p className="arz__context">{p.context}</p>}
      <p className="arz__text">{p.text}</p>
      {p.yesNo && (
        <div className="arz__row">
          <button className="gbtn gbtn--wax" onClick={() => void answer('yes')}>
            Olur
          </button>
          <button className="gbtn gbtn--ink" onClick={() => void answer('no')}>
            Olmaz
          </button>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void sendAnswer(p, text.trim())
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={p.yesNo ? 'Or answer in your own words' : 'Answer in your own words'} aria-label="Your answer" />
        <button className="gbtn gbtn--ink" disabled={!text.trim()}>
          Send
        </button>
      </form>
      <button className="arz__later" onClick={later}>
        Later
      </button>
    </aside>
  )
}

function OrderPaper() {
  const order = useCourt((s) => s.order)!
  const agents = useCourt((s) => s.agents)
  return (
    <aside className="arz" aria-label="Your order, not sent yet">
      <header>
        {order.to && <Crest id={order.to} size={34} />}
        <div>
          <b>{order.answers ? 'Your answer' : 'Your order'}</b>
          <small>{order.to ? <>To: <span lang="tr">{nameOf(order.to)}</span>. Not sent yet.</> : 'To whom?'}</small>
        </div>
      </header>
      <textarea value={order.text} onChange={(e) => editOrder(e.target.value)} rows={Math.min(8, 2 + Math.floor(order.text.length / 38))} aria-label="The order" />
      {!order.to && (
        <div className="arz__row">
          {AGENTS.filter((a) => a.id !== 'sadrazam' && agents[a.id]?.real !== null).map((a) => (
            <button key={a.id} className="gbtn gbtn--ink" lang="tr" onClick={() => void propose(a.id, order.text)}>
              {a.title}
            </button>
          ))}
        </div>
      )}
      <div className="arz__row">
        {order.to && (
          <button className="gbtn gbtn--wax" disabled={!order.text.trim()} onClick={() => void sendOrder()}>
            Send it
          </button>
        )}
        <button className="gbtn gbtn--ink" onClick={() => void cancelOrder()}>
          {order.answers ? 'Back' : 'Never mind'}
        </button>
      </div>
    </aside>
  )
}

function SentencePaper() {
  const { act, on } = useCourt((s) => s.sentence)!
  return (
    <aside className="arz" aria-label="The Cellat asks for your word">
      <header>
        <Crest id="cellat" size={34} />
        <div>
          <b>{act === 'stop' ? 'Stop the work?' : 'Off with the head?'}</b>
          <small>Nothing has happened yet.</small>
        </div>
      </header>
      {on.map((a) => (
        <p key={a.sessionId} className="arz__head">
          <b>{a.name}</b>
          {a.title !== a.workspace && <small>{a.title}</small>}
        </p>
      ))}
      <p className="arz__fine">
        {act === 'stop'
          ? 'It is told to drop what it is doing now. Its files and its chat stay.'
          : 'It leaves the palace. If it is working, it is told to stop. Its files and its chat are kept, and you can pardon it.'}
      </p>
      <div className="arz__row">
        <button className="gbtn gbtn--wax" lang="tr" onClick={() => void carryOut()}>
          Kellesini al
        </button>
        <button className="gbtn gbtn--ink" lang="tr" onClick={() => void spare()}>
          Bağışla
        </button>
      </div>
    </aside>
  )
}
