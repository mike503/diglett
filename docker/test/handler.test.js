import test from 'node:test'
import assert from 'node:assert/strict'
import { createHandler } from '../src/handler.js'
import { Karma } from '../src/karma.js'

// Minimal in-memory stand-in for the redis sorted-set calls we use.
function fakeRedis () {
  const z = new Map()
  const sorted = () => [...z].map(([value, score]) => ({ value, score })).sort((a, b) => a.score - b.score)
  return {
    async zIncrBy (_k, inc, m) { z.set(m, (z.get(m) ?? 0) + inc); return z.get(m) },
    async zScore (_k, m) { return z.get(m) ?? null },
    async zRangeWithScores (_k, a, b, o) { const r = sorted(); if (o?.REV) r.reverse(); return r.slice(a, b + 1) },
    async zRem (_k, m) { return z.delete(m) ? 1 : 0 }
  }
}

const USERS = {
  U1: { id: 'U1', names: ['alice'] },
  U2: { id: 'U2', names: ['bob'] }
}

function setup (extra = {}) {
  const out = []
  const handler = createHandler({
    karma: new Karma(fakeRedis()),
    resolveUser: async (id) => USERS[id] ?? null,
    quotes: new Map([['fortune', ['HELLO <!channel>']]]),
    imageSearch: null,
    allowSelf: false,
    adminIds: new Set(['U1']),
    botUserId: 'U0BOT',
    botName: 'diglett',
    random: () => 0,
    log: { info () {}, warn () {}, error () {} },
    ...extra
  })
  const say = async (m) => { out.push(m) }
  const send = (user, text, more = {}) => handler({ message: { user, text, ...more }, say })
  return { out, send }
}

test('++ and -- accumulate and report', async () => {
  const { out, send } = setup()
  await send('U1', 'widget++')
  await send('U1', 'widget++')
  await send('U2', 'widget--')
  assert.match(out[0].text, /^widget \+1! \(Karma: 1\)$/)
  assert.match(out[1].text, /\(Karma: 2\)/)
  assert.match(out[2].text, /took a hit! Ouch\. \(Karma: 1\)/)
})

test('self karma is denied, and not recorded', async () => {
  const { out, send } = setup()
  await send('U1', 'alice++')
  await send('U1', '<@U1>++')
  assert.equal(out.length, 2)
  assert.doesNotMatch(out[0].text, /Karma:/)
  await send('U2', '!karma alice')
  assert.match(out[2].text, /"alice" has 0 karma/)
})

test('mentions resolve to display names', async () => {
  const { out, send } = setup()
  await send('U1', '<@U2>++')
  assert.match(out[0].text, /^bob \+1!/)
})

test('echoed input cannot ping or link', async () => {
  const { out, send } = setup()
  await send('U1', '<!channel>++')
  assert.ok(out[0].text.startsWith('&lt;!channel&gt;'))
  assert.ok(!out[0].text.includes('<'))
  await send('U1', '!fortune')
  assert.ok(!out[1].text.includes('<'))
})

test('leaderboards and lookup', async () => {
  const { out, send } = setup()
  for (const t of ['aaa++', 'aaa++', 'bbb++', 'ccc--']) await send('U2', t)
  out.length = 0
  await send('U2', '!karma')
  assert.equal(out[0].text, 'The Best\n1. aaa - 2\n2. bbb - 1\n3. ccc - -1')
  await send('U2', '!karma worst')
  assert.match(out[1].text, /^The Worst\n1\. ccc - -1/)
  await send('U2', '!karma aaa')
  assert.equal(out[2].text, '"aaa" has 2 karma.')
})

test('karma empty is admin-only', async () => {
  const { out, send } = setup()
  await send('U2', 'thing++')
  await send('U2', '!karma empty thing')
  assert.match(out[1].text, /Only admins/)
  await send('U1', '!karma empty thing')
  assert.match(out[2].text, /scattered to the winds/)
  await send('U1', '!karma thing')
  assert.match(out[3].text, /has 0 karma/)
})

test('ignores bots, edits, long text and replies in threads', async () => {
  const { out, send } = setup()
  await send('U1', 'foo++', { bot_id: 'B1' })
  await send('U1', 'foo++', { subtype: 'message_changed' })
  await send('U1', 'x'.repeat(3000) + ' foo++')
  assert.equal(out.length, 0)
  await send('U2', 'foo++', { thread_ts: '123.456' })
  assert.equal(out[0].thread_ts, '123.456')
})

test('image: not configured, results, no results, cooldown, failure, escaping', async () => {
  let t = 1000
  const { out, send } = setup()
  await send('U1', '!image me cats')
  assert.match(out[0].text, /not configured/)

  const calls = []
  const imageSearch = async (q) => { calls.push(q); return q === 'nothing' ? null : 'https://img.example/a.png?x=1&y=2' }
  const g = setup({ imageSearch, now: () => t })
  await g.send('U1', '!image me cats')
  assert.equal(g.out[0].text, 'https://img.example/a.png?x=1&amp;y=2')
  await g.send('U1', '!image me cats')
  assert.equal(g.out.length, 1, 'cooldown')
  await g.send('U2', 'diglett img <b>')
  assert.equal(g.out.length, 2, 'cooldown is per user')
  t += 4000
  await g.send('U1', '!image nothing')
  assert.match(g.out[2].text, /No images found for "nothing"/)

  const bad = setup({ imageSearch: async () => { throw new Error('boom') } })
  await bad.send('U1', '!image cats')
  assert.equal(bad.out[0].text, 'Image search failed.')
})

test('quote triggers are listed in help; unknown words are ignored', async () => {
  const { out, send } = setup()
  await send('U1', '!nothing')
  assert.equal(out.length, 0)
  await send('U1', '!help')
  assert.match(out[0].text, /fortune +a random quote/)
})
