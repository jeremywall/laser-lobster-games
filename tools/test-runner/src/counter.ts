/**
 * Counts the tests in the files it's given without running them: `node counter.ts <file>...`.
 * Loads each file with standIn.ts swapped in for node:test, and prints a line for each saying how
 * many tests it holds. count.ts starts it and reads those lines.
 */
import { writeSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { REPORT } from './count.ts';
import { tally } from './tally.ts';

const standIn = new URL('./standIn.ts', import.meta.url).href;

registerHooks({
  resolve(specifier, context, next) {
    // The stand-in itself needs the real one.
    if (specifier === 'node:test' && context.parentURL !== standIn) return { url: standIn, shortCircuit: true };
    return next(specifier, context);
  },
});

let current: string | undefined;
let before = 0;

function report(): void {
  if (current === undefined) return;
  writeSync(1, `\n${REPORT}${JSON.stringify({ file: current, tests: tally.tests - before })}\n`);
  current = undefined;
}

// A file that ends the process still gets its line; count.ts starts another for the files after it.
process.on('exit', report);
// Files can leave work behind that trips over tests never having run. That's not worth stopping for.
process.on('uncaughtException', () => {});
process.on('unhandledRejection', () => {});

for (const file of process.argv.slice(2)) {
  current = file;
  before = tally.tests;
  // A file that can't load fails in the real run, which is the one that reports it.
  try { await import(pathToFileURL(file).href); } catch { /* counted as far as it got */ }
  report();
}
process.exit();
