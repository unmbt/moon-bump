# Configuration, Lifecycle Scripts & Workspaces

## Configuration Sources

Priority (low → high): built-in defaults < `bump.config.json` < CLI flags.

- Default path: `bump.config.json` resolved relative to `--cwd`. A missing default file is silently ignored.
- `--config <path>` / `--configFilePath <path>`: the file must exist and be a JSON object, otherwise `Configuration error`.

## `bump.config.json` Fields

| Field | Type | Default | CLI equivalent |
|---|---|---|---|
| `release` | `string` | `"prompt"` | `[release]`, `--release` |
| `preid` | `string` | `"beta"` | `--preid` |
| `commit` | `bool \| string` | `true` (`release: v%s`) | `--commit` / `--no-commit` |
| `tag` | `bool \| string` | `true` (`v%s`) | `--tag` / `--no-tag` |
| `sign` | `bool` | `false` | `--sign` |
| `push` | `bool` | `true` | `--push` / `--no-push` |
| `update` | `bool` | `false` | `--update` / `--no-update` |
| `all` | `bool` | `false` | `--all` |
| `noGitCheck` | `bool` | `false` | `--no-git-check` |
| `confirm` | `bool` | `true` | `--yes` sets `false` |
| `noVerify` | `bool` | `false` | `--no-verify` |
| `files` | `string[]` | `["moon.mod"]` | `[files...]` |
| `cwd` | `string` | `"."` | `--cwd` |
| `ignoreScripts` | `bool` | `false` | `--ignore-scripts` |
| `recursive` | `bool` | `false` | `--recursive` |
| `workspace` | `bool` | `false` | `work` subcommand |
| `workspaceSelect` | `bool` | `false` | `--select` (interactive) |
| `printCommits` | `bool` | `true` | `--print-commits` / `--no-print-commits` |
| `quiet` | `bool` | `false` | `--quiet` |
| `currentVersion` | `string` | - | `--current-version` |
| `execute` | `string` | - | `--execute` |

`commit` / `tag`: `true` or absent → default template, `false` → step disabled, string → custom template.

> **Agent check**: if the config sets `"confirm": false` and a `release`, a bare `moon-bump` run is already non-interactive and will push by default. If it sets `"workspaceSelect": true`, any `work` run is interactive. Always read the config before running.

Examples:

```json
{ "release": "conventional", "update": true, "files": ["moon.mod", "README.md"] }
```

```json
{ "commit": false, "tag": false, "push": false }
```

## Lifecycle Scripts

Read from the primary (first selected) `moon.mod`:

```moonbit
options(
  scripts: {
    "preversion": "moon test",
    "version": "moon build --release",
    "postversion": "echo released",
  },
)
```

- Values must be quoted strings.
- Executed with `cmd /d /s /c <script>` on Windows and `sh -c <script>` elsewhere, in `--cwd`.
- `--ignore-scripts` disables all three. `--execute` is independent of scripts.

## Execution Order

```text
preversion
→ write file edits
→ moon work sync (workspace) | moon update (--update)
→ --execute command
→ version script
→ git add (+ git commit)          # edited files only; "." with --all or in workspace mode
→ git tag -a/-s <tag> -m <tag>
→ postversion script
→ git push
→ git push <remote> refs/tags/<tag>:refs/tags/<tag>
```

- Push remote resolution: `remote.pushDefault` → remote of the current upstream branch → `origin`.
- `git push` (commit) uses Git's default behavior, so the current branch needs an upstream.
- The whole plan is skipped when the target version equals the current version and nothing changes.

## Workspace Mode (`work`)

- `moon.work` is searched from `--cwd` upwards; its directory becomes the effective working directory.
- Every member listed in `members` must contain a `moon.mod`.
- `moon-bump work <release>`: each member is bumped from **its own** current version with the same release type.
- `moon-bump work <release> <member>`: one member only; the path is relative to the `moon.work` directory and may be a directory or a `.../moon.mod` path. Passing more than one member is an error (`workspace mode accepts one member path at a time`).
- `moon work sync` always runs; commits stage the whole workspace (`git add .`).
- Same resulting version for all bumped members → normal commit message and tag. Different versions → commit message rendered with `workspace` instead of a version (`release: workspace`) and **no tag**.
- `moon.work` itself is never edited.
- Interactive only (do not run as an agent): `moon-bump work` without a release, `moon-bump work --select`.

## Multi-File & Recursive Modes

- `moon-bump patch moon.mod README.md`: the current version comes from `moon.mod`; in `README.md` every occurrence of the exact current version not adjacent to other digits or dots is replaced. Files where the version is not found are reported as `skipped`.
- `moon-bump patch --recursive`: updates every `moon.mod` under `--cwd` to the same new version, computed from the first manifest (sorted by path). Prefer `work` for real workspaces.
- Without any `moon.mod` (e.g. `moon-bump patch VERSION.txt`), pass `--current-version`.
