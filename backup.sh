#!/usr/bin/env bash
# Dump diglett's karma (redis sorted set "diglett") from the compose redis container.
#
# Writes two files into the output dir (default: current dir), replaced on each successful run:
#   diglett-karma.redis  -> restore with: podman exec -i diglett_redis_1 redis-cli < diglett-karma.redis
#   diglett-karma.json   -> readable copy: {"subject": karma, ...}
#
# It also copies this host's .env to <output_dir>/env and quote files to <output_dir>/quotes/.
#
# Usage: ./backup.sh [output_dir]        (default: ~/backups)
# Env:   REDIS_CONTAINER (diglett_redis_1)   KEY (diglett)
#        REDIS_HOST/REDIS_PORT: talk to redis over the network instead of the container

set -euo pipefail
umask 077   # backups are private: files 0600, dirs 0700

# Every message is timestamped (this script's output goes to backup.log via cron).
log() { printf '%s %s\n' "$(date '+%Y-%m-%dT%H:%M:%S%z')" "$*"; }
err() { printf '%s ERROR %s\n' "$(date '+%Y-%m-%dT%H:%M:%S%z')" "$*" >&2; }
trap 'err "backup failed (line $LINENO); previous backup left untouched"' ERR

KEY="${KEY:-diglett}"
REPO="$(dirname "$(readlink -f "$0")")"
if [[ -n "${REDIS_HOST:-}" ]]; then
  R=(redis-cli -h "$REDIS_HOST" -p "${REDIS_PORT:-6379}")
else
  # cron has no user session env; rootless podman needs this
  export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"
  R=(podman exec -i "${REDIS_CONTAINER:-diglett_redis_1}" redis-cli)
fi

OUT_DIR="${1:-${BACKUP_DIR:-$HOME/backups}}"
mkdir -p "$OUT_DIR"
TMP="$(mktemp -d "$OUT_DIR/.dump.XXXXXX")"
trap 'rm -rf "$TMP"' EXIT

log "starting backup of key '$KEY' to $OUT_DIR"
EXISTS="$("${R[@]}" exists "$KEY")" || { err "cannot query redis (is the container running?)"; trap - ERR; exit 1; }
[[ "$EXISTS" == 1 ]] || { err "key '$KEY' not found"; trap - ERR; exit 1; }
[[ "$("${R[@]}" type "$KEY")" == zset ]] || { err "key '$KEY' is not a sorted set"; trap - ERR; exit 1; }

# member/score pairs, one per line (subjects never contain newlines: the bot strips control chars)
"${R[@]}" --raw zrange "$KEY" 0 -1 withscores > "$TMP/pairs.txt"
[[ -s "$TMP/pairs.txt" ]] || { err "key '$KEY' is empty; refusing to overwrite the last backup"; trap - ERR; exit 1; }

# Build both outputs in a temp dir and only then move them into place, so a failed
# run can never clobber the previous good backup. Members are hex-escaped in the
# restore file so quotes/unicode can't break it.
COUNT="$(python3 -I - "$KEY" "$TMP" <<'PY'
import json, sys
key, tmp = sys.argv[1], sys.argv[2]
lines = open(f"{tmp}/pairs.txt", encoding="utf-8").read().split("\n")
if lines and lines[-1] == "": lines.pop()
assert len(lines) % 2 == 0, "odd number of lines from ZRANGE WITHSCORES"
pairs = [(lines[i], lines[i + 1]) for i in range(0, len(lines), 2)]
data = {m: int(float(s)) for m, s in pairs}
assert len(data) == len(pairs), "duplicate members"
with open(f"{tmp}/diglett-karma.json", "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, indent=1, sort_keys=True); f.write("\n")
esc = lambda s: "".join(f"\\x{b:02x}" for b in s.encode("utf-8"))
with open(f"{tmp}/diglett-karma.redis", "w", encoding="utf-8") as f:
    f.write(f'DEL "{key}"\n')
    for i in range(0, len(pairs), 200):
        chunk = pairs[i:i + 200]
        f.write(f'ZADD "{key}" ' + " ".join(f'{int(float(s))} "{esc(m)}"' for m, s in chunk) + "\n")
print(len(pairs))
PY
)"
mv -f "$TMP/diglett-karma.json" "$OUT_DIR/diglett-karma.json"
mv -f "$TMP/diglett-karma.redis" "$OUT_DIR/diglett-karma.redis"
[[ ! -f "$REPO/.env" ]] || install -m 600 "$REPO/.env" "$OUT_DIR/env"
for f in "$REPO"/quotes/*.txt; do
  [[ -f "$f" ]] || continue
  mkdir -p "$OUT_DIR/quotes"
  install -m 600 "$f" "$OUT_DIR/quotes/"
done
log "OK: wrote $COUNT entries to $OUT_DIR/diglett-karma.json and $OUT_DIR/diglett-karma.redis"
log "restore with: podman exec -i ${REDIS_CONTAINER:-diglett_redis_1} redis-cli < $OUT_DIR/diglett-karma.redis"
