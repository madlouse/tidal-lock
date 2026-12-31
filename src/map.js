// Coordinates in metres. Obstacles are centered on (x,z) and sit on y=0.
// Keep this module free of browser dependencies: it is also the server map.
export const BOUNDS = 48
export const EXIT_RADIUS = 3
export const EXIT_SECONDS = 3
export const EXITS = [{ x: 0, z: -36 }, { x: 0, z: 36 }]

export const CACHES = [
  { x: -1.25, z: 30.05 }, { x: 1.25, z: -30.05 },
  { x: -12, z: 14 }, { x: 12, z: -14 },
  { x: -18, z: -6 }, { x: 18, z: 6 },
  { x: -32, z: -27 }, { x: 32, z: 27 },
  { x: -33, z: 12 }, { x: 33, z: -12 },
  { x: 43, z: -7 }, { x: -43, z: 7 }
]
// The right-hand wall screens this solo post until the player advances.
export const STANDARD_POST = { x: 3.88, z: -18 }
export const BOTS = [
  { x: 0, z: 15 }, { x: 0, z: -15 },
  { x: -15, z: 24 }, { x: 15, z: -24 },
  { x: -29, z: -11 }, { x: 29, z: 11 }
]

const blue = 0x215d77, rust = 0xc65832, teal = 0x1c8384, yellow = 0xe6a038
export const BLOCKS = []
// The two halves share routes, rotated 180°. Different container colors
// on the opposite shore help identify the direction of travel.
for (const sign of [1, -1]) {
  const stack = (x, z, w, d, count, color) => BLOCKS.push({
    x: sign * x, z: sign * z, w, d, h: 3.05 * count, type: 'container', color
  })
  const wall = (x, z, w, d) => BLOCKS.push({
    x: sign * x, z: sign * z, w, d, h: 1.82, type: 'wall', color: 0xb1aaa0
  })
  stack(-6, 21, 3, 12, 1, sign === 1 ? teal : rust)
  stack(-9.15, 21, 3, 12, 2, blue)
  stack(6, 19, 3, 12, 2, sign === 1 ? rust : teal)
  stack(9.15, 19, 3, 12, 1, blue)
  stack(10, 8, 12, 3, 1, sign === 1 ? teal : yellow)
  stack(-6, 0, 3, 9, 1, blue)
  wall(-6, 10, 5.8, 1.1)
  wall(14, 29, 6, 1.1)
  stack(-21, 30, 12, 3, 1, teal)
  stack(-22, 16, 3, 12, 2, rust)
  stack(-25.15, 16, 3, 12, 1, yellow)
  stack(22, 21, 3, 12, 1, teal)
  stack(25.15, 21, 3, 12, 2, blue)
  stack(28, 5, 12, 3, 1, rust)
  wall(-18, 2, 1.1, 6)
  wall(29, 32, 7, 1.1)
  stack(-35, 23, 3, 12, 1, blue)
  stack(35, 18, 3, 12, 1, yellow)
  wall(-37, 6, 1.1, 5)
  // Leave two approaches to each outer cache, with a covered return
  // along the old boundary and a faster exposed lane by the rail.
  stack(40, -17, 3, 12, 1, teal)
  wall(41, 1, 7, 1.1)
  stack(22, 41, 12, 3, 1, sign===1 ? blue : rust)
}
