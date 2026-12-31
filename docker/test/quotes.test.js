import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadQuotes } from '../src/quotes.js'

async function load (files) {
  const dir = await mkdtemp(join(tmpdir(), 'quotes-'))
  const warnings = []
  try {
    for (const [name, body] of Object.entries(files)) await writeFile(join(dir, name), body)
    await mkdir(join(dir, 'folder.txt'))
    const quotes = await loadQuotes(dir, { warn: (m) => warnings.push(m) })
    return { quotes, warnings }
  } finally {
    await rm(dir, { recursive: true })
  }
}

test('each .txt file is a trigger; blank lines and CRs are dropped', async () => {
  const { quotes } = await load({ 'Fortune.txt': 'one\r\n\n  two  \n', 'notes.md': 'no' })
  assert.deepEqual([...quotes], [['fortune', ['one', 'two']]])
})

test('unusable files are skipped with a warning', async () => {
  const { quotes, warnings } = await load({ 'karma.txt': 'x', 'two words.txt': 'x', 'empty.txt': '\n', 'ok.txt': 'x' })
  assert.deepEqual([...quotes.keys()], ['ok'])
  assert.equal(warnings.length, 4) // including the directory named folder.txt
})

test('a missing directory means no quotes', async () => {
  const warnings = []
  const quotes = await loadQuotes('/nonexistent', { warn: (m) => warnings.push(m) })
  assert.equal(quotes.size, 0)
  assert.equal(warnings.length, 1)
})
