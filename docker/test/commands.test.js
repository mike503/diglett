import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCommand, parseKarmaChange } from '../src/commands.js'
import { normalizeSubject, esc } from '../src/text.js'

const who = { botUserId: 'U0BOT', botName: 'diglett' }
const cmd = (t) => parseCommand(t, who)

test('commands need the bot to be addressed', () => {
  assert.equal(cmd('karma foo'), null)
  assert.deepEqual(cmd('!karma'), { type: 'karma-top' })
  assert.deepEqual(cmd('diglett karma best'), { type: 'karma-top' })
  assert.deepEqual(cmd('diglett: karma worst'), { type: 'karma-bottom' })
  assert.deepEqual(cmd('<@U0BOT> karma foo'), { type: 'karma-get', subject: 'foo' })
  assert.deepEqual(cmd('<@U0BOT>: Fortune'), { type: 'quote', trigger: 'fortune' })
  assert.deepEqual(cmd('<@UOTHER> fortune'), null)
})

test('command forms', () => {
  assert.deepEqual(cmd('!karma empty foo'), { type: 'karma-empty', subject: 'foo' })
  assert.deepEqual(cmd('!image me dancing cat'), { type: 'image', query: 'dancing cat' })
  assert.deepEqual(cmd('diglett img dancing cat'), { type: 'image', query: 'dancing cat' })
  assert.deepEqual(cmd('!image cat'), { type: 'image', query: 'cat' })
  assert.deepEqual(cmd('!HELP'), { type: 'help' })
  assert.equal(cmd('!important thing'), null)
  assert.equal(cmd('!'), null)
})

test('karma changes', () => {
  assert.deepEqual(parseKarmaChange('foo++'), { raw: 'foo', delta: 1 })
  assert.deepEqual(parseKarmaChange('nice work bar-- lol'), { raw: 'bar', delta: -1 })
  assert.deepEqual(parseKarmaChange('foo: ++'), { raw: 'foo', delta: 1 })
  assert.deepEqual(parseKarmaChange('<@U123ABC>++'), { raw: '<@U123ABC>', delta: 1 })
})

test('karma changes that must be ignored', () => {
  for (const t of ['c++', 'i++', 'x--', 'foo+++', 'a++b', '@someone++', 'no change here', '', '++', 'foo --bar']) {
    assert.equal(parseKarmaChange(t), null, t)
  }
})

test('karma regex does not blow up on hostile input', () => {
  const t0 = Date.now()
  parseKarmaChange('a'.repeat(5000) + '++')
  parseKarmaChange('+'.repeat(5000))
  parseKarmaChange(('a ').repeat(2000) + ':::::::::')
  assert.ok(Date.now() - t0 < 500)
})

test('normalizeSubject', () => {
  assert.equal(normalizeSubject('  FooBar '), 'foobar')
  assert.equal(normalizeSubject('a&amp;b'), 'a&b')
  assert.equal(normalizeSubject('x\u200by\u202e'), 'xy')
  assert.equal(normalizeSubject('x'.repeat(101)), '')
  assert.equal(normalizeSubject('   '), '')
})

test('esc neutralises slack markup', () => {
  assert.equal(esc('<!channel> & <@U1>'), '&lt;!channel&gt; &amp; &lt;@U1&gt;')
})
