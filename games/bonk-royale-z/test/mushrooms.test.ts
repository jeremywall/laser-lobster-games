import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAP_KINDS } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import { manifest } from '../src/manifest.ts';
import { Match, TEST_SOON, testPicks } from '../src/match.ts';
import {
  CAP_COUNT, CAP_LAUNCH, CAP_TOP, grownAt, MUSHROOM_CHANCE, MUSHROOM_LASTS, MUSHROOM_SHRINK, MUSHROOM_SPROUT, MUSHROOM_WINDOW,
  mushroomMoment, ringSpots, SIZE_DEALS, SIZE_LASTS, SIZE_SPEED, SIZE_TAKES, SMALL_COUNT, SMALL_REGROW,
} from '../src/mushrooms.ts';
import type { Shroom } from '../src/mushrooms.ts';
import { CAP_HIT, GRAVITY, stepFlight, WALK_SPEED } from '../src/physics.ts';
import { MAX_HP, SPECS, TICK_MS, WEAPONS } from '../src/shared.ts';
import { fillGuns } from './guns.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** A tick, with the server's clock going along like the real one. */
function tick(match: Match) {
  match.madeAt += TICK_MS;
  match.tick();
}
function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) tick(match);
}

/** A Forest fight on bare flat ground with no surprises unless a test asks. */
function clearing(...ids: string[]) {
  const match = new Match(ids, seeded(3));
  match.useMap('forest', 11);
  for (const key of ['ufoAt', 'squatchAt', 'lowGravityAt', 'chickenAt', 'discoAt', 'nightAt', 'mushroomAt'] as const) match[key] = Infinity;
  Object.assign(match.arena!, { boxes: [], trees: [], hills: [], pickups: [], pads: [] });
  match.pickupBackAt = [];
  while (match.phase !== 'play') tick(match);
  for (const p of match.players) Object.assign(p, { gliding: false, rising: false });
  return match;
}
function put(match: Match, i: number, x: number, z: number) {
  Object.assign(match.players[i]!, { x, z, y: 0, vy: 0, gliding: false, rising: false, padReady: 0, past: [], lows: [] });
}
/** Sprouts the ring now and waits until it's fully up. */
function sprout(match: Match) {
  match.mushroomAt = match.playTime;
  tick(match);
  assert.ok(match.shrooms.length > 0, 'nothing sprouted');
  run(match, MUSHROOM_SPROUT + 0.1);
  return match.shrooms;
}
/** Moves the ring's mushrooms so they're all far away, except `keep`, which goes to (x, z). */
function only(match: Match, keep: Shroom, x: number, z: number) {
  for (const m of match.shrooms) Object.assign(m, { x: m === keep ? x : 150 + m.id * 5, z: m === keep ? z : 150, y: 0 });
}
const cap = (match: Match) => match.shrooms.find((m) => m.kind === 0)!;
const small = (match: Match) => match.shrooms.find((m) => m.kind === 1 && m.backAt === 0)!;

test('the mushroom ring only comes to the Forest, in about 1 game in 3, inside its window', () => {
  const random = seeded(21);
  for (const kind of MAP_KINDS.filter((k) => k !== 'forest')) {
    for (let i = 0; i < 300; i++) assert.equal(mushroomMoment(kind, random), Infinity, kind);
  }
  let came = 0;
  const games = 3000;
  for (let i = 0; i < games; i++) {
    const at = mushroomMoment('forest', random);
    if (at === Infinity) continue;
    came++;
    assert.ok(at >= MUSHROOM_WINDOW[0] && at <= MUSHROOM_WINDOW[1], `${at}`);
  }
  assert.equal(MUSHROOM_CHANCE, 1 / 3);
  assert.deepEqual(MUSHROOM_WINDOW, [30, 200]);
  assert.ok(came > games * 0.28 && came < games * 0.39, `${came} of ${games}`);
  // And Match rolls it, for the Forest only.
  let forest = 0;
  for (let seed = 0; seed < 30; seed++) {
    for (const kind of seed < 5 ? MAP_KINDS : ['forest' as const]) {
      const match = new Match(['a'], seeded(seed * 7919 + 3));
      match.useMap(kind, seed);
      if (kind !== 'forest') assert.equal(match.mushroomAt, Infinity, kind);
      else if (match.mushroomAt !== Infinity) forest++;
    }
  }
  assert.ok(forest > 3 && forest < 20, `${forest} of 30`);
});

test('it can be forced soon in the Forest, or kept away, from the beta test options', () => {
  const option = manifest.testOptions!.find((o) => o.key === 'mushrooms');
  assert.ok(option);
  assert.equal(option.label, 'Mushrooms');
  assert.equal(option.choices.map((c) => c.value).join(), 'random,never,always');
  assert.deepEqual(option.needs, { key: 'map', values: ['forest'] });
  assert.deepEqual(testPicks({ mushrooms: 'always' }), { mushrooms: true });
  assert.deepEqual(testPicks({ mushrooms: 'never' }), { mushrooms: false });
  assert.deepEqual(testPicks({ mushrooms: 'maybe' }), {});
  assert.equal(new Match(['a'], seeded(1), { map: 'forest', mushrooms: true }).mushroomAt, TEST_SOON);
  for (const map of ['city', 'island', 'suburbs'] as const) {
    assert.equal(new Match(['a'], seeded(1), { map, mushrooms: true }).mushroomAt, Infinity, map);
  }
  for (let seed = 0; seed < 20; seed++) {
    assert.equal(new Match(['a'], seeded(seed), { map: 'forest', mushrooms: false }).mushroomAt, Infinity);
  }
  // Forced, they sprout TEST_SOON seconds into the fight, on the real Forest.
  const match = new Match(['a', 'b'], seeded(5), { map: 'forest', mushrooms: true });
  while (match.phase !== 'play') tick(match);
  run(match, TEST_SOON - 0.2);
  assert.equal(match.view().mushrooms, null);
  run(match, 0.4);
  const view = match.view();
  assert.ok(view.mushrooms !== null);
  assert.ok(view.shrooms.some((m) => m[1] === 0) && view.shrooms.some((m) => m[1] === 1));
  // Nothing sprouts on a tree trunk.
  for (const m of match.shrooms) {
    for (const t of match.arena!.trees) assert.ok(Math.hypot(t.x - m.x, t.z - m.z) > 0.4 * t.size + 1, 'on a tree');
  }
});

test('they pop up, stay about 90 s, shrink back into the ground, and are gone', () => {
  assert.equal(grownAt(-1), 0);
  assert.equal(grownAt(MUSHROOM_SPROUT / 2), 0.5);
  assert.equal(grownAt(MUSHROOM_SPROUT), 1);
  assert.equal(grownAt(MUSHROOM_LASTS - 0.01), 1);
  assert.ok(Math.abs(grownAt(MUSHROOM_LASTS + MUSHROOM_SHRINK / 2) - 0.5) < 1e-9);
  assert.equal(grownAt(MUSHROOM_LASTS + MUSHROOM_SHRINK), 0);
  assert.equal(MUSHROOM_LASTS, 90);
  const spots = ringSpots();
  assert.equal(spots.filter((s) => s[0] === 0).length, CAP_COUNT);
  assert.equal(spots.filter((s) => s[0] === 1).length, SMALL_COUNT);

  const match = clearing('a', 'b');
  put(match, 0, 100, 100);
  put(match, 1, -100, -100);
  sprout(match);
  const began = match.view().mushrooms;
  assert.ok(began !== null);
  assert.equal(match.view().shrooms.length, CAP_COUNT + SMALL_COUNT);
  run(match, MUSHROOM_LASTS - 5);
  // The state says when they sprouted, the same every tick.
  assert.equal(match.view().mushrooms, began);
  run(match, 5 + MUSHROOM_SHRINK + 0.2);
  assert.equal(match.view().mushrooms, null);
  assert.deepEqual(match.view().shrooms, []);
  // They never hurt anyone and never end the game.
  assert.equal(match.phase, 'play');
  for (const p of match.players) assert.equal(p.hp, MAX_HP);
});

test('walking into a big mushroom bounces you up over the trees, softer than a pad, then you float down', () => {
  const match = clearing('a', 'b');
  put(match, 1, -100, -100);
  sprout(match);
  const c = cap(match);
  only(match, c, 0, 4);
  put(match, 0, 0, 0);
  const p = match.players[0]!;
  let boinged = false;
  let top = 0;
  for (let i = 0; i < 20 * 6; i++) {
    match.input('a', i < 10 ? [0, 1] : [0, 0], [0, 0], false, 0, match.madeAt);
    tick(match);
    const view = match.view();
    if (view.boings.some(([who, id]) => who === 'a' && id === c.id)) boinged = true;
    top = Math.max(top, p.y);
  }
  assert.ok(boinged, 'no boing');
  const expected = CAP_TOP + (CAP_LAUNCH * CAP_LAUNCH) / (2 * GRAVITY);
  assert.ok(top > 12 && top < expected + 0.5, `topped out at ${top}`);
  // A pad throws you higher.
  assert.ok(top < 36 ** 2 / (2 * GRAVITY));
  // Floating straight back down onto it bounces you again, like a trampoline, until you steer off it.
  assert.ok(p.tally.pads >= 1);

  // Falling onto a cap from above bounces you too, even under a parachute.
  put(match, 0, 0, 4);
  Object.assign(p, { y: 6, vy: -7, gliding: true });
  let again = false;
  for (let i = 0; i < 20; i++) {
    match.input('a', [0, 0], [0, 0], false, 0, match.madeAt);
    tick(match);
    again ||= match.view().boings.some(([who]) => who === 'a');
  }
  assert.ok(again);
});

test("caps don't bounce while they're still popping up, or once they start to shrink", () => {
  const match = clearing('a', 'b');
  put(match, 1, -100, -100);
  match.mushroomAt = match.playTime;
  tick(match);
  const c = cap(match);
  only(match, c, 0, 0);
  put(match, 0, 0, 0);
  tick(match);
  assert.ok(match.view().boings.length === 0 && match.players[0]!.vy <= 0);
  run(match, MUSHROOM_LASTS + 0.1);
  put(match, 0, 0, 0);
  run(match, 0.5);
  assert.ok(match.players[0]!.y < 0.1);
});

test('your browser bounces off a cap just as the server does', () => {
  const match = clearing('a');
  sprout(match);
  const c = cap(match);
  only(match, c, 0, 3);
  put(match, 0, 0, 0);
  const body = { x: 0, y: 0, z: 0, vy: 0 };
  const flight = { gliding: false, rising: false, padReady: 0 };
  const caps = [{ id: c.id, x: c.x, y: c.y, z: c.z }];
  let hit = -1;
  for (let i = 0; i < 40; i++) {
    match.input('a', i < 10 ? [0, 1] : [0, 0], [0, 0], false, 0, match.madeAt);
    tick(match);
    const h = stepFlight(match.arena!, body, flight, i < 10 ? 0 : 0, i < 10 ? 1 : 0, TICK_MS / 1000, i * 0.05, true, 1, caps);
    if (h >= 0) hit = h;
    const p = match.players[0]!;
    assert.ok(Math.abs(p.y - body.y) < 1e-6 && Math.abs(p.z - body.z) < 1e-6, `tick ${i}: server ${p.y}, browser ${body.y}`);
  }
  assert.equal(hit, CAP_HIT + c.id);
});

test('eating a small mushroom makes you tiny or giant for 15 s, and it grows back', () => {
  const match = clearing('a', 'b');
  put(match, 1, -100, -100);
  sprout(match);
  const m = small(match);
  only(match, m, 0, 1);
  put(match, 0, 0, 0);
  const p = match.players[0]!;
  tick(match);
  const view = match.view();
  assert.equal(view.munches.length, 1);
  const [who, size, id] = view.munches[0]!;
  assert.equal(who, 'a');
  assert.equal(id, m.id);
  assert.ok(size === 1 || size === 2);
  assert.equal(p.size, size);
  const me = view.players.find((q) => q.id === 'a')!;
  assert.equal(me.size, size);
  assert.ok(me.sizeLeft > SIZE_LASTS - 0.2 && me.sizeLeft <= SIZE_LASTS);
  // It's gone until it grows back.
  assert.ok(!view.shrooms.some((s) => s[0] === m.id));
  put(match, 0, 50, 50);
  run(match, SIZE_LASTS - 0.5);
  assert.equal(p.size, size);
  let shrunk = false;
  for (let i = 0; i < 20; i++) {
    tick(match);
    shrunk ||= match.view().shrunk.includes('a');
  }
  assert.ok(shrunk);
  assert.equal(p.size, 0);
  assert.equal(match.view().players[0]!.sizeLeft, 0);
  run(match, SMALL_REGROW - SIZE_LASTS);
  assert.ok(match.view().shrooms.some((s) => s[0] === m.id));

  // Both sizes come up, about half and half.
  const sizes = [0, 0, 0];
  for (let i = 0; i < 40; i++) {
    for (const s of match.shrooms) s.backAt = 0;
    only(match, m, 0, 1);
    put(match, 0, 0, 0);
    tick(match);
    sizes[p.size] = (sizes[p.size] ?? 0) + 1;
  }
  assert.ok(sizes[1]! > 8 && sizes[2]! > 8, sizes.join());
});

/** Makes player 0 tiny (1) or giant (2) for a while. */
function make(match: Match, size: 1 | 2) {
  Object.assign(match.players[0]!, { size, sizeUntil: match.now + SIZE_LASTS });
}

test('tiny and giant both walk a bit faster than normal', () => {
  for (const size of [0, 1, 2] as const) {
    const match = clearing('a', 'b');
    put(match, 0, 0, 0);
    put(match, 1, -100, -100);
    if (size) make(match, size);
    run(match, 0.05);
    const from = match.players[0]!.z;
    for (let i = 0; i < 20; i++) {
      match.input('a', [0, 1], [0, 0], false, 0, match.madeAt);
      tick(match);
    }
    const went = match.players[0]!.z - from;
    assert.ok(Math.abs(went - WALK_SPEED * SIZE_SPEED[size]) < 0.2, `size ${size} went ${went}`);
  }
  assert.ok(SIZE_SPEED[1] > 1 && SIZE_SPEED[2] > 1);
});

/** Player 0 fires one sniper shot along `aim` at player 1 standing at (x, z). Returns what it took off them. */
function snipe(match: Match, x: number, z: number, aim: [number, number]): number {
  const [a, b] = match.players as [typeof match.players[0], typeof match.players[0]];
  put(match, 1, x, z);
  Object.assign(b, { hp: MAX_HP, shield: 0, armor: 0 });
  a.owned = 0b111111;
  fillGuns([a]);
  a.weapon = WEAPONS.indexOf('sniper');
  a.nextShot = 0;
  for (let i = 0; i < 3; i++) {
    match.input('a', [0, 0], aim, false, 0, match.madeAt, true);
    tick(match);
  }
  match.input('a', [0, 0], aim, true, 0, match.madeAt, true);
  tick(match);
  match.input('a', [0, 0], aim, false, 0, match.madeAt, true);
  tick(match);
  return MAX_HP - b.hp;
}

test("tiny: a smaller hit box, and your shots do less damage", () => {
  const match = clearing('a', 'b');
  put(match, 0, 0, 0);
  const sniper = SPECS.sniper.damage;
  // A level shot at a normal person's chest hits.
  assert.ok(Math.abs(snipe(match, 0, 20, [0, 0]) - sniper) < 0.01);
  // The same shot goes right over someone tiny.
  match.players[1]!.size = 1;
  match.players[1]!.sizeUntil = Infinity;
  assert.equal(snipe(match, 0, 20, [0, 0]), 0);
  // And just beside them, where it would have clipped someone normal.
  match.players[1]!.size = 0;
  const down = Math.atan2(0.6 - 1.55, 20);
  assert.ok(snipe(match, 0.6, 20, [0, down]) > 0);
  match.players[1]!.size = 1;
  assert.equal(snipe(match, 0.6, 20, [0, down]), 0);
  match.players[1]!.size = 0;
  // Tiny, your own shots do less.
  make(match, 1);
  put(match, 0, 0, 0);
  const done = snipe(match, 0, 20, [0, 0]);
  assert.ok(Math.abs(done - sniper * SIZE_DEALS[1]) < 0.01, `${done}`);
  assert.ok(SIZE_DEALS[1] < 1);
});

test('giant: a bigger hit box, but you take less damage', () => {
  const match = clearing('a', 'b');
  put(match, 0, 0, 0);
  // Aimed well over a normal person's head: a miss, but it hits a giant.
  const up = Math.atan2(3 - 1.55, 20);
  assert.equal(snipe(match, 0, 20, [0, up]), 0);
  match.players[1]!.size = 2;
  match.players[1]!.sizeUntil = Infinity;
  const taken = snipe(match, 0, 20, [0, up]);
  assert.ok(Math.abs(taken - SPECS.sniper.damage * SIZE_TAKES[2]) < 0.01, `${taken}`);
  // And off to the side, too.
  match.players[1]!.size = 0;
  assert.equal(snipe(match, 1.3, 20, [0, 0]), 0);
  match.players[1]!.size = 2;
  assert.ok(snipe(match, 1.3, 20, [0, 0]) > 0);
  assert.ok(SIZE_TAKES[2] < 1);
  // A giant's eyes, where their shots start, are up high.
  make(match, 2);
  match.players[1]!.size = 0;
  put(match, 0, 0, 0);
  assert.equal(snipe(match, 0, 20, [0, 0]), 0);
  assert.ok(snipe(match, 0, 20, [0, Math.atan2(1 - 3.1, 20)]) > 0);
});

test('being knocked out puts you back to normal size', () => {
  const match = clearing('a', 'b', 'c');
  put(match, 0, 0, 0);
  put(match, 2, 50, 50);
  make(match, 2);
  const p = match.players[0]!;
  p.hp = 1;
  Object.assign(match.players[1]!, { owned: 0b111111, weapon: WEAPONS.indexOf('sniper'), nextShot: 0 });
  fillGuns([match.players[1]!]);
  put(match, 1, 0, 20);
  match.input('b', [0, 0], [Math.PI, Math.atan2(1.6 - 1.55, 20)], true, 0, match.madeAt, true);
  tick(match);
  assert.equal(p.alive, false);
  assert.equal(p.size, 0);
});

test('cues: a fanfare as they sprout, a bloop or boing as you eat one, a pop when it wears off', () => {
  const match = clearing('a', 'b');
  put(match, 0, 100, 100);
  put(match, 1, -100, -100);
  let before = match.view();
  match.mushroomAt = match.playTime;
  tick(match);
  let after = match.view();
  assert.ok(cuesFor(before, after, 'a').includes('mushrooms'));
  assert.ok(cuesFor(before, after, 'b').includes('mushrooms'));
  run(match, MUSHROOM_SPROUT + 0.1);
  only(match, small(match), 100, 101);
  before = match.view();
  tick(match);
  after = match.view();
  const size = match.players[0]!.size;
  assert.ok(cuesFor(before, after, 'a').includes(size === 1 ? 'tiny' : 'giant'));
  // Too far away to hear someone else's.
  assert.ok(!cuesFor(before, after, 'b').some((c) => c === 'tiny' || c === 'giant'));
  match.players[0]!.sizeUntil = match.now + 0.01;
  before = match.view();
  tick(match);
  assert.ok(cuesFor(before, match.view(), 'a').includes('sizeBack'));
  // Someone else bouncing off a cap nearby.
  const c = cap(match);
  only(match, c, 0, 3);
  put(match, 1, 0, 0);
  put(match, 0, 0, -20);
  let heard = false;
  for (let i = 0; i < 20; i++) {
    match.input('b', [0, 1], [0, 0], false, 0, match.madeAt);
    before = match.view();
    tick(match);
    heard ||= cuesFor(before, match.view(), 'a').includes('capBoing');
  }
  assert.ok(heard);
  run(match, MUSHROOM_LASTS - 5);
  before = match.view();
  let gone = false;
  for (let i = 0; i < 20 * (MUSHROOM_SHRINK + 6); i++) {
    tick(match);
    const now = match.view();
    gone ||= cuesFor(before, now, 'a').includes('mushroomsGone');
    before = now;
  }
  assert.ok(gone);
});

test('bots grab small mushrooms close by and sometimes bounce on the caps', () => {
  const match = clearing('a', 'b');
  put(match, 1, 120, 120);
  sprout(match);
  only(match, small(match), 0, 10);
  // With no loot box about, which it'd rather have.
  match.arena!.loot = [];
  put(match, 0, 0, 0);
  const bot = new Bot('a', seeded(4));
  for (let i = 0; i < 20 * 4 && match.players[0]!.size === 0; i++) {
    bot.think(match);
    tick(match);
  }
  assert.ok(match.players[0]!.size !== 0, 'it never ate the mushroom');

  // Whole Forest games with bots, the mushrooms forced on, play to the end, and bots use the caps.
  let bounced = 0;
  let ate = 0;
  // The ring isn't always near anyone, so play on until it's been used both ways.
  for (let seed = 0; seed < 3 || (seed < 20 && !(bounced && ate)); seed++) {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const random = seeded(seed + 30);
    const game = new Match(ids, random, { map: 'forest', mushrooms: true });
    const bots = ids.map((id) => new Bot(id, random));
    for (let i = 0; i < 20 * 400 && !game.finished; i++) {
      for (const b of bots) b.think(game);
      tick(game);
      const view = game.view();
      bounced += view.boings.length;
      ate += view.munches.length;
    }
    assert.ok(game.finished);
    assert.ok(game.winnerIds().length >= 1);
  }
  assert.ok(bounced > 0, 'no bot bounced');
  assert.ok(ate > 0, 'no bot ate one');
});
