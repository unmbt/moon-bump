<div align="center">

# 🌕 moon-bump

**One command, one clean release.**
*Bump the version, commit, tag and push — the bumpp experience, native to MoonBit.*

An elegant, interactive version bumping tool for [MoonBit](https://www.moonbitlang.com) modules and workspaces

<br/>

[![Build Status](https://img.shields.io/github/actions/workflow/status/unmbt/moon-bump/ci.yml?style=flat-square)](https://github.com/unmbt/moon-bump/actions)
[![Release](https://img.shields.io/github/v/release/unmbt/moon-bump?style=flat-square)](https://github.com/unmbt/moon-bump/releases)
[![License](https://img.shields.io/github/license/unmbt/moon-bump?style=flat-square)](LICENSE)
![MoonBit](https://img.shields.io/badge/MoonBit-native-3B82F6?style=flat-square)
![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Linux%20%7C%20macOS-2EA44F?style=flat-square)
[![Inspired by](https://img.shields.io/badge/inspired%20by-bumpp-F59E0B?style=flat-square)](https://github.com/antfu/bumpp)

**English** · [简体中文](README.zh.md) · [Docs](docs/architecture.md) · [Agent Skill](skills/moon-bump/SKILL.md)

</div>

---

## Why moon-bump

Shipping a release should not be a ritual of hand-edited version strings, forgotten tags and half-pushed commits.
**moon-bump** follows the spirit of [bumpp](https://github.com/antfu/bumpp): pick a version (or let it infer one from your commits), review a one-screen release plan, and let a single command take care of the rest — `moon.mod`, lifecycle scripts, commit, annotated tag and push, in a strict and predictable order.

It understands MoonBit natively: it edits the top-level `version` of `moon.mod` structurally (never with a blind regex), reads lifecycle scripts from `options(scripts)`, and walks the members of a `moon.work` workspace.

## ✨ Features

| | Feature | What it means |
|:-:|---|---|
| 🎨 | **Guided releases** | An interactive menu shows every candidate version; a summary asks for confirmation before anything is written. |
| 🧠 | **Smart version inference** | `next` and `conventional` derive the bump from the current prerelease state or from Conventional Commits since the last tag. |
| 📦 | **MoonBit-aware edits** | `moon.mod` is edited structurally; extra files (e.g. `README.md`) use boundary-aware replacement. |
| 🧩 | **Workspace support** | Bump every `moon.work` member in lockstep, one member by path, or pick members interactively with `--select`. |
| 🪝 | **Lifecycle scripts** | `preversion`, `version` and `postversion` hooks from `moon.mod`, plus an `--execute` command. |
| 🚀 | **Safe Git automation** | Commit, annotated tag and push in one go; only the tag created for this release is pushed, always last. |
| 🛡️ | **Honest failures** | Partial failures report exactly which local steps already completed so you can recover by hand. |

## 📦 Installation

The recommended installation method is the MoonBit package manager:

```bash
moon install unmbt/moon-bump/cmd/moon-bump
moon-bump -V
```

`moon install` places the executable in `~/.moon/bin`. Make sure that directory is included in your `PATH`.

### Pre-compiled binary

If you prefer not to build from source, use the installation script for your OS to download the latest GitHub Release.

**Linux & macOS**

```bash
curl -fsSL https://raw.githubusercontent.com/unmbt/moon-bump/master/scripts/install.sh | bash
```

**Windows (PowerShell)**

```powershell
irm https://raw.githubusercontent.com/unmbt/moon-bump/master/scripts/install.ps1 | iex
```

> [!NOTE]
> The scripts install the binary into `~/.unmbt` (shared with the sibling tool [moonset](https://github.com/unmbt/moonset)) and add that directory to your `PATH`. Restart your terminal if needed.

### 🤖 AI Agent Skill

This repository ships an [Agent Skills](https://agentskills.io) compatible skill at [`skills/moon-bump`](skills/moon-bump/SKILL.md). It teaches AI coding agents (Antigravity, Claude Code, Cursor, Codex, …) to drive `moon-bump` **non-interactively and safely** — never opening the TUI, always previewing the plan, and recovering correctly from partial failures.

```bash
npx skills add unmbt/moon-bump
```

Alternatively, copy `skills/moon-bump/` into `.agents/skills/moon-bump/` of your target project.

### Choosing between `moon-bump` and `moonset`

- **moon-bump** — local, interactive, one-command releases for a single module or a compact `moon.work` workspace: edit `moon.mod`, commit, tag, push.
- **[moonset](https://github.com/unmbt/moonset)** — PR-centric, Changesets-style release governance: `.changeset/*.md` intents, generated `CHANGELOG.md`, multi-package and mixed MoonBit / npm / Cargo releases, and GitHub Actions automation.

## 🚀 Quick Start

Navigate to your MoonBit project and run:

```bash
moon-bump
```

moon-bump prints the commits since the last tag, then asks you to choose the next version:

```text
Bump version
↑/↓ move  Enter select  Ctrl+C cancel

? Current version 0.1.6 »
>         patch 0.1.7
          minor 0.2.0
          major 1.0.0
           next 0.1.7
   conventional 0.2.0
     prerelease 0.1.7-beta.1
      pre-patch 0.1.7-beta.1
      pre-minor 0.2.0-beta.1
      pre-major 1.0.0-beta.1
          as-is 0.1.6
     custom ...
```

After choosing, review the release plan and confirm:

```text
Release 0.1.6 -> 0.2.0
  files: moon.mod
  commit: release: v0.2.0
  tag: v0.2.0
  push: yes
? Continue? (Y/n)
```

### Common recipes

```bash
# Bump to an exact version / a release type, skipping the menu
moon-bump 1.2.3
moon-bump patch

# Infer the bump from Conventional Commits (feat → minor, breaking → major)
moon-bump conventional

# Start or continue a prerelease line with a custom identifier
moon-bump prepatch --preid alpha      # 0.1.6 -> 0.1.7-alpha.1
moon-bump prerelease --preid alpha    # 0.1.7-alpha.1 -> 0.1.7-alpha.2

# Fully non-interactive (CI / scripts / AI agents)
moon-bump patch --yes

# Keep everything local — commit and tag, but do not push
moon-bump minor --no-push

# Also bump the version string inside README.md
moon-bump patch moon.mod README.md

# Customize the commit message and tag
moon-bump --commit "chore(release): v%s" --tag "v%s"

# Run a command after files are updated, and stage whatever it changes
moon-bump patch --execute "moon info && moon fmt" --all
```

### Workspaces

```bash
moon-bump work                      # choose one release type for every member
moon-bump work patch                # bump every member listed in moon.work
moon-bump work patch packages/a     # bump a single member (path relative to moon.work)
moon-bump work --select             # pick members and per-member release types interactively
moon-bump work init                 # delegate to `moon work init`
```

Workspace mode discovers `moon.work` from the current directory or one of its parents. Each member's next version is calculated from **its own** current version, and `moon work sync` runs after the files are updated; `moon.work` itself is never modified. In `--select` mode, use ↑/↓ to move between members, → to open a member's release menu, ← to go back, and Enter to confirm.

> [!NOTE]
> When a workspace release produces different versions, the plan uses a `workspace` commit message and skips the single global tag — one tag cannot represent several package versions.

## ⚙️ How It Works

```mermaid
flowchart LR
  A["🔎 inspect<br/>clean tree, moon.mod, commits"] --> B["🎯 choose<br/>prompt or CLI release"]
  B --> C["🧾 plan<br/>edits, commit, tag"]
  C --> D["✅ confirm<br/>or --yes"]
  D --> E["✍️ write<br/>files and scripts"]
  E --> F["🏷️ commit and tag"]
  F --> G["🚀 push<br/>commit, then tag"]
```

The execution order is strict:

```text
preversion → file updates → moon update / moon work sync → execute → version
           → git commit → annotated tag → postversion → push commit → push release tag
```

- Selecting `as-is`, or any release that resolves to the current version with no file edits, is a successful **no-op** — no scripts, writes, commits, tags or pushes.
- Remote pushes always happen last, and only `refs/tags/<this-release>` is pushed (remote resolved from `remote.pushDefault`, then the upstream branch, then `origin`).
- If a step fails midway, the error lists every completed local step, e.g. `Release partially completed: failed during git push; completed local steps: …`. See [Error handling](docs/error-handling.md) for recovery recipes.

## 🧰 CLI Reference

| Option | Description | Default |
|--------|-------------|---------|
| `[release]`, `--release` | `prompt`, `next`, `conventional`, `major`, `minor`, `patch`, `premajor`, `preminor`, `prepatch`, `prerelease`, or an exact SemVer | `prompt` |
| `[files...]` | Files to update; `moon.mod` is edited structurally, other files use boundary-aware replacement | `moon.mod` |
| `--preid` | Prerelease identifier | `beta` |
| `--commit`, `-c` | Commit message template; a value is required | `release: v%s` |
| `--no-commit` | Disable the release commit, tag and push while keeping file updates and lifecycle scripts | `false` |
| `--tag`, `-t` | Annotated tag template; a value is required | `v%s` |
| `--no-tag` | Disable tagging | `false` |
| `--sign` | Sign the commit and tag | `false` |
| `--push`, `-p` / `--no-push` | Push the commit, then the release tag | `true` |
| `--update` / `--no-update` | Run `moon update` after file changes | `false` |
| `--all`, `-a` | Stage all changed files (also skips the clean-tree check) | `false` |
| `--git-check` / `--no-git-check` | Require a clean working tree | `true` |
| `--verify` / `--no-verify` | Run or skip Git verification hooks | `true` |
| `--yes`, `-y` | Skip confirmation | `false` |
| `--cwd` | Working directory for files, Git and commands | `.` |
| `--recursive`, `-r` | Find all `moon.mod` files recursively | `false` |
| `work [release] [member]` | Workspace mode; prompts for the release type when omitted | - |
| `--select` | Interactively choose workspace members and release types; only valid with `work` | `false` |
| `--ignore-scripts` | Ignore `preversion`, `version` and `postversion` scripts | `false` |
| `--execute`, `-x` | Shell command run after file updates and before the `version` script | - |
| `--current-version` | Override the version used for calculation and text replacement | - |
| `--print-commits` / `--no-print-commits` | Display commits since the latest tag | `true` |
| `--quiet`, `-q` | Suppress progress output | `false` |
| `--config`, `--configFilePath` | Explicit JSON configuration path | `bump.config.json` |

If a commit or tag template contains `%s`, every occurrence is replaced; otherwise the version is appended to the template.

> [!TIP]
> On the command line, prerelease types are spelled `premajor` / `preminor` / `prepatch` (no hyphen). The hyphenated labels only appear in the interactive menu.

## 🔧 Configuration

Configuration priority is `defaults < bump.config.json < CLI`. A missing default file is allowed; an explicitly requested missing or invalid file is an error.

```json
{
  "release": "conventional",
  "update": true,
  "commit": "release: v%s",
  "tag": "v%s",
  "files": ["moon.mod", "README.md"]
}
```

Supported fields: `release`, `preid`, `commit`, `tag`, `sign`, `push`, `update`, `all`, `noGitCheck`, `confirm`, `noVerify`, `files`, `cwd`, `ignoreScripts`, `recursive`, `workspace`, `workspaceSelect`, `printCommits`, `quiet`, `currentVersion` and `execute`. `commit` and `tag` also accept `false` to disable the step.

Lifecycle scripts live in the primary `moon.mod`:

```moonbit
options(
  scripts: {
    "preversion": "moon test",
    "version": "moon build --release",
    "postversion": "echo released",
  },
)
```

Scripts run through the platform shell (`cmd /c` on Windows, `sh -c` elsewhere). See the [configuration guide](docs/configuration.md) for every field and normalization rule.

## 🏗️ Architecture

```text
moon-bump/
├─ cmd/moon-bump/        entry point, top-level error reporting and exit code
├─ internal/model/       domain types, release specs and version calculation (pure)
├─ internal/cli/         argument parsing, TUI prompts and progress output
├─ internal/config/      bump.config.json loading, merging and normalization
├─ internal/workflow/    inspect → resolve → plan → execute orchestration
├─ internal/manifest/    moon.mod / moon.work discovery and structural edits
├─ internal/git/         Git status, log, commit, tag and push wrappers
├─ internal/process/     cross-platform subprocess execution
├─ internal/platform/    console code page helpers (C FFI)
├─ skills/moon-bump/     Agent Skill for AI coding agents
├─ doc-web/              documentation website (React + Vite, deployed to GitHub Pages)
└─ scripts/              install scripts and build-time version generation
```

Program names and arguments are always kept apart; user input is never spliced into a Git command string. See the [architecture](docs/architecture.md).

## 📚 Documentation

[Architecture](docs/architecture.md) · [Module design](docs/module-design.md) · [Data model](docs/data-model.md) · [Workflow](docs/workflow.md) · [Configuration](docs/configuration.md) · [Error handling](docs/error-handling.md) · [Build & release](docs/build-and-release.md) · [Agent Skill](skills/moon-bump/SKILL.md)

## 🤝 Contributing

```bash
moon update                                               # fetch dependencies
moon check --target native --warn-list +73 --deny-warn    # strict type-check (CI)
moon test --target native                                 # run the tests
moon info && moon fmt                                     # refresh interfaces and format
```

The documentation website lives in [`doc-web/`](doc-web) and renders `README.zh.md`, `docs/`, `skills/` and `CHANGELOG.md` directly:

```bash
bun install          # or: npm install
bun run dev          # http://localhost:3000
bun run lint && bun run test && bun run build
```

moon-bump releases itself: running `moon-bump` on `master` pushes a `v*` tag, and CI then publishes to [mooncakes.io](https://mooncakes.io) and creates a GitHub Release with native binaries. Issues and pull requests are warmly welcome.

## 📄 License

[MIT](LICENSE) License © 2026

<div align="right"><a href="#-moon-bump">↑ Back to top</a></div>
