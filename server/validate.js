// Rules shared by every storage backend (SQLite and Supabase): limits, codes, keys, and the
// checks on what the browser sends. Nothing here touches a database.
import { Buffer } from 'node:buffer' // not a global in Edge Functions
import { createHash, randomBytes, randomInt } from 'node:crypto'
import { ALPHABET, CODE_LENGTH } from '../src/utils/codes.js'
import { pick } from '../src/utils/content.js'
import { FRAME_STYLES } from '../src/data/frameStyles.js'
import { SLOTS } from '../src/three/slots.js'

export const MAX_RECORDS = 120
export const MAX_PHOTO = 4 * 1024 * 1024
export const MAX_THUMB = 400 * 1024
export const MAX_MUSIC = 25 * 1024 * 1024

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

/** A new code: five letters and digits, always at least one of each, like a7k92. */
export function generateCode(random = randomInt) {
  for (;;) {
    let code = ''
    for (let i = 0; i < CODE_LENGTH; i++) code += ALPHABET[random(ALPHABET.length)]
    if (/[a-z]/.test(code) && /[0-9]/.test(code)) return code
  }
}

export const hashKey = (key) => createHash('sha256').update(String(key)).digest()

// The recovery code is the author's way back in if the edit key is lost: 16 characters from an
// alphabet without look-alikes (0/O, 1/I), 80 bits, written XXXX-XXXX-XXXX-XXXX. It is shown once,
// never stored in the browser, and only its hash is kept here.
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function generateRecoveryCode(random = randomInt) {
  let code = ''
  for (let i = 0; i < 16; i++) code += RECOVERY_ALPHABET[random(RECOVERY_ALPHABET.length)]
  return code.match(/.{4}/g).join('-')
}
export const normalizeRecoveryCode = (text) => String(text ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
export const hashRecovery = (code) => hashKey(normalizeRecoveryCode(code))
export const newOwnerKey = () => randomBytes(24).toString('base64url')

// ---- Checks on what the browser sends ----

const isJpeg = (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
const isPng = (b) => b.length > 8 && b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG'
const isWebp = (b) => b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'
const isMp3 = (b) => b.length > 4 && (b.toString('latin1', 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0))
const isWav = (b) => b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WAVE'

export function imageType(buffer) {
  if (isJpeg(buffer)) return 'image/jpeg'
  if (isPng(buffer)) return 'image/png'
  if (isWebp(buffer)) return 'image/webp'
  return null
}
export function audioType(buffer) {
  if (isMp3(buffer)) return 'audio/mpeg'
  if (isWav(buffer)) return 'audio/wav'
  return null
}

/** Decodes "data:image/...;base64,..." and checks the bytes really are that kind of picture. */
function decodeImage(dataUrl, limit) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    throw new HttpError(400, "Rasm formati noto'g'ri.")
  }
  const comma = dataUrl.indexOf(',')
  const head = dataUrl.slice(0, comma)
  if (comma < 0 || !head.endsWith(';base64')) throw new HttpError(400, "Rasm formati noto'g'ri.")
  const bytes = Buffer.from(dataUrl.slice(comma + 1), 'base64')
  if (bytes.length > limit) throw new HttpError(413, 'Rasm juda katta.')
  const type = imageType(bytes)
  if (!type) throw new HttpError(400, 'Faqat JPG, PNG yoki WEBP rasm qabul qilinadi.')
  return { bytes, type }
}

export const validSlot = (slot) => Number.isInteger(slot) && slot >= 0 && slot < SLOTS.length

/** What is stored of a picture besides its image. Only known fields survive. */
export function cleanRecord(input) {
  if (typeof input?.id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(input.id)) {
    throw new HttpError(400, "Surat identifikatori noto'g'ri.")
  }
  if (input.deleted === true) return { meta: { id: input.id, deleted: true }, deleted: true }
  const meta = { id: input.id, ...pick(input, ['title', 'date', 'quote']) }
  if (input.frame !== undefined) {
    if (!FRAME_STYLES[input.frame]) throw new HttpError(400, "Ramka uslubi noto'g'ri.")
    meta.frame = input.frame
  }
  if (!validSlot(input.slot)) throw new HttpError(400, "Joy noto'g'ri.")
  meta.slot = input.slot
  if (Number.isInteger(input.art) && input.art >= 0 && input.art < 1000) meta.art = input.art
  meta.sample = input.sample === true
  const photo = input.photo ? decodeImage(input.photo, MAX_PHOTO) : null
  const thumb = input.thumb ? decodeImage(input.thumb, MAX_THUMB) : null
  return { meta, deleted: false, photo, thumb }
}


export const RECORD_ID = /^[A-Za-z0-9_-]{1,64}$/

/** Checks a list of picture ids to remove. */
export function cleanRemovals(remove) {
  return remove.map((id) => {
    if (typeof id !== 'string' || !RECORD_ID.test(id)) throw new HttpError(400, "Surat identifikatori noto'g'ri.")
    return id
  })
}

/** Shared by both stores: the shape of a request to change pictures, checked. */
export function cleanChanges({ put = [], remove = [], clear = false }) {
  if (!Array.isArray(put) || !Array.isArray(remove) || put.length > MAX_RECORDS || remove.length > MAX_RECORDS) {
    throw new HttpError(400, "So'rov noto'g'ri.")
  }
  return { cleaned: put.map(cleanRecord), removals: cleanRemovals(remove), clear: clear === true }
}
