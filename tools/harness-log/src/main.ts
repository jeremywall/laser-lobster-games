/**
 * Adds a harness build to the log that docs/harness-dashboard.html draws.
 *
 *   RUN=<run id> NUMBER=<issue> TIMES=<json> node tools/harness-log/src/main.ts
 *
 * The log is builds.jsonl on the harness-data branch, which holds nothing else, so it never
 * touches main. harness.yml runs this after each build. Needs `gh`, and git allowed to push.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { add, describe, resultOf, type Build, type ChangedFile, type Job, type Pull } from './build.ts';

const BRANCH = 'harness-data';
const FILE = 'builds.jsonl';

/** Changes the log and pushes it. If another build pushed first, it starts again from what that one left. */
export function save(repo: string, change: (log: string) => string, message: string): void {
  const folder = mkdtempSync(path.join(tmpdir(), 'harness-log-'));
  const git = (...args: string[]): string => execFileSync('git', args, { cwd: folder, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const root = (...args: string[]): string => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    root('worktree', 'add', '--detach', '--no-checkout', folder);
    for (let tries = 1; ; tries++) {
      const there = root('ls-remote', '--heads', 'origin', BRANCH).trim() !== '';
      if (there) {
        // Fetching and pushing are done from the checkout itself, as that's where its access to GitHub is set up.
        root('fetch', '--depth=1', 'origin', BRANCH);
        git('checkout', '-f', '--detach', root('rev-parse', 'FETCH_HEAD').trim());
      } else {
        git('checkout', '--orphan', `${BRANCH}-${process.pid}-${tries}`);
        git('rm', '-rfq', '--cached', '--ignore-unmatch', '.');
      }
      const file = path.join(folder, FILE);
      const before = there && existsSync(file) ? readFileSync(file, 'utf8') : '';
      const after = change(before);
      if (after === before) return;
      writeFileSync(file, after);
      git('add', FILE);
      git('commit', '-q', '-m', message);
      try {
        root('push', 'origin', `${git('rev-parse', 'HEAD').trim()}:refs/heads/${BRANCH}`);
        return;
      } catch (error) {
        if (tries === 5) throw error;
      }
    }
  } finally {
    root('worktree', 'remove', '--force', folder);
    rmSync(folder, { recursive: true, force: true });
  }
}

function get<T>(route: string): T {
  return JSON.parse(execFileSync('gh', ['api', `repos/${process.env.GH_REPO}/${route}`], { encoding: 'utf8', maxBuffer: 1e8 })) as T;
}

/** Everything about one build. `issue` is the one it was for. */
export function look(run: number, issue: number, times?: string): Build {
  const { jobs } = get<{ jobs: Job[] }>(`actions/runs/${run}/jobs`);
  const job = jobs.find(({ name }) => name === 'work');
  if (!job) throw new Error(`Run ${run} has no work job.`);
  const owner = process.env.GH_REPO!.split('/')[0];
  const pulls = get<Pull[]>(`pulls?state=all&head=${owner}:harness/issue-${issue}&per_page=100`);
  // An issue that was built twice has a pull request for each, so only one that was open during this build counts.
  const end = job.completed_at ?? new Date().toISOString();
  const pull = pulls.sort((a, b) => b.number - a.number).find((each) => each.created_at <= end && (!each.merged_at || each.merged_at >= job.started_at));
  const files: ChangedFile[] = [];
  let checks: Job | undefined;
  if (pull) {
    for (let page = 1; page <= 30; page++) {
      const more = get<ChangedFile[]>(`pulls/${pull.number}/files?per_page=100&page=${page}`);
      files.push(...more);
      if (more.length < 100) break;
    }
    const { workflow_runs: runs } = get<{ workflow_runs: { id: number; conclusion: string | null }[] }>(`actions/workflows/checks.yml/runs?head_sha=${pull.head.sha}`);
    const last = runs.find(({ conclusion }) => conclusion === 'success') ?? runs[0];
    if (last) checks = get<{ jobs: Job[] }>(`actions/runs/${last.id}/jobs`).jobs.find(({ name }) => name === 'checks');
  }
  return describe({ run, job, issue: get(`issues/${issue}`), pull, files, checks, times });
}

if (import.meta.main) {
  const build = look(Number(process.env.RUN), Number(process.env.NUMBER), process.env.TIMES);
  save(process.cwd(), (log) => {
    // A pull request that was still open when its build was logged may have been merged since.
    const open = log.split('\n').filter((line) => line.includes('"result":"open"')).map((line) => JSON.parse(line) as Build);
    const now = open.filter(({ pr }) => pr).slice(-10).map((each) => ({ ...each, result: resultOf(get<Pull>(`pulls/${each.pr}`)) }));
    return add(log, [...now, build]);
  }, `Build of #${build.issue}`);
  console.log(JSON.stringify(build, null, 2));
}
