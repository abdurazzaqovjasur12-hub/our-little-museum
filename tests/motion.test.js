import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolvePosition } from '../src/three/collision.js'
import { stepPlayer, cameraPosition, followStrength, angleDelta } from '../src/three/motion.js'
import { HALL, PANDA, CAMERA, COLLIDERS, CAMERA_OBSTACLES, START } from '../src/three/config.js'
import { SLOTS } from '../src/three/slots.js'
import { createGovernor, LEVELS } from '../src/three/quality.js'
import { stickVector } from '../src/utils/stick.js'

const fresh = () => ({ x: START.x, z: START.z, heading: START.heading, velocity: 0, speed: 0, turn: 0 })
const walk = (state, input, yaw, seconds, colliders = COLLIDERS) => {
  for (let i = 0; i < seconds * 60; i++) {
    stepPlayer(state, input, yaw, 1 / 60, PANDA, HALL, colliders)
  }
  return state
}
const gapTo = (p, b) =>
  Math.hypot(Math.max(Math.abs(p.x - b.x) - b.hx, 0), Math.max(Math.abs(p.z - b.z) - b.hz, 0))

test('panda never goes through walls, frames, columns or props', () => {
  const state = fresh()
  let seed = 1
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  let input = { x: 0, y: 1 }
  let yaw = 0
  for (let i = 0; i < 120000; i++) {
    if (i % 90 === 0) {
      input = { x: rand() * 2 - 1, y: rand() * 2 - 1 }
      yaw = rand() * Math.PI * 2
    }
    stepPlayer(state, input, yaw, i % 7 ? 1 / 60 : 0.05, PANDA, HALL, COLLIDERS)
    assert.ok(Math.abs(state.x) <= HALL.width / 2 - PANDA.wallRadius + 1e-9)
    assert.ok(Math.abs(state.z) <= HALL.length / 2 - PANDA.wallRadius + 1e-9)
    for (const b of COLLIDERS) {
      assert.ok(gapTo(state, b) >= PANDA.radius - 0.08, `inside at ${state.x}, ${state.z}`)
    }
  }
})

test('every picture can still be walked up to', () => {
  for (const slot of SLOTS) {
    const spot = { x: slot.x + Math.sin(slot.ry) * 1.6, z: slot.z + Math.cos(slot.ry) * 1.6 }
    const p = resolvePosition(spot.x, spot.z, PANDA.radius, HALL, COLLIDERS, PANDA.wallRadius)
    assert.ok(Math.hypot(p.x - spot.x, p.z - spot.z) < 2.2, `${slot.wall} ${slot.place}`)
  }
})

test('panda walks towards the stick, turning on the way', () => {
  for (const [input, expected] of [
    [{ x: 0, y: 1 }, Math.PI],
    [{ x: 1, y: 0 }, Math.PI / 2],
    [{ x: -1, y: 0 }, -Math.PI / 2],
    [{ x: 0, y: -1 }, 0]
  ]) {
    const state = walk(fresh(), input, 0, 1, [])
    assert.ok(Math.abs(angleDelta(state.heading, expected)) < 0.01)
  }
  const first = stepPlayer(fresh(), { x: 0, y: -1 }, 0, 1 / 60, PANDA, HALL, [])
  assert.ok(Math.abs(angleDelta(first.heading, START.heading)) <= PANDA.maxTurn / 60 + 1e-9, 'no snap')
})

test('a gentle push walks slowly, release stops', () => {
  const state = walk(fresh(), { x: 0, y: 0.4 }, 0, 1, [])
  assert.ok(Math.abs(state.speed - PANDA.speed * 0.4) < 0.05)
  walk(state, { x: 0, y: 0 }, 0, 1, [])
  assert.ok(state.speed < 0.01)
})

test('camera follows only when walking mostly forward', () => {
  assert.equal(followStrength({ x: 0, y: 1 }), 1)
  assert.equal(followStrength({ x: 1, y: 0 }), 0)
  assert.equal(followStrength({ x: 0, y: -1 }), 0)
})

test('camera stays inside the hall and above tall props', () => {
  const check = (target) => {
    for (let yaw = 0; yaw < 6.3; yaw += 0.1) {
      for (const pitch of [CAMERA.minPitch, CAMERA.pitch, CAMERA.maxPitch]) {
        for (const distance of [CAMERA.minDistance, CAMERA.distance, CAMERA.maxDistance]) {
          const c = cameraPosition(target, yaw, pitch, distance, HALL, CAMERA.wallMargin,
            CAMERA_OBSTACLES)
          assert.ok(Math.abs(c.x) <= HALL.width / 2 - CAMERA.wallMargin + 1e-9)
          assert.ok(Math.abs(c.z) <= HALL.length / 2 - CAMERA.wallMargin + 1e-9)
          assert.ok(c.y > 0 && c.y <= HALL.height - CAMERA.wallMargin + 1e-9)
          assert.ok(Math.hypot(c.x - target.x, c.y - target.y, c.z - target.z) > 0.9, 'too close')
          for (const o of CAMERA_OBSTACLES) {
            if (Math.hypot(c.x - o.x, c.z - o.z) < o.radius) assert.ok(c.y > o.top)
          }
        }
      }
    }
  }
  const x = HALL.width / 2 - PANDA.wallRadius
  const z = HALL.length / 2 - PANDA.wallRadius
  for (const sx of [-x, 0, x]) for (const sz of [-z, 0, z]) {
    check({ x: sx, y: CAMERA.targetHeight, z: sz })
  }
})

test('joystick has a dead zone and never exceeds full speed', () => {
  assert.deepEqual([stickVector(3, 3, 50).x, stickVector(3, 3, 50).y], [0, 0])
  const far = stickVector(0, -500, 50)
  assert.equal(far.y, 1)
  assert.equal(far.knobY, -50)
  assert.equal(far.overY, -450)
})

test('quality drops only when frames are slow', () => {
  const smooth = createGovernor()
  for (let i = 0; i < 2000; i++) assert.equal(smooth(1 / 60), null)
  const slow = createGovernor()
  const changes = []
  for (let i = 0; i < 2000; i++) {
    const level = slow(1 / 25)
    if (level) changes.push(level)
  }
  assert.deepEqual(changes, LEVELS.slice(1))
})
