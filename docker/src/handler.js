// @ts-check
// The Slack message handler. All I/O comes in through `deps`, so it is testable.

import { parseCommand, parseKarmaChange } from './commands.js'
import { esc, normalizeSubject } from './text.js'

const UP = ['+1!', 'gained a level!', 'is on the rise!', 'leveled up!']
const DOWN = ['took a hit! Ouch.', 'took a dive.', 'lost a life.', 'lost a level.']
const selfDenied = (/** @type {string} */ name) => [
  `Hey everyone! ${name} is a narcissist!`,
  'I might just allow that next time, but no.',
  `I can't do that ${name}.`
]
const MENTION = /^<@([UW][A-Z0-9]+)>$/
const MAX_TEXT = 2000
const IMAGE_COOLDOWN_MS = 3000

/**
 * @typedef {import('./karma.js').Karma} Karma
 * @typedef {{
 *   karma: Karma,
 *   resolveUser: (id: string) => Promise<{ id: string, names: string[] } | null>,
 *   quotes: Map<string, string[]>,
 *   imageSearch: ((query: string) => Promise<string | null>) | null,
 *   allowSelf: boolean,
 *   adminIds: Set<string>,
 *   botUserId: string,
 *   botName: string,
 *   random?: () => number,
 *   now?: () => number,
 *   log?: { info: Function, warn: Function, error: Function }
 * }} Deps
 */

/** @param {Deps} deps */
export function createHandler (deps) {
  const {
    karma, resolveUser, quotes, imageSearch, allowSelf, adminIds, botUserId, botName,
    random = Math.random, now = Date.now, log = console
  } = deps
  const pick = (/** @type {any[]} */ a) => a[Math.floor(random() * a.length)]
  /** @type {Map<string, number>} */
  const lastImage = new Map()

  const help = [
    `${botName} commands (prefix with "!", "${botName}", or @-mention):`,
    '  <thing>++ / <thing>--   give or take karma (no prefix needed)',
    '  karma [best|worst]      leaderboard',
    '  karma <thing>           look up karma',
    '  image me <query>        a random image' + (imageSearch ? '' : ' (not configured)'),
    ...[...quotes.keys()].map((t) => `  ${t.padEnd(23)} a random quote`)
  ].join('\n')

  /** Resolve a raw subject (maybe a <@U123> mention) and say whether the sender is it. */
  async function resolveSubject (/** @type {string} */ raw, /** @type {{ id: string, names: string[] }} */ sender) {
    const m = MENTION.exec(raw)
    if (m) {
      const u = await resolveUser(m[1])
      return u ? { subject: u.names[0], self: m[1] === sender.id } : null
    }
    const subject = normalizeSubject(raw)
    return subject ? { subject, self: sender.names.includes(subject) } : null
  }

  return async function onMessage (/** @type {any} */ { message, say }) {
    // Plain human messages only: no edits, joins, bot posts, or file-only events.
    if (message.subtype || message.bot_id || !message.user || typeof message.text !== 'string') return
    if (message.text.length > MAX_TEXT) return

    const send = (/** @type {string} */ text) => say({ text, thread_ts: message.thread_ts, mrkdwn: false })
    const sender = (await resolveUser(message.user)) ?? { id: message.user, names: [] }
    const senderName = sender.names[0] ?? 'friend'

    const cmd = parseCommand(message.text, { botUserId, botName })
    if (cmd) {
      switch (cmd.type) {
        case 'help':
          return send(help)
        case 'quote': {
          const lines = quotes.get(cmd.trigger)
          return lines ? send(esc(pick(lines))) : undefined
        }
        case 'karma-top':
        case 'karma-bottom': {
          const rows = cmd.type === 'karma-top' ? await karma.top() : await karma.bottom()
          const lines = [cmd.type === 'karma-top' ? 'The Best' : 'The Worst']
          rows.forEach((r, i) => lines.push(`${i + 1}. ${esc(r.name)} - ${r.karma}`))
          return send(lines.join('\n'))
        }
        case 'karma-get': {
          const t = await resolveSubject(cmd.subject, sender)
          if (!t) return
          return send(`"${esc(t.subject)}" has ${await karma.get(t.subject)} karma.`)
        }
        case 'karma-empty': {
          // Wiping karma is admin-only. Disabled when ADMIN_USER_IDS is empty.
          if (!adminIds.has(message.user)) return send("Only admins can empty karma.")
          const t = await resolveSubject(cmd.subject, sender)
          if (!t) return
          await karma.kill(t.subject)
          return send(`${esc(t.subject)} has had its karma scattered to the winds.`)
        }
        case 'image': {
          if (!imageSearch) return send('image search is not configured.')
          const last = lastImage.get(message.user)
          if (last !== undefined && now() - last < IMAGE_COOLDOWN_MS) return
          lastImage.set(message.user, now())
          try {
            const url = await imageSearch(cmd.query)
            return send(url ? esc(url) : `No images found for "${esc(cmd.query)}".`)
          } catch (err) {
            log.warn(`image search failed: ${err instanceof Error ? err.message : err}`)
            return send('Image search failed.')
          }
        }
      }
      return
    }

    const change = parseKarmaChange(message.text)
    if (!change) return
    const t = await resolveSubject(change.raw, sender)
    if (!t) return
    if (t.self && !allowSelf) return send(esc(pick(selfDenied(senderName))))
    const total = await karma.change(t.subject, change.delta)
    const phrase = pick(change.delta === 1 ? UP : DOWN)
    return send(`${esc(t.subject)} ${phrase} (Karma: ${total})`)
  }
}
