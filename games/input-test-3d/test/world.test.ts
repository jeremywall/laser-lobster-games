import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAR, CRATE, idle, lookDir, MG, PITCH_LIMIT, PLAYER, rayBox, SNIPER, SWAP_TIME, TARGET, World } from '../src/world.ts';
import type { Intent } from '../src/world.ts';

const DT = 1 / 60;
const run = (w: World, seconds: number, intent: Partial<Intent>) => {
  for (let i = 0; i < Math.round(seconds / DT); i++) w.step(DT, { ...idle(), ...intent });
};
/** A world with no randomness, so shots go dead straight. */
const still = () => new World(() => 0.5);
/** Stands the player `back` metres from a target, looking straight at its middle. */
const facing = (w: World, back: number) => {
  const t = w.targets[0]!;
  Object.assign(w.player, { x: t.x, y: t.y + back, yaw: -Math.PI / 2 });
  w.player.pitch = Math.atan2(TARGET.height - PLAYER.eye + 0.1, back);
  return t;
};

test('moving is relative to where you look', () => {
  const w = still();
  w.player.yaw = Math.PI / 2; // facing +y
  const { x, y } = w.player;
  run(w, 1, { move: [0, -1] });
  assert.ok(Math.abs(w.player.y - y - PLAYER.speed) < 0.01, 'forward goes the way you face');
  assert.ok(Math.abs(w.player.x - x) < 0.01);
  run(w, 0.5, { move: [1, 0] });
  assert.ok(w.player.x < x - 1, 'facing +y, right is -x');
});

test('sprinting is faster, only forward, and scoping is slower', () => {
  const w = still();
  const x = w.player.x;
  run(w, 1, { move: [0, -1], sprint: true });
  assert.ok(Math.abs(w.player.x - x - PLAYER.speed * PLAYER.sprint) < 0.01);
  const x2 = w.player.x;
  run(w, 1, { move: [0, -1], sprint: true, scope: true });
  assert.ok(Math.abs(w.player.x - x2 - PLAYER.speed * PLAYER.scopedSpeed) < 0.01);
  const y = w.player.y;
  run(w, 0.5, { move: [1, 0], sprint: true });
  assert.ok(Math.abs(w.player.y - y - PLAYER.speed * 0.5) < 0.01, 'no sprinting sideways');
});

test('looking turns you, and you can only look so far up or down', () => {
  const w = still();
  run(w, 0.1, { look: [0.1, 0.5] });
  assert.ok(w.player.yaw > 0.5);
  assert.equal(w.player.pitch, PITCH_LIMIT);
  run(w, 0.1, { look: [0, -1] });
  assert.equal(w.player.pitch, -PITCH_LIMIT);
});

test('jumping goes up and comes back down, once per landing', () => {
  const w = still();
  w.step(DT, { ...idle(), jump: true });
  assert.ok(!w.player.onGround);
  let top = 0;
  for (let i = 0; i < 120; i++) {
    w.step(DT, idle());
    top = Math.max(top, w.player.z);
  }
  const expected = (PLAYER.jump * PLAYER.jump) / (2 * PLAYER.gravity);
  assert.ok(Math.abs(top - expected) < 0.1, `peaked at ${top}`);
  assert.equal(w.player.z, 0);
  assert.ok(w.player.onGround);
  assert.equal(w.stats.jumps, 1);
});

test('crates block walking, and you can jump up the staircase to the top', () => {
  const w = still();
  const [low, , tall] = w.crates;
  Object.assign(w.player, { x: low!.x - 2, y: low!.y, yaw: 0 });
  run(w, 1, { move: [0, -1] });
  assert.ok(w.player.x < low!.x - CRATE.size / 2, 'stopped by the first crate');
  assert.equal(w.player.z, 0);
  // Jump forward up each step, until standing on the top one.
  const top = tall!.layers * CRATE.layer;
  for (let i = 0; i < 600 && !(w.player.onGround && w.player.z === top); i++) {
    // Let go of forward once over the top crate, as you would.
    const over = w.player.x > tall!.x - 0.3;
    w.step(DT, { ...idle(), move: [0, over ? 0 : -1], jump: !over });
  }
  assert.equal(w.player.z, top, `stood ${w.player.z} m up`);
  assert.ok(w.player.onGround);
  // And walk off the far side.
  run(w, 1.5, { move: [0, -1] });
  assert.equal(w.player.z, 0);
});

test('the machine gun fires at its rate while held', () => {
  const w = still();
  run(w, 1, { fire: true });
  assert.ok(Math.abs(w.stats.shots - MG.rate) <= 1, `fired ${w.stats.shots}`);
});

test('machine gun bullets fly to a target, wear it down, and it comes back', () => {
  const w = still();
  const t = facing(w, 8);
  run(w, 2, { fire: true });
  assert.equal(t.down > 0 || w.stats.pops > 0, true, `hits ${w.stats.hits}`);
  assert.equal(w.stats.pops, 1);
  run(w, TARGET.respawn + 0.1, {});
  assert.equal(t.down, 0);
  assert.equal(t.hp, TARGET.hp);
});

test('shots looking over a target miss it', () => {
  const w = still();
  facing(w, 8);
  w.player.pitch = 0.5;
  run(w, 1, { fire: true });
  assert.equal(w.stats.hits, 0);
});

test('the sniper hits at once, then reloads', () => {
  const w = still();
  const t = facing(w, 30);
  w.step(DT, { ...idle(), weapon: 'sniper' });
  run(w, SWAP_TIME + 0.05, {});
  w.step(DT, { ...idle(), fire: true, scope: true });
  assert.equal(t.hp, TARGET.hp - SNIPER.damage);
  assert.equal(w.traces.length, 1);
  run(w, SNIPER.reload - 0.1, { fire: true, scope: true });
  assert.equal(w.stats.shots, 1, 'still reloading');
  run(w, 0.2, { fire: true, scope: true });
  assert.equal(t.down > 0, true);
});

test('crates stop shots', () => {
  const w = still();
  const c = w.crates[0]!;
  // Behind the crate, a target can't be hit through it.
  const t = w.targets[0]!;
  Object.assign(t, { x: c.x + 4, y: c.y });
  Object.assign(w.player, { x: c.x - 3, y: c.y, yaw: 0, pitch: -0.25 });
  w.weapon = 'sniper';
  w.step(DT, { ...idle(), fire: true, scope: true });
  assert.equal(t.hp, TARGET.hp);
  assert.ok(w.traces[0]!.to.x <= c.x - CRATE.size / 2 + 0.01);
});

test('in third person, shots go where the camera is looking', () => {
  const w = still();
  const t = facing(w, 20);
  // A camera off to the right and above, looking the same way, has its own aim point.
  const dir = lookDir(w.player.yaw, w.player.pitch);
  const p = w.eye;
  w.aimFrom = { x: p.x + 0.6, y: p.y + 3, z: p.z + 0.25 };
  const hit = w.cast(w.aimFrom, dir, 200);
  w.weapon = 'sniper';
  w.step(DT, { ...idle(), fire: true, scope: true });
  const end = w.traces[0]!.to;
  const aim = { x: w.aimFrom.x + dir.x * hit.dist, y: w.aimFrom.y + dir.y * hit.dist, z: w.aimFrom.z + dir.z * hit.dist };
  assert.ok(Math.hypot(end.x - aim.x, end.y - aim.y, end.z - aim.z) < 1, 'the shot lands under the crosshair');
  assert.ok(t.hp <= TARGET.hp);
});

test('rays enter boxes from outside and miss from inside', () => {
  const lo = { x: 0, y: 0, z: 0 };
  const hi = { x: 1, y: 1, z: 1 };
  assert.ok(Math.abs(rayBox({ x: -2, y: 0.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, lo, hi) - 2) < 1e-9);
  assert.equal(rayBox({ x: -2, y: 2, z: 0.5 }, { x: 1, y: 0, z: 0 }, lo, hi), Infinity);
  assert.equal(rayBox({ x: 0.5, y: 0.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, lo, hi), Infinity);
});

test('getting in and driving the car', () => {
  const w = still();
  w.player.x = w.car.x - 2;
  w.player.y = w.car.y;
  w.step(DT, { ...idle(), car: true });
  assert.ok(w.inCar);
  run(w, 1.5, { gas: 1 });
  assert.ok(w.carSpeed > 15);
  run(w, 3, { gas: -1 });
  assert.ok(w.car.vx < 0, 'brakes, then reverses');
  w.step(DT, { ...idle(), car: true });
  assert.ok(!w.inCar);
  assert.equal(w.player.z, 0);
  assert.ok(Math.hypot(w.player.x - w.car.x, w.player.y - w.car.y) > CAR.radius);
});

test("you can't shoot from the car, and shots don't go through it", () => {
  const w = still();
  Object.assign(w.player, { x: w.car.x - 6, y: w.car.y, yaw: 0, pitch: -0.05 });
  w.weapon = 'sniper';
  w.step(DT, { ...idle(), fire: true, scope: true });
  assert.ok(w.traces[0]!.to.x <= w.car.x - CAR.length / 2 + 0.01);
});
