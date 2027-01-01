// The Imperial Hall, in metres. The throne is at the origin and the hall opens toward +z.
export const HALL = {
  halfWidth: 14,
  back: -5,
  /** where the main floor ends and the raised, colonnaded sofa begins */
  front: 27,
  /** far wall behind the sofa */
  end: 40,
  /** flat ceiling height */
  wallH: 13.5,
  dome: { cx: 0, cz: 13, r: 8.4, spring: 13.5 },
  daisTop: 0.5,
  /** windows the sun comes through (side walls) */
  windowsZ: [5, 15, 25],
}

export const EYE: [number, number, number] = [0, 1.92, -1.35]
/** where a summoned courtier stands */
export const AUDIENCE: [number, number] = [0, 2.6]
export const FOUNTAIN: [number, number] = [-13.45, 10]

/** Chests of gold (a token spent is a piece of gold), by the Defterdar: a new one is opened when the last is full (x, z, turn). */
export const CHESTS: [number, number, number][] = [
  [0.9, 5.5, Math.PI + 0.16],
  [-0.95, 5.5, Math.PI - 0.16],
  [0, 7.3, Math.PI],
  [4.4, 6.4, Math.PI + 0.6],
  [-4.4, 6.6, Math.PI - 0.6],
]
export const CHEST_HOLDS = 50_000_000
export const chestsOpen = (gold: number) => Math.min(CHESTS.length, Math.floor(gold / CHEST_HOLDS) + 1)

/** Guards beside the doors in the side walls (x, z): the Library at z 10, the Treasury and the Cellat at z 20. */
export const GUARDS: [number, number][] = [
  [HALL.halfWidth - 1.05, 8.2],
  [HALL.halfWidth - 1.05, 11.8],
  [HALL.halfWidth - 1.05, 18.2],
  [HALL.halfWidth - 1.05, 21.8],
  [-(HALL.halfWidth - 1.05), 18.2],
  [-(HALL.halfWidth - 1.05), 21.8],
]
