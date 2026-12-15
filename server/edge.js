// The museum's API as a Supabase Edge Function (Deno), for a site without a server of its own.
// `npm run build:function` bundles it into supabase/functions/api/. Its address is
// https://<project>.supabase.co/functions/v1/api/..., so the site is built with
// VITE_API_URL=https://<project>.supabase.co/functions/v1
import { Buffer } from 'node:buffer'
import { createApi } from './api.js'
import { openSupabase } from './supabase.js'
import { HttpError } from './validate.js'

const { env } = globalThis.Deno
// Supabase puts both into every function's environment; nobody has to copy a key.
const secretKey = JSON.parse(env.get('SUPABASE_SECRET_KEYS') || '{}').default ?? env.get('SUPABASE_SERVICE_ROLE_KEY')
const store = openSupabase({ url: env.get('SUPABASE_URL'), serviceKey: secretKey })
const answer = createApi(store, store.allow)

// Any site may call the API: there are no cookies, and changes need the museum's edit key.
const HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-File-Name',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS',
  'Access-Control-Max-Age': '86400',
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer'
}
const reply = (status, payload) =>
  payload === undefined
    ? new Response(null, { status, headers: HEADERS })
    : new Response(JSON.stringify(payload), { status, headers: { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8' } })

globalThis.Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return reply(204)
  try {
    const { headers } = request
    const { status, payload } = await answer({
      method: request.method,
      parts: new URL(request.url).pathname.split('/').filter(Boolean), // ['api', 'museums', …]
      key: /^Bearer (\S+)$/.exec(headers.get('authorization') ?? '')?.[1] ?? '',
      ip: headers.get('cf-connecting-ip') ?? headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown',
      fileName: headers.get('x-file-name') ?? undefined,
      async readBody(limit) {
        if (Number(headers.get('content-length')) > limit) throw new HttpError(413, 'Fayl juda katta.')
        const bytes = Buffer.from(await request.arrayBuffer())
        if (bytes.length > limit) throw new HttpError(413, 'Fayl juda katta.')
        return bytes
      }
    })
    return reply(status, payload)
  } catch (error) {
    if (error instanceof HttpError) return reply(error.status, { error: error.message })
    console.error(error)
    return reply(500, { error: 'Serverda xatolik. Keyinroq urinib ko‘ring.' })
  }
})
