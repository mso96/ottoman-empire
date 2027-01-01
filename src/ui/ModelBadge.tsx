import { useEffect, useState } from 'react'
import { AGENTS } from '../data/agents'
import { modelExists, modelUrl } from '../models'

/** Dev only: says when character models are missing in /public/models. */
export function ModelBadge() {
  const [found, setFound] = useState<number | null>(null)
  useEffect(() => {
    void Promise.all(AGENTS.map((a) => modelExists(modelUrl(a.id, a.model?.url)))).then((r) => setFound(r.filter(Boolean).length))
  }, [])
  if (!import.meta.env.DEV || found === null || found === AGENTS.length) return null
  return (
    <div className="devbadge" title="Drop rigged .glb files into public/models/<id>.glb">
      models {found}/{AGENTS.length}
    </div>
  )
}
