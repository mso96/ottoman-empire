// The password of the Cellat's chamber:
//   node tools/lock.mjs <password>
// Only its hash is written down (src/lock.json). Browsers that were let in with the old one are asked again.
import { pbkdf2Sync, randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'

const word = process.argv.slice(2).join(' ').trim().normalize('NFC')
if (!word) {
  console.error('node tools/lock.mjs <password>')
  process.exit(1)
}
const rounds = 600_000
const salt = randomBytes(16)
const hash = pbkdf2Sync(word, salt, rounds, 32, 'sha256')
writeFileSync(new URL('../src/lock.json', import.meta.url), JSON.stringify({ salt: salt.toString('base64'), rounds, hash: hash.toString('base64') }) + '\n')
console.log('src/lock.json')
