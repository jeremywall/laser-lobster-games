import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { Link } from '../src/link.ts';
import { PROFILES } from '../src/profiles.ts';
import type { Settings } from '../src/profiles.ts';

/** The same "random" numbers every run. */
function dice(seed = 1): () => number {
  return () => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed / 2_147_483_647;
  };
}

interface Arrival { n: number; sent: number; at: number }

/** A link on a pretend clock, with a message sent each way every 20 ms. */
function pretend(t: TestContext, settings: Settings) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const link = new Link(settings, { now: Date.now, random: dice() });
  const arrived: [Arrival[], Arrival[]] = [[], []];
  const puts = arrived.map((list) => link.way<{ n: number; sent: number }>((m) => list.push({ ...m, at: Date.now() })));
  let count = 0;
  const wait = (ms: number) => { for (let i = 0; i < ms; i++) t.mock.timers.tick(1); };
  const play = (ms: number) => {
    for (let done = 0; done < ms; done += 20) {
      for (const put of puts) put({ n: count, sent: Date.now() });
      count++;
      wait(20);
    }
  };
  /** Waits for what's left, then checks each way got everything, in order. */
  const finish = () => {
    wait(3_000);
    for (const list of arrived) assert.deepEqual(list.map((m) => m.n), Array.from({ length: count }, (_, i) => i));
  };
  return { link, arrived, play, finish };
}

const late = (m: Arrival) => m.at - m.sent;

for (const [name, settings] of Object.entries(PROFILES)) {
  test(`${name}: messages are late by the right amount both ways, in order, with none lost`, (t) => {
    const { arrived, play, finish } = pretend(t, settings);
    play(60_000);
    finish();
    const { delay, vary, stall } = settings;
    for (const list of arrived) {
      const delays = list.map(late);
      assert.ok(Math.min(...delays) >= delay, `one took only ${Math.min(...delays)} ms`);
      // The pretend clock moves 1 ms at a time, so one can be that much later.
      assert.ok(Math.max(...delays) <= delay + vary + stall + 1, `one took ${Math.max(...delays)} ms`);
      // They really vary, rather than all taking the shortest time.
      assert.ok(Math.max(...delays) > delay + vary * 0.7);
    }
  });
}

test('a stall stops both ways, then everything held up arrives together', (t) => {
  const { arrived, play, finish } = pretend(t, PROFILES.bad!);
  play(60_000);
  finish();
  const { delay, vary, stall, every } = PROFILES.bad!;
  const ends = arrived.map((list) => {
    const gaps = list.slice(1).map((m, i) => ({ end: m.at, length: m.at - list[i]!.at }))
      .filter((gap) => gap.length > stall * 0.7);
    for (const { end } of gaps) {
      const bunch = list.filter((m) => m.at === end);
      // Sent every 20 ms, so a stall holds up about 40, less the ones that were already late.
      assert.ok(bunch.length >= (stall - vary) / 20, `only ${bunch.length} came at once`);
      assert.ok(Math.max(...bunch.map(late)) >= stall - vary + delay);
    }
    return gaps.map((gap) => gap.end);
  });
  assert.deepEqual(ends[0], ends[1], 'both ways stall at the same time');
  assert.ok(Math.abs(ends[0]!.length - 60_000 / every) <= 2, `${ends[0]!.length} stalls in a minute`);
});

test('switching profile keeps what is on its way, in order, and the new numbers start at once', (t) => {
  const { link, arrived, play, finish } = pretend(t, PROFILES.bad!);
  play(1_000);
  link.use(PROFILES.good!);
  play(1_000);
  link.use(PROFILES.lag!);
  play(1_000);
  finish();
  for (const list of arrived) {
    // What was on its way takes up to 200 ms to clear.
    const good = list.filter((m) => m.sent >= 1_200 && m.sent < 2_000).map(late);
    assert.ok(good.length > 30 && Math.max(...good) <= 16, `good took ${Math.max(...good)} ms`);
    const lag = list.filter((m) => m.sent >= 2_000).map(late);
    assert.ok(Math.min(...lag) >= 75 && Math.max(...lag) <= 81);
  }
});

test('switching profile in the middle of a stall ends it', (t) => {
  // Stalled from somewhere between 1.5 and 2.5 s, for 1 s.
  const { link, arrived, play, finish } = pretend(t, { delay: 0, vary: 0, stall: 1_000, every: 2_000 });
  play(2_500);
  const before = arrived[0].length;
  assert.ok(before < 125, 'it is stalled');
  link.use(PROFILES.good!);
  assert.equal(arrived[0].length, 125);
  finish();
});
