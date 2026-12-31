import path from 'node:path';
import { inspect, styleText } from 'node:util';
import type { Package } from './packages.ts';

/** The parts of a finished test that Node's runner reports and this uses. */
export interface Finished {
  name: string;
  classname?: string;
  file?: string;
  line?: number;
  skip?: string | boolean;
  todo?: string | boolean;
  details: { duration_ms: number; type?: string; error?: Error };
}

interface Failure {
  title: string;
  where: string;
  details: string;
}

const time = (ms: number): string => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);

function duration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return ms < 60_000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}

const plural = (n: number, thing: string): string => `${n} ${thing}${n === 1 ? '' : 's'}`;
const indent = (text: string): string => text.trimEnd().replace(/^(?=.)/gm, '   ');
const isReason = (reason: string | boolean): reason is string => typeof reason === 'string' && reason !== '';

/** Prints a line for each finished test, with how far along the whole run is, and the summary at the end. */
export class Report {
  private done = 0;
  private skipped = 0;
  private todo = 0;
  private failedTests = 0;
  private readonly failures: Failure[] = [];
  private readonly ranIn = new Map<string, number>();
  private readonly crashed = new Set<string>();
  private readonly total: number;
  private readonly started = performance.now();
  private readonly counts: Map<string, number>;
  private readonly root: string;
  private readonly print: (line: string) => void;

  /** `counts` is how many tests each file should have. Paths are shown from `root`. */
  constructor(counts: Map<string, number>, root: string, print: (line: string) => void) {
    this.counts = counts;
    this.root = root;
    this.print = print;
    this.total = [...counts.values()].reduce((sum, n) => sum + n, 0);
  }

  get ok(): boolean { return this.failures.length === 0; }

  /** A test finished. `file` is the test file it's from. */
  test(pkg: Package, file: string, passed: boolean, test: Finished): void {
    this.done++;
    this.ranIn.set(file, (this.ranIn.get(file) ?? 0) + 1);
    const title = this.title(pkg, test);
    const took = time(test.details.duration_ms);
    if (test.skip) {
      this.skipped++;
      return this.line('-', `${title} (skipped${isReason(test.skip) ? `: ${test.skip}` : ''})`, 'gray');
    }
    if (test.todo) {
      // Node doesn't fail a run over a test marked to do, whether it passes or not.
      this.todo++;
      return this.line('-', `${title} (to do${isReason(test.todo) ? `: ${test.todo}` : ''})`, 'gray');
    }
    if (passed) return this.line('✔', `${title} (${took})`);
    this.failedTests++;
    this.line('✖', `${title} (${took})`, 'red');
    this.keep(title, file, test);
  }

  /** Something other than a test failed, such as a suite's setup. It has no number, since it was never counted. */
  otherFailure(pkg: Package, file: string, failed: Finished): void {
    const title = this.title(pkg, failed);
    this.unnumbered('✖', title, 'red');
    this.keep(title, file, failed);
  }

  /** A test file ended with an error of its own. `output` is what it printed. */
  fileFailure(pkg: Package, file: string, error: Error | undefined, output: string): void {
    this.crashed.add(file);
    const title = `${pkg.name}: ${path.relative(pkg.dir, file)} stopped with an error`;
    this.unnumbered('✖', title, 'red');
    this.failures.push({ title, where: this.shown(file), details: [describeError(error), output.trim()].filter(Boolean).join('\n\n') });
  }

  /** Something a test file printed, or a note from Node about one of its tests. */
  output(pkg: Package, text: string): void {
    for (const line of text.trimEnd().split('\n')) {
      if (line.trim()) this.unnumbered(' ', `${pkg.name} | ${line}`, 'gray');
    }
  }

  /** Lists every failure in full, then the totals, then where the count was off, if it was. */
  end(): void {
    if (this.failures.length) this.print(`\n${styleText('red', 'Failures:', { stream: process.stdout })}`);
    for (const [i, { title, where, details }] of this.failures.entries()) {
      this.print(`\n${i + 1}) ${title}\n${indent(where)}\n\n${indent(details)}`);
    }
    const others = this.failures.length - this.failedTests;
    const parts = [
      `${this.done - this.failedTests - this.skipped - this.todo} passed`,
      `${this.failedTests} failed`,
      this.skipped && `${this.skipped} skipped`,
      this.todo && `${this.todo} to do`,
      others && plural(others, 'other failure'),
    ].filter(Boolean);
    this.print(`\n${plural(this.done, 'test')}: ${parts.join(', ')}. Took ${duration(performance.now() - this.started)}.`);
    this.explainCount();
  }

  private explainCount(): void {
    const off = [...this.counts].filter(([file, counted]) => counted !== (this.ranIn.get(file) ?? 0));
    if (!off.length) return;
    this.print(`\nThe count was off: ${plural(this.total, 'test')} counted at the start, ${this.done} ran. A wrong count doesn't fail the run.`);
    for (const [file, counted] of off) {
      const why = this.crashed.has(file) ? ' (it stopped with an error)' : '';
      this.print(`   ${this.shown(file)}: ${counted} counted, ${this.ranIn.get(file) ?? 0} ran${why}`);
    }
  }

  private title(pkg: Package, { name, classname }: Finished): string {
    return `${pkg.name}: ${classname ? `${classname} › ` : ''}${name}`.replace(/\s*\n\s*/g, ' ');
  }

  private shown(file: string): string { return path.relative(this.root, file); }

  private keep(title: string, file: string, { file: where = file, line, details }: Finished): void {
    this.failures.push({ title, where: this.shown(where) + (line ? `:${line}` : ''), details: describeError(details.error) });
  }

  private line(mark: string, text: string, color?: 'red' | 'gray'): void {
    const total = String(this.total);
    this.show(`[${String(this.done).padStart(total.length)} of ${total}]`, mark, text, color);
  }

  private unnumbered(mark: string, text: string, color: 'red' | 'gray'): void {
    this.show(' '.repeat(String(this.total).length * 2 + 6), mark, text, color);
  }

  private show(number: string, mark: string, text: string, color?: 'red' | 'gray'): void {
    const line = `${mark} ${text}`;
    // styleText leaves colors out when the output isn't a terminal, such as in GitHub's logs.
    this.print(`${number} ${color ? styleText(color, line, { stream: process.stdout }) : line}`);
  }
}

/** Node wraps what a test threw in an error of its own; the one inside is the useful one. */
function describeError(error: Error | undefined): string {
  const { exitCode, signal } = (error ?? {}) as { exitCode?: number | null; signal?: string | null };
  if (signal) return `Its process was stopped by ${signal}.`;
  if (exitCode) return `Its process ended with exit code ${exitCode}.`;
  const cause = error?.cause ?? error;
  return typeof cause === 'string' ? cause : inspect(cause);
}
