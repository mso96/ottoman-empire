import { create } from 'zustand'

// The palace speaks one language at a time. The Sultan picks it on first entering and may change it under "…".
// Everything said and written here comes in both; only what the agents themselves wrote stays as it is.

export type Lang = 'tr' | 'en'
const KEY = 'saray.lang'
const page = typeof window !== 'undefined'
const known = (s?: string | null): Lang | null => (s === 'tr' || s === 'en' ? s : null)
const kept = () => {
  try {
    return known(localStorage.getItem(KEY))
  } catch {
    return null
  }
}
const q = new URLSearchParams(page ? location.search : '')
const picked = page ? (known(q.get('lang')) ?? kept()) : null
/** offered first */
export const guess: Lang = page && navigator.languages?.some((l) => l.startsWith('tr')) ? 'tr' : 'en'

/** `chosen`: the Sultan has said which one (?nohelp goes in without asking) */
export const useLang = create<{ lang: Lang; chosen: boolean }>(() => ({ lang: picked ?? guess, chosen: !!picked || q.has('nohelp') }))
export const lang = () => useLang.getState().lang

/** The same thing in the language of the palace. */
export const t = <T,>(tr: T, en: T): T => (lang() === 'tr' ? tr : en)
/** dates and numbers */
export const locale = () => t('tr-TR', 'en-GB')
/** "a, b and c" */
export const listed = (l: string[]) => l.join(', ').replace(/, ([^,]*)$/, t(' ve $1', ' and $1'))

const mark = () => page && document.documentElement.setAttribute('lang', lang())
mark()
export function setLang(lang: Lang) {
  useLang.setState({ lang, chosen: true })
  mark()
  try {
    if (page) localStorage.setItem(KEY, lang)
  } catch {
    /* private mode */
  }
}

/** Before something is painted (the papers on the wall, a decree's picture, a clip): ğ, ş and İ lie in font files of their own. */
export const letters = (text = '') =>
  Promise.all(
    ['600 40px "Cormorant Garamond"', '700 40px "Cormorant Garamond"', 'italic 500 40px "Cormorant Garamond"', '600 30px Manrope', '700 30px Manrope'].map((face) =>
      document.fonts?.load(face, `${text}AğşıİĞŞ`).catch(() => undefined),
    ),
  )
