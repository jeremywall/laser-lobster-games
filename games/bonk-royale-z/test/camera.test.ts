import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rayHit } from '../src/arena.ts';
import type { Arena } from '../src/arena.ts';
import {
  AIM_BACK, AIM_SIDE, AIM_UP, blockedShot, crosshairAim, pullOut, readView, shoulderOffset, THIRD_BACK, THIRD_GAP, THIRD_INSIDE,
  THIRD_SIDE, THIRD_UP,
} from '../src/camera.ts';
import type { RayHit } from '../src/camera.ts';
import { BUTTON, CROUCH_BUTTONS, newPresses } from '../src/gamepad.ts';
import { hitPerson } from '../src/match.ts';
import { EYE } from '../src/physics.ts';
import { aimDirection } from '../src/shared.ts';
import { mapOf } from './maps.ts';

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
/** How wide someone is to a shot, as in match.ts. */
const HIT_RADIUS = 0.75;

test('the 3rd-person camera sits behind you, over your right shoulder and up', () => {
  // Facing +z, behind is -z and your right is -x.
  const [x, y, z] = shoulderOffset(0, 0);
  assert.ok(near(x, -THIRD_SIDE), `x ${x}`);
  assert.ok(near(y, THIRD_UP), `y ${y}`);
  assert.ok(near(z, -THIRD_BACK), `z ${z}`);
  // Facing +x, behind is -x and your right is +z.
  const [x2, , z2] = shoulderOffset(Math.PI / 2, 0);
  assert.ok(near(x2, -THIRD_BACK) && near(z2, THIRD_SIDE), `${x2}, ${z2}`);
  // Swapped, it's over your left shoulder.
  assert.ok(near(shoulderOffset(0, 0, 0, -1)[0], THIRD_SIDE));
});

test('looking up swings the camera down behind you, and looking down swings it up and over you', () => {
  const heights = [-1.2, -0.6, 0, 0.6, 1.2].map((pitch) => shoulderOffset(0, pitch)[1]);
  for (let i = 1; i < heights.length; i++) assert.ok(heights[i]! < heights[i - 1]!, `${heights}`);
  // Looking well down, it's over you; looking well up, it's below your eyes.
  assert.ok(heights[0]! > 2.5 && heights.at(-1)! < 0, `${heights}`);
  // Whatever the pitch, it's the same distance from your eyes, so you stay put on the screen.
  for (const pitch of [-1.2, -0.6, 0, 0.6, 1.2]) {
    assert.ok(near(Math.hypot(...shoulderOffset(0.7, pitch)), Math.hypot(THIRD_BACK, THIRD_SIDE, THIRD_UP)));
    // Seen from the camera, your eyes are THIRD_SIDE left, THIRD_UP down and THIRD_BACK ahead.
    const [x, y, z] = shoulderOffset(0.7, pitch).map((v) => -v) as [number, number, number];
    const f = aimDirection(0.7, pitch);
    assert.ok(near(x * f[0] + y * f[1] + z * f[2], THIRD_BACK), `ahead at pitch ${pitch}`);
    const r = [-Math.cos(0.7), 0, Math.sin(0.7)];
    assert.ok(near(x * r[0]! + z * r[2]!, -THIRD_SIDE), `across at pitch ${pitch}`);
  }
});

test('you stand left of the middle and low on the screen, clear of the crosshair', () => {
  // Through the 75° lens on a 16:9 screen, as a share of half the screen from the middle.
  const tall = Math.tan((75 / 2) * Math.PI / 180);
  const wide = tall * 16 / 9;
  const eyeX = -THIRD_SIDE / THIRD_BACK / wide;
  const eyeY = -THIRD_UP / THIRD_BACK / tall;
  assert.ok(eyeX < -0.2 && eyeX > -0.5, `your head is ${eyeX.toFixed(2)} across`);
  assert.ok(eyeY < -0.15 && eyeY > -0.5, `your head is ${eyeY.toFixed(2)} up`);
  // Your body (about 0.35 wide each side of the middle) stays clear of the crosshair.
  assert.ok(THIRD_SIDE - 0.35 > 0.5, 'clear of the middle');
  // The camera is high enough to see over cover your eyes can only just see over.
  assert.ok(THIRD_UP >= 0.5 && THIRD_UP < THIRD_BACK / 3);
  // Aiming, the camera's closer and tighter to your shoulder.
  const [ax, ay, az] = shoulderOffset(0, 0, 1);
  assert.ok(near(ax, -AIM_SIDE) && near(ay, AIM_UP) && near(az, -AIM_BACK));
  assert.ok(AIM_BACK < THIRD_BACK && AIM_SIDE < THIRD_SIDE && AIM_UP < THIRD_UP);
  assert.ok(Math.hypot(AIM_BACK, AIM_SIDE, AIM_UP) > THIRD_INSIDE, 'aiming, you still see yourself');
});

type Vec = { x: number; y: number; z: number };

/** Turns the view until the middle of the 3rd-person camera's view is on `target`. */
function lookAt(eye: Vec, target: Vec, zoom: number, side: number) {
  let yaw = 0;
  let pitch = 0;
  let cam = eye;
  for (let i = 0; i < 60; i++) {
    const [ox, oy, oz] = shoulderOffset(yaw, pitch, zoom, side);
    cam = { x: eye.x + ox, y: eye.y + oy, z: eye.z + oz };
    const dx = target.x - cam.x, dy = target.y - cam.y, dz = target.z - cam.z;
    yaw = Math.atan2(dx, dz);
    pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }
  return { yaw, pitch, cam };
}

/** A ray test against the field and some people in it, as the browser does it. */
function hitsIn(a: Arena, people: Vec[]): RayHit {
  return (o, d, far) => {
    let best = rayHit(a, o[0], o[1], o[2], d[0], d[1], d[2], far);
    for (const p of people) {
      const t = hitPerson(o, d, [p.x, p.y, p.z]);
      if (t !== null && t < best) best = t;
    }
    return best;
  };
}

test('the shot lands where the crosshair is, near and far', () => {
  const eye = { x: 0, y: EYE, z: 0 };
  const open = field();
  for (const zoom of [0, 1]) {
    for (const side of [1, -1]) {
      for (const range of [2, 3, 5, 10, 28, 50, 100, 150]) {
        for (const [across, up] of [[0, 0.9], [-1.5, 1.4], [2, 0.4]] as const) {
          // Someone `range` ahead, a bit to one side: the crosshair on their middle.
          const person = { x: across, y: 0, z: range };
          const spot = { x: across, y: up, z: range - HIT_RADIUS };
          const { yaw, pitch, cam } = lookAt(eye, spot, zoom, side);
          const hit = hitsIn(open, [person]);
          const aim = crosshairAim(eye, cam, yaw, pitch, hit);
          const shot = aimDirection(aim.yaw, aim.pitch);
          const t = hitPerson([eye.x, eye.y, eye.z], shot, [person.x, person.y, person.z]);
          assert.ok(t !== null, `missed someone ${range} away (${across}, ${up}), zoom ${zoom}, side ${side}`);
          assert.equal(blockedShot(eye, aim, hitsIn(open, [])), false);
        }
        // A wall `range` ahead: the shot lands right on the crosshair's spot.
        const a = field();
        a.boxes.push({ x0: -50, x1: 50, z0: range, z1: range + 1, h: 30, look: 'shed', tint: 0 });
        const { yaw, pitch, cam } = lookAt(eye, { x: 0.4, y: 1.2, z: range }, zoom, side);
        const aim = crosshairAim(eye, cam, yaw, pitch, hitsIn(a, []));
        const shot = aimDirection(aim.yaw, aim.pitch);
        const t = rayHit(a, eye.x, eye.y, eye.z, ...shot, 1000);
        const landed = [eye.x + shot[0] * t, eye.y + shot[1] * t, eye.z + shot[2] * t];
        const off = Math.hypot(landed[0]! - aim.point[0], landed[1]! - aim.point[1], landed[2]! - aim.point[2]);
        assert.ok(off < 1e-6, `${off} off on a wall ${range} away`);
        // And the crosshair's spot is where the camera's middle is looking.
        const cross = aimDirection(yaw, pitch);
        const to = [aim.point[0] - cam.x, aim.point[1] - cam.y, aim.point[2] - cam.z];
        const along = to[0]! * cross[0] + to[1]! * cross[1] + to[2]! * cross[2];
        assert.ok(near(along, Math.hypot(...to)), 'on the crosshair');
      }
    }
  }
});

test('with nothing to hit, you aim at a spot far out along the crosshair', () => {
  const eye = { x: 0, y: EYE, z: 0 };
  const [ox, oy, oz] = shoulderOffset(0, 0.3);
  const aim = crosshairAim(eye, { x: ox, y: EYE + oy, z: oz }, 0, 0.3, hitsIn(field(), []));
  // Within a fraction of a degree of the view.
  assert.ok(Math.abs(aim.yaw) < 0.005 && Math.abs(aim.pitch - 0.3) < 0.005, `${aim.yaw}, ${aim.pitch}`);
});

test('a wall at your back never becomes the thing you aim at', () => {
  const a = field();
  a.boxes.push({ x0: -5, x1: 5, z0: -3, z1: -1, h: 6, look: 'shed', tint: 0 });
  const eye = { x: 0, y: EYE, z: 0 };
  const [ox, oy, oz] = shoulderOffset(0, 0);
  const aim = crosshairAim(eye, { x: ox, y: EYE + oy, z: oz }, 0, 0, hitsIn(a, []));
  assert.ok(aim.point[2] > 100 && Math.abs(aim.yaw) < 0.01, `aimed at ${aim.point}`);
});

test('behind low cover the camera sees over, the shot hits the cover', () => {
  const eye = { x: 0, y: EYE, z: 0 };
  const person = { x: 0, y: 0, z: 15 };
  const { yaw, pitch, cam } = lookAt(eye, { x: 0, y: 0.9, z: 15 - HIT_RADIUS }, 0, 1);
  // A wall just lower than your eyes, right in front of you.
  const a = field();
  a.boxes.push({ x0: -5, x1: 5, z0: 1, z1: 1.5, h: EYE - 0.05, look: 'shed', tint: 0 });
  const hit = hitsIn(a, [person]);
  const aim = crosshairAim(eye, cam, yaw, pitch, hit);
  assert.ok(aim.reach > 13, 'the camera sees over the wall to them');
  const world: RayHit = (o, d, far) => rayHit(a, o[0], o[1], o[2], d[0], d[1], d[2], far);
  assert.equal(blockedShot(eye, aim, world), true);
  const shot = aimDirection(aim.yaw, aim.pitch);
  assert.ok(hit([eye.x, eye.y, eye.z], shot, 100) < 1.6, 'the shot stops at the wall');
  // Without the wall, it isn't blocked.
  const open = field();
  const clear = crosshairAim(eye, cam, yaw, pitch, hitsIn(open, [person]));
  assert.equal(blockedShot(eye, clear, (o, d, far) => rayHit(open, o[0], o[1], o[2], d[0], d[1], d[2], far)), false);
});

test('a wall behind you pulls the camera in at once, and it eases back out', () => {
  assert.equal(pullOut(3, 1.5, 3.3, 0.016), 1.5 - THIRD_GAP);
  const out = pullOut(1, 10, 3.3, 0.016);
  assert.ok(out > 1 && out < 3.3, `out ${out}`);
  assert.equal(pullOut(1, 0, 3.3, 0.016), 0.2);
});

/** An empty, flat field: nothing in it but what a test adds. */
function field(): Arena {
  const a = { ...mapOf('suburbs', 1) };
  a.boxes = [];
  a.hills = [];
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
  // A porch roof 2 up (above your eyes but below the camera), from 1 behind where you start back to 8 behind.
  a.boxes.push({ x0: -5, x1: 5, z0: -8, z1: -1, y: 2, h: 3, look: 'shed', tint: 0 });
  const frames = walk(a, -0.5, 12);
  for (const f of frames) {
    if (f.camZ > -8 && f.camZ < -1) assert.ok(f.camY < 2, `camera at ${f.camY.toFixed(2)} under the porch`);
  }
  assert.ok(frames[0]!.pulled < Math.hypot(...shoulderOffset(0, 0)) - 0.5, 'pulled in under the porch');
  // Walking away, the camera only ever moves out, never back in and out again.
  for (let i = 1; i < frames.length; i++) {
    assert.ok(frames[i]!.pulled >= frames[i - 1]!.pulled - 1e-9, `jittered at z ${frames[i]!.z.toFixed(2)}`);
  }
  assert.ok(frames.at(-1)!.pulled > Math.hypot(...shoulderOffset(0, 0)) - THIRD_GAP - 0.05, 'all the way back out');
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

test('on a controller R3 crouches (it slides) instead of swapping shoulders', () => {
  assert.deepEqual(newPresses(new Set(), new Set([BUTTON.r3])), []);
  assert.ok(CROUCH_BUTTONS.includes(BUTTON.r3));
  assert.ok(CROUCH_BUTTONS.includes(BUTTON.circle));
});
