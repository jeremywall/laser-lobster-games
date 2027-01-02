import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { add, describe, readTimes, whatChanged, type Build, type Job } from '../src/build.ts';
import { save } from '../src/main.ts';

const step = (name: string, conclusion: string, from: string, to: string): NonNullable<Job['steps']>[number] =>
  ({ name, conclusion, started_at: `2027-01-02T${from}Z`, completed_at: `2027-01-02T${to}Z` });
const job: Job = {
  name: 'work', started_at: '2027-01-02T04:37:50Z', completed_at: null,
  steps: [
    step('Run Claude', 'failure', '04:38:00', '06:08:00'), step('Finish the job', 'success', '06:08:00', '06:29:00'),
    step('Wait for the pull request to merge', 'success', '06:29:10', '06:35:10'), step('Sort out a conflict with main', 'skipped', '06:35:10', '06:35:10'),
  ],
};

test('the games a pull request touched are its folders in games/, and the rest is named by part', () => {
  const changed = whatChanged([
    { filename: 'games/bonk-royale/src/a.ts', changes: 10 }, { filename: 'games/bonk-royale/DESIGN.md', changes: 5 }, { filename: 'games/bonk-royale-z/src/a.ts', changes: 2 },
    { filename: 'apps/web/src/x.ts', changes: 1 }, { filename: 'docs/HARNESS.md', changes: 1 }, { filename: 'package.json', changes: 1 }, { filename: 'pnpm-lock.yaml', changes: 900 },
  ]);
  assert.deepEqual(changed, { games: { 'bonk-royale': 15, 'bonk-royale-z': 2 }, parts: ['harness', 'other', 'site'], lines: 20 });
});

test('a build that ran out of time and was finished by a second session', () => {
  const build = describe({
    run: 1, job, files: [], times: '[{"Running tests":61.2}]',
    issue: { number: 595, title: 'Neon', labels: [{ name: 'ticket:feature' }, { name: 'game:bonk-royale-z' }] },
    pull: { number: 610, state: 'closed', merged_at: '2027-01-02T06:35:00Z', created_at: '2027-01-02T06:27:56Z', head: { sha: 'a' } },
    checks: { name: 'checks', started_at: '2027-01-02T06:28:00Z', completed_at: '2027-01-02T06:34:00Z', steps: [step('Run pnpm test --changed', 'success', '06:28:30', '06:33:30')] },
  });
  assert.deepEqual(
    [build.claude, build.cutOff, build.finish, build.conflict, build.waiting, build.result, build.type, build.end],
    [5400, true, 1260, 0, 360, 'merged', 'feature', '2027-01-02T06:35:10Z'],
  );
  assert.deepEqual([build.checks, build.times, build.gameLabels], [{ total: 360, tests: 300 }, [{ 'Running tests': 61 }], ['bonk-royale-z']]);
  assert.equal(describe({ run: 2, job, files: [] }).result, 'none');
});

test('times that are not plain names and numbers are dropped', () => {
  assert.deepEqual(readTimes('[{"Running tests":5,"<b>x</b>":1,"Typecheck and build":"9"}]'), [{ 'Running tests': 5 }]);
  for (const bad of [undefined, '', 'null', '{}', '[]', 'nonsense']) assert.equal(readTimes(bad), null);
});

test('a build logged twice has one line, and lines are in order', () => {
  const build = (run: number, start: string, title = ''): Build => ({ ...describe({ run, job, files: [] }), start, title });
  const log = add(add('', [build(2, '2027-01-02')]), [build(1, '2027-01-01'), build(2, '2027-01-02', 'again')]);
  assert.deepEqual(log.trim().split('\n').map((line) => (JSON.parse(line) as Build).title), ['', 'again']);
});

test('the log goes on a branch of its own, and two builds that save at once both get in', (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'harness-log-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (folder: string, ...args: string[]): string => execFileSync('git', ['-C', path.join(root, folder), ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  git('', 'init', '-q', '--bare', '-b', 'main', 'origin');
  for (const name of ['a', 'b']) {
    git('', 'clone', '-q', path.join(root, 'origin'), name);
    for (const [key, value] of [['user.name', 'Test'], ['user.email', 'test@example.com'], ['commit.gpgsign', 'false']]) git(name, 'config', key!, value!);
  }
  writeFileSync(path.join(root, 'a/readme'), 'hi');
  git('a', 'add', '.'); git('a', 'commit', '-q', '-m', 'first'); git('a', 'push', '-q', 'origin', 'HEAD:main');
  git('b', 'pull', '-q', 'origin', 'main');
  save(path.join(root, 'a'), (log) => `${log}one\n`, 'one');
  let raced = false;
  save(path.join(root, 'a'), (log) => {
    if (!raced) { raced = true; save(path.join(root, 'b'), (other) => `${other}two\n`, 'two'); }
    return `${log}three\n`;
  }, 'three');
  assert.equal(git('origin', 'show', 'harness-data:builds.jsonl'), 'one\ntwo\nthree\n');
  assert.equal(git('origin', 'ls-tree', '--name-only', 'harness-data').trim(), 'builds.jsonl');
  assert.equal(git('origin', 'log', '--format=%s', 'main').trim(), 'first');
});
