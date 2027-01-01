// What the web page's heavy files are made of, in one short word: another word, other files.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.name.startsWith('.') ? [] : e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]))

export function stamp() {
  const h = createHash('sha256')
  for (const f of [...files('public'), ...files('demo/voices'), 'tools/slim.mjs'].map((f) => f.replaceAll('\\', '/')).sort()) h.update(f).update(createHash('sha256').update(readFileSync(f)).digest())
  return h.digest('hex').slice(0, 16)
}
