import lock from './lock.json'
import { useCourt } from './store'

// The Cellat's chamber is not for everyone. The guard at its door asks for a password, once in each browser; whoever
// does not know it sees neither the room nor what happens at the block. Only the password's hash stands here
// (tools/lock.mjs makes it). It keeps visitors out, not somebody who changes the code.

const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

/** Is this the password? Then the door stays open in this browser. */
export async function unlock(word: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(word.trim().normalize('NFC')), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(lock.salt), iterations: lock.rounds }, key, 256)
  if (btoa(String.fromCharCode(...new Uint8Array(bits))) !== lock.hash) return false
  useCourt.setState({ unlocked: true })
  try {
    localStorage.setItem('saray.cellat', lock.hash)
  } catch {
    /* private mode: asked again next time */
  }
  return true
}
