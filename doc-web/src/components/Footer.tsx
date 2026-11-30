import { ArrowUpRight } from 'lucide-react';
import { MOON_BUMP_VERSION } from '../lib/version';
import { REPO_URL } from '../lib/site';

interface FooterProps {
  onNavigate: (route: string) => void;
}

interface FooterLink {
  label: string;
  route?: string;
  href?: string;
}

const COLUMNS: Array<{ title: string; links: FooterLink[] }> = [
  {
    title: '文档',
    links: [
      { label: '快速开始', route: '/docs/quickstart' },
      { label: '执行流程', route: '/docs/workflow' },
      { label: '配置系统', route: '/docs/configuration' },
      { label: '错误处理与恢复', route: '/docs/error-handling' },
    ],
  },
  {
    title: 'Agent 与生态',
    links: [
      { label: 'Agent Skill 指南', route: '/docs/skills/moon-bump' },
      { label: 'CLI 速查手册', route: '/docs/skills/cli-reference' },
      { label: 'moonset', href: 'https://github.com/unmbt/moonset' },
      { label: 'mooncakes.io', href: 'https://mooncakes.io' },
    ],
  },
  {
    title: '项目',
    links: [
      { label: '系统架构', route: '/docs/architecture' },
      { label: '更新日志', route: '/changelog' },
      { label: 'GitHub 仓库', href: REPO_URL },
      { label: '问题反馈', href: `${REPO_URL}/issues` },
    ],
  },
];

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="border-t border-slate-900/[0.07] text-sm text-slate-500 dark:border-white/[0.07] dark:text-slate-400">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-10 px-5 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="col-span-2 md:col-span-1">
          <a
            href="#/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="font-wordmark inline-flex items-center gap-2 text-base font-bold tracking-[-0.03em] text-slate-950 dark:text-white"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4.5 w-4.5 text-indigo-600 dark:text-indigo-400" fill="currentColor">
              <path d="M15.2 4.2a8.2 8.2 0 1 0 4.6 14.9A6.8 6.8 0 0 1 15.2 4.2z" />
            </svg>
            <span>
              moon<span className="text-slate-400/80 dark:text-slate-500/80">-</span>
              <span className="text-indigo-600 dark:text-indigo-400">bump</span>
            </span>
          </a>
          <p className="mt-3 max-w-xs text-[13px] leading-relaxed">
            一条命令，一次干净利落的发版。专为 MoonBit 模块与 workspace 打造的交互式版本发布工具。
          </p>
          <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-slate-900/[0.08] px-2.5 py-1 font-mono text-[11px] dark:border-white/[0.08]">
            <span className="moonbump-live-dot" aria-hidden="true" />
            v{MOON_BUMP_VERSION} · MIT
          </div>
        </div>

        {COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{column.title}</div>
            <ul className="mt-4 space-y-2.5 text-[13px]">
              {column.links.map((link) => (
                <li key={link.label}>
                  {link.route ? (
                    <a
                      href={`#${link.route}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(link.route!);
                      }}
                      className="transition-colors hover:text-slate-950 dark:hover:text-white"
                    >
                      {link.label}
                    </a>
                  ) : (
                    <a
                      href={link.href}
                      target="_blank"
                      rel="noreferrer"
                      className="group inline-flex items-center gap-0.5 transition-colors hover:text-slate-950 dark:hover:text-white"
                    >
                      {link.label}
                      <ArrowUpRight className="h-3 w-3 opacity-50 transition-[opacity,transform] group-hover:-translate-y-px group-hover:translate-x-px group-hover:opacity-100" />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="border-t border-slate-900/[0.06] dark:border-white/[0.06]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-5 py-5 text-xs sm:flex-row sm:items-center sm:px-6">
          <span>MIT Licensed · Crafted for MoonBit</span>
          <span className="inline-flex items-center gap-1.5">
            随时双击
            <kbd className="rounded border border-slate-900/[0.1] px-1 font-mono text-[10px] dark:border-white/[0.12]">Shift</kbd>
            搜索文档
          </span>
        </div>
      </div>
    </footer>
  );
}
