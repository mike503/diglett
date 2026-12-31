import test from 'node:test'
import assert from 'node:assert/strict'
import { createImageSearch, ensureImageExtension } from '../src/images.js'

const json = (body, ok = true, status = 200) => async () => ({ ok, status, json: async () => body })

test('no key -> null', () => assert.equal(createImageSearch({ braveApiKey: '' }), null))

test('picks a random http(s) image; key goes in a header, not the URL', async () => {
  let seen
  const fetchImpl = async (url, init) => { seen = { url: String(url), headers: init.headers }; return json({ results: [
    { properties: { url: 'javascript:alert(1)' } },
    { properties: { url: 'https://img.example/a.jpg' } },
    { properties: { url: 'https://img.example/b' } }
  ] })() }
  const search = createImageSearch({ braveApiKey: 'BKEY' }, { fetchImpl, random: () => 0.99 })
  assert.equal(await search('red panda'), 'https://img.example/b#.png')
  assert.equal(seen.headers['x-subscription-token'], 'BKEY')
  assert.ok(!seen.url.includes('BKEY'))
  assert.match(seen.url, /^https:\/\/api\.search\.brave\.com\//)
  assert.match(seen.url, /safesearch=strict/)
  assert.match(seen.url, /q=red\+panda/)
})

test('no usable results -> null', async () => {
  const search = createImageSearch({ braveApiKey: 'k' }, { fetchImpl: json({ results: [{ properties: { url: 'ftp://x/y.png' } }, {}] }) })
  assert.equal(await search('x'), null)
})

test('HTTP errors throw without leaking the key', async () => {
  const search = createImageSearch({ braveApiKey: 'SECRETKEY' }, { fetchImpl: json({}, false, 429) })
  await assert.rejects(() => search('x'), (e) => /brave HTTP 429/.test(e.message) && !/SECRETKEY/.test(e.message))
})

test('ensureImageExtension', () => {
  assert.equal(ensureImageExtension('https://a/b.GIF'), 'https://a/b.GIF')
  assert.equal(ensureImageExtension('https://a/b'), 'https://a/b#.png')
})
