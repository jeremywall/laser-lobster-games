/** What the log says about one harness build, worked out from what GitHub says. No network here. */

/** One line of builds.jsonl. All lengths are in seconds. docs/harness-dashboard.html reads these. */
export interface Build {
  run: number;
  issue: number | null;
  title: string;
  /** The issue's `ticket:` label without the prefix, such as `bug`. */
  type: string | null;
  start: string;
  end: string;
  /** `none` is a build that made no pull request. */
  result: 'merged' | 'open' | 'closed' | 'none';
  pr: number | null;
  /** Each game whose folder the pull request changed, by folder, with the lines changed there. */
  games: Record<string, number>;
  /** The games the issue's `game:` labels name. */
  gameLabels: string[];
  /** What else the pull request changed: site, server, shared, tools, harness, docs, other. */
  parts: string[];
  lines: number;
  claude: number;
  /** The first session didn't end by itself: it ran out of time or turns, or broke. */
  cutOff: boolean;
  /** The session that finishes the job. 0 if none was needed. */
  finish: number;
  conflict: number;
  /** Waiting for the pull request's checks and merge. */
  waiting: number;
  /** The last checks on the pull request, and the test step alone. */
  checks: { total: number; tests: number } | null;
  /** Where each of Claude's sessions spent its time, by kind, from tools/session-times. */
  times: Record<string, number>[] | null;
}

export interface Step { name: string; conclusion: string | null; started_at: string | null; completed_at: string | null }
export interface Job { name: string; started_at: string; completed_at: string | null; steps?: Step[] }
export interface Pull { number: number; state: string; merged_at: string | null; created_at: string; head: { sha: string } }
export interface ChangedFile { filename: string; changes: number }

const seconds = (from: string | null, to: string | null): number => from && to ? Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 1000)) : 0;
const lengthOf = (step?: Step): number => step && step.conclusion !== 'skipped' ? seconds(step.started_at, step.completed_at) : 0;

const PARTS: [RegExp, string][] = [
  [/^apps\/web\//, 'site'], [/^apps\/server\//, 'server'], [/^packages\//, 'shared'], [/^tools\//, 'tools'],
  [/^\.github\/|^docs\/(HARNESS|harness)/, 'harness'], [/^docs\/|^[^/]+\.md$/, 'docs'],
];

/** Which games and which other parts of the repository the files are in. */
export function whatChanged(files: ChangedFile[]): Pick<Build, 'games' | 'parts' | 'lines'> {
  const games: Record<string, number> = {};
  const parts = new Set<string>();
  let lines = 0;
  for (const { filename, changes } of files) {
    const game = /^games\/([^/]+)\//.exec(filename)?.[1];
    if (game) games[game] = (games[game] ?? 0) + changes;
    else parts.add(PARTS.find(([pattern]) => pattern.test(filename))?.[1] ?? 'other');
    if (filename !== 'pnpm-lock.yaml') lines += changes;
  }
  return { games, parts: [...parts].sort(), lines };
}

export const resultOf = (pull: Pull | undefined): Build['result'] =>
  !pull ? 'none' : pull.merged_at ? 'merged' : pull.state === 'open' ? 'open' : 'closed';

/** The `checks` job's length and its test step's. */
export function checksOf(job: Job | undefined): Build['checks'] {
  if (!job?.completed_at) return null;
  return { total: seconds(job.started_at, job.completed_at), tests: lengthOf(job.steps?.find((step) => /test/i.test(step.name))) };
}

/** Takes only numbers under short plain names: this comes from the machine Claude worked on. */
export function readTimes(text: string | undefined): Build['times'] {
  let sessions: unknown;
  try { sessions = JSON.parse(text || 'null'); } catch { return null; }
  if (!Array.isArray(sessions)) return null;
  const clean = sessions.slice(0, 5).map((session) => Object.fromEntries(Object.entries(session ?? {})
    .filter((entry): entry is [string, number] => /^[A-Za-z ,]{1,50}$/.test(entry[0]) && Number.isFinite(entry[1]))
    .slice(0, 10).map(([kind, time]) => [kind, Math.max(0, Math.round(time))])));
  return clean.length ? clean : null;
}

export function describe(from: {
  run: number; job: Job; issue?: { number: number; title: string; labels: { name: string }[] };
  pull?: Pull; files: ChangedFile[]; checks?: Job; times?: string;
}): Build {
  const { run, job, issue, pull, files, checks, times } = from;
  const step = (name: string): Step | undefined => job.steps?.find((each) => each.name === name);
  const labels = issue?.labels.map(({ name }) => name) ?? [];
  const last = job.steps?.map((each) => each.completed_at).filter((at) => at !== null).sort().at(-1);
  const claude = step('Run Claude');
  return {
    run,
    issue: issue?.number ?? null,
    title: issue?.title ?? '',
    type: labels.find((name) => name.startsWith('ticket:'))?.slice(7) ?? null,
    start: job.started_at,
    end: job.completed_at ?? last ?? job.started_at,
    result: resultOf(pull),
    pr: pull?.number ?? null,
    ...whatChanged(files),
    gameLabels: labels.filter((name) => name.startsWith('game:')).map((name) => name.slice(5)),
    claude: lengthOf(claude),
    cutOff: claude?.conclusion === 'failure',
    finish: lengthOf(step('Finish the job')),
    conflict: lengthOf(step('Sort out a conflict with main')),
    waiting: lengthOf(step('Wait for the pull request to merge')) + lengthOf(step('Wait again after a conflict')),
    checks: checksOf(checks),
    times: readTimes(times),
  };
}

/** The log with this build in it, in order of start. A build that's already there is replaced. */
export function add(log: string, builds: Build[]): string {
  const all = new Map(log.split('\n').filter(Boolean).map((line) => JSON.parse(line) as Build).map((build) => [build.run, build]));
  for (const build of builds) all.set(build.run, build);
  return [...all.values()].sort((a, b) => a.start.localeCompare(b.start)).map((build) => `${JSON.stringify(build)}\n`).join('');
}
