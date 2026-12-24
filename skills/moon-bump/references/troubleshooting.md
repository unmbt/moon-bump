# moon-bump Troubleshooting Guide

## 1. The command hangs

- **Cause**: An interactive prompt is waiting for raw keyboard input: no release was given (or `release: "prompt"` in config), `work` without a release type, `--select`, or `--yes` was omitted so the `Continue? (Y/n)` prompt is waiting.
- **Fix**: Kill the process. Re-run with an explicit release and `--yes`, e.g. `moon-bump patch --yes --no-push`. Nothing was written while the prompt was open.

## 2. `Error: Git error: working tree is not clean`

- **Cause**: `git status --porcelain` is not empty.
- **Fix**: Ask the user to commit or stash their changes. Only if the user wants those changes included in the release commit, re-run with `--all` (stages everything). `--no-git-check` skips the check but commits only the edited version files, leaving other changes uncommitted.

## 3. `Error: Invalid argument: ...`

| Message | Fix |
|---|---|
| `invalid release or version: <x>` | Use a valid keyword or SemVer. CLI spellings are `prepatch` / `preminor` / `premajor` |
| `failed to parse arguments: ...` | Check flags; `--commit` / `--tag` require a value (use `--no-commit` / `--no-tag` to disable) |
| `cannot increment <v> as <type>` | The bump is impossible for the current version; choose another release type or an exact version |

## 4. `Error: Manifest error: ...`

| Message | Fix |
|---|---|
| `top-level \`version\` field not found` | Add `version = "0.1.0"` at the top level of `moon.mod` |
| `duplicate top-level \`version\` fields` | Keep exactly one top-level `version` |
| `\`version\` must be a quoted string` | Write `version = "x.y.z"` |
| `invalid current version: <v>` | Fix the version in `moon.mod`, or pass `--current-version` |
| `no moon.mod was selected and --current-version was not provided` | Include `moon.mod` in the file list or pass `--current-version` |
| `moon.work not found from \`<dir>\`` | Run `work` inside a workspace, or `moon-bump work init` first |
| `workspace member not found: \`<path>\`` | Use a path listed in `moon.work`, relative to the `moon.work` directory |
| `workspace mode accepts one member path at a time` | Run one command per member |

## 5. `Error: Configuration error: ...`

- Explicit `--config` file missing, invalid JSON, not an object, or a field of the wrong type (e.g. `files` must be an array of strings). Fix `bump.config.json`; see [configuration-and-workspace.md](./configuration-and-workspace.md).

## 6. `Error: Command failed with exit code N: ...`

- A subprocess outside the release pipeline failed (for example `moon work init` delegated by `moon-bump work init`). The message includes `[cwd=...]` and the exact command. Fix the underlying failure and re-run; no release step has run.

## 7. `Error: Release partially completed: failed during <step>; completed local steps: <list>; cause: <error>`

The most important case. Every failure inside the release pipeline (lifecycle scripts, file writes, `moon update` / `moon work sync`, `--execute`, git add/commit/tag/push) is reported this way.

- **`completed local steps: none`** (typically `failed during preversion`, e.g. failing `moon test`): nothing was changed. Fix the cause and re-run the same command.
- **Anything else**: **do not re-run moon-bump** — it would bump again from the already-bumped version. Recover based on the last completed step:

| Last completed step | State | Recover forward | Roll back (ask the user first) |
|---|---|---|---|
| `updated <file>` / `moon update` / `moon work sync` / `execute hook` | Files edited, nothing committed | Fix the cause, then `git add <files> && git commit -m "release: vX" && git tag -a vX -m vX` | `git restore <files>` (or `git checkout -- <files>`) |
| `git add` | Changes staged | `git commit -m "release: vX"`, then tag | `git restore --staged . && git restore <files>` |
| `git commit` | Release commit exists, no tag | `git tag -a vX -m vX`, then push if wanted | `git reset --soft HEAD~1` then restore files |
| `git tag` | Commit + tag local | Fix the cause (often `postversion`), then push if wanted | `git tag -d vX && git reset --hard HEAD~1` (destructive) |
| `git push` | Commit pushed, tag not pushed | `git push <remote> refs/tags/vX:refs/tags/vX` | Do not rewrite pushed history; ask the user |

Common `git push` causes:

- **No upstream branch**: `git push -u origin <branch>`, then push the tag ref.
- **Rejected (non-fast-forward)**: someone pushed first. Ask the user; usually `git pull --rebase` then push, and re-create the tag on the rebased commit if needed.
- **Auth failure**: the user must fix credentials; then push commit and tag manually.

## 8. Version file not updated (`skipped <file>: version not found`)

- Extra files are matched by the **exact current version** string, and only where it is not adjacent to other digits or dots (so `v1.2.3` matches, but `1.2` does not match `1.2.0`). If the file shows a different version, fix it manually so it matches before the next release.

## 9. Workspace release created no tag

- Expected when members end with different versions: one tag cannot represent several versions. Create per-member tags manually if the user wants them (e.g. `git tag -a core@1.3.0 -m core@1.3.0`).

## 10. CI did not publish after the tag was pushed

- Confirm the tag matches the workflow trigger (commonly `v*`) and that it was actually pushed: `git ls-remote --tags origin vX`.
- Check that the tag version equals the `version` in `moon.mod` if the workflow validates it.
- Inspect the CI run; publishing to mooncakes.io usually requires a `MOONCAKES_CREDENTIALS`-style secret containing `~/.moon/credentials.json`.

## 11. Garbled characters on Windows

- moon-bump uses UTF-8 console APIs via `unmbt/clack` and `moonbitlang/core/async/stdio` and enables VT processing on stdout. If output from child scripts is still garbled, run in Windows Terminal / PowerShell 7, or pass `--quiet`.
