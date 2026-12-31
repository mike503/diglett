# diglett

A small Slack bot: karma (`thing++`, `thing--`, `!karma`), quotes, and
`!image me <query>`. Slack Bolt in Socket Mode (outbound only, no
listening ports) plus redis. Node and every dependency live in the container
image; nothing is installed on the host.

## Run

1. Create the Slack app from `docs/slack-app-manifest.yaml` (instructions at the top of the file).
2. `cp .env.example .env` and fill it in.
3. Optionally add quote files to `quotes/` (see below).
4. `./run.sh`, then `podman compose logs -f diglett`
5. Invite the bot to a channel and say `!help`.

## Quotes

Each `quotes/<trigger>.txt` file is a command: `!<trigger>` says one random line of it.
One quote per line; names are letters, digits, `-` and `_` (`help`, `karma`, `image`
and `img` are taken). To try the example:
`cp quotes/fortune.txt.example quotes/fortune.txt`. Your files there are git-ignored. Files are read at startup, so run `./run.sh` after changing them.

## Images and releases

`run.sh` pulls `ghcr.io/mike503/diglett:latest` (amd64 and arm64), built by GitHub
Actions from every push to `main`. A `vX.Y.Z` tag cuts a GitHub release and an image
with that version; set `DIGLETT_IMAGE` in `.env` to pin one. See `CHANGELOG.md`.

## Layout

- `run.sh` – pull, restart if something changed; installs the timers
- `backup.sh` – karma dump, `.env` and quote files into `~/backups`
- `watchdog.sh`, `systemd/` – user timers: watchdog (5 min) and image cleanup (weekly)
- `compose.yml` – the bot and redis
- `docker/` – everything that goes into the image
  - `Dockerfile`, `entrypoint.sh` (exits with a reason if a required variable is missing)
  - `src/index.js` – startup, Slack wiring, shutdown
  - `src/handler.js` – message handling (all I/O injected, so it is unit-tested)
  - `src/images.js` – `!image` via Brave Search (needs `BRAVE_API_KEY`). It posts the
    image's URL; nothing is downloaded or stored.
  - `src/commands.js` – pure text parsing; `src/karma.js` – redis sorted set `diglett`
  - `src/quotes.js` – loads `quotes/`
  - `test/` – `podman build --target test docker/` runs them in the container
- `quotes/` – mounted read-only into the bot

## When something breaks

- If Slack or redis is unreachable for 3 minutes, or the bot crashes, it says
  "Something went wrong (...), exiting to restart... See you soon!" and exits; the restart
  policy brings it back. The notice goes to `ALERT_CHANNEL`, or the admins by DM. If Slack
  can't be reached, it is delivered after recovery.
- A restart keeps the same container network. If the bot stays unhealthy, the watchdog
  takes the whole stack down and up: `journalctl --user -u diglett-watchdog`.

## Operations

- Use `machinectl shell diglett@` rather than `su - diglett`. Without `XDG_RUNTIME_DIR`,
  podman keeps its runtime files in `/tmp`, where `tmpreaper` deletes them after a week.
- Backups, from cron: `20 4 * * * $HOME/diglett/backup.sh > $HOME/nobackup/backup.log 2>&1`
- Upgrade a dependency without host node:
  `podman run --rm -v "$PWD"/docker:/app:Z -w /app docker.io/library/node:24-alpine npm install <pkg>`
- Base images are pinned by digest in `docker/Dockerfile` and `compose.yml`.

## Slack app icon

The icon is not part of the manifest; set it by hand under the app's
Basic Information -> Display Information (square PNG/JPG, 512-2000 px). Keep a
copy in `docs/` if you want it versioned.

## License

[MIT](LICENSE)
