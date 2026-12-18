import assert from 'node:assert/strict';
import { test } from 'node:test';
import { counterShown, describe, FPS_WINDOW, FrameStats, isToggleKey, SLOWEST_WINDOW } from '../src/fps.ts';

test('the counter never shows without test tools, as on prod', () => {
  assert.equal(counterShown(false, null), false);
  assert.equal(counterShown(false, '1'), false);
  assert.equal(counterShown(false, '0'), false);
});

test('with test tools it starts shown, unless hidden on this device', () => {
  assert.equal(counterShown(true, null), true);
  assert.equal(counterShown(true, '1'), false);
});

test('F3 toggles it, but holding F3 down does not flicker it', () => {
  assert.equal(isToggleKey({ key: 'F3' }), true);
  assert.equal(isToggleKey({ key: 'F3', repeat: true }), false);
  assert.equal(isToggleKey({ key: 'f' }), false);
});

/** Frames every `gap` ms from `from` up to `to`. */
function run(stats: FrameStats, from: number, to: number, gap: number): number {
  let t = from;
  for (; t <= to; t += gap) stats.frame(t);
  return t - gap;
}

test('nothing to read before two frames', () => {
  const stats = new FrameStats();
  assert.deepEqual(stats.read(0), { fps: null, slowest: null });
  stats.frame(0);
  assert.deepEqual(stats.read(0), { fps: null, slowest: null });
  assert.equal(describe(stats.read(0)), '– fps · slowest –');
});

test('steady frames read as their rate', () => {
  const stats = new FrameStats();
  const now = run(stats, 0, 2000, 1000 / 60);
  const { fps, slowest } = stats.read(now);
  assert.ok(Math.abs(fps! - 60) < 0.01, `fps ${fps}`);
  assert.ok(Math.abs(slowest! - 1000 / 60) < 0.01);
  assert.equal(describe(stats.read(now)), '60 fps · slowest 17 ms');
});

test('fps averages only the last half second', () => {
  const stats = new FrameStats();
  // A second at 20 fps, then just over a half second at 60.
  let now = run(stats, 0, 1000, 50);
  now = run(stats, now + 1000 / 60, now + FPS_WINDOW + 20, 1000 / 60);
  assert.ok(Math.abs(stats.read(now).fps! - 60) < 0.01, `fps ${stats.read(now).fps}`);
  // Half and half: the window holds both.
  now = run(stats, now + 50, now + 250, 50);
  const fps = stats.read(now).fps!;
  assert.ok(fps > 20 && fps < 60, `fps ${fps}`);
});

test('a hitch shows as the slowest frame for a second, then is forgotten', () => {
  const stats = new FrameStats();
  let now = run(stats, 0, 1000, 10);
  now += 120; // One frame of 120 ms.
  stats.frame(now);
  now = run(stats, now + 10, now + 500, 10);
  assert.equal(Math.round(stats.read(now).slowest!), 120);
  const hitchEnd = now - 500;
  now = run(stats, now + 10, hitchEnd + SLOWEST_WINDOW + 10, 10);
  assert.equal(Math.round(stats.read(now).slowest!), 10);
});

test('reset forgets the gap while the tab was hidden', () => {
  const stats = new FrameStats();
  const now = run(stats, 0, 500, 10);
  stats.reset();
  stats.frame(now + 5000);
  stats.frame(now + 5010);
  assert.equal(stats.read(now + 5010).slowest, 10);
});
