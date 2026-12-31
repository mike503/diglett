// @ts-check
// "!image <query>": returns one random image URL from Brave Search (image search).
// Fixed host, short timeout, safe-search forced on, only http(s) URLs returned.
// Errors never include the request URL or key.

/** @typedef {{ braveApiKey: string }} ImageConfig */

const isHttpUrl = (/** @type {unknown} */ u) => typeof u === 'string' && /^https?:\/\//i.test(u) && u.length < 2000

/** Slack only unfurls a link as an image if it looks like one. */
export function ensureImageExtension (/** @type {string} */ url) {
  return /(png|jpe?g|gif|webp)$/i.test(url) ? url : `${url}#.png`
}

/**
 * @param {ImageConfig} config
 * @param {{ fetchImpl?: typeof fetch, random?: () => number, timeoutMs?: number }} [opts]
 * @returns {((query: string) => Promise<string | null>) | null} null when BRAVE_API_KEY is not set
 */
export function createImageSearch (config, { fetchImpl = fetch, random = Math.random, timeoutMs = 5000 } = {}) {
  if (!config.braveApiKey) return null
  return async (query) => {
    const url = new URL('https://api.search.brave.com/res/v1/images/search')
    url.search = new URLSearchParams({ q: query, count: '20', safesearch: 'strict' }).toString()
    const res = await fetchImpl(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { accept: 'application/json', 'x-subscription-token': config.braveApiKey }
    })
    if (!res.ok) throw new Error(`brave HTTP ${res.status}`)
    const body = /** @type {any} */ (await res.json())
    const results = Array.isArray(body?.results) ? body.results : []
    const urls = results.map((/** @type {any} */ r) => r?.properties?.url).filter(isHttpUrl)
    return urls.length ? ensureImageExtension(urls[Math.floor(random() * urls.length)]) : null
  }
}
