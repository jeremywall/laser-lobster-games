import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAP_KINDS } from '../src/arena.ts';
import type { MapKind } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import {
  CHICKEN_CHANCE, CHICKEN_EVERY, CHICKEN_FALL, CHICKEN_FROM, CHICKEN_LASTS, CHICKEN_MOST, CHICKEN_RAIN, CHICKEN_WINDOW, chickenMoment,
  EGG_BLAST, EGG_DAMAGE, EGG_FUSE, EGG_MOST, eggDamage,
} from '../src/chickens.ts';
import type { Chicken } from '../src/chickens.ts';
import { cuesFor } from '../src/cues.ts';
import { manifest } from '../src/manifest.ts';
import { Match, TEST_SOON, testPicks } from '../src/match.ts';
import { MAX_HP } from '../src/shared.ts';
import { giveGuns } from './guns.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function run(match: Match, seconds: number, each?: () => void) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    match.tick();
    each?.();
  }
}

/** An empty match, playing, with no surprises unless a test asks. */
function playing(kind: MapKind, ...ids: string[]) {
  const match = new Match(ids, seeded(1));
  match.useMap(kind, 7);
  match.zoneEnd = { x: 0, z: 0 };
  match.ufoAt = match.squatchAt = match.pigeonAt = match.pirateAt = match.gnomeAt = match.tsunamiAt = match.krakenAt = Infinity;
  match.chickenAt = match.lowGravityAt = match.discoAt = match.discoEnds = Infinity;
  match.arena!.boxes = [];
  match.arena!.trees = [];
  match.arena!.hills = [];
  match.arena!.valleys = [];
  match.arena!.pickups = [];
  match.arena!.loot = [];
  match.arena!.pads = [];
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  giveGuns(match.players);
  return match;
}
function put(match: Match, i: number, x: number, z: number) {
  Object.assign(match.players[i]!, { x, z, y: 0, vy: 0, gliding: false, past: [], shove: [0, 0], hp: MAX_HP, shield: 0, armor: 0 });
}
/** Holds everyone still where they are, so only the chickens move. */
function hold(match: Match) {
  const spots = match.players.map((p) => ({ x: p.x, y: p.y, z: p.z }));
  return () => match.players.forEach((p, n) => Object.assign(p, spots[n], { vy: 0, shove: [0, 0] }));
}
/** A chicken strutting on the ground right here, that won't lay an egg or vanish unless asked. */
function chickenAt(match: Match, x: number, z: number): Chicken {
  const c: Chicken = {
    id: 999, x, y: 0, z, vy: 0, yaw: 0, mode: 1, heading: null, nextThought: Infinity, flapUntil: 0, layIn: Infinity, layAt: Infinity,
    goAt: Infinity,
  };
  match.chickens.push(c);
  return c;
}

test('about one game in four has chicken rain, at a fair moment', () => {
  const random = seeded(31);
  let some = 0;
  for (let i = 0; i < 2000; i++) {
    const at = chickenMoment(random);
    if (at === Infinity) continue;
    some++;
    assert.ok(at >= CHICKEN_WINDOW[0] && at <= CHICKEN_WINDOW[1], `${at}`);
  }
  assert.ok(Math.abs(some / 2000 - CHICKEN_CHANCE) < 0.04, `${some} in 2000`);
});

test('it can happen on any map', () => {
  for (const kind of MAP_KINDS) {
    let some = 0;
    for (let seed = 0; seed < 30; seed++) {
      const match = new Match(['a', 'b'], seeded(seed));
      match.useMap(kind, seed);
      if (match.chickenAt !== Infinity) some++;
    }
    assert.ok(some > 0, kind);
  }
});

test('it can be forced to start soon on any map, or kept away, from the beta test options', () => {
  const option = manifest.testOptions!.find((o) => o.key === 'chickens');
  assert.ok(option);
  assert.deepEqual(option.choices.map((c) => c.value), ['random', 'never', 'always']);
  assert.equal(option.needs, undefined);
  assert.deepEqual(testPicks({ chickens: 'always' }), { chickens: true });
  assert.deepEqual(testPicks({ chickens: 'never' }), { chickens: false });
  assert.deepEqual(testPicks({ chickens: 'maybe' }), {});
  for (const map of MAP_KINDS) {
    const match = new Match(['a'], seeded(2), { map, chickens: true });
    assert.equal(match.chickenAt, TEST_SOON);
    while (match.phase !== 'play') match.tick();
    run(match, TEST_SOON - 0.5);
    assert.equal(match.view().chickenRain, null);
    run(match, 1);
    assert.notEqual(match.view().chickenRain, null);
    assert.equal(match.view().test, true);
  }
  for (let seed = 0; seed < 20; seed++) assert.equal(new Match(['a'], seeded(seed), { map: 'city', chickens: false }).chickenAt, Infinity);
});

test('chickens come down out of the sky for a while, in the safe circle, then all vanish in puffs of feathers', () => {
  const match = playing('city', 'a', 'b');
  put(match, 0, 20, 20);
  put(match, 1, -30, -10);
  match.chickenAt = match.playTime;
  const still = hold(match);
  let most = 0;
  let puffs = 0;
  let highest = 0;
  const seen = new Set<number>();
  run(match, CHICKEN_RAIN, () => {
    still();
    for (const c of match.chickens) {
      seen.add(c.id);
      highest = Math.max(highest, c.y);
    }
    most = Math.max(most, match.chickens.length);
    puffs += match.view().puffs.length;
  });
  // About one every CHICKEN_EVERY, all through the rain, and they start up high.
  assert.ok(Math.abs(seen.size - CHICKEN_RAIN / CHICKEN_EVERY) <= 2, `${seen.size} chickens`);
  assert.ok(most <= CHICKEN_MOST);
  assert.ok(highest > CHICKEN_FROM - 1);
  const zone = match.zone();
  for (const c of match.chickens) assert.ok(Math.hypot(c.x - zone.x, c.z - zone.z) <= zone.r, 'a chicken landed outside the zone');
  // They're all down a few seconds after it stops raining.
  run(match, CHICKEN_FROM / CHICKEN_FALL + 0.5, () => {
    still();
    puffs += match.view().puffs.length;
  });
  assert.ok(match.chickens.every((c) => c.mode !== 0), 'one is still falling');
  assert.ok(match.chickens.some((c) => c.mode === 1));
  // And they're gone by CHICKEN_LASTS, each in its own puff of feathers.
  run(match, CHICKEN_LASTS - CHICKEN_RAIN, () => {
    still();
    puffs += match.view().puffs.length;
  });
  assert.equal(match.chickens.length, 0);
  assert.equal(puffs, seen.size);
  run(match, EGG_FUSE + 0.2, still);
  assert.equal(match.view().chickenRain, null);
  assert.equal(match.eggs.length, 0);
});

test('bumping into a chicken sends it flapping off, and does nothing to you', () => {
  const match = playing('suburbs', 'a');
  put(match, 0, 0, 0);
  const c = chickenAt(match, 0.6, 0);
  match.chickenAt = match.playTime;
  run(match, 0.1);
  assert.equal(c.mode, 2);
  const me = match.players[0]!;
  assert.equal(me.hp, MAX_HP);
  assert.deepEqual(me.shove, [0, 0]);
  assert.ok(Math.abs(me.x) < 0.01 && Math.abs(me.z) < 0.01, 'you were pushed');
  run(match, 0.7);
  assert.ok(c.x > 2, `it only got to ${c.x}`);
  assert.equal(match.view().hits.length, 0);
});

test('some chickens lay an egg, which wobbles and then pops, hurting anyone near', () => {
  const match = playing('forest', 'near', 'edge', 'far');
  put(match, 0, 0, 0);
  put(match, 1, 2.5, -1.2);
  put(match, 2, EGG_BLAST + 3, -1.2);
  // A chicken that lays its egg in a moment, by 'near' but just too far off to be bumped.
  const c = chickenAt(match, 0, -1.2);
  c.layAt = match.now + 0.2;
  match.chickenAt = match.playTime;
  const still = hold(match);
  run(match, 0.3, still);
  assert.equal(match.eggs.length, 1);
  const egg = match.eggs[0]!;
  assert.ok(Math.abs(egg.x) < 0.2 && Math.abs(egg.z + 1.2) < 0.2);
  // Laid once, never again.
  assert.equal(c.layAt, Infinity);
  run(match, EGG_FUSE - 0.4, still);
  assert.equal(match.eggs.length, 1);
  assert.ok(match.players.every((p) => p.hp === MAX_HP));
  let cracks = 0;
  const hits: [string, string, number][] = [];
  run(match, 0.6, () => {
    still();
    const view = match.view();
    cracks += view.cracks.length;
    hits.push(...view.hits);
  });
  assert.equal(match.eggs.length, 0);
  assert.equal(cracks, 1);
  const [near, edge, far] = match.players;
  // Like a weak rocket: up to EGG_DAMAGE close by, less further out, nothing past EGG_BLAST.
  assert.ok(MAX_HP - near!.hp > EGG_DAMAGE * 0.65 && MAX_HP - near!.hp <= EGG_DAMAGE, `near took ${MAX_HP - near!.hp}`);
  assert.ok(MAX_HP - edge!.hp >= EGG_DAMAGE * 0.4 - 0.01 && edge!.hp > near!.hp, `edge took ${MAX_HP - edge!.hp}`);
  assert.equal(far!.hp, MAX_HP);
  assert.ok(hits.every(([by]) => by === 'chicken'));
  assert.equal(eggDamage(0), EGG_DAMAGE);
  assert.equal(eggDamage(EGG_BLAST + 0.1), 0);
});

test('an egg never counts as anyone knocking you out', () => {
  const match = playing('city', 'a', 'b', 'c');
  put(match, 0, 0, 0);
  put(match, 1, 50, 0);
  put(match, 2, -50, 0);
  match.players[0]!.hp = 5;
  match.eggs.push({ id: 1, x: 0, y: 0, z: 0.5, popAt: match.now + 0.1 });
  match.chickenAt = match.playTime;
  run(match, 0.2, hold(match));
  const [out] = match.players;
  assert.equal(out!.alive, false);
  assert.equal(out!.by, 'chicken');
  assert.ok(match.players.every((p) => p.kills === 0));
  assert.equal(match.phase, 'play');
});

test('nobody is hurt by the chicken rain if they keep away from the eggs, and it never ends the game by itself', () => {
  const match = playing('island', 'a');
  match.chickenAt = match.playTime;
  put(match, 0, 0, 0);
  // Hop away from any egg the moment it's laid.
  run(match, CHICKEN_LASTS + EGG_FUSE + 1, () => {
    const me = match.players[0]!;
    if (match.eggs.some((e) => Math.hypot(e.x - me.x, e.z - me.z) < EGG_BLAST + 1)) put(match, 0, me.x + 40, me.z);
    Object.assign(me, { vy: 0 });
  });
  assert.equal(match.players[0]!.hp, MAX_HP);
  assert.equal(match.phase, 'play');
  assert.ok(match.eggs.length <= EGG_MOST);
});

test('browsers hear it start, chickens land and squawk, and eggs pop', () => {
  const match = playing('suburbs', 'a');
  put(match, 0, 0, 0);
  let before = match.view();
  const heard: string[] = [];
  const listen = () => {
    match.madeAt += 50;
    const after = match.view();
    heard.push(...cuesFor(before, after, 'a'));
    before = after;
    match.players[0]!.hp = MAX_HP;
  };
  match.chickenAt = match.playTime;
  run(match, CHICKEN_RAIN, listen);
  // Walk through a chicken to bump it.
  const c = match.chickens.find((o) => o.mode === 1)!;
  c.nextThought = Infinity;
  c.heading = null;
  put(match, 0, c.x + 0.5, c.z);
  run(match, 0.1, listen);
  match.eggs.push({ id: 77, x: 1, y: 0, z: 0, popAt: match.now + 0.1 });
  put(match, 0, 0, 0);
  run(match, 0.2, listen);
  assert.equal(heard.filter((cue) => cue === 'chickens').length, 1);
  assert.ok(heard.includes('cluck'));
  assert.ok(heard.includes('bawk'));
  assert.ok(heard.includes('crack'));
});

test('bots run from an egg before it pops', () => {
  const match = playing('city', 'a');
  put(match, 0, 0, 0);
  match.eggs.push({ id: 1, x: 0.5, y: 0, z: 0.5, popAt: match.now + EGG_FUSE });
  match.chickenAt = match.playTime;
  const bot = new Bot('a', seeded(9));
  run(match, EGG_FUSE + 0.2, () => bot.think(match));
  const me = match.players[0]!;
  assert.equal(me.hp, MAX_HP);
  assert.ok(Math.hypot(me.x - 0.5, me.z - 0.5) > EGG_BLAST, `still ${Math.hypot(me.x - 0.5, me.z - 0.5)} away`);
});
