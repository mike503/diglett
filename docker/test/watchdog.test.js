import test from 'node:test'
import assert from 'node:assert/strict'
import { createWatchdog } from '../src/watchdog.js'

function setup () {
  const s = { time: 1000, problem: null, beats: 0, gaveUp: [] }
  s.tick = createWatchdog({
    problem: () => s.problem,
    onHealthy: () => s.beats++,
    onGiveUp: (r) => s.gaveUp.push(r),
    limitMs: 100,
    now: () => s.time
  })
  return s
}

test('gives up once, only after an unbroken stretch of trouble', () => {
  const s = setup()
  s.tick()
  s.problem = 'x'
  s.time += 50; s.tick()
  s.time += 99; s.tick()
  assert.deepEqual(s.gaveUp, [])
  s.problem = null; s.tick() // recovery resets the clock
  s.problem = 'x'; s.tick()
  s.time += 99; s.tick()
  assert.deepEqual(s.gaveUp, [])
  s.time += 1; s.tick(); s.tick()
  assert.deepEqual(s.gaveUp, ['x'])
  assert.equal(s.beats, 2)
})

test('a startup that never becomes healthy is given up on', () => {
  const s = setup()
  s.problem = 'never connected'
  s.time += 100; s.tick()
  assert.deepEqual(s.gaveUp, ['never connected'])
})
