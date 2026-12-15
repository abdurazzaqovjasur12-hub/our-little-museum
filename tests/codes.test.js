import test from 'node:test'
import assert from 'node:assert/strict'
import { findCode } from '../src/utils/codes.js'

test('a museum code is found in a pasted link, slug or bare code', () => {
  assert.equal(findCode('https://muzey.uz/sen-uchun-muzey-a7k92'), 'a7k92')
  assert.equal(findCode('  /Sen-Uchun-Muzey-A7K92#kalit=abc '), 'a7k92')
  assert.equal(findCode('sen-uchun-muzey-x9b36'), 'x9b36')
  assert.equal(findCode('p4m81'), 'p4m81')
  for (const bad of ['', 'abc', 'sen-uchun-muzey-abc', 'sen-uchun-muzey-a7k922', 'hello world', null, undefined]) {
    assert.equal(findCode(bad), null)
  }
})
