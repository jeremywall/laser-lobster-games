import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BUTTON, frameDir, mergePads, PadReader, REPEAT_DELAY, REPEAT_EVERY, STICK_DEADZONE, stickDir,
} from '../src/pad.ts';
import type { PadAction, PadFrame } from '../src/pad.ts';

const frame = (down: number[] = [], x = 0, y = 0): PadFrame => ({ down: new Set(down), x, y });
const moves = (actions: PadAction[]) => actions.filter((a) => a.type === 'move').map((a) => (a as { dir: string }).dir);
const types = (actions: PadAction[]) => actions.map((a) => a.type);

test('the stick has a big deadzone, so a light touch moves nothing', () => {
  assert.equal(STICK_DEADZONE, 0.5);
  assert.equal(stickDir(0.3, 0.3), null);
  assert.equal(stickDir(0.49, 0), null);
  assert.equal(stickDir(0.6, 0), 'right');
  assert.equal(stickDir(-0.6, 0.2), 'left');
  assert.equal(stickDir(0.2, 0.7), 'down');
  assert.equal(stickDir(0, -0.9), 'up');
  assert.equal(stickDir(NaN, 1), null);
});

test('the d-pad wins over the stick', () => {
  assert.equal(frameDir(frame([BUTTON.up], 0.9, 0)), 'up');
  assert.equal(frameDir(frame([], 0.9, 0)), 'right');
  assert.equal(frameDir(frame([BUTTON.cross])), null);
});

test('pads are read as one: any button, and the stick pushed furthest', () => {
  const button = (pressed: boolean) => ({ pressed });
  const merged = mergePads([
    null,
    { axes: [0.2, 0], buttons: [button(true), button(false)] },
    { axes: [0, -0.8], buttons: [button(false), button(true)] },
  ]);
  assert.deepEqual([...merged.down].sort(), [0, 1]);
  assert.deepEqual([merged.x, merged.y], [0, -0.8]);
  assert.deepEqual(mergePads([]), { down: new Set(), x: 0, y: 0 });
});

test('✕ and ○ press once per push, however long they are held', () => {
  const pad = new PadReader();
  assert.deepEqual(types(pad.update(frame([BUTTON.cross]), 0)), ['press']);
  assert.deepEqual(pad.update(frame([BUTTON.cross]), 16), []);
  assert.deepEqual(pad.update(frame([BUTTON.cross]), 2000), []);
  assert.deepEqual(pad.update(frame([]), 2016), []);
  assert.deepEqual(types(pad.update(frame([BUTTON.cross]), 2032)), ['press']);
  assert.deepEqual(types(pad.update(frame([BUTTON.cross, BUTTON.circle]), 2048)), ['back']);
});

test('L1, R1 and Start do their own things', () => {
  const pad = new PadReader();
  assert.deepEqual(types(pad.update(frame([BUTTON.l1]), 0)), ['prevShelf']);
  assert.deepEqual(types(pad.update(frame([BUTTON.r1]), 16)), ['nextShelf']);
  assert.deepEqual(types(pad.update(frame([BUTTON.options]), 32)), ['start']);
  assert.deepEqual(pad.update(frame([BUTTON.square, BUTTON.triangle]), 48), []);
});

test('the first press on a new page counts', () => {
  assert.deepEqual(types(new PadReader().update(frame([BUTTON.cross]), 0)), ['press']);
});

test('a push moves one step; held, it repeats after 0.4 s, then every 0.12 s', () => {
  assert.equal(REPEAT_DELAY, 400);
  assert.equal(REPEAT_EVERY, 120);
  const pad = new PadReader();
  const steps: number[] = [];
  for (let t = 0; t <= 1000; t += 10) {
    if (moves(pad.update(frame([], 0.9, 0), t)).length) steps.push(t);
  }
  assert.deepEqual(steps, [0, 400, 520, 640, 760, 880, 1000]);
});

test('the d-pad repeats the same way', () => {
  const pad = new PadReader();
  const steps: number[] = [];
  for (let t = 0; t <= 600; t += 10) {
    if (moves(pad.update(frame([BUTTON.down]), t)).length) steps.push(t);
  }
  assert.deepEqual(steps, [0, 400, 520]);
});

test('letting go and pushing again moves at once; turning moves at once', () => {
  const pad = new PadReader();
  assert.deepEqual(moves(pad.update(frame([], 0.9, 0), 0)), ['right']);
  assert.deepEqual(moves(pad.update(frame([], 0.1, 0), 50)), []);
  assert.deepEqual(moves(pad.update(frame([], 0.9, 0), 100)), ['right']);
  assert.deepEqual(moves(pad.update(frame([], 0, 0.9), 150)), ['down']);
  assert.deepEqual(moves(pad.update(frame([], 0, 0.9), 300)), []);
});

test('after a stall it carries on one step at a time, not all at once', () => {
  const pad = new PadReader();
  pad.update(frame([BUTTON.right]), 0);
  assert.deepEqual(moves(pad.update(frame([BUTTON.right]), 2000)), ['right']);
  assert.deepEqual(moves(pad.update(frame([BUTTON.right]), 2016)), []);
  assert.deepEqual(moves(pad.update(frame([BUTTON.right]), 2120)), ['right']);
});

test('buttons held when the lobby comes back are ignored until let go', () => {
  const pad = new PadReader();
  pad.update(frame([BUTTON.cross]), 0); // Pressed Play; the game takes over.
  pad.ignoreHeld(); // The game ends with ✕ and the d-pad still down.
  assert.deepEqual(pad.update(frame([BUTTON.cross, BUTTON.left]), 5000), []);
  assert.deepEqual(pad.update(frame([BUTTON.cross, BUTTON.left]), 5500), [], 'no repeat either');
  // Pressing something new still works.
  assert.deepEqual(types(pad.update(frame([BUTTON.cross, BUTTON.left, BUTTON.circle]), 5600)), ['back']);
  // Let go, then press again: now they count.
  assert.deepEqual(pad.update(frame([]), 5700), []);
  assert.deepEqual(types(pad.update(frame([BUTTON.cross, BUTTON.left]), 5800)), ['press', 'move']);
});

test('a stick held when the lobby comes back is ignored until it comes back to the middle', () => {
  const pad = new PadReader();
  pad.ignoreHeld();
  assert.deepEqual(pad.update(frame([], 0, 1), 0), []);
  assert.deepEqual(pad.update(frame([], 1, 0), 500), [], 'still held, even turned');
  assert.deepEqual(pad.update(frame([], 0, 0), 600), []);
  assert.deepEqual(moves(pad.update(frame([], 1, 0), 700)), ['right']);
});

test('with nothing held, the lobby coming back ignores nothing', () => {
  const pad = new PadReader();
  pad.ignoreHeld();
  assert.deepEqual(pad.update(frame([]), 0), []);
  assert.deepEqual(types(pad.update(frame([BUTTON.cross]), 16)), ['press']);
});
