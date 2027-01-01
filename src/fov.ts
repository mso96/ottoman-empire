/** On an upright phone a picture made for a wide screen would show one sleeve: open it up. */
export function wide(fov: number, aspect: number) {
  const more = Math.min(1.6, Math.max(1, 0.8 / aspect))
  return more === 1 ? fov : (Math.atan(Math.tan((fov * Math.PI) / 360) * more) * 360) / Math.PI
}
