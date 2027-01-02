import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { globSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { changedFilters } from '../src/changed.ts';
import { countTests } from '../src/count.ts';

const MAIN = fileURLToPath(new URL('../src/main.ts', import.meta.url));
const REPO = fileURLToPath(new URL('../../../', import.meta.url));

/** Makes a small workspace: `files` by path, with a package.json for each folder in games/. */
function workspace(t: { after(fn: () => void): void }, files: Record<string, string>): string {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'test-runner-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (file: string, text: string): void => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  };
  write('pnpm-workspace.yaml', 'packages:\n  - games/*\n');
  write('package.json', JSON.stringify({ name: 'root', private: true, scripts: { test: 'x' } }));
  for (const [file, text] of Object.entries(files)) {
    const [folder, game] = file.split('/');
    write(`${folder}/${game}/package.json`, JSON.stringify({ name: `@x/${game}`, version: '1.0.0', type: 'module', scripts: { test: 'x' } }));
    write(file, `import { test, describe, it, before } from 'node:test';\n${text}`);
  }
  return root;
}

/** Runs the test command in `cwd`, and gives what it printed and whether it passed. */
function runTests(cwd: string, ...args: string[]): Promise<{ out: string; lines: string[]; code: number | null }> {
  // Without this Node takes the run for part of this test file, and skips it.
  const { NODE_TEST_CONTEXT: _, ...env } = process.env;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [MAIN, ...args], { cwd, env });
    let out = '';
    child.stdout.setEncoding('utf8').on('data', (text: string) => { out += text; });
    child.stderr.setEncoding('utf8').on('data', (text: string) => { out += text; });
    child.on('error', reject);
    child.on('close', (code) => resolve({ out, code, lines: out.split('\n').filter((l) => /^\[ *\d+ of \d+\]/.test(l)) }));
  });
}

/** The two numbers at the start of each line. */
const numbers = (lines: string[]): number[][] => lines.map((l) => l.match(/\d+/g)!.slice(0, 2).map(Number));

const TWO_GAMES = {
  'games/golf/test/a.test.ts': `for (const n of [1, 2, 3]) test('hole ' + n, () => {});`,
  'games/golf/test/b.test.ts': `test('the ball stops', () => {});`,
  'games/planes/test/a.test.ts': `test('it flies', () => {}); test('it lands', () => {});`,
};

test('counting sees every way to add a test, and runs none of them', async (t) => {
  const root = workspace(t, {
    'games/golf/test/a.test.ts': `
      const boom = () => { throw new Error('ran'); };
      test('plain', boom);
      for (const n of [1, 2, 3]) test('loop ' + n, boom);
      test.skip('skipped', boom);
      test('also skipped', { skip: 'why' }, boom);
      test.todo('to do');
      it('it', boom);
      before(boom);
      describe('suite', () => { it('one', boom); describe('inside', async () => { it('two', boom); }); });
      describe.skip('no suite', () => { it('never', boom); });
      describe('nor this', { skip: true }, () => { it('never', boom); });`,
    'games/golf/test/b.test.ts': `import both, { mock } from 'node:test'; both('default', () => {}); mock.fn();`,
    'games/golf/test/empty.test.ts': '',
  });
  const dir = path.join(root, 'games/golf');
  const files = ['a', 'b', 'empty'].map((f) => path.join(dir, `test/${f}.test.ts`));
  assert.deepEqual([...(await countTests(files, dir)).values()], [10, 1, 0]);
});

test('counting carries on after a file that crashes or ends the process', async (t) => {
  const root = workspace(t, {
    'games/golf/test/a.test.ts': `test('one', () => {}); throw new Error('boom');`,
    'games/golf/test/b.test.ts': `test('one', () => {}); test('two', () => {}); process.exit(1);`,
    'games/golf/test/c.test.ts': `test('one', () => {}); process.kill(process.pid, 'SIGKILL');`,
    'games/golf/test/d.test.ts': `test('one', () => {}); test('two', () => {}); test('three', () => {});`,
  });
  const dir = path.join(root, 'games/golf');
  const files = ['a', 'b', 'c', 'd'].map((f) => path.join(dir, `test/${f}.test.ts`));
  const counts = await countTests(files, dir);
  assert.deepEqual(files.map((f) => counts.get(f)), [1, 2, 0, 3]);
});

test('from the root, one count goes up by one across every package', async (t) => {
  const { lines, out, code } = await runTests(workspace(t, TWO_GAMES));
  assert.equal(code, 0, out);
  assert.deepEqual(numbers(lines), [1, 2, 3, 4, 5, 6].map((n) => [n, 6]));
  assert.ok(lines.some((l) => /^\[\d of 6\] ✔ golf: hole 2 \(\d+ ms\)$/.test(l)), out);
  assert.ok(lines.some((l) => l.includes('✔ planes: it lands')), out);
  assert.match(out, /6 tests: 6 passed, 0 failed\. Took [\d.]+ s\./);
  assert.doesNotMatch(out, /count was off|\x1b/);
});

test('a filter counts and runs only the packages it chooses', async (t) => {
  const root = workspace(t, TWO_GAMES);
  const one = await runTests(root, '--filter', '@x/planes');
  assert.deepEqual(numbers(one.lines), [[1, 2], [2, 2]], one.out);
  const not = await runTests(root, '--filter', '!@x/planes', '--filter', '!root');
  assert.equal(not.lines.length, 4, not.out);
  const none = await runTests(root, '--filter', 'nothing');
  assert.equal(none.code, 0);
  assert.match(none.out, /No tests to run/);
});

/** Puts the workspace in git, as origin/main, with "site" using "golf". */
function asMain(root: string): (...args: string[]) => void {
  const git = (...args: string[]): void => { execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: root, stdio: 'pipe' }); };
  const site = path.join(root, 'games/site/package.json');
  writeFileSync(site, JSON.stringify({ ...JSON.parse(readFileSync(site, 'utf8')), dependencies: { '@x/golf': 'workspace:*' } }));
  git('init', '-q');
  git('add', '-A');
  git('commit', '-qm', 'main');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  return git;
}
const WITH_SITE = { ...TWO_GAMES, 'games/site/test/a.test.ts': `test('it opens', () => {});` };
/** The packages that were tested. */
const tested = (lines: string[]): string[] => [...new Set(lines.map((l) => l.match(/[✔✖] (\w+):/)![1]!))].sort();

test('--changed runs what changed and what uses it, committed or not', async (t) => {
  const root = workspace(t, WITH_SITE);
  const git = asMain(root);
  const none = await runTests(root, '--changed');
  assert.equal(none.code, 0, none.out);
  assert.deepEqual(none.lines, []);
  assert.match(none.out, /No package changed/);

  // A new file git doesn't know yet.
  writeFileSync(path.join(root, 'games/planes/new.ts'), '');
  assert.deepEqual(tested((await runTests(root, '--changed')).lines), ['planes']);
  // Committed, with a change to golf that isn't.
  git('add', '-A');
  git('commit', '-qm', 'planes');
  writeFileSync(path.join(root, 'games/golf/test/b.test.ts'), `import { test } from 'node:test'; test('the ball rolls', () => { throw new Error('no'); });`);
  const both = await runTests(root, '--changed');
  assert.deepEqual(tested(both.lines), ['golf', 'planes', 'site']);
  assert.equal(both.code, 1);
});

test('--changed leaves out what only main changed, and files outside every package', async (t) => {
  const root = workspace(t, WITH_SITE);
  const git = asMain(root);
  git('checkout', '-qb', 'work');
  writeFileSync(path.join(root, 'README.md'), 'hi');
  git('add', '-A');
  git('commit', '-qm', 'docs');
  git('checkout', '-q', '--detach', 'origin/main');
  writeFileSync(path.join(root, 'games/golf/new.ts'), '');
  git('add', '-A');
  git('commit', '-qm', 'golf, on main');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  git('checkout', '-q', 'work');
  assert.match((await runTests(root, '--changed')).out, /No package changed/);
});

test('--changed tests everything when the root setup changes, and says so when it has nothing to compare with', async (t) => {
  const root = workspace(t, WITH_SITE);
  const missing = await runTests(root, '--changed');
  assert.equal(missing.code, 1);
  assert.match(missing.out, /couldn't ask git/);
  asMain(root);
  writeFileSync(path.join(root, 'tsconfig.json'), '{}');
  assert.deepEqual(tested((await runTests(root, '--changed')).lines), ['golf', 'planes', 'site']);
});

test('--changed knows a new site version or a new game from a real change to the root setup', (t) => {
  const lock = (packages: string, three = '1.0.0', root = '1'): string => `---
lockfileVersion: '9.0'

importers:

  .:
    packageManagerDependencies:
      pnpm:
        version: ${root}

packages:

  pnpm@1: {}

---
lockfileVersion: '9.0'

importers:

  .: {}

${packages}
packages:

  three@${three}: {}
`;
  const entry = (game: string, three = '1.0.0'): string => `  games/${game}:\n    dependencies:\n      three:\n        version: ${three}\n\n`;
  const root = workspace(t, WITH_SITE);
  const put = (file: string, text: string): void => writeFileSync(path.join(root, file), text);
  const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as object;
  const old = lock(entry('golf') + entry('site'));
  put('pnpm-lock.yaml', old);
  asMain(root);
  // Asked directly, as pnpm won't read a lockfile as small as these.
  const now = (): string[] | 'all' => changedFilters(root, 'origin/main');

  put('package.json', JSON.stringify({ ...manifest, version: '1.2.0' }));
  assert.deepEqual(now(), [], 'only the version');
  put('pnpm-lock.yaml', lock(entry('golf') + entry('planes') + entry('site')));
  assert.deepEqual(now(), ['...{./games/planes}'], 'a game new to the lockfile');
  put('pnpm-lock.yaml', lock(entry('golf', '1.1.0') + entry('site')));
  assert.deepEqual(now(), ['...{./games/golf}'], 'what one game asks for');

  put('pnpm-lock.yaml', lock(entry('golf') + entry('site'), '1.1.0'));
  assert.equal(now(), 'all', 'a version that is installed');
  put('pnpm-lock.yaml', lock(entry('golf') + entry('site'), '1.0.0', '2'));
  assert.equal(now(), 'all', 'what the root folder asks for');
  put('pnpm-lock.yaml', old);
  put('package.json', JSON.stringify({ ...manifest, version: '1.2.0', type: 'module' }));
  assert.equal(now(), 'all', 'anything else in the root package.json');
});

test('in a package folder, it counts just that package', async (t) => {
  const { lines, code, out } = await runTests(path.join(workspace(t, TWO_GAMES), 'games/golf'));
  assert.equal(code, 0, out);
  assert.deepEqual(numbers(lines), [[1, 4], [2, 4], [3, 4], [4, 4]]);
});

test('a failing test is marked, listed in full at the end, and fails the run', async (t) => {
  const { lines, code, out } = await runTests(workspace(t, {
    'games/golf/test/a.test.ts': `test('good', () => {});\ntest('bad', () => { throw new Error('the ball sank'); });\ntest('later', () => {});`,
  }));
  assert.equal(code, 1);
  assert.match(lines[1]!, /^\[2 of 3\] ✖ golf: bad \(\d+ ms\)$/);
  assert.deepEqual(numbers(lines).at(-1), [3, 3], 'the tests after it still run');
  const end = out.slice(out.indexOf('Failures:'));
  assert.match(end, /1\) golf: bad\n +games.golf.test.a\.test\.ts:3\n\n +Error: the ball sank\n +at /);
  assert.match(end, /3 tests: 2 passed, 1 failed\./);
  assert.doesNotMatch(out, /count was off/);
});

test('skipped and to-do tests are counted and pass', async (t) => {
  const { lines, code, out } = await runTests(workspace(t, {
    'games/golf/test/a.test.ts': `test('no wind', { skip: 'not today' }, () => {}); test.skip('rain', () => {}); test.todo('snow', () => { throw new Error('x'); }); test('sun', () => {});`,
  }));
  assert.equal(code, 0, out);
  assert.deepEqual(lines, [
    '[1 of 4] - golf: no wind (skipped: not today)',
    '[2 of 4] - golf: rain (skipped)',
    '[3 of 4] - golf: snow (to do)',
    lines[3],
  ]);
  assert.match(out, /4 tests: 1 passed, 0 failed, 2 skipped, 1 to do\./);
});

test('a file that crashes before its tests run fails the run', async (t) => {
  const { lines, code, out } = await runTests(workspace(t, {
    'games/golf/test/a.test.ts': `import './gone.ts';\ntest('never', () => {});`,
    'games/golf/test/b.test.ts': `test('fine', () => {});`,
    'games/golf/test/c.test.ts': `test('one', () => {}); test('two', () => {}); process.exit(3);`,
  }));
  assert.equal(code, 1);
  assert.equal(lines.length, 1, out);
  const end = out.slice(out.indexOf('Failures:'));
  assert.match(end, /golf: test.a\.test\.ts stopped with an error/);
  assert.match(end, /Cannot find module .*gone\.ts/, 'with what it printed');
  assert.match(end, /ended with exit code 3/);
  assert.match(end, /1 test: 1 passed, 0 failed, 2 other failures\./);
  assert.match(end, /c\.test\.ts: 2 counted, 0 ran \(it stopped with an error\)/);
});

test('a suite that throws fails the run', async (t) => {
  const { code, out } = await runTests(workspace(t, {
    'games/golf/test/a.test.ts': `describe('course', () => { it('one', () => {}); throw new Error('no grass'); });`,
  }));
  assert.equal(code, 1, out);
  assert.match(out.slice(out.indexOf('Failures:')), /golf: course\n[^]*no grass/);
});

test('a wrong count is explained at the end and passes', async (t) => {
  const { code, out } = await runTests(workspace(t, {
    'games/golf/test/a.test.ts': `test('outer', async (t) => { await t.test('inner', () => {}); });`,
    'games/golf/test/b.test.ts': `test('fine', () => {});`,
  }));
  assert.equal(code, 0, out);
  assert.match(out, /golf: outer › inner/);
  assert.match(out, /The count was off: 2 tests counted at the start, 3 ran\. A wrong count doesn't fail the run\.\n +games.golf.test.a\.test\.ts: 1 counted, 2 ran\n$/);
});

test('what a test prints is passed on, with its package', async (t) => {
  const { out } = await runTests(workspace(t, { 'games/golf/test/a.test.ts': `test('a', () => console.log('hello\\nthere'));` }));
  assert.match(out, /golf \| hello\n +golf \| there\n/);
});

test('every package here is tested with this command', () => {
  const files = globSync('{apps,games,packages,tools}/*/package.json', { cwd: REPO });
  assert.ok(files.length > 30);
  for (const file of files) {
    const { scripts } = JSON.parse(readFileSync(path.join(REPO, file), 'utf8')) as { scripts?: Record<string, string> };
    const own = path.dirname(file) === path.join('tools', 'test-runner');
    assert.equal(scripts?.test, own ? 'node src/main.ts' : 'node ../../tools/test-runner/src/main.ts', file);
  }
});
