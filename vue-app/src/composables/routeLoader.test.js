import test from 'node:test'
import assert from 'node:assert/strict'
import { createRouteLoader } from './routeLoader.js'

function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const hooks = {}
  let visible = false
  const router = Object.fromEntries(['beforeEach', 'afterEach', 'onError'].map(name => [name, callback => {
    hooks[name] = callback
    return () => { delete hooks[name] }
  }]))
  const loader = createRouteLoader(router, value => { visible = value })
  return { hooks, loader, visible: () => visible }
}

test('overlapping fast navigations cannot leave an orphaned show timer', t => {
  const { hooks, visible } = setup(t)
  const first = {}, second = {}
  hooks.beforeEach(first)
  t.mock.timers.tick(100)
  hooks.beforeEach(second)
  hooks.afterEach(first)
  hooks.afterEach(second)
  t.mock.timers.tick(11000)
  assert.equal(visible(), false)
})

test('a stale completion does not close the current navigation overlay', t => {
  const { hooks, visible } = setup(t)
  const first = {}, second = {}
  hooks.beforeEach(first)
  hooks.beforeEach(second)
  t.mock.timers.tick(150)
  hooks.afterEach(first)
  assert.equal(visible(), true)
  hooks.afterEach(second)
  assert.equal(visible(), false)
})

test('lazy-route errors dismiss the overlay and allow the next navigation', t => {
  const { hooks, visible } = setup(t)
  const to = {}
  hooks.beforeEach(to)
  t.mock.timers.tick(150)
  assert.equal(visible(), true)
  hooks.onError(new Error('Chunk failed'), to)
  assert.equal(visible(), false)
  const next = {}
  hooks.beforeEach(next)
  t.mock.timers.tick(150)
  assert.equal(visible(), true)
  hooks.afterEach(next)
  assert.equal(visible(), false)
})

test('stalled navigation releases the page after the deadline', t => {
  const { hooks, visible } = setup(t)
  hooks.beforeEach({})
  t.mock.timers.tick(150)
  assert.equal(visible(), true)
  t.mock.timers.tick(9850)
  assert.equal(visible(), false)
})

test('reset and disposal cancel timers and unregister router hooks', t => {
  const { hooks, loader, visible } = setup(t)
  hooks.beforeEach({})
  t.mock.timers.tick(150)
  loader.reset()
  assert.equal(visible(), false)
  hooks.beforeEach({})
  loader.dispose()
  t.mock.timers.tick(11000)
  assert.equal(visible(), false)
  assert.deepEqual(hooks, {})
})
