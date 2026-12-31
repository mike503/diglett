import test from 'node:test'
import assert from 'node:assert/strict'
import { createNotifier } from '../src/notify.js'

function setup (post) {
  const store = new Map()
  const redis = {
    get: async (k) => store.get(k) ?? null,
    set: async (k, v, o) => { if (!(o?.NX && store.has(k))) store.set(k, v) },
    del: async (k) => { store.delete(k) }
  }
  const sent = []
  const notifier = createNotifier({
    post: async (c, t) => { await post?.(); sent.push([c, t]) },
    redis, channels: ['U1'], timeoutMs: 20, log: { warn () {} }
  })
  return { notifier, sent, store }
}

test('says goodbye, but not again within the hour', async () => {
  const { notifier, sent } = setup()
  await notifier.goodbye('lost Slack')
  await notifier.goodbye('lost Slack')
  assert.equal(sent.length, 1)
  assert.match(sent[0][1], /exiting to restart\.\.\. See you soon!/)
})

test('when Slack is unreachable, the note is delivered after the restart', async () => {
  let down = true
  const { notifier, sent, store } = setup(async () => { if (down) await new Promise(() => {}) })
  await notifier.goodbye('first')
  await notifier.goodbye('second')
  assert.equal(sent.length, 0)
  down = false
  await notifier.welcomeBack()
  assert.match(sent[0][1], /I'm back.*first/)
  assert.equal(store.size, 0)
})
