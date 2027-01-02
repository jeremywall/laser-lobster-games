import assert from 'node:assert/strict';
import { test } from 'node:test';
import { around, leadOf, posed } from '../src/moment.ts';
import { DELAY_MS } from '../src/playback.ts';
import type { PlayerView } from '../src/shared.ts';
import { TICK_MS } from '../src/shared.ts';

const history = Array.from({ length: 10 }, (_, i) => ({ at: i * TICK_MS, state: i }));
const newest = history.at(-1)!.at;

test('others glide between the updates either side, and go on for a tick at most past the newest', () => {
  assert.deepEqual(around(history, 2.5 * TICK_MS), { a: 2, b: 3, t: 0.5 });
  assert.equal(around(history, newest + TICK_MS / 2).t, 1.5);
  assert.deepEqual(around(history, newest + 400), { a: 8, b: 9, t: 2 });
});

test('whole moves start from the newest update on a steady connection, and wait for it on a longer delay', () => {
  for (const since of [0, 10, 40]) assert.equal(leadOf(history, newest + since - DELAY_MS), 9);
  assert.equal(leadOf(history, newest - DELAY_MS - 2 * TICK_MS), 7);
  assert.equal(leadOf(history, -500), 0);
});

const person = (more: Partial<PlayerView> = {}) => ({
  id: 'b', alive: true, down: 0, hidden: false, helper: '', help: 0, riding: false, washed: 0, driving: -1, passenger: -1, dance: 0,
  sliding: false, sprinting: false, gliding: false, caught: null, hp: 100, ...more,
}) as PlayerView;

test('others are posed to go with where they are drawn', () => {
  const now = person({ hp: 40, sliding: true, driving: 3, washed: 1 });
  assert.deepEqual(posed(now, person(), person({ sprinting: true })), person({ hp: 40, sprinting: true }));
  assert.deepEqual(posed(now, now, now), now);
  // Gone over running: still running until the time on screen is nearly there.
  const down = person({ alive: false, down: 12 });
  const running = person({ sprinting: true });
  const still = posed(down, running, running);
  assert.ok(still.alive && still.down === 0 && still.sprinting);
  assert.ok(!posed(down, down, running).alive && posed(down, down, running).down === 12);
  // And sat there until they're helped up.
  assert.equal(posed(person(), down, down).down, 12);
});

test('knock-outs, and a dance that stops, show straight away, and a dance starts once they have got there', () => {
  const [out, dancing] = [person({ alive: false }), person({ dance: 2 })];
  assert.equal(posed(out, person(), person()), out);
  assert.equal(posed(person(), dancing, dancing).dance, 0);
  assert.equal(posed(dancing, person(), person()).dance, 0);
  assert.equal(posed(dancing, dancing, person()).dance, 2);
});

test('someone we have only just heard about, back in, or out of a disguise, is as we last heard', () => {
  const now = person({ sliding: true, driving: 1 });
  for (const before of [undefined, person({ alive: false }), person({ hidden: true })]) assert.deepEqual(posed(now, before, before), now);
});
