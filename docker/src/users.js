// @ts-check
// On-demand Slack user lookup with an in-memory TTL cache. Nothing is stored.

/**
 * @param {{ users: { info(args: { user: string }): Promise<any> } }} client
 * @param {{ ttlMs?: number, now?: () => number }} [opts]
 */
export function createUserResolver (client, { ttlMs = 60 * 60 * 1000, now = Date.now } = {}) {
  /** @type {Map<string, { at: number, value: { id: string, names: string[] } | null }>} */
  const cache = new Map()

  return async function resolveUser (/** @type {string} */ id) {
    const hit = cache.get(id)
    if (hit && now() - hit.at < ttlMs) return hit.value
    /** @type {{ id: string, names: string[] } | null} */
    let value = null
    try {
      const { user } = await client.users.info({ user: id })
      const p = user?.profile ?? {}
      const names = [p.display_name, p.real_name, user?.real_name, user?.name]
        .map((x) => String(x ?? '').trim().toLowerCase())
        .filter(Boolean)
      if (names.length) value = { id, names: [...new Set(names)] }
    } catch {
      value = null // unknown user / API hiccup: treated as "can't resolve"
    }
    cache.set(id, { at: now(), value })
    return value
  }
}
