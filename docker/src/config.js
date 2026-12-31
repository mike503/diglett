// @ts-check
// Environment configuration. docker/entrypoint.sh checks the required
// variables first; this is the typed view of them (and a second line of defence).

/**
 * @param {Record<string, string | undefined>} env
 */
export function loadConfig (env = process.env) {
  const problems = []
  const need = (/** @type {string} */ name, /** @type {RegExp | undefined} */ shape, /** @type {string} */ hint = '') => {
    const v = (env[name] ?? '').trim()
    if (!v) problems.push(`${name} is not set${hint ? ` (${hint})` : ''}`)
    else if (shape && !shape.test(v)) problems.push(`${name} does not look right${hint ? ` (${hint})` : ''}`)
    return v
  }

  const botToken = need('SLACK_BOT_TOKEN', /^xoxb-/, 'bot token, starts with xoxb-')
  const appToken = need('SLACK_APP_TOKEN', /^xapp-/, 'app-level token for Socket Mode, starts with xapp-')
  const redisUrl = need('REDIS_URL', /^rediss?:\/\//, 'e.g. redis://redis:6379')
  if (problems.length) throw new Error(`invalid configuration:\n  - ${problems.join('\n  - ')}`)

  const list = (/** @type {string} */ name) => (env[name] ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  const admins = list('ADMIN_USER_IDS')
  const alerts = list('ALERT_CHANNEL')

  return {
    botToken,
    appToken,
    redisUrl,
    quotesDir: (env.QUOTES_DIR ?? '').trim() || '/app/quotes',
    botName: (env.BOT_NAME ?? 'diglett').trim() || 'diglett',
    allowSelfKarma: /^(1|true|yes)$/i.test((env.KARMA_ALLOW_SELF ?? '').trim()),
    braveApiKey: (env.BRAVE_API_KEY ?? '').trim(),
    adminIds: new Set(admins),
    // where "something went wrong" goes; admins get a DM if no channel is set
    alertChannels: alerts.length ? alerts : admins
  }
}
