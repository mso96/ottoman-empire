/** The Cellat's chamber. It lies 60 m off to the side in the same world, so walking, courtiers and cutscenes need no second space. */
export const CHAMBER = { x: 60, halfWidth: 4.6, back: -4, front: 9 }
/** The block (world x, z). */
export const BLOCK: [number, number] = [CHAMBER.x + 0.3, 4.2]
export const BLOCK_TOP = 0.54
/** Where the Cellat waits, beside it. */
export const CELLAT_HOME: [number, number] = [CHAMBER.x + 2.0, 4.9]
export const inChamber = (x: number) => x > CHAMBER.x / 2
