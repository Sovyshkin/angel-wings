import test from 'node:test'
import assert from 'node:assert/strict'
import { resolvePickupMapKey } from './pickupMapConfig.js'

test('uses built-in key without requiring API availability', async () => {
  assert.equal(await resolvePickupMapKey(' build-key ', () => { throw new Error('must not fetch') }), 'build-key')
})

test('fetches runtime browser key when build did not contain one', async () => {
  assert.equal(await resolvePickupMapKey('', async (url, options) => {
    assert.equal(url, '/api/delivery/map-config')
    assert.equal(options.cache, 'no-store')
    return { ok: true, json: async () => ({ yandexMapsApiKey: ' runtime-key ' }) }
  }), 'runtime-key')
  assert.equal(await resolvePickupMapKey(undefined, async () => ({ ok: true, json: async () => ({}) })), '')
})

test('reports configuration failure instead of leaving loading pending', async () => {
  await assert.rejects(resolvePickupMapKey('', async () => ({ ok: false })), /unavailable/)
  await assert.rejects(resolvePickupMapKey('', async () => { throw new Error('offline') }), /offline/)
})
