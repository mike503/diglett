import test from 'node:test'
import assert from 'node:assert/strict'
import { loadConfig } from '../src/config.js'

const good = { SLACK_BOT_TOKEN: 'xoxb-1', SLACK_APP_TOKEN: 'xapp-1', REDIS_URL: 'redis://redis:6379' }

test('valid config with defaults', () => {
  const c = loadConfig(good)
  assert.equal(c.botName, 'diglett')
  assert.equal(c.allowSelfKarma, false)
  assert.equal(c.braveApiKey, '')
  assert.equal(c.adminIds.size, 0)
})

test('optional settings', () => {
  const c = loadConfig({ ...good, KARMA_ALLOW_SELF: 'true', ADMIN_USER_IDS: 'U1, U2,', BRAVE_API_KEY: 'k' })
  assert.equal(c.allowSelfKarma, true)
  assert.deepEqual([...c.adminIds], ['U1', 'U2'])
})

test('reports every problem at once, naming the variable', () => {
  assert.throws(() => loadConfig({ SLACK_BOT_TOKEN: 'nope' }), (e) =>
    /SLACK_BOT_TOKEN does not look right/.test(e.message) &&
    /SLACK_APP_TOKEN is not set/.test(e.message) &&
    /REDIS_URL is not set/.test(e.message))
})
