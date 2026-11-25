<div align="center">

# 🌕 moon-bump

**一条命令，一次干净利落的发版。**
*改版本、提交、打 Tag、推送 —— 把 bumpp 的体验原生带入 MoonBit。*

专为 [MoonBit](https://www.moonbitlang.com) 模块与 workspace 打造的优雅、交互式版本发布工具

<br/>

[![Build Status](https://img.shields.io/github/actions/workflow/status/unmbt/moon-bump/ci.yml?style=flat-square)](https://github.com/unmbt/moon-bump/actions)
[![Release](https://img.shields.io/github/v/release/unmbt/moon-bump?style=flat-square)](https://github.com/unmbt/moon-bump/releases)
[![License](https://img.shields.io/github/license/unmbt/moon-bump?style=flat-square)](LICENSE)
![MoonBit](https://img.shields.io/badge/MoonBit-native-3B82F6?style=flat-square)
![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Linux%20%7C%20macOS-2EA44F?style=flat-square)
[![Inspired by](https://img.shields.io/badge/inspired%20by-bumpp-F59E0B?style=flat-square)](https://github.com/antfu/bumpp)

[English](README.md) · **简体中文** · [技术文档](docs/architecture.md) · [Agent Skill](skills/moon-bump/SKILL.md)

</div>

---

## 缘起

发布一个版本，不该是手动改版本号、忘记打 Tag、推送到一半的繁琐仪式。
**moon-bump** 承袭 [bumpp](https://github.com/antfu/bumpp) 的理念：选一个版本（或让它根据提交记录自动推导），看一眼一屏即可读完的发布计划，剩下的交给一条命令 —— `moon.mod`、生命周期脚本、commit、annotated tag 与推送，按严格且可预期的顺序依次完成。

它原生理解 MoonBit：以结构化方式修改 `moon.mod` 顶层 `version`（绝不盲目正则替换），从 `options(scripts)` 读取生命周期脚本，并能遍历 `moon.work` workspace 的全部成员。

## ✨ 特性

| | 特性 | 释义 |
|:-:|---|---|
| 🎨 | **引导式发布** | 交互菜单列出每种候选版本；写盘前展示发布摘要并请求确认。 |
| 🧠 | **智能版本推导** | `next` 与 `conventional` 根据当前预发布状态或上次 Tag 以来的 Conventional Commits 自动决定升级级别。 |
| 📦 | **MoonBit 原生编辑** | `moon.mod` 结构化修改；额外文件（如 `README.md`）按版本边界安全替换。 |
| 🧩 | **Workspace 支持** | 锁步升级 `moon.work` 全部成员、按路径升级单个成员，或用 `--select` 交互挑选成员。 |
| 🪝 | **生命周期脚本** | 支持 `moon.mod` 中的 `preversion`、`version`、`postversion`，以及 `--execute` 自定义命令。 |
| 🚀 | **安全的 Git 自动化** | commit、annotated tag、push 一气呵成；只推送本次发布创建的 Tag，且始终最后执行。 |
| 🛡️ | **失败有据可查** | 中途失败时精确列出已完成的本地步骤，便于手动恢复。 |

## 📦 安装指南

推荐使用 MoonBit 包管理器安装：

```bash
moon install unmbt/moon-bump/cmd/moon-bump
moon-bump -V
```

`moon install` 会将可执行文件安装到 `~/.moon/bin`，请确保该目录已加入 `PATH`。

### 预编译二进制

如果不希望从源码构建，可使用对应系统的安装脚本下载最新的 GitHub Release。

**Linux & macOS**

```bash
curl -fsSL https://raw.githubusercontent.com/unmbt/moon-bump/master/scripts/install.sh | bash
```

**Windows (PowerShell)**

```powershell
irm https://raw.githubusercontent.com/unmbt/moon-bump/master/scripts/install.ps1 | iex
```

> [!NOTE]
> 安装脚本会将二进制安装到 `~/.unmbt`（与同组织工具 [moonset](https://github.com/unmbt/moonset) 共享目录），并自动加入 `PATH`。安装完成后可能需要重启终端。

### 🤖 AI Agent Skill（指导 Agent 使用 `moon-bump`）

本仓库内置了符合开放 [Agent Skills](https://agentskills.io) 规范的 [`skills/moon-bump`](skills/moon-bump/SKILL.md)，帮助 AI 编码工具（Antigravity、Claude Code、Cursor、Codex 等）**非交互、安全地**使用 `moon-bump`：绝不唤起 TUI、执行前先预览计划、并能正确处理部分失败。

```bash
npx skills add unmbt/moon-bump
```

也可直接将 `skills/moon-bump/` 目录复制到目标项目的 `.agents/skills/moon-bump/`。

### 工具选型：与 `moonset` 的分工

- **moon-bump**：适合单包或紧凑型 `moon.work` workspace 的**本地交互式一键发版**（修改 `moon.mod`、提交、打 Tag、推送）。
- **[moonset](https://github.com/unmbt/moonset)**：适合 **PR 协作与多包 / 混合生态（MoonBit + npm/pnpm + Cargo）发版治理**，通过 `.changeset/*.md` 记录变更意图、生成 `CHANGELOG.md`，并配合 GitHub Actions 自动化发布。

## 🚀 快速上手

进入 MoonBit 项目根目录，直接运行：

```bash
moon-bump
```

moon-bump 会先列出自上次 Tag 以来的提交记录，然后请你选择下一个版本：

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

选定后核对发布计划并确认：

```text
Release 0.1.6 -> 0.2.0
  files: moon.mod
  commit: release: v0.2.0
  tag: v0.2.0
  push: yes
? Continue? (Y/n)
```

### 常用示例

```bash
# 跳过菜单，直接指定精确版本 / 升级类型
moon-bump 1.2.3
moon-bump patch

# 根据 Conventional Commits 推导（feat → minor，breaking → major）
moon-bump conventional

# 开启或延续预发布版本线，并自定义标识符
moon-bump prepatch --preid alpha      # 0.1.6 -> 0.1.7-alpha.1
moon-bump prerelease --preid alpha    # 0.1.7-alpha.1 -> 0.1.7-alpha.2

# 完全非交互（CI / 脚本 / AI Agent）
moon-bump patch --yes

# 只在本地提交与打 Tag，不推送
moon-bump minor --no-push

# 同时更新 README.md 中的版本号
moon-bump patch moon.mod README.md

# 自定义 commit message 与 Tag 格式
moon-bump --commit "chore(release): v%s" --tag "v%s"

# 文件更新后执行命令，并暂存它产生的所有改动
moon-bump patch --execute "moon info && moon fmt" --all
```

### Workspace

```bash
moon-bump work                      # 为所有成员交互选择同一种升级类型
moon-bump work patch                # 升级 moon.work 中列出的全部成员
moon-bump work patch packages/a     # 只升级一个成员（路径相对 moon.work 所在目录）
moon-bump work --select             # 交互挑选成员，并分别选择升级类型
moon-bump work init                 # 委托执行 `moon work init`
```

Workspace 模式会从当前目录及其父目录查找 `moon.work`。每个成员都基于**自身**当前版本计算新版本，文件更新后自动执行 `moon work sync`；`moon.work` 文件本身不会被修改。`--select` 模式下用 ↑/↓ 在成员间移动，→ 进入该成员的版本菜单，← 返回列表，Enter 确认。

> [!NOTE]
> 如果 workspace 发布产生了多个不同的新版本，发布计划会使用 `workspace` 提交信息并跳过全局 Tag —— 一个 Tag 无法同时表示多个包版本。

## ⚙️ 工作原理

```mermaid
flowchart LR
  A["🔎 检查<br/>工作区、moon.mod、提交"] --> B["🎯 选择<br/>交互或命令行版本"]
  B --> C["🧾 计划<br/>文件编辑、commit、tag"]
  C --> D["✅ 确认<br/>或 --yes"]
  D --> E["✍️ 写入<br/>文件与脚本"]
  E --> F["🏷️ 提交与打 Tag"]
  F --> G["🚀 推送<br/>先 commit 后 tag"]
```

执行顺序严格固定：

```text
preversion → 文件更新 → moon update / moon work sync → execute → version
           → git commit → annotated tag → postversion → push commit → push release tag
```

- 选择 `as-is`，或目标版本与当前版本相同且无文件改动时，作为成功的**无操作**结束 —— 不执行脚本、不写文件、不 commit、不打 Tag、不推送。
- 远端推送始终最后执行，且只推送 `refs/tags/<本次发布>`（remote 依次取 `remote.pushDefault`、当前上游分支的 remote、`origin`）。
- 若某一步中途失败，错误信息会列出所有已完成的本地步骤，例如 `Release partially completed: failed during git push; completed local steps: …`。恢复方法见 [错误处理](docs/error-handling.md)。

## 🧰 命令行参数

| 选项 | 描述 | 默认值 |
|--------|-------------|---------|
| `[release]`, `--release` | `prompt`、`next`、`conventional`、`major`、`minor`、`patch`、`premajor`、`preminor`、`prepatch`、`prerelease` 或精确 SemVer | `prompt` |
| `[files...]` | 要更新的文件；`moon.mod` 结构化编辑，其他文件按版本边界替换 | `moon.mod` |
| `--preid` | 预发布标识符 | `beta` |
| `--commit`, `-c` | Commit 模板，必须提供值 | `release: v%s` |
| `--no-commit` | 不创建发布 commit，并自动关闭 tag 与 push；仍执行文件更新及生命周期脚本 | `false` |
| `--tag`, `-t` | Annotated tag 模板，必须提供值 | `v%s` |
| `--no-tag` | 不创建 Tag | `false` |
| `--sign` | 签名 commit 与 Tag | `false` |
| `--push`, `-p` / `--no-push` | 先推送 commit，再推送本次发布的 Tag | `true` |
| `--update` / `--no-update` | 文件更新后执行 `moon update` | `false` |
| `--all`, `-a` | 暂存所有修改（同时跳过工作区干净检查） | `false` |
| `--git-check` / `--no-git-check` | 要求 Git 工作区干净 | `true` |
| `--verify` / `--no-verify` | 执行或跳过 Git 校验 hooks | `true` |
| `--yes`, `-y` | 跳过确认 | `false` |
| `--cwd` | 文件、Git 与外部命令的工作目录 | `.` |
| `--recursive`, `-r` | 递归查找所有 `moon.mod` | `false` |
| `work [release] [member]` | Workspace 模式；省略升级类型时交互选择 | - |
| `--select` | 交互选择 workspace 成员及各自升级类型，仅适用于 `work` | `false` |
| `--ignore-scripts` | 忽略 `preversion`、`version`、`postversion` | `false` |
| `--execute`, `-x` | 文件更新后、`version` 脚本前执行的 shell 命令 | - |
| `--current-version` | 覆盖版本计算与文本替换使用的当前版本 | - |
| `--print-commits` / `--no-print-commits` | 打印最新 Tag 以来的提交 | `true` |
| `--quiet`, `-q` | 不输出进度信息 | `false` |
| `--config`, `--configFilePath` | 显式 JSON 配置路径 | `bump.config.json` |

Commit 或 Tag 模板包含 `%s` 时会替换所有占位符，否则把版本号追加到模板末尾。

> [!TIP]
> 命令行中的预发布类型写作 `premajor` / `preminor` / `prepatch`（无连字符），带连字符的写法仅出现在交互菜单中。

## 🔧 配置

配置优先级为 `默认值 < bump.config.json < CLI`。默认配置文件不存在时使用默认值；显式指定的配置不存在、不可读或格式错误时直接失败。

```json
{
  "release": "conventional",
  "update": true,
  "commit": "release: v%s",
  "tag": "v%s",
  "files": ["moon.mod", "README.md"]
}
```

支持字段：`release`、`preid`、`commit`、`tag`、`sign`、`push`、`update`、`all`、`noGitCheck`、`confirm`、`noVerify`、`files`、`cwd`、`ignoreScripts`、`recursive`、`workspace`、`workspaceSelect`、`printCommits`、`quiet`、`currentVersion` 与 `execute`。`commit` 与 `tag` 也可设为 `false` 以关闭对应步骤。

生命周期脚本写在主 `moon.mod` 中：

```moonbit
options(
  scripts: {
    "preversion": "moon test",
    "version": "moon build --release",
    "postversion": "echo released",
  },
)
```

脚本通过平台 shell 执行（Windows 为 `cmd /c`，其他系统为 `sh -c`）。全部字段与规范化规则见 [配置文档](docs/configuration.md)。

## 🏗️ 架构

```text
moon-bump/
├─ cmd/moon-bump/        可执行入口、顶层错误输出与退出码
├─ internal/model/       领域类型、发布规格与版本计算（纯逻辑）
├─ internal/cli/         参数解析、TUI 交互与进度输出
├─ internal/config/      bump.config.json 加载、合并与规范化
├─ internal/workflow/    inspect → resolve → plan → execute 流程编排
├─ internal/manifest/    moon.mod / moon.work 发现与结构化编辑
├─ internal/git/         Git status、log、commit、tag、push 封装
├─ internal/process/     跨平台子进程执行
├─ internal/platform/    控制台代码页辅助（C FFI）
├─ skills/moon-bump/     面向 AI 编码工具的 Agent Skill
├─ doc-web/              文档官网（React + Vite，部署到 GitHub Pages）
└─ scripts/              安装脚本与构建期版本生成
```

程序名与参数始终严格分离，用户输入绝不会被拼接进 Git 命令字符串。详见 [系统架构](docs/architecture.md)。

## 📚 文档索引

[系统架构](docs/architecture.md) · [模块设计](docs/module-design.md) · [数据模型](docs/data-model.md) · [执行流程](docs/workflow.md) · [配置系统](docs/configuration.md) · [错误处理](docs/error-handling.md) · [构建与发布](docs/build-and-release.md) · [Agent Skill](skills/moon-bump/SKILL.md)

## 🤝 参与开发

```bash
moon update                                               # 拉取依赖
moon check --target native --warn-list +73 --deny-warn    # 严格类型检查（CI 标准）
moon test --target native                                 # 运行测试
moon info && moon fmt                                     # 更新接口并格式化
```

文档官网位于 [`doc-web/`](doc-web)，直接渲染 `README.zh.md`、`docs/`、`skills/` 与 `CHANGELOG.md`：

```bash
bun install          # 或 npm install
bun run dev          # http://localhost:3000
bun run lint && bun run test && bun run build
```

moon-bump 使用自身发版：在 `master` 上运行 `moon-bump` 推送 `v*` Tag 后，CI 会自动发布到 [mooncakes.io](https://mooncakes.io) 并创建附带原生二进制的 GitHub Release。欢迎提交 Issue 与 Pull Request。

## 📄 开源协议

[MIT](LICENSE) License © 2026

<div align="right"><a href="#-moon-bump">↑ 回到顶部</a></div>
