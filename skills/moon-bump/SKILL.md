---
name: moon-bump
description: >-
  Guide for using the moon-bump CLI to bump versions and cut releases of
  MoonBit modules and moon.work workspaces: editing the version in moon.mod,
  running lifecycle scripts, creating the release commit and annotated tag,
  and pushing. Use when asked to bump/release/tag a MoonBit package, pick a
  patch/minor/major/prerelease/conventional version, release workspace members,
  configure bump.config.json or moon.mod lifecycle scripts, or recover from a
  failed or partial moon-bump run
  (发版、升级版本号、打 tag、MoonBit 发布、moon-bump).
---

# moon-bump Agent Guide

`moon-bump` is a bumpp-style, interactive version bumping and release CLI for MoonBit. One run edits the top-level `version` in `moon.mod` (plus optional extra files), runs lifecycle scripts, creates the release commit and annotated tag, and pushes them.

> **Tool selection**: Use `moon-bump` for local, one-command releases of a single module or a compact `moon.work` workspace. For PR-centric changesets, generated `CHANGELOG.md`, multi-package or mixed MoonBit/npm/Cargo releases and CI release pipelines, prefer `moonset`.

## Non-Negotiable Rules for Agents

1. **Never open the TUI.** `moon-bump` with no release, `moon-bump work` with no release type, `--select`, and any run without `--yes` read raw keyboard input and will hang a non-interactive shell. Always pass an explicit release (`patch`, `minor`, `major`, `prepatch`, `preminor`, `premajor`, `prerelease`, `next`, `conventional`, or an exact SemVer) **and** `--yes`.
2. **There is no `--dry-run`.** Before running, inspect the repository and state the planned outcome (current → next version, files, commit message, tag, push) to the user. See [Preflight](#1-preflight-read-only).
3. **Pushing is public and may publish.** `push` defaults to `true`, and a pushed `v*` tag often triggers CI that publishes to mooncakes.io. Unless the user explicitly asked to push or publish, run with `--no-push`, then push only after the user agrees.
4. **Do not bypass the clean-tree check.** If `git status --porcelain` is not empty, ask the user to commit or stash. Do not add `--all` or `--no-git-check` unless the user wants those changes in the release commit (`--all` stages everything **and** skips the check). Never use `--no-verify` to get past failing hooks without permission.
5. **Never blindly re-run after a failure.** On `Release partially completed: …`, read the listed completed steps and finish or roll back manually (see [troubleshooting](./references/troubleshooting.md)). Re-running would bump the version a second time.
6. **Respect project configuration.** `bump.config.json` (in `--cwd`) and `options(scripts)` in `moon.mod` change behavior: they may set `release`, `files`, `execute`, `all`, `push`, or run tests/builds. Read both before running.
7. **Use the CLI spellings.** On the command line, prerelease types are `prepatch` / `preminor` / `premajor` (no hyphen). `pre-patch` would be treated as a file path.

## Core Workflows

### 1. Preflight (read-only)

```bash
moon-bump -V                                  # is it installed?
git status --porcelain                        # must be empty (unless the user opts in)
git describe --tags --abbrev=0                # last release tag (commit range for `conventional`)
git log --oneline "$(git describe --tags --abbrev=0)..HEAD"   # commits since last tag
git rev-parse --abbrev-ref --symbolic-full-name "@{upstream}"  # needed for push
```

Then read:

- `moon.mod`: top-level `version = "x.y.z"` and optional `options(scripts: { ... })`.
- `bump.config.json` if present (defaults < config file < CLI flags).
- `moon.work` if the user asks for a workspace release.

If `moon-bump` is missing:

```bash
moon install unmbt/moon-bump/cmd/moon-bump   # recommended (~/.moon/bin)

# Pre-compiled binary (~/.unmbt)
curl -fsSL https://raw.githubusercontent.com/unmbt/moon-bump/master/scripts/install.sh | bash   # macOS/Linux
irm https://raw.githubusercontent.com/unmbt/moon-bump/master/scripts/install.ps1 | iex          # Windows
```

### 2. Choose the release

| Release | From `1.2.3` | From `1.2.3-beta.1` | Notes |
|---|---|---|---|
| `patch` / `minor` / `major` | `1.2.4` / `1.3.0` / `2.0.0` | `1.2.3` / `1.3.0` / `2.0.0` | Standard SemVer |
| `prepatch` / `preminor` / `premajor` | `1.2.4-beta.1` / `1.3.0-beta.1` / `2.0.0-beta.1` | `1.2.4-beta.1` / `1.3.0-beta.1` / `2.0.0-beta.1` | Identifier from `--preid` (default `beta`), counter starts at `1` |
| `prerelease` | `1.2.4-beta.1` | `1.2.3-beta.2` | Continue a prerelease line |
| `next` | `1.2.4` | `1.2.3-beta.2` | `prerelease` if already prerelease, else `patch` |
| `conventional` | inferred | `1.2.3-beta.2` | Since last tag: breaking (`type!:` or `BREAKING CHANGE:` footer) → major, any `feat` → minor, else patch |
| `x.y.z[-pre]` | exact | exact | Must be valid SemVer |

Resolving to the current version (`as-is`, or passing the exact current version) skips file writes while still running hooks, creating a release commit (`git commit --allow-empty`), tagging, and pushing (aligned with `bumpp`). It only short-circuits as a no-op when there are no edits **and** no release side effects (e.g. `--no-commit` with no scripts, `--execute`, or `--update`, or mixed-version workspace `as-is`).

### 3. Release a single module

```bash
# Safe default: commit + tag locally, no push
moon-bump patch --yes --no-push

# Inspect the result
git show --stat HEAD
git tag --points-at HEAD

# After the user approves publishing
git push
git push origin refs/tags/v1.2.4:refs/tags/v1.2.4
```

When the user explicitly asked for a full release (including push):

```bash
moon-bump minor --yes
```

Useful variations:

```bash
moon-bump prepatch --preid rc --yes --no-push              # 1.2.3 -> 1.2.4-rc.1
moon-bump 2.0.0 --yes --no-push                            # exact version
moon-bump patch moon.mod README.md --yes --no-push         # also bump README.md
moon-bump patch --commit "chore(release): v%s" --tag "v%s" --yes --no-push
moon-bump patch --no-commit --yes                          # only edit files + scripts (no commit/tag/push)
moon-bump patch --ignore-scripts --yes --no-push           # skip preversion/version/postversion
moon-bump patch --cwd path/to/module --yes --no-push       # run in another directory
```

`--execute "<cmd>"` runs after file updates. Without `--all`, only the edited files are committed, so files generated by the command stay uncommitted.

### 4. Release a `moon.work` workspace

```bash
moon-bump work patch --yes --no-push              # every member, each from its own current version
moon-bump work minor packages/core --yes --no-push   # exactly one member per run (path relative to moon.work)
```

- `moon work sync` always runs after file updates, and the commit stages everything (`git add .`).
- If members end up with different versions, the commit message becomes the `workspace` form and **no tag is created**.
- `moon-bump work --select` and `moon-bump work` without a type are interactive: never run them; ask the user which members and release types they want, then run one non-interactive command per member.
- `moon-bump work init [paths...]` just delegates to `moon work init`.

### 5. Handle the result

- Exit code `0`: success. Unless `--quiet`, the last line is `Released <version>` (or `Version unchanged at <v>; nothing to do`).
- Exit code `1`: any error. The message is printed to stdout as `Error: <message>`. Branch on its prefix (`Invalid argument:`, `Configuration error:`, `Manifest error:`, `I/O error:`, `Git error:`, `Command failed with exit code N:`, `Release partially completed:`, `Aborted`).

## Reference Guides (Load On Demand)

- **All flags, defaults, release grammar and output messages**: [references/cli-reference.md](./references/cli-reference.md)
- **`bump.config.json`, lifecycle scripts, execution order and workspace mode**: [references/configuration-and-workspace.md](./references/configuration-and-workspace.md)
- **Error messages, partial-failure recovery and common pitfalls**: [references/troubleshooting.md](./references/troubleshooting.md)
