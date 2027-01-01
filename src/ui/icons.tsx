// Small line icons, 20px, currentColor.
const s = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }

export const Icon = {
  more: () => (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <circle cx="5" cy="12" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="19" cy="12" r="2" />
    </svg>
  ),
  coin: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5.6" />
      <path d="M12 9.4v5.2M9.4 12h5.2" />
    </svg>
  ),
  sound: () => (
    <svg {...s}>
      <path d="M4 9v6h4l5 4V5L8 9H4z" />
      <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
    </svg>
  ),
  mute: () => (
    <svg {...s}>
      <path d="M4 9v6h4l5 4V5L8 9H4z" />
      <path d="M17 9l5 6M22 9l-5 6" />
    </svg>
  ),
  sun: () => (
    <svg {...s}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  ),
  moon: () => (
    <svg {...s}>
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
    </svg>
  ),
  close: () => (
    <svg {...s}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  ),
  mic: () => (
    <svg {...s}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6" />
    </svg>
  ),
  scroll: () => (
    <svg {...s}>
      <path d="M7 4h11a2 2 0 0 1 2 2v1h-4M7 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8M7 4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2" />
      <path d="M11 10h5M11 14h5" />
    </svg>
  ),
  council: () => (
    <svg {...s}>
      <circle cx="12" cy="7" r="2.5" />
      <circle cx="5" cy="11" r="2" />
      <circle cx="19" cy="11" r="2" />
      <path d="M8 20c0-2.5 1.8-4.5 4-4.5s4 2 4 4.5M2 20c0-2 1.3-3.5 3-3.5M22 20c0-2-1.3-3.5-3-3.5" />
    </svg>
  ),
  send: () => (
    <svg {...s}>
      <path d="M4 12l16-8-6 16-2.5-6.5L4 12z" />
    </svg>
  ),
  gem: () => (
    <svg {...s}>
      <path d="M6 3h12l4 6-10 12L2 9l4-6z" />
      <path d="M2 9h20" />
    </svg>
  ),
  help: () => (
    <svg {...s}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01" />
    </svg>
  ),
  lock: () => (
    <svg {...s}>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3M12 15v1.5" />
    </svg>
  ),
  axe: () => (
    <svg {...s}>
      <path d="M14 4l6 6M4 20l9-9" />
      <path d="M14 4c-3 0-5 2-5 5l6 6c3 0 5-2 5-5" />
    </svg>
  ),
}

/** Wax seal with an eight-pointed star and crescent. */
export function WaxSeal({ size = 96 }: { size?: number }) {
  const pts: string[] = []
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2
    const r = 46 + (i % 2 ? 2.5 : -1.5) + Math.sin(i * 2.3) * 1.5
    pts.push(`${50 + Math.cos(a) * r},${50 + Math.sin(a) * r}`)
  }
  const star: string[] = []
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 - Math.PI / 2
    const r = i % 2 ? 14 : 22
    star.push(`${50 + Math.cos(a) * r},${50 + Math.sin(a) * r}`)
  }
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
      <defs>
        <radialGradient id="wax" cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="#c8322b" />
          <stop offset="0.6" stopColor="#931b1b" />
          <stop offset="1" stopColor="#5e0f10" />
        </radialGradient>
      </defs>
      <polygon points={pts.join(' ')} fill="url(#wax)" />
      <circle cx="50" cy="50" r="33" fill="none" stroke="#6a1212" strokeWidth="2.5" />
      <circle cx="50" cy="50" r="33" fill="none" stroke="#e46a5c" strokeOpacity="0.35" strokeWidth="1" transform="translate(-0.8 -0.8)" />
      <polygon points={star.join(' ')} fill="none" stroke="#5e0f10" strokeWidth="2.6" />
      <polygon points={star.join(' ')} fill="none" stroke="#e46a5c" strokeOpacity="0.4" strokeWidth="1" transform="translate(-0.7 -0.7)" />
      <path d="M50 41a9 9 0 1 0 6 15.5A7 7 0 1 1 50 41z" fill="#5e0f10" />
    </svg>
  )
}
