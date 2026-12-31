/**
 * What `pnpm test` runs, in the root folder and in each package. It counts every test first, then
 * runs them, so each finished test's line can say how far along the whole run is:
 *
 *   [ 812 of 3200] ✔ bonk-golf: the ball stops at the wall (12 ms)
 *
 * From the root it takes the same --filter as `pnpm -r`, as many times as needed.
 */
import { availableParallelism } from 'node:os';
import { parseArgs } from 'node:util';
import { countTests } from './count.ts';
import { findPackages } from './packages.ts';
import { Report } from './report.ts';
import { pool, runFile } from './run.ts';

async function main(): Promise<boolean> {
  const { values } = parseArgs({ options: { filter: { type: 'string', multiple: true, short: 'F', default: [] } } });
  const cwd = process.cwd();
  const packages = await findPackages(cwd, values.filter);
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
