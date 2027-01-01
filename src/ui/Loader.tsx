import { useProgress } from '@react-three/drei'
import { useEffect, useState } from 'react'

export function Loader() {
  const { active, progress } = useProgress()
  const [gone, setGone] = useState(false)
  useEffect(() => {
    if (!active && progress >= 100) {
      const t = setTimeout(() => setGone(true), 600)
      return () => clearTimeout(t)
    }
  }, [active, progress])
  if (gone) return null
  return (
    <div className={`loader ${!active && progress >= 100 ? 'loader--out' : ''}`}>
      <div className="loader__mark">۞</div>
      <p>Opening the palace gates</p>
      <div className="loader__bar">
        <span style={{ width: `${Math.max(6, progress)}%` }} />
      </div>
    </div>
  )
}
