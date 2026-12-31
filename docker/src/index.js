// @ts-check
// diglett: a small Slack bot (Socket Mode, no listening ports) backed by redis.
// Required env vars are validated by docker/entrypoint.sh before we get here.

import './timestamps.js'
import { writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { App, LogLevel } from '@slack/bolt'
import { createClient } from 'redis'
import { loadConfig } from './config.js'
import { loadQuotes } from './quotes.js'
import { Karma } from './karma.js'
import { createUserResolver } from './users.js'
import { createHandler } from './handler.js'
import { createImageSearch } from './images.js'
import { createNotifier } from './notify.js'
import { createWatchdog } from './watchdog.js'

const errMsg = (/** @type {unknown} */ e) => (e instanceof Error ? e.message : String(e))
// Exit after a pause: the restart policy has no back-off of its own.
const die = async (/** @type {string} */ msg) => {
  console.error(`diglett: ${msg}`)
  await sleep(30_000)
  process.exit(1)
}
// How long Slack or redis may stay unreachable before we exit and start over.
const BROKEN_LIMIT_MS = 180_000
// The container healthcheck and watchdog.sh look at this file's age.
const HEARTBEAT = '/tmp/healthy'

/** @type {import('redis').RedisClientType | undefined} */
let redis
/** @type {App | undefined} */
let app
// true once we have been connected; until then a failure is a startup failure
let announced = false

// Signals and crashes are handled first so even a stuck startup is stoppable.
// PID 1 in a container: node ignores SIGTERM unless handled.
let stopping = false
async function stop (/** @type {string} */ signal) {
  if (stopping) return
  stopping = true
  console.log(`${signal} received, shutting down`)
  setTimeout(() => process.exit(1), 5000).unref()
  try { await app?.stop() } catch (err) { console.error('stop error:', errMsg(err)) }
  try { await redis?.quit() } catch { /* not connected */ }
  process.exit(0)
}
process.on('SIGTERM', () => stop('SIGTERM'))
process.on('SIGINT', () => stop('SIGINT'))

/** @type {ReturnType<typeof createNotifier> | undefined} */
let notifier
let failing = false
// Anything fatal: say so, then exit and let the restart policy bring us back.
async function fail (/** @type {string} */ reason) {
  if (failing || stopping) return
  failing = true
  console.error(`diglett: Something went wrong (${reason}), exiting to restart... See you soon!`)
  await notifier?.goodbye(reason)
  // pause as die() does, or a bad token means a restart every second
  if (!announced) await sleep(30_000)
  process.exit(1)
}
process.on('unhandledRejection', (err) => fail(`unhandled error: ${errMsg(err)}`))
process.on('uncaughtException', (err) => fail(`crash: ${errMsg(err)}`))

let config
try { config = loadConfig() } catch (err) { await die(errMsg(err)) }

const quotes = await loadQuotes(config.quotesDir)
console.log(`quotes: ${[...quotes].map(([t, l]) => `!${t} (${l.length})`).join(', ') || 'none'}`)

// Give up if redis is unreachable at startup; once connected, reconnect forever.
let redisReady = false
redis = createClient({
  url: config.redisUrl,
  socket: {
    reconnectStrategy: (retries) =>
      !redisReady && retries >= 15 ? new Error('could not reach redis') : Math.min(retries * 200, 3000)
  }
})
redis.on('error', (err) => console.error('redis error:', err.message))
try { await redis.connect() } catch (err) { await die(`redis connection failed: ${errMsg(err)}`) }
redisReady = true

app = new App({
  token: config.botToken,
  appToken: config.appToken,
  socketMode: true,
  logLevel: LogLevel.INFO
})

const web = app.client
notifier = createNotifier({
  post: (channel, text) => web.chat.postMessage({ channel, text }),
  redis,
  channels: config.alertChannels
})

// Started before we talk to Slack, so a startup that hangs is caught too.
const socket = /** @type {any} */ (app).receiver.client
setInterval(createWatchdog({
  limitMs: BROKEN_LIMIT_MS,
  problem: () => {
    if (!redis?.isReady) return 'lost redis'
    return socket.websocket?.isActive() ? null : 'lost the connection to Slack'
  },
  onHealthy: () => {
    try { writeFileSync(HEARTBEAT, '') } catch (err) { console.warn('heartbeat failed:', errMsg(err)) }
    if (!announced) { announced = true; notifier?.welcomeBack() }
  },
  onGiveUp: fail
}), 10_000)

let botUserId
try {
  botUserId = String((await app.client.auth.test()).user_id)
} catch (err) {
  await die(`could not authenticate with Slack: ${errMsg(err)}`)
}

const handler = createHandler({
  karma: new Karma(redis),
  resolveUser: createUserResolver(app.client),
  quotes,
  imageSearch: createImageSearch(config),
  allowSelf: config.allowSelfKarma,
  adminIds: config.adminIds,
  botUserId,
  botName: config.botName
})

app.message(async (args) => {
  try {
    await handler(args)
  } catch (err) {
    console.error('handler error:', errMsg(err))
  }
})

try { await app.start() } catch (err) { await fail(`could not connect to Slack: ${errMsg(err)}`) }
console.log(`${config.botName} ${process.env.DIGLETT_VERSION ?? 'dev'} is running as ${botUserId}`)
