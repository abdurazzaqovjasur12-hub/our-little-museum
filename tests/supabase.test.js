// The Supabase store, tested against a REAL Postgres running the real migration.
// Supabase itself is replaced by a small fake gateway that does what PostgREST and Storage do:
//   POST /rest/v1/rpc/<fn>   → runs the SQL function as `service_role`, turning SQLSTATE PTnnn into HTTP nnn
//   /storage/v1/object/...   → an in-memory bucket store
// Skipped when no local PostgreSQL is installed.
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { existsSync, mkdtempSync, mkdirSync, rmSync, chmodSync, chownSync, readFileSync } from 'node:fs'
import { execFileSync, spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from '../server/index.js'
import { openSupabase } from '../server/supabase.js'

const PG = ['/usr/lib/postgresql/16/bin', '/usr/lib/postgresql/15/bin', '/usr/lib/postgresql/17/bin'].find((d) => existsSync(join(d, 'pg_ctl')))
const skip = PG ? false : 'PostgreSQL is not installed here'
const KEY = 'test-service-key-not-real'
const JPEG = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0]).toString('base64')
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

let dir, sock, port, gateway, gatewayUrl, server, base
const bucket = new Map() // 'bucket/path' → { bytes, type }
const gatewayLog = []

const asPostgres = (cmd, args) => (process.getuid?.() === 0 ? ['su', ['postgres', '-c', [cmd, ...args].map((a) => `'${a}'`).join(' ')]] : [cmd, args])

function sh(cmd, args) {
  const [c, a] = asPostgres(cmd, args)
  return execFileSync(c, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
}

/** Runs SQL as a given role; resolves { out } or { error, code } (SQLSTATE). The payload goes in as a psql variable. */
function sql(role, statement, payload) {
  return new Promise((resolve) => {
    const script = `\\set ON_ERROR_STOP on\n\\set VERBOSITY verbose\nset role ${role};\n${statement}\n`
    const args = ['-h', sock, '-p', String(port), '-U', 'postgres', '-d', 'museums', '-X', '-q', '-tA', '-f', '-']
    if (payload !== undefined) args.push('-v', `p=${JSON.stringify(payload)}`)
    const child = spawn(join(PG, 'psql'), args)
    let out = ''
    let err = ''
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (err += d))
    child.on('close', (status) => {
      if (status === 0) return resolve({ out: out.trim() })
      const m = /ERROR:\s+(\w{5}):\s*(.*)/.exec(err)
      resolve({ error: m?.[2] ?? err, code: m?.[1] ?? '' })
    })
    child.stdin.end(script)
  })
}

const readBody = async (req) => {
  const chunks = []
  for await (const c of req) chunks.push(c)
  return Buffer.concat(chunks)
}

before(async () => {
  if (skip) return
  dir = mkdtempSync(join(tmpdir(), 'olm-pg-'))
  const data = join(dir, 'data')
  sock = join(dir, 'sock')
  port = 54000 + Math.floor(Math.random() * 900)
  mkdirSync(sock)
  if (process.getuid?.() === 0) for (const d of [dir, sock]) { chmodSync(d, 0o777); chownSync(d, 41, 41) }
  if (process.getuid?.() === 0) {
    const uid = Number(execFileSync('id', ['-u', 'postgres'], { encoding: 'utf8' }))
    for (const d of [dir, sock]) chownSync(d, uid, uid)
  }
  sh(join(PG, 'initdb'), ['-D', data, '-U', 'postgres', '--auth=trust', '-E', 'UTF8'])
  sh(join(PG, 'pg_ctl'), ['-D', data, '-o', `-p ${port} -k ${sock} -c listen_addresses=`, '-l', join(dir, 'log'), '-w', 'start'])
  sh(join(PG, 'createdb'), ['-h', sock, '-p', String(port), '-U', 'postgres', 'museums'])
  for (const file of ['tests/helpers/supabase-stub.sql', ...['supabase/migrations/20261214000000_museums_and_photos.sql', 'supabase/migrations/20261215000000_attempts.sql']]) {
    execFileSync(join(PG, 'psql'), ['-h', sock, '-p', String(port), '-U', 'postgres', '-d', 'museums', '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-f', join(import.meta.dirname, '..', file)], { stdio: ['ignore', 'ignore', 'pipe'] })
  }

  gateway = http.createServer(async (req, res) => {
    const reply = (status, body, type = 'application/json') => {
      res.writeHead(status, { 'Content-Type': type })
      res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body))
    }
    const url = new URL(req.url, 'http://x')
    gatewayLog.push(`${req.method} ${url.pathname}`)
    const public_ = url.pathname.startsWith('/storage/v1/object/public/')
    if (!public_ && (req.headers.apikey !== KEY || req.headers.authorization !== `Bearer ${KEY}`)) return reply(401, { message: 'Invalid API key' })
    const rpc = /^\/rest\/v1\/rpc\/(\w+)$/.exec(url.pathname)
    if (rpc) {
      const body = JSON.parse((await readBody(req)).toString())
      const result = await sql('service_role', `select public.${rpc[1]}((:'p'::jsonb)->'payload');`, body)
      if (result.error !== undefined) {
        const status = /^PT(\d{3})$/.test(result.code) ? Number(result.code.slice(2)) : 400
        return reply(status, { message: result.error, code: result.code })
      }
      return reply(200, result.out || 'null')
    }
    const put = /^\/storage\/v1\/object\/([\w-]+)\/(.+)$/.exec(url.pathname)
    if (put && req.method === 'POST') {
      const id = `${put[1]}/${decodeURIComponent(put[2])}`
      if (bucket.has(id)) return reply(409, { message: 'exists' })
      bucket.set(id, { bytes: await readBody(req), type: req.headers['content-type'] })
      return reply(200, { Key: id })
    }
    const del = /^\/storage\/v1\/object\/([\w-]+)$/.exec(url.pathname)
    if (del && req.method === 'DELETE') {
      for (const path of JSON.parse((await readBody(req)).toString()).prefixes) bucket.delete(`${del[1]}/${path}`)
      return reply(200, [])
    }
    const get = /^\/storage\/v1\/object\/public\/([\w-]+)\/(.+)$/.exec(url.pathname)
    if (get && req.method === 'GET') {
      const file = bucket.get(`${get[1]}/${decodeURIComponent(get[2])}`)
      return file ? reply(200, file.bytes, file.type) : reply(404, { message: 'not found' })
    }
    reply(404, { message: 'no such route' })
  })
  await new Promise((resolve) => gateway.listen(0, '127.0.0.1', resolve))
  gatewayUrl = `http://127.0.0.1:${gateway.address().port}`

  server = createServer({ distDir: join(dir, 'dist'), store: openSupabase({ url: gatewayUrl, serviceKey: KEY }) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${server.address().port}`
})

after(() => {
  if (skip) return
  server?.close()
  gateway?.close()
  try { sh(join(PG, 'pg_ctl'), ['-D', join(dir, 'data'), '-m', 'immediate', 'stop']) } catch { /* already stopped */ }
  rmSync(dir, { recursive: true, force: true })
})

const call = (path, { method = 'GET', key, body, headers = {} } = {}) =>
  fetch(base + path, {
    method,
    headers: { ...(key ? { Authorization: `Bearer ${key}` } : {}), ...(body && typeof body === 'object' && !Buffer.isBuffer(body) ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body)
  })
const create = async (extra = {}) => (await call('/api/museums', { method: 'POST', body: { name: 'Sevgi', ...extra } })).json()
const write = (code, key, body) => call(`/api/museums/${code}/records`, { method: 'POST', key, body })
const photo = (id, extra = {}) => ({ id, title: 'Rasm', date: 'Bahor', quote: 'Eslayman', frame: 'qora', slot: 2, photo: JPEG, thumb: PNG, ...extra })

test('supabase: a museum gets its own code and keeps its own data', { skip }, async () => {
  const a = await create({ name: 'Birinchi', author: 'Ali' })
  const b = await create({ name: 'Ikkinchi' })
  assert.match(a.museum.code, /^[a-z0-9]{5}$/)
  assert.notEqual(a.museum.code, b.museum.code)
  assert.equal(a.museum.owner, true)
  assert.equal(a.museum.author, 'Ali')
  assert.ok(a.ownerKey && a.recoveryCode)

  assert.equal((await write(a.museum.code, a.ownerKey, { put: [photo('p1')] })).status, 200)
  const viewA = await (await call(`/api/museums/${a.museum.code}`)).json()
  const viewB = await (await call(`/api/museums/${b.museum.code}`)).json()
  assert.equal(viewA.records.length, 1)
  assert.equal(viewB.records.length, 0, "one museum's pictures never appear in another")
  assert.equal(viewA.museum.owner, false)
  assert.equal(viewA.museum.name, 'Birinchi')
  assert.equal(viewB.museum.name, 'Ikkinchi')
})

test('supabase: the public answer holds no key, no hash, and the service key never leaves the server', { skip }, async () => {
  const m = await create()
  await write(m.museum.code, m.ownerKey, { put: [photo('p1')] })
  const text = await (await call(`/api/museums/${m.museum.code}`)).text()
  for (const secret of [m.ownerKey, m.recoveryCode, KEY, 'owner_hash', 'recovery_hash', 'key_hash']) {
    assert.ok(!text.includes(secret), `public answer must not contain ${secret}`)
  }
  assert.ok(!JSON.stringify(m.museum).includes(KEY))
})

test('supabase: pictures go to Storage under secret paths and are read back from there', { skip }, async () => {
  const m = await create()
  const res = await write(m.museum.code, m.ownerKey, { put: [photo('p1', { slot: 4 })] })
  const { records } = await res.json()
  assert.equal(records.length, 1)
  assert.equal(records[0].title, 'Rasm')
  assert.equal(records[0].quote, 'Eslayman')
  assert.equal(records[0].slot, 4)
  assert.ok(records[0].image.startsWith(`${gatewayUrl}/storage/v1/object/public/museum-photos/`))
  assert.ok(records[0].thumbUrl.includes('/museum-photos/'))
  assert.ok(!('photo_path' in records[0]))
  const image = await fetch(records[0].image)
  assert.equal(image.status, 200)
  assert.equal(image.headers.get('content-type'), 'image/jpeg')
  assert.equal((await fetch(records[0].thumbUrl)).headers.get('content-type'), 'image/png')
})

test('supabase: replacing and deleting pictures leaves no orphan files', { skip }, async () => {
  const m = await create()
  const first = (await (await write(m.museum.code, m.ownerKey, { put: [photo('p1')] })).json()).records[0]
  const second = (await (await write(m.museum.code, m.ownerKey, { put: [photo('p1', { photo: PNG, thumb: JPEG })] })).json()).records[0]
  assert.notEqual(first.image, second.image)
  assert.equal((await fetch(first.image)).status, 404, 'the replaced file is removed from Storage')
  assert.equal((await fetch(second.image)).status, 200)
  // text-only change keeps the files
  const third = (await (await write(m.museum.code, m.ownerKey, { put: [{ id: 'p1', title: 'Yangi', slot: 2, frame: 'qora' }] })).json()).records[0]
  assert.equal(third.title, 'Yangi')
  assert.equal(third.image, second.image)
  assert.equal((await fetch(second.image)).status, 200)
  // removal
  await write(m.museum.code, m.ownerKey, { remove: ['p1'] })
  assert.equal((await fetch(second.image)).status, 404)
  assert.equal((await (await call(`/api/museums/${m.museum.code}`)).json()).records.length, 0)
})

test('supabase: a failed save keeps nothing (files and rows)', { skip }, async () => {
  const m = await create()
  const before = [...bucket.keys()].length
  const res = await write(m.museum.code, m.ownerKey, { put: [photo('ok'), photo('bad', { slot: 999 })] })
  assert.equal(res.status, 400)
  assert.equal([...bucket.keys()].length, before, 'nothing was uploaded for a refused request')
  assert.equal((await (await call(`/api/museums/${m.museum.code}`)).json()).records.length, 0)
  // the database refuses too far: too many pictures
  const many = Array.from({ length: 121 }, (_, i) => ({ id: `r${i}`, slot: i % 10, title: 't' }))
  assert.equal((await write(m.museum.code, m.ownerKey, { put: many })).status, 400)
  const sixty = (n, from) => Array.from({ length: n }, (_, i) => ({ id: `r${from + i}`, slot: i % 10, title: 't' }))
  assert.equal((await write(m.museum.code, m.ownerKey, { put: sixty(100, 0) })).status, 200)
  assert.equal((await write(m.museum.code, m.ownerKey, { put: [...sixty(19, 100), photo('extra')] })).status, 200)
  const over = await write(m.museum.code, m.ownerKey, { put: [photo('over1')] })
  assert.equal(over.status, 413, 'the 121st picture is refused by the database')
  assert.ok(![...bucket.keys()].some((k) => k.includes('over1')), 'and its files are removed again')
})

test('supabase: only the author edits — checked by the database function, not only by the server', { skip }, async () => {
  const a = await create()
  const b = await create()
  for (const key of [undefined, 'x'.repeat(32), b.ownerKey]) {
    assert.equal((await write(a.museum.code, key, { put: [photo('p1')] })).status, 403)
    assert.equal((await call(`/api/museums/${a.museum.code}`, { method: 'PATCH', key, body: { name: 'Hack' } })).status, 403)
    assert.equal((await call(`/api/museums/${a.museum.code}`, { method: 'DELETE', key })).status, 403)
    assert.equal((await call(`/api/museums/${a.museum.code}/music`, { method: 'PUT', key, body: Buffer.from('ID3....'), headers: { 'X-File-Name': 'a.mp3' } })).status, 403)
  }
  assert.equal((await call(`/api/museums/${a.museum.code}/owner`, { key: a.ownerKey })).status, 204)
  assert.equal((await call(`/api/museums/${a.museum.code}/owner`, { key: b.ownerKey })).status, 403)
  const ok = await call(`/api/museums/${a.museum.code}`, { method: 'PATCH', key: a.ownerKey, body: { name: 'Yangi nom', welcome: { message: 'Salom' } } })
  assert.equal((await ok.json()).museum.name, 'Yangi nom')
  const seen = await (await call(`/api/museums/${a.museum.code}`)).json()
  assert.equal(seen.museum.name, 'Yangi nom')
  assert.equal(seen.museum.welcome.message, 'Salom')
})

test('supabase: music is stored in its own bucket, replaced and removed cleanly', { skip }, async () => {
  const m = await create()
  const song = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(100, 1)])
  const put = await call(`/api/museums/${m.museum.code}/music`, { method: 'PUT', key: m.ownerKey, body: song, headers: { 'X-File-Name': encodeURIComponent('qo‘shiq.mp3') } })
  assert.equal(put.status, 200)
  const { music } = await put.json()
  assert.ok(music.url.includes('/museum-music/'))
  assert.equal(music.name, 'qo‘shiq.mp3')
  assert.equal((await fetch(music.url)).status, 200)
  assert.equal((await call(`/api/museums/${m.museum.code}/music`, { method: 'PUT', key: m.ownerKey, body: Buffer.from('not music at all') })).status, 400)
  const again = await (await call(`/api/museums/${m.museum.code}/music`, { method: 'PUT', key: m.ownerKey, body: song, headers: { 'X-File-Name': 'b.mp3' } })).json()
  assert.equal((await fetch(music.url)).status, 404, 'the old song is deleted')
  assert.equal((await call(`/api/museums/${m.museum.code}/music`, { method: 'DELETE', key: m.ownerKey })).status, 204)
  assert.equal((await fetch(again.music.url)).status, 404)
  assert.equal((await (await call(`/api/museums/${m.museum.code}`)).json()).museum.music, null)
})

test('supabase: key rotation and one-time recovery code', { skip }, async () => {
  const m = await create()
  const rotated = await (await call(`/api/museums/${m.museum.code}/rotate`, { method: 'POST', key: m.ownerKey })).json()
  assert.equal((await call(`/api/museums/${m.museum.code}/owner`, { key: m.ownerKey })).status, 403)
  assert.equal((await call(`/api/museums/${m.museum.code}/owner`, { key: rotated.ownerKey })).status, 204)

  const wrong = await call(`/api/museums/${m.museum.code}/recover`, { method: 'POST', body: { recoveryCode: 'AAAA-AAAA-AAAA-AAAA' } })
  assert.equal(wrong.status, 403)
  const recovered = await (await call(`/api/museums/${m.museum.code}/recover`, { method: 'POST', body: { recoveryCode: m.recoveryCode } })).json()
  assert.ok(recovered.ownerKey && recovered.recoveryCode && recovered.recoveryCode !== m.recoveryCode)
  assert.equal((await call(`/api/museums/${m.museum.code}/owner`, { key: rotated.ownerKey })).status, 403)
  assert.equal((await call(`/api/museums/${m.museum.code}/owner`, { key: recovered.ownerKey })).status, 204)
  assert.equal((await call(`/api/museums/${m.museum.code}/recover`, { method: 'POST', body: { recoveryCode: m.recoveryCode } })).status, 403, 'spent')
  const fresh = await (await call(`/api/museums/${m.museum.code}/recovery`, { method: 'POST', key: recovered.ownerKey })).json()
  assert.notEqual(fresh.recoveryCode, recovered.recoveryCode)
})

test('supabase: a deleted museum frees its files but its code stays reserved', { skip }, async () => {
  const m = await create()
  const { records } = await (await write(m.museum.code, m.ownerKey, { put: [photo('p1')] })).json()
  assert.equal((await call(`/api/museums/${m.museum.code}`, { method: 'DELETE', key: m.ownerKey })).status, 204)
  assert.equal((await call(`/api/museums/${m.museum.code}`)).status, 410)
  assert.equal((await call(`/api/museums/${m.museum.code}`, { key: m.ownerKey })).status, 410)
  assert.equal((await fetch(records[0].image)).status, 404)
  assert.equal((await call(`/api/museums/nope1`)).status, 404)
  // the row is kept: the SQL-level count proves the code is still taken
  const row = await sql('service_role', `select count(*) from public.museums where code = '${m.museum.code}' and deleted_at is not null;`)
  assert.equal(row.out, '1')
})

test('supabase: a code clash is retried until a free code is found', { skip }, async () => {
  const taken = await create()
  let forced = 0
  // The first two attempts are rewritten to use a code that already exists; the SQL function must refuse them.
  const clashing = async (url, init) => {
    if (String(url).endsWith('/rpc/create_museum') && forced < 2) {
      forced++
      const body = JSON.parse(init.body)
      body.payload.code = taken.museum.code
      init = { ...init, body: JSON.stringify(body) }
    }
    return fetch(url, init)
  }
  const store = openSupabase({ url: gatewayUrl, serviceKey: KEY, fetchImpl: clashing })
  const made = await store.create({ name: 'Yangi', welcome: {} })
  assert.equal(forced, 2)
  assert.notEqual(made.code, taken.museum.code)
  const original = await (await call(`/api/museums/${taken.museum.code}`)).json()
  assert.equal(original.museum.name, 'Sevgi', 'the existing museum was not touched')
})

test('supabase: RLS — the public key reads one museum through one function and nothing else', { skip }, async () => {
  const m = await create({ name: 'Ochiq' })
  await create({ name: 'Boshqa' })
  await write(m.museum.code, m.ownerKey, { put: [photo('p1')] })
  for (const role of ['anon', 'authenticated']) {
    for (const statement of [
      'select * from public.museums;',
      'select * from public.photos;',
      "insert into public.museums (code, name, owner_hash) values ('zzzzz','x','y');",
      "update public.museums set name = 'x';",
      'delete from public.photos;',
      "select public.get_museum('{\"code\":\"" + m.museum.code + "\"}'::jsonb);",
      "select public.apply_photo_changes('{\"code\":\"" + m.museum.code + "\"}'::jsonb);",
      "select public.rotate_owner('{}'::jsonb);",
      "select public._live_museum('" + m.museum.code + "');"
    ]) {
      const result = await sql(role, statement)
      assert.equal(result.code, '42501', `${role} must be refused: ${statement}`)
    }
    const view = await sql(role, `select public.public_museum('${m.museum.code}');`)
    const data = JSON.parse(view.out)
    assert.equal(data.museum.code, m.museum.code)
    assert.equal(data.photos.length, 1)
    assert.ok(!/owner_hash|recovery_hash/.test(view.out))
    assert.equal((await sql(role, "select public.public_museum('nope1');")).code, 'PT404')
  }
})

test('supabase: RLS is switched on, with deny policies, for both tables', { skip }, async () => {
  const rls = await sql('postgres', "select string_agg(relname || ':' || relrowsecurity, ',' order by relname) from pg_class where relname in ('museums','photos') and relnamespace = 'public'::regnamespace;")
  assert.equal(rls.out, 'museums:true,photos:true')
  const policies = await sql('postgres', "select count(*) from pg_policies where schemaname = 'public' and tablename in ('museums','photos');")
  assert.ok(Number(policies.out) >= 2)
})

test('supabase: the gateway only ever saw the service key, and the key is not in any file the browser gets', { skip }, () => {
  assert.ok(gatewayLog.some((line) => line.startsWith('POST /rest/v1/rpc/')))
  const forbidden = ['SERVICE_ROLE', 'service_role', KEY]
  for (const file of ['src/utils/api.js', 'src/utils/links.js', 'vite.config.js', '.env.example']) {
    if (!existsSync(join(import.meta.dirname, '..', file))) continue
    const text = readFileSync(join(import.meta.dirname, '..', file), 'utf8')
    for (const word of forbidden) {
      // .env.example may name the variable (with an empty value) — in a server-only section.
      if (file === '.env.example' && word === 'SERVICE_ROLE') continue
      if (file === '.env.example' && word === 'service_role') continue
      assert.ok(!text.includes(word), `${file} must not mention ${word}`)
    }
  }
})
