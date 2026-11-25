export interface DocNavItem {
  slug: string;
  title: string;
  subtitle?: string;
  repoPath: string;
  sectionId: string;
}

export interface DocNavSection {
  id: string;
  title: string;
  defaultOpen?: boolean;
  items: DocNavItem[];
}

export const DOC_SECTIONS: DocNavSection[] = [
  {
    id: 'guide',
    title: '指南',
    defaultOpen: true,
    items: [
      {
        slug: 'quickstart',
        title: '快速开始',
        subtitle: '安装、常用示例与 Workspace 发布',
        repoPath: 'README.zh.md',
        sectionId: 'guide',
      },
      {
        slug: 'workflow',
        title: '执行流程',
        subtitle: '从参数解析到推送的九个阶段',
        repoPath: 'docs/workflow.md',
        sectionId: 'guide',
      },
      {
        slug: 'configuration',
        title: '配置系统',
        subtitle: 'bump.config.json、CLI 对照与生命周期脚本',
        repoPath: 'docs/configuration.md',
        sectionId: 'guide',
      },
      {
        slug: 'error-handling',
        title: '错误处理与恢复',
        subtitle: 'AppError 变体与部分失败恢复指南',
        repoPath: 'docs/error-handling.md',
        sectionId: 'guide',
      },
    ],
  },
  {
    id: 'design',
    title: '架构与设计',
    defaultOpen: true,
    items: [
      {
        slug: 'architecture',
        title: '系统架构',
        subtitle: '分层结构、包依赖与设计原则',
        repoPath: 'docs/architecture.md',
        sectionId: 'design',
      },
      {
        slug: 'module-design',
        title: '模块设计',
        subtitle: 'cli · config · workflow · manifest · git',
        repoPath: 'docs/module-design.md',
        sectionId: 'design',
      },
      {
        slug: 'data-model',
        title: '数据模型',
        subtitle: 'ReleaseSpec、Options 与 ReleasePlan',
        repoPath: 'docs/data-model.md',
        sectionId: 'design',
      },
      {
        slug: 'build-and-release',
        title: '构建与发布',
        subtitle: '开发环境、CI/CD 与自举发版',
        repoPath: 'docs/build-and-release.md',
        sectionId: 'design',
      },
    ],
  },
  {
    id: 'skills',
    title: 'Agent Skills',
    defaultOpen: true,
    items: [
      {
        slug: 'skills/moon-bump',
        title: 'moon-bump Agent 指南',
        subtitle: 'AI Agent 非交互、安全发版的核心规则',
        repoPath: 'skills/moon-bump/SKILL.md',
        sectionId: 'skills',
      },
      {
        slug: 'skills/cli-reference',
        title: 'CLI 速查手册',
        subtitle: '全部参数、版本语法、输出与退出码',
        repoPath: 'skills/moon-bump/references/cli-reference.md',
        sectionId: 'skills',
      },
      {
        slug: 'skills/configuration-and-workspace',
        title: '配置与 Workspace 速查',
        subtitle: '配置字段、执行顺序与 moon.work 模式',
        repoPath: 'skills/moon-bump/references/configuration-and-workspace.md',
        sectionId: 'skills',
      },
      {
        slug: 'skills/troubleshooting',
        title: '故障排查指南',
        subtitle: '错误前缀、部分失败恢复与常见陷阱',
        repoPath: 'skills/moon-bump/references/troubleshooting.md',
        sectionId: 'skills',
      },
    ],
  },
];

export const ALL_DOCS: DocNavItem[] = DOC_SECTIONS.flatMap((section) => section.items);

export function getDocBySlug(slug: string): DocNavItem | undefined {
  return ALL_DOCS.find((doc) => doc.slug === slug);
}

export function getDocNeighbors(slug: string): {
  prev?: DocNavItem;
  next?: DocNavItem;
} {
  const index = ALL_DOCS.findIndex((doc) => doc.slug === slug);
  if (index === -1) return {};
  return {
    prev: index > 0 ? ALL_DOCS[index - 1] : undefined,
    next: index < ALL_DOCS.length - 1 ? ALL_DOCS[index + 1] : undefined,
  };
}

export interface SearchHit {
  item: DocNavItem;
  sectionTitle: string;
  snippet: string;
  score: number;
}

export function searchDocs(
  query: string,
  contentByRepoPath: Record<string, string>,
): SearchHit[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [];

  const sectionNameMap = new Map(DOC_SECTIONS.map((s) => [s.id, s.title]));
  const hits: SearchHit[] = [];

  for (const item of ALL_DOCS) {
    const rawContent = contentByRepoPath[item.repoPath] ?? '';
    const titleLower = item.title.toLowerCase();
    const subtitleLower = (item.subtitle ?? '').toLowerCase();
    const contentLower = rawContent.toLowerCase();

    let score = 0;
    if (titleLower.includes(normalized)) score += 100;
    if (subtitleLower.includes(normalized)) score += 40;
    const bodyIdx = contentLower.indexOf(normalized);
    if (bodyIdx !== -1) score += 20;

    if (score > 0) {
      let snippet = item.subtitle ?? '';
      if (bodyIdx !== -1) {
        const start = Math.max(0, bodyIdx - 36);
        const end = Math.min(rawContent.length, bodyIdx + normalized.length + 72);
        snippet = rawContent
          .slice(start, end)
          .replace(/[#`*>\[\]]/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        if (start > 0) snippet = `…${snippet}`;
        if (end < rawContent.length) snippet = `${snippet}…`;
      }
      hits.push({
        item,
        sectionTitle: sectionNameMap.get(item.sectionId) ?? '文档',
        snippet,
        score,
      });
    }
  }

  return hits.sort((a, b) => b.score - a.score).slice(0, 12);
}

/**
 * Turns README.zh.md into the Quickstart page: drops the centered HTML hero
 * (badges, language switcher) and the trailing back-to-top link, keeping the
 * real documentation body from the first `##` section onward.
 */
export function extractQuickstartReadme(raw: string): string {
  const normalized = raw.replace(/\r\n/g, '\n');
  const firstSection = normalized.search(/^## /m);
  const body = firstSection === -1 ? normalized : normalized.slice(firstSection);
  const cleaned = body
    .replace(/<div align="right">[\s\S]*?<\/div>/g, '')
    .replace(/\n---\s*$/, '')
    .trim();
  return `# moon-bump 快速开始\n\n> 一条命令，一次干净利落的发版 — 专为 MoonBit 模块与 workspace 打造的交互式版本发布工具。\n\n${cleaned}\n`;
}
