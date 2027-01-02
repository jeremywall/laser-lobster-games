import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addSlowness, CALM_ROUNDS, has, HITCH, LADDER, LEVELS, levelAt, mostSharpness, readChoice, readSettled, settle, SLOW_FOR, startAt,
  startingLevel, stepDown,
} from '../src/quality.ts';
import type { Device, Step } from '../src/quality.ts';

const desktop: Device = {
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  cores: 12, gpu: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)', handheld: false,
};
/** A school Chromebook: 8 cores, a Mali-G57 MC2. */
const chromebook: Device = {
  userAgent: 'Mozilla/5.0 (X11; CrOS aarch64 15886.44.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  cores: 8, gpu: 'Mali-G57 MC2', handheld: false,
};

test('Auto starts strong computers at High', () => {
  assert.equal(startingLevel(desktop), 'high');
  assert.equal(startingLevel({ ...desktop, gpu: '' }), 'high');
  assert.equal(startingLevel({ ...desktop, cores: 0 }), 'high');
});

test('Auto starts Chromebooks, phone graphics chips, phones and tablets, and 2-core devices at Low', () => {
  assert.equal(startingLevel(chromebook), 'low');
  // Even if the Chromebook hid its graphics chip, or a non-Chromebook had a Mali.
  assert.equal(startingLevel({ ...chromebook, gpu: '' }), 'low');
  assert.equal(startingLevel({ ...desktop, gpu: 'ARM Mali-G57 MC2' }), 'low');
  assert.equal(startingLevel({ ...desktop, gpu: 'Adreno (TM) 730' }), 'low');
  assert.equal(startingLevel({ ...desktop, gpu: 'PowerVR Rogue GE8320' }), 'low');
  assert.equal(startingLevel({ ...desktop, handheld: true }), 'low');
  assert.equal(startingLevel({ ...desktop, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148' }), 'low');
  assert.equal(startingLevel({ ...desktop, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0 Mobile Safari/537.36' }), 'low');
  assert.equal(startingLevel({ ...desktop, cores: 2 }), 'low');
});

test('the levels: Low has nothing extra, Medium some, High everything', () => {
  for (const step of LADDER) assert.equal(has(LEVELS.low, step), false, step);
  for (const step of LADDER) assert.equal(has(LEVELS.high, step), true, step);
  const medium = LADDER.filter((step) => has(LEVELS.medium, step));
  assert.deepEqual(medium, ['sharp', 'bits']);
  // The issue asks for these at High only.
  assert.ok(!medium.includes('shine') && !medium.includes('bloom'));
  assert.equal(mostSharpness(LEVELS.low), 1);
  assert.equal(mostSharpness(LEVELS.medium), 1.75);
  assert.equal(mostSharpness(LEVELS.high), 2);
  assert.equal(levelAt(LEVELS.high), 'high');
  assert.equal(levelAt(LEVELS.high - 1), 'medium');
  assert.equal(levelAt(LEVELS.medium), 'medium');
  assert.equal(levelAt(LEVELS.medium - 1), 'low');
});

test('stepping down drops the glow and edge smoothing first, and the pixel count last', () => {
  const dropped: Step[] = [];
  let rung = LEVELS.high;
  while (rung > 0) {
    const next = stepDown(rung);
    assert.ok(next < rung);
    for (let r = rung; r > next; r--) dropped.push(LADDER[r - 1]!);
    rung = next;
  }
  assert.deepEqual(dropped.slice(0, 2), ['bloom', 'smooth']);
  assert.equal(dropped.at(-1), 'sharp');
  assert.equal(stepDown(0), 0);
});

test('only a few seconds of mostly slow frames count, and one-off hitches such as loading never do', () => {
  let slowness = 0;
  for (let i = 0; i < 1000; i++) slowness = addSlowness(slowness, i % 2 ? HITCH + 1 : 1 / 60, i % 2 ? 1 / 60 : HITCH + 1);
  assert.equal(slowness, 0);
  // Slow frames among fast ones cancel out.
  for (let i = 0; i < 1000; i++) slowness = addSlowness(slowness, i % 2 ? 1 / 30 : 1 / 25, 1 / 30);
  assert.ok(slowness > 0);
  slowness = 0;
  for (let i = 0; i < 1000; i++) slowness = addSlowness(slowness, i % 3 ? 1 / 60 : 1 / 30, 1 / 60);
  assert.ok(slowness < SLOW_FOR);
  // Steady 25 frames a second gets there in 3 seconds.
  slowness = 0;
  let frames = 0;
  while (slowness < SLOW_FOR) {
    slowness = addSlowness(slowness, 1 / 25, 1 / 25);
    frames++;
  }
  assert.equal(frames, 75);
  // And a computer that takes half a second over every frame gets there too: those aren't hitches.
  slowness = 0;
  for (let i = 0; i < 7; i++) slowness = addSlowness(slowness, 0.5, i === 0 ? 1 / 60 : 0.5);
  assert.equal(slowness, SLOW_FOR);
});

test('the Quality setting reads back, and is Auto unless it was set', () => {
  assert.equal(readChoice(null), 'auto');
  assert.equal(readChoice('junk'), 'auto');
  for (const c of ['auto', 'low', 'medium', 'high'] as const) assert.equal(readChoice(c), c);
});

test('a level picked by hand starts there, whatever the device', () => {
  assert.deepEqual(startAt('high', chromebook, null), { rung: LEVELS.high, sharpness: 1 });
  assert.deepEqual(startAt('low', desktop, null), { rung: LEVELS.low, sharpness: 1 });
  assert.deepEqual(startAt('medium', desktop, { rung: 0, sharpness: 0.6, calm: 0 }), { rung: LEVELS.medium, sharpness: 1 });
});

test('Auto starts where it settled last time, never above where the device starts', () => {
  assert.deepEqual(startAt('auto', desktop, null), { rung: LEVELS.high, sharpness: 1 });
  assert.deepEqual(startAt('auto', chromebook, null), { rung: LEVELS.low, sharpness: 1 });
  assert.deepEqual(startAt('auto', desktop, { rung: 3, sharpness: 1, calm: 0 }), { rung: 3, sharpness: 1 });
  assert.deepEqual(startAt('auto', desktop, { rung: 0, sharpness: 0.75, calm: 1 }), { rung: 0, sharpness: 0.75 });
  // A Chromebook never climbs above Low, even after calm rounds.
  assert.deepEqual(startAt('auto', chromebook, { rung: 0, sharpness: 1, calm: CALM_ROUNDS }), { rung: 0, sharpness: 1 });
});

test('one slow moment cannot keep a fast computer down: after calm rounds, Auto tries a step higher', () => {
  let saved = settle(null, 0, 1, true);
  assert.equal(saved.calm, 0);
  let rung = startAt('auto', desktop, saved).rung;
  assert.equal(rung, 0);
  // Round after round with no slowdown, it climbs back up.
  for (let round = 0; round < 200 && rung < LEVELS.high; round++) {
    const before = saved;
    saved = settle(before, rung, 1, false);
    rung = startAt('auto', desktop, saved).rung;
  }
  assert.equal(rung, LEVELS.high);
  // Below Low, it draws more pixels again first.
  const up = startAt('auto', desktop, { rung: 0, sharpness: 0.6, calm: CALM_ROUNDS });
  assert.equal(up.rung, 0);
  assert.ok(Math.abs(up.sharpness - 0.8) < 1e-9);
});

test('stepping down resets the calm count, and the saved setting survives being read back', () => {
  const before = { rung: 4, sharpness: 1, calm: 2 };
  assert.equal(settle(before, 4, 1, false).calm, 3);
  assert.equal(settle(before, 3, 1, true).calm, 0);
  // A round that tried one step higher and held starts counting again.
  assert.equal(settle(before, 5, 1, false).calm, 0);
  const saved = settle(before, 3, 1, true);
  assert.deepEqual(readSettled(JSON.stringify(saved)), saved);
});

test('a broken saved setting is ignored or kept in range', () => {
  assert.equal(readSettled(null), null);
  assert.equal(readSettled('not json'), null);
  assert.equal(readSettled('{"rung":"high"}'), null);
  assert.deepEqual(readSettled('{"rung":99,"sharpness":0.1,"calm":-4}'), { rung: LADDER.length, sharpness: 0.6, calm: 0 });
  assert.deepEqual(readSettled('{"rung":3.7}'), { rung: 3, sharpness: 1, calm: 0 });
});
