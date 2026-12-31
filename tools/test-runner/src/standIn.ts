/**
 * What test files get in place of node:test while they're being counted (see counter.ts).
 * Calling test() adds one to the tally and never runs the test. What isn't replaced here, such as
 * mock, is the real thing.
 */
import * as real from 'node:test';
import { tally } from './tally.ts';

// @ts-expect-error The types describe node:test as one object, but Node also exports each part.
export * from 'node:test';

function count(): Promise<void> {
  tally.tests++;
  return Promise.resolve();
}

/** A suite isn't a test itself, but its body has to run to find the tests in it. */
async function openSuite(...args: unknown[]): Promise<void> {
  const options = args.find((a) => typeof a === 'object' && a !== null) as { skip?: boolean | string } | undefined;
  const body = args.find((a) => typeof a === 'function');
  if (!body || options?.skip) return;
  // A suite that throws fails in the real run, which is the one that reports it.
  try { await body({}); } catch { /* counted as far as it got */ }
}

export const before = (): void => {};
export const after = before;
export const beforeEach = before;
export const afterEach = before;

export const describe = Object.assign((...args: unknown[]) => openSuite(...args), {
  skip: () => Promise.resolve(),
  todo: openSuite,
  only: openSuite,
  expectFailure: openSuite,
});
export const suite = describe;

export const test = Object.assign(() => count(), real.test, {
  skip: count, todo: count, only: count, expectFailure: count,
  describe, suite, before, after, beforeEach, afterEach,
});
Object.assign(test, { test, it: test });
export const it = test;
export default test;
