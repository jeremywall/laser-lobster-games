import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildArena, rayHit } from '../src/arena.ts';
import type { Arena } from '../src/arena.ts';
import { pullOut, readView, shoulderOffset, THIRD_BACK, THIRD_FOCUS, THIRD_GAP, THIRD_SIDE, THIRD_UP } from '../src/camera.ts';
import { BUTTON, newPresses } from '../src/gamepad.ts';
import { hitPerson } from '../src/match.ts';
import { EYE, HEIGHT } from '../src/physics.ts';
import { aimDirection } from '../src/shared.ts';

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

test('the 3rd-person camera sits behind you, over your right shoulder and up', () => {
  // Facing +z, behind is -z and your right is -x.
  const [x, y, z] = shoulderOffset(0, 0);
  assert.ok(near(x, -THIRD_SIDE), `x ${x}`);
  assert.ok(near(y, THIRD_UP), `y ${y}`);
  assert.ok(near(z, -THIRD_BACK), `z ${z}`);
  // Facing +x, behind is -x and your right is +z.
  const [x2, , z2] = shoulderOffset(Math.PI / 2, 0);
  assert.ok(near(x2, -THIRD_BACK) && near(z2, THIRD_SIDE), `${x2}, ${z2}`);
});

test('the camera is well above your head, and it hides only a little of the ground ahead', () => {
  const head = HEIGHT - EYE;
  assert.ok(THIRD_UP > head + 0.5, `${THIRD_UP} above your eyes`);
  // The sightline from the camera over the top of your head meets the ground this far ahead of you.
  const slope = (EYE + THIRD_UP - HEIGHT) / THIRD_BACK;
  const hidden = HEIGHT / slope;
  assert.ok(hidden < 10, `ground hidden out to ${hidden.toFixed(1)}`);
  // Looking at the crosshair, the camera looks over your head, not through it.
  const over = THIRD_UP * THIRD_FOCUS / (THIRD_BACK + THIRD_FOCUS);
  assert.ok(over > head + 0.3, `the sightline passes ${over.toFixed(2)} above your eyes`);
  // But it's still over your shoulder, not looking down on you from above.
  assert.ok(THIRD_UP < THIRD_BACK / 2);
});

test('looking up swings the camera down behind you, and looking down swings it up', () => {
  assert.ok(shoulderOffset(0, 0.6)[1] < THIRD_UP);
  assert.ok(shoulderOffset(0, -0.6)[1] > THIRD_UP);
});

test('with the crosshair on someone 5 to 50 away, your shot hits them', () => {
  for (const pitch of [-0.3, -0.1, 0, 0.1, 0.3]) {
    const [ox, oy, oz] = shoulderOffset(0, pitch);
    const cam = [ox, EYE + oy, oz];
    const [fx, fy, fz] = aimDirection(0, pitch);
    const focus = [fx * THIRD_FOCUS, EYE + fy * THIRD_FOCUS, fz * THIRD_FOCUS];
    for (let d = 5; d <= 50; d += 1) {
      // The spot the crosshair is on, d ahead of you: put the middle of someone there.
      const t = (d - cam[2]!) / (focus[2]! - cam[2]!);
      const x = cam[0]! + (focus[0]! - cam[0]!) * t;
      const y = cam[1]! + (focus[1]! - cam[1]!) * t;
      const hit = hitPerson([0, EYE, 0], aimDirection(0, pitch), [x, y - HEIGHT / 2, d]);
      assert.ok(hit !== null, `missed someone ${d} away, pitch ${pitch}`);
    }
  }
});

test('a wall behind you pulls the camera in at once, and it eases back out', () => {
  assert.equal(pullOut(3, 1.5, 3.3, 0.016), 1.5 - THIRD_GAP);
  const out = pullOut(1, 10, 3.3, 0.016);
  assert.ok(out > 1 && out < 3.3, `out ${out}`);
  assert.equal(pullOut(1, 0, 3.3, 0.016), 0.2);
});

/** An empty, flat field: nothing in it but what a test adds. */
function field(): Arena {
  const a = buildArena('suburbs', 1);
  a.boxes = [];
  a.trees = [];
  return a;
}

/** Walks you along z, facing +z, a frame at a time, and gives where the camera ends up each frame. */
function walk(a: Arena, from: number, to: number) {
  const back = shoulderOffset(0, 0);
  const length = Math.hypot(...back);
  const dir = back.map((v) => v / length) as [number, number, number];
  let pulled = length;
  const frames: { z: number; pulled: number; room: number; camY: number; camZ: number }[] = [];
  const step = (to - from) / 300;
  for (let i = 0; i <= 300; i++) {
    const z = from + step * i;
    const room = rayHit(a, 0, EYE, z, ...dir, length);
    pulled = pullOut(pulled, room, length, 1 / 60);
    frames.push({ z, pulled, room, camY: EYE + dir[1] * pulled, camZ: z + dir[2] * pulled });
  }
  return frames;
}

test('under an overhang the camera stays below it, and walking out it eases back without jitter', () => {
  const a = field();
  // A porch roof 2.6 up, from 1 behind where you start back to 8 behind.
  a.boxes.push({ x0: -5, x1: 5, z0: -8, z1: -1, y: 2.6, h: 3, look: 'shed', tint: 0 });
  const frames = walk(a, -0.5, 12);
  for (const f of frames) {
    if (f.camZ > -8 && f.camZ < -1) assert.ok(f.camY < 2.6, `camera at ${f.camY.toFixed(2)} under the porch`);
  }
  assert.ok(frames[0]!.pulled < Math.hypot(...shoulderOffset(0, 0)) - 0.5, 'pulled in under the porch');
  // Walking away, the camera only ever moves out, never back in and out again.
  for (let i = 1; i < frames.length; i++) {
    assert.ok(frames[i]!.pulled >= frames[i - 1]!.pulled - 1e-9, `jittered at z ${frames[i]!.z.toFixed(2)}`);
  }
  assert.ok(near(frames.at(-1)!.pulled, Math.hypot(...shoulderOffset(0, 0))) || frames.at(-1)!.pulled > 4);
});

test('a tree or a wall behind you pulls the camera in front of it', () => {
  const length = Math.hypot(...shoulderOffset(0, 0));
  const a = field();
  a.trees.push({ x: -THIRD_SIDE * 0.6, z: -THIRD_BACK * 0.6, y: 0, size: 1, kind: 'pine' });
  const treeFrames = walk(a, 0, 0.001);
  assert.ok(treeFrames.at(-1)!.pulled < length * 0.6, 'in front of the tree');
  const b = field();
  b.boxes.push({ x0: -5, x1: 5, z0: -10, z1: -2, h: 6, look: 'shed', tint: 0 });
  const wallFrames = walk(b, 0, 0.001);
  assert.ok(wallFrames.at(-1)!.camZ > -2, 'in front of the wall');
});

test('the view is 3rd person unless 1st was saved', () => {
  assert.equal(readView(null), 'third');
  assert.equal(readView('nonsense'), 'third');
  assert.equal(readView('third'), 'third');
  assert.equal(readView('first'), 'first');
});

test('triangle switches the view', () => {
  assert.deepEqual(newPresses(new Set(), new Set([BUTTON.triangle])), ['view']);
});
