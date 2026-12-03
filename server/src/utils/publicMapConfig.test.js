import test from 'node:test'
import assert from 'node:assert/strict'
import { publicMapConfig } from './publicMapConfig.js'

test('exposes only the public maps key, never geocoder or other credentials', () => {
  assert.deepEqual(publicMapConfig({ VITE_YANDEX_MAPS_API_KEY: ' browser-key ', YANDEX_GEOCODER_API_KEY: 'private-geocoder', YANDEX_DIRECT_OAUTH_TOKEN: 'private-token' }), { yandexMapsApiKey: 'browser-key' })
  assert.deepEqual(publicMapConfig({ YANDEX_GEOCODER_API_KEY: 'private-geocoder' }), { yandexMapsApiKey: '' })
  assert.deepEqual(publicMapConfig({ VITE_YANDEX_MAPS_API_KEY: 'vite-key' }), { yandexMapsApiKey: 'vite-key' })
})
