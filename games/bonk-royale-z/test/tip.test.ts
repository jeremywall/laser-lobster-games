import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newPresses, PAD_PRESSES } from '../src/gamepad.ts';
import { PRESSES } from '../src/controls.ts';
import { HITCH, LEVELS, SETTLE_MS, SLOW_FOR, startAt } from '../src/quality.ts';
import type { Choice } from '../src/quality.ts';
import { AutoTip, readIgnored, TIP_IGNORES, TIP_LASTS } from '../src/tip.ts';

const SLOW = 1 / 27;
const FAST = 1 / 60;

/** A round on a map built at 0 ms, and what would be in `localStorage`, which goes on to the next round. */
function round(saved: { ignored: string | null } = { ignored: null }) {
  const tip = new AutoTip(readIgnored(saved.ignored), (n) => { saved.ignored = String(n); });
  const at = { now: 0 };
  /** Plays for this many seconds, and says how many times the message came up. */
  const play = (quality: Choice, seconds: number, frame: number, phase = 'play') => {
    let shown = 0;
    for (let t = 0; t < seconds; t += frame) {
      at.now += frame * 1000;
      const before = tip.showing;
      tip.step(quality, frame, at.now, SETTLE_MS, phase);
      if (tip.showing && !before) shown++;
    }
    return shown;
  };
  return { tip, play, at, saved };
}

const settled = SETTLE_MS / 1000;

test('a slow Medium or High picked by hand says to try Auto, once in a round, and goes away by itself', () => {
  for (const quality of ['medium', 'high'] as const) {
    const { tip, play } = round();
    assert.equal(play(quality, settled + SLOW_FOR + 0.2, SLOW), 1, quality);
    assert.ok(tip.showing);
    play(quality, TIP_LASTS, SLOW);
    assert.ok(!tip.showing);
    assert.equal(play(quality, 120, SLOW), 0, 'only once');
  }
});

test('Auto and Low never say so, however slow it is', () => {
  for (const quality of ['auto', 'low'] as const) assert.equal(round().play(quality, 120, SLOW), 0, quality);
});

test('a fast game, a hitch, or a few slow frames among fast ones never say so', () => {
  const { tip, play, at } = round();
  assert.equal(play('high', 60, FAST), 0);
  for (let i = 0; i < 50; i++) tip.step('high', HITCH + 1, at.now += 1200, SETTLE_MS, 'play');
  assert.ok(!tip.showing);
  for (let i = 0; i < 50; i++) assert.equal(play('high', 0.5, SLOW) + play('high', 1, FAST), 0);
});

test('slow frames while the map settles, on the ride in or over the awards never say so', () => {
  const { play } = round();
  assert.equal(play('high', settled - 0.1, SLOW), 0);
  assert.equal(play('high', 30, SLOW, 'ready'), 0);
  // None of that counted: it still takes the whole 3 seconds.
  assert.equal(play('high', SLOW_FOR - 0.2, SLOW), 0);
  assert.equal(play('high', 30, SLOW, 'done'), 0);
});

test('the button goes to Auto, from where Auto starts on that device, and the message goes away', () => {
  const { tip, play, saved } = round({ ignored: '1' });
  play('medium', settled + SLOW_FOR + 0.2, SLOW);
  assert.ok(tip.showing);
  const chromebook = { userAgent: 'Mozilla/5.0 (X11; CrOS aarch64 15000.0.0)', cores: 8, gpu: 'Mali-G57 MC2', handheld: false };
  assert.deepEqual(startAt('auto', chromebook, null), { rung: LEVELS.low, sharpness: 1 });
  tip.changed();
  assert.ok(!tip.showing);
  assert.equal(saved.ignored, '0');
  assert.equal(play('auto', 60, SLOW), 0);
});

test('left alone in two rounds running, it stops until Quality changes', () => {
  const saved: { ignored: string | null } = { ignored: null };
  for (let i = 0; i < TIP_IGNORES; i++) assert.equal(round(saved).play('medium', 60, SLOW), 1, `round ${i + 1}`);
  assert.equal(TIP_IGNORES, 2);
  for (let i = 0; i < 3; i++) assert.equal(round(saved).play('medium', 60, SLOW), 0);
  const { tip, play } = round(saved);
  tip.changed();
  assert.equal(play('high', 60, SLOW), 1);
});

test('a round that ends under it, or a hidden tab, is not ignoring it', () => {
  const { tip, play, at, saved } = round();
  play('high', settled + SLOW_FOR + 0.2, SLOW);
  tip.step('high', 60, at.now += 60_000, SETTLE_MS, 'play');
  assert.ok(tip.showing, 'back from another tab, it is still there to read');
  play('high', 1, SLOW, 'done');
  assert.ok(!tip.showing);
  assert.equal(saved.ignored, null);
});

test('the saved count reads back, and junk is none', () => {
  for (const [text, n] of [[null, 0], ['', 0], ['junk', 0], ['-1', 0], ['1.5', 0], ['2', 2]] as const) assert.equal(readIgnored(text), n);
});

test('its key and controller button do nothing else', () => {
  assert.deepEqual(Object.keys(PRESSES).filter((k) => PRESSES[k] === 'auto'), ['KeyY']);
  const [button] = PAD_PRESSES.find(([, press]) => press === 'auto')!;
  assert.deepEqual(newPresses(new Set(), new Set([button])), ['auto']);
});
