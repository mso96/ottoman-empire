import { createReadStream, existsSync } from 'node:fs'
import { extname, join } from 'node:path'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { announce } from './server/connect.mjs'
import { findOrca, orcaCourt } from './server/orcaCourt.mjs'
import { stamp } from './tools/stamp.mjs'
import { vizier } from './server/vizier.mjs'
import { courtVoice } from './server/voice.mjs'

/** With Orca on this computer, the dev server also serves the real court at /court. */
function orca(): Plugin {
  let cli = findOrca()
  let openai = ''
  return {
    name: 'saray-orca-court',
    apply: 'serve',
    config(_, { mode }) {
      // the web page has no agents to ask
      if (mode === 'demo') cli = null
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

/** The web page says what a shared link shows (the picture is demo/preview.jpg, put there by tools/slim.mjs). */
function preview(): Plugin {
  let site = ''
  let files = ''
  return {
    name: 'saray-preview',
    config(_, { mode }) {
      const env = loadEnv(mode, process.cwd(), 'VITE_')
      site = env.VITE_SITE ?? ''
      // the copies that lie elsewhere are good as long as they are copies
      const same = env.VITE_FILES && env.VITE_FILES_OF === stamp()
      if (env.VITE_FILES && !same) console.warn('The heavy files have changed since the last `npm run files`: the page sends its own.')
      files = same ? env.VITE_FILES : ''
      return { define: { 'import.meta.env.VITE_FILES': JSON.stringify(files) } }
    },
    // while working on it (vite --mode demo) its voices and pictures come straight from demo/
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const file = join('demo', decodeURIComponent(new URL(req.url ?? '/', 'http://here').pathname))
        if (site && extname(file) && existsSync(file)) createReadStream(file).pipe(res)
        else next()
      })
    },
    transformIndexHtml(html) {
      if (!site) return
      const description = 'Write your GitHub name: your projects fill an Ottoman palace, and you are the Sultan.'
      const says = { type: 'website', url: `${site}/`, title: 'Ottoman Empire', description, image: `${site}/preview.jpg`, 'image:width': '1200', 'image:height': '630' }
      return {
        html: html.replace(/(name="description" content=")[^"]*/, `$1${description}`),
        tags: [...(files ? [{ tag: 'link', attrs: { rel: 'preconnect', href: files, crossorigin: '' } }] : []), ...Object.entries(says).map(([k, content]) => ({ tag: 'meta', attrs: { property: `og:${k}`, content } })), { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' } }],
      }
    },
  }
}

export default defineConfig({
  plugins: [react(), orca(), voices(), preview()],
  server: { watch: { ignored: ['**/server/court.json', '**/server/.gold.json', '**/server/.live.json', '**/server/.voices/**', '**/dist/**', '**/dist-demo/**'] } },
  build: {
    chunkSizeWarningLimit: 2000,
  },
})
