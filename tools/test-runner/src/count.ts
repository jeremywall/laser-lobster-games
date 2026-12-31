import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/** Starts each of the counter's own lines, to tell them from anything the test files print. */
export const REPORT = '#test-count ';

const COUNTER = fileURLToPath(new URL('./counter.ts', import.meta.url));

/** Runs the counter once and adds what it reports to `counts`. */
function runCounter(files: string[], cwd: string, counts: Map<string, number>): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [COUNTER, ...files], { cwd, stdio: ['ignore', 'pipe', 'ignore'] });
    let out = '';
    child.stdout.setEncoding('utf8').on('data', (text: string) => { out += text; });
    child.on('error', reject);
    child.on('close', () => {
      for (const line of out.split('\n')) {
        if (!line.startsWith(REPORT)) continue;
        const { file, tests } = JSON.parse(line.slice(REPORT.length)) as { file: string; tests: number };
        counts.set(file, tests);
      }
      resolve();
    });
  });
}

/**
 * How many tests each of a package's files holds, without running them. It can't see tests a file
 * adds while it runs, such as with t.test(), so the count is a very good guess, not a promise.
 */
export async function countTests(files: string[], cwd: string): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  let left = files;
  while (left.length) {
    await runCounter(left, cwd, counts);
    // Only files after one that ended the process are still missing. If the counter died without
    // saying anything, skip the file it died on.
    if (left.every((f) => !counts.has(f))) counts.set(left[0]!, 0);
    left = left.filter((f) => !counts.has(f));
  }
  return counts;
}
