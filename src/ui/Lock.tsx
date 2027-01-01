import { useProgress } from '@react-three/drei'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { t } from '../lang'
import { unlock } from '../lock'
import { useCourt } from '../store'
import { Crest } from './Crest'

const close = () => useCourt.setState({ knock: null })
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** The chamber is only fetched once its door is open: until nothing has been loading for a moment. */
async function furnished() {
  for (let i = 0, quiet = 0; i < 150 && quiet < 4; i++) {
    await sleep(100)
    quiet = useProgress.getState().active ? 0 : quiet + 1
  }
}

/** At the Cellat's door: nobody goes in without the password. */
export function Lock() {
  const go = useCourt((s) => s.knock)
  return go && <Guard go={go} />
}

function Guard({ go }: { go: () => void }) {
  const [word, setWord] = useState('')
  const [opening, setOpening] = useState(false)
  const [no, setNo] = useState('')
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      close()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [])

  const say = async (e: FormEvent) => {
    e.preventDefault()
    if (opening || !word.trim()) return field.current?.focus()
    setOpening(true)
    setNo('')
    const right = await unlock(word).catch(() => null)
    if (right) await furnished()
    // turned back meanwhile
    if (useCourt.getState().knock !== go) return
    if (right) {
      close()
      return go()
    }
    setOpening(false)
    setNo(right === false ? t('Yanlış şifre.', 'Wrong password.') : t('Kapı bu sayfada açılamıyor. Sarayı https ile ya da bu bilgisayarda açın.', 'The door cannot be opened from this page. Open the palace over https or on this computer.'))
    field.current?.select()
  }
  return (
    <div className="scrim">
      <form className="welcome gold lock" role="dialog" aria-label={t('Cellat’ın odası kilitli', 'The Executioner’s chamber is locked')} onSubmit={say}>
        <Crest id="cellat" size={54} />
        <h1>{t('Şifre, Hünkârım?', 'The password, my Sultan?')}</h1>
        <p>{t('Cellat’ın odasına herkes giremez.', 'Not everyone may enter the Executioner’s chamber.')}</p>
        <input ref={field} type="password" autoFocus autoComplete="off" spellCheck={false} aria-label={t('Şifre', 'Password')} placeholder={t('Şifre', 'Password')} value={word} readOnly={opening} onKeyDown={(e) => e.repeat && !word && e.preventDefault() /* the E of the door, still held down */} onChange={(e) => (setWord(e.target.value), setNo(''))} />
        <p role="alert">{no}</p>
        <div className="welcome__foot">
          <button className="gbtn gbtn--main" disabled={opening}>
            {opening ? t('Bir an…', 'One moment…') : t('Kapıyı aç', 'Open the door')}
          </button>
          <button type="button" className="gbtn" onClick={close}>
            {t('Geri dön', 'Turn back')}
          </button>
        </div>
      </form>
    </div>
  )
}
