// @ts-check
// Karma lives in one redis sorted set named "diglett": member = subject, score = karma.
// ZINCRBY is atomic, so concurrent ++ never loses an update.

export const KARMA_KEY = 'diglett'

/**
 * @typedef {{
 *   zIncrBy(key: string, inc: number, member: string): Promise<number | string>,
 *   zScore(key: string, member: string): Promise<number | string | null | undefined>,
 *   zRangeWithScores(key: string, start: number, stop: number, opts?: { REV?: boolean }): Promise<{ value: string, score: number }[]>,
 *   zRem(key: string, member: string): Promise<number>
 * }} SortedSetClient
 */

export class Karma {
  /** @param {SortedSetClient} redis @param {string} [key] */
  constructor (redis, key = KARMA_KEY) {
    this.redis = redis
    this.key = key
  }

  /** @param {string} subject @param {1 | -1} delta */
  async change (subject, delta) {
    return Number(await this.redis.zIncrBy(this.key, delta, subject))
  }

  /** @param {string} subject */
  async get (subject) {
    const s = await this.redis.zScore(this.key, subject)
    return s == null ? 0 : Number(s)
  }

  async top (n = 5) {
    const rows = await this.redis.zRangeWithScores(this.key, 0, n - 1, { REV: true })
    return rows.map(({ value, score }) => ({ name: value, karma: Number(score) }))
  }

  async bottom (n = 5) {
    const rows = await this.redis.zRangeWithScores(this.key, 0, n - 1)
    return rows.map(({ value, score }) => ({ name: value, karma: Number(score) }))
  }

  /** @param {string} subject */
  async kill (subject) {
    await this.redis.zRem(this.key, subject)
  }
}
