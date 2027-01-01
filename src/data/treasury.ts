/** The treasury's footprint, shared by the room and by the walking bounds. The door is at `back`. */
export const TREASURY = { halfWidth: 5, back: -4, front: 10, desk: { x: 3.4, z: 2.6 } }
/** glass cases: x, z */
export const VITRINES: [number, number][] = [
  [0, 4.6],
  [-2.2, 2.2],
  [2.2, 0.2],
]
/** coin heaps: x, z, radius, height */
export const HEAPS: [number, number, number, number][] = [
  [0, 8.5, 1.5, 0.95],
  [-2.4, 8.2, 1.1, 0.6],
  [3.4, 8.4, 0.9, 0.55],
  [-3.9, 4.2, 0.7, 0.4],
]
