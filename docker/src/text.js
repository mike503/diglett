// @ts-check
// Small text helpers shared by the command parser and the handler.

/** Escape text for Slack so echoed user input can't ping (@channel, <@U..>) or link. */
export const esc = (/** @type {unknown} */ s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Undo Slack's entity escaping on incoming text. */
export const unesc = (/** @type {string} */ s) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

export const MAX_SUBJECT = 100

/**
 * Canonical form of a karma subject: unescaped, NFC, no control/invisible
 * characters, trimmed, lowercase. Returns '' when it isn't usable.
 * @param {string} raw
 */
export function normalizeSubject (raw) {
  const s = unesc(String(raw))
    .normalize('NFC')
    // control chars, zero-width and bidi override characters
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .trim()
    .toLowerCase()
  return s.length >= 1 && s.length <= MAX_SUBJECT ? s : ''
}
