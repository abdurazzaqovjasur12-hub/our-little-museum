// The one place that turns a museum code into its address. The link that is shown, copied,
// and put into the QR code always comes from here, so they can never differ.
import { slugFor } from './codes.js'

/**
 * The address of the site, without a trailing slash. `VITE_PUBLIC_URL` (the full address, e.g. https://muzey.uz or
 * https://name.github.io/repo) wins; otherwise it is this page's origin plus the folder the site is built for.
 */
export const siteUrl = () => {
  const fixed = String(import.meta.env.VITE_PUBLIC_URL || '').trim()
  if (fixed) return fixed.replace(/\/+$/, '')
  return `${window.location.origin}${String(import.meta.env.BASE_URL || '/').replace(/\/+$/, '')}`
}
/** Kept for older callers. */
export const publicOrigin = siteUrl

export const museumLink = (code) => `${siteUrl()}/${slugFor(code)}`
export const editLink = (code, key) => `${museumLink(code)}#kalit=${key}`

/** A link to localhost works only on this computer, so a phone cannot open it. */
export function isLocalLink(url) {
  try {
    return /^(localhost|127(\.\d+){3}|\[::1\])$/.test(new URL(url).hostname)
  } catch {
    return false
  }
}
