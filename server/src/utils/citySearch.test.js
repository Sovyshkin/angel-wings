import test from 'node:test'
import assert from 'node:assert/strict'
import { cityLookupPlans, searchCdekCities } from './citySearch.js'

test('colloquial city names resolve with a country and preserve other-country results', async () => {
  assert.deepEqual(cityLookupPlans('СПБ')[0], { name: 'Санкт-Петербург', countryCode: 'RU' })
  assert.deepEqual(cityLookupPlans('питер')[0], { name: 'Санкт-Петербург', countryCode: 'RU' })
  assert.deepEqual(cityLookupPlans('алма-ата')[0], { name: 'Алматы', countryCode: 'KZ' })
  assert.deepEqual(cityLookupPlans('st petersburg')[0], { name: 'Санкт-Петербург', countryCode: 'RU' })
  assert.deepEqual(cityLookupPlans('оренбу')[0], { name: 'Оренбург', countryCode: 'RU' })
  const calls = []
  const lookup = async (name, options) => {
    calls.push([name, options.country_code])
    if (name === 'Санкт-Петербург') return [{ code: 137, city: 'Санкт-Петербург', country_code: 'RU' }]
    if (name === 'Тбилиси') return [{ code: 210, city: 'Тбилиси', country_code: 'GE' }]
    if (name === 'Минск') return [{ code: 300, city: 'Минск', country_code: 'BY' }]
    return []
  }
  assert.equal((await searchCdekCities('спб', lookup))[0].city, 'Санкт-Петербург')
  assert.deepEqual(calls[0], ['Санкт-Петербург', 'RU'])
  assert.equal((await searchCdekCities('tbilisi', lookup))[0].country_code, 'GE')
  assert.equal((await searchCdekCities('Минск', lookup))[0].country_code, 'BY')
  assert.deepEqual(await searchCdekCities('Париж', async () => []), [])
})

test('duplicate CDEK results are removed and unknown cities use live search', async () => {
  const calls = []
  const result = await searchCdekCities('Нижний', async name => {
    calls.push(name)
    return name === 'Нижний Новгород'
      ? [{ code: 1, city: 'Нижний Новгород' }]
      : [{ code: 1, city: 'Нижний Новгород' }, { code: 2, city: 'Нижний Тагил' }]
  })
  assert.deepEqual(result.map(item => item.code), [1, 2])
  assert.ok(calls.includes('Нижний'))
  assert.deepEqual(cityLookupPlans('Reykjavik'), [{ name: 'Reykjavik', countryCode: '' }])
})

test('CIS cities appear before other countries, including when CDEK returns many exact foreign matches', async () => {
  const foreign = Array.from({ length: 12 }, (_, index) => ({ code: index + 100, city: 'Орен', country_code: 'TR' }))
  const results = await searchCdekCities('орен', async name => name === 'Оренбург'
    ? [{ code: 1, city: 'Оренбург', country_code: 'RU' }]
    : [...foreign, { code: 2, city: 'Орен', country_code: 'KZ' }, { code: 3, city: 'Орен', country_code: 'DE' }], { limit: 8 })
  assert.deepEqual(results.map(city => city.country_code).slice(0, 2), ['RU', 'KZ'])
  assert.equal(results.length, 8)
  assert.ok(results.some(city => city.country_code === 'TR'))
})

test('bare settlement name merges typed settlements with namesakes in other regions', async () => {
  const calls = []
  const lookup = async (name, options) => {
    calls.push([name, options.country_code])
    if (name === 'Селятино') return [
      { code: 1934744, city: 'Селятино', region: 'Тверская область', country_code: 'RU' },
      { code: 1934745, city: 'Селятино', region: 'Псковская область', country_code: 'RU' }
    ]
    if (name === 'Селятино (рп)') return [{ code: 129, city: name, region: 'Московская область', country_code: 'RU' }]
    return []
  }
  const results = await searchCdekCities('Селятино', lookup)
  assert.deepEqual(results.map(city => city.code), [1934744, 1934745, 129])
  assert.ok(calls.some(([name, country]) => name === 'Селятино (рп)' && country === 'RU'))
})

test('settlement types work for arbitrary names, including multiword names and user prefixes', async () => {
  for (const [query, stored] of [
    ['Лесной', 'Лесной (пгт)'], ['Красный Яр', 'Красный Яр (с)'],
    ['Новинки', 'Новинки (д)'], ['п. Лесной', 'Лесной (п)'],
    ['посёлок городского типа Лесной', 'Лесной (пгт)'],
    ['Селятино (рп)', 'Селятино (рп)']
  ]) {
    const results = await searchCdekCities(query, async name => name === stored ? [{ code: 129, city: stored, country_code: 'RU' }] : [])
    assert.equal(results.length, 1, query)
    assert.equal(results[0].city, stored)
  }
})

test('country filters, duplicate removal and partial lookup failures are preserved', async () => {
  const calls = []
  await searchCdekCities('Лесной', async (name, options) => { calls.push(options.country_code); return [] }, { countryCode: 'KZ' })
  assert.ok(calls.every(code => code === 'KZ'))
  const results = await searchCdekCities('Лесной', async name => {
    if (name === 'Лесной (рп)') throw new Error('Temporary upstream failure')
    return [{ code: 42, city: 'Лесной (п)', country_code: 'RU' }]
  })
  assert.equal(results.length, 1)
  await assert.rejects(searchCdekCities('Лесной', async () => { throw new Error('Unavailable') }), /Unavailable/)
})
