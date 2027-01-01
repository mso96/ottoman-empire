import { HttpCourt } from './httpCourt'
import { MockCourt } from './mockCourt'
import { COURT_API } from '../env'
import type { CourtBridge } from './types'

// `npm run dev` sets VITE_COURT_API=/court when Orca is on this computer (server/orcaCourt.mjs).
// Set it yourself in .env.local for another server; add ?mock to the address for the made-up court.
const api = COURT_API

export const court: CourtBridge = api ? new HttpCourt(api.replace(/\/$/, '')) : new MockCourt()
export type { CourtBridge }
