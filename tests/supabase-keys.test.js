// Which headers and address the Supabase store uses, for new and old keys. Needs no database.
import test from 'node:test'
import assert from 'node:assert/strict'
import { openSupabase } from '../server/supabase.js'

async function requestWith(serviceKey, url = 'https://ref.supabase.co') {
  let seen
  const fetchImpl = async (address, options) => {
    seen = { address, headers: options.headers }
    return new Response('{"owner":true}')
  }
  await openSupabase({ url, serviceKey, fetchImpl }).isOwner('a7k92', 'k'.repeat(32))
  return seen
}

test('a new secret key travels in apikey only: it is not a JWT', async () => {
  const { headers } = await requestWith('sb_secret_not_real')
  assert.equal(headers.apikey, 'sb_secret_not_real')
  assert.equal(headers.Authorization, undefined)
})

test('an old service_role JWT travels in both headers', async () => {
  const { headers } = await requestWith('eyJ.not.real')
  assert.equal(headers.apikey, 'eyJ.not.real')
  assert.equal(headers.Authorization, 'Bearer eyJ.not.real')
})

test('a publishable key is refused at start, with the reason', () => {
  assert.throws(() => openSupabase({ url: 'https://ref.supabase.co', serviceKey: 'sb_publishable_x' }), /sb_secret_/)
})

test('the address works however it was copied', async () => {
  for (const url of ['https://ref.supabase.co', 'https://ref.supabase.co/', 'https://ref.supabase.co/rest/v1/']) {
    assert.equal((await requestWith('sb_secret_x', url)).address, 'https://ref.supabase.co/rest/v1/rpc/check_owner')
  }
})
