// Talks to the museum server. Every museum lives on the server under its own code, so
// everyone who opens the same address sees the same museum.
import { blobToDataUrl } from './image.js'

const BASE = String(import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

/** Server paths (images, music) as addresses the page can load. */
// Files stored in Supabase Storage already come as full https addresses; our own server's come as paths.
export const assetUrl = (path) => (path && !/^https?:\/\//i.test(path) ? `${BASE}${path}` : path)

async function call(path, { method = 'GET', key, json, body, headers = {}, keepalive = false } = {}) {
  let response
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      keepalive,
      headers: {
        ...(key ? { Authorization: `Bearer ${key}` } : {}),
        ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers
      },
      body: json !== undefined ? JSON.stringify(json) : body
    })
  } catch {
    throw new ApiError(0, "Serverga ulanib bo'lmadi. Internetni tekshiring.")
  }
  if (!response.ok) {
    let message = ''
    try {
      message = (await response.json()).error
    } catch {
      // Not a JSON answer.
    }
    throw new ApiError(response.status, message || `Xatolik yuz berdi (${response.status}).`)
  }
  return response.status === 204 ? null : response.json()
}

function recordsFromServer(records) {
  return records.map((record) => ({
    ...record,
    image: assetUrl(record.image),
    thumbUrl: assetUrl(record.thumbUrl)
  }))
}

function museumFromServer(museum) {
  return museum.music ? { ...museum, music: { ...museum.music, url: assetUrl(museum.music.url) } } : museum
}

export async function createMuseum(form) {
  const data = await call('/api/museums', { method: 'POST', json: form })
  return { museum: museumFromServer(data.museum), ownerKey: data.ownerKey, recoveryCode: data.recoveryCode }
}

/** Trades the recovery code for a new edit key (and a new recovery code: the old one is spent). */
export const recoverAccess = (code, recoveryCode) =>
  call(`/api/museums/${code}/recover`, { method: 'POST', json: { recoveryCode } })

/** A new edit key; the old key and old edit links stop working. */
export async function rotateKey(code, key) {
  return (await call(`/api/museums/${code}/rotate`, { method: 'POST', key, json: {} })).ownerKey
}

export async function newRecoveryCode(code, key) {
  return (await call(`/api/museums/${code}/recovery`, { method: 'POST', key, json: {} })).recoveryCode
}

/** `key` is optional; with the right one the answer says museum.owner = true. */
export async function getMuseum(code, key) {
  const data = await call(`/api/museums/${code}`, { key })
  return { museum: museumFromServer(data.museum), records: recordsFromServer(data.records) }
}

export async function isOwnerKey(code, key) {
  try {
    await call(`/api/museums/${code}/owner`, { key })
    return true
  } catch (error) {
    if (error instanceof ApiError && error.status !== 0 && error.status < 500) return false
    throw error
  }
}

export const updateMuseum = (code, key, patch, options = {}) =>
  call(`/api/museums/${code}`, { method: 'PATCH', key, json: patch, ...options })

export const deleteMuseum = (code, key) => call(`/api/museums/${code}`, { method: 'DELETE', key })

/** Saves { put, remove, clear } in one step. New pictures are Blobs; they travel as data URLs. */
export async function writeRecords(code, key, { put = [], remove = [], clear = false }) {
  const records = await Promise.all(
    put.map(async (record) => {
      const out = { ...record }
      delete out.image // the server already keeps the picture it has
      delete out.thumbUrl
      for (const field of ['photo', 'thumb']) {
        if (out[field] instanceof Blob) out[field] = await blobToDataUrl(out[field])
        else delete out[field]
      }
      return out
    })
  )
  const data = await call(`/api/museums/${code}/records`, { method: 'POST', key, json: { put: records, remove, clear } })
  return recordsFromServer(data.records)
}

export async function uploadMusic(code, key, file) {
  const data = await call(`/api/museums/${code}/music`, {
    method: 'PUT',
    key,
    body: file,
    headers: { 'Content-Type': file.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) }
  })
  return { ...data.music, url: assetUrl(data.music.url) }
}

export const deleteMusic = (code, key) => call(`/api/museums/${code}/music`, { method: 'DELETE', key })
