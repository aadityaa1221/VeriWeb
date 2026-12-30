import test from 'node:test'
import assert from 'node:assert/strict'
import { imprint } from '../engraving.js'

test('the manifest engraving is deterministic and reflects each digest digit', () => {
  const digest = '0123456789abcdef'.repeat(4)
  const mark = imprint(digest)
  assert.match(mark, /<svg /)
  assert.doesNotMatch(mark, /NaN|undefined|Infinity/)
  assert.equal(imprint(digest.toUpperCase()), mark)
  for (let i = 0; i < digest.length; i++) {
    const change = digest[i] === '0' ? '1' : '0'
    assert.ok(imprint(digest.slice(0, i) + change + digest.slice(i + 1)) !== mark)
  }
})

test('no engraving is rendered for absent, malformed or partial digests', () => {
  for (const value of [
    null,
    undefined,
    '',
    '0'.repeat(63),
    'z'.repeat(64),
    'f'.repeat(65),
    '<svg onload="example()">',
  ]) {
    assert.equal(imprint(value), '')
  }
})
