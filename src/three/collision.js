const clamp = (v, min, max) => Math.min(max, Math.max(min, v))

/** Keeps a circle inside the hall and outside every rectangular prop. */
export function resolvePosition(x, z, radius, hall, colliders, wallRadius = radius) {
  const maxX = hall.width / 2 - wallRadius
  const maxZ = hall.length / 2 - wallRadius
  x = clamp(x, -maxX, maxX)
  z = clamp(z, -maxZ, maxZ)

  // Two passes settle corners where props touch each other.
  for (const box of [...colliders, ...colliders]) {
    const nearX = clamp(x, box.x - box.hx, box.x + box.hx)
    const nearZ = clamp(z, box.z - box.hz, box.z + box.hz)
    const dx = x - nearX
    const dz = z - nearZ
    const dist = Math.hypot(dx, dz)
    if (dist >= radius) continue

    if (dist > 1e-6) {
      x = nearX + (dx / dist) * radius
      z = nearZ + (dz / dist) * radius
    } else {
      // Centre is inside the box: leave through the closest side.
      const px = box.hx + radius - Math.abs(x - box.x)
      const pz = box.hz + radius - Math.abs(z - box.z)
      if (px < pz) x += x >= box.x ? px : -px
      else z += z >= box.z ? pz : -pz
    }
  }
  return { x: clamp(x, -maxX, maxX), z: clamp(z, -maxZ, maxZ) }
}
