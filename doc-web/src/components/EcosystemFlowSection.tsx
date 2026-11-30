import { useState } from 'react';
import { Phrases, Reveal } from './motion';

interface FlowNode {
  id: string;
  label: string;
  sublabel: string;
  note: string;
}

const INPUT_NODES: FlowNode[] = [
  {
    id: 'moon',
    label: 'moon.mod',
    sublabel: '版本号与生命周期脚本',
    note: '读取唯一的顶层 version 字段，以及 options(scripts) 中的 preversion / version / postversion。',
  },
  {
    id: 'work',
    label: 'moon.work',
    sublabel: 'Workspace 成员',
    note: '自当前目录向上查找 moon.work，逐个读取 members 中各模块的 moon.mod，支持全部或单个成员发布。',
  },
  {
    id: 'config',
    label: 'bump.config.json',
    sublabel: '项目发布配置',
    note: '优先级为 默认值 < bump.config.json < CLI；commit / tag 支持 true、false 与自定义模板三态。',
  },
  {
    id: 'git',
    label: 'git history',
    sublabel: '最近 Tag 以来的提交',
    note: '解析 Conventional Commits（含 type! 与 BREAKING CHANGE 脚注），用于展示与 conventional 版本推导。',
  },
];

const OUTPUT_NODES: FlowNode[] = [
  {
    id: 'files',
    label: 'moon.mod / README.md',
    sublabel: '结构化版本更新',
    note: 'moon.mod 经 TOML tokenizer 精确改写，其他文件按版本号边界替换；无变化的文件会被标记为 skipped。',
  },
  {
    id: 'tag',
    label: 'commit + annotated tag',
    sublabel: 'release: v%s · v%s',
    note: '模板中的每个 %s 都会替换为新版本；--sign 同时签名 commit 与 tag，--no-verify 可跳过 Git hooks。',
  },
  {
    id: 'push',
    label: 'git push',
    sublabel: '先 commit，后本次 Tag',
    note: '推送始终最后执行，且只推送 refs/tags/<本次发布>，绝不使用 --tags 通配推送历史标签。',
  },
  {
    id: 'ci',
    label: 'CI → mooncakes.io',
    sublabel: 'v* Tag 触发发布',
    note: '推送的版本 Tag 可直接触发 CI：发布到 mooncakes.io 并创建附带原生二进制的 GitHub Release。',
  },
];

const ROW_Y = [32, 96, 164, 228];
const CORE = { x: 110, y: 130 };

function inputPath(y: number) {
  return `M 0 ${y} C 62 ${y}, 68 ${CORE.y}, ${CORE.x} ${CORE.y}`;
}

function outputPath(y: number) {
  return `M ${CORE.x} ${CORE.y} C 152 ${CORE.y}, 158 ${y}, 220 ${y}`;
}

interface NodeButtonProps {
  node: FlowNode;
  selected: boolean;
  side: 'input' | 'output';
  onFocusNode: (id: string) => void;
}

function NodeButton({ node, selected, side, onFocusNode }: NodeButtonProps) {
  return (
    <button
      type="button"
      onMouseEnter={() => onFocusNode(node.id)}
      onFocus={() => onFocusNode(node.id)}
      onClick={() => onFocusNode(node.id)}
      aria-pressed={selected}
      className={`group flex w-full items-center justify-between rounded-xl border px-4 py-3.5 text-left transition-[border-color,background-color,box-shadow,transform] duration-300 ${
        selected
          ? `border-indigo-500/45 bg-white shadow-[0_10px_30px_-18px_rgba(79,70,229,0.45)] dark:border-indigo-400/45 dark:bg-[#141726] ${
              side === 'input' ? 'lg:translate-x-1' : 'lg:-translate-x-1'
            }`
          : 'border-slate-900/[0.07] bg-white/60 hover:border-slate-900/[0.15] dark:border-white/[0.07] dark:bg-white/[0.02] dark:hover:border-white/[0.15]'
      }`}
    >
      <div>
        <div className="font-mono text-xs font-medium text-slate-950 dark:text-white">{node.label}</div>
        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{node.sublabel}</div>
      </div>
      <span
        aria-hidden="true"
        className={`relative h-1.5 w-1.5 rounded-full transition-colors duration-300 ${
          selected
            ? side === 'input'
              ? 'bg-indigo-600 dark:bg-indigo-400'
              : 'bg-amber-500 dark:bg-amber-400'
            : 'bg-slate-300 dark:bg-slate-700'
        }`}
      >
        {selected && (
          <span
            className={`absolute inset-0 animate-ping rounded-full ${
              side === 'input' ? 'bg-indigo-500/60' : 'bg-amber-500/60'
            }`}
          />
        )}
      </span>
    </button>
  );
}

/**
 * Vite.dev-inspired luminous input → pure core → output pipeline. Hovering a node
 * lights up its own beam (and dims the rest) so the data flow reads causally.
 */
export function EcosystemFlowSection() {
  const [focusedId, setFocusedId] = useState<string>('moon');

  const activeNode =
    [...INPUT_NODES, ...OUTPUT_NODES].find((n) => n.id === focusedId) ?? INPUT_NODES[0];

  return (
    <section
      id="release-flow"
      className="relative scroll-mt-20 border-t border-slate-900/[0.06] py-24 sm:py-32 dark:border-white/[0.06]"
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-6">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-medium tracking-wide text-indigo-600 dark:text-indigo-400">
            从仓库现场到远端仓库
          </p>
          <h2 className="moonbump-cjk-heading font-display mt-3 text-[clamp(1.85rem,3.2vw,2.65rem)] font-bold leading-[1.15] tracking-[-0.025em] text-slate-950 dark:text-white">
            <Phrases text="读懂你的仓库，再交付一次确定的发布。" />
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-400">
            无论单个 MoonBit 模块还是 moon.work workspace，moon-bump 都先汇总清单、配置与提交历史，生成一份可确认的发布计划，再按固定顺序落地到文件、Git 与远端。
          </p>
        </Reveal>

        <Reveal
          delay={120}
          className="relative mt-14 grid grid-cols-1 items-center gap-6 lg:grid-cols-[1fr_220px_1fr] lg:gap-0"
        >
          <div className="space-y-3">
            {INPUT_NODES.map((node) => (
              <NodeButton
                key={node.id}
                node={node}
                side="input"
                selected={focusedId === node.id}
                onFocusNode={setFocusedId}
              />
            ))}
          </div>

          {/* Center SVG beams + release plan core */}
          <div className="relative flex flex-col items-center justify-center py-2 lg:py-0">
            {/* Mobile: vertical flow connector */}
            <div aria-hidden="true" className="relative mb-3 h-8 w-px overflow-hidden bg-slate-900/[0.1] lg:hidden dark:bg-white/[0.1]">
              <span className="moonbump-flow-v absolute inset-x-0 top-0 h-full bg-gradient-to-b from-transparent via-indigo-500 to-transparent" />
            </div>

            <svg
              aria-hidden="true"
              viewBox="0 0 220 260"
              className="hidden h-[260px] w-[220px] lg:block"
              fill="none"
              data-pipeline-focus={focusedId}
            >
              <g className="text-slate-900/[0.1] dark:text-white/[0.1]" stroke="currentColor" strokeWidth="1">
                {ROW_Y.map((y, idx) => (
                  <path
                    key={`gi-${y}`}
                    d={inputPath(y)}
                    className={`pipeline-guide ${INPUT_NODES[idx].id === focusedId ? 'is-active' : ''}`}
                  />
                ))}
                {ROW_Y.map((y, idx) => (
                  <path
                    key={`go-${y}`}
                    d={outputPath(y)}
                    className={`pipeline-guide ${OUTPUT_NODES[idx].id === focusedId ? 'is-active' : ''}`}
                  />
                ))}
              </g>

              <g stroke="url(#moonbumpBeam)" strokeWidth="1.75" strokeLinecap="round">
                {ROW_Y.map((y, idx) => {
                  const active = INPUT_NODES[idx].id === focusedId;
                  return (
                    <path
                      key={`bi-${y}`}
                      d={inputPath(y)}
                      className={`${idx % 2 === 0 ? 'pipeline-flow-line' : 'pipeline-flow-line-slow'} ${
                        active ? 'is-active' : ''
                      }`}
                    />
                  );
                })}
                {ROW_Y.map((y, idx) => {
                  const active = OUTPUT_NODES[idx].id === focusedId;
                  return (
                    <path
                      key={`bo-${y}`}
                      d={outputPath(y)}
                      className={`${idx % 2 === 0 ? 'pipeline-flow-line-slow' : 'pipeline-flow-line'} ${
                        active ? 'is-active' : ''
                      }`}
                    />
                  );
                })}
              </g>

              <defs>
                <linearGradient id="moonbumpBeam" x1="0" y1="0" x2="220" y2="260" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#6366F1" stopOpacity="0.15" />
                  <stop offset="50%" stopColor="#818CF8" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.45" />
                </linearGradient>
              </defs>
            </svg>

            {/* Core emblem: pings whenever the focused node changes */}
            <div
              key={focusedId}
              className="moonbump-core-ping flex h-24 w-24 flex-col items-center justify-center rounded-2xl border border-indigo-500/30 bg-white shadow-[0_14px_40px_-16px_rgba(79,70,229,0.28)] lg:absolute dark:border-indigo-400/30 dark:bg-[#121524] dark:shadow-[0_14px_44px_-12px_rgba(99,102,241,0.4)]"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-7 w-7 text-indigo-600 dark:text-indigo-400" fill="currentColor">
                <path d="M15.2 4.2a8.2 8.2 0 1 0 4.6 14.9A6.8 6.8 0 0 1 15.2 4.2z" />
              </svg>
              <span className="font-mono mt-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200">release plan</span>
            </div>

            <div aria-hidden="true" className="relative mt-3 h-8 w-px overflow-hidden bg-slate-900/[0.1] lg:hidden dark:bg-white/[0.1]">
              <span className="moonbump-flow-v absolute inset-x-0 top-0 h-full bg-gradient-to-b from-transparent via-amber-500 to-transparent [animation-delay:600ms]" />
            </div>
          </div>

          <div className="space-y-3">
            {OUTPUT_NODES.map((node) => (
              <NodeButton
                key={node.id}
                node={node}
                side="output"
                selected={focusedId === node.id}
                onFocusNode={setFocusedId}
              />
            ))}
          </div>
        </Reveal>

        {/* Focused node explanation strip (cross-fades on change) */}
        <div
          aria-live="polite"
          className="mx-auto mt-8 max-w-2xl rounded-xl border border-slate-900/[0.07] bg-white/70 px-5 py-3.5 text-center text-sm text-slate-600 dark:border-white/[0.07] dark:bg-white/[0.025] dark:text-slate-300"
        >
          <span key={activeNode.id} className="moonbump-fade-in inline">
            <span className="font-mono font-medium text-slate-950 dark:text-white">{activeNode.label}</span>
            <span aria-hidden="true" className="mx-2.5 text-slate-300 dark:text-slate-700">
              /
            </span>
            <span>{activeNode.note}</span>
          </span>
        </div>
      </div>
    </section>
  );
}
