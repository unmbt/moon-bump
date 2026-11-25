# moon-bump CLI Reference

## Synopsis

```bash
moon-bump [release] [files...] [options]
moon-bump work [release] [member] [options]
moon-bump work init [paths...]
moon-bump -V | --version
moon-bump -h | --help
```

The first positional argument is treated as the release when it is a valid release keyword or SemVer; every other positional argument is a file to update (or, in `work` mode, a single member path). `--release` overrides the positional release.

## Release Grammar

| Input | Meaning |
|---|---|
| `prompt` (default) | Interactive menu — **never use in non-interactive shells** |
| `major`, `minor`, `patch` | Standard SemVer bump |
| `premajor`, `preminor`, `prepatch` | Bump and start a prerelease `<next>-<preid>.1` |
| `prerelease` | Increment the prerelease counter (or start one from a stable version) |
| `next` | `prerelease` if the current version is a prerelease, otherwise `patch` |
| `conventional` | `prerelease` if currently prerelease; otherwise major / minor / patch inferred from commits since the latest tag |
| `1.2.3`, `2.0.0-rc.1`, … | Exact version (validated and normalized as SemVer) |

Conventional Commit parsing: a header `type(scope)!: description` with `!` or a body line starting with `BREAKING CHANGE:` / `BREAKING-CHANGE:` is breaking; type `feat` is minor; everything else is patch. The commit range is `<git describe --tags --abbrev=0>..HEAD`, or all history when no tag exists.

## Options

| Option | Description | Default |
|---|---|---|
| `--release <value>` | Release type or exact version | `prompt` |
| `[files...]` | Files to update; `moon.mod` is edited structurally, other files use boundary-aware text replacement of the current version | `moon.mod` |
| `--preid <id>` | Prerelease identifier | `beta` |
| `--commit`, `-c <template>` | Commit message template (value required) | `release: v%s` |
| `--no-commit` | No commit, tag or push; files and scripts still run | `false` |
| `--tag`, `-t <template>` | Annotated tag name template (value required) | `v%s` |
| `--no-tag` | No tag | `false` |
| `--sign` | `git commit -S` and `git tag -s` | `false` |
| `--push`, `-p` / `--no-push` | `git push`, then push only this release's tag | `true` |
| `--update` / `--no-update` | Run `moon update` after file changes | `false` |
| `--all`, `-a` | Stage all changes (`git add .`) **and skip the clean-tree check** | `false` |
| `--git-check` / `--no-git-check` | Require a clean working tree | `true` |
| `--verify` / `--no-verify` | Run or skip Git hooks on commit | `true` |
| `--yes`, `-y` | Skip the confirmation prompt | `false` |
| `--cwd <dir>` | Working directory for files, config, Git and commands | `.` |
| `--recursive`, `-r` | Update every `moon.mod` found recursively (skips `.git`, `_build`, `.mooncakes`, `fixture(s)`); ignored when files are given | `false` |
| `--select` | Interactive member + release selection; only with `work` — **interactive** | `false` |
| `--ignore-scripts` | Skip `preversion`, `version`, `postversion` | `false` |
| `--execute`, `-x <cmd>` | Shell command after file updates, before the `version` script | - |
| `--current-version <ver>` | Override the version used for calculation and text replacement (required if no `moon.mod` is selected) | - |
| `--print-commits` / `--no-print-commits` | Print commits since the latest tag | `true` |
| `--quiet`, `-q` | Suppress progress output and the final `Released` line | `false` |
| `--config`, `--configFilePath <path>` | Explicit JSON config path (must exist) | `bump.config.json` |

Template rule: if the template contains `%s`, every `%s` is replaced with the version; otherwise the version is appended (`"v"` → `v1.2.3`).

## Output

Progress lines (suppressed by `--quiet`):

```text
Release 1.2.3 -> 1.2.4
  files: moon.mod
  commit: release: v1.2.4
  tag: v1.2.4
  push: yes
preversion: <command>
updated moon.mod
skipped README.md: version not found
dependencies updated
executed: <command>
commit created
annotated tag created
commit and release tag pushed
Released 1.2.4
```

Workspace plans print `Workspace releases` followed by `  <member>: <old> -> <new>` lines.

No-op: `Version unchanged at 1.2.3; nothing to do` (exit code `0`).

## Exit Codes

| Code | Meaning |
|---:|---|
| `0` | Release completed, or no-op |
| `1` | Any error; stdout contains `Error: <message>` |

Error message prefixes:

| Prefix | Category |
|---|---|
| `Invalid argument:` | Bad flags, unknown release keyword, invalid SemVer, impossible increment |
| `Configuration error:` | Missing explicit config, invalid JSON, wrong field type |
| `Manifest error:` | Missing / duplicate / unquoted `version`, no files matched, `moon.work` not found, unknown workspace member |
| `I/O error:` | File read/write/scan failures, missing files, process spawn failures |
| `Git error:` | Dirty working tree, not a Git repository, cannot read commits |
| `Command failed with exit code N:` | A subprocess outside the release steps failed (e.g. `moon work init` delegation) |
| `Release partially completed:` | A release step (script, file write, `moon update`/`moon work sync`, `--execute`, git add/commit/tag/push) failed; lists the steps that already completed (`none` means nothing changed) — see troubleshooting |
| `Aborted` | Confirmation declined or Ctrl+C |
