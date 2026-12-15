import test from 'node:test'
import assert from 'node:assert/strict'
import { encodeQr, qrToSvg, MAX_BYTES } from '../src/utils/qr.js'
import { slugFor } from '../src/utils/codes.js'

const url = (code) => `https://muzey.example.uz/${slugFor(code)}`

test('the code has the fixed marks every scanner looks for', () => {
  const { size, modules } = encodeQr(url('a7k92'))
  assert.equal((size - 17) % 4, 0)
  // Three finder squares: dark ring, light ring, dark centre.
  for (const [x, y] of [[0, 0], [size - 7, 0], [0, size - 7]]) {
    for (let i = 0; i < 7; i++) {
      assert.ok(modules[y][x + i] && modules[y + 6][x + i] && modules[y + i][x] && modules[y + i][x + 6])
    }
    assert.ok(!modules[y + 1][x + 1] && !modules[y + 5][x + 5])
    assert.ok(modules[y + 3][x + 3])
  }
  // Timing lines alternate, and the single always-dark module is there.
  for (let i = 8; i < size - 8; i++) assert.equal(modules[6][i], i % 2 === 0)
  assert.equal(modules[size - 8][8], true)
})

test('a longer text needs a bigger code, up to the limit', () => {
  assert.equal(encodeQr('a').version, 1)
  assert.ok(encodeQr(url('a7k92')).version <= 4)
  assert.equal(encodeQr('x'.repeat(MAX_BYTES)).version, 10)
  assert.throws(() => encodeQr('x'.repeat(MAX_BYTES + 1)), RangeError)
})

test('the same link always gives the same code, different links give different codes', () => {
  const a = encodeQr(url('a7k92'))
  assert.deepEqual(a, encodeQr(url('a7k92')))
  const b = encodeQr(url('p4m81'))
  assert.notDeepEqual(a.modules, b.modules)
  assert.equal(a.size, b.size)
})

test('every code is different, so every museum gets its own QR code', () => {
  const codes = ['a7k92', 'p4m81', 'x9b36', 'b2c3d', 'k1l2m', 'z9y8x', 'q5w4e', 'r6t7y']
  const pictures = new Set(codes.map((code) => encodeQr(url(code)).modules.map((r) => r.map(Number).join('')).join('')))
  assert.equal(pictures.size, codes.length)
})

test('the SVG draws exactly the dark modules, inside a quiet zone', () => {
  const qr = encodeQr(url('x9b36'))
  const svg = qrToSvg(qr)
  assert.match(svg, new RegExp(`viewBox="0 0 ${qr.size + 8} ${qr.size + 8}"`))
  const dark = [...svg.matchAll(/h(\d+)v1/g)].reduce((sum, m) => sum + Number(m[1]), 0)
  assert.equal(dark, qr.modules.flat().filter(Boolean).length)
  assert.ok(svg.includes('fill="#ffffff"') && svg.includes('fill="#000000"'))
})
