import { useState } from 'react'
import { t } from '../lang'
import { useCourt } from '../store'
import { shareOrDownload } from '../record'
import { Icon } from './icons'

/** A finished vertical clip, ready for TikTok, Reels or X. */
export function ClipReady() {
  const clip = useCourt((s) => s.clip)
  const hidden = useCourt((s) => s.letterbox)
  const set = useCourt((s) => s.set)
  const [note, setNote] = useState('')
  if (!clip || hidden) return null
  const text = clip.kind === 'cellat' ? t('Kellesini alın! 🪓 Bir kötü fikir daha Cellat’la tanıştı.', 'Off with his head! 🪓 Another bad idea meets the Executioner.') : t('30 saniyede bugünün Divanı 🏛️', "Today's council in 30 seconds 🏛️")
  return (
    <aside className="clip gold" aria-label={t('Video hazır', 'Clip ready')}>
      <button className="x" onClick={() => set({ clip: null })} aria-label={t('Kapat', 'Close')}>
        <Icon.close />
      </button>
      <video src={clip.url} autoPlay muted loop playsInline />
      <div>
        <p className="eyebrow">{t('Video hazır', 'Clip ready')}</p>
        <small>{clip.kind === 'cellat' ? t('10 sn, dikey', '10 s, vertical') : t('Divan özeti, dikey', 'Council recap, vertical')} · {clip.name.split('.').pop()?.toUpperCase()}</small>
        <button
          className="gbtn gbtn--main"
          onClick={async () => setNote((await shareOrDownload(clip.url, clip.name, clip.mime, text)) === 'downloaded' ? t('Kaydedildi.', 'Saved.') : '')}
        >
          {t('Paylaş', 'Share')}
        </button>
        {note && <small className="muted">{note}</small>}
      </div>
    </aside>
  )
}
