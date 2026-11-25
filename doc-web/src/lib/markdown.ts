export interface DocHeading {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface ChangelogEntry {
  text: string;
  commitHash?: string;
  commitUrl?: string;
  author?: string;
}

export interface ChangelogGroup {
  title: string;
  items: ChangelogEntry[];
}

export interface ChangelogRelease {
  version: string;
  date: string;
  groups: ChangelogGroup[];
}

/**
 * Strips leading YAML front matter (`---\n...\n---`) from Markdown documents
 * such as Agent Skill files (`SKILL.md`).
 */
export function stripFrontMatter(markdown: string): string {
  const normalized = markdown.replace(/^\uFEFF/, '');
  const match = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/.exec(normalized);
  return match ? normalized.slice(match[0].length).replace(/^\r?\n/, '') : markdown;
}

/**
 * Deterministically converts a heading (Chinese or English) into an HTML id.
 */
export function slugifyHeading(text: string): string {
  const cleaned = text
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_~]/g, '')
    .trim()
    .toLowerCase();

  return cleaned
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function createHeadingIdFactory() {
  const counts = new Map<string, number>();
  let index = 0;
  return (rawText: string): string => {
    index += 1;
    const baseId = slugifyHeading(rawText) || `section-${index}`;
    const seen = counts.get(baseId) ?? 0;
    counts.set(baseId, seen + 1);
    return seen === 0 ? baseId : `${baseId}-${seen}`;
  };
}

interface HastNode {
  type?: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

function getHastText(node: HastNode): string {
  if (node.type === 'text' && typeof node.value === 'string') {
    return node.value;
  }
  if (Array.isArray(node.children)) {
    return node.children.map(getHastText).join('');
  }
  return '';
}

/**
 * Pure rehype plugin that assigns deterministic heading IDs to h2/h3 nodes
 * inside the unified AST pipeline (immune to React StrictMode double-renders).
 */
export function rehypeHeadingIds() {
  return (tree: HastNode) => {
    const nextId = createHeadingIdFactory();
    const visit = (node: HastNode) => {
      if (
        node.type === 'element' &&
        (node.tagName === 'h2' || node.tagName === 'h3')
      ) {
        const text = getHastText(node).trim();
        node.properties = node.properties ?? {};
        node.properties.id = nextId(text);
      }
      if (Array.isArray(node.children)) {
        for (const child of node.children) {
          visit(child);
        }
      }
    };
    visit(tree);
  };
}

/**
 * Extracts H2 and H3 headings from Markdown while ignoring fenced code blocks.
 */
export function extractHeadings(markdown: string): DocHeading[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const headings: DocHeading[] = [];
  const nextId = createHeadingIdFactory();
  let inFence = false;
  let fenceChar = '';

  for (const line of lines) {
    const trimmed = line.trimStart();
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      const marker = trimmed.slice(0, 3);
      if (!inFence) {
        inFence = true;
        fenceChar = marker[0];
      } else if (marker[0] === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      continue;
    }
    if (inFence) continue;

    const match = /^(#{2,3})\s+(.+?)\s*#*$/.exec(line);
    if (!match) continue;

    const level = match[1].length as 2 | 3;
    const rawText = match[2]
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*_~]/g, '')
      .trim();

    const id = nextId(rawText);
    headings.push({ id, text: rawText, level });
  }

  return headings;
}

/**
 * Resolves a relative Markdown link inside a doc page to an internal doc slug,
 * or returns null for external links / unsupported files.
 */
export function resolveRelativeDocSlug(
  currentDocPath: string,
  href: string,
): { route: string; hash?: string } | null {
  if (!href || href.startsWith('http://') || href.startsWith('https://') || href.startsWith('mailto:')) {
    return null;
  }
  if (href.startsWith('#')) {
    return { route: '', hash: href.slice(1) };
  }

  const [rawPath, hash] = href.split('#');
  const normalizedTarget = rawPath.trim();
  if (!normalizedTarget) return null;

  if (normalizedTarget.endsWith('CHANGELOG.md')) {
    return { route: '/changelog', hash };
  }

  if (!normalizedTarget.endsWith('.md')) {
    return null;
  }

  // Normalize relative path against currentDocPath (e.g. "docs/workflow.md" or "skills/moon-bump/SKILL.md")
  const resolvedPath = joinRepoPath(currentDocPath, normalizedTarget);
  if (resolvedPath === 'README.zh.md' || resolvedPath === 'README.md') {
    return { route: '/docs/quickstart', hash };
  }
  if (resolvedPath === 'skills/moon-bump/SKILL.md') {
    return { route: '/docs/skills/moon-bump', hash };
  }
  if (resolvedPath.startsWith('skills/moon-bump/references/') && resolvedPath.endsWith('.md')) {
    const file = resolvedPath.slice('skills/moon-bump/references/'.length, -3);
    return { route: `/docs/skills/${file}`, hash };
  }
  if (resolvedPath.startsWith('docs/') && resolvedPath.endsWith('.md')) {
    const file = resolvedPath.slice('docs/'.length, -3);
    return { route: `/docs/${file}`, hash };
  }

  return null;
}

/** Resolves `target` relative to the directory of `currentDocPath` inside the repository. */
export function joinRepoPath(currentDocPath: string, target: string): string {
  const combined = currentDocPath.split('/').slice(0, -1);
  for (const part of target.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      combined.pop();
    } else {
      combined.push(part);
    }
  }
  return combined.join('/');
}

/**
 * Maps a relative link that is not a catalogued doc page (e.g. `LICENSE`,
 * `scripts/install.sh`) to its GitHub source URL so it never 404s on Pages.
 */
export function resolveRepoSourceUrl(
  currentDocPath: string,
  href: string,
  blobBase: string,
): string | null {
  if (!href || /^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('#') || href.startsWith('/')) {
    return null;
  }
  const [rawPath, hash] = href.split('#');
  const path = joinRepoPath(currentDocPath, rawPath.trim());
  if (!path) return null;
  return `${blobBase}/${path}${hash ? `#${hash}` : ''}`;
}

/**
 * Parses moon-bump's CHANGELOG.md into structured releases for the visual timeline.
 */
export function parseChangelog(markdown: string): ChangelogRelease[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const releases: ChangelogRelease[] = [];
  let currentRelease: ChangelogRelease | null = null;
  let currentGroup: ChangelogGroup | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const releaseMatch = /^##\s+([^\s]+)(?:\s*-\s*(.+))?$/.exec(line);
    if (releaseMatch) {
      currentRelease = {
        version: releaseMatch[1].trim(),
        date: (releaseMatch[2] ?? '').trim(),
        groups: [],
      };
      releases.push(currentRelease);
      currentGroup = null;
      continue;
    }

    const groupMatch = /^###\s+(.+)$/.exec(line);
    if (groupMatch && currentRelease) {
      currentGroup = {
        title: groupMatch[1].trim(),
        items: [],
      };
      currentRelease.groups.push(currentGroup);
      continue;
    }

    const itemMatch = /^-\s+(.+)$/.exec(line);
    if (itemMatch && currentRelease) {
      if (!currentGroup) {
        currentGroup = { title: 'Changes', items: [] };
        currentRelease.groups.push(currentGroup);
      }
      const body = itemMatch[1];

      // Pattern 1: [`2095fc4`](url) Thanks [@User](url)! - Description
      const leadingCommit = /^\[`([0-9a-f]{7,12})`\]\(([^)]+)\)(?:\s+Thanks\s+\[@([^\]]+)\]\([^)]+\)!)?\s*-\s*(.+)$/.exec(body);
      if (leadingCommit) {
        currentGroup.items.push({
          commitHash: leadingCommit[1],
          commitUrl: leadingCommit[2],
          author: leadingCommit[3],
          text: leadingCommit[4].trim(),
        });
        continue;
      }

      // Pattern 2: Description ([badcec44](url))
      const trailingCommit = /^(.+?)\s*\(\[([0-9a-f]{7,12})\]\(([^)]+)\)\)\s*$/.exec(body);
      if (trailingCommit) {
        currentGroup.items.push({
          text: trailingCommit[1].trim(),
          commitHash: trailingCommit[2],
          commitUrl: trailingCommit[3],
        });
        continue;
      }

      currentGroup.items.push({ text: body });
    }
  }

  return releases;
}
