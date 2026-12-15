import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import { Match, RELOAD } from '../src/match.ts';
import { ARENA, HEARTS } from '../src/shared.ts';
import type { Power } from '../src/shared.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
}

function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) match.tick();
}

/** A match that's already playing, with no power-ups. Apes stand in a row facing +x, z apart by 6. */
function quiet(...ids: string[]) {
  const match = new Match(ids, seeded(1));
  (match as any).spawn = () => {};
  while (match.phase !== 'play') match.tick();
  match.apes.forEach((a, i) => { a.x = -20; a.z = -10 + i * 6; a.angle = 0; a.powers.clear(); });
  return match;
}
const give = (match: Match, i: number, power: Power) => match.apes[i]!.powers.set(power, Infinity);

test('a poop hits the first ape in its way and costs a heart', () => {
  const match = quiet('a', 'b');
  match.apes[1]!.x = 0;
  match.apes[1]!.z = -10;
  match.apes[0]!.z = -10;
  match.throw('a');
  run(match, 1);
  assert.equal(match.apes[1]!.hearts, HEARTS - 1);
  assert.equal(match.poops.length, 0);
});

test('you can only throw once per reload', () => {
  const match = quiet('a', 'b');
  match.throw('a');
  match.throw('a');
  assert.equal(match.poops.length, 1);
  const first = match.poops[0]!.id;
  run(match, RELOAD + 0.1);
  match.throw('a');
  assert.equal(match.poops.filter((p) => p.id !== first).length, 1);
});

test('a throw bends toward a nearby ape, but not a far-off one', () => {
  const match = quiet('a', 'b');
  match.apes[0]!.z = -10;
  match.apes[1]!.x = 10;
  match.apes[1]!.z = -7; // About 0.1 radians off the way a faces.
  match.throw('a');
  assert.ok(Math.abs(match.poops[0]!.angle - Math.atan2(3, 30)) < 0.001);
  const far = quiet('a', 'b');
  far.apes[0]!.z = -10;
  far.apes[1]!.x = 10;
  far.apes[1]!.z = 10;
  far.throw('a');
  assert.equal(far.poops[0]!.angle, 0);
});

test('after a splat you are safe for a moment', () => {
  const match = quiet('a', 'b', 'c');
  match.apes[1]!.x = -10;
  match.apes[1]!.z = match.apes[0]!.z;
  match.throw('a');
  run(match, 0.4);
  assert.equal(match.apes[1]!.hearts, HEARTS - 1);
  match.apes[0]!.reloadAt = 0;
  match.throw('a');
  run(match, 0.4);
  assert.equal(match.apes[1]!.hearts, HEARTS - 1);
});

test('a coconut shield blocks one splat', () => {
  const match = quiet('a', 'b');
  match.apes[1]!.x = -10;
  match.apes[1]!.z = match.apes[0]!.z;
  give(match, 1, 'shield');
  match.throw('a');
  run(match, 0.4);
  assert.equal(match.apes[1]!.hearts, HEARTS);
  assert.ok(!match.apes[1]!.powers.has('shield'));
});

test('triple toss throws three poops', () => {
  const match = quiet('a', 'b');
  give(match, 0, 'triple');
  match.throw('a');
  assert.equal(match.poops.length, 3);
});

test('losing every heart puts you out, and the last ape wins the round', () => {
  const match = quiet('a', 'b');
  match.apes[1]!.x = -10;
  match.apes[1]!.z = match.apes[0]!.z;
  for (let i = 0; i < HEARTS; i++) {
    match.apes[0]!.reloadAt = 0;
    match.apes[1]!.safeUntil = 0;
    match.throw('a');
    run(match, 0.3);
  }
  assert.equal(match.phase, 'roundOver');
  assert.deepEqual(match.apes.map((a) => a.score), [1, 0]);
});

test('walking and turning follow the steering, and stop when the player goes quiet', () => {
  const match = quiet('a', 'b');
  const [x, z] = [match.apes[0]!.x, match.apes[0]!.z];
  match.steer('a', 0, 1);
  run(match, 0.5);
  assert.ok(match.apes[0]!.x > x + 4 && Math.abs(match.apes[0]!.z - z) < 0.01);
  match.steer('a', 1, 0);
  run(match, 0.5);
  assert.ok(match.apes[0]!.angle > 0.9);
  const stopped = match.apes[0]!.angle;
  run(match, 2);
  assert.ok(match.apes[0]!.angle < stopped + 3);
  const at = match.apes[0]!.angle;
  run(match, 1);
  assert.equal(match.apes[0]!.angle, at);
});

test('apes cannot leave the ground', () => {
  const match = quiet('a', 'b');
  match.steer('a', 0, 1);
  for (let i = 0; i < 60; i++) {
    match.steer('a', 0, 1);
    run(match, 0.5);
  }
  const a = match.apes[0]!;
  assert.ok(Math.hypot(a.x, a.z) <= ARENA);
});

test('the storm shrinks the circle and hurts apes outside it', () => {
  const match = quiet('a', 'b');
  assert.equal(match.safeRadius, ARENA);
  match.apes[0]!.x = match.apes[0]!.z = 0;
  match.apes[1]!.x = match.apes[1]!.z = 0.5;
  run(match, 35 + 90);
  assert.ok(match.safeRadius < 8);
  match.apes[0]!.x = 20;
  match.apes[0]!.z = 0;
  match.apes[1]!.x = 0;
  match.apes[1]!.z = 0;
  run(match, 11);
  assert.equal(match.apes[0]!.alive, false);
  assert.equal(match.apes[1]!.alive, true);
});

test('power-ups can be picked up', () => {
  const match = quiet('a', 'b');
  match.pickups.push({ id: 99, power: 'fast', x: -20, z: -10, until: 999 });
  run(match, 0.1);
  assert.ok(match.apes[0]!.powers.has('fast'));
  assert.equal(match.pickups.length, 0);
});

test('a heart power-up does nothing for someone with full hearts, then restores one', () => {
  const match = quiet('a', 'b');
  match.apes[0]!.hearts = 2;
  match.pickups.push({ id: 99, power: 'heal', x: -20, z: -10, until: 999 });
  run(match, 0.1);
  assert.equal(match.apes[0]!.hearts, 3);
});

test('three rounds, then the best total wins', () => {
  const match = new Match(['a', 'b'], seeded(2));
  let finishedRounds = 0;
  let last = 0;
  for (let i = 0; i < 20 * 3000 && !match.finished; i++) {
    if (match.phase === 'play') {
      match.apes[1]!.hearts = 0;
      match.apes[1]!.alive = false;
      match.apes[1]!.outAt = (match as any).now;
    }
    match.tick();
    if (match.round !== last) { last = match.round; finishedRounds++; }
  }
  assert.ok(match.finished);
  assert.equal(finishedRounds, 3);
  assert.deepEqual(match.winnerIds(), ['a']);
});

test('the game ends early when only one player is left', () => {
  const match = new Match(['a', 'b'], seeded(3));
  match.leave('b');
  for (let i = 0; i < 20 * 60 && !match.finished; i++) match.tick();
  assert.ok(match.finished);
  assert.equal(match.round, 1);
});

test('bots play a whole game without trouble, and someone gets splatted', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const match = new Match(ids, seeded(4));
  const bots = ids.map((id, i) => new Bot(id, seeded(10 + i)));
  let splats = 0;
  let before = match.view();
  for (let i = 0; i < 20 * 900 && !match.finished; i++) {
    bots.forEach((b) => b.think(match));
    match.tick();
    const after = match.view();
    if (after.round === before.round) {
      splats += after.apes.filter((a, k) => a.hearts < before.apes[k]!.hearts).length;
    }
    before = after;
  }
  assert.ok(match.finished);
  assert.ok(splats > 3);
});

test('cues notice throws, splats and the storm', () => {
  const match = quiet('a', 'b');
  match.apes[1]!.x = -10;
  match.apes[1]!.z = match.apes[0]!.z;
  const before = match.view();
  match.throw('a');
  assert.ok(cuesFor(before, match.view(), 'a').includes('throw'));
  const mid = match.view();
  run(match, 0.4);
  assert.ok(cuesFor(mid, match.view(), 'b').includes('splatMe'));
  assert.ok(cuesFor(mid, match.view(), 'a').includes('splatFriend'));
});
