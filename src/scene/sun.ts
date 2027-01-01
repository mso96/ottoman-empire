import * as THREE from 'three'

/** Sun for a given local hour and day of year (Istanbul-ish latitude). Pure, so it is easy to test. */
export function sunAt(hours: number, dayOfYear: number) {
  const season = Math.cos((2 * Math.PI * (dayOfYear - 172)) / 365) // 1 = midsummer, -1 = midwinter
  const dayLen = 12 + 3 * season
  const noon = 12.9
  const rise = noon - dayLen / 2
  const set = noon + dayLen / 2
  const maxElev = THREE.MathUtils.degToRad(48 + 24 * season)
  // elevation follows a sine over the day, continues below the horizon at night
  const x = (hours - rise) / (set - rise) // 0..1 during the day
  let elev: number
  if (x >= 0 && x <= 1) elev = Math.sin(Math.PI * x) * maxElev
  else {
    const nightLen = 24 - dayLen
    const since = (((hours - set) % 24) + 24) % 24 // hours since sunset
    elev = -Math.sin((Math.PI * Math.min(since, nightLen)) / nightLen) * 0.6
  }
  // azimuth from east (sunrise) through south to west; north is -z
  const az = THREE.MathUtils.degToRad(100 + 160 * THREE.MathUtils.clamp(x, -0.3, 1.3))
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(elev), Math.sin(elev), -Math.cos(az) * Math.cos(elev)).normalize()
  return { dir, elev, rise, set }
}

const C = (h: string) => new THREE.Color(h)
const NOON = C('#fff4e2')
const GOLD = C('#ffa552')
const EMBER = C('#ff7a3d')
const MOON = C('#8fa8d8')

/** Light colours and strengths for a sun elevation (radians). */
export function lightFor(elev: number) {
  const day = THREE.MathUtils.smoothstep(elev, -0.1, 0.12) // 0 night .. 1 day
  const golden = 1 - THREE.MathUtils.smoothstep(elev, 0.02, 0.45) // strong near the horizon
  const sunColor = NOON.clone().lerp(GOLD, golden * 0.9).lerp(EMBER, (1 - THREE.MathUtils.smoothstep(elev, -0.02, 0.08)) * day)
  return {
    day,
    night: 1 - day,
    sunColor,
    sunIntensity: (3.0 + golden * 1.2) * THREE.MathUtils.smoothstep(elev, -0.04, 0.06),
    hemiSky: C('#bcd3ee').lerp(C('#ffc9a0'), golden * 0.6).lerp(C('#1b2744'), 1 - day),
    hemiGround: C('#6b5a42').lerp(C('#0c0c14'), 1 - day),
    hemiIntensity: 0.2 + 0.5 * day - 0.2 * golden * day,
    envIntensity: 0.1 + 0.7 * day - 0.3 * golden * day,
    fog: C('#c9d6e6').lerp(C('#f0b58a'), golden * 0.85).lerp(C('#0d1424'), 1 - day),
    moon: MOON,
  }
}

export function dayOfYear(d: Date) {
  const start = new Date(d.getFullYear(), 0, 0)
  return Math.floor((d.getTime() - start.getTime()) / 86_400_000)
}
