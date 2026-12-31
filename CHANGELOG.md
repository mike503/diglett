# Changelog

All notable changes to diglett are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.0] - 2026-12-31

### Added

- Karma (`thing++`, `thing--`, `!karma`) kept in redis.
- Quotes: each `quotes/<trigger>.txt` file is a `!<trigger>` command.
- `!image me <query>` through Brave Search.
- Self-restart and a watchdog when Slack or redis can't be reached.
- Multi-arch image on `ghcr.io/mike503/diglett`.

[Unreleased]: https://github.com/mike503/diglett/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/mike503/diglett/releases/tag/v1.0.0
