import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AMMO, freshRounds, nextWeapon } from '../src/ammo.ts';
import type { Rounds } from '../src/ammo.ts';
import { buildArena, crownTop, MAP_KINDS, trunkHeight } from '../src/arena.ts';
import type { Box, MapKind, Tree } from '../src/arena.ts';
import { AWARD_LOOKS, newTally, pickAwards } from '../src/awards.ts';
import type { Entrant } from '../src/awards.ts';
import { Bot, BUBBLE_MIDDLE } from '../src/bot.ts';
import {
  BUBBLE_GUN, BUBBLE_RADIUS, BUBBLE_SPEED, bubbleAt, CATCH_AGAIN, CATCH_HEIGHT, CATCH_RADIUS, CATCH_SECONDS, fallDamage, floatAt, floatTime, roomAbove,
} from '../src/bubble.ts';
import { cuesFor } from '../src/cues.ts';
import { ALIEN_HP } from '../src/invasion.ts';
import type { Alien } from '../src/invasion.ts';
import type { Kraken } from '../src/kraken.ts';
import { Match } from '../src/match.ts';
import { GRAVITY } from '../src/physics.ts';
import { PIGEON_HP } from '../src/pigeon.ts';
import type { Pigeon } from '../src/pigeon.ts';
import { rumbleFor } from '../src/rumble.ts';
import { Self } from '../src/self.ts';
import { hasWeapon, MALLET, MAX_HP, SPECS, TICK_MS, WEAPONS } from '../src/shared.ts';
import type { State } from '../src/shared.ts';
import { canUse } from '../src/use.ts';
import { giveGuns } from './guns.ts';

const DT = TICK_MS / 1000;
const slot = (id: (typeof WEAPONS)[number]) => WEAPONS.indexOf(id);

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** A match on a map with everything solid taken away, and no surprises, just as the fight starts. */
function fight(ids: string[], kind: MapKind = 'city', ammo: 'limited' | 'endless' = 'limited') {
  const match = new Match(ids, seeded(1), {}, ammo);
  match.useMap(kind, 7);
  for (const at of ['ufoAt', 'squatchAt', 'pigeonAt', 'pirateAt', 'gnomeAt', 'tsunamiAt', 'krakenAt', 'chickenAt', 'zooAt', 'nightAt', 'mushroomAt', 'discoAt', 'lowGravityAt'] as const) {
    match[at] = Infinity;
  }
  const arena = match.arena!;
  arena.boxes = [];
  arena.trees = [];
  arena.hills = [];
  arena.valleys = [];
  arena.pickups = [];
  arena.loot = [];
  arena.pads = [];
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  return match;
}
const who = (match: Match, id: string) => match.players.find((p) => p.id === id)!;
function put(match: Match, id: string, x: number, z: number, y = 0) {
  Object.assign(who(match, id), { x, z, y, vy: 0, gliding: false, dropping: false, past: [], lows: [], shove: [0, 0] });
}
/** Pulls the trigger for one tick, straight ahead unless told otherwise. */
function fire(match: Match, id = 'a', aim: [number, number] = [0, 0]): State {
  who(match, id).nextShot = 0;
  match.input(id, [0, 0], aim, true, 0, match.madeAt);
  match.tick();
  match.input(id, [0, 0], aim, false, 0, match.madeAt);
  return match.view();
}
/** Runs until `done`, or too long, and hands back every state. */
function until(match: Match, done: (state: State) => boolean, seconds = 8): State[] {
  const states: State[] = [];
  for (let i = 0; i < seconds / DT; i++) {
    match.tick();
    states.push(match.view());
    if (done(states.at(-1)!)) return states;
  }
  assert.fail('it never happened');
}
/** a catches b in a bubble, 8 units ahead. Someone else is far off, so the fight goes on. */
function caught(match: Match): void {
  put(match, 'a', 0, 0);
  put(match, 'b', 0, 8);
  put(match, 'c', 120, 120);
  giveGuns([who(match, 'a')], 'bubble');
  fire(match);
  until(match, (s) => s.catches.length > 0);
  assert.ok(who(match, 'b').caught);
}
const landed = (match: Match, id = 'b') => () => !who(match, id).caught && !who(match, id).falling;

test('the bubble gun is slot 6, and holds 3 with 6 spare', () => {
  assert.equal(BUBBLE_GUN, 5);
  assert.equal(WEAPONS.at(-1), 'flame', 'the archived gun stays out of the way');
  assert.deepEqual(freshRounds(BUBBLE_GUN), [3, 6]);
  const match = fight(['a', 'b']);
  match['take'](who(match, 'a'), 'bubble');
  assert.equal(who(match, 'a').weapon, BUBBLE_GUN);
  for (let i = 0; i < 3; i++) fire(match);
  assert.deepEqual(who(match, 'a').ammo[BUBBLE_GUN], [0, 6]);
  assert.equal(match.view().shots.length, 1);
  match.tick();
  fire(match);
  assert.equal(match.view().shots.length, 0, 'reloading');
  for (let t = 0; t < AMMO.bubble!.reload + 0.1; t += DT) match.tick();
  assert.deepEqual(who(match, 'a').ammo[BUBBLE_GUN], [3, 3]);
});

test('a bubble is slow, wobbles, and pops by itself in the end or on a wall', () => {
  const b = { id: 4, from: [0, 1.5, 0] as [number, number, number], dir: [0, 0, 1] as [number, number, number] };
  assert.deepEqual(bubbleAt(b, 0), [0, 1.5, 0]);
  const spots = Array.from({ length: 40 }, (_, i) => bubbleAt(b, i * DT));
  assert.ok(spots.some(([x]) => x > 0.3) && spots.some(([x]) => x < -0.3), 'side to side');
  for (const [x, y] of spots) assert.ok(Math.abs(x) < 0.5 && Math.abs(y - 1.5) < 0.3);
  assert.ok(BUBBLE_SPEED < 25, 'you can see it coming');

  const match = fight(['a', 'b']);
  put(match, 'a', 0, 0);
  put(match, 'b', 100, 100);
  giveGuns([who(match, 'a')], 'bubble');
  assert.equal(fire(match).bubbles.length, 1);
  const states = until(match, (s) => s.bubbles.length === 0);
  assert.ok(Math.abs(states.length * DT - SPECS.bubble.range / BUBBLE_SPEED) < 0.15);
  assert.equal(states.at(-1)!.bursts[0]![3], BUBBLE_RADIUS);
  assert.ok(Math.abs(states.at(-1)!.bursts[0]![2] - SPECS.bubble.range) < 1.5);

  const wall: Box = { x0: -5, x1: 5, z0: 10, z1: 12, h: 6, look: 'building', tint: 0 };
  match.arena!.boxes = [wall];
  put(match, 'b', 0, 15);
  fire(match);
  const [x, , z] = until(match, (s) => s.bursts.length > 0).at(-1)!.bursts[0]!;
  assert.ok(Math.abs(x) < 1 && Math.abs(z - 10) < 0.1);
  assert.equal(who(match, 'b').caught, null);
  // Right up against it too.
  put(match, 'a', 0, 9.5);
  fire(match);
  match.tick();
  assert.equal(match.bubbles.length, 0);
});

test('it floats you about 12 units up in 3 s, then pops, and the fall does 20', () => {
  assert.equal(CATCH_HEIGHT, 12);
  assert.equal(CATCH_SECONDS, 3);
  assert.equal(floatAt(0), 0);
  assert.equal(floatAt(CATCH_SECONDS), CATCH_HEIGHT);
  for (let t = 0; t < 3; t += 0.1) assert.ok(floatAt(t + 0.1) > floatAt(t));
  assert.ok(Math.abs(floatAt(floatTime(5)) - 5) < 0.01);

  const match = fight(['a', 'b', 'c']);
  caught(match);
  const b = who(match, 'b');
  const [x, z] = [b.x, b.z];
  const up = until(match, (s) => s.bursts.length > 0);
  assert.ok(Math.abs(up.length * DT - 3) < 0.1, `${up.length * DT} s`);
  assert.ok(Math.abs(b.y - 12) < 0.05, `${b.y} up`);
  assert.deepEqual([b.x, b.z], [x, z]);
  assert.equal(b.hp, MAX_HP, 'nothing hurts on the way up');
  assert.ok(up.at(-1)!.bursts[0]![3] === CATCH_RADIUS);
  const down = until(match, landed(match));
  assert.ok(Math.abs(down.length * DT - Math.sqrt((2 * 12) / GRAVITY)) < 0.15);
  assert.ok(Math.abs(b.hp - 80) < 0.1, `left with ${b.hp}`);
  assert.deepEqual(down.at(-1)!.hits, [['a', 'b', 20]]);
});

test('in the bubble you can look around, but not move, jump, shoot, swing, reload, dance or use things', () => {
  const match = fight(['a', 'b', 'c']);
  giveGuns([who(match, 'b')]);
  who(match, 'b').ammo[slot('smg')] = [10, 20];
  put(match, 'b', 0, 8);
  match.reload('b');
  assert.ok(who(match, 'b').reloadAt > 0);
  caught(match);
  const b = who(match, 'b');
  assert.equal(b.reloadAt, 0, 'it stops a reload');
  const [x, z] = [b.x, b.z];
  for (let i = 0; i < 20; i++) {
    match.input('b', [1, 0], [1.2, 0.4], true, 0, match.madeAt, false, 0, true, true, true);
    match.jump('b');
    match.reload('b');
    match.dance('b', 1);
    match.tick();
    const view = match.view();
    assert.equal(view.shots.length, 0);
    assert.equal(view.players.find((p) => p.id === 'b')!.firing, false);
  }
  assert.deepEqual([b.x, b.z, b.dance, b.reloadAt, b.slide.on], [x, z, 0, 0, false]);
  assert.ok(Math.abs(b.yaw - 1.2) < 1e-9 && b.pitch === 0.4, 'but they can look');
  assert.deepEqual(b.ammo[slot('smg')], [10, 20]);
  match.pickWeapon('b', MALLET);
  match.input('b', [0, 0], [0, 0], true, 0, match.madeAt);
  match.tick();
  assert.equal(match.view().swings.length, 0);
  assert.ok(canUse({ alive: true, gliding: false, firing: false, dance: 0, washed: 0, caught: null }));
  assert.ok(!canUse({ alive: true, gliding: false, firing: false, dance: 0, washed: 0, caught: b.caught }));
});

test('shield and armor soak up the fall, and a knockout from it counts for whoever fired', () => {
  const match = fight(['a', 'b', 'c']);
  caught(match);
  const b = who(match, 'b');
  Object.assign(b, { shield: 10, armor: 50 });
  until(match, landed(match));
  assert.ok(Math.abs(b.shield) < 0.1 && Math.abs(b.armor - 45) < 0.1 && Math.abs(b.hp - 95) < 0.1, `${b.shield} ${b.armor} ${b.hp}`);

  const last = fight(['a', 'b', 'c']);
  caught(last);
  who(last, 'b').hp = 15;
  const states = until(last, (s) => s.outs.length > 0);
  assert.deepEqual(states.at(-1)!.outs, [['a', 'b', BUBBLE_GUN]]);
  assert.equal(who(last, 'a').kills, 1);
  assert.equal(who(last, 'b').by, 'a');
});

test('no other fall hurts', () => {
  const match = fight(['a', 'b', 'c']);
  put(match, 'b', 0, 0, 30);
  for (let i = 0; i < 60; i++) match.tick();
  assert.equal(who(match, 'b').y, 0);
  assert.equal(who(match, 'b').hp, MAX_HP);
});

test('anyone can pop it early, by shooting or bonking it: that hit does nothing else, and the fall hurts less', () => {
  for (const [weapon, by] of [['shotgun', 'c'], ['smg', 'a'], ['rpg', 'c'], ['flame', 'c'], ['mallet', 'c']] as const) {
    const match = fight(['a', 'b', 'c']);
    caught(match);
    const b = who(match, 'b');
    while (b.y < 3) match.tick();
    const p = who(match, by);
    giveGuns([p], weapon);
    put(match, by, b.x, b.z - 3, b.y);
    fire(match, by);
    if (weapon === 'rpg') until(match, () => !b.caught, 1);
    assert.equal(b.caught, null, `${weapon} pops it`);
    assert.equal(b.hp, MAX_HP, `${weapon} doesn't hurt them too`);
    assert.deepEqual(b.shove, [0, 0], 'and nobody goes flying');
    const from = b.y;
    assert.ok(from < 5);
    until(match, landed(match));
    assert.ok(Math.abs(MAX_HP - b.hp - fallDamage(from)) < 0.1, `${weapon}: lost ${MAX_HP - b.hp} from ${from}`);
    assert.ok(b.hp > 90);
    assert.equal(b.tally.taken > 0, true);
  }
  assert.equal(fallDamage(6), 10);
  assert.equal(fallDamage(40), 20, 'never more than 20');
  assert.equal(fallDamage(-1), 0);
});

test('the bubble is as big a target as it looks', () => {
  const match = fight(['a', 'b', 'c']);
  caught(match);
  const b = who(match, 'b');
  giveGuns([who(match, 'c')], 'sniper');
  put(match, 'c', b.x + 1.2, b.z - 10, 0);
  fire(match, 'c', [0, Math.atan2(b.y + 0.9 - 1.55, 10)]);
  assert.equal(b.caught, null);
});

test('it pops under a roof or a tree, and landing on a roof counts as landing', () => {
  // Under the eaves of a real cabin.
  const forest = buildArena('forest', 3);
  const cabin = forest.boxes.find((o) => o.roof)!;
  const beside = roomAbove({ boxes: [cabin], trees: [] }, cabin.x1 + 0.6, 0, (cabin.z0 + cabin.z1) / 2);
  assert.ok(Math.abs(beside - (cabin.h - 0.9 - CATCH_RADIUS)) < 1e-9);
  assert.equal(roomAbove({ boxes: [cabin], trees: [] }, cabin.x1 + 3, 0, (cabin.z0 + cabin.z1) / 2), Infinity);
  assert.equal(roomAbove({ boxes: [cabin], trees: [] }, (cabin.x0 + cabin.x1) / 2, cabin.roof!.top, (cabin.z0 + cabin.z1) / 2), Infinity, 'up on the roof');

  const oak: Tree = { x: 1, z: 8, y: 0, size: 1.4, kind: 'round' };
  const match = fight(['a', 'b', 'c']);
  match.arena!.trees = [oak];
  caught(match);
  const b = who(match, 'b');
  until(match, (s) => s.bursts.length > 0);
  assert.ok(Math.abs(b.y + 0.9 + CATCH_RADIUS - trunkHeight(oak)) < 0.2, `popped at ${b.y}`);
  until(match, landed(match));
  assert.ok(b.hp > 90 && b.hp < MAX_HP);
  // From the top of the tree there's nothing in the way.
  assert.equal(roomAbove({ boxes: [], trees: [oak] }, 1, crownTop(oak), 8), Infinity);

  // Popped over a roof: it's a shorter fall.
  const roof = fight(['a', 'b', 'c']);
  caught(roof);
  const over = who(roof, 'b');
  until(roof, (s) => s.bursts.length > 0);
  roof.arena!.boxes = [{ x0: -5, x1: 5, z0: 3, z1: 13, h: 6, look: 'building', tint: 0 }];
  until(roof, landed(roof));
  assert.equal(over.y, 6);
  assert.ok(Math.abs(over.hp - 90) < 0.1, `${over.hp}`);
});

test('nobody can be caught again for 3 s after one pops', () => {
  const match = fight(['a', 'b', 'c']);
  caught(match);
  const b = who(match, 'b');
  until(match, (s) => s.bursts.length > 0);
  const popped = match.now;
  until(match, landed(match));
  let seen = 0;
  for (;;) {
    who(match, 'a').ammo[BUBBLE_GUN] = [3, 0];
    if (match.bubbles.length === 0) fire(match);
    else match.tick();
    const view = match.view();
    if (view.catches.length > 0) break;
    seen += view.bursts.length;
    assert.ok(match.now < popped + 6);
  }
  assert.ok(match.now >= popped + CATCH_AGAIN - 1e-6, `caught again after ${match.now - popped} s`);
  assert.ok(seen > 0, 'the bubbles before that just popped on them');
  assert.ok(b.caught);
});

test('a bubble popping one that has someone in it does not catch them again', () => {
  const match = fight(['a', 'b', 'c']);
  caught(match);
  const b = who(match, 'b');
  fire(match, 'a', [0, 0.05]);
  until(match, (s) => s.bursts.length > 0, 1.5);
  assert.equal(b.caught, null);
  assert.ok(b.y < 6);
});

test('it catches people under a parachute, sliding or washed away, and never the one who fired it', () => {
  const match = fight(['a', 'b', 'c']);
  put(match, 'a', 0, 0);
  put(match, 'c', 120, 120);
  giveGuns([who(match, 'a')], 'bubble');
  put(match, 'b', 0, 6, 0.3);
  Object.assign(who(match, 'b'), { gliding: true, washed: 1 });
  fire(match);
  until(match, (s) => s.catches.length > 0);
  const b = who(match, 'b');
  assert.deepEqual([b.gliding, b.washed, b.slide.on], [false, 0, false]);
  // Straight up at their own feet: it can't catch them.
  who(match, 'a').ammo[BUBBLE_GUN] = [3, 0];
  fire(match, 'a', [0, -1.4]);
  assert.equal(who(match, 'a').caught, null);
});

test('it floats aliens too, and drops them', () => {
  const match = fight(['a', 'b']);
  put(match, 'a', 0, 0);
  put(match, 'b', 120, 120);
  giveGuns([who(match, 'a')], 'bubble');
  const alien: Alien = {
    id: 9, ufo: 1, x: 0, y: 0, z: 8, vy: 0, hp: ALIEN_HP, yaw: 0, mode: 1, target: null, seenSince: 0, reaction: 99, nextShot: Infinity,
    nextThought: Infinity, heading: null, circle: 1, past: [], caught: null, falling: null, bubbleSafe: 0, burstAt: -Infinity,
  };
  match.aliens = [alien];
  fire(match);
  const states = until(match, (s) => s.catches.length > 0);
  assert.deepEqual(states.at(-1)!.catches, [['a', 'alien:9']]);
  assert.equal(match.view().aliens[0]![6], 3);
  until(match, (s) => s.bursts.length > 0);
  assert.ok(Math.abs(alien.y - 12) < 0.05);
  until(match, () => !alien.falling);
  assert.ok(Math.abs(alien.hp - (ALIEN_HP - 20)) < 0.1, `${alien.hp}`);
  assert.equal(who(match, 'a').tally.bubbled, 0, 'the award is for people');
  // Shooting its bubble only pops it. And its saucer can always beam it back up.
  alien.bubbleSafe = 0;
  fire(match);
  until(match, () => !!alien.caught);
  const hp = alien.hp;
  match['hurtAlien'](alien, 50, 'a');
  assert.ok(!alien.caught && alien.hp === hp);
  alien.caught = { by: 'a', at: match.now, from: 0, lasts: 3 };
  alien.mode = 2;
  match.tick();
  assert.equal(alien.caught, null);
});

test('it does nothing to the sasquatch, the pigeon, zoo animals or the kraken: it just pops on them', () => {
  const big: [string, (m: Match) => void][] = [
    ['squatch', (m) => { m.squatch = { x: 0, y: 0, z: 10, vy: 0, yaw: 0, mode: 0, since: m.now, past: [] } as unknown as Match['squatch']; }],
    ['pigeon', (m) => { m.pigeon = { x: 0, y: 0, z: 10, yaw: 0, stage: 1, hp: PIGEON_HP, past: [], nextFlap: Infinity, leaveAt: Infinity, landedAt: m.now, since: m.now } as unknown as Pigeon; }],
    ['kraken', (m) => { m.kraken = { since: m.playTime, sleeping: false, tentacles: [{ id: 1, x: 0, z: 10, mode: 2, since: m.now, tx: 0, tz: 40, hp: 100 }] } as unknown as Kraken; }],
  ];
  for (const [name, bring] of big) {
    const match = fight(['a', 'b']);
    put(match, 'a', 0, 0);
    put(match, 'b', 0, 30);
    giveGuns([who(match, 'a')], 'bubble');
    // Only the bubble moves, so whatever it is stays put.
    who(match, 'a').firing = true;
    who(match, 'a').inputUntil = Infinity;
    bring(match);
    match['fire'](who(match, 'a'));
    match['bursts'] = [];
    for (let i = 0; i < 60 && match.bubbles.length > 0; i++) {
      match.now += DT;
      match['moveBubbles']();
    }
    const [burst] = match['bursts'];
    assert.ok(burst && burst[2] < 11, `${name}: popped at ${burst}`);
    assert.equal(match['catches'].length, 0);
    if (match.pigeon) assert.equal(match.pigeon.hp, PIGEON_HP);
  }
});

test('bubbles do not leave anyone in the air when the fight ends, and the last fall never changes who won', () => {
  const match = fight(['a', 'b', 'c']);
  caught(match);
  match['hurt'](who(match, 'a'), 999, 'zone', -1);
  match['hurt'](who(match, 'c'), 999, 'zone', -1);
  who(match, 'b').hp = 5;
  match.tick();
  assert.equal(match.phase, 'done');
  until(match, landed(match), 6);
  assert.equal(who(match, 'b').hp, 5);
  assert.deepEqual(match.winnerIds(), ['b']);
  assert.ok(who(match, 'b').y < 13);
});

test('getting knocked out in a bubble lets go of it, and the zone still hurts inside one', () => {
  const match = fight(['a', 'b', 'c']);
  caught(match);
  match.zone = () => ({ x: 200, z: 200, r: 1, nx: 200, nz: 200, nr: 1, shrinking: false, wait: 0, hurts: 5 });
  who(match, 'b').hp = 1;
  until(match, (s) => s.outs.some(([, on]) => on === 'b'));
  const b = who(match, 'b');
  assert.deepEqual([b.by, b.caught, b.falling], ['zone', null, null]);
});

test('bubble guns are on every map, a bit rarer than the shotgun, and any other gun is worth more', () => {
  for (const kind of MAP_KINDS) {
    let [bubbles, shotguns] = [0, 0];
    for (let seed = 1; seed <= 10; seed++) {
      const arena = buildArena(kind, seed * 37);
      bubbles += arena.pickups.filter((p) => p.kind === 'bubble').length;
      shotguns += arena.pickups.filter((p) => p.kind === 'shotgun').length;
      // In the same places with endless ammo.
      const spots = (limited: boolean) => buildArena(kind, seed * 37, limited).pickups.filter((p) => p.kind === 'bubble');
      if (seed < 3) assert.deepEqual(spots(false), spots(true));
    }
    assert.ok(bubbles < shotguns && bubbles > shotguns * 0.5, `${kind}: ${bubbles} bubble guns, ${shotguns} shotguns`);
  }
  const ammo = WEAPONS.map((): Rounds => [0, 0]);
  ammo[slot('smg')] = [0, 5];
  ammo[BUBBLE_GUN] = [3, 0];
  const owned = 1 | (1 << slot('smg')) | (1 << BUBBLE_GUN);
  assert.equal(nextWeapon(owned, ammo), BUBBLE_GUN, 'it is ready to fire, and the SMG is not');
  ammo[slot('smg')] = [5, 0];
  assert.equal(nextWeapon(owned, ammo), slot('smg'));
  // Knocked out, they leave the other gun.
  const match = fight(['a', 'b', 'c']);
  giveGuns([who(match, 'b')], 'smg');
  giveGuns([who(match, 'b')], 'bubble');
  match['hurt'](who(match, 'b'), 999, 'a', 0);
  assert.ok(match.drops.some((d) => d.kind === 'smg') && !match.drops.some((d) => d.kind === 'bubble'));
});

test('there is an award for the most people bubbled', () => {
  const match = fight(['a', 'b', 'c']);
  caught(match);
  assert.equal(who(match, 'a').tally.bubbled, 1);
  const entrant = (id: string, bubbled: number): Entrant => ({ id, bot: false, kills: 0, alive: true, by: '', tally: { ...newTally(), bubbled, shots: 99, lasted: 100 } });
  const awards = pickAwards([entrant('a', 2), entrant('b', 5), entrant('c', 0)], 100);
  assert.deepEqual(awards, [['bubbles', 'b', 5]]);
  assert.match(AWARD_LOOKS.bubbles.says(1), /^1 bubble /);
});

test('everyone near hears it, and your controller wobbles', () => {
  const match = fight(['a', 'b', 'c']);
  put(match, 'a', 0, 0);
  put(match, 'b', 0, 8);
  put(match, 'c', 120, 120);
  giveGuns([who(match, 'a')], 'bubble');
  const start = match.view();
  const fired = fire(match);
  assert.ok(cuesFor(start, fired, 'b').includes('farBloop') && !cuesFor(start, fired, 'b').includes('farShot'));
  assert.ok(!cuesFor(start, fired, 'a').includes('farBloop'), 'yours plays the moment you fire');
  const ups = until(match, (s) => s.catches.length > 0);
  for (const id of ['a', 'b']) assert.ok(cuesFor(fired, ups.at(-1)!, id).includes('caught'));
  assert.ok(!cuesFor(fired, ups.at(-1)!, 'c').includes('caught'));
  assert.ok(rumbleFor(ups.at(-1)!, 'b') && !rumbleFor(ups.at(-1)!, 'a'));
  const pops = until(match, (s) => s.bursts.length > 0);
  assert.ok(cuesFor(ups.at(-1)!, pops.at(-1)!, 'b').includes('burst'));
});

test('your own browser floats you up and drops you just as the server does', () => {
  const match = fight(['a', 'b', 'c']);
  caught(match);
  const b = who(match, 'b');
  const self = new Self(match.arena!, match.view().players.find((p) => p.id === 'b')!);
  const [, from, lasts] = match.view().players.find((p) => p.id === 'b')!.caught!;
  let since = 0;
  while (b.caught) {
    match.tick();
    since += DT;
    const now = match.now * 1000;
    self.float({ x: b.x, y: from + floatAt(Math.min(since, lasts)), z: b.z }, now);
    assert.ok(Math.abs(self.body.y - b.y) < 0.02, `${self.body.y} and ${b.y}`);
  }
  while (b.falling) {
    match.tick();
    self.step([0, 0], DT, match.now * 1000, true);
    assert.ok(Math.abs(self.body.y - b.y) < 0.05, `${self.body.y} and ${b.y}`);
  }
  assert.equal(self.body.y, 0);
});

// --- Bots ---

test('bots blow bubbles at middle range, and use something else up close, far off, and on anyone a bubble cannot catch', () => {
  const holding = (distance: number, more: (m: Match) => void = () => {}) => {
    const match = fight(['bot', 'b', 'c']);
    put(match, 'bot', 0, 0);
    put(match, 'b', 0, distance);
    put(match, 'c', 150, 150);
    giveGuns([who(match, 'bot')], 'bubble');
    giveGuns([who(match, 'bot')], 'smg');
    more(match);
    new Bot('bot', seeded(4)).think(match);
    return WEAPONS[who(match, 'bot').weapon];
  };
  assert.equal(holding((BUBBLE_MIDDLE[0] + BUBBLE_MIDDLE[1]) / 2), 'bubble');
  assert.equal(holding(5), 'smg');
  assert.equal(holding(2), 'mallet');
  assert.equal(holding(40), 'smg');
  assert.equal(holding(15, (m) => { who(m, 'b').bubbleSafe = m.now + 2; }), 'smg');
  assert.equal(holding(15, (m) => { who(m, 'b').caught = { by: 'c', at: m.now, from: 0, lasts: 3 }; }), 'smg');
  assert.equal(holding(15, (m) => { who(m, 'bot').ammo[BUBBLE_GUN] = [0, 6]; }), 'smg');
});

test('bots catch people with it, and shoot people in bubbles only now and then', () => {
  let catches = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const match = fight(['bot', 'b', 'c'], 'city', 'endless');
    put(match, 'bot', 0, 0);
    put(match, 'b', 0, 15);
    put(match, 'c', 150, 150);
    giveGuns([who(match, 'bot')], 'bubble');
    const bot = new Bot('bot', seeded(seed));
    Object.assign(bot, { play: 60 });
    for (let i = 0; i < 20 * 10; i++) {
      bot.think(match);
      match.tick();
      catches += match.view().catches.length;
    }
  }
  assert.ok(catches >= 6, `${catches} catches`);

  // Someone else's bubble, right in front of a bot with an SMG.
  let popped = 0;
  const TRIES = 120;
  for (let seed = 1; seed <= TRIES; seed++) {
    const match = fight(['bot', 'b', 'c'], 'city', 'endless');
    put(match, 'bot', 0, 0);
    put(match, 'b', 0, 9);
    put(match, 'c', 150, 150);
    giveGuns([who(match, 'bot')], 'smg');
    who(match, 'b').caught = { by: 'c', at: match.now, from: 0, lasts: 3 };
    const bot = new Bot('bot', seeded(seed));
    Object.assign(bot, { play: 60 });
    while (who(match, 'b').caught) {
      bot.think(match);
      match.tick();
    }
    if (who(match, 'b').falling!.from < 11.9) popped++;
  }
  assert.ok(popped > 0 && popped < TRIES * 0.35, `popped ${popped} of ${TRIES}`);
});

test('a bot in a bubble waits for it to pop, and one with only a bubble gun keeps looking for another', () => {
  const match = fight(['bot', 'b', 'c']);
  put(match, 'bot', 0, 0);
  put(match, 'b', 0, 60);
  put(match, 'c', 150, 150);
  giveGuns([who(match, 'bot')], 'bubble');
  match.arena!.pickups = [{ x: 0, z: -40, y: 0, kind: 'smg' }];
  match.pickupBackAt = [0];
  const bot = new Bot('bot', seeded(4));
  const me = who(match, 'bot');
  me.caught = { by: 'b', at: match.now, from: 0, lasts: 1 };
  for (let i = 0; i < 10; i++) {
    bot.think(match);
    match.tick();
  }
  assert.ok(me.x === 0 && me.z === 0 && me.y > 0);
  for (let i = 0; i < 20 * 12 && !hasWeapon(me.owned, slot('smg')); i++) {
    bot.think(match);
    match.tick();
  }
  assert.ok(hasWeapon(me.owned, slot('smg')));
});

test('whole games with bots play to the end, with people bubbled and nobody left in the air', () => {
  let catches = 0;
  for (const [i, map] of (['city', 'island', 'suburbs', 'forest', 'neon'] as const).entries()) {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const random = seeded(i + 11);
    const match = new Match(ids, random, { map, ufos: 1 });
    const bots = ids.map((id) => new Bot(id, random));
    const stuck = new Map<string, number>();
    for (let t = 0; t < 20 * 420 && !match.finished; t++) {
      for (const b of bots) b.think(match);
      match.tick();
      catches += match.view().catches.length;
      for (const p of match.players) {
        stuck.set(p.id, p.caught ? (stuck.get(p.id) ?? 0) + 1 : 0);
        assert.ok(stuck.get(p.id)! <= CATCH_SECONDS / DT + 1);
      }
    }
    assert.ok(match.finished);
  }
  assert.ok(catches > 0);
});
