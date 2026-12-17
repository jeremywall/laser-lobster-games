import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAR, idle, MG, PLAYER, SNIPER, SWAP_TIME, TARGET, World } from '../src/world.ts';
import type { Intent } from '../src/world.ts';

const DT = 1 / 60;
const run = (w: World, seconds: number, intent: Partial<Intent>) => {
  for (let i = 0; i < Math.round(seconds / DT); i++) w.step(DT, { ...idle(), ...intent });
};
/** A world with no randomness, so shots go dead straight. */
const still = () => new World(() => 0.5);

test('walking moves at running speed, and slower while scoped', () => {
  const w = still();
  const x = w.player.x;
  run(w, 1, { move: [1, 0] });
  assert.ok(Math.abs(w.player.x - x - PLAYER.speed) < 0.01);
  const x2 = w.player.x;
  run(w, 1, { move: [1, 0], scope: true });
  assert.ok(Math.abs(w.player.x - x2 - PLAYER.speed * PLAYER.scopedSpeed) < 0.01);
});

test('diagonals are no faster than straight lines', () => {
  const w = still();
  const { x, y } = w.player;
  run(w, 0.5, { move: [1, 1] });
  assert.ok(Math.hypot(w.player.x - x, w.player.y - y) <= PLAYER.speed * 0.5 + 0.01);
});

test('the machine gun fires at its rate while held', () => {
  const w = still();
  w.player.angle = Math.PI / 2;
  run(w, 1, { fire: true, aim: [0, 1] });
  assert.ok(Math.abs(w.stats.shots - MG.rate) <= 1, `fired ${w.stats.shots}`);
});

test('machine gun bullets wear a target down, and it comes back', () => {
  const w = still();
  const t = w.targets[0]!;
  w.player.x = t.x;
  w.player.y = t.y + 8;
  run(w, 2, { fire: true, aim: [0, -1] });
  assert.ok(w.stats.pops >= 1);
  assert.ok(w.stats.hits >= TARGET.hp);
  run(w, TARGET.respawn + 0.5, {});
  assert.equal(t.down, 0);
  assert.equal(t.hp, TARGET.hp);
});

test('the sniper hits straight away, then has to reload', () => {
  const w = still();
  const t = w.targets[0]!;
  w.player.x = t.x;
  w.player.y = t.y + 30;
  w.step(DT, { ...idle(), weapon: 'sniper', aim: [0, -1] });
  run(w, SWAP_TIME + 0.05, { aim: [0, -1] });
  w.step(DT, { ...idle(), fire: true, scope: true, aim: [0, -1] });
  assert.equal(w.stats.hits, 1);
  assert.equal(t.hp, TARGET.hp - SNIPER.damage);
  run(w, SNIPER.reload - 0.1, { fire: true, scope: true, aim: [0, -1] });
  assert.equal(w.stats.shots, 1);
  run(w, 0.2, { fire: true, scope: true, aim: [0, -1] });
  assert.equal(w.stats.shots, 2);
});

test('you can only get in the car when close, and get out beside it', () => {
  const w = still();
  w.step(DT, { ...idle(), car: true });
  assert.equal(w.inCar, false);
  w.player.x = w.car.x;
  w.player.y = w.car.y - 2;
  w.step(DT, { ...idle(), car: true });
  assert.equal(w.inCar, true);
  w.step(DT, { ...idle(), car: true });
  assert.equal(w.inCar, false);
  const gap = Math.hypot(w.player.x - w.car.x, w.player.y - w.car.y);
  assert.ok(gap > CAR.radius && gap <= CAR.enterRange);
});

test('the car speeds up, tops out, brakes and reverses', () => {
  const w = still();
  w.inCar = true;
  w.car.x = 10; w.car.y = 25; w.car.angle = 0;
  run(w, 1, { gas: 1 });
  assert.ok(w.car.vx > 10);
  run(w, 2.5, { gas: 1 });
  assert.ok(w.car.vx <= CAR.topSpeed);
  w.car.x = 10;
  run(w, 3, { gas: -1 });
  assert.ok(w.car.vx < 0, 'reversing');
  assert.ok(w.car.vx >= -CAR.reverseTop);
});

test('steering turns the car right, and the handbrake lets it slide', () => {
  const grip = still();
  const drift = still();
  for (const w of [grip, drift]) {
    w.inCar = true;
    w.car.x = 20; w.car.y = 25; w.car.angle = 0; w.car.vx = 15;
  }
  run(grip, 0.4, { gas: 1, steer: 1 });
  run(drift, 0.4, { gas: 1, steer: 1, handbrake: true });
  assert.ok(grip.car.angle > 0.5);
  const sideways = (w: World) => Math.abs(-Math.sin(w.car.angle) * w.car.vx + Math.cos(w.car.angle) * w.car.vy);
  assert.ok(sideways(drift) > sideways(grip) * 2);
});

test('the car bounces off walls instead of leaving the field', () => {
  const w = still();
  w.inCar = true;
  w.car.x = 70; w.car.y = 10; w.car.angle = 0; w.car.vx = 20;
  w.targets = [];
  run(w, 2, { gas: 1 });
  assert.ok(w.car.x <= 80 - CAR.radius);
});
