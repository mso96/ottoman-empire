import { useEffect, useState, type ReactNode } from 'react'
import { t } from '../lang'
import { useCourt } from '../store'
import { AGENT_BY_ID } from '../data/agents'
import { fermanCard } from '../share'
import { shareOrDownload, tweet } from '../record'
import { Icon } from './icons'

/** A picture made here, to show around. `text`: the words that go with it. */
export function Picture({ label, title, alt, file, text, draw, close, children }: { label: string; title: string; alt: string; file: string; text: string; draw: () => Promise<string>; close: () => void; children?: ReactNode }) {
  const [url, setUrl] = useState<string | null>(null)
  const [note, setNote] = useState('')
  useEffect(() => {
    let here = true
    const made = draw()
    void made.then((u) => here && setUrl(u))
    return () => {
      here = false
      void made.then(URL.revokeObjectURL)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const type = file.endsWith('.png') ? 'image/png' : 'image/jpeg'
  return (
    <div className="scrim scrim--soft" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="sharecard gold" role="dialog" aria-label={label}>
        <button className="x" onClick={close} aria-label={t('Kapat', 'Close')}>
          <Icon.close />
        </button>
        <p className="eyebrow">{title}</p>
        <div className="sharecard__img">{url ? <img src={url} alt={alt} /> : <span className="spinner" />}</div>
        <div className="sharecard__row">
          <button className="gbtn gbtn--main" disabled={!url} onClick={async () => url && setNote((await shareOrDownload(url, file, type, text)) === 'downloaded' ? t('İndirilenlere kaydedildi.', 'Saved to your downloads.') : '')}>
            {t('Resmi paylaş', 'Share picture')}
          </button>
          <button className="gbtn" onClick={() => tweet(text)}>
            {t('X’te paylaş', 'Post on X')}
          </button>
          <button className="gbtn gbtn--quiet" onClick={close}>
            {t('Tamam', 'Done')}
          </button>
        </div>
        {note && <small className="muted">{note}</small>}
        {children}
      </div>
    </div>
  )
}

/** After sealing: the ferman as a picture; after a head is off, its warrant. */
export function ShareCard() {
  const sealed = useCourt((s) => s.sealed)
  const set = useCourt((s) => s.set)
  if (!sealed) return null
  const a = AGENT_BY_ID[sealed.to]
  return (
    <Picture
      key={sealed.id}
      label={t('Fermanı paylaş', 'Share the decree')}
      title={sealed.death ? t('Kellesi gitti', 'Its head is off') : t('Ferman mühürlendi', 'Decree sealed')}
      alt={t(`Ferman, ${a?.to}: ${sealed.text}`, `Decree to ${a?.to}: ${sealed.text}`)}
      file={`ferman-${sealed.id}.png`}
      text={t(`Sultan’ın fermanıdır, ${a?.to}: “${sealed.text}” 📜`, `By decree of the Sultan, to ${a?.to}: “${sealed.text}” 📜`)}
      draw={() => fermanCard(sealed)}
      close={() => set({ sealed: null })}
    />
  )
}
