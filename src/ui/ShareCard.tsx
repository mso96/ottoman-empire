import { useEffect, useState } from 'react'
import { t } from '../lang'
import { useCourt } from '../store'
import { AGENT_BY_ID } from '../data/agents'
import { fermanCard } from '../share'
import { shareOrDownload, tweet } from '../record'
import { Icon } from './icons'

/** After sealing: the ferman as a picture to share. */
export function ShareCard() {
  const sealed = useCourt((s) => s.sealed)
  const set = useCourt((s) => s.set)
  const [url, setUrl] = useState<string | null>(null)
  const [note, setNote] = useState('')
  useEffect(() => {
    if (!sealed) return
    let made: string | null = null
    void fermanCard(sealed).then(({ url }) => {
      made = url
      setUrl(url)
    })
    setNote('')
    return () => {
      if (made) URL.revokeObjectURL(made)
      setUrl(null)
    }
  }, [sealed])
  if (!sealed) return null
  const a = AGENT_BY_ID[sealed.to]
  const text = t(`Sultan’ın fermanıdır, ${a?.to}: “${sealed.text}” 📜`, `By decree of the Sultan, to ${a?.to}: “${sealed.text}” 📜`)
  const close = () => set({ sealed: null })
  return (
    <div className="scrim scrim--soft" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="sharecard gold" role="dialog" aria-label={t('Fermanı paylaş', 'Share the decree')}>
        <button className="x" onClick={close} aria-label={t('Kapat', 'Close')}>
          <Icon.close />
        </button>
        <p className="eyebrow">{t('Ferman mühürlendi', 'Decree sealed')}</p>
        <div className="sharecard__img">{url ? <img src={url} alt={t(`Ferman, ${a?.to}: ${sealed.text}`, `Decree to ${a?.to}: ${sealed.text}`)} /> : <span className="spinner" />}</div>
        <div className="sharecard__row">
          <button
            className="gbtn gbtn--main"
            disabled={!url}
            onClick={async () => url && setNote((await shareOrDownload(url, `ferman-${sealed.id}.png`, 'image/png', text)) === 'downloaded' ? t('İndirilenlere kaydedildi.', 'Saved to your downloads.') : '')}
          >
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
      </div>
    </div>
  )
}
