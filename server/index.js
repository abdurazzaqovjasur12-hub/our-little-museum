// Museum server: a small JSON API plus the built site, with no packages to install.
//   npm run build && npm start      → http://localhost:3000
// Settings (environment): PORT, DATA_DIR, DIST_DIR, CORS_ORIGIN, TRUST_PROXY=1, CSP
// Cloud storage: set SUPABASE_URL and SUPABASE_SECRET_KEY (server only!). Without them, SQLite in DATA_DIR is used.
import http from 'node:http'
import { stat } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openDb } from './db.js'
import { openSupabase } from './supabase.js'
import { createApi } from './api.js'
import { HttpError } from './validate.js'

const here = fileURLToPath(new URL('.', import.meta.url))

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8', '.map': 'application/json'
}

/** Supabase when configured, SQLite otherwise. Half a configuration is an error, not a silent fallback that loses data. */
function chooseStore(dataDir) {
  const url = process.env.SUPABASE_URL
  const serviceKey = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)?.trim() // the second is the old name
  if (url && serviceKey) return openSupabase({ url, serviceKey })
  if (url || serviceKey) throw new Error('SUPABASE_URL va SUPABASE_SECRET_KEY ikkalasi ham berilishi kerak.')
  return openDb(dataDir)
}

export function createServer({
  dataDir = process.env.DATA_DIR ?? join(here, '..', 'data'),
  distDir = process.env.DIST_DIR ?? join(here, '..', 'dist'),
  corsOrigin = process.env.CORS_ORIGIN,
  trustProxy = process.env.TRUST_PROXY === '1',
  // Keeps the site out of other people's frames. Set CSP to a stricter policy if you want one.
  csp = process.env.CSP ?? "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  // Either a ready store (tests), or chosen from the environment: Supabase if configured, else SQLite.
  store = chooseStore(dataDir)
} = {}) {
  const db = store
  const attempts = new Map() // 'kind|who' → times of recent attempts

  function clientIp(req) {
    const forwarded = trustProxy ? req.headers['x-forwarded-for'] : null
    return (forwarded ? String(forwarded).split(',')[0].trim() : req.socket.remoteAddress) ?? 'unknown'
  }

  /** Allows `max` attempts per hour for one (kind, who); false once the limit is used up. */
  function allow(kind, who, max) {
    const now = Date.now()
    const key = `${kind}|${who}`
    const recent = (attempts.get(key) ?? []).filter((time) => now - time < 3_600_000)
    if (recent.length >= max) return false
    recent.push(now)
    attempts.set(key, recent)
    if (attempts.size > 5000) for (const [k, times] of attempts) if (!times.some((t) => now - t < 3_600_000)) attempts.delete(k)
    return true
  }
  async function readBody(req, limit) {
    if (Number(req.headers['content-length']) > limit) throw new HttpError(413, 'Fayl juda katta.')
    const chunks = []
    let size = 0
    for await (const chunk of req) {
      size += chunk.length
      if (size > limit) throw new HttpError(413, 'Fayl juda katta.')
      chunks.push(chunk)
    }
    return Buffer.concat(chunks)
  }

  function send(res, status, payload, headers = {}) {
    const body = payload === undefined ? '' : JSON.stringify(payload)
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', ...headers })
    res.end(body)
  }

  /** Sends bytes, honouring Range requests: phones need them to play and seek music. */
  function sendBytes(req, res, bytes, type, headers = {}) {
    const base = {
      'Content-Type': type,
      'Accept-Ranges': 'bytes',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=31536000, immutable',
      ...headers
    }
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '')
    if (range && (range[1] || range[2])) {
      let start = range[1] === '' ? bytes.length - Number(range[2]) : Number(range[1])
      let end = range[1] === '' || range[2] === '' ? bytes.length - 1 : Number(range[2])
      start = Math.max(0, start)
      end = Math.min(end, bytes.length - 1)
      if (start > end || start >= bytes.length) {
        res.writeHead(416, { ...base, 'Content-Range': `bytes */${bytes.length}` })
        return res.end()
      }
      res.writeHead(206, { ...base, 'Content-Range': `bytes ${start}-${end}/${bytes.length}`, 'Content-Length': end - start + 1 })
      return res.end(req.method === 'HEAD' ? undefined : bytes.subarray(start, end + 1))
    }
    res.writeHead(200, { ...base, 'Content-Length': bytes.length })
    res.end(req.method === 'HEAD' ? undefined : bytes)
  }

  const bearer = (req) => /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1] ?? ''

  const answer = createApi(db, allow)

  async function api(req, res, parts) {
    const { status, payload, file } = await answer({
      method: req.method, parts, key: bearer(req), ip: clientIp(req),
      fileName: req.headers['x-file-name'], readBody: (limit) => readBody(req, limit)
    })
    return file ? sendBytes(req, res, file.bytes, file.type) : send(res, status, payload)
  }

  const root = resolve(distDir)

  /** The built site. Any address that is not a file gets index.html: the router takes it from there. */
  async function site(req, res, pathname) {
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Usul qo‘llab-quvvatlanmaydi.')
    let target
    try {
      target = resolve(root, `.${normalize(decodeURIComponent(pathname))}`)
    } catch {
      throw new HttpError(400, "Manzil noto'g'ri.")
    }
    if (target !== root && !target.startsWith(root + sep)) throw new HttpError(403, 'Taqiqlangan.')
    let file = target
    let info = await stat(file).catch(() => null)
    if (info?.isDirectory()) {
      file = join(file, 'index.html')
      info = await stat(file).catch(() => null)
    }
    if (!info) {
      // A missing file with an extension is a real 404; anything else is a page of the app.
      if (extname(pathname) && !pathname.endsWith('.html')) throw new HttpError(404, 'Topilmadi.')
      file = join(root, 'index.html')
      info = await stat(file).catch(() => null)
      if (!info) {
        res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' })
        return res.end("Sayt hali yig'ilmagan. Avval `npm run build` ni ishga tushiring.")
      }
    }
    const isIndex = file.endsWith(`${sep}index.html`)
    res.writeHead(200, {
      'Content-Type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': info.size,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      ...(isIndex ? { 'Content-Security-Policy': csp } : {}),
      'Cache-Control': isIndex ? 'no-cache' : pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600'
    })
    if (req.method === 'HEAD') return res.end()
    createReadStream(file).pipe(res)
  }

  const server = http.createServer(async (req, res) => {
    try {
      const { pathname } = new URL(req.url, 'http://localhost')
      const isApi = pathname === '/api' || pathname.startsWith('/api/')
      if (isApi && corsOrigin) {
        res.setHeader('Access-Control-Allow-Origin', corsOrigin)
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-File-Name')
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS')
        res.setHeader('Vary', 'Origin')
        if (req.method === 'OPTIONS') {
          res.writeHead(204)
          return res.end()
        }
      }
      if (isApi) return await api(req, res, pathname.split('/').filter(Boolean))
      return await site(req, res, pathname)
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500
      if (status === 500) console.error(error)
      if (res.headersSent) return res.destroy()
      const message = status === 500 ? 'Serverda xatolik. Keyinroq urinib ko‘ring.' : error.message
      if (req.url?.startsWith('/api')) send(res, status, { error: message })
      else {
        res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' })
        res.end(message)
      }
    }
  })
  server.on('close', () => db.close())
  return server
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 3000)
  createServer().listen(port, () => console.log(`Muzey serveri: http://localhost:${port}`))
}
