import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAP_KINDS } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import { Match, TEST_SOON, testPicks } from '../src/match.ts';
import { WALK_SPEED } from '../src/physics.ts';
import { MAX_HP, WEAPONS } from '../src/shared.ts';
import {
  ANIMALS, KANGAROO_HOP, ZOO_BURST, ZOO_KINDS, ZOO_LASTS, ZOO_MAPS, ZOO_SPOOK_FOR, ZOO_WINDOW, zooMoment,
} from '../src/zoo.ts';
import type { Animal } from '../src/zoo.ts';
import { fillGuns, giveGuns } from './guns.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) match.tick();
}

/** A match on an empty field, with no surprises unless a test asks for one. */
function fight(...ids: string[]) {
  const match = new Match(ids, seeded(1));
  match.useMap('suburbs', 7);
  match.ufoAt = match.chickenAt = match.gnomeAt = match.lowGravityAt = match.discoAt = match.zooAt = Infinity;
  match.arena!.boxes = [];
  match.arena!.trees = [];
  match.arena!.hills = [];
  match.arena!.valleys = [];
  match.arena!.pickups = [];
  match.arena!.loot = [];
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  giveGuns(match.players);
  return match;
}
function put(match: Match, i: number, x: number, z: number) {
  Object.assign(match.players[i]!, { x, z, y: 0, vy: 0, gliding: false, past: [] });
}
/** Lets the animals out right away, and parks them all far off. */
function letOut(match: Match) {
  match.zooAt = match.playTime;
  match.tick();
  assert.equal(match.animals.length, ZOO_KINDS.length, 'the animals never came');
  for (const a of match.animals) Object.assign(a, { x: 150 + a.id * 10, z: 150, y: 0, vy: 0, past: [], mode: 1 });
  return match.animals;
}
/** Puts one animal at (x, z), running steadily along `heading`. */
function aim(match: Match, a: Animal, x: number, z: number, heading: number) {
  Object.assign(a, { x, z, y: 0, vy: 0, past: [], mode: 1, heading, yaw: heading, nextTurn: Infinity, spookedUntil: 0 });
  a.bumped.clear();
}
const animal = (match: Match, kind: (typeof ZOO_KINDS)[number]) => match.animals.find((a) => a.kind === kind)!;

test('only Suburbs and City games have zoo animals, about one in four, never in the first 30 seconds', () => {
  const random = seeded(3);
  for (const kind of MAP_KINDS.filter((k) => !ZOO_MAPS.includes(k))) {
    for (let i = 0; i < 200; i++) assert.equal(zooMoment(kind, random), Infinity, kind);
  }
  for (const kind of ZOO_MAPS) {
    let some = 0;
    for (let i = 0; i < 1000; i++) {
      const at = zooMoment(kind, random);
      if (at === Infinity) continue;
      some++;
      assert.ok(at >= ZOO_WINDOW[0] && at <= ZOO_WINDOW[1], `at ${at}`);
    }
    assert.ok(some > 180 && some < 320, `${some} in 1000 on ${kind}`);
  }
  // A whole match on another map never has them.
  for (const kind of MAP_KINDS.filter((k) => !ZOO_MAPS.includes(k))) {
    for (let seed = 0; seed < 20; seed++) {
      const match = new Match(['a', 'b'], seeded(seed));
      match.useMap(kind, seed);
      assert.equal(match.zooAt, Infinity, kind);
    }
  }
});

test('the beta test options can force them soon on the Suburbs or the City, or keep them away', () => {
  assert.deepEqual(testPicks({ zoo: 'always' }), { zoo: true });
  assert.deepEqual(testPicks({ zoo: 'never' }), { zoo: false });
  assert.deepEqual(testPicks({ zoo: 'maybe' }), {});
  for (const map of ['suburbs', 'city'] as const) {
    const forced = new Match(['a'], seeded(5), { map, zoo: true });
    assert.equal(forced.zooAt, TEST_SOON);
    while (forced.phase !== 'play') forced.tick();
    run(forced, TEST_SOON - 0.5);
    assert.equal(forced.animals.length, 0);
    run(forced, 1);
    assert.equal(forced.animals.length, 3);
  }
  assert.equal(new Match(['a'], seeded(6), { map: 'forest', zoo: true }).zooAt, Infinity);
  for (let seed = 0; seed < 20; seed++) {
    assert.equal(new Match(['a'], seeded(seed), { map: 'city', zoo: false }).zooAt, Infinity);
  }
});

test('they burst in away from everyone, run about for a minute, then get rounded up', () => {
  const match = fight('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 20, 0);
  const before = match.view();
  match.zooAt = match.playTime;
  match.tick();
  const view = match.view();
  assert.deepEqual(view.animals.map((a) => a[0]), [0, 1, 2]);
  assert.ok(view.animals.every((a) => a[5] === 0), 'they stand where they burst in first');
  for (const a of match.animals) assert.ok(Math.hypot(a.x, a.z) > 25, `burst in ${Math.hypot(a.x, a.z)} away`);
  assert.ok(view.zoo! > ZOO_LASTS - 1);
  assert.ok(cuesFor(before, view, 'a').includes('zoo'));
  run(match, ZOO_BURST + 0.5);
  assert.ok(match.animals.every((a) => a.mode === 1));
  run(match, ZOO_LASTS - ZOO_BURST - 2);
  assert.equal(match.animals.length, 3);
  const last = match.view();
  run(match, 1.5);
  const after = match.view();
  assert.equal(after.animals.length, 0);
  assert.equal(after.zoo, null);
  assert.ok(cuesFor(last, after, 'a').includes('zooOver'));
});

test('each moves its own way: the ostrich fast, the gorilla slow, the kangaroo in hops', () => {
  const match = fight('a');
  put(match, 0, -150, -150);
  letOut(match);
  const ostrich = animal(match, 'ostrich');
  const kangaroo = animal(match, 'kangaroo');
  const gorilla = animal(match, 'gorilla');
  aim(match, ostrich, -40, 0, Math.PI / 2);
  aim(match, kangaroo, -40, 20, Math.PI / 2);
  aim(match, gorilla, -40, -20, Math.PI / 2);
  let top = 0;
  const yaws = new Set<number>();
  for (let i = 0; i < 40; i++) {
    match.tick();
    top = Math.max(top, kangaroo.y);
    yaws.add(Math.round(ostrich.yaw * 10));
  }
  const went = (a: Animal, from: number) => a.x - from;
  // Two seconds: the ostrich outruns a walker even zig-zagging, the gorilla is well behind one.
  assert.ok(went(ostrich, -40) > 2 * WALK_SPEED * 1.05, `ostrich went ${went(ostrich, -40)}`);
  assert.ok(went(gorilla, -40) < 2 * WALK_SPEED * 0.7, `gorilla went ${went(gorilla, -40)}`);
  assert.ok(yaws.size >= 2, 'the ostrich zig-zags');
  assert.ok(top > 1.5, `the kangaroo hopped ${top} high`);
  assert.ok(KANGAROO_HOP ** 2 / 48 > 1.25, 'a hop clears a fence');
});

test('the kangaroo bounds over a fence the others have to go round', () => {
  const match = fight('a');
  put(match, 0, -150, -150);
  letOut(match);
  match.arena!.boxes.push({ x0: -0.15, x1: 0.15, z0: -40, z1: 40, h: 1.25, look: 'fence', tint: 0 });
  const kangaroo = animal(match, 'kangaroo');
  aim(match, kangaroo, -6, 0, Math.PI / 2);
  run(match, 2);
  assert.ok(kangaroo.x > 1, `the kangaroo is at ${kangaroo.x}`);
});

test('bumping into someone knocks them back and does a little damage', () => {
  for (const kind of ZOO_KINDS) {
    const match = fight('a', 'b');
    put(match, 0, 0, 0);
    put(match, 1, 100, 100);
    letOut(match);
    const a = animal(match, kind);
    aim(match, a, -(ANIMALS[kind].radius + 0.5), 0, Math.PI / 2);
    const p = match.players[0]!;
    let bumped = false;
    let high = 0;
    for (let i = 0; i < 40 && !bumped; i++) {
      match.tick();
      const view = match.view();
      if (view.bumps.some(([id, on]) => id === a.id && on === 'a')) {
        bumped = true;
        assert.ok(view.hits.some(([by, on, damage]) => by === 'zoo' && on === 'a' && damage <= ANIMALS[kind].damage + 0.5));
      }
    }
    assert.ok(bumped, `the ${kind} never bumped them`);
    const x = p.x;
    for (let i = 0; i < 20; i++) {
      match.tick();
      high = Math.max(high, p.y);
    }
    assert.ok(p.x > x + 1, `the ${kind} pushed them ${p.x - x}`);
    assert.ok(MAX_HP - p.hp <= ANIMALS[kind].damage + 0.5 && MAX_HP - p.hp > 0, `took ${MAX_HP - p.hp}`);
    // The gorilla tosses you up as well as away.
    if (kind === 'gorilla') assert.ok(high > 1.5, `tossed ${high} high`);
    assert.ok(p.alive);
  }
});

test('a bump never knocks anyone out, so the animals never decide the game', () => {
  const match = fight('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 100, 100);
  letOut(match);
  const p = match.players[0]!;
  Object.assign(p, { hp: 2, shield: 0, armor: 0 });
  for (let round = 0; round < 6; round++) {
    const gorilla = animal(match, 'gorilla');
    put(match, 0, 0, 0);
    aim(match, gorilla, -3, 0, Math.PI / 2);
    run(match, 1);
  }
  assert.ok(p.alive);
  assert.ok(p.hp >= 1);
  assert.equal(match.phase, 'play');
});

test("shots can't hurt them, stop on them, and send them running the other way", () => {
  const match = fight('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 0, 25);
  letOut(match);
  const gorilla = animal(match, 'gorilla');
  const a = match.players[0]!;
  a.owned = 0b111111;
  fillGuns([a]);
  let spooks = 0;
  for (const weapon of ['smg', 'shotgun', 'sniper', 'rpg', 'flame'] as const) {
    a.weapon = WEAPONS.indexOf(weapon);
    for (let i = 0; i < 10; i++) {
      aim(match, gorilla, 0, weapon === 'flame' ? 6 : 10, Math.PI / 2);
      match.input('a', [0, 0], [0, 0], true, 0, 0);
      match.tick();
      const view = match.view();
      spooks += view.spooks.filter(([id, by]) => id === gorilla.id && by === 'a').length;
      assert.ok(view.hits.every(([, on]) => !on.startsWith('zoo')));
    }
    for (let i = 0; i < 20; i++) {
      match.input('a', [0, 0], [0, 0], false, 0, 0);
      match.tick();
    }
  }
  assert.ok(spooks >= 5, `${spooks} spooks`);
  assert.equal(match.animals.length, 3);
  // It stood in the way of every shot, so the one behind it never got hurt.
  assert.equal(match.players[1]!.hp, MAX_HP);

  // Spooked, it runs off away from the shooter, faster than usual, then calms down.
  a.weapon = WEAPONS.indexOf('sniper');
  aim(match, gorilla, 0, 10, -Math.PI / 2);
  match.input('a', [0, 0], [0, 0], true, 0, 0);
  match.tick();
  assert.equal(gorilla.mode, 2);
  match.input('a', [0, 0], [0, 0], false, 0, 0);
  run(match, 1);
  assert.ok(gorilla.z > 12, `it ran to ${gorilla.z}`);
  run(match, ZOO_SPOOK_FOR);
  assert.equal(gorilla.mode, 1);
});

test('bots step out of the way, and whole Suburbs and City games with the animals play to the end', () => {
  // A bot standing in an animal's path steps aside before it gets there.
  const match = fight('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 100, 100);
  letOut(match);
  const bot = new Bot('a', seeded(2));
  const gorilla = animal(match, 'gorilla');
  aim(match, gorilla, -7, 0, Math.PI / 2);
  for (let i = 0; i < 10; i++) {
    bot.think(match);
    match.tick();
  }
  assert.ok(Math.abs(match.players[0]!.z) > 1, `the bot only moved to z ${match.players[0]!.z}`);

  for (const kind of ZOO_MAPS) {
    const ids = ['a', 'b', 'c', 'd'];
    const random = seeded(9);
    const game = new Match(ids, random);
    const bots = ids.map((id) => new Bot(id, random));
    let seen = false;
    for (let i = 0; i < 20 * 400 && !game.finished; i++) {
      for (const b of bots) b.think(game);
      if (game.phase === 'pick' && i === 0) {
        game.useMap(kind as 'city', 5);
        game.zooAt = 35;
      }
      game.tick();
      seen ||= game.animals.length > 0;
    }
    assert.ok(seen, kind);
    assert.ok(game.finished, kind);
    assert.ok(game.winnerIds().length >= 1);
    assert.ok(game.players.every((p) => p.by !== 'zoo'));
  }
});
