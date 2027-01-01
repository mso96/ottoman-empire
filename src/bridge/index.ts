import { HttpCourt } from './httpCourt'
import { MockCourt } from './mockCourt'
import { COURT_API } from '../env'
import { GitHubCourt } from './githubCourt'
import type { Realm } from '../realm'
import type { CourtBridge } from './types'

// `npm run dev` sets VITE_COURT_API=/court when Orca is on this computer (server/orcaCourt.mjs).
// Set it yourself in .env.local for another server; add ?mock to the address for the made-up court.
const api = COURT_API

export let court: CourtBridge = api ? new HttpCourt(api.replace(/\/$/, '')) : new MockCourt()
/** On the web page: the court of a GitHub page takes over, or the made-up one again. Whoever imports `court` has the new one. */
export const seat = (realm: Realm | null) => void (court = realm ? new GitHubCourt(realm) : new MockCourt())
export type { CourtBridge }
