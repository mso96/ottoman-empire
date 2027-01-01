import { AGENT_BY_ID } from '../data/agents'

/** Round badge in the character's robe colours with the first letter of their title. */
export function Crest({ id, size = 40 }: { id: string; size?: number }) {
  const a = AGENT_BY_ID[id]
  if (!a) return null
  return (
    <span
      className="crest"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.48,
        background: a.colors.robe,
        boxShadow: `inset 0 0 0 ${Math.max(2, size * 0.07)}px ${a.colors.inner}, 0 0 0 1px rgba(212,168,75,.55)`,
        color: a.colors.inner,
      }}
    >
      {a.title.charAt(0)}
    </span>
  )
}
