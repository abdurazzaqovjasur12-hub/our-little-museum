// "My museums": the museums this browser created, with the secret key that lets it edit them.
// The museums themselves live on the server; this is only a short list of codes and keys.
import { isCode } from './codes.js'
import { cleanName } from './content.js'

export const MINE_KEY = 'olm-mine'
const KEY_PATTERN = /^[A-Za-z0-9_-]{16,128}$/

export function sanitizeMine(raw) {
  if (!Array.isArray(raw)) return []
  const seen = new Set()
  const list = []
  for (const item of raw) {
    const name = cleanName(item?.name)
    if (!isCode(item?.code) || seen.has(item.code) || !KEY_PATTERN.test(item.key ?? '')) continue
    seen.add(item.code)
    list.push({ code: item.code, name: name || item.code, key: item.key,
      createdAt: Number.isFinite(item.createdAt) ? item.createdAt : 0 })
  }
  return list
}

// Kept in memory too, so that a browser which refuses to store data still works until the tab closes.
let cache = null

export function loadMine() {
  if (cache) return cache
  try {
    cache = sanitizeMine(JSON.parse(localStorage.getItem(MINE_KEY) ?? '[]'))
  } catch {
    cache = []
  }
  return cache
}

/** Returns false when the browser would not keep the list. */
function save(list) {
  cache = list
  try {
    localStorage.setItem(MINE_KEY, JSON.stringify(list))
    return true
  } catch {
    return false
  }
}

export const keyFor = (code) => loadMine().find((item) => item.code === code)?.key ?? ''

/** Adds a museum, or updates its name and key if it is already in the list. */
export function rememberMuseum({ code, name, key, createdAt = Date.now() }) {
  const list = loadMine()
  const known = list.find((item) => item.code === code)
  return save(known
    ? list.map((item) => (item.code === code ? { ...item, name: name || item.name, key: key || item.key } : item))
    : [...list, { code, name, key, createdAt }])
}

export const forgetMuseum = (code) => save(loadMine().filter((item) => item.code !== code))
