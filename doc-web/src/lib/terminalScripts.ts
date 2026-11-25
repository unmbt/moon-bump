import { MOON_BUMP_VERSION } from './version';

export type TerminalScenarioId = 'prompt' | 'conventional' | 'workspace' | 'agent';

export interface TerminalStep {
  /** Text chunk written to xterm.js (supports ANSI escape codes) */
  text: string;
  /** Delay in milliseconds before writing this chunk */
  delayMs: number;
  /** Whether to stream character-by-character like human typing */
  typewriter?: boolean;
  /** Milliseconds per character when typewriter is true */
  charDelayMs?: number;
}

export interface TerminalScenario {
  id: TerminalScenarioId;
  label: string;
  command: string;
  caption: string;
  steps: TerminalStep[];
}

// ANSI color helpers (semantic 16-color palette mapped cleanly to both Light & Dark xterm themes)
const R = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';
const CYAN = '\x1b[36m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const MAGENTA = '\x1b[35m';
const BLUE = '\x1b[34m';
const GRAY = '\x1b[90m';

const PROMPT = `${DIM}~/projects/moon-parser${R} ${CYAN}$${R} `;
const WS_PROMPT = `${DIM}~/projects/acme-workspace${R} ${CYAN}$${R} `;

/** One `print_commits` line: gray hash, colored right-aligned type, optional scope, message. */
function commitLine(hash: string, type: string, color: string, message: string, width = 8): string {
  const padded = ' '.repeat(Math.max(1, width - type.length + 1)) + type;
  return `${GRAY}${hash}${R} ${color}${BOLD}${padded}${R}${GRAY}:${R} ${message}\r\n`;
}

/** One release-menu row: label right-aligned to 13 columns, like the real TUI. */
function menuRow(label: string, version: string, selected = false): string {
  const text = `${' '.repeat(13 - label.length)}${label} ${version}`;
  return selected ? `${CYAN}> ${BOLD}${text}${R}\r\n` : `  ${GRAY}${text}${R}\r\n`;
}

export const TERMINAL_SCENARIOS: TerminalScenario[] = [
  {
    id: 'prompt',
    label: 'prompt',
    command: 'moon-bump',
    caption: '引导式发布：列出自上次 Tag 以来的提交，选版本、核对计划、一键完成',
    steps: [
      { text: PROMPT, delayMs: 100 },
      { text: 'moon-bump', delayMs: 140, typewriter: true, charDelayMs: 42 },
      { text: '\r\n\r\n', delayMs: 220 },
      { text: `${GREEN}${BOLD}3${R}${BOLD} commits since the latest tag:${R}\r\n\r\n`, delayMs: 120 },
      { text: commitLine('a1f9c3e', 'feat', GREEN, 'add streaming tokenizer API', 4), delayMs: 90 },
      { text: commitLine('7b20d4a', 'fix', YELLOW, 'handle CRLF line endings', 4), delayMs: 90 },
      { text: commitLine('c88e015', 'docs', BLUE, 'document parser options', 4), delayMs: 90 },
      { text: '\r\n', delayMs: 120 },
      { text: `${CYAN}${BOLD}Bump version${R}\r\n`, delayMs: 100 },
      { text: `${GRAY}↑/↓ move  Enter select  Ctrl+C cancel${R}\r\n\r\n`, delayMs: 80 },
      { text: `${YELLOW}? ${R}${BOLD}Current version 0.4.2 »${R}\r\n`, delayMs: 120 },
      { text: menuRow('patch', '0.4.3'), delayMs: 50 },
      { text: menuRow('minor', '0.5.0', true), delayMs: 50 },
      { text: menuRow('major', '1.0.0'), delayMs: 50 },
      { text: menuRow('next', '0.4.3'), delayMs: 50 },
      { text: menuRow('conventional', '0.5.0'), delayMs: 50 },
      { text: menuRow('prerelease', '0.4.3-beta.1'), delayMs: 50 },
      { text: menuRow('as-is', '0.4.2'), delayMs: 50 },
      { text: `  ${GRAY}   custom ...${R}\r\n\r\n`, delayMs: 380 },
      { text: `Release 0.4.2 -> ${CYAN}0.5.0${R}\r\n`, delayMs: 160 },
      { text: `  files: moon.mod\r\n  commit: release: v0.5.0\r\n  tag: v0.5.0\r\n  push: yes\r\n`, delayMs: 100 },
      { text: `${YELLOW}${BOLD}? ${R}${BOLD}Continue? (Y/n) ${R}`, delayMs: 160 },
      { text: 'Yes\r\n', delayMs: 520 },
      { text: `${DIM}preversion:${R} moon test\r\n`, delayMs: 200 },
      { text: `${GREEN}updated${R} moon.mod\r\n`, delayMs: 120 },
      { text: `${GREEN}commit created${R}\r\n${GREEN}annotated tag created${R}\r\n`, delayMs: 140 },
      { text: `${GREEN}commit and release tag pushed${R}\r\n`, delayMs: 200 },
      { text: `${BOLD}Released 0.5.0${R}\r\n`, delayMs: 120 },
    ],
  },
  {
    id: 'conventional',
    label: 'conventional',
    command: 'moon-bump conventional --yes',
    caption: '依据 Conventional Commits 推导：feat → minor，breaking → major，其余 → patch',
    steps: [
      { text: PROMPT, delayMs: 120 },
      { text: 'moon-bump conventional --yes', delayMs: 160, typewriter: true, charDelayMs: 32 },
      { text: '\r\n\r\n', delayMs: 240 },
      { text: `${GREEN}${BOLD}4${R}${BOLD} commits since the latest tag:${R}\r\n\r\n`, delayMs: 120 },
      { text: commitLine('e41b7d0', 'feat!', MAGENTA, 'drop deprecated Lexer::from_str', 5), delayMs: 100 },
      { text: commitLine('a1f9c3e', 'feat', GREEN, 'add streaming tokenizer API', 5), delayMs: 100 },
      { text: commitLine('7b20d4a', 'fix', YELLOW, 'handle CRLF line endings', 5), delayMs: 100 },
      { text: commitLine('2c0d9aa', 'chore', GRAY, `${GRAY}bump moonbitlang/x${R}`, 5), delayMs: 100 },
      { text: '\r\n', delayMs: 120 },
      { text: `${DIM}# feat! (breaking) → major${R}\r\n\r\n`, delayMs: 220 },
      { text: `Release 0.5.0 -> ${CYAN}1.0.0${R}\r\n`, delayMs: 160 },
      { text: `  files: moon.mod\r\n  commit: release: v1.0.0\r\n  tag: v1.0.0\r\n  push: yes\r\n`, delayMs: 120 },
      { text: `${GREEN}updated${R} moon.mod\r\n`, delayMs: 180 },
      { text: `${GREEN}commit created${R}\r\n${GREEN}annotated tag created${R}\r\n`, delayMs: 140 },
      { text: `${GREEN}commit and release tag pushed${R}\r\n`, delayMs: 200 },
      { text: `${BOLD}Released 1.0.0${R}\r\n`, delayMs: 120 },
    ],
  },
  {
    id: 'workspace',
    label: 'work',
    command: 'moon-bump work patch --yes',
    caption: '按 moon.work 成员锁步升级：各自基于当前版本计算，自动 moon work sync',
    steps: [
      { text: WS_PROMPT, delayMs: 120 },
      { text: 'moon-bump work patch --yes', delayMs: 160, typewriter: true, charDelayMs: 34 },
      { text: '\r\n\r\n', delayMs: 240 },
      { text: `${GREEN}${BOLD}2${R}${BOLD} commits since the latest tag:${R}\r\n\r\n`, delayMs: 120 },
      { text: commitLine('5d3e8b1', 'fix', YELLOW, 'keep trailing comments in moon.mod', 3), delayMs: 90 },
      { text: commitLine('0f7a2c9', 'fix', YELLOW, 'lsp: debounce diagnostics', 3), delayMs: 90 },
      { text: '\r\n', delayMs: 120 },
      { text: `${BOLD}Workspace releases${R}\r\n`, delayMs: 140 },
      { text: `  core: 0.3.1 -> ${CYAN}0.3.2${R}\r\n`, delayMs: 110 },
      { text: `  cli: 0.3.1 -> ${CYAN}0.3.2${R}\r\n`, delayMs: 110 },
      { text: `  lsp: 0.3.1 -> ${CYAN}0.3.2${R}\r\n`, delayMs: 110 },
      { text: `  commit: release: v0.3.2\r\n  tag: v0.3.2\r\n  push: yes\r\n`, delayMs: 140 },
      { text: `${GREEN}updated${R} cli/moon.mod\r\n`, delayMs: 120 },
      { text: `${GREEN}updated${R} core/moon.mod\r\n`, delayMs: 120 },
      { text: `${GREEN}updated${R} lsp/moon.mod\r\n`, delayMs: 120 },
      { text: `${GREEN}dependencies updated${R} ${DIM}(moon work sync)${R}\r\n`, delayMs: 220 },
      { text: `${GREEN}commit created${R}\r\n${GREEN}annotated tag created${R}\r\n`, delayMs: 140 },
      { text: `${GREEN}commit and release tag pushed${R}\r\n`, delayMs: 200 },
      { text: `${BOLD}Released 0.3.2${R}\r\n`, delayMs: 120 },
    ],
  },
  {
    id: 'agent',
    label: 'agent',
    command: 'moon-bump prepatch --preid rc --yes --no-push',
    caption: 'AI Agent / CI 友好：显式版本 + --yes 绝不唤起 TUI，--no-push 先在本地验收',
    steps: [
      { text: PROMPT, delayMs: 120 },
      { text: 'moon-bump prepatch --preid rc --yes --no-push --no-print-commits', delayMs: 160, typewriter: true, charDelayMs: 24 },
      { text: '\r\n', delayMs: 240 },
      { text: `Release 1.0.0 -> ${CYAN}1.0.1-rc.1${R}\r\n`, delayMs: 160 },
      { text: `  files: moon.mod\r\n  commit: release: v1.0.1-rc.1\r\n  tag: v1.0.1-rc.1\r\n`, delayMs: 120 },
      { text: `${DIM}preversion:${R} moon test\r\n`, delayMs: 220 },
      { text: `${GREEN}updated${R} moon.mod\r\n`, delayMs: 120 },
      { text: `${GREEN}commit created${R}\r\n${GREEN}annotated tag created${R}\r\n`, delayMs: 140 },
      { text: `${BOLD}Released 1.0.1-rc.1${R}\r\n`, delayMs: 160 },
      { text: `${DIM}# local commit + tag only — review, then push explicitly${R}\r\n\r\n`, delayMs: 160 },
      { text: PROMPT, delayMs: 260 },
      { text: 'git push && git push origin refs/tags/v1.0.1-rc.1', delayMs: 160, typewriter: true, charDelayMs: 22 },
      { text: '\r\n', delayMs: 220 },
      { text: `To github.com:acme/moon-parser.git\r\n`, delayMs: 180 },
      { text: `   ${MAGENTA}* [new tag]${R}  v1.0.1-rc.1 -> v1.0.1-rc.1\r\n`, delayMs: 140 },
    ],
  },
];

export function getScenarioById(id: TerminalScenarioId): TerminalScenario {
  return TERMINAL_SCENARIOS.find((s) => s.id === id) ?? TERMINAL_SCENARIOS[0];
}

/**
 * Evaluates user-typed commands inside the interactive xterm.js prompt.
 */
export function evaluateInteractiveCommand(rawInput: string): {
  lines: string[];
  clear?: boolean;
  switchScenario?: TerminalScenarioId;
} {
  const input = rawInput.trim();
  if (!input) return { lines: [] };

  if (input === 'clear' || input === 'cls') {
    return { lines: [], clear: true };
  }

  if (input === 'help' || input === 'moon-bump --help' || input === 'moon-bump -h') {
    return {
      lines: [
        `${BOLD}moon-bump${R} v${MOON_BUMP_VERSION} — Reliable version releases for MoonBit projects`,
        '',
        `  ${CYAN}moon-bump${R}                     交互式选择版本 (播放引导演示)`,
        `  ${CYAN}moon-bump conventional${R}        按 Conventional Commits 推导版本`,
        `  ${CYAN}moon-bump work patch${R}          锁步升级 moon.work 全部成员`,
        `  ${CYAN}moon-bump prepatch --yes${R}      非交互预发布 (Agent / CI 演示)`,
        `  ${CYAN}moon-bump -V${R}                  查看版本`,
        `  ${CYAN}clear${R}                         清空终端`,
      ],
    };
  }

  if (input === 'moon-bump -V' || input === 'moon-bump --version') {
    return { lines: [`moon-bump ${MOON_BUMP_VERSION}`] };
  }

  if (input.startsWith('moon-bump work')) {
    return { lines: [], switchScenario: 'workspace' };
  }
  if (input.startsWith('moon-bump conventional')) {
    return { lines: [], switchScenario: 'conventional' };
  }
  if (/^moon-bump\s+pre(patch|minor|major|release)\b/.test(input) || input.includes('--no-push')) {
    return { lines: [], switchScenario: 'agent' };
  }

  if (input === 'moon-bump' || input === 'moon-bump prompt') {
    return { lines: [], switchScenario: 'prompt' };
  }

  if (input.startsWith('moon-bump')) {
    return {
      lines: [
        `${YELLOW}演示终端仅模拟常用命令。${R} 试试 ${CYAN}help${R}，或安装后在真实项目中运行：`,
        `  ${DIM}moon install unmbt/moon-bump/cmd/moon-bump${R}`,
      ],
    };
  }

  return {
    lines: [
      `${YELLOW}command not recognized:${R} ${input}`,
      `Type ${CYAN}help${R} to see interactive commands, or click a scenario tab above.`,
    ],
  };
}
