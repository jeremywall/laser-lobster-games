import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { findSessions, kindOf, plainName, readSession, report, seconds, timeByKind } from '../src/main.ts';

const T0 = Date.parse('2027-01-02T00:00:00Z');
const at = (seconds: number): string => new Date(T0 + seconds * 1000).toISOString();
const said = (s: number, text = 'hi'): object => ({ type: 'assistant', timestamp: at(s), message: { content: [{ type: 'text', text }] } });
const ran = (s: number, id: string, command: string): object => ({ type: 'assistant', timestamp: at(s), message: { content: [{ type: 'tool_use', id, name: 'Bash', input: { command } }] } });
const done = (s: number, id: string): object => ({ type: 'user', timestamp: at(s), message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'secret output' }] } });
const record = (...entries: object[]): string => entries.map((entry) => JSON.stringify(entry)).join('\n');

test('commands are sorted by what they do', () => {
  const tests = ['pnpm test --changed', 'cd games/x && node --test test/a.test.ts', 'pnpm typecheck && pnpm test --changed 2>&1 | tail -5', 'pnpm -r --filter x test', 'pnpm --filter "@x/y" test'];
  for (const command of tests) assert.equal(kindOf('Bash', command), 'Running tests', command);
  for (const command of ['pnpm typecheck', 'pnpm build 2>&1 | tail']) assert.equal(kindOf('Bash', command), 'Typecheck and build', command);
  for (const command of ['node shot.cjs', 'timeout 60 node /tmp/perf.cjs low']) assert.equal(kindOf('Bash', command), 'Pictures, measuring and other scripts', command);
  for (const command of ['git push -u origin x', 'cd a && git status']) assert.equal(kindOf('Bash', command), 'Git and GitHub', command);
  for (const command of ['cat test/a.test.ts', 'grep -rn "pnpm test" docs', "cat > a.md <<'E'\nRun pnpm test\nE"]) assert.equal(kindOf('Bash', command), 'Reading and editing files', command);
  assert.equal(kindOf('Edit', ''), 'Reading and editing files');
});

test('names show only plain words, never values, quotes or long codes', () => {
  assert.equal(plainName('Bash', 'cd games/x && pnpm test --changed 2>&1 | tail -5'), 'pnpm test --changed');
  assert.equal(plainName('Bash', 'cd x; S=/tmp/y; export A=b\nnode shot.cjs > /tmp/out'), 'node shot.cjs');
  assert.equal(plainName('Bash', 'pnpm typecheck && pnpm test --changed'), 'pnpm test --changed');
  assert.equal(plainName('Bash', 'ls src test; cat a.ts; node shot.cjs low'), 'node shot.cjs low');
  assert.equal(plainName('Bash', 'cat tools/test-runner/src/main.ts; git status'), 'git status');
  const secret = plainName('Bash', `curl -H "Authorization: Bearer abc" TOKEN=hunter2 ghp_${'a'.repeat(36)} https://user:pass@example.com/x /root/.ssh/id`);
  assert.equal(secret, 'curl -H');
  assert.equal(plainName('Bash', 'echo `id` | $(x)'), 'x');
});

test('every moment counts once, and the gaps are thinking', () => {
  const session = readSession(record(
    { type: 'user', timestamp: at(0), message: { content: 'the prompt' } },
    said(10), ran(20, 'a', 'pnpm test --changed'), ran(20, 'b', 'git status'), done(30, 'b'), done(80, 'a'),
    ran(100, 'c', 'pnpm build'), done(105, 'c'), said(120),
  ), T0)!;
  const times = Object.fromEntries([...timeByKind(session)].map(([kind, ms]) => [kind, ms / 1000]));
  assert.deepEqual(times, { 'Thinking and writing': 55, 'Running tests': 60, 'Typecheck and build': 5 });
});

test('a session that was cut off counts the command it was on, up to when it stopped', () => {
  const text = `${record(said(0), ran(10, 'a', 'pnpm test --changed'))}\n{"type":"assis`;
  const session = readSession(text, T0 + 100_000)!;
  assert.equal(timeByKind(session).get('Running tests'), 90_000);
  assert.equal(session.steps[0]!.cutOff, true);
});

test('each session gets a table in order, with nothing it saw in it, and no record is no error', (t) => {
  const folder = mkdtempSync(path.join(tmpdir(), 'session-times-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  assert.match(report(findSessions(folder, 0, T0)), /no record/);
  assert.match(report(findSessions(path.join(folder, 'nowhere'), 0, T0)), /no record/);
  mkdirSync(path.join(folder, 'project'));
  writeFileSync(path.join(folder, 'project/b.jsonl'), record(said(0), ran(60, 'a', 'pnpm test --changed')));
  writeFileSync(path.join(folder, 'project/a.jsonl'), record(said(400), ran(410, 'a', 'node --test x.test.ts'), done(470, 'a')));
  const sessions = findSessions(folder, T0 + 360_000, T0 + 999_000);
  const out = report(sessions);
  assert.deepEqual(seconds(sessions).map((each) => each['Running tests']), [300, 60]);
  assert.match(out, /Claude's session: 6\.0 min[\s\S]*\| Running tests \| 5\.0 min \| 83% \| 1 \|[\s\S]*5\.0 min: `pnpm test --changed` \(cut off\)[\s\S]*Session 2, finishing the job: 1\.2 min/);
  assert.doesNotMatch(out, /secret output/);
});
