// SQLite storage for museums. Uses Node's built-in `node:sqlite`, so the server needs no packages.
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { randomInt, timingSafeEqual } from 'node:crypto'
import {
  HttpError, MAX_RECORDS, MAX_MUSIC, generateCode, generateRecoveryCode, hashKey, hashRecovery,
  newOwnerKey, audioType, cleanChanges
} from './validate.js'
export { HttpError, MAX_RECORDS, MAX_MUSIC, generateCode, generateRecoveryCode, normalizeRecoveryCode, imageType, audioType } from './validate.js'

export function openDb(dir) {
  let file = ':memory:'
  if (dir !== ':memory:') {
    mkdirSync(dir, { recursive: true })
    file = join(dir, 'museums.db')
  }
  const db = new DatabaseSync(file)
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    -- A deleted museum keeps its row (and so its code), so a code is never given out twice.
    CREATE TABLE IF NOT EXISTS museums (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      owner_hash BLOB NOT NULL,
      author TEXT NOT NULL DEFAULT '',
      recovery_hash BLOB,
      samples INTEGER NOT NULL DEFAULT 0,
      welcome TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL,
      deleted_at INTEGER,
      music BLOB,
      music_type TEXT,
      music_name TEXT,
      music_ver INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS records (
      museum TEXT NOT NULL REFERENCES museums(code) ON DELETE CASCADE,
      id TEXT NOT NULL,
      meta TEXT NOT NULL,
      photo BLOB,
      photo_type TEXT,
      thumb BLOB,
      thumb_type TEXT,
      ver INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (museum, id)
    );
  `)

  // Databases made before authors and recovery codes existed get the new columns.
  const columns = db.prepare('PRAGMA table_info(museums)').all().map((column) => column.name)
  if (!columns.includes('author')) db.exec("ALTER TABLE museums ADD COLUMN author TEXT NOT NULL DEFAULT ''")
  if (!columns.includes('recovery_hash')) db.exec('ALTER TABLE museums ADD COLUMN recovery_hash BLOB')

  const q = {
    insertMuseum: db.prepare(`INSERT INTO museums (code, name, author, owner_hash, recovery_hash, samples, welcome, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`),
    setOwner: db.prepare('UPDATE museums SET owner_hash = ? WHERE code = ?'),
    setAccess: db.prepare('UPDATE museums SET owner_hash = ?, recovery_hash = ? WHERE code = ?'),
    setRecovery: db.prepare('UPDATE museums SET recovery_hash = ? WHERE code = ?'),
    recoveryHash: db.prepare('SELECT recovery_hash FROM museums WHERE code = ?'),
    museum: db.prepare('SELECT code, name, author, owner_hash, samples, welcome, created_at, deleted_at, music_type, music_name, music_ver, music IS NOT NULL AS has_music FROM museums WHERE code = ?'),
    music: db.prepare('SELECT music, music_type, music_name FROM museums WHERE code = ? AND deleted_at IS NULL'),
    setMusic: db.prepare('UPDATE museums SET music = ?, music_type = ?, music_name = ?, music_ver = music_ver + 1 WHERE code = ?'),
    clearMusic: db.prepare('UPDATE museums SET music = NULL, music_type = NULL, music_name = NULL, music_ver = music_ver + 1 WHERE code = ?'),
    records: db.prepare('SELECT id, meta, photo IS NOT NULL AS has_photo, thumb IS NOT NULL AS has_thumb, ver FROM records WHERE museum = ? ORDER BY rowid'),
    record: db.prepare('SELECT ver FROM records WHERE museum = ? AND id = ?'),
    upsert: db.prepare(`INSERT INTO records (museum, id, meta, ver) VALUES (?, ?, ?, 1)
      ON CONFLICT (museum, id) DO UPDATE SET meta = excluded.meta, ver = ver + 1`),
    setPhoto: db.prepare('UPDATE records SET photo = ?, photo_type = ? WHERE museum = ? AND id = ?'),
    setThumb: db.prepare('UPDATE records SET thumb = ?, thumb_type = ? WHERE museum = ? AND id = ?'),
    dropBlobs: db.prepare('UPDATE records SET photo = NULL, photo_type = NULL, thumb = NULL, thumb_type = NULL WHERE museum = ? AND id = ?'),
    removeRecord: db.prepare('DELETE FROM records WHERE museum = ? AND id = ?'),
    clearRecords: db.prepare('DELETE FROM records WHERE museum = ?'),
    count: db.prepare('SELECT COUNT(*) AS n FROM records WHERE museum = ?'),
    blob: db.prepare('SELECT photo, photo_type, thumb, thumb_type FROM records WHERE museum = ? AND id = ?'),
    update: db.prepare('UPDATE museums SET name = ?, author = ?, welcome = ? WHERE code = ?'),
    retire: db.prepare("UPDATE museums SET deleted_at = ?, name = '', welcome = '{}', music = NULL, music_type = NULL, music_name = NULL WHERE code = ?")
  }

  function transaction(work) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = work()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  /** The museum, or an HttpError: 404 if there is none, 410 if it was deleted. */
  function find(code) {
    const row = q.museum.get(code)
    if (!row) throw new HttpError(404, 'Bunday muzey topilmadi.')
    if (row.deleted_at) throw new HttpError(410, "Bu muzey o'chirilgan.")
    return row
  }

  function isOwner(row, key) {
    if (typeof key !== 'string' || key.length < 16 || key.length > 128) return false
    return timingSafeEqual(hashKey(key), Buffer.from(row.owner_hash))
  }

  function requireOwner(code, key) {
    const row = find(code)
    if (!isOwner(row, key)) throw new HttpError(403, "Tahrirlash uchun ruxsat yo'q.")
    return row
  }

  const assetPath = (code, kind, id, ver) => `/api/museums/${code}/${kind}/${id}?v=${ver}`

  function records(code) {
    return q.records.all(code).map((row) => {
      const record = JSON.parse(row.meta)
      if (row.has_photo) record.image = assetPath(code, 'photos', row.id, row.ver)
      if (row.has_thumb) record.thumbUrl = assetPath(code, 'thumbs', row.id, row.ver)
      return record
    })
  }

  function view(row, owner) {
    return {
      code: row.code,
      name: row.name,
      author: row.author,
      samples: row.samples === 1,
      welcome: JSON.parse(row.welcome),
      createdAt: row.created_at,
      music: row.has_music
        ? { url: `/api/museums/${row.code}/music?v=${row.music_ver}`, name: row.music_name }
        : null,
      owner
    }
  }

  return {
    /** Creates a museum with a code that no museum, even a deleted one, has ever had. */
    create({ name, author = '', samples, welcome }, random = randomInt) {
      const ownerKey = newOwnerKey()
      const recoveryCode = generateRecoveryCode()
      for (let attempt = 0; attempt < 50; attempt++) {
        const code = generateCode(random)
        try {
          q.insertMuseum.run(code, name, author, hashKey(ownerKey), hashRecovery(recoveryCode), samples ? 1 : 0,
            JSON.stringify(welcome), Date.now())
          return { code, ownerKey, recoveryCode }
        } catch (error) {
          if (!String(error?.message).includes('UNIQUE')) throw error
        }
      }
      throw new HttpError(503, "Yangi havola yaratib bo'lmadi. Qayta urinib ko'ring.")
    },

    get(code, key) {
      const row = find(code)
      return { museum: view(row, isOwner(row, key)), records: records(code) }
    },

    isOwner(code, key) {
      return isOwner(find(code), key)
    },

    update(code, key, { name, author, welcome }) {
      const row = requireOwner(code, key)
      q.update.run(name ?? row.name, author ?? row.author, JSON.stringify(welcome ?? JSON.parse(row.welcome)), code)
      return view(find(code), true)
    },

    /** A new edit key; every older key and edit link stops working at once. */
    rotateKey(code, key) {
      requireOwner(code, key)
      const ownerKey = newOwnerKey()
      q.setOwner.run(hashKey(ownerKey), code)
      return ownerKey
    },

    /** A new recovery code (for museums that have none, or whose code was lost). */
    newRecoveryCode(code, key) {
      requireOwner(code, key)
      const recoveryCode = generateRecoveryCode()
      q.setRecovery.run(hashRecovery(recoveryCode), code)
      return recoveryCode
    },

    /** The recovery code is spent: it gives a new edit key and a fresh recovery code. */
    recover(code, recoveryCode) {
      find(code)
      const stored = q.recoveryHash.get(code)?.recovery_hash
      if (!stored) {
        throw new HttpError(403, "Bu muzeyda tiklash kodi yo'q. Muallif tahrirlash havolasi bilan kirib, yangi kod yaratishi kerak.")
      }
      const given = hashRecovery(recoveryCode)
      if (!timingSafeEqual(given, Buffer.from(stored))) throw new HttpError(403, "Tiklash kodi noto'g'ri.")
      const ownerKey = newOwnerKey()
      const fresh = generateRecoveryCode()
      q.setAccess.run(hashKey(ownerKey), hashRecovery(fresh), code)
      return { ownerKey, recoveryCode: fresh }
    },

    /** Applies { put, remove, clear } as one unit: everything is saved, or nothing. */
    write(code, key, { put = [], remove = [], clear = false }) {
      requireOwner(code, key)
      const { cleaned, removals } = cleanChanges({ put, remove, clear })
      transaction(() => {
        if (clear) q.clearRecords.run(code)
        for (const id of removals) q.removeRecord.run(code, id)
        for (const item of cleaned) {
          q.upsert.run(code, item.meta.id, JSON.stringify(item.meta))
          if (item.deleted) q.dropBlobs.run(code, item.meta.id)
          if (item.photo) q.setPhoto.run(item.photo.bytes, item.photo.type, code, item.meta.id)
          if (item.thumb) q.setThumb.run(item.thumb.bytes, item.thumb.type, code, item.meta.id)
        }
        if (q.count.get(code).n > MAX_RECORDS) throw new HttpError(413, "Muzeyda suratlar juda ko'p.")
      })
      return records(code)
    },

    photo(code, id, kind) {
      find(code)
      const row = q.blob.get(code, id)
      const bytes = kind === 'thumb' ? row?.thumb : row?.photo
      if (!bytes) throw new HttpError(404, 'Rasm topilmadi.')
      return { bytes: Buffer.from(bytes), type: kind === 'thumb' ? row.thumb_type : row.photo_type }
    },

    setMusic(code, key, bytes, name) {
      requireOwner(code, key)
      if (bytes.length > MAX_MUSIC) throw new HttpError(413, 'Musiqa fayli juda katta (25 MB gacha).')
      const type = audioType(bytes)
      if (!type) throw new HttpError(400, 'Faqat MP3 yoki WAV fayl qabul qilinadi.')
      q.setMusic.run(bytes, type, name.slice(0, 120), code)
      return view(find(code), true).music
    },

    clearMusic(code, key) {
      requireOwner(code, key)
      q.clearMusic.run(code)
    },

    music(code) {
      find(code)
      const row = q.music.get(code)
      if (!row?.music) throw new HttpError(404, 'Musiqa topilmadi.')
      return { bytes: Buffer.from(row.music), type: row.music_type }
    },

    /** Removes everything of the museum but keeps its code reserved forever. */
    remove(code, key) {
      requireOwner(code, key)
      transaction(() => {
        q.clearRecords.run(code)
        q.retire.run(Date.now(), code)
      })
    },

    close: () => db.close()
  }
}
