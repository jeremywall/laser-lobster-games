import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CALM_BARS, GONE, Mood, NEAR, sinceDouble } from '../src/mood.ts';
import { DONE_SECONDS, DOUBLE_SECONDS, PLAY_SECONDS, READY_SECONDS, TICK_MS } from '../src/tuning.ts';
import { playing, put } from './help.ts';

function scene() {
  const m = playing(['a', 'b', 'c']);
  const [a, b, c] = m.cars as [typeof m.cars[0], typeof m.cars[0], typeof m.cars[0]];
  put(a, 0, 40, 0);
  put(b, 0, -140, 0);
  put(c, 100, -100, 0);
  const mood = new Mood();
  const wait = (seconds: number) => { for (let t = 0; t < seconds * 1000; t += TICK_MS) { m.madeAt += TICK_MS; mood.see(m.view(), 'a'); } };
  return { m, a, b, c, mood, wait };
}

test('parts come in as somebody gets near and the fight heats up, and go out one at a time as it calms down', () => {
  const { a, b, mood, wait } = scene();
  wait(1);
  assert.equal(mood.bar(), 0);
  put(b, 0, 40 + NEAR - 2, 0);
  wait(1);
  // Nothing changes until a bar starts.
  assert.equal(mood.level, 0);
  assert.equal(mood.bar(), 1);
  for (let i = 0; i < 3; i++) {
    a.crashes++;
    wait(0.2);
  }
  assert.equal(mood.bar(), 2);
  // One more hit keeps it going, and then it cools.
  wait(3);
  a.landed += 2;
  wait(0.5);
  assert.equal(mood.bar(), 2);
  wait(20);
  put(b, 0, 40 + GONE + 2, 0);
  wait(0.5);
  const after = Array.from({ length: CALM_BARS * 2 + 2 }, () => mood.bar());
  assert.deepEqual(after, [2, 1, 1, 0, 0, 0]);
});

test('a car at the edge of near doesn’t switch the drums on and off', () => {
  const { b, mood, wait } = scene();
  put(b, 0, 40 + (NEAR + GONE) / 2, 0);
  wait(0.5);
  assert.equal(mood.wants, 0);
  put(b, 0, 40 + NEAR - 1, 0);
  wait(0.5);
  put(b, 0, 40 + (NEAR + GONE) / 2, 0);
  wait(0.5);
  assert.equal(mood.wants, 1);
});

test('one bump isn’t the thick of it, but being chased and then hit is', () => {
  const { a, mood, wait } = scene();
  wait(0.1);
  a.crashes++;
  wait(0.1);
  assert.equal(mood.wants, 0);
  const { b, mood: pulled, wait: waitMore, a: dragged } = scene();
  b.pulls = 'a';
  waitMore(2.5);
  dragged.crashes++;
  waitMore(0.1);
  assert.equal(pulled.wants, 2);
});

test('it knows how long it is to the last 30 seconds in every phase', () => {
  const view = scene().m.view();
  assert.equal(sinceDouble({ ...view, phase: 'ready', clock: READY_SECONDS }), DOUBLE_SECONDS - PLAY_SECONDS - READY_SECONDS);
  assert.equal(sinceDouble({ ...view, phase: 'play', clock: PLAY_SECONDS }), DOUBLE_SECONDS - PLAY_SECONDS);
  assert.equal(sinceDouble({ ...view, phase: 'play', clock: DOUBLE_SECONDS }), 0);
  assert.equal(sinceDouble({ ...view, phase: 'done', clock: DONE_SECONDS }), DOUBLE_SECONDS);
});
