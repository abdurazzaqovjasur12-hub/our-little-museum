// The store of the serverless site: one museum per browser, kept in IndexedDB on the visitor's own
// device. Offers the same calls as utils/api.js, so the gallery and the music player work with either.
import { pickWelcome, cleanName } from './content.js'

const DB_NAME = 'olm-local'
const MUSEUM = 'museum'
const MUSIC = 'music'

let opening = null
function open() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('records', { keyPath: 'id' }) // pictures, with their Blobs
      request.result.createObjectStore('kv') // MUSEUM: { name, author, welcome }, MUSIC: { blob, name }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  opening.catch(() => (opening = null)) // try again next time
  return opening
}

function explain(error) {
  return new Error(
    error?.name === 'QuotaExceededError'
      ? "Brauzer xotirasida joy qolmadi. Bir nechta suratni o'chirib, qayta urinib ko'ring."
      : "Brauzer xotirasiga saqlab bo'lmadi. Maxfiy (inkognito) rejimda bo'lsangiz, oddiy oynada oching."
  )
}

const result = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

/** Runs `work(records, kv)` in one transaction: either everything is saved or nothing. */
async function change(work) {
  try {
    const db = await open()
    const transaction = db.transaction(['records', 'kv'], 'readwrite')
    const finished = new Promise((resolve, reject) => {
      transaction.oncomplete = resolve
      transaction.onabort = () => reject(transaction.error)
    })
    finished.catch(() => {}) // reported by the await below
    const value = await work(transaction.objectStore('records'), transaction.objectStore('kv'))
    await finished
    navigator.storage?.persist?.().catch(() => {}) // ask the browser not to clear the museum by itself
    return value
  } catch (error) {
    throw explain(error)
  }
}

// Addresses of stored files. One address per file, released when the file is replaced or deleted.
const urls = new Map() // name → { blob, url }
function urlFor(name, blob) {
  const known = urls.get(name)
  if (known && known.blob === blob) return known.url
  if (known) URL.revokeObjectURL(known.url)
  urls.delete(name)
  if (!blob) return undefined
  const url = URL.createObjectURL(blob)
  urls.set(name, { blob, url })
  return url
}

// Pictures as last read or written. Keeps the same Blob objects, so addresses stay the same too.
let pictures = new Map()

function show() {
  for (const name of [...urls.keys()]) {
    const id = /^(?:photo|thumb):(.+)$/.exec(name)?.[1]
    if (id && !pictures.has(id)) urlFor(name, null)
  }
  return [...pictures.values()].map(({ photo, thumb, ...record }) => {
    const image = urlFor(`photo:${record.id}`, photo)
    const thumbUrl = urlFor(`thumb:${record.id}`, thumb)
    return { ...record, ...(image ? { image } : {}), ...(thumbUrl ? { thumbUrl } : {}) }
  })
}

/** The museum of this browser. `defaults`: { name, author } until the visitor chooses their own. */
export async function loadMuseum(defaults) {
  let saved, music
  try {
    const transaction = (await open()).transaction(['records', 'kv'])
    const [list, museum, song] = await Promise.all([
      result(transaction.objectStore('records').getAll()),
      result(transaction.objectStore('kv').get(MUSEUM)),
      result(transaction.objectStore('kv').get(MUSIC))
    ])
    pictures = new Map(list.map((record) => [record.id, record]))
    saved = museum
    music = song
  } catch {
    // No storage (private browsing): the museum opens empty, and saving explains the problem.
  }
  return {
    museum: {
      code: 'local',
      samples: false,
      welcome: {},
      ...defaults,
      ...saved,
      music: music ? { url: urlFor(MUSIC, music.blob), name: music.name } : null
    },
    records: show()
  }
}

export async function writeRecords(code, key, { put = [], remove = [], clear = false }) {
  const next = clear ? new Map() : new Map(pictures)
  for (const id of remove) next.delete(id)
  for (const { image, thumbUrl, ...record } of put) {
    if (record.deleted) {
      next.set(record.id, record)
      continue
    }
    const before = next.get(record.id)
    const saved = { ...record, photo: record.photo ?? before?.photo, thumb: record.thumb ?? before?.thumb }
    if (!saved.photo && image?.startsWith('./photos/')) saved.image = image // a file that comes with the site
    next.set(record.id, saved)
  }
  await change((records) => {
    if (clear) records.clear()
    for (const id of remove) records.delete(id)
    for (const { id } of put) records.put(next.get(id))
  })
  pictures = next
  return show()
}

export async function updateMuseum(code, key, patch) {
  const museum = await change(async (records, kv) => {
    const saved = { ...(await result(kv.get(MUSEUM))) }
    if (patch.name !== undefined) saved.name = cleanName(patch.name)
    if (patch.author !== undefined) saved.author = cleanName(patch.author)
    if (patch.welcome !== undefined) saved.welcome = pickWelcome(patch.welcome)
    kv.put(saved, MUSEUM)
    return saved
  })
  return { museum }
}

export async function uploadMusic(code, key, file) {
  await change((records, kv) => void kv.put({ blob: file, name: file.name }, MUSIC))
  return { url: urlFor(MUSIC, file), name: file.name }
}

export async function deleteMusic() {
  await change((records, kv) => void kv.delete(MUSIC))
  urlFor(MUSIC, null)
}
