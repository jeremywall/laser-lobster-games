import { run } from 'node:test';
import type { Package } from './packages.ts';
import type { Finished, Report } from './report.ts';

/** The most of what a file printed to repeat under its failure. */
const OUTPUT_KEPT = 20_000;

/** Does `job` for every item, up to `atOnce` side by side, starting them in order. */
export async function pool<T>(items: T[], atOnce: number, job: (item: T) => Promise<void>): Promise<void> {
  const waiting = items.values();
  const worker = async (): Promise<void> => { for (const item of waiting) await job(item); };
  await Promise.all(Array.from({ length: atOnce }, worker));
}

/** Runs one test file in its own process, the way `node --test` does, and reports what happens. */
export async function runFile(pkg: Package, file: string, report: Report): Promise<void> {
  let printed = '';
  // Whether a failure in this file has been reported.
  let failed = false;

  const finished = (passed: boolean, test: Finished): void => {
    const { type, error } = test.details;
    // Under the file's own name, Node reports the file: that it crashed, or that it has no tests.
    if (test.name === file) {
      if (!passed) { failed = true; report.fileFailure(pkg, file, error, printed); }
      return;
    }
    if (type !== 'suite') {
      if (!passed && !test.todo) failed = true;
      return report.test(pkg, file, passed, test);
    }
    // A suite fails when a test in it does, which has been reported already.
    const reason = (error as { failureType?: string } | undefined)?.failureType;
    if (passed || test.todo || reason === 'subtestsFailed') return;
    failed = true;
    report.otherFailure(pkg, file, test);
  };
  const output = ({ message }: { message: string }): void => {
    printed = (printed + message).slice(-OUTPUT_KEPT);
    report.output(pkg, message);
  };

  const events = run({ files: [file], cwd: pkg.dir, concurrency: 1 });
  events.on('test:pass', (test) => finished(true, test as Finished));
  events.on('test:fail', (test) => finished(false, test as Finished));
  events.on('test:stdout', output);
  events.on('test:stderr', output);
  // Notes with no file are Node's totals for this one file.
  events.on('test:diagnostic', (note) => { if (note.file) report.output(pkg, note.message); });
  let passed = false;
  events.on('test:summary', (summary) => { if (!summary.file) passed = summary.success; });
  await new Promise<void>((resolve, reject) => { events.on('end', resolve).on('error', reject).resume(); });
  // Never let a run pass that Node says failed, even for a reason not handled above.
  if (!passed && !failed) report.fileFailure(pkg, file, new Error('Node says this file failed, but not why.'), printed);
}
