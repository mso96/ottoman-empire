import { asset } from './env'
import { useEffect, useState } from 'react'

// Character models are picked up automatically: drop /public/models/<id>.glb and reload.
// Missing files must not be mistaken for the dev server's index.html fallback.

const known = new Map<string, Promise<boolean>>()

export function modelExists(url: string) {
  let p = known.get(url)
  if (!p) {
    p = fetch(url, { method: 'HEAD' })
      .then((r) => r.ok && !(r.headers.get('content-type') ?? '').includes('text/html'))
      .catch(() => false)
    known.set(url, p)
  }
  return p
}

export function useModelUrl(url: string | undefined) {
  const [ok, setOk] = useState<boolean | null>(null)
  useEffect(() => {
    if (!url) return setOk(false)
    let alive = true
    void modelExists(url).then((v) => alive && setOk(v))
    return () => {
      alive = false
    }
  }, [url])
  return ok
}

export const modelUrl = (id: string, override?: string) => asset(override ?? `/models/${id}.glb`)
