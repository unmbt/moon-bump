# Changelog

## 0.1.6 - 2026-10-24

### Features

- Support MoonBit workspace releases: `moon-bump work [release] [member]` bumps every `moon.work` member (or one member) from its own current version, `work --select` picks members and per-member release types interactively, and `work init` delegates to `moon work init`. ([3c88810](https://github.com/unmbt/moon-bump/commit/3c88810))
- Show key hints (`↑/↓ move  Enter select  Ctrl+C cancel`) in the interactive release prompt. ([16958a2](https://github.com/unmbt/moon-bump/commit/16958a2))
- Generate the embedded version from `moon.mod` at build time so `moon-bump -V` always matches the published package. ([891ea8a](https://github.com/unmbt/moon-bump/commit/891ea8a))

## 0.1.5 - 2026-09-19

### Chores

- Update dependencies and CI configuration, and migrate the pre-build step to `rule` / `dev_build` in `moon.pkg`. ([4e483e1](https://github.com/unmbt/moon-bump/commit/4e483e1))

## 0.1.4 - 2026-08-24

### Features

- Handle download, checksum and PATH errors gracefully in the install scripts. ([2a86daa](https://github.com/unmbt/moon-bump/commit/2a86daa))

### Fixes

- Remove unnecessary `async` markers and warning suppressions. ([2e7e9dc](https://github.com/unmbt/moon-bump/commit/2e7e9dc))

### Documentation

- Expand the architecture, workflow, configuration and error-handling documents. ([a2a336c](https://github.com/unmbt/moon-bump/commit/a2a336c))

## 0.1.3 - 2026-08-11

### Features

- Round out release behavior and edge cases across configuration, file updates and Git steps. ([fa9e1a4](https://github.com/unmbt/moon-bump/commit/fa9e1a4))

## 0.1.2 - 2026-08-10

### Features

- Support installation through the MoonBit package manager: `moon install unmbt/moon-bump/cmd/moon-bump`. ([70c0797](https://github.com/unmbt/moon-bump/commit/70c0797))

## 0.1.0 - 2026-08-07

### Features

- Restore the original bumpp-style TUI for release selection and confirmation. ([3355189](https://github.com/unmbt/moon-bump/commit/3355189))

### Refactoring

- Restructure the code base into `internal/*` packages (model, cli, config, workflow, manifest, git, process, platform) and add white-box tests. ([91be6b6](https://github.com/unmbt/moon-bump/commit/91be6b6))

## 0.0.5 - 2026-07-24

### Features

- Support `--recursive` and explicit `[files...]` to update multiple manifests and text files. ([2716c5a](https://github.com/unmbt/moon-bump/commit/2716c5a))
- Run `moon update` (instead of `moon install`) after file changes with `--update`. ([d7ff39e](https://github.com/unmbt/moon-bump/commit/d7ff39e))
- Add the self-hosted release configuration. ([38abd4f](https://github.com/unmbt/moon-bump/commit/38abd4f))

### Fixes

- Fix lifecycle script execution. ([4e29edb](https://github.com/unmbt/moon-bump/commit/4e29edb))
- Fix installed-version detection in the install scripts. ([2a829fe](https://github.com/unmbt/moon-bump/commit/2a829fe))

## 0.0.4 - 2026-07-22

### Features

- Stage release files with `git add` and push the commit and release tag. ([f708f07](https://github.com/unmbt/moon-bump/commit/f708f07))

## 0.0.3 - 2026-07-22

### Features

- Print the commits since the latest tag before choosing a version. ([181abd0](https://github.com/unmbt/moon-bump/commit/181abd0))
- Read the CLI version dynamically from `moon.mod`. ([8f73388](https://github.com/unmbt/moon-bump/commit/8f73388))

### Chores

- Add the MIT License. ([90bd4a6](https://github.com/unmbt/moon-bump/commit/90bd4a6))

## 0.0.2 - 2026-07-22

### Features

- Initial release: interactive version prompt, release plan, commit, tag and push for MoonBit modules. ([f36941c](https://github.com/unmbt/moon-bump/commit/f36941c))
- Switch the Windows console to UTF-8 while running. ([971e565](https://github.com/unmbt/moon-bump/commit/971e565))
- Add CI and the pre-compiled binary install scripts. ([b8a90d5](https://github.com/unmbt/moon-bump/commit/b8a90d5))
