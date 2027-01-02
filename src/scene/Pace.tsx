import { useEffect, useRef } from 'react'
import { advance, useFrame, useStore } from '@react-three/fiber'
import { useCourt } from '../store'

/** no two pictures closer together than this (Safari rounds the 8.3 of a fast screen up to 9) */
const GAP = 9.2

/**
 * Draws the palace in step with the screen, but never much more than a hundred times a second: a screen that could
 * show 120 gets every other one. Sixty even steps look calmer than a hundred uneven ones, and the machine stays cool.
 */
export function Beat() {
  const store = useStore()
  useEffect(() => {
    let raf = 0
    let last = 0
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      if (now - last < GAP) return
      const state = store.getState()
      advance(state.clock.elapsedTime + (last && now - last) / 1000, true, state)
      last = now
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [store])
  return null
}

// How sharp the picture is, from the best a good machine can do down to what a tired one still can. Each change is a
// hitch of its own, so there are few steps, and the picture never goes looking for the perfect size.
const SHARP = { high: [1.5, 1.25, 1, 0.8], low: [1, 0.85, 0.7] }
/** from here on the soft shade in the corners is left out too: it costs as much as half the pixels */
const PLAIN = 2

export const paceOf = (quality: 'high' | 'low', step: number) => ({
  dpr: Math.min(window.devicePixelRatio, SHARP[quality][Math.min(step, SHARP[quality].length - 1)]),
  plain: quality === 'low' || step >= PLAIN,
  last: step >= SHARP[quality].length - 1,
})

/** under 42 frames a second for this long, twice running: the machine cannot keep up */
const LATE = 24
const WINDOW = 3000
/** a picture made softer is tried sharper again after a minute of good running, then after two, four … */
const AGAIN = 60_000

/** Watches whether the frames come in time and moves the picture one step at a time. */
export function Pace({ step, last, move }: { step: number; last: boolean; move: (by: 1 | -1) => void }) {
  const w = useRef({ before: 0, frames: [] as number[], sum: 0, late: 0, rest: AGAIN, since: 0, trying: false })
  useFrame(() => {
    const s = w.current
    const now = performance.now()
    const dt = now - s.before
    s.before = now
    // a tab that was away, or a room still being built, says nothing about the machine
    if (dt > 400 || !useCourt.getState().built) {
      s.frames.length = s.sum = s.late = 0
      return
    }
    s.frames.push(dt)
    s.sum += dt
    if (s.sum < WINDOW) return
    const middle = s.frames.sort((a, b) => a - b)[s.frames.length >> 1]
    s.frames.length = s.sum = 0
    s.late = middle > LATE ? s.late + 1 : 0
    if (s.late > 1 && !last) {
      // the sharper picture was too much after all: wait longer before the next try
      if (s.trying) s.rest *= 2
      s.trying = false
      s.late = 0
      s.since = now
      move(1)
    } else if (step > 0 && middle < 18 && now - s.since > s.rest) {
      s.trying = true
      s.since = now
      move(-1)
    }
  })
  return null
}
