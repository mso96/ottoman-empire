// Where the palace finds its agents and its voices. The packaged palace (bin/ottoman.mjs) says so in the page itself,
// `npm run dev` through Vite, and ?mock asks for the made-up court.
interface Palace {
  court: string
  voice: string | null
  source: string
  /** the first-run questions were answered */
  ready: boolean
}
const packaged = (window as { __OTTOMAN?: Palace }).__OTTOMAN
export const palace = packaged ?? null
/** the palace on a web page, for anyone to try: a made-up court, no server, no keys (npm run demo) */
export const DEMO = !!import.meta.env.VITE_DEMO
/** the web page's own address, for the pictures and clips people share from it */
export const ADDRESS = DEMO ? location.host : ''
/** fingers instead of a mouse */
export const touch = matchMedia('(pointer: coarse)').matches
export const mock = DEMO || new URLSearchParams(location.search).has('mock')
export const COURT_API: string | undefined = mock ? undefined : (packaged?.court ?? import.meta.env.VITE_COURT_API)
export const VOICE_API: string | undefined = DEMO ? undefined : packaged ? (packaged.voice ?? undefined) : import.meta.env.VITE_VOICE_API
/** what the agents run in, as the Sultan knows it */
export const SOURCE = packaged?.source ?? 'Orca'

const saved = () => {
  try {
    return localStorage.getItem('saray.quality')
  } catch {
    return null
  }
}
const asked = new URLSearchParams(location.search).get('quality') ?? saved()
export const startQuality: 'high' | 'low' = asked === 'high' || asked === 'low' ? asked : (navigator.hardwareConcurrency ?? 8) <= 4 || (DEMO && touch) ? 'low' : 'high'

/** Where a model or picture lies. On the web page they are packed, and phones get lighter ones (tools/slim.mjs --site). */
export const asset = (url: string) => (DEMO && import.meta.env.PROD ? (startQuality === 'low' ? '/lite' : '') + url.replace(/\.(jpg|png)$/, '.webp') : url)
