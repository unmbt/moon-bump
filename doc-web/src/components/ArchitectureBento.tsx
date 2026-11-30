import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { Phrases, Reveal, SpotlightCard, useCountUp, useInView } from './motion';

interface ArchitectureBentoProps {
  onNavigate: (route: string) => void;
}

const CARD_BASE =
  'flex flex-col justify-between rounded-2xl border border-slate-900/[0.08] bg-white/75 p-7 dark:border-white/[0.08] dark:bg-[#10121C]/75';

function PipelineStats() {
  const [ref, inView] = useInView<HTMLDivElement>({ threshold: 0.4 });
  const releaseKinds = useCountUp(10, inView, 1100);
  const platforms = useCountUp(3, inView, 900);

  return (
    <div
      ref={ref}
      className="mt-8 grid grid-cols-3 gap-6 border-t border-slate-900/[0.07] pt-6 font-mono tabular-nums dark:border-white/[0.07]"
    >
      <div>
        <div className="text-2xl font-semibold text-slate-950 dark:text-white">
          {releaseKinds}
          <span className="ml-1 text-base text-slate-500 dark:text-slate-400">Kinds</span>
        </div>
        <div className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">SemVer 升级 · 预发布 · 推导 · 精确版本</div>
      </div>
      <div>
        <div className="text-2xl font-semibold text-slate-950 dark:text-white">
          {platforms}
          <span className="ml-1 text-base text-slate-500 dark:text-slate-400">OS</span>
        </div>
        <div className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">Windows · Linux · macOS 原生二进制</div>
      </div>
      <div>
        <div className="text-2xl font-semibold text-slate-950 dark:text-white">
          1<span className="ml-1 text-base text-slate-500 dark:text-slate-400">Tag</span>
        </div>
        <div className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">只推送本次发布的 Tag</div>
      </div>
    </div>
  );
}

function CardLink({ label, route, onNavigate }: { label: string; route: string; onNavigate: (route: string) => void }) {
  return (
    <a
      href={`#${route}`}
      onClick={(e) => {
        e.preventDefault();
        onNavigate(route);
      }}
      className="group/link inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400"
    >
      {label}
      <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover/link:translate-x-0.5" />
    </a>
  );
}

export function ArchitectureBento({ onNavigate }: ArchitectureBentoProps) {
  return (
    <section
      id="architecture-bento"
      className="relative scroll-mt-20 border-t border-slate-900/[0.06] py-24 sm:py-32 dark:border-white/[0.06]"
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-6">
        <Reveal className="mb-14 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div className="max-w-xl">
            <p className="text-xs font-medium tracking-wide text-indigo-600 dark:text-indigo-400">
              设计取舍 · 工程证据
            </p>
            <h2 className="moonbump-cjk-heading font-display mt-3 text-[clamp(1.85rem,3.2vw,2.65rem)] font-bold leading-[1.15] tracking-[-0.025em] text-slate-950 dark:text-white">
              <Phrases text="先检查，再计划，后执行。" />
            </h2>
          </div>

          <a
            href="#/docs/architecture"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/docs/architecture');
            }}
            className="group inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-slate-700 underline decoration-slate-900/20 underline-offset-4 transition-colors hover:text-indigo-600 hover:decoration-indigo-500 dark:text-slate-300 dark:decoration-white/20 dark:hover:text-indigo-300"
          >
            查阅系统架构
            <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </a>
        </Reveal>

        {/* Asymmetric bento grid — cursor spotlight, staggered reveal */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <SpotlightCard className={`${CARD_BASE} md:col-span-2`}>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">01. 三阶段分离 · inspect / plan / execute</div>
              <h3 className="font-display mt-2.5 text-xl font-semibold tracking-tight text-slate-950 dark:text-white">
                确认之前，什么都不会写入
              </h3>
              <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                inspect 只读收集上下文，build_plan 纯计算出文件编辑、commit 信息与 Tag 名称，只有在你确认（或显式传入{' '}
                <code className="font-mono text-xs text-slate-800 dark:text-slate-200">--yes</code>）之后，execute
                才会按固定顺序执行不可逆操作；版本不变时整个计划是安全的无操作。
              </p>
            </div>
            <PipelineStats />
          </SpotlightCard>

          <SpotlightCard className={CARD_BASE} delay={80}>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">02. AI Agent Skill</div>
              <h3 className="font-display mt-2.5 text-xl font-semibold tracking-tight text-slate-950 dark:text-white">
                让 Agent 也能安全发版
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                内置{' '}
                <code className="font-mono text-xs text-slate-800 dark:text-slate-200">skills/moon-bump</code>{' '}
                指导 Antigravity、Claude Code、Cursor、Codex 等工具：绝不唤起 TUI、推送前征得同意、部分失败时按步骤恢复。
              </p>
            </div>
            <div className="mt-6 border-t border-slate-900/[0.07] pt-4 dark:border-white/[0.07]">
              <CardLink label="阅读 Agent 指南" route="/docs/skills/moon-bump" onNavigate={onNavigate} />
            </div>
          </SpotlightCard>

          <SpotlightCard className={CARD_BASE} delay={60}>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">03. Workspace · moon.work</div>
              <h3 className="font-display mt-2.5 text-xl font-semibold tracking-tight text-slate-950 dark:text-white">
                锁步、单选或逐个挑选
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                <code className="font-mono text-xs text-slate-800 dark:text-slate-200">work patch</code> 升级全部成员，
                <code className="font-mono text-xs text-slate-800 dark:text-slate-200">work patch packages/a</code>{' '}
                只升级一个，<code className="font-mono text-xs text-slate-800 dark:text-slate-200">work --select</code>{' '}
                为每个成员独立选择版本，并自动执行 moon work sync。
              </p>
            </div>
            <div className="mt-6 border-t border-slate-900/[0.07] pt-4 dark:border-white/[0.07]">
              <CardLink
                label="查看 Workspace 速查"
                route="/docs/skills/configuration-and-workspace"
                onNavigate={onNavigate}
              />
            </div>
          </SpotlightCard>

          <SpotlightCard className={`${CARD_BASE} md:col-span-2`} delay={140}>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">04. 模块化设计 · 清晰依赖边界</div>
              <h3 className="font-display mt-2.5 text-xl font-semibold tracking-tight text-slate-950 dark:text-white">
                纯数据模型与宿主 I/O 严格分层
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                版本计算集中在无副作用的 <code className="font-mono text-xs">internal/model</code>；文件、Git 与子进程调用收口于{' '}
                <code className="font-mono text-xs">manifest</code>、<code className="font-mono text-xs">git</code> 与{' '}
                <code className="font-mono text-xs">process</code>，所有错误统一以 <code className="font-mono text-xs">Result[T, AppError]</code> 冒泡。
              </p>
            </div>

            <div className="mt-6 rounded-xl border border-slate-900/[0.06] bg-slate-50/85 p-4 font-mono text-xs dark:border-white/[0.06] dark:bg-[#0A0C13]">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 text-slate-800 dark:text-slate-200">
                <span className="text-slate-500 dark:text-slate-400">cmd/moon-bump</span>
                <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">→</span>
                <span>cli · config</span>
                <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">→</span>
                <span className="text-indigo-600 dark:text-indigo-400">workflow</span>
                <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">→</span>
                <span>manifest · git · process</span>
                <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">→</span>
                <span>model</span>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-900/[0.06] pt-2.5 text-[11px] text-slate-500 dark:border-white/[0.06] dark:text-slate-400">
                <span>internal/* 不对外导出</span>
                <span>Git 参数数组调用 · 无字符串拼接</span>
              </div>
            </div>
          </SpotlightCard>
        </div>

        {/* Closing calm CTA strip */}
        <Reveal className="mt-20 flex flex-col items-start justify-between gap-6 border-t border-slate-900/[0.08] pt-14 sm:flex-row sm:items-center dark:border-white/[0.08]">
          <div>
            <h3 className="moonbump-cjk-heading font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
              <Phrases text="改版本、提交、打 Tag、推送，一条命令。" />
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              从本地交互式发版到 CI 与 AI Agent 的非交互发布，完整文档皆可在线查阅。
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-5">
            <a
              href="#/changelog"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/changelog');
              }}
              className="text-sm font-medium whitespace-nowrap text-slate-600 transition-colors hover:text-slate-950 dark:text-slate-400 dark:hover:text-white"
            >
              查看更新日志
            </a>
            <a
              href="#/docs/quickstart"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/docs/quickstart');
              }}
              className="group inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-slate-950 px-5 text-sm font-medium whitespace-nowrap text-white transition-[background-color,transform] duration-200 hover:-translate-y-px hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
            >
              进入文档中心
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </a>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
