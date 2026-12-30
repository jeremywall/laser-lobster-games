import type { ComingSoon, ComingSoonIdea } from '@lobster/protocol';

/** The repo whose open `ticket:new-game` issues are the Coming Soon shelf. */
export const DEFAULT_REPO = 'jeremywall/laser-lobster-games';
const LABEL = 'ticket:new-game';
/** Ideas are kept this long before asking GitHub again, so a busy page never hits its rate limit. */
export const KEEP_FOR_MS = 60 * 60 * 1000;
/** After GitHub fails, the shelf stays empty this long before trying again. */
export const RETRY_AFTER_MS = 5 * 60 * 1000;
/** Each idea is cut to about this many characters. */
export const MAX_IDEA_LENGTH = 140;
const MAX_NAME_LENGTH = 60;
const MAX_IDEAS = 24;

/** Turns Markdown into plain text on one line: no links, images, HTML, emphasis, code marks or list markers. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\[[^\]]*\]/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/^\s{0,3}(#{1,6}\s+|>\s?|[-*+]\s+|\d+[.)]\s+)/gm, '')
    .replace(/^\s*\|?[\s:|-]*-[\s:|-]*\|?\s*$/gm, ' ')
    .replace(/\|/g, ' ')
    .replace(/(\*\*|__|~~|`)/g, '')
    .replace(/(^|[\s(])[*_](\S)/g, '$1$2')
    .replace(/(\S)[*_](?=[\s).,!?:;]|$)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Cuts text to at most `max` characters, at a word if it can, with "…" when it cut. */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return (space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.–—-]+$/, '') + '…';
}

/**
 * The section of an issue headed "The idea" (the new-game template) or "Idea" (planning issues),
 * or the whole body without one.
 */
export function ideaSection(body: string): string {
  const lines = body.replace(/\r\n?/g, '\n').split('\n');
  const start = lines.findIndex((l) => /^\s{0,3}#{1,6}\s*(the\s+)?idea\s*#*\s*$/i.test(l));
  if (start < 0) return body;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^\s{0,3}#{1,6}\s/.test(l));
  return rest.slice(0, end < 0 ? undefined : end).join('\n');
}

/** The first sentence of plain text. */
export function firstSentence(text: string): string {
  const match = /^.*?[.!?](?=\s|$)/.exec(text);
  return (match ? match[0] : text).trim();
}

/** Lowercase letters and digits only, so "Bonk Royale X" and "bonk-royale-x" match. */
const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/**
 * The Coming Soon ideas from GitHub's list of issues. Keeps only open issues labeled
 * `ticket:new-game` and written by the repo owner, because anyone can open an issue on a public
 * repo and a stranger's text must never show on the site. Leaves out sub-issues, which are
 * stages of a game and not games of their own, and games already built (`built` holds their
 * names and ids), and turns the rest into short plain text.
 */
export function comingSoonFrom(issues: unknown, built: readonly string[]): ComingSoonIdea[] {
  if (!Array.isArray(issues)) return [];
  const builtNames = new Set(built.map(squash));
  const ideas: ComingSoonIdea[] = [];
  for (const issue of issues) {
    if (!isRecord(issue) || issue.pull_request !== undefined) continue;
    if (issue.state !== 'open' || issue.author_association !== 'OWNER') continue;
    // GitHub sets this only on sub-issues; on the rest it's missing or null.
    if (issue.parent_issue_url != null) continue;
    const labels = Array.isArray(issue.labels) ? issue.labels : [];
    if (!labels.some((l) => (isRecord(l) ? l.name : l) === LABEL)) continue;
    if (typeof issue.title !== 'string') continue;
    const name = clip(plainText(issue.title.replace(/^\s*game\s*:\s*/i, '')), MAX_NAME_LENGTH);
    if (!name || builtNames.has(squash(name))) continue;
    const body = typeof issue.body === 'string' ? issue.body : '';
    ideas.push({ name, idea: clip(firstSentence(plainText(ideaSection(body))), MAX_IDEA_LENGTH) });
    if (ideas.length >= MAX_IDEAS) break;
  }
  return ideas;
}

/** Asks GitHub's public API for the repo's open new-game issues. Throws if it can't. */
export function githubIssues(repo: string = DEFAULT_REPO): () => Promise<unknown> {
  return async () => {
    const url = `https://api.github.com/repos/${repo}/issues?labels=${encodeURIComponent(LABEL)}&state=open&per_page=100`;
    const res = await fetch(url, {
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'laser-lobster-games', 'x-github-api-version': '2022-11-28' },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) throw new Error(`GitHub said ${res.status}`);
    return res.json();
  };
}

/**
 * The Coming Soon shelf, kept for an hour so browsers never call GitHub and a busy page asks it
 * at most once an hour. If GitHub can't be reached the shelf is empty (the page leaves it out),
 * and it tries again after a few minutes.
 */
export class ComingSoonShelf {
  private kept: { value: ComingSoon; until: number } | null = null;
  private asking: Promise<ComingSoon> | null = null;

  private readonly fetchIssues: () => Promise<unknown>;
  private readonly built: readonly string[];
  private readonly now: () => number;

  constructor(fetchIssues: () => Promise<unknown>, built: readonly string[], now: () => number = Date.now) {
    this.fetchIssues = fetchIssues;
    this.built = built;
    this.now = now;
  }

  get(): Promise<ComingSoon> {
    if (this.kept && this.now() < this.kept.until) return Promise.resolve(this.kept.value);
    this.asking ??= this.ask().finally(() => { this.asking = null; });
    return this.asking;
  }

  private async ask(): Promise<ComingSoon> {
    let value: ComingSoon;
    let keepFor = KEEP_FOR_MS;
    try {
      value = { ideas: comingSoonFrom(await this.fetchIssues(), this.built) };
    } catch {
      value = { ideas: [] };
      keepFor = RETRY_AFTER_MS;
    }
    this.kept = { value, until: this.now() + keepFor };
    return value;
  }
}
