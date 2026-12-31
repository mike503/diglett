#!/bin/sh
# Fail fast, with a clear reason, if required configuration is missing.
set -eu

missing=0
require() { # name, prefix-or-empty, hint
  eval "val=\${$1:-}"
  if [ -z "$val" ]; then
    echo "diglett: ERROR: required environment variable $1 is not set ($3)" >&2
    missing=1
  elif [ -n "$2" ]; then
    case "$val" in
      "$2"*) ;;
      *) echo "diglett: ERROR: $1 does not look right: expected it to start with $2 ($3)" >&2; missing=1 ;;
    esac
  fi
}

require SLACK_BOT_TOKEN xoxb- "Slack bot token; see README / docs/slack-app-manifest.yaml"
require SLACK_APP_TOKEN xapp- "Slack app-level token with connections:write, for Socket Mode"
require REDIS_URL redis    "set by compose.yml to redis://redis:6379"

[ -n "${BRAVE_API_KEY:-}" ] || echo "diglett: NOTE: BRAVE_API_KEY not set; '!image' is disabled" >&2
[ -n "${ADMIN_USER_IDS:-}" ] || echo "diglett: NOTE: ADMIN_USER_IDS not set; 'karma empty' is disabled" >&2

if [ "$missing" -ne 0 ]; then
  echo "diglett: refusing to start; see .env.example" >&2
  exit 64
fi

exec "$@"
