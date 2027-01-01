import { useState } from 'react'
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
  const text = clip.kind === 'cellat' ? 'Kellesini alın! 🪓 Another bad idea meets the Cellat.' : "Today's Divan in 30 seconds 🏛️"
  return (
    <aside className="clip gold" aria-label="Clip ready">
      <button className="x" onClick={() => set({ clip: null })} aria-label="Close">
        <Icon.close />
      </button>
      <video src={clip.url} autoPlay muted loop playsInline />
      <div>
        <p className="eyebrow">Clip ready</p>
        <small>{clip.kind === 'cellat' ? '10 s, vertical' : 'Divan recap, vertical'} · {clip.name.split('.').pop()?.toUpperCase()}</small>
        <button
          className="gbtn gbtn--main"
          onClick={async () => setNote((await shareOrDownload(clip.url, clip.name, clip.mime, text)) === 'downloaded' ? 'Saved.' : '')}
        >
          Share
        </button>
        {note && <small className="muted">{note}</small>}
      </div>
    </aside>
  )
}
