import test from 'node:test'
import assert from 'node:assert/strict'
import { unambiguousCity } from './citySelection.js'

test('namesakes remain ambiguous when CDEK stores a settlement type on only one result', () => {
  const candidates = [{ code: 1, city: 'Селятино', region: 'Тверская область' }, { code: 129, city: 'Селятино (рп)', region: 'Московская область' }]
  assert.equal(unambiguousCity('Селятино', candidates), null)
  assert.equal(unambiguousCity('Селятино (рп)', candidates), null)
})

test('unique settlements are selected using their ordinary or prefixed name', () => {
  const settlement = { code: 129, city: 'Лесной (пгт)' }
  assert.equal(unambiguousCity('посёлок Лесной', [settlement, { code: 2, city: 'Лесное' }]), settlement)
  assert.equal(unambiguousCity('Лесной', [settlement]), settlement)
  assert.equal(unambiguousCity('Лесной', []), null)
})
