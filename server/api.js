// The JSON API, apart from how requests arrive: used by the Node server (index.js) and by the
// Supabase Edge Function (edge.js). `allow(kind, who, max)` says whether one more try this hour is fine.
import { HttpError, MAX_MUSIC } from './validate.js'
import { cleanName, pickWelcome } from '../src/utils/content.js'
import { isCode } from '../src/utils/codes.js'

const JSON_LIMIT = 12 * 1024 * 1024
const CREATES_PER_HOUR = 120 // a generous brake against scripts that fill the disk; people will not notice it

function parseJson(body) {
  try {
    const data = JSON.parse(body.toString('utf8') || '{}')
    if (data === null || typeof data !== 'object' || Array.isArray(data)) throw new Error()
    return data
  } catch {
    throw new HttpError(400, "So'rov noto'g'ri.")
  }
}
const send = (status, payload) => ({ status, payload })

/** Answers with { status, payload } (JSON) or { status, file: { bytes, type } }; problems are thrown as HttpError. */
export function createApi(db, allow) {
  return async function answer({ method, parts, key, ip, fileName, readBody }) {
    const readJson = async () => parseJson(await readBody(JSON_LIMIT))
    const [, first, code, section, id] = parts // ['api', 'museums', code, section, id]
    if (first === 'health' && method === 'GET') return send(200, { ok: true })
    if (first !== 'museums') throw new HttpError(404, 'Topilmadi.')

    if (!code) {
      if (method !== 'POST') throw new HttpError(405, 'Usul qo‘llab-quvvatlanmaydi.')
      if (!(await allow('create', ip, CREATES_PER_HOUR))) throw new HttpError(429, "Juda ko'p muzey yaratildi. Birozdan keyin urinib ko'ring.")
      const body = await readJson()
      const name = cleanName(body.name)
      if (!name) throw new HttpError(400, 'Muzeyga nom bering.')
      const welcome = pickWelcome({ message: body.message?.trim?.(), quote: body.quote?.trim?.() })
      for (const field of Object.keys(welcome)) if (!welcome[field]) delete welcome[field]
      const author = cleanName(body.author)
      const { code: made, ownerKey, recoveryCode } = await db.create({ name, author, samples: body.samples === true, welcome })
      // The only time the keys are ever sent: the creator keeps them, the server keeps only hashes.
      return send(201, { ...(await db.get(made, ownerKey)), ownerKey, recoveryCode })
    }
    if (!isCode(code)) throw new HttpError(404, 'Bunday muzey topilmadi.')

    if (!section) {
      if (method === 'GET') return send(200, await db.get(code, key))
      if (method === 'PATCH') {
        const body = await readJson()
        const patch = {}
        if (body.name !== undefined) {
          patch.name = cleanName(body.name)
          if (!patch.name) throw new HttpError(400, 'Muzeyga nom bering.')
        }
        if (body.author !== undefined) patch.author = cleanName(body.author)
        if (body.welcome !== undefined) patch.welcome = pickWelcome(body.welcome)
        return send(200, { museum: await db.update(code, key, patch) })
      }
      if (method === 'DELETE') {
        await db.remove(code, key)
        return send(204)
      }
    }

    if (section === 'owner' && method === 'GET') {
      return (await db.isOwner(code, key)) ? send(204) : send(403, { error: "Kalit noto'g'ri." })
    }
    if (section === 'recover' && method === 'POST') {
      // Guessing is hopeless (80 bits) but is slowed down anyway: few tries per person and museum.
      if (!(await allow('recover-code', `${ip}|${code}`, 8)) || !(await allow('recover-ip', ip, 40))) {
        throw new HttpError(429, "Juda ko'p urinish. Bir soatdan keyin qayta urinib ko'ring.")
      }
      return send(200, await db.recover(code, (await readJson()).recoveryCode))
    }
    if (section === 'rotate' && method === 'POST') return send(200, { ownerKey: await db.rotateKey(code, key) })
    if (section === 'recovery' && method === 'POST') {
      return send(200, { recoveryCode: await db.newRecoveryCode(code, key) })
    }
    if (section === 'records' && method === 'POST') {
      const records = await db.write(code, key, await readJson())
      return send(200, { records })
    }
    if ((section === 'photos' || section === 'thumbs') && id && (method === 'GET' || method === 'HEAD')) {
      return { status: 200, file: await db.photo(code, id, section === 'thumbs' ? 'thumb' : 'photo') }
    }
    if (section === 'music') {
      if (method === 'GET' || method === 'HEAD') {
        return { status: 200, file: await db.music(code) }
      }
      if (method === 'PUT') {
        const name = decodeURIComponent(String(fileName ?? 'musiqa'))
        const music = await db.setMusic(code, key, await readBody(MAX_MUSIC), name)
        return send(200, { music })
      }
      if (method === 'DELETE') {
        await db.clearMusic(code, key)
        return send(204)
      }
    }
    throw new HttpError(404, 'Topilmadi.')
  }
}
