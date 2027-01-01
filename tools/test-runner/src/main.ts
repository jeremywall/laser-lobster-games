/**
 * What `pnpm test` runs, in the root folder and in each package. It counts every test first, then
 * runs them, so each finished test's line can say how far along the whole run is:
 *
 *   [ 812 of 3200] ✔ bonk-golf: the ball stops at the wall (12 ms)
 *
 * From the root it takes the same --filter as `pnpm -r`, as many times as needed, or --changed for
 * only the packages changed since origin/main and the ones that use them.
 */
import { availableParallelism } from 'node:os';
import { parseArgs } from 'node:util';
import { changedFilters } from './changed.ts';
import { countTests } from './count.ts';
import { findPackages, isWorkspace } from './packages.ts';
import { Report } from './report.ts';
import { pool, runFile } from './run.ts';

async function main(): Promise<boolean> {
  const { values } = parseArgs({
    options: {
      filter: { type: 'string', multiple: true, short: 'F', default: [] },
      changed: { type: 'boolean', default: false },
    },
  });
  const cwd = process.cwd();
  let filters = values.filter;
  if (values.changed) {
    if (!isWorkspace(cwd)) throw new Error('--changed only works from the root folder.');
    if (filters.length) throw new Error('Use --changed or --filter, not both.');
    const changed = changedFilters(cwd, 'origin/main');
    if (changed === 'all') {
      console.log('The root setup changed: testing everything.');
    } else if (!changed.length) {
      console.log('No package changed since origin/main: no tests to run.');
      return true;
    } else {
      console.log(`Testing what changed since origin/main, and what uses it: ${changed.join(' ')}`);
      filters = changed;
    }
  }
  const packages = await findPackages(cwd, filters);
  const files = packages.flatMap((pkg) => pkg.files.map((file) => ({ pkg, file })));
  if (!files.length) {
    console.log('No tests to run.');
    return true;
  }

  const atOnce = availableParallelism();
  // In the order they'll run, so the note at the end about a wrong count is too.
  const counts = new Map(files.map(({ file }) => [file, 0]));
  await pool(packages, atOnce, async (pkg) => {
    for (const [file, tests] of await countTests(pkg.files, pkg.dir)) counts.set(file, tests);
  });

  const report = new Report(counts, cwd, (line) => console.log(line));
  await pool(files, atOnce, ({ pkg, file }) => runFile(pkg, file, report));
  report.end();
  return report.ok;
}

try {
  if (!await main()) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
