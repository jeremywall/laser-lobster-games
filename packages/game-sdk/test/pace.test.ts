import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Pace } from '../src/pace.ts';

/** Runs a Pace with a timer that fires every `timer` ms, and returns when each tick happened and was stamped. */
function run(timer: number, until: number) {
  const pace = new Pace(0, 50);
  const ticks: { at: number; stamp: number }[] = [];
  for (let k = 1; k * timer <= until; k++) {
    const now = k * timer;
    for (let n = pace.due(now); n > 0; n--) ticks.push({ at: now, stamp: pace.next() });
  }
  return ticks;
}

test('ticks keep to the clock even when the timer is slow and uneven', () => {
  // Windows fires a 10 ms timer about every 15.6 ms.
  // Run a little past 10 s, so the last check comes after tick 200 is due.
  const ticks = run(15.6, 10_030);
  assert.equal(ticks.length, 200);
  ticks.forEach((t, i) => {
    assert.equal(t.stamp, (i + 1) * 50);
    assert.ok(t.at >= t.stamp && t.at - t.stamp < 16, `tick ${i} ran ${t.at - t.stamp} ms late`);
  });
});

test('a timer that fires late catches up instead of slowing the game down', () => {
  // The old way: setInterval(50) on Windows fires about every 62 ms.
  assert.equal(run(62.5, 10_000).length, 200);
});

test('after a long stall the game skips ahead rather than racing through the missed ticks', () => {
  const pace = new Pace(0, 50);
  assert.equal(pace.due(50), 1);
  pace.next();
  assert.equal(pace.due(3050), 1);
  assert.equal(pace.next(), 3050);
  assert.equal(pace.due(3100), 1);
});

test('a short hiccup is made up in full', () => {
  const pace = new Pace(0, 50);
  assert.equal(pace.due(200), 4);
});
