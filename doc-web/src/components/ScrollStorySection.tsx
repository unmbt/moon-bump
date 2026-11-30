import { useEffect, useRef, useState } from 'react';
import {
  computeSectionProgress,
  computeTimelineState,
} from '../lib/scrollTimeline';
import { Phrases, Reveal, SpotlightCard } from './motion';

interface StoryChapter {
  index: string;
  title: string;
  command: string;
  summary: string;
  detail: string;
  docRoute: string;
}

const CHAPTERS: StoryChapter[] = [
  {
    index: '01.',
    title: '检查先行',
    command: 'moon-bump',
    summary: '动手之前先看清现场：工作区是否干净、当前版本是多少、上次发版以来发生了什么。',
    detail:
      'inspect 阶段校验 git status，读取 moon.mod 顶层 version 与 options(scripts)，并以 Conventional Commits 规则彩色列出自最近 Tag 以来的全部提交。',
    docRoute: '/docs/workflow',
  },
  {
    index: '02.',
    title: '版本选择有据',
    command: 'moon-bump conventional',
    summary: '交互菜单展示每一种候选版本；也可交给 next / conventional 依据预发布状态与提交语义自动推导。',
    detail:
      'patch、minor、major、四种预发布与精确 SemVer 一应俱全；--preid 自定义预发布标识，breaking change 直接推向 major。',
    docRoute: '/docs/data-model',
  },
  {
    index: '03.',
    title: '结构化编辑，绝不盲改',
    command: 'moon-bump patch moon.mod README.md',
    summary: '只修改 moon.mod 的顶层 version，其他文件按版本号边界安全替换，不误伤任何相似字符串。',
    detail:
      '基于 TOML tokenizer 精确定位唯一的顶层 version 字段，保留注释与格式；README 等附加文件中 1.2.3 不会误改 11.2.3 或 1.2.30。',
    docRoute: '/docs/module-design',
  },
  {
    index: '04.',
    title: '严格固定的执行顺序',
    command: 'moon-bump minor --execute "moon info"',
    summary: '生命周期脚本、文件写入、commit、annotated tag 与推送，按不可变的顺序一气呵成。',
    detail:
      '远端推送永远最后执行，且只推送本次发布创建的 refs/tags/<tag>；remote 依次取 remote.pushDefault、上游分支与 origin。',
    docRoute: '/docs/configuration',
  },
  {
    index: '05.',
    title: '失败有据可查',
    command: 'Release partially completed: …',
    summary: '任一步骤失败都会精确列出已完成的本地步骤，让你清楚地知道该继续还是回滚。',
    detail:
      '所有错误统一为 AppError 并以退出码 1 结束；Partial 错误携带 completed 列表，配合恢复指南即可手动收尾，绝不重复升级版本。',
    docRoute: '/docs/error-handling',
  },
];

interface ScrollStorySectionProps {
  onNavigate: (route: string) => void;
}

function StageArtifact({ activeIndex }: { activeIndex: number }) {
  const counter = String(activeIndex + 1).padStart(2, '0');
  return (
    <SpotlightCard
      reveal={false}
      className="w-full min-w-0 overflow-hidden rounded-2xl border border-slate-900/[0.08] bg-white/85 p-6 shadow-[0_24px_60px_-36px_rgba(15,23,42,0.25)] backdrop-blur-sm sm:p-8 dark:border-white/[0.09] dark:bg-[#10121C]/90 dark:shadow-[0_28px_70px_-36px_rgba(0,0,0,0.8)]"
    >
      {/* Subtle top metadata line */}
      <div className="mb-6 flex items-center justify-between gap-4 border-b border-slate-900/[0.07] pb-4 text-xs text-slate-500 dark:border-white/[0.07] dark:text-slate-400">
        <span key={`cmd-${activeIndex}`} className="moonbump-fade-in min-w-0 truncate font-mono">
          {CHAPTERS[activeIndex].command}
        </span>
        <span className="shrink-0 font-mono tabular-nums">
          <span className="inline-block overflow-hidden align-bottom">
            <span key={`n-${activeIndex}`} className="moonbump-digit-in text-indigo-600 dark:text-indigo-400">
              {counter}
            </span>
          </span>{' '}
          / {String(CHAPTERS.length).padStart(2, '0')}
        </span>
      </div>

      <div key={`stage-${activeIndex}`} className="moonbump-stage-in min-h-[300px]">
        <StageBody activeIndex={activeIndex} />
      </div>

      {/* Chapter progress pips */}
      <div aria-hidden="true" className="mt-6 flex gap-1.5">
        {CHAPTERS.map((chapter, idx) => (
          <span
            key={chapter.index}
            className={`h-1 flex-1 rounded-full transition-colors duration-500 ${
              idx <= activeIndex
                ? 'bg-indigo-500/80 dark:bg-indigo-400/80'
                : 'bg-slate-900/[0.07] dark:bg-white/[0.07]'
            }`}
          />
        ))}
      </div>
    </SpotlightCard>
  );
}

const PRE_CLASS =
  'overflow-x-auto rounded-xl border border-slate-900/[0.07] bg-slate-50/90 p-5 font-mono text-[13px] leading-relaxed text-slate-800 dark:border-white/[0.07] dark:bg-[#0A0C13] dark:text-slate-200';

const COMMITS = [
  { hash: 'a1f9c3e', type: 'feat', color: 'text-emerald-600 dark:text-emerald-400', msg: 'add streaming tokenizer API' },
  { hash: '7b20d4a', type: 'fix', color: 'text-amber-600 dark:text-amber-400', msg: 'handle CRLF line endings' },
  { hash: 'c88e015', type: 'docs', color: 'text-sky-600 dark:text-sky-400', msg: 'document parser options' },
  { hash: '2c0d9aa', type: 'chore', color: 'text-slate-400 dark:text-slate-500', msg: 'bump moonbitlang/x' },
];

const RELEASES = [
  { release: 'patch', next: '0.4.3', note: 'bug fixes' },
  { release: 'minor', next: '0.5.0', note: 'new features' },
  { release: 'major', next: '1.0.0', note: 'breaking' },
  { release: 'prepatch --preid rc', next: '0.4.3-rc.1', note: 'start prerelease' },
  { release: 'conventional', next: '0.5.0', note: 'feat → minor' },
];

const PIPELINE = [
  { step: 'preversion', note: 'moon test', tone: 'script' },
  { step: 'write files', note: 'moon.mod · README.md', tone: 'file' },
  { step: 'moon update', note: '--update / moon work sync', tone: 'file' },
  { step: 'execute', note: '--execute "<cmd>"', tone: 'script' },
  { step: 'version', note: 'moon build --release', tone: 'script' },
  { step: 'git commit + tag', note: 'release: v0.5.0 · v0.5.0', tone: 'git' },
  { step: 'postversion', note: 'notify / cleanup', tone: 'script' },
  { step: 'push commit → push tag', note: 'always last', tone: 'push' },
] as const;

function StageBody({ activeIndex }: { activeIndex: number }) {
  return (
    <>
      {/* Stage 0: inspect — commits since the latest tag */}
      {activeIndex === 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>git describe --tags · v0.4.2..HEAD</span>
            <span className="font-mono text-emerald-600 dark:text-emerald-400">working tree clean</span>
          </div>
          <div className={PRE_CLASS}>
            <div className="mb-3 font-semibold">
              <span className="text-emerald-600 dark:text-emerald-400">4</span> commits since the latest tag:
            </div>
            {COMMITS.map((c) => (
              <div key={c.hash} className="whitespace-pre">
                <span className="text-slate-400 dark:text-slate-500">{c.hash}</span>{' '}
                <span className={`font-semibold ${c.color}`}>{c.type.padStart(5, ' ')}</span>
                <span className="text-slate-400">:</span> {c.msg}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1 font-mono text-xs">
            <div className="rounded-lg border border-slate-900/[0.07] bg-slate-50/70 px-3.5 py-2.5 dark:border-white/[0.07] dark:bg-white/[0.02]">
              <div className="text-slate-400">moon.mod</div>
              <div className="mt-1 text-slate-800 dark:text-slate-200">version = "0.4.2"</div>
            </div>
            <div className="rounded-lg border border-slate-900/[0.07] bg-slate-50/70 px-3.5 py-2.5 dark:border-white/[0.07] dark:bg-white/[0.02]">
              <div className="text-slate-400">options(scripts)</div>
              <div className="mt-1 text-slate-800 dark:text-slate-200">preversion · version</div>
            </div>
          </div>
        </div>
      )}

      {/* Stage 1: release choice table */}
      {activeIndex === 1 && (
        <div className="space-y-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Current version 0.4.2</span>
            <span className="font-mono text-indigo-600 dark:text-indigo-400">--preid beta (default)</span>
          </div>
          <div className="overflow-hidden rounded-xl border border-slate-900/[0.07] dark:border-white/[0.07]">
            <table className="w-full text-left font-mono text-xs tabular-nums">
              <thead className="bg-slate-50 text-slate-500 dark:bg-white/[0.03] dark:text-slate-400">
                <tr>
                  <th className="px-3.5 py-2.5 font-medium">Release</th>
                  <th className="px-3.5 py-2.5 font-medium">Next</th>
                  <th className="px-3.5 py-2.5 font-medium">Meaning</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/[0.06] text-slate-800 dark:divide-white/[0.06] dark:text-slate-200">
                {RELEASES.map((row) => (
                  <tr key={row.release}>
                    <td className="px-3.5 py-2.5">{row.release}</td>
                    <td className="px-3.5 py-2.5 text-indigo-600 dark:text-indigo-400">{row.next}</td>
                    <td className="px-3.5 py-2.5 text-slate-500 dark:text-slate-400">{row.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            命令行中预发布类型写作 <code className="font-mono">prepatch</code> / <code className="font-mono">preminor</code> /{' '}
            <code className="font-mono">premajor</code>；选择 <code className="font-mono">as-is</code> 则是安全的无操作。
          </div>
        </div>
      )}

      {/* Stage 2: structural moon.mod diff */}
      {activeIndex === 2 && (
        <div className="space-y-4">
          <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
            moon.mod · top-level version only
          </div>
          <pre className="overflow-x-auto rounded-xl border border-slate-900/[0.07] bg-slate-50/90 p-5 font-mono text-[13px] leading-relaxed dark:border-white/[0.07] dark:bg-[#0A0C13]">
            <span className="block text-slate-500 dark:text-slate-400">{'name = "acme/moon-parser"'}</span>
            <span className="block text-rose-600 dark:text-rose-400">{'- version = "0.4.2"'}</span>
            <span className="block text-emerald-700 dark:text-emerald-400">{'+ version = "0.4.3"'}</span>
            <span className="block text-slate-500 dark:text-slate-400">{'import { "moonbitlang/x@0.4.2" }  // untouched'}</span>
          </pre>
          <div className="grid grid-cols-2 gap-3 pt-1 font-mono text-xs">
            <div className="rounded-lg border border-slate-900/[0.07] bg-slate-50/70 px-3.5 py-2.5 dark:border-white/[0.07] dark:bg-white/[0.02]">
              <div className="text-slate-400">README.md</div>
              <div className="mt-1 text-slate-800 dark:text-slate-200">v0.4.2 → v0.4.3</div>
            </div>
            <div className="rounded-lg border border-slate-900/[0.07] bg-slate-50/70 px-3.5 py-2.5 dark:border-white/[0.07] dark:bg-white/[0.02]">
              <div className="text-slate-400">boundary-aware</div>
              <div className="mt-1 text-slate-800 dark:text-slate-200">10.4.2 · 0.4.21 kept</div>
            </div>
          </div>
        </div>
      )}

      {/* Stage 3: strict execution pipeline */}
      {activeIndex === 3 && (
        <div className="space-y-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            execute(plan) · 每一步成功后记入 completed
          </div>
          <ol className="space-y-2 font-mono text-xs">
            {PIPELINE.map((row, idx) => (
              <li
                key={row.step}
                className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2 tabular-nums ${
                  row.tone === 'push'
                    ? 'border-indigo-500/25 bg-indigo-500/[0.04] dark:border-indigo-400/25 dark:bg-indigo-400/[0.06]'
                    : 'border-slate-900/[0.07] bg-slate-50/75 dark:border-white/[0.07] dark:bg-[#0A0C13]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="text-indigo-600 dark:text-indigo-400">{String(idx + 1).padStart(2, '0')}</span>
                  <span className="truncate text-slate-900 dark:text-slate-100">{row.step}</span>
                </div>
                <span className="shrink-0 truncate text-slate-500 dark:text-slate-400">{row.note}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Stage 4: partial failure report + recovery */}
      {activeIndex === 4 && (
        <div className="space-y-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">exit code 1 · AppError::Partial</div>
          <pre className={`${PRE_CLASS} whitespace-pre-wrap`}>
            <span className="text-rose-600 dark:text-rose-400">Error: </span>
            {'Release partially completed: failed during git push; completed local steps: preversion, updated moon.mod, git add, git commit, git tag; cause: Command failed with exit code 128: [cwd=.] git "push"'}
          </pre>
          <div className="space-y-2 font-mono text-xs">
            <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-900/[0.07] bg-slate-50/75 px-3.5 py-2.5 dark:border-white/[0.07] dark:bg-[#0A0C13]">
              <span className="text-slate-500 dark:text-slate-400">本地已完成</span>
              <span className="text-slate-900 dark:text-slate-100">commit + tag v0.4.3</span>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-lg border border-indigo-500/25 bg-indigo-500/[0.04] px-3.5 py-2.5 dark:border-indigo-400/25 dark:bg-indigo-400/[0.06]">
              <span className="text-slate-500 dark:text-slate-400">继续推送</span>
              <span className="truncate text-indigo-600 dark:text-indigo-400">git push origin refs/tags/v0.4.3</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Artcraft-inspired scroll-driven editorial narrative with sticky left artifact stage
 * and continuous vertical progress timeline & illuminating text on the right.
 */
export function ScrollStorySection({ onNavigate }: ScrollStorySectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const itemRefs = useRef<Array<HTMLElement | null>>([]);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [weights, setWeights] = useState<number[]>([1, 0.35, 0.2, 0.2, 0.2]);

  useEffect(() => {
    let rafId = 0;

    const handleScroll = () => {
      rafId = 0;
      const section = sectionRef.current;
      if (!section) return;
      const rect = section.getBoundingClientRect();
      const progress = computeSectionProgress(
        rect.top,
        rect.height,
        window.innerHeight,
      );
      const state = computeTimelineState(progress, CHAPTERS.length);
      setScrollProgress(state.progress);
      setActiveIndex(state.activeIndex);
      setWeights(state.weights);
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(handleScroll);
      }
    };

    handleScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const jumpToChapter = (idx: number) => {
    setActiveIndex(idx);
    const target = itemRefs.current[idx];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <section
      id="release-story"
      ref={sectionRef}
      data-testid="scroll-story-section"
      data-active-chapter={activeIndex}
      className="relative scroll-mt-20 border-t border-slate-900/[0.06] py-24 sm:py-32 dark:border-white/[0.06]"
    >
      <div className="mx-auto max-w-6xl px-6">
        {/* Section opening */}
        <Reveal className="mb-16 max-w-2xl">
          <p className="text-xs font-medium tracking-wide text-indigo-600 dark:text-indigo-400">
            从一次检查到一次推送
          </p>
          <h2 className="moonbump-cjk-heading font-display mt-3 text-[clamp(1.85rem,3.4vw,2.75rem)] font-bold leading-[1.15] tracking-[-0.025em] text-slate-950 dark:text-white">
            <Phrases text="把每一次发版，收束为五段可预期的节律。" />
          </h2>
        </Reveal>

        {/* 2-column sticky stage + scroll-illuminated timeline */}
        <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-16">
          {/* Left sticky visual stage */}
          <div className="min-w-0 lg:sticky lg:top-28">
            <StageArtifact activeIndex={activeIndex} />
          </div>

          {/* Right scroll-driven timeline rail */}
          <div className="relative min-w-0 pl-8 sm:pl-10">
            {/* Base vertical rail (x: 7px..9px, center: 8.0px) */}
            <div
              aria-hidden="true"
              data-testid="timeline-base-rail"
              className="absolute top-3 bottom-3 left-[7px] w-[2px] rounded-full bg-slate-900/[0.08] dark:bg-white/[0.08]"
            />

            {/* Continuous scroll-linked indigo beam (x: 7px..9px, center: 8.0px) */}
            <div
              aria-hidden="true"
              data-testid="timeline-progress-beam"
              className="absolute top-3 left-[7px] w-[2px] origin-top rounded-full bg-gradient-to-b from-indigo-500 via-indigo-400 to-amber-400/80 transition-transform duration-150 will-change-transform"
              style={{
                height: 'calc(100% - 1.5rem)',
                transform: `scaleY(${Math.max(0.06, scrollProgress).toFixed(3)})`,
              }}
            />

            <ol className="space-y-8 sm:space-y-10">
              {CHAPTERS.map((chapter, idx) => {
                const isActive = idx === activeIndex;
                const weight = weights[idx] ?? 0.35;
                // Dimmed chapters stay comfortably legible (>= 0.58 opacity) while the
                // active one illuminates smoothly on scroll
                const textOpacity = 0.58 + weight * 0.42;
                const shiftY = (1 - weight) * 6;

                return (
                  <li
                    key={chapter.index}
                    ref={(el) => {
                      itemRefs.current[idx] = el;
                    }}
                    className="relative py-3 lg:py-6"
                  >
                    {/* Timeline node (14px circle, x: 1px..15px, center: 8.0px) */}
                    <button
                      type="button"
                      onClick={() => jumpToChapter(idx)}
                      aria-label={`跳转到第 ${idx + 1} 步：${chapter.title}`}
                      data-testid={`timeline-dot-${idx}`}
                      className={`absolute top-6 -left-[31px] flex h-3.5 w-3.5 items-center justify-center rounded-full border transition-all duration-200 sm:-left-[39px] ${
                        isActive
                          ? 'scale-110 border-indigo-600 bg-indigo-600 dark:border-indigo-400 dark:bg-indigo-400'
                          : 'border-slate-300 bg-[#FAFAFC] hover:border-indigo-500 dark:border-slate-700 dark:bg-[#08090E]'
                      }`}
                    />

                    <div
                      className="transition-transform duration-200 will-change-transform"
                      style={{
                        opacity: textOpacity,
                        transform: `translate3d(0, ${shiftY.toFixed(1)}px, 0)`,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => jumpToChapter(idx)}
                        className="group text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-500"
                      >
                        <div className="flex items-baseline gap-3">
                          <span className="font-mono text-xs font-medium text-indigo-600 tabular-nums dark:text-indigo-400">
                            {chapter.index}
                          </span>
                          <h3 className="font-display text-xl font-semibold tracking-tight text-slate-950 transition-colors group-hover:text-indigo-600 sm:text-2xl dark:text-white dark:group-hover:text-indigo-300">
                            {chapter.title}
                          </h3>
                        </div>
                      </button>

                      <p className="mt-3 text-[0.98rem] leading-relaxed text-slate-700 dark:text-slate-300">
                        {chapter.summary}
                      </p>

                      <p className="mt-2.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                        {chapter.detail}
                      </p>

                      <div className="mt-4 flex items-center gap-4 text-xs">
                        <code className="font-mono text-slate-700 dark:text-slate-300">
                          {chapter.command}
                        </code>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                          ·
                        </span>
                        <a
                          href={`#${chapter.docRoute}`}
                          onClick={(e) => {
                            e.preventDefault();
                            onNavigate(chapter.docRoute);
                          }}
                          className="font-medium text-indigo-600 underline decoration-indigo-500/35 underline-offset-4 transition-colors hover:decoration-indigo-500 dark:text-indigo-400"
                        >
                          阅读文档
                        </a>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
