// Supabase storage for museums. Same methods as the SQLite store in db.js, but asynchronous.
//
// The browser never talks to Supabase: it talks to this server. The server holds the secret
// key (environment only, never sent anywhere) and calls
//   - PostgREST functions  POST {url}/rest/v1/rpc/<name>   (all rules and RLS live in the SQL migration)
//   - Storage              {url}/storage/v1/object/...      (photos and music; public buckets, secret paths)
// Plain `fetch`, no packages.
import { randomBytes } from 'node:crypto'
import {
  HttpError, MAX_MUSIC, generateCode, generateRecoveryCode, hashKey, hashRecovery, newOwnerKey,
  audioType, cleanChanges
} from './validate.js'

const PHOTOS = 'museum-photos'
const MUSIC = 'museum-music'
const hex = (buffer) => buffer.toString('hex')
const hashOf = (key) => (typeof key === 'string' && key.length >= 16 && key.length <= 128 ? hex(hashKey(key)) : null)
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'audio/mpeg': 'mp3', 'audio/wav': 'wav' }

export function openSupabase({ url, serviceKey, fetchImpl = fetch } = {}) {
  if (!url || !serviceKey) throw new Error('SUPABASE_URL va SUPABASE_SECRET_KEY kerak.')
  if (serviceKey.startsWith('sb_publishable_')) {
    throw new Error("SUPABASE_SECRET_KEY ga ochiq (publishable) kalit berilgan. sb_secret_ bilan boshlanadigan kalit kerak.")
  }
  // The dashboard also shows the address with /rest/v1/ at the end; only the project's address is needed.
  const base = url.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '')
  // New keys (sb_secret_…) are not JWTs and belong in `apikey` only; the old service_role JWT goes in both.
  const headers = { apikey: serviceKey, ...(serviceKey.startsWith('sb_') ? {} : { Authorization: `Bearer ${serviceKey}` }) }

  /** Calls one SQL function. PostgREST turns the function's PTnnn errors into HTTP status nnn. */
  async function rpc(name, payload) {
    let res
    try {
      res = await fetchImpl(`${base}/rest/v1/rpc/${name}`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload })
      })
    } catch (error) {
      console.error(`Supabase ${name}:`, error.message)
      throw new HttpError(502, "Ma'lumotlar bazasiga ulanib bo'lmadi.")
    }
    const text = await res.text()
    let body = null
    try { body = text ? JSON.parse(text) : null } catch { /* not JSON */ }
    if (res.ok) return body
    if ([403, 404, 410, 413].includes(res.status)) throw new HttpError(res.status, body?.message ?? 'Xatolik.')
    console.error(`Supabase ${name} → ${res.status}:`, text.slice(0, 300))
    throw new HttpError(502, "Ma'lumotlar bazasi xatosi.")
  }

  async function storage(method, bucket, path, body, type) {
    let res
    try {
      res = await fetchImpl(`${base}/storage/v1/object/${bucket}${path ? `/${path}` : ''}`, {
        method,
        // Paths are never reused, so browsers may keep the files for a year.
        headers: { ...headers, ...(type ? { 'Content-Type': type, 'Cache-Control': 'max-age=31536000' } : { 'Content-Type': 'application/json' }) },
        body
      })
    } catch (error) {
      console.error('Supabase Storage:', error.message)
      throw new HttpError(502, 'Fayl omboriga ulanib bo‘lmadi.')
    }
    if (!res.ok) {
      console.error(`Supabase Storage ${method} ${bucket} → ${res.status}:`, (await res.text()).slice(0, 300))
      throw new HttpError(502, 'Faylni saqlab bo‘lmadi.')
    }
  }

  const upload = (bucket, path, bytes, type) => storage('POST', bucket, path, bytes, type)
  /** Best effort: a file that cannot be deleted now is only wasted space, never a wrong answer. */
  async function removeFiles(bucket, paths) {
    if (!paths?.length) return
    try {
      await storage('DELETE', bucket, '', JSON.stringify({ prefixes: paths }))
    } catch { /* already logged */ }
  }
  const publicUrl = (bucket, path) => `${base}/storage/v1/object/public/${bucket}/${path}`

  const asRecords = (photos) => photos.map((row) => {
    const { photo_path: photo, thumb_path: thumb, ver, ...record } = row
    void ver
    if (photo) record.image = publicUrl(PHOTOS, photo)
    if (thumb) record.thumbUrl = publicUrl(PHOTOS, thumb)
    return record
  })

  const asMuseum = (museum, owner) => ({
    code: museum.code,
    name: museum.name,
    author: museum.author,
    samples: museum.samples === true,
    welcome: museum.welcome ?? {},
    settings: museum.settings ?? {},
    createdAt: museum.created_at,
    music: museum.music ? { url: publicUrl(MUSIC, museum.music.path), name: museum.music.name } : null,
    owner
  })

  const asView = (data, owner = data.owner === true) => ({ museum: asMuseum(data.museum, owner), records: asRecords(data.photos) })
  const unavailable = () => new HttpError(404, 'Topilmadi.')

  return {
    async create({ name, author = '', samples, welcome }, random) {
      const ownerKey = newOwnerKey()
      const recoveryCode = generateRecoveryCode()
      for (let attempt = 0; attempt < 50; attempt++) {
        const code = generateCode(random)
        const made = await rpc('create_museum', {
          code, name, author, samples: samples === true, welcome,
          owner_hash: hex(hashKey(ownerKey)), recovery_hash: hex(hashRecovery(recoveryCode))
        })
        if (made) return { code, ownerKey, recoveryCode }
      }
      throw new HttpError(503, "Yangi havola yaratib bo'lmadi. Qayta urinib ko'ring.")
    },

    async get(code, key) {
      return asView(await rpc('get_museum', { code, key_hash: hashOf(key) }))
    },

    async isOwner(code, key) {
      return (await rpc('check_owner', { code, key_hash: hashOf(key) })).owner === true
    },

    async update(code, key, { name, author, welcome }) {
      return asView(await rpc('update_museum', { code, key_hash: hashOf(key), name, author, welcome }), true).museum
    },

    async rotateKey(code, key) {
      const ownerKey = newOwnerKey()
      await rpc('rotate_owner', { code, key_hash: hashOf(key), new_hash: hex(hashKey(ownerKey)) })
      return ownerKey
    },

    async newRecoveryCode(code, key) {
      const recoveryCode = generateRecoveryCode()
      await rpc('set_recovery', { code, key_hash: hashOf(key), recovery_hash: hex(hashRecovery(recoveryCode)) })
      return recoveryCode
    },

    async recover(code, recoveryCode) {
      const ownerKey = newOwnerKey()
      const fresh = generateRecoveryCode()
      await rpc('recover_museum', {
        code, recovery_hash: hex(hashRecovery(recoveryCode)),
        new_owner_hash: hex(hashKey(ownerKey)), new_recovery_hash: hex(hashRecovery(fresh))
      })
      return { ownerKey, recoveryCode: fresh }
    },

    /** Applies { put, remove, clear } as one unit; new files go to Storage first, under fresh secret paths. */
    async write(code, key, changes) {
      const key_hash = hashOf(key)
      const { cleaned, removals, clear } = cleanChanges(changes) // refuses bad input before anything is stored
      const { id, owner } = await rpc('check_owner', { code, key_hash })
      if (!owner) throw new HttpError(403, "Tahrirlash uchun ruxsat yo'q.")

      const uploaded = []
      const put = []
      try {
        for (const item of cleaned) {
          const row = { ...item.meta }
          if (item.deleted) { put.push(row); continue }
          const nonce = randomBytes(8).toString('hex')
          if (item.photo) {
            row.photo_path = `${id}/${item.meta.id}-${nonce}.${EXT[item.photo.type]}`
            await upload(PHOTOS, row.photo_path, item.photo.bytes, item.photo.type)
            uploaded.push(row.photo_path)
          }
          if (item.thumb) {
            row.thumb_path = `${id}/${item.meta.id}-${nonce}-t.${EXT[item.thumb.type]}`
            await upload(PHOTOS, row.thumb_path, item.thumb.bytes, item.thumb.type)
            uploaded.push(row.thumb_path)
          }
          put.push(row)
        }
        const result = await rpc('apply_photo_changes', { code, key_hash, put, remove: removals, clear })
        await removeFiles(PHOTOS, result.orphans)
        return asRecords(result.photos)
      } catch (error) {
        await removeFiles(PHOTOS, uploaded) // nothing was saved: do not leave the new files behind
        throw error
      }
    },

    /** One more try this hour? Counted in the database, because Edge Functions keep no memory between requests. */
    async allow(kind, who, max) {
      return (await rpc('take_attempt', { bucket: hex(hashKey(`${kind}|${who}`)), max })) === true
    },

    // Files are served by Supabase Storage directly; these two routes do not exist in this mode.
    photo() { throw unavailable() },
    music() { throw unavailable() },

    async setMusic(code, key, bytes, name) {
      const key_hash = hashOf(key)
      if (bytes.length > MAX_MUSIC) throw new HttpError(413, 'Musiqa fayli juda katta (25 MB gacha).')
      const type = audioType(bytes)
      if (!type) throw new HttpError(400, 'Faqat MP3 yoki WAV fayl qabul qilinadi.')
      const { id, owner } = await rpc('check_owner', { code, key_hash })
      if (!owner) throw new HttpError(403, "Tahrirlash uchun ruxsat yo'q.")
      const path = `${id}/music-${randomBytes(8).toString('hex')}.${EXT[type]}`
      await upload(MUSIC, path, bytes, type)
      try {
        const result = await rpc('set_music', { code, key_hash, path, name: String(name).slice(0, 120), type })
        await removeFiles(MUSIC, result.old_path ? [result.old_path] : [])
        return asMuseum(result.museum, true).music
      } catch (error) {
        await removeFiles(MUSIC, [path])
        throw error
      }
    },

    async clearMusic(code, key) {
      const result = await rpc('clear_music', { code, key_hash: hashOf(key) })
      await removeFiles(MUSIC, result.old_path ? [result.old_path] : [])
    },

    async remove(code, key) {
      const result = await rpc('delete_museum', { code, key_hash: hashOf(key) })
      await removeFiles(PHOTOS, result.photo_paths)
      await removeFiles(MUSIC, result.music_path ? [result.music_path] : [])
    },

    close() {}
  }
}
