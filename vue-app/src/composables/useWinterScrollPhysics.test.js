import test from 'node:test'
import assert from 'node:assert/strict'
import { stepWinterSpring } from './useWinterScrollPhysics.js'

const config = { mass: 1.5, stiffness: 50, damping: 8 }
test('a released pendulum keeps inertia, reverses and settles', () => {
  const axis = { x: 6, v: 0 }
  stepWinterSpring(axis, 0, config, 1 / 60, 12)
  assert.ok(axis.x > 0 && axis.x < 6)
  let reversed = false
  for (let i = 0; i < 240; i++) {
    stepWinterSpring(axis, 0, config, 1 / 60, 12)
    reversed ||= axis.x < 0
  }
  assert.ok(reversed)
  assert.ok(Math.abs(axis.x) < .01 && Math.abs(axis.v) < .01)
})
test('60 and 120Hz produce the same trajectory', () => {
  function simulate(hz) {
    const axis = { x: 0, v: 0 }
    for (let i = 0; i < hz * 2; i++) stepWinterSpring(axis, i < hz / 2 ? 7 : 0, config, 1 / hz, 12)
    return axis
  }
  const a = simulate(60), b = simulate(120)
  assert.ok(Math.abs(a.x - b.x) < .01)
  assert.ok(Math.abs(a.v - b.v) < .02)
})
test('even repeated extreme impulses stay within the physical limits', () => {
  const axis = { x: 0, v: 1000 }
  for (let i = 0; i < 500; i++) {
    stepWinterSpring(axis, i % 40 < 20 ? 1000 : -1000, config, .033, 12)
    assert.ok(Number.isFinite(axis.x) && Math.abs(axis.x) <= 12)
  }
})
