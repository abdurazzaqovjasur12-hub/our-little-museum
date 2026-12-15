import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from '../server/index.js'
import { generateCode, openDb } from '../server/db.js'
import { parseSlug, slugFor, isCode } from '../src/utils/codes.js'

const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const JPEG = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0]).toString('base64')

let server, base, dir
before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'museum-'))
  mkdirSync(join(dir, 'dist/assets'), { recursive: true })
  writeFileSync(join(dir, 'dist/index.html'), '<!doctype html><title>app</title>')
  writeFileSync(join(dir, 'dist/assets/app.js'), 'console.log(1)')
  server = createServer({ dataDir: join(dir, 'data'), distDir: join(dir, 'dist') })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${server.address().port}`
})
after(() => {
  server.close()
  rmSync(dir, { recursive: true, force: true })
})

const call = (path, { method = 'GET', key, body, headers = {} } = {}) =>
  fetch(base + path, {
    method,
    headers: { ...(key ? { Authorization: `Bearer ${key}` } : {}), ...(body && typeof body === 'object' && !Buffer.isBuffer(body) ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body)
  })
const create = async (extra = {}) => (await call('/api/museums', { method: 'POST', body: { name: 'Sevgi', ...extra } })).json()

test('links: slug and code rules', () => {
  assert.equal(slugFor('a7k92'), 'sen-uchun-muzey-a7k92')
  assert.equal(parseSlug('sen-uchun-muzey-a7k92'), 'a7k92')
  assert.equal(parseSlug('Sen-Uchun-Muzey-A7K92'), 'a7k92')
  for (const bad of ['sen-uchun-muzey-', 'sen-uchun-muzey-a7k9', 'sen-uchun-muzey-a7k922', 'muzey-a7k92', 'sen-uchun-muzey-a7k9!', undefined])
    assert.equal(parseSlug(bad), null)
  assert.ok(isCode('x9b36'))
})

test('codes have five characters, with a letter and a digit', () => {
  for (let i = 0; i < 500; i++) {
    const code = generateCode()
    assert.match(code, /^(?=.*[a-z])(?=.*[0-9])[a-z0-9]{5}$/)
  }
})

test('every new museum gets its own code, and codes never repeat', async () => {
  const codes = new Set()
  for (let i = 0; i < 60; i++) codes.add((await create()).museum.code)
  assert.equal(codes.size, 60)
})

test('a colliding code is skipped, even when it belongs to a deleted museum', () => {
  const db = openDb(':memory:')
  const letters = 'abcdefghijklmnopqrstuvwxyz0123456789'
  // A "random" source that hands out the given characters one by one.
  const feed = (...codes) => {
    const queue = [...codes.join('')].map((c) => letters.indexOf(c))
    return () => queue.shift()
  }
  const first = db.create({ name: 'A', samples: false, welcome: {} }, feed('a7k92'))
  assert.equal(first.code, 'a7k92')
  db.remove(first.code, first.ownerKey)
  const second = db.create({ name: 'B', samples: false, welcome: {} }, feed('a7k92', 'p4m81'))
  assert.equal(second.code, 'p4m81')
  assert.throws(() => db.get('a7k92'), /o'chirilgan/)
  const third = db.create({ name: 'C', samples: false, welcome: {} }, feed('p4m81', 'x9b36'))
  assert.equal(third.code, 'x9b36')
  db.close()
})

test('the same address shows the same museum to everyone', async () => {
  const made = await create({ name: '  Bizning   muzey ', message: 'Salom', quote: '' })
  assert.equal(made.museum.name, 'Bizning muzey')
  assert.deepEqual(made.museum.welcome, { message: 'Salom' })
  assert.equal(made.museum.owner, true)
  assert.match(made.ownerKey, /^[A-Za-z0-9_-]{20,}$/)
  const a = await (await call(`/api/museums/${made.museum.code}`)).json()
  const b = await (await call(`/api/museums/${made.museum.code}`)).json()
  assert.deepEqual(a, b)
  assert.equal(a.museum.owner, false)
  assert.equal(a.museum.name, 'Bizning muzey')
  assert.ok(!JSON.stringify(a).includes(made.ownerKey))
})

test('museums are separate and unknown ones are 404', async () => {
  const one = await create({ name: 'Bir' })
  const two = await create({ name: 'Ikki' })
  await call(`/api/museums/${one.museum.code}/records`, { method: 'POST', key: one.ownerKey, body: { put: [{ id: 'p1', title: 'Faqat birda', slot: 0, photo: PIXEL, thumb: PIXEL }] } })
  const seen = (await (await call(`/api/museums/${two.museum.code}`)).json()).records
  assert.deepEqual(seen, [])
  assert.equal((await call('/api/museums/zzzzz')).status, 404)
  assert.equal((await call('/api/museums/not-a-code')).status, 404)
})

test('only the owner may change a museum', async () => {
  const made = await create()
  const code = made.museum.code
  const patch = (key, body) => call(`/api/museums/${code}`, { method: 'PATCH', key, body })
  assert.equal((await patch(undefined, { name: 'X' })).status, 403)
  assert.equal((await patch('wrong-key-wrong-key-1234', { name: 'X' })).status, 403)
  const ok = await patch(made.ownerKey, { name: 'Yangi nom', welcome: { quote: 'Iqtibos', evil: 'x' } })
  assert.equal(ok.status, 200)
  const after = (await (await call(`/api/museums/${code}`)).json()).museum
  assert.equal(after.name, 'Yangi nom')
  assert.deepEqual(after.welcome, { quote: 'Iqtibos' })
  assert.equal((await patch(made.ownerKey, { name: '   ' })).status, 400)
  assert.equal((await call(`/api/museums/${code}/owner`, { key: made.ownerKey })).status, 204)
  assert.equal((await call(`/api/museums/${code}/owner`, { key: 'nope' })).status, 403)
  const records = (body, key) => call(`/api/museums/${code}/records`, { method: 'POST', key, body })
  assert.equal((await records({ put: [{ id: 'p1', slot: 0 }] })).status, 403)
})

test('pictures are saved together, served with the right type, and kept when only text changes', async () => {
  const made = await create()
  const code = made.museum.code
  const write = (body) => call(`/api/museums/${code}/records`, { method: 'POST', key: made.ownerKey, body })
  let res = await write({ put: [
    { id: 'p1', title: 'Birinchi', date: 'Bahor', quote: 'Q', frame: 'qora', slot: 3, photo: JPEG, thumb: JPEG, sample: false },
    { id: 'p2', title: 'Ikkinchi', slot: 4, photo: PIXEL, thumb: PIXEL }
  ] })
  assert.equal(res.status, 200)
  let { records } = await res.json()
  assert.equal(records.length, 2)
  assert.equal(records[0].title, 'Birinchi')
  assert.match(records[0].image, new RegExp(`^/api/museums/${code}/photos/p1\\?v=1$`))
  const photo = await call(records[0].image)
  assert.equal(photo.headers.get('content-type'), 'image/jpeg')
  assert.match(photo.headers.get('cache-control'), /immutable/)
  assert.equal((await call(records[1].thumbUrl)).headers.get('content-type'), 'image/png')

  // Moving a picture to another place (text only) keeps its image.
  res = await write({ put: [{ id: 'p1', title: 'Birinchi', slot: 5, image: 'ignored' }] })
  records = (await res.json()).records
  const p1 = records.find((r) => r.id === 'p1')
  assert.equal(p1.slot, 5)
  assert.ok(p1.image && p1.thumbUrl)
  assert.equal((await call(p1.image)).status, 200)

  // A failing batch changes nothing.
  res = await write({ remove: ['p2'], put: [{ id: 'p3', slot: 999 }] })
  assert.equal(res.status, 400)
  assert.equal((await (await call(`/api/museums/${code}`)).json()).records.length, 2)

  res = await write({ clear: true, put: [{ id: 'only', slot: 1 }] })
  assert.deepEqual((await res.json()).records.map((r) => r.id), ['only'])
})

test('bad pictures are refused', async () => {
  const made = await create()
  const write = (put) => call(`/api/museums/${made.museum.code}/records`, { method: 'POST', key: made.ownerKey, body: { put } })
  assert.equal((await write([{ id: 'a', slot: 0, photo: 'data:image/png;base64,' + Buffer.from('<script>').toString('base64') }])).status, 400)
  assert.equal((await write([{ id: 'a b', slot: 0 }])).status, 400)
  assert.equal((await write([{ id: 'a', slot: 0, frame: 'neon' }])).status, 400)
})

test('music: owner uploads, everyone streams it with ranges', async () => {
  const made = await create()
  const code = made.museum.code
  const mp3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(997, 7)])
  assert.equal((await call(`/api/museums/${code}/music`, { method: 'PUT', body: mp3, headers: { 'X-File-Name': encodeURIComponent('Qo‘shiq.mp3') } })).status, 403)
  assert.equal((await call(`/api/museums/${code}/music`, { method: 'PUT', key: made.ownerKey, body: Buffer.from('not music at all') })).status, 400)
  const up = await call(`/api/museums/${code}/music`, { method: 'PUT', key: made.ownerKey, body: mp3, headers: { 'X-File-Name': encodeURIComponent('Qo‘shiq.mp3') } })
  assert.equal(up.status, 200)
  const { music } = await up.json()
  assert.equal(music.name, 'Qo‘shiq.mp3')
  const full = await call(music.url)
  assert.equal(full.headers.get('content-type'), 'audio/mpeg')
  assert.equal(full.headers.get('accept-ranges'), 'bytes')
  assert.equal((await full.arrayBuffer()).byteLength, 1000)
  const part = await call(music.url, { headers: { Range: 'bytes=10-19' } })
  assert.equal(part.status, 206)
  assert.equal(part.headers.get('content-range'), 'bytes 10-19/1000')
  assert.equal((await part.arrayBuffer()).byteLength, 10)
  assert.equal((await call(music.url, { headers: { Range: 'bytes=5000-' } })).status, 416)
  assert.equal((await (await call(`/api/museums/${code}`)).json()).museum.music.name, 'Qo‘shiq.mp3')
  assert.equal((await call(`/api/museums/${code}/music`, { method: 'DELETE', key: made.ownerKey })).status, 204)
  assert.equal((await (await call(`/api/museums/${code}`)).json()).museum.music, null)
})

test('a deleted museum is gone for good, and its link says so', async () => {
  const made = await create()
  const code = made.museum.code
  assert.equal((await call(`/api/museums/${code}`, { method: 'DELETE', key: 'x'.repeat(20) })).status, 403)
  assert.equal((await call(`/api/museums/${code}`, { method: 'DELETE', key: made.ownerKey })).status, 204)
  assert.equal((await call(`/api/museums/${code}`)).status, 410)
  assert.equal((await call(`/api/museums/${code}`, { method: 'PATCH', key: made.ownerKey, body: { name: 'Qayta' } })).status, 410)
})

test('hosting: any page address gets the app, files are served, bad files are 404', async () => {
  const home = await call('/')
  assert.equal(home.status, 200)
  const deep = await call('/sen-uchun-muzey-a7k92')
  assert.equal(deep.status, 200)
  assert.match(await deep.text(), /<title>app<\/title>/)
  assert.equal(deep.headers.get('cache-control'), 'no-cache')
  const js = await call('/assets/app.js')
  assert.match(js.headers.get('content-type'), /javascript/)
  assert.match(js.headers.get('cache-control'), /immutable/)
  assert.equal((await call('/assets/missing.js')).status, 404)
  assert.equal((await call('/api/nothing')).status, 404)
  const traversal = await fetch(base + '/..%2f..%2fpackage.json')
  assert.ok([200, 403, 404].includes(traversal.status))
  assert.ok(!(await traversal.text()).includes('"name": "our-little-museum"'))
})

// ---- Authorship, edit key and recovery ----

const post = (path, body, key) => call(path, { method: 'POST', key, body })

test('the creator is the author; the keys are given once and never appear in public answers', async () => {
  const made = await create({ name: 'Mening muzeyim', author: '  Javoxir  ' })
  assert.equal(made.museum.author, 'Javoxir')
  assert.match(made.ownerKey, /^[A-Za-z0-9_-]{30,}$/)
  assert.match(made.recoveryCode, /^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$/)
  const other = await create()
  assert.notEqual(other.ownerKey, made.ownerKey)
  assert.notEqual(other.recoveryCode, made.recoveryCode)
  const publicView = JSON.stringify(await (await call(`/api/museums/${made.museum.code}`)).json())
  const ownerView = JSON.stringify(await (await call(`/api/museums/${made.museum.code}`, { key: made.ownerKey })).json())
  for (const text of [publicView, ownerView]) {
    assert.ok(!text.includes(made.ownerKey) && !text.includes(made.recoveryCode))
    assert.ok(!/owner_hash|recovery_hash|ownerKey|recoveryCode/.test(text))
  }
  assert.match(publicView, /"author":"Javoxir"/)
})

test('only the author may change anything, checked on the server', async () => {
  const mine = await create({ name: 'Mening' })
  const theirs = await create({ name: 'Boshqaniki' })
  const code = mine.museum.code
  // The other author's key, no key and a made-up key all fail on every kind of change.
  for (const key of [theirs.ownerKey, undefined, 'x'.repeat(32)]) {
    assert.equal((await call(`/api/museums/${code}`, { method: 'PATCH', key, body: { name: 'Hack' } })).status, 403)
    assert.equal((await post(`/api/museums/${code}/records`, { put: [{ id: 'a', slot: 0 }] }, key)).status, 403)
    assert.equal((await call(`/api/museums/${code}/music`, { method: 'PUT', key, body: Buffer.from('ID3' + 'x'.repeat(50)) })).status, 403)
    assert.equal((await call(`/api/museums/${code}/music`, { method: 'DELETE', key })).status, 403)
    assert.equal((await post(`/api/museums/${code}/rotate`, {}, key)).status, 403)
    assert.equal((await post(`/api/museums/${code}/recovery`, {}, key)).status, 403)
    assert.equal((await call(`/api/museums/${code}`, { method: 'DELETE', key })).status, 403)
  }
  assert.equal((await (await call(`/api/museums/${code}`)).json()).museum.name, 'Mening')
  const ok = await call(`/api/museums/${code}`, { method: 'PATCH', key: mine.ownerKey, body: { author: 'Yangi muallif' } })
  assert.equal((await ok.json()).museum.author, 'Yangi muallif')
})

test('a leaked edit key can be replaced: the old key and old edit links stop working', async () => {
  const made = await create()
  const code = made.museum.code
  const res = await post(`/api/museums/${code}/rotate`, {}, made.ownerKey)
  assert.equal(res.status, 200)
  const { ownerKey } = await res.json()
  assert.notEqual(ownerKey, made.ownerKey)
  assert.equal((await call(`/api/museums/${code}/owner`, { key: made.ownerKey })).status, 403)
  assert.equal((await call(`/api/museums/${code}/owner`, { key: ownerKey })).status, 204)
  assert.equal((await call(`/api/museums/${code}`, { method: 'PATCH', key: made.ownerKey, body: { name: 'X' } })).status, 403)
  // The recovery code still works after a rotation.
  assert.equal((await post(`/api/museums/${code}/recover`, { recoveryCode: made.recoveryCode })).status, 200)
})

test('a lost key is recovered with the recovery code, which can be used once', async () => {
  const made = await create({ name: 'Yo‘qolgan' })
  const code = made.museum.code
  assert.equal((await post(`/api/museums/${code}/recover`, { recoveryCode: 'AAAA-BBBB-CCCC-DDDD' })).status, 403)
  assert.equal((await post(`/api/museums/${code}/recover`, {})).status, 403)
  // Case, spaces and dashes do not matter when typing the code.
  const typed = ` ${made.recoveryCode.toLowerCase().replaceAll('-', ' ')} `
  const res = await post(`/api/museums/${code}/recover`, { recoveryCode: typed })
  assert.equal(res.status, 200)
  const fresh = await res.json()
  assert.notEqual(fresh.ownerKey, made.ownerKey)
  assert.notEqual(fresh.recoveryCode, made.recoveryCode)
  assert.equal((await call(`/api/museums/${code}/owner`, { key: made.ownerKey })).status, 403) // old key is dead
  assert.equal((await call(`/api/museums/${code}/owner`, { key: fresh.ownerKey })).status, 204)
  assert.equal((await post(`/api/museums/${code}/recover`, { recoveryCode: made.recoveryCode })).status, 403) // spent
  assert.equal((await post(`/api/museums/${code}/recover`, { recoveryCode: fresh.recoveryCode })).status, 200)
})

test('a recovery code of one museum does not open another', async () => {
  const a = await create()
  const b = await create()
  assert.equal((await post(`/api/museums/${b.museum.code}/recover`, { recoveryCode: a.recoveryCode })).status, 403)
  assert.equal((await post('/api/museums/zzzzz/recover', { recoveryCode: a.recoveryCode })).status, 404)
})

test('guessing recovery codes is slowed down', async () => {
  const made = await create()
  const codes = []
  for (let i = 0; i < 10; i++) codes.push((await post(`/api/museums/${made.museum.code}/recover`, { recoveryCode: `AAAA-AAAA-AAAA-AAA${i}` })).status)
  assert.deepEqual(codes.slice(0, 8), Array(8).fill(403))
  assert.deepEqual(codes.slice(8), [429, 429])
})

test('an author can make a new recovery code, which replaces the old one', async () => {
  const made = await create()
  const code = made.museum.code
  const res = await post(`/api/museums/${code}/recovery`, {}, made.ownerKey)
  const { recoveryCode } = await res.json()
  assert.notEqual(recoveryCode, made.recoveryCode)
  assert.equal((await post(`/api/museums/${code}/recover`, { recoveryCode: made.recoveryCode })).status, 403)
  assert.equal((await post(`/api/museums/${code}/recover`, { recoveryCode })).status, 200)
})

test('museums made before recovery codes existed get the new columns and can create a code', async () => {
  const { DatabaseSync } = await import('node:sqlite')
  const old = mkdtempSync(join(tmpdir(), 'old-'))
  const raw = new DatabaseSync(join(old, 'museums.db'))
  raw.exec(`CREATE TABLE museums (code TEXT PRIMARY KEY, name TEXT NOT NULL, owner_hash BLOB NOT NULL,
    samples INTEGER NOT NULL DEFAULT 0, welcome TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL,
    deleted_at INTEGER, music BLOB, music_type TEXT, music_name TEXT, music_ver INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE records (museum TEXT NOT NULL REFERENCES museums(code) ON DELETE CASCADE, id TEXT NOT NULL,
    meta TEXT NOT NULL, photo BLOB, photo_type TEXT, thumb BLOB, thumb_type TEXT, ver INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (museum, id));`)
  const { createHash } = await import('node:crypto')
  const key = 'old-museum-key-0123456789'
  raw.prepare('INSERT INTO museums (code, name, owner_hash, created_at) VALUES (?,?,?,?)')
    .run('o1d11', 'Eski', createHash('sha256').update(key).digest(), 1)
  raw.close()
  const db = openDb(old)
  assert.equal(db.get('o1d11', key).museum.owner, true)
  assert.equal(db.get('o1d11', key).museum.author, '')
  assert.throws(() => db.recover('o1d11', 'AAAA-AAAA-AAAA-AAAA'), /tiklash kodi yo'q/)
  const fresh = db.newRecoveryCode('o1d11', key)
  assert.equal(db.recover('o1d11', fresh).ownerKey.length > 20, true)
  db.close()
  rmSync(old, { recursive: true, force: true })
})

test('the app page cannot be framed and sends no referrer', async () => {
  const page = await call('/sen-uchun-muzey-a7k92')
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/)
  assert.equal(page.headers.get('referrer-policy'), 'no-referrer')
})
