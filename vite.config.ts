import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { announce } from './server/connect.mjs'
import { findOrca, orcaCourt } from './server/orcaCourt.mjs'
import { vizier } from './server/vizier.mjs'
import { courtVoice } from './server/voice.mjs'

/** With Orca on this computer, the dev server also serves the real court at /court. */
function orca(): Plugin {
  const cli = findOrca()
  let openai = ''
  return {
    name: 'saray-orca-court',
    apply: 'serve',
    config(_, { mode }) {
      openai = loadEnv(mode, process.cwd(), 'OPENAI_').OPENAI_API_KEY ?? ''
      if (cli && !loadEnv(mode, process.cwd(), 'VITE_').VITE_COURT_API) return { define: { 'import.meta.env.VITE_COURT_API': JSON.stringify('/court') } }
    },
    configureServer(server) {
      server.httpServer?.once('listening', () => {
        const at = server.httpServer?.address()
        if (cli && at && typeof at === 'object') announce(at.port)
      })
      if (cli) server.middlewares.use(orcaCourt(cli, { ask: openai ? vizier(openai) : null }))
    },
  }
}

/** With an ElevenLabs key in .env.local, the dev server also speaks for the court at /voice. */
function voices(): Plugin {
  let key = ''
  return {
    name: 'saray-voices',
    apply: 'serve',
    config(_, { mode }) {
      key = loadEnv(mode, process.cwd(), 'ELEVENLABS_').ELEVENLABS_API_KEY ?? ''
      if (key) return { define: { 'import.meta.env.VITE_VOICE_API': JSON.stringify('/voice') } }
    },
    configureServer(server) {
      if (key) server.middlewares.use(courtVoice(key))
    },
  }
}

export default defineConfig({
  plugins: [react(), orca(), voices()],
  server: { watch: { ignored: ['**/server/court.json', '**/server/.gold.json', '**/server/.live.json', '**/server/.voices/**'] } },
  build: {
    chunkSizeWarningLimit: 2000,
  },
})
