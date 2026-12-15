const DEAD = 0.12

/** Turns a thumb offset in pixels into movement: x = right, y = forward. */
export function stickVector(dx, dy, radius) {
  const length = Math.hypot(dx, dy)
  const scale = length > radius ? radius / length : 1
  const knobX = dx * scale
  const knobY = dy * scale
  // Ramp from zero at the edge of the dead zone, with finer control when slow.
  const strength = Math.max(0, (Math.min(1, length / radius) - DEAD) / (1 - DEAD)) ** 1.3
  return {
    x: strength ? (dx / length) * strength : 0,
    y: strength ? (-dy / length) * strength : 0,
    knobX,
    knobY,
    overX: dx - knobX,
    overY: dy - knobY
  }
}
