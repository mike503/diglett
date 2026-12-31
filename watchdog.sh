#!/bin/bash
# Run by diglett-watchdog.timer. The bot exits by itself when it can't reach Slack, but a
# restarted container keeps the same network. If that is what broke (e.g. pasta died), only
# taking the whole stack down and up fixes it. Acts on the second failed check in a row.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
export XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-/run/user/$(id -u)}
strikes=$XDG_RUNTIME_DIR/diglett-watchdog.strike

if podman exec diglett_diglett_1 sh -c 'find /tmp/healthy -mmin -2 | grep -q .' >/dev/null 2>&1; then
  rm -f "$strikes"
  exit 0
fi
if [ ! -e "$strikes" ]; then
  : > "$strikes"
  echo "bot is unhealthy; will restart the stack if it still is at the next check"
  exit 0
fi
rm -f "$strikes"
echo "bot is still unhealthy; taking the stack down and up"
podman-compose down || true
podman-compose up -d
