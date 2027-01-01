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
export const mock = new URLSearchParams(location.search).has('mock')
export const COURT_API: string | undefined = mock ? undefined : (packaged?.court ?? import.meta.env.VITE_COURT_API)
export const VOICE_API: string | undefined = packaged ? (packaged.voice ?? undefined) : import.meta.env.VITE_VOICE_API
/** what the agents run in, as the Sultan knows it */
export const SOURCE = packaged?.source ?? 'Orca'
