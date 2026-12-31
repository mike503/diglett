// @ts-check
// Pure text -> intent parsing. No I/O, so it is easy to test.

const escapeRe = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * A command is addressed to the bot: "!cmd", "diglett cmd", or "@diglett cmd".
 * @param {string} text raw Slack message text
 * @param {{ botUserId: string, botName: string }} who
 */
export function parseCommand (text, { botUserId, botName }) {
  const prefix = new RegExp(
    `^\\s*(?:<@${escapeRe(botUserId)}>[:,]?\\s*|${escapeRe(botName)}[:,]?\\s+|!)`, 'i')
  const m = prefix.exec(text)
  if (!m) return null
  const rest = text.slice(m[0].length).trim()

  let r
  if (/^help$/i.test(rest)) return { type: 'help' }
  if (/^karma(?:\s+best)?$/i.test(rest)) return { type: 'karma-top' }
  if (/^karma\s+worst$/i.test(rest)) return { type: 'karma-bottom' }
  if ((r = /^karma\s+empty\s+(\S{1,120})$/i.exec(rest))) return { type: 'karma-empty', subject: r[1] }
  if ((r = /^karma\s+(\S{1,120})$/i.exec(rest))) return { type: 'karma-get', subject: r[1] }
  if ((r = /^(?:image|img)(?:\s+me)?\s+(.{1,100})$/i.exec(rest))) return { type: 'image', query: r[1].trim() }
  // anything else may be a quote trigger; the handler knows which exist
  if (/^[a-z0-9][a-z0-9_-]*$/i.test(rest)) return { type: 'quote', trigger: rest.toLowerCase() }
  return null
}

// thing++ / thing-- anywhere in a line. Subjects are 3-100 chars, don't start
// with "@", and can't end in + - or : (so "c++" and "a---" are ignored).
const CHANGE = /(?:^|\s)([^\s@]\S{2,98}?)[: ]*(\+\+|--)(?=\s|$)/

/**
 * @param {string} text
 * @returns {{ raw: string, delta: 1 | -1 } | null}
 */
export function parseKarmaChange (text) {
  const m = CHANGE.exec(text)
  if (!m) return null
  const raw = m[1]
  if (/[+\-:]$/.test(raw)) return null
  return { raw, delta: m[2] === '++' ? 1 : -1 }
}
