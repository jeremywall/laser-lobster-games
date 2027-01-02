import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildArena, isFree, MAP_KINDS, PAD_RADIUS, padAt, trunkRadius } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import { Match } from '../src/match.ts';
import { CHUTE_OPENS, GLIDE_FALL, GRAVITY, LAUNCH, PAD_COOLDOWN, stepFlight } from '../src/physics.ts';
import type { Body, Flight } from '../src/physics.ts';
import { MAX_HP } from '../src/shared.ts';
import { giveGuns } from './guns.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** A fight on an empty field with one bounce pad in the middle. */
function field(...ids: string[]) {
  const match = new Match(ids, seeded(3));
  match.useMap('city', 11);
  match.ufoAt = match.chickenAt = Infinity;
  match.squatchAt = Infinity;
  const arena = match.arena!;
  Object.assign(arena, { boxes: [], trees: [], hills: [], valleys: [], pickups: [], pads: [{ x: 0, z: 0 }] });
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  giveGuns(match.players);
  return match;
}
function put(match: Match, i: number, x: number, z: number) {
  Object.assign(match.players[i]!, { x, z, y: 0, vy: 0, gliding: false, rising: false, padReady: 0, past: [] });
}
/** Walks a player for a while, ticking the match. */
function walk(match: Match, id: string, move: [number, number], seconds: number, each?: () => void) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    match.input(id, move, [0, 0], false, 0, 0);
    match.tick();
    each?.();
  }
}

test('every map has bounce pads from its seed, in the open, spread out, away from walls and trees', () => {
  for (const kind of MAP_KINDS) {
    for (const seed of [1, 99, 4242]) {
      const a = buildArena(kind, seed);
      assert.deepEqual(a.pads, buildArena(kind, seed).pads, kind);
      assert.ok(a.pads.length >= 6, `${kind} ${seed} has ${a.pads.length} pads`);
      for (const p of a.pads) {
        assert.ok(isFree(a, p.x, p.z, 5), `${kind} pad at ${p.x},${p.z} is crowded`);
        for (const t of a.trees) assert.ok(Math.hypot(t.x - p.x, t.z - p.z) > 6 + trunkRadius(t), `${kind} pad under a tree`);
        for (const o of a.pads) if (o !== p) assert.ok(Math.hypot(o.x - p.x, o.z - p.z) >= 40, `${kind} pads too close`);
      }
    }
  }
});

test('no pickup sits on a pad', () => {
  for (const kind of MAP_KINDS) {
    const a = buildArena(kind, 77);
    for (const p of a.pickups) assert.equal(padAt(a, p.x, p.z, 0), -1, `${kind} pickup on a pad`);
  }
});

test('walking onto a pad throws you up, about as high as the drop, then the parachute opens', () => {
  const match = field('a');
  put(match, 0, -4, 0);
  const p = match.players[0]!;
  let bounced = false;
  let top = 0;
  let chuteAt = -1;
  walk(match, 'a', [1, 0], 1, () => {
    if (match.view().bounces.some(([by]) => by === 'a')) bounced = true;
  });
  assert.ok(bounced, 'never bounced');
  assert.ok(p.rising || p.gliding);
  for (let i = 0; i < 40; i++) {
    match.input('a', [0, 0], [0, 0], false, 0, 0);
    match.tick();
    top = Math.max(top, p.y);
    if (p.gliding && chuteAt < 0) chuteAt = p.y;
  }
  const highest = LAUNCH ** 2 / (2 * GRAVITY);
  assert.ok(top > 22 && top <= 34, `topped out at ${top}`);
  assert.ok(top > highest - 1, `topped out at ${top}, expected about ${highest}`);
  // The parachute opens near the top, then it's a slow fall.
  assert.ok(chuteAt > highest - 2, `chute opened at ${chuteAt}`);
  assert.ok(p.vy >= -GLIDE_FALL - 1e-9);
});

test('you can steer a long way while gliding down from a bounce, and land with no damage', () => {
  const match = field('a');
  put(match, 0, -3, 0);
  const p = match.players[0]!;
  let landedAt = -1;
  walk(match, 'a', [1, 0], 12, () => {
    if (landedAt < 0 && p.y === 0 && match.playTime > 1 && !p.rising && !p.gliding && p.x > 5) landedAt = p.x;
  });
  assert.ok(landedAt > 40, `landed only ${landedAt} away`);
  assert.equal(p.hp, MAX_HP);
  assert.ok(p.alive);
  assert.equal(p.gliding, false);
});

test('landing back on a pad waits a second before it throws you again', () => {
  const arena = buildArena('city', 5);
  Object.assign(arena, { boxes: [], trees: [], hills: [], valleys: [], pads: [{ x: 0, z: 0 }] });
  const b: Body = { x: 0, y: 3, z: 0, vy: -GLIDE_FALL };
  const f: Flight = { gliding: true, rising: false, padReady: 0 };
  let now = 0;
  const step = () => stepFlight(arena, b, f, 0, 0, 0.05, (now += 0.05), true);
  // Float down onto the pad.
  while (b.y > 0) assert.equal(step(), -1);
  assert.equal(f.gliding, false);
  const landed = now;
  let threw = -1;
  while (threw < 0 && now < landed + 3) if (step() >= 0) threw = now;
  assert.ok(threw >= landed + PAD_COOLDOWN - 1e-9 && threw < landed + PAD_COOLDOWN + 0.11, `threw ${threw - landed}s after landing`);
  assert.ok(f.rising);
  // A normal jump onto a pad throws you straight away.
  const jumper: Flight = { gliding: false, rising: false, padReady: 0 };
  const jb: Body = { x: 0, y: 1, z: 0, vy: -1 };
  let jumped = -1;
  for (let i = 0; i < 20 && jumped < 0; i++) jumped = stepFlight(arena, jb, jumper, 0, 0, 0.05, 10 + i * 0.05, true);
  assert.equal(jumped, 0);
});

test('pads do nothing before the fight starts, or to anyone already in the air', () => {
  const arena = buildArena('city', 5);
  Object.assign(arena, { boxes: [], trees: [], hills: [], valleys: [], pads: [{ x: 0, z: 0 }] });
  const b: Body = { x: 0, y: 0, z: 0, vy: 0 };
  const f: Flight = { gliding: false, rising: false, padReady: 0 };
  assert.equal(stepFlight(arena, b, f, 0, 0, 0.05, 1, false), -1);
  assert.equal(b.y, 0);
  // Off to the side of the pad does nothing either.
  b.x = PAD_RADIUS + 0.2;
  assert.equal(stepFlight(arena, b, f, 0, 0, 0.05, 1, true), -1);
  // Rising, the parachute waits until near the top.
  const up: Flight = { gliding: false, rising: true, padReady: 0 };
  const ub: Body = { x: 30, y: 1, z: 30, vy: LAUNCH };
  stepFlight(arena, ub, up, 0, 0, 0.05, 1, true);
  assert.ok(up.rising && !up.gliding);
  ub.vy = CHUTE_OPENS - 0.5;
  stepFlight(arena, ub, up, 0, 0, 0.05, 1, true);
  assert.ok(up.gliding && !up.rising);
});

test('people can be shot while they glide down from a bounce', () => {
  const match = field('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 20, 40);
  const a = match.players[0]!;
  // Bounce, and wait for the parachute.
  for (let i = 0; i < 60 && !a.gliding; i++) match.tick();
  assert.ok(a.gliding);
  const b = match.players[1]!;
  // A second of SMG fire, aimed at their middle. The SMG wanders a bit, so not every shot lands.
  for (let i = 0; i < 20; i++) {
    const dx = a.x - b.x;
    const dz = a.z - b.z;
    const pitch = Math.atan2(a.y + 0.9 - (b.y + 1.55), Math.hypot(dx, dz));
    match.input('b', [0, 0], [Math.atan2(dx, dz), pitch], true, 0, 0);
    match.tick();
  }
  assert.ok(a.gliding, 'landed already');
  assert.ok(a.hp < MAX_HP, 'every shot missed');
});

test('others nearby hear a boing; the bouncer hears their own straight away in the browser', () => {
  const match = field('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 10, 0);
  const before = match.view();
  match.tick();
  const after = match.view();
  assert.deepEqual(after.bounces, [['a', 0]]);
  assert.ok(cuesFor(before, after, 'b').includes('boing'));
  assert.ok(!cuesFor(before, after, 'a').includes('boing'));
});

test('a bot uses a pad on its way to a far goal', () => {
  const match = field('bot');
  put(match, 0, -12, 0);
  match.arena!.pads = [{ x: -2, z: 0 }];
  const bot = new Bot('bot', seeded(9));
  // Somewhere far off, past the pad, inside the zone.
  Object.assign(bot as unknown as { goal: { x: number; z: number }; goalUntil: number }, { goal: { x: 90, z: 0 }, goalUntil: 1e9 });
  (bot as unknown as { nextThought: number }).nextThought = 1e9;
  let bounced = false;
  for (let i = 0; i < 20 * 4 && !bounced; i++) {
    bot.think(match);
    match.tick();
    bounced = match.view().bounces.some(([by]) => by === 'bot');
  }
  assert.ok(bounced, 'the bot walked past the pad');
});
