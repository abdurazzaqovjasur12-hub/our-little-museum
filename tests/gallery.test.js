import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { LIMITS } from '../src/utils/content.js'
import { mergeGallery, planSave, planDelete, recordsFromFile } from '../src/utils/gallery.js'
import { SLOTS } from '../src/three/slots.js'

const { pictures: defaults } = JSON.parse(
  readFileSync(new URL('../src/data/content.json', import.meta.url))
)
const ids = new Set(defaults.map((p) => p.id))
const apply = (records, { put, remove }) => [
  ...records.filter((r) => !remove.includes(r.id) && !put.some((p) => p.id === r.id)),
  ...put
]
const at = (list, slot) => list.find((p) => p.slot === slot)
const fresh = (slot) => ({ id: 'mine', title: 'Men', date: '', quote: 'Salom', frame: 'oq', slot })

test('the starting collection fits the walls and the text limits', () => {
  assert.equal(ids.size, defaults.length)
  assert.ok(defaults.length <= SLOTS.length)
  for (const p of defaults) for (const f of ['title', 'date', 'quote']) assert.ok(p[f].length <= LIMITS[f])
})

test('a new picture replaces a sample, then keeps its place', () => {
  const records = apply([], planSave(mergeGallery(defaults, []), fresh(3), ids))
  const gallery = mergeGallery(defaults, records)
  assert.equal(at(gallery, 3).id, 'mine')
  assert.equal(gallery.length, defaults.length)
  assert.throws(() => planSave(gallery, { ...fresh(3), id: 'other' }, ids), /band/)
})

test('moving a picture onto another swaps their places', () => {
  let records = apply([], planSave(mergeGallery(defaults, []), fresh(3), ids))
  const other = at(mergeGallery(defaults, records), 7)
  records = apply(records, planSave(mergeGallery(defaults, records), fresh(7), ids))
  const gallery = mergeGallery(defaults, records)
  assert.equal(at(gallery, 7).id, 'mine')
  assert.equal(at(gallery, 3).id, other.id)
  assert.equal(at(gallery, 3).sample, true)
})

test('deleted pictures stay deleted and free their place', () => {
  let records = apply([], planDelete(defaults[0].id, ids))
  let gallery = mergeGallery(defaults, records)
  assert.equal(at(gallery, 0), undefined)
  records = apply(records, planSave(gallery, fresh(0), ids))
  records = apply(records, planDelete('mine', ids))
  gallery = mergeGallery(defaults, records)
  assert.equal(gallery.length, defaults.length - 1)
})

test('a museum file reproduces the gallery and rejects unsafe images', () => {
  const data = {
    welcome: {},
    pictures: [
      { ...fresh(5), image: 'data:image/webp;base64,AAAA' },
      { ...fresh(6), id: 'remote', image: 'https://example.com/x.jpg' }
    ]
  }
  const gallery = mergeGallery(defaults, recordsFromFile(data, ids, () => 'BLOB'))
  assert.deepEqual(gallery.map((p) => p.id), ['mine', 'remote'])
  assert.equal(gallery[0].photo, 'BLOB')
  assert.equal(gallery[1].image, undefined)
  assert.throws(() => recordsFromFile({}, ids))
})
