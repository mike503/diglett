// @ts-check
// Tell people the bot broke. If Slack can't be reached, leave a note in redis and
// deliver it after the restart.

const NOTE = 'diglett:notice'
const QUIET = 'diglett:notice-quiet'

/**
 * @param {{
 *   post: (channel: string, text: string) => Promise<unknown>,
 *   redis: { get: Function, set: Function, del: Function },
 *   channels: string[],
 *   timeoutMs?: number,
 *   log?: { warn: Function }
 * }} deps
 */
export function createNotifier ({ post, redis, channels, timeoutMs = 5000, log = console }) {
  const within = (/** @type {Promise<any>} */ p) => {
    /** @type {NodeJS.Timeout | undefined} */
    let timer
    const late = new Promise((resolve, reject) => { timer = setTimeout(() => reject(new Error('timed out')), timeoutMs) })
    return Promise.race([p, late]).finally(() => clearTimeout(timer))
  }

  /** @returns {Promise<boolean>} true if at least one channel got it */
  async function send (/** @type {string} */ text) {
    const results = await Promise.allSettled(channels.map((c) => within(post(c, text))))
    for (const r of results) if (r.status === 'rejected') log.warn(`could not send notice: ${r.reason?.message ?? r.reason}`)
    return results.some((r) => r.status === 'fulfilled')
  }

  return {
    /** Call just before exiting. Never throws. */
    async goodbye (/** @type {string} */ reason) {
      try {
        // at most one announcement an hour, so a restart loop can't flood anyone
        if (await within(redis.get(QUIET))) return
        const sent = await send(`Something went wrong (${reason}), exiting to restart... See you soon!`)
        if (sent) await within(redis.set(QUIET, '1', { EX: 3600 }))
        // NX: keep the first failure of an outage, not the latest
        else await within(redis.set(NOTE, `${new Date().toISOString()}: ${reason}`, { NX: true }))
      } catch (err) {
        log.warn(`could not record notice: ${err instanceof Error ? err.message : err}`)
      }
    },
    /** Call once connected: delivers the note from an outage that couldn't be announced. */
    async welcomeBack () {
      try {
        const note = await within(redis.get(NOTE))
        if (note && await send(`I'm back. Something went wrong and I had to restart (${note}).`)) await within(redis.del(NOTE))
      } catch (err) {
        log.warn(`could not deliver notice: ${err instanceof Error ? err.message : err}`)
      }
    }
  }
}
