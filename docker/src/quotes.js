// @ts-check
// Quotes: every <trigger>.txt in the quotes directory is a "!<trigger>" command
// that says one random line of the file. Read once, at startup.

import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

// command words the bot already uses (see commands.js)
const RESERVED = new Set(['help', 'karma', 'image', 'img'])

/**
 * A missing directory just means no quotes. A file that can't be used is skipped
 * with a warning, so one bad file doesn't keep the bot down.
 * @param {string} dir
 * @param {{ warn: Function }} [log]
 * @returns {Promise<Map<string, string[]>>} trigger -> lines, sorted by trigger
 */
export async function loadQuotes (dir, log = console) {
  const quotes = new Map()
  let files
  try {
    files = await readdir(dir)
  } catch (err) {
    log.warn(`quotes: cannot read ${dir}: ${err instanceof Error ? err.message : err}`)
    return quotes
  }

  for (const file of files.sort()) {
    if (!file.endsWith('.txt')) continue
    const trigger = file.slice(0, -4).toLowerCase()
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(trigger) || RESERVED.has(trigger)) {
      log.warn(`quotes: skipping ${file}: "${trigger}" can't be used as a command`)
      continue
    }
    try {
      const lines = (await readFile(join(dir, file), 'utf8'))
        .split('\n').map((l) => l.trim()).filter(Boolean)
      if (lines.length) quotes.set(trigger, lines)
      else log.warn(`quotes: skipping ${file}: it is empty`)
    } catch (err) {
      log.warn(`quotes: skipping ${file}: ${err instanceof Error ? err.message : err}`)
    }
  }
  return quotes
}
