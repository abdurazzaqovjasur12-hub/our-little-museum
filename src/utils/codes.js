// A museum's address is /sen-uchun-muzey-<code>. The code is five lowercase letters and
// digits, e.g. a7k92. Shared by the browser and the server, so both read links the same way.
export const SLUG_PREFIX = 'sen-uchun-muzey-'
export const CODE_LENGTH = 5
export const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'

const CODE = new RegExp(`^[a-z0-9]{${CODE_LENGTH}}$`)

export const isCode = (value) => typeof value === 'string' && CODE.test(value)
export const slugFor = (code) => `${SLUG_PREFIX}${code}`

/** The code inside a path segment such as "sen-uchun-muzey-a7k92", or null. */
export function parseSlug(slug) {
  if (typeof slug !== 'string') return null
  const lower = slug.toLowerCase()
  if (!lower.startsWith(SLUG_PREFIX)) return null
  const code = lower.slice(SLUG_PREFIX.length)
  return isCode(code) ? code : null
}

/** A museum code from pasted text: a full link, "sen-uchun-muzey-a7k92" or just "a7k92". */
export function findCode(text) {
  const value = String(text ?? '').trim().toLowerCase()
  const inLink = new RegExp(`${SLUG_PREFIX}([a-z0-9]{${CODE_LENGTH}})(?![a-z0-9])`).exec(value)
  if (inLink) return inLink[1]
  return isCode(value) ? value : null
}
