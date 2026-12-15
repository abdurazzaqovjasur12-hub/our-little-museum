import { resolvePosition } from './collision.js'

export const damp = (rate, dt) => 1 - Math.exp(-rate * dt)

export function angleDelta(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from))
}

/**
 * Advances the panda. `input` is camera-relative: x = right, y = forward.
 * Camera yaw 0 means the camera looks towards -Z. The panda turns towards the
 * stick and walks where it faces, speeding up as it comes round.
 */
export function stepPlayer(state, input, cameraYaw, dt, cfg, hall, colliders) {
  const { x: ix, y: iy } = input
  const push = Math.min(1, Math.hypot(ix, iy))
  let targetSpeed = 0
  state.turn = 0

  if (push > 0.02) {
    const sin = Math.sin(cameraYaw)
    const cos = Math.cos(cameraYaw)
    const wanted = Math.atan2(-sin * iy + cos * ix, -cos * iy - sin * ix)
    const off = angleDelta(state.heading, wanted)
    const limit = cfg.maxTurn * dt
    const step = Math.max(-limit, Math.min(limit, off * damp(cfg.turnRate, dt)))
    state.heading += step
    state.turn = dt > 0 ? step / dt : 0
    targetSpeed = cfg.speed * push * Math.max(0, Math.cos(off - step))
  }

  state.velocity += (targetSpeed - state.velocity) * damp(cfg.acceleration, dt)
  const next = resolvePosition(
    state.x + Math.sin(state.heading) * state.velocity * dt,
    state.z + Math.cos(state.heading) * state.velocity * dt,
    cfg.radius,
    hall,
    colliders,
    cfg.wallRadius
  )
  // Real speed (after collisions) drives the walk animation.
  state.speed = dt > 0 ? Math.hypot(next.x - state.x, next.z - state.z) / dt : 0
  state.x = next.x
  state.z = next.z
  return state
}

/** How strongly the camera should swing behind the panda for this input. */
export function followStrength({ x, y }) {
  const length = Math.hypot(x, y)
  return length < 0.02 || y <= 0 ? 0 : (y / length) ** 4
}

/** Camera position around the panda: inside the hall and above tall props. */
export function cameraPosition(target, yaw, pitch, distance, hall, margin, obstacles = []) {
  const place = (p, d) => ({
    x: target.x + Math.sin(yaw) * Math.cos(p) * d,
    y: target.y + Math.sin(p) * d,
    z: target.z + Math.cos(yaw) * Math.cos(p) * d
  })
  const limits = { x: hall.width / 2 - margin, z: hall.length / 2 - margin, y: hall.height - margin }

  const reach = (p) => {
    const end = place(p, distance)
    let t = 1
    for (const axis of ['x', 'z']) {
      const delta = end[axis] - target[axis]
      if (Math.abs(end[axis]) > limits[axis]) {
        t = Math.min(t, (Math.sign(delta) * limits[axis] - target[axis]) / delta)
      }
    }
    if (end.y > limits.y) t = Math.min(t, (limits.y - target.y) / (end.y - target.y))
    return Math.max(0, t) * distance
  }

  // Backed against a wall: tilt upwards so the panda stays in view.
  const squeeze = Math.min(1, Math.max(0, (2.4 - reach(pitch)) / 1.4))
  const tilted = pitch + (1.3 - pitch) * squeeze
  const position = place(tilted, reach(tilted))

  for (const prop of obstacles) {
    const gap = Math.hypot(position.x - prop.x, position.z - prop.z) - prop.radius
    const near = Math.min(1, Math.max(0, 1 - gap / 0.6))
    const above = Math.min(prop.top + 0.3, limits.y)
    if (position.y < above) position.y += (above - position.y) * near
  }
  return position
}
