import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ease, KEYS, Presses, thumbStick, TRICK_MS, WAYS } from '../src/controls.ts';
import { readPads } from '../src/gamepad.ts';
import type { PadLike } from '../src/gamepad.ts';
import { HELD, stickFrom } from '../src/shared.ts';
import { TRICK } from '../src/flight.ts';

const pad = (x: number, y: number, ...down: number[]): PadLike => ({ axes: [x, y, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })) });

test('the left stick flies, with a dead middle, and pushing it up is up', () => {
  assert.deepEqual(readPads([pad(0.1, 0.1)]), { steer: 0, up: 0, held: 0, shoot: false, flip: false, active: false });
  assert.equal(readPads([pad(1, 0)]).steer, 1);
  assert.equal(readPads([pad(0, -1)]).up, 1);
  assert.ok(readPads([null, pad(0, 0), pad(-0.5, 0)]).steer < -0.3, 'whichever pad is used');
});

test('each controller button does what the page of controls says', () => {
  assert.equal(readPads([pad(0, 0, 0)]).held, HELD.boost);
  assert.equal(readPads([pad(0, 0, 6)]).held, HELD.brake);
  assert.equal(readPads([pad(0, 0, 2)]).held, HELD.left);
  assert.equal(readPads([pad(0, 0, 1)]).held, HELD.right);
  assert.equal(readPads([pad(0, 0, 3)]).held, HELD.loop);
  assert.equal(readPads([pad(0, 0, 8)]).flip, true);
  assert.deepEqual([readPads([pad(0, 0, 7)]).shoot, readPads([pad(0, 0, 7)]).held, readPads([pad(0, 0, 0)]).shoot], [true, 0, false]);
  assert.deepEqual([readPads([pad(0, 0, 5)]).shoot, readPads([pad(0, 0, 5)]).held], [false, HELD.launch]);
});

test('keys: WASD and arrows fly, and M and T are left for voice chat', () => {
  for (const [a, b] of [['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight'], ['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']] as const) assert.equal(WAYS[a], WAYS[b]);
  assert.deepEqual([KEYS.ShiftLeft, KEYS.KeyC, KEYS.KeyQ, KEYS.KeyE, KEYS.KeyR, KEYS.KeyF, KEYS.Enter], [HELD.boost, HELD.brake, HELD.left, HELD.right, HELD.loop, HELD.launch, HELD.launch]);
  for (const k of ['KeyM', 'KeyT']) assert.ok(!(k in KEYS) && !(k in WAYS));
});

test('a trick\'s button counts for a moment, once for each press, however long it\'s held', () => {
  const p = new Presses();
  assert.equal(p.read(HELD.loop | HELD.boost, 0), HELD.loop | HELD.boost);
  assert.equal(p.read(HELD.boost, 20), HELD.loop | HELD.boost, 'a quick tap is still on');
  assert.equal(p.read(HELD.loop, TRICK_MS - 10), HELD.loop);
  const held = new Presses();
  held.read(HELD.left, 0);
  assert.equal(held.read(HELD.left, TRICK_MS + 1), 0);
  assert.equal(held.read(HELD.left, 5000), 0);
  held.read(0, 5010);
  assert.equal(held.read(HELD.left, 5020), HELD.left);
  // The last one pressed is the one you get.
  assert.equal(held.read(HELD.left | HELD.right, 5030), HELD.right);
  // Launching is a press of its own, and goes along with a trick.
  assert.equal(held.read(HELD.right | HELD.launch, 5040), HELD.right | HELD.launch);
  assert.equal(held.read(HELD.right | HELD.launch, 5040 + TRICK_MS), 0);
});

test('the buttons in a message turn back into what\'s asked for', () => {
  assert.deepEqual(stickFrom(0.5, -1, HELD.boost | HELD.left), { steer: 0.5, climb: -1, boost: true, brake: false, trick: TRICK.left });
  assert.equal(stickFrom(0, 0, HELD.brake | HELD.loop | HELD.right).trick, TRICK.loop);
});

test('steering eases in and out, and the thumb joystick reaches all the way', () => {
  let v = 0;
  for (let i = 0; i < 11; i++) v = ease(v, 1, 1 / 60);
  assert.equal(v, 1);
  for (let i = 0; i < 7; i++) v = ease(v, 0, 1 / 60);
  assert.equal(v, 0);
  assert.deepEqual(thumbStick(3, 3), { steer: 0, up: 0 });
  assert.equal(thumbStick(0, -200).up, 1);
  assert.equal(thumbStick(-52, 0).steer, -1);
});
