// @ts-check
// Decides when the bot is broken for good: unhealthy without a break for `limitMs`.

/**
 * @param {{
 *   problem: () => string | null,
 *   onHealthy: () => void,
 *   onGiveUp: (reason: string) => void,
 *   limitMs: number,
 *   now?: () => number
 * }} opts  `problem` returns what is wrong right now, or null when all is well
 * @returns {() => void} call this on a timer
 */
export function createWatchdog ({ problem, onHealthy, onGiveUp, limitMs, now = Date.now }) {
  let brokenSince = now() // not healthy until proven so: a stuck startup counts too
  let done = false
  return () => {
    if (done) return
    const reason = problem()
    if (reason === null) {
      brokenSince = 0
      return onHealthy()
    }
    brokenSince ||= now()
    if (now() - brokenSince < limitMs) return
    done = true
    onGiveUp(reason)
  }
}
