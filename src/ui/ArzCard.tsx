import { useEffect, useState } from 'react'
import { t } from '../lang'
import { useCourt } from '../store'
import { AGENTS, AGENT_BY_ID } from '../data/agents'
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
    <aside className="arz" aria-label={t(`${nameOf(p.agentId)} arz ediyor`, `Petition from ${AGENT_BY_ID[p.agentId]?.to}`)}>
      <header>
        <Crest id={p.agentId} size={34} />
        <div>
          <b>{t('Arz', 'Petition')}</b>
          <small>
            {nameOf(p.agentId)} · {p.from}
          </small>
        </div>
      </header>
      {p.context && <p className="arz__context">{p.context}</p>}
      <p className="arz__text">{p.text}</p>
      {p.yesNo && (
        <div className="arz__row">
          <button className="gbtn gbtn--wax" onClick={() => void answer('yes')}>
            {t('Olur', 'Yes')}
          </button>
          <button className="gbtn gbtn--ink" onClick={() => void answer('no')}>
            {t('Olmaz', 'No')}
          </button>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void sendAnswer(p, text.trim())
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={p.yesNo ? t('Ya da kendi sözünüzle cevap verin', 'Or answer in your own words') : t('Kendi sözünüzle cevap verin', 'Answer in your own words')} aria-label={t('Cevabınız', 'Your answer')} />
        <button className="gbtn gbtn--ink" disabled={!text.trim()}>
          {t('Gönder', 'Send')}
        </button>
      </form>
      <footer>
        <button className="arz__later" onClick={later}>
          {t('Sonra', 'Later')}
        </button>
        {p.url && (
          <>
            <a className="arz__later" href={p.url} target="_blank" rel="noreferrer">
              {t('GitHub’da gör', 'See it on GitHub')}
            </a>
            <small>{t('Cevabınız GitHub’a yazılmaz.', 'Your answer is not written to GitHub.')}</small>
          </>
        )}
      </footer>
    </aside>
  )
}

function OrderPaper() {
  const order = useCourt((s) => s.order)!
  const agents = useCourt((s) => s.agents)
  return (
    <aside className="arz" aria-label={t('Emriniz, henüz gönderilmedi', 'Your order, not sent yet')}>
      <header>
        {order.to && <Crest id={order.to} size={34} />}
        <div>
          <b>{order.answers ? t('Cevabınız', 'Your answer') : t('Emriniz', 'Your order')}</b>
          <small>{order.to ? t(`${AGENT_BY_ID[order.to]?.to}. Henüz gönderilmedi.`, `To ${AGENT_BY_ID[order.to]?.to}. Not sent yet.`) : t('Kime?', 'To whom?')}</small>
        </div>
      </header>
      <textarea value={order.text} onChange={(e) => editOrder(e.target.value)} rows={Math.min(8, 2 + Math.floor(order.text.length / 38))} aria-label={t('Emir', 'The order')} />
      {!order.to && (
        <div className="arz__row">
          {AGENTS.filter((a) => a.id !== 'sadrazam' && agents[a.id]?.real !== null).map((a) => (
            <button key={a.id} className="gbtn gbtn--ink" onClick={() => void propose(a.id, order.text)}>
              {a.title}
            </button>
          ))}
        </div>
      )}
      <div className="arz__row">
        {order.to && (
          <button className="gbtn gbtn--wax" disabled={!order.text.trim()} onClick={() => void sendOrder()}>
            {t('Gönder', 'Send it')}
          </button>
        )}
        <button className="gbtn gbtn--ink" onClick={() => void cancelOrder()}>
          {order.answers ? t('Geri', 'Back') : t('Vazgeç', 'Never mind')}
        </button>
      </div>
    </aside>
  )
}

function SentencePaper() {
  const { act, on } = useCourt((s) => s.sentence)!
  const realm = useCourt((s) => !!s.realm)
  return (
    <aside className="arz" aria-label={t('Cellat sözünüzü bekliyor', 'The Executioner asks for your word')}>
      <header>
        <Crest id="cellat" size={34} />
        <div>
          <b>{act === 'stop' ? t('İş durdurulsun mu?', 'Stop the work?') : t('Kellesi gitsin mi?', 'Off with the head?')}</b>
          <small>{t('Henüz bir şey olmadı.', 'Nothing has happened yet.')}</small>
        </div>
      </header>
      {on.map((a) => (
        <p key={a.sessionId} className="arz__head">
          <b>{a.name}</b>
          {(a.since || a.title !== a.workspace) && <small>{a.since ?? a.title}</small>}
        </p>
      ))}
      <p className="arz__fine">
        {realm
          ? t('Yalnız bu saraydan gider, isterseniz affedersiniz. GitHub’da hiçbir şey değişmez.', 'It only leaves this palace, and you can pardon it. Nothing changes on GitHub.')
          : act === 'stop'
            ? t('Şu an yaptığı işi bırakması söylenir. Dosyaları ve sohbeti kalır.', 'It is told to drop what it is doing now. Its files and its chat stay.')
            : t('Saraydan gider. Çalışıyorsa durması söylenir. Dosyaları ve sohbeti kalır, isterseniz affedersiniz.', 'It leaves the palace. If it is working, it is told to stop. Its files and its chat are kept, and you can pardon it.')}
      </p>
      <div className="arz__row">
        <button className="gbtn gbtn--wax" onClick={() => void carryOut()}>
          {t('Kellesini al', 'Off with its head')}
        </button>
        <button className="gbtn gbtn--ink" onClick={() => void spare()}>
          {t('Bağışla', 'Spare it')}
        </button>
      </div>
    </aside>
  )
}
