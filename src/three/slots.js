import { HALL } from './hall.js'

const X = HALL.width / 2
const Z = HALL.length / 2
const LEFT = Math.PI / 2
const RIGHT = -Math.PI / 2

const FAR = "To'rdagi devor"
const LEFT_WALL = 'Chap devor'
const RIGHT_WALL = "O'ng devor"
const ENTRANCE = 'Kirish devori'

// Every place a picture can hang. A picture stores the index of its place.
// Side-wall places are numbered starting from the entrance.
export const SLOTS = [
  { wall: FAR, place: "o'rtada", x: 0, z: -Z, ry: 0, scale: 1.5, y: 3.3 },
  { wall: FAR, place: 'chapda', x: -4.9, z: -Z, ry: 0, scale: 1 },
  { wall: FAR, place: "o'ngda", x: 4.9, z: -Z, ry: 0, scale: 1 },
  ...[-11, -5.5, 0, 5.5, 11].flatMap((z, i) => [
    { wall: LEFT_WALL, place: `${5 - i}-o'rin`, x: -X, z, ry: LEFT, scale: 1 },
    { wall: RIGHT_WALL, place: `${5 - i}-o'rin`, x: X, z, ry: RIGHT, scale: 1 }
  ]),
  { wall: ENTRANCE, place: "o'ngda", x: -4, z: Z, ry: Math.PI, scale: 1 },
  { wall: ENTRANCE, place: 'chapda', x: 4, z: Z, ry: Math.PI, scale: 1 }
]

export const WALLS = [LEFT_WALL, RIGHT_WALL, FAR, ENTRANCE]
export const slotName = (index) => `${SLOTS[index].wall}, ${SLOTS[index].place}`
