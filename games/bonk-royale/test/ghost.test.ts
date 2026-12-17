import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groundAt } from '../src/arena.ts';
import { cuesFor } from '../src/cues.ts';
import {
  floatGhost, GHOST_COOLDOWN, GHOST_DELAY, GHOST_HIGH, GHOST_LOW, GHOST_SPEED, GIFT_HEAL, PIE_AGAIN, PIE_LASTS, PIE_SPEED, trickCharge,
} from '../src/ghost.ts';
import { Match } from '../src/match.ts';
import { MAX_HP, PICKUPS } from '../src/shared.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) match.tick();
}

/** A match on the city map with nothing in the way, and no surprises. */
function fight(...ids: string[]) {
  const match = new Match(ids, seeded(1));
  match.useMap('city', 7);
  match.ufoAt = match.chickenAt = match.discoAt = match.lowGravityAt = Infinity;
  match.arena!.boxes = [];
  match.arena!.trees = [];
  match.arena!.hills = [];
  match.arena!.pickups = [];
  match.arena!.pads = [];
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  return match;
}
function put(match: Match, id: string, x: number, z: number) {
  Object.assign(match.players.find((p) => p.id === id)!, { x, z, y: 0, vy: 0, gliding: false, past: [] });
}
const who = (match: Match, id: string) => match.players.find((p) => p.id === id)!;
/** Knocks someone out (as the zone would), then waits until they're a ghost. */
function haunt(match: Match, id: string) {
  const p = who(match, id);
  p.hp = 1;
  match['hurt'](p, 5, 'zone', -1);
  run(match, GHOST_DELAY + 0.1);
}
/** Keeps a ghost's (or anyone's) controls held for a while. */
function steer(match: Match, id: string, move: [number, number], aim: [number, number], seconds: number, rise = 0) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    match.input(id, move, aim, false, 0, 0, false, rise);
    match.tick();
  }
}

test('knocked-out players come back as a ghost where they went out, after the puff of smoke', () => {
  const match = fight('a', 'b', 'c');
  put(match, 'a', 10, 20);
  const a = who(match, 'a');
  a.hp = 1;
  match['hurt'](a, 5, 'zone', -1);
  assert.equal(a.alive, false);
  run(match, GHOST_DELAY - 0.2);
  assert.equal(match.view().players.find((p) => p.id === 'a')!.ghost, false, 'not straight away');
  run(match, 0.3);
  const view = match.view().players.find((p) => p.id === 'a')!;
  assert.equal(view.ghost, true);
  assert.equal(view.alive, false);
  assert.deepEqual([view.x, view.z], [10, 20]);
  assert.ok(Math.abs(view.y - GHOST_LOW) < 0.01, `floats ${view.y} up`);
  assert.equal(view.trick, 0, 'its first trick is ready straight away');
});

test('bots and solo players never become ghosts', () => {
  const match = fight('a', 'bot', 'c');
  match.noGhosts.add('bot');
  haunt(match, 'bot');
  assert.equal(who(match, 'bot').ghost, false);

  const solo = fight('me');
  const me = who(solo, 'me');
  me.hp = 1;
  solo['hurt'](me, 5, 'zone', -1);
  run(solo, GHOST_DELAY + 0.1);
  assert.equal(me.ghost, false);
});

test('ghosts float a little faster than walking, through walls, between their lowest and highest', () => {
  const match = new Match(['a', 'b', 'c'], seeded(2));
  match.useMap('city', 7);
  match.ufoAt = match.chickenAt = Infinity;
  while (match.phase !== 'play') match.tick();
  haunt(match, 'a');
  const a = who(match, 'a');
  const start = { x: a.x, z: a.z };
  // Straight ahead for 6 s, across a city full of buildings.
  steer(match, 'a', [0, 1], [0, 0], 6);
  assert.ok(Math.abs(a.z - start.z - GHOST_SPEED * 6) < 0.6, `went ${a.z - start.z}`);
  steer(match, 'a', [0, 0], [0, 0], 10, 1);
  assert.ok(Math.abs(a.y - groundAt(match.arena!, a.x, a.z) - GHOST_HIGH) < 0.01, 'no higher than GHOST_HIGH');
  steer(match, 'a', [0, 0], [0, 0], 10, -1);
  assert.ok(Math.abs(a.y - groundAt(match.arena!, a.x, a.z) - GHOST_LOW) < 0.01, 'no lower than GHOST_LOW');
});

test('floatGhost keeps a ghost over the map', () => {
  const match = fight('a', 'b');
  const g = { x: 205, y: 2, z: 0 };
  for (let i = 0; i < 100; i++) floatGhost(match.arena!, g, [1, 0], 0, 0.05);
  assert.ok(g.x <= 210);
});

test("ghosts can't be hurt by shots, rockets or the zone, and never win", () => {
  const match = fight('a', 'b', 'c');
  put(match, 'a', 0, 0);
  put(match, 'b', 0, 10);
  put(match, 'c', 40, 40);
  haunt(match, 'b');
  const b = who(match, 'b');
  assert.equal(b.ghost, true);
  // Float down in front of a's gun, and get shot at.
  Object.assign(b, { x: 0, z: 10, y: 0 });
  who(match, 'a').owned = 0b1111;
  for (const weapon of [0, 2, 3]) {
    who(match, 'a').weapon = weapon;
    for (let i = 0; i < 20; i++) {
      match.input('a', [0, 0], [0, 0], true, 0, 0);
      match.tick();
    }
  }
  assert.equal(match.view().hits.filter(([, on]) => on === 'b').length, 0);
  assert.equal(b.place, 3, 'still in the place they went out in');
  // Far outside the zone, for a long time.
  match.playTime = 300;
  Object.assign(b, { x: 200, z: 200 });
  run(match, 1);
  assert.equal(b.ghost, true);
  assert.equal(b.alive, false);
  // When the last one standing is decided, the ghost doesn't count.
  const c = who(match, 'c');
  c.hp = 1;
  match['hurt'](c, 5, 'zone', -1);
  run(match, 0.1);
  assert.equal(match.phase, 'done');
  assert.deepEqual(match.winnerIds(), ['a']);
});

test('one trick every GHOST_COOLDOWN, a gift or a pie', () => {
  const match = fight('a', 'b', 'c');
  haunt(match, 'a');
  match.trick('a', 'gift');
  match.tick();
  assert.equal(match.drops.filter((d) => d.kind === 'gift').length, 1);
  assert.ok(Math.abs(match.view().players.find((p) => p.id === 'a')!.trick - (GHOST_COOLDOWN - 0.05)) < 0.06);
  // Not again until the cooldown's up, whichever trick it is.
  match.trick('a', 'pie');
  match.trick('a', 'gift');
  match.tick();
  assert.equal(match.pies.length, 0);
  assert.equal(match.drops.filter((d) => d.kind === 'gift').length, 1);
  run(match, GHOST_COOLDOWN - 0.2);
  match.trick('a', 'pie');
  assert.equal(match.pies.length, 0, 'still not quite ready');
  run(match, 0.2);
  match.trick('a', 'pie');
  assert.equal(match.pies.length, 1);
});

test("players still in can't play tricks, and nor can ghosts outside the fight", () => {
  const match = fight('a', 'b', 'c');
  match.trick('a', 'gift');
  match.trick('a', 'pie');
  assert.equal(match.pies.length + match.drops.length, 0);
});

test('a gift falls to the ground below the ghost and gives anyone still in GIFT_HEAL health', () => {
  const match = fight('a', 'b', 'c');
  put(match, 'a', 30, 30);
  haunt(match, 'a');
  steer(match, 'a', [0, 0], [0, 0], 1, 1);
  const a = who(match, 'a');
  assert.ok(a.y > GHOST_LOW + 5, 'floating up high');
  match.trick('a', 'gift');
  run(match, 3);
  const gift = match.drops.find((d) => d.kind === 'gift')!;
  assert.ok(Math.abs(gift.y) < 0.01 && Math.abs(gift.x - 30) < 0.01 && Math.abs(gift.z - 30) < 0.01, 'landed right below');
  assert.equal(match.view().drops.find((d) => d[0] === gift.id)![1], PICKUPS.indexOf('gift'));
  // The ghost itself can't take it.
  assert.ok(match.drops.includes(gift));
  // Someone at full health leaves it, someone hurt takes it.
  const b = who(match, 'b');
  put(match, 'b', 30, 30);
  run(match, 0.1);
  assert.ok(match.drops.includes(gift));
  b.hp = 50;
  run(match, 0.1);
  assert.equal(b.hp, 50 + GIFT_HEAL);
  assert.ok(!match.drops.includes(gift));
  assert.ok(GIFT_HEAL < MAX_HP / 2);
});

test('a pie does no damage, splats the first person it reaches, and nobody is pied again for PIE_AGAIN', () => {
  const match = fight('a', 'b', 'c', 'd');
  put(match, 'a', 0, 0);
  put(match, 'b', 0, 8);
  put(match, 'c', 0, 14);
  put(match, 'd', 60, 60);
  haunt(match, 'a');
  const a = who(match, 'a');
  // Aim down a little at c's chest, from the ghost's eyes: b is in the way.
  const pitch = -Math.atan2(a.y + 1.2 - 1, 14);
  const splats: [string, string][] = [];
  const watch = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 20); i++) {
      match.input('a', [0, 0], [0, pitch], false, 0, 0);
      match.tick();
      splats.push(...match.view().splats);
    }
  };
  match.input('a', [0, 0], [0, pitch], false, 0, 0);
  match.trick('a', 'pie');
  watch(1.5);
  assert.deepEqual(splats, [['a', 'b']]);
  assert.equal(who(match, 'b').hp, MAX_HP, 'no damage');
  assert.equal(match.pies.length, 0);
  // Next pie: b was pied lately, so it flies past b and hits c behind.
  a.trickAt = match.now;
  match.trick('a', 'pie');
  splats.length = 0;
  watch(2);
  assert.deepEqual(splats, [['a', 'c']]);
  // Both now safe: the next pie flies past them both and lands harmlessly.
  a.trickAt = match.now;
  match.trick('a', 'pie');
  splats.length = 0;
  let missed = false;
  for (let i = 0; i < Math.round(PIE_LASTS * 20) + 5; i++) {
    match.input('a', [0, 0], [0, pitch], false, 0, 0);
    match.tick();
    splats.push(...match.view().splats);
    if (match.view().misses.length > 0) missed = true;
  }
  assert.deepEqual(splats, []);
  assert.ok(missed);
  // Once PIE_AGAIN has passed, b can be pied again.
  run(match, PIE_AGAIN);
  a.trickAt = match.now;
  match.trick('a', 'pie');
  splats.length = 0;
  watch(1.5);
  assert.deepEqual(splats, [['a', 'b']]);
});

test('pies splat on walls', () => {
  const match = fight('a', 'b', 'c');
  put(match, 'a', 0, 0);
  put(match, 'b', 0, 20);
  match.arena!.boxes = [{ x0: -5, x1: 5, z0: 8, z1: 9, h: 10, look: 'rock', tint: 0 }];
  haunt(match, 'a');
  match.input('a', [0, 0], [0, 0], false, 0, 0);
  match.trick('a', 'pie');
  const splats: unknown[] = [];
  let missAt = -1;
  for (let i = 0; i < 40; i++) {
    match.tick();
    splats.push(...match.view().splats);
    const miss = match.view().misses[0];
    if (miss) missAt = miss[2];
  }
  assert.deepEqual(splats, []);
  assert.ok(Math.abs(missAt - 8) < 0.1, `splatted at ${missAt}`);
  assert.ok(PIE_SPEED * PIE_LASTS > 20, 'it would have reached b');
});

test('browsers hear a ghost appear, a gift, a pie and a splat', () => {
  const match = fight('a', 'b', 'c');
  put(match, 'a', 0, 0);
  put(match, 'b', 0, 6);
  const a = who(match, 'a');
  a.hp = 1;
  match['hurt'](a, 5, 'zone', -1);
  let before = match.view();
  let after = before;
  let spooked = false;
  for (let i = 0; i < Math.round((GHOST_DELAY + 0.1) * 20); i++) {
    before = match.view();
    match.tick();
    after = match.view();
    if (cuesFor(before, after, 'a').includes('ghost')) spooked = true;
  }
  assert.ok(spooked);
  before = match.view();
  match.trick('a', 'gift');
  match.tick();
  after = match.view();
  assert.ok(cuesFor(before, after, 'a').includes('gift'));
  assert.ok(cuesFor(before, after, 'b').includes('gift'), 'heard nearby');
  a.trickAt = match.now;
  match.input('a', [0, 0], [0, -0.35], false, 0, 0);
  before = match.view();
  match.trick('a', 'pie');
  match.tick();
  after = match.view();
  assert.ok(cuesFor(before, after, 'a').includes('pie'));
  let pied = false;
  for (let i = 0; i < 20 && !pied; i++) {
    before = match.view();
    match.tick();
    pied = cuesFor(before, match.view(), 'b').includes('pied');
  }
  assert.ok(pied);
});

test('the trick ring fills from empty to ready over the cooldown', () => {
  assert.equal(trickCharge(GHOST_COOLDOWN), 0);
  assert.equal(trickCharge(GHOST_COOLDOWN / 2), 0.5);
  assert.equal(trickCharge(0), 1);
});
