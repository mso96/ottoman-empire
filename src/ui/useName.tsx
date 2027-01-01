import { useState } from 'react'
import { crown } from '../controller'
import { t } from '../lang'
import { readName, type Why } from '../realm'

const reasons = (): Record<Why, string> => ({
  none: t('GitHub’da bu adda kimse yok.', 'Nobody on GitHub has this name.'),
  empty: t('Bu sayfada herkese açık proje yok.', 'There are no public projects on this page.'),
  busy: t('GitHub şu an cevap vermiyor. Birazdan yeniden deneyin.', 'GitHub is not answering right now. Try again in a little while.'),
})

const KEY = 'saray.github'
/** The name that was written here last: an empire of that name is their own, any other they were sent a link to. */
export const mine = () => {
  try {
    return localStorage.getItem(KEY) ?? ''
  } catch {
    return ''
  }
}

/** A GitHub name as it is written, and the palace it opens. */
export function useName(first = '', autoFocus = false) {
  const [name, setName] = useState(first)
  const [why, setWhy] = useState<Why | null>(null)
  const [asking, setAsking] = useState(false)
  const [typed, setTyped] = useState(false)
  /** true: the court is theirs (or the made-up one, when nothing is written) */
  const open = async (as = name) => {
    setName(as)
    setAsking(true)
    setWhy(null)
    try {
      await crown(as)
      const login = readName(as)
      try {
        if (typed && login) localStorage.setItem(KEY, login)
      } catch {
        /* private mode */
      }
      return true
    } catch (e) {
      const { message } = e as Error
      setWhy(message === 'none' || message === 'empty' ? message : 'busy')
      return false
    } finally {
      setAsking(false)
    }
  }
  const field = (
    <input
      className="name"
      value={name}
      onChange={(e) => (setName(e.target.value), setTyped(true), setWhy(null))}
      readOnly={asking}
      placeholder={t('GitHub adınız', 'Your GitHub name')}
      aria-label={t('GitHub adınız', 'Your GitHub name')}
      aria-invalid={!!why}
      autoFocus={autoFocus}
      autoCapitalize="none"
      autoCorrect="off"
      autoComplete="off"
      spellCheck={false}
      enterKeyHint="go"
      maxLength={120}
    />
  )
  return { login: readName(name), empty: !name.trim(), field, why: why && reasons()[why], asking, open }
}
