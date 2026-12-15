// Watches the frame rate and steps quality down when a phone cannot keep up.
export const LEVELS = [
  { pixelRatio: 1.5, shadows: 1024 },
  { pixelRatio: 1.25, shadows: 1024 },
  { pixelRatio: 1, shadows: 512 },
  { pixelRatio: 0.85, shadows: 0 }
]

/** Call with each frame time in seconds; returns a new level when it changes, else null. */
export function createGovernor(apply = 0) {
  let level = apply
  let total = 0
  let frames = 0
  let warmup = 2
  return (seconds) => {
    if (seconds > 0.5) return null // a pause, not slowness
    if (warmup > 0) {
      warmup -= seconds
      return null
    }
    total += seconds
    frames++
    if (total < 2) return null
    const fps = frames / total
    total = frames = 0
    if (fps >= 45 || level === LEVELS.length - 1) return null
    level++
    warmup = 1
    return LEVELS[level]
  }
}
