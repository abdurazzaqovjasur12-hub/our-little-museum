// Hall dimensions and tuning values (world units ≈ metres).
import { SLOTS } from './slots.js'
import { HALL } from './hall.js'
export { HALL }

export const PANDA = {
  radius: 0.55, // against props and frames
  wallRadius: 0.95, // keeps room for the camera behind the panda
  speed: 2.9,
  acceleration: 8,
  turnRate: 11,
  maxTurn: 9 // rad/s
}

export const CAMERA = {
  distance: 4.6,
  minDistance: 2.8,
  maxDistance: 7,
  pitch: 0.32,
  minPitch: 0.14,
  maxPitch: 1.05,
  targetHeight: 1.25,
  wallMargin: 0.65 // clears columns, cornices and frames
}

export const START = { x: 0, z: 9.5, heading: Math.PI }

// Z positions of the columns on the two long walls.
export const COLUMNS = [-13.75, -8.25, -2.75, 2.75, 8.25, 13.75]

// Solid props as axis-aligned rectangles: centre (x, z) and half sizes (hx, hz).
export const BENCHES = [
  { x: -3.3, z: -3, hx: 0.45, hz: 1.2 },
  { x: 3.3, z: -3, hx: 0.45, hz: 1.2 },
  { x: -3.3, z: 5, hx: 0.45, hz: 1.2 },
  { x: 3.3, z: 5, hx: 0.45, hz: 1.2 }
]
export const PLANTS = [
  { x: -7.3, z: -15.3, hx: 0.5, hz: 0.5 },
  { x: 7.3, z: -15.3, hx: 0.5, hz: 0.5 },
  { x: -7.3, z: 15.3, hx: 0.5, hz: 0.5 },
  { x: 7.3, z: 15.3, hx: 0.5, hz: 0.5 }
]
export const PEDESTAL = { x: 0, z: -10.5, hx: 0.7, hz: 0.7 }

const columnBoxes = COLUMNS.flatMap((z) =>
  [-1, 1].map((side) => ({ x: side * (HALL.width / 2 - 0.15), z, hx: 0.31, hz: 0.31 }))
)

// One shallow box in front of every place a picture can hang.
const FRAME_DEPTH = 0.4
const frameBoxes = SLOTS.map(({ x, z, ry, scale }) => {
  const nx = Math.round(Math.sin(ry))
  const nz = Math.round(Math.cos(ry))
  const half = 1.2 * scale
  return {
    x: x + (nx * FRAME_DEPTH) / 2,
    z: z + (nz * FRAME_DEPTH) / 2,
    hx: nx ? FRAME_DEPTH / 2 : half,
    hz: nz ? FRAME_DEPTH / 2 : half
  }
})

export const COLLIDERS = [...BENCHES, ...PLANTS, PEDESTAL, ...columnBoxes, ...frameBoxes]

// Tall props the camera must rise above: centre, reach and height.
export const CAMERA_OBSTACLES = [
  ...PLANTS.map(({ x, z }) => ({ x, z, radius: 0.75, top: 2.55 })),
  { x: PEDESTAL.x, z: PEDESTAL.z, radius: 0.75, top: 2.1 }
]
