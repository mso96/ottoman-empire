import { useEffect, useState } from 'react'
import { t } from '../lang'
import { env } from '../scene/env'

export function ago(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  if (m < 1) return t('az önce', 'just now')
  if (m < 60) return t(`${m} dk önce`, `${m} min ago`)
  const h = Math.round(m / 60)
  const d = Math.round(h / 24)
  return h < 24 ? t(`${h} saat önce`, `${h} h ago`) : t(`${d} gün önce`, `${d} d ago`)
}

/** the hour in the palace */
export function useHours() {
  const [hours, setHours] = useState(env.hours)
  useEffect(() => {
    const t = setInterval(() => setHours(env.hours), 5000)
    return () => clearInterval(t)
  }, [])
  return hours
}

export function clock(hours: number) {
  const h = Math.floor(hours) % 24
  const m = Math.floor((hours - Math.floor(hours)) * 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}
