// Pure helpers for the editable welcome texts.
export const LIMITS = { message: 140, quote: 160, subquote: 120, title: 28, date: 32, name: 40 }
const WELCOME_FIELDS = ['message', 'quote', 'subquote']

export function pick(source, fields) {
  const result = {}
  for (const field of fields) {
    if (typeof source?.[field] === 'string') result[field] = source[field].slice(0, LIMITS[field])
  }
  return result
}

export const pickWelcome = (source) => pick(source, WELCOME_FIELDS)

/** A museum name: single spaces, no padding, at most LIMITS.name characters. */
export function cleanName(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, LIMITS.name) : ''
}
