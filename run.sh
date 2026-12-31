#!/bin/bash
# Update and (re)start the bot: pull the repo and the image, restart only if the image,
# compose.yml, .env or a quote file changed, or the bot isn't healthy. Also installs the
# systemd timers.
#   ./run.sh        ./run.sh -f   (restart regardless)        ./run.sh -n   (don't git pull)
set -euo pipefail
self=$(readlink -f "$0")
cd "$(dirname "$self")"
# `su - diglett` doesn't set this, and podman without it keeps its runtime files in /tmp
export XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-/run/user/$(id -u)}

say() { echo "run.sh: $*"; }
force= pull=1
while getopts fn opt; do
  case $opt in
    f) force=1 ;;
    n) pull= ;;
    *) echo "usage: run.sh [-f] [-n]" >&2; exit 2 ;;
  esac
done

if [ -n "$pull" ] && [ -z "${RUN_SH_PULLED:-}" ]; then
  say "repo: pulling"
  git pull -q --ff-only
  say "repo: at $(git log -1 --format='%h %s')"
  RUN_SH_PULLED=1 exec "$self" "$@"   # start over: the pull may have changed this script
fi

[ -f .env ] || { echo "run.sh: copy .env.example to .env and fill it in" >&2; exit 1; }
container=diglett_diglett_1

say "timers: installing"
units=${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user
mkdir -p "$units"
cp systemd/* "$units"/
systemctl --user daemon-reload
systemctl --user enable -q --now diglett-watchdog.timer diglett-prune.timer

# pull before touching the running bot, so a failed pull leaves it alone
image=$(sed -n 's/^DIGLETT_IMAGE=\([^ #]*\).*/\1/p' .env | tail -1)
image=${image:-ghcr.io/mike503/diglett:latest}
if [[ $image != localhost/* ]]; then
  say "image: pulling $image"
  podman pull -q "$image" >/dev/null
fi
shopt -s nullglob
want="$(podman image inspect -f '{{.Id}}' "$image") $(cat compose.yml .env quotes/*.txt | sha256sum | cut -d' ' -f1)"

healthy() { podman exec "$container" sh -c 'find /tmp/healthy -mmin -2 | grep -q .' >/dev/null 2>&1; }

if [ -n "$force" ]; then
  why="forced with -f"
elif ! healthy; then
  why="it isn't healthy"
elif [ "$(cat .deployed 2>/dev/null)" != "$want" ]; then
  why="image, compose.yml, .env or quotes changed"
else
  say "bot: already up to date, left running"
  exit 0
fi

say "bot: restarting ($why)"
# down and up, not restart: that also rebuilds the rootless network
out=$(podman-compose down 2>&1) || true
out=$(podman-compose up -d 2>&1) || true
say "bot: waiting for it to connect"
for _ in $(seq 30); do
  if healthy; then
    echo "$want" > .deployed
    say "bot: started"
    exit 0
  fi
  sleep 3
done
say "bot: did not become healthy" >&2
echo "$out" >&2
podman logs --tail 30 "$container" >&2 || true
exit 1
