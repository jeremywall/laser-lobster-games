/**
 * Says where the time went in a harness build: thinking and writing, tests, and so on.
 *
 *   node tools/session-times/src/main.ts [folder]
 *
 * It reads the record Claude Code keeps of each session, step by step with the time of each, and prints
 * tables in Markdown. harness.yml fetches this one file from `main` and runs it by itself, so it imports
 * nothing but Node. ENDED is when the first session stopped, in seconds, for one that was cut off.
 *
 * With TIMES_FILE set, it also writes each session's seconds by kind there, as JSON for tools/harness-log.
 *
 * The repository is public and a record holds everything Claude saw, so only totals and the
 * plain words at the start of commands (`plainName`) may be printed.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const THINKING = 'Thinking and writing';
/** The kinds of step. When two run at once, the time goes to the one listed first. */
const KINDS = ['Running tests', 'Typecheck and build', 'Pictures, measuring and other scripts', 'Git and GitHub', 'Reading and editing files', 'Everything else'] as const;
type Kind = (typeof KINDS)[number];

interface Step { kind: Kind; name: string; start: number; end: number; cutOff: boolean }
export interface Session { start: number; end: number; steps: Step[] }

/** A command without what it writes to files (heredocs) or has in quotes, so words in those don't count. */
function bare(command: string): string {
  return command.replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2(?=\n|$)/g, ' ').replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, ' ');
}

const TESTS = /\bpnpm\b[^|;&\n]*\stest\b|\bnode\b[^|;&\n]*\s--test\b|\bnode\b[^|;&\n]*\btest-runner\/src\/main\.ts/;
const CHECKS = /\bpnpm\b[^|;&\n]*\s(typecheck|build)\b|\btsc\b|\bvite build\b/;
/** In the order they're looked for: a command that does several things counts as the first. */
const COMMANDS: [RegExp, Kind][] = [
  [TESTS, 'Running tests'],
  [CHECKS, 'Typecheck and build'],
  [/(^|[|;&(\n]\s*|\btimeout \S+ |\s)(node|python3?|npx|tsx)\s|\bplaywright\b|\bchromium\b/, 'Pictures, measuring and other scripts'],
  [/(^|[|;&(\n]\s*)(git|gh)\s/, 'Git and GitHub'],
  [/^\s*(cd \S+\s*(&&|;)\s*)?(cat|sed|grep|rg|ls|head|tail|find|wc|cp|mv|mkdir|rm)\b/, 'Reading and editing files'],
];

export function kindOf(tool: string, command: string): Kind {
  if (tool !== 'Bash') return /^(Read|Edit|Write|MultiEdit|NotebookEdit|Glob|Grep)$/.test(tool) ? 'Reading and editing files' : 'Everything else';
  const text = bare(command);
  return COMMANDS.find(([pattern]) => pattern.test(text))?.[1] ?? 'Everything else';
}

/** A short name that's safe to show anyone: the words that decided its kind, and no values, quotes or long codes. */
export function plainName(tool: string, command: string): string {
  if (tool !== 'Bash') return /^\w{1,30}$/.test(tool) ? tool : 'a tool';
  const text = bare(command);
  const parts = text.replace(/\d?>{1,2}\s*(&\d|\S+)/g, ' ').split(/[|;&\n()]+/).map((part) => part.trim()).filter(Boolean);
  // The part that decided the kind. Otherwise the first that does something, after any `cd`, looking and settings.
  const pattern = COMMANDS.find(([each]) => each.test(text))?.[0];
  const first = (pattern && parts.find((part) => pattern.test(`${part} `)))
    ?? parts.find((part) => /^\w/.test(part) && !/^(cd|export|set|echo|for|while|do|ls|cat|sleep)\b|^\w+=/.test(part)) ?? parts[0] ?? '';
  const words = first.split(/\s+/).filter((word) => /^[\w./@:-]{1,60}$/.test(word) && !/[A-Za-z0-9_]{25,}|^\/|:\/\//.test(word));
  return words.slice(0, 5).join(' ') || 'a command';
}

/** Reads one session's record. Undefined if it holds no steps with a time. `now` ends a step that was cut off. */
export function readSession(record: string, now: number): Session | undefined {
  let start = Infinity;
  let last = -Infinity;
  const open = new Map<string, { kind: Kind; name: string; start: number }>();
  const steps: Step[] = [];
  for (const line of record.split('\n')) {
    let entry: { type?: string; timestamp?: string; message?: { content?: unknown } };
    try { entry = JSON.parse(line) as typeof entry; } catch { continue; } // The last line may be half written.
    const at = Date.parse(entry?.timestamp ?? '');
    if (Number.isNaN(at) || (entry.type !== 'assistant' && entry.type !== 'user')) continue;
    start = Math.min(start, at);
    last = Math.max(last, at);
    if (!Array.isArray(entry.message?.content)) continue;
    for (const block of entry.message.content as { type?: string; id?: string; name?: string; tool_use_id?: string; input?: { command?: unknown } }[]) {
      if (block.type === 'tool_use' && block.id) {
        const command = typeof block.input?.command === 'string' ? block.input.command : '';
        const tool = block.name ?? '';
        open.set(block.id, { kind: kindOf(tool, command), name: plainName(tool, command), start: at });
      } else if (block.type === 'tool_result' && block.tool_use_id) {
        const step = open.get(block.tool_use_id);
        if (step) steps.push({ ...step, end: at, cutOff: false });
        open.delete(block.tool_use_id);
      }
    }
  }
  if (start === Infinity) return undefined;
  const end = open.size ? Math.max(last, now) : last;
  for (const step of open.values()) steps.push({ ...step, end, cutOff: true });
  return { start, end, steps };
}

/** How long each kind took. Every moment counts once, and one with no step running is thinking. */
export function timeByKind({ start, end, steps }: Session): Map<string, number> {
  const times = new Map<string, number>([[THINKING, 0]]);
  const edges = [...new Set([start, end, ...steps.flatMap((step) => [step.start, step.end])])].sort((a, b) => a - b);
  for (let i = 1; i < edges.length; i++) {
    const [from, to] = [edges[i - 1]!, edges[i]!];
    const on = steps.filter((step) => step.start <= from && step.end >= to).map((step) => step.kind);
    const kind = KINDS.find((each) => on.includes(each)) ?? THINKING;
    times.set(kind, (times.get(kind) ?? 0) + to - from);
  }
  return times;
}

const clock = (ms: number): string => ms < 59_500 ? `${Math.round(ms / 1000)} s` : `${(ms / 60_000).toFixed(ms < 600_000 ? 1 : 0)} min`;

export function table(session: Session, title: string): string {
  const total = Math.max(1, session.end - session.start);
  const rows = [...timeByKind(session)].filter(([, ms]) => ms >= 500).sort((a, b) => b[1] - a[1]).map(([kind, ms]) => {
    const count = session.steps.filter((step) => step.kind === kind).length;
    return `| ${kind} | ${clock(ms)} | ${Math.round((100 * ms) / total)}% | ${count || ''} |`;
  });
  const slowest = [...session.steps].sort((a, b) => b.end - b.start - (a.end - a.start)).slice(0, 5).filter((step) => step.end - step.start >= 10_000)
    .map((step) => `- ${clock(step.end - step.start)}: \`${step.name}\`${step.cutOff ? ' (cut off)' : ''}`);
  return [
    `**${title}: ${clock(total)}**`, '',
    '| Where the time went | Time | Share | Commands |', '| --- | --- | --- | --- |', ...rows,
    ...(slowest.length ? ['', 'Slowest commands:', '', ...slowest] : []),
  ].join('\n');
}

/** Every session there's a record of, in order. */
export function findSessions(folder: string, endedFirst: number, now: number): Session[] {
  let files: string[] = [];
  try {
    // Each project has a folder, and each session a file in it.
    files = readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isDirectory()).flatMap((entry) =>
      readdirSync(path.join(folder, entry.name)).filter((file) => file.endsWith('.jsonl')).map((file) => path.join(folder, entry.name, file)));
  } catch { /* No folder, so no sessions. */ }
  return files.map((file) => readFileSync(file, 'utf8'))
    .map((record) => {
      const start = readSession(record, 0)?.start ?? Infinity;
      return readSession(record, start < endedFirst ? endedFirst : now);
    })
    .filter((session) => session !== undefined).sort((a, b) => a.start - b.start);
}

/** Each session's seconds by kind. */
export const seconds = (sessions: Session[]): Record<string, number>[] =>
  sessions.map((session) => Object.fromEntries([...timeByKind(session)].map(([kind, ms]) => [kind, Math.round(ms / 1000)])));

/** Every session's tables, or a line that says there's no record. */
export function report(sessions: Session[]): string {
  if (!sessions.length) return "Claude Code left no record of this build's sessions, so there's no time report.";
  return sessions.map((session, i) => table(session, i ? `Session ${i + 1}, finishing the job` : "Claude's session")).join('\n\n');
}

if (import.meta.main) {
  const folder = process.argv[2] ?? path.join(process.env.CLAUDE_CONFIG_DIR ?? path.join(homedir(), '.claude'), 'projects');
  const sessions = findSessions(folder, Number(process.env.ENDED || 0) * 1000, Date.now());
  console.log(report(sessions));
  if (process.env.TIMES_FILE) writeFileSync(process.env.TIMES_FILE, JSON.stringify(seconds(sessions)));
}
