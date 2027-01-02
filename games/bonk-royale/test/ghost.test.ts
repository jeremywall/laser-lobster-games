import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groundAt, isFree, SHORE } from '../src/arena.ts';
import type { Arena } from '../src/arena.ts';
import { cuesFor } from '../src/cues.ts';
import {
  floatGhost, mayWatch, GHOST_DELAY, GHOST_HIGH, GHOST_LOW, GHOST_SEA, GHOST_SPEED, GIFT_ARMOR, GIFT_COOLDOWN, GIFT_HEAL, GIFT_ROOM, GIFT_RUSH,
  GIFT_SHIELD, giftToast, SLIME_AGAIN, SLIME_COOLDOWN, slimeCharge, touches,
} from '../src/ghost.ts';
import { Bot } from '../src/bot.ts';
import { SPRINT_LASTS } from '../src/sprint.ts';
import { pickAwards, AWARD_LOOKS, newTally } from '../src/awards.ts';
import { Match } from '../src/match.ts';
import { HEIGHT, WALK_SPEED } from '../src/physics.ts';
import { MAX_ARMOR, MAX_HP, MAX_SHIELD, PICKUPS } from '../src/shared.ts';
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

/** A match on the city map with nothing in the way, and no surprises. */
function fight(...ids: string[]) {
  const match = new Match(ids, seeded(1));
  match.useMap('city', 7);
  match.ufoAt = match.chickenAt = match.discoAt = match.lowGravityAt = Infinity;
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
  assert.equal(view.gift, 0, 'its first gift is ready straight away');
  assert.equal(view.slime, 0, 'and so is its slime');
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

test('ghosts float a bit faster than sprinting, through walls, between their lowest and highest', () => {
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
  who(match, 'a').owned = 0b11111;
  fillGuns([who(match, 'a')]);
  for (const weapon of [0, 1, 3, 4]) {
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

test('a gift every GIFT_COOLDOWN, on its own countdown', () => {
  const match = fight('a', 'b', 'c');
  // Out of the way, so nobody opens it.
  put(match, 'b', -100, 0);
  put(match, 'c', 100, 0);
  haunt(match, 'a');
  match.gift('a');
  match.tick();
  assert.equal(match.drops.filter((d) => d.kind === 'gift').length, 1);
  const a = () => match.view().players.find((p) => p.id === 'a')!;
  assert.ok(Math.abs(a().gift - (GIFT_COOLDOWN - 0.05)) < 0.06);
  assert.equal(a().slime, 0, "dropping a gift doesn't use up the slime");
  match.gift('a');
  match.tick();
  assert.equal(match.drops.filter((d) => d.kind === 'gift').length, 1, 'not again until the countdown is up');
  run(match, GIFT_COOLDOWN - 0.2);
  match.gift('a');
  assert.equal(match.drops.filter((d) => d.kind === 'gift').length, 1, 'still not quite ready');
  run(match, 0.2);
  match.gift('a');
  assert.equal(match.drops.filter((d) => d.kind === 'gift').length, 2);
});

test("players still in can't drop gifts", () => {
  const match = fight('a', 'b', 'c');
  match.gift('a');
  assert.equal(match.drops.length, 0);
});

test('a gift falls to the ground below the ghost and gives anyone hurt GIFT_HEAL health', () => {
  const match = fight('a', 'b', 'c');
  put(match, 'a', 30, 30);
  haunt(match, 'a');
  steer(match, 'a', [0, 0], [0, 0], 1, 1);
  const a = who(match, 'a');
  assert.ok(a.y > GHOST_LOW + 5, 'floating up high');
  match.gift('a');
  run(match, 3);
  const gift = match.drops.find((d) => d.kind === 'gift')!;
  assert.ok(Math.abs(gift.y) < 0.01 && Math.abs(gift.x - 30) < 0.01 && Math.abs(gift.z - 30) < 0.01, 'landed right below');
  assert.equal(match.view().drops.find((d) => d[0] === gift.id)![1], PICKUPS.indexOf('gift'));
  // The ghost itself can't take it.
  assert.ok(match.drops.includes(gift));
  const b = who(match, 'b');
  b.hp = 50;
  put(match, 'b', 30, 30);
  match.tick();
  assert.equal(b.hp, 50 + GIFT_HEAL);
  assert.ok(!match.drops.includes(gift));
  assert.deepEqual(match.view().opened, [['b', 'a', 0, 30, 0, 30]], 'everyone sees it open, from whom, with what');
  assert.ok(GIFT_HEAL < MAX_HP / 2);
});

/** Ghost 'a' drops a gift at (30, 30), and 'b' walks onto it. Returns what was inside. */
function openGift(match: Match): number {
  put(match, 'a', 30, 30);
  haunt(match, 'a');
  match.gift('a');
  run(match, 1);
  assert.equal(match.drops.filter((d) => d.kind === 'gift').length, 1);
  put(match, 'b', 30, 30);
  match.tick();
  assert.equal(match.drops.filter((d) => d.kind === 'gift').length, 0, 'it always opens');
  const opened = match.view().opened;
  assert.equal(opened.length, 1);
  assert.equal(opened[0]![0], 'b');
  assert.equal(opened[0]![1], 'a');
  return opened[0]![2];
}

test('a gift holds what you need: health if hurt, then shield, then armor, then a sugar rush', () => {
  // Hurt: health, even with shield and armor low.
  let match = fight('a', 'b', 'c');
  Object.assign(who(match, 'b'), { hp: 90, shield: 0, armor: 0 });
  assert.equal(openGift(match), 0);
  assert.equal(who(match, 'b').hp, MAX_HP);
  // Full health: shield, counted in their gear.
  match = fight('a', 'b', 'c');
  Object.assign(who(match, 'b'), { hp: MAX_HP, shield: 10, armor: 0 });
  assert.equal(openGift(match), 1);
  assert.equal(who(match, 'b').shield, 10 + GIFT_SHIELD);
  assert.equal(who(match, 'b').tally.gear, GIFT_SHIELD);
  // Full health and shield: armor, topped up only to the most there is.
  match = fight('a', 'b', 'c');
  Object.assign(who(match, 'b'), { hp: MAX_HP, shield: MAX_SHIELD, armor: MAX_ARMOR - 5 });
  assert.equal(openGift(match), 2);
  assert.equal(who(match, 'b').armor, MAX_ARMOR);
  assert.equal(who(match, 'b').tally.gear, 5);
  // Full on everything: a sugar rush, with a full sprint bar.
  match = fight('a', 'b', 'c');
  const b = who(match, 'b');
  Object.assign(b, { hp: MAX_HP, shield: MAX_SHIELD, armor: MAX_ARMOR });
  b.sprint.bar = 0.2;
  assert.equal(openGift(match), 3);
  assert.equal(b.sprint.bar, 1);
  assert.ok(Math.abs(match.view().players.find((p) => p.id === 'b')!.rush - (GIFT_RUSH - 0.05)) < 0.06);
  // The ghost's Secret Santa count is still gifts dropped.
  assert.equal(who(match, 'a').tally.gifts, 1);
});

test('the toast says what was inside and whose ghost it was from', () => {
  assert.equal(giftToast(0, 'Alex'), `🎁 +${GIFT_HEAL} health, from Alex's ghost!`);
  assert.equal(giftToast(1, 'Alex'), `🎁 +${GIFT_SHIELD} shield, from Alex's ghost!`);
  assert.equal(giftToast(2, 'Alex'), `🎁 +${GIFT_ARMOR} armor, from Alex's ghost!`);
  assert.equal(giftToast(3, 'Alex'), `🎁 Sugar rush! Free sprinting for ${GIFT_RUSH} s, from Alex's ghost!`);
});

test('a sugar rush makes sprinting free for GIFT_RUSH, then it costs again', () => {
  const match = fight('a', 'b', 'c');
  const b = who(match, 'b');
  Object.assign(b, { hp: MAX_HP, shield: MAX_SHIELD, armor: MAX_ARMOR });
  assert.equal(openGift(match), 3);
  // Sprint forwards (yaw 0 faces +z) the whole time.
  const sprint = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 20); i++) {
      match.input('b', [0, 1], [0, 0], false, 0, 0, false, 0, true);
      match.tick();
    }
  };
  sprint(GIFT_RUSH - 0.2);
  assert.ok(b.sprint.on, 'sprinting');
  assert.equal(b.sprint.bar, 1, 'for free');
  sprint(0.5);
  assert.equal(match.view().players.find((p) => p.id === 'b')!.rush, 0, 'the rush is over');
  sprint(1);
  assert.ok(b.sprint.on);
  assert.ok(b.sprint.bar < 1 - 0.9 / SPRINT_LASTS, `sprinting costs again (${b.sprint.bar})`);
});

test('a gift never stays unopened when someone still in walks over it', () => {
  const match = fight('a', 'b', 'c');
  Object.assign(who(match, 'b'), { hp: MAX_HP, shield: MAX_SHIELD, armor: MAX_ARMOR });
  Object.assign(who(match, 'c'), { hp: MAX_HP, shield: MAX_SHIELD, armor: MAX_ARMOR });
  put(match, 'a', 30, 30);
  haunt(match, 'a');
  for (let i = 0; i < 3; i++) {
    match.gift('a');
    run(match, 1);
    put(match, i % 2 ? 'c' : 'b', 30, 30);
    match.tick();
    assert.equal(match.drops.filter((d) => d.kind === 'gift').length, 0);
    put(match, 'b', 60, 60);
    put(match, 'c', -60, -60);
    run(match, GIFT_COOLDOWN);
  }
});

test('a gift dropped above a building, roof or tree top falls through to the ground where people can reach it', () => {
  const match = fight('a', 'b', 'c');
  const arena = match.arena!;
  arena.boxes = [{ x0: 20, x1: 40, z0: 20, z1: 40, h: 6, look: 'house', tint: 0 }];
  arena.trees = [{ x: -30, z: -30, y: 0, size: 2, kind: 'round' }];
  // Over the middle of the building: on the ground beside it.
  put(match, 'a', 30, 30);
  haunt(match, 'a');
  steer(match, 'a', [0, 0], [0, 0], 1.5, 1);
  match.gift('a');
  run(match, 4);
  let gift = match.drops.find((d) => d.kind === 'gift')!;
  assert.ok(Math.abs(gift.y) < 0.01, `on the ground, not the roof (${gift.y})`);
  assert.ok(isFree(arena, gift.x, gift.z, GIFT_ROOM), 'outside the building');
  assert.ok(Math.hypot(gift.x - 30, gift.z - 30) < 20, 'near where it was dropped');
  match.drops = [];
  // Over a tree's crown, off its trunk: right below, on the ground.
  const ghost = who(match, 'a');
  Object.assign(ghost, { x: -32.5, z: -30, y: 13 });
  run(match, GIFT_COOLDOWN);
  match.gift('a');
  run(match, 3);
  gift = match.drops.find((d) => d.kind === 'gift')!;
  assert.ok(Math.abs(gift.y) < 0.01 && Math.abs(gift.x + 32.5) < 0.01 && Math.abs(gift.z + 30) < 0.01, 'below the tree top');
});

test("on a real map, a gift dropped over a building's roof lands on the ground", () => {
  const match = new Match(['a', 'b', 'c'], seeded(3));
  match.useMap('suburbs', 7);
  match.ufoAt = match.chickenAt = match.discoAt = match.lowGravityAt = Infinity;
  while (match.phase !== 'play') match.tick();
  const arena = match.arena!;
  const house = arena.boxes.find((b) => b.roof)!;
  assert.ok(house, 'the suburbs have houses');
  const [x, z] = [(house.x0 + house.x1) / 2, (house.z0 + house.z1) / 2];
  const a = who(match, 'a');
  a.hp = 1;
  match['hurt'](a, 5, 'zone', -1);
  run(match, GHOST_DELAY + 0.1);
  Object.assign(a, { x, z, y: house.h + 10 });
  match.gift('a');
  run(match, 4);
  const gift = match.drops.find((d) => d.kind === 'gift')!;
  assert.ok(Math.abs(gift.y - groundAt(arena, gift.x, gift.z)) < 0.01, `on the ground (${gift.y}), not the roof (${house.h})`);
  assert.ok(isFree(arena, gift.x, gift.z, GIFT_ROOM));
});

test('a gift dropped over the sea lands on the nearest dry land', () => {
  const match = new Match(['a', 'b', 'c'], seeded(4));
  match.useMap('island', 7);
  match.ufoAt = match.chickenAt = match.discoAt = match.lowGravityAt = Infinity;
  while (match.phase !== 'play') match.tick();
  const a = who(match, 'a');
  a.hp = 1;
  match['hurt'](a, 5, 'zone', -1);
  run(match, GHOST_DELAY + 0.1);
  Object.assign(a, { x: SHORE + GHOST_SEA - 1, z: 0, y: 5 });
  match.gift('a');
  run(match, 4);
  const gift = match.drops.find((d) => d.kind === 'gift')!;
  assert.ok(Math.hypot(gift.x, gift.z) <= SHORE, `on the island (${Math.hypot(gift.x, gift.z)})`);
  assert.ok(Math.hypot(gift.x - (SHORE + GHOST_SEA), gift.z) < GHOST_SEA + 15, 'on the nearest shore');
  assert.ok(Math.abs(gift.y - groundAt(match.arena!, gift.x, gift.z)) < 0.01);
});

test('a bot at full health goes for a gift nearby', () => {
  const match = fight('a', 'bot', 'c');
  const bot = new Bot('bot', seeded(5));
  const b = who(match, 'bot');
  Object.assign(b, { hp: MAX_HP, shield: MAX_SHIELD, armor: MAX_ARMOR });
  put(match, 'bot', 0, 0);
  put(match, 'c', 150, 150);
  put(match, 'a', 0, 12);
  haunt(match, 'a');
  Object.assign(who(match, 'a'), { x: 0, z: 12 });
  match.gift('a');
  let opened = false;
  for (let i = 0; i < 20 * 8 && !opened; i++) {
    bot.think(match);
    match.tick();
    opened = match.view().opened.some(([by]) => by === 'bot');
  }
  assert.ok(opened, 'the bot walked over and opened it');
});

/** A match with ghost 'a' floating right on top of 'b', and 'c' and 'd' far away. */
function slimeFight() {
  const match = fight('a', 'b', 'c', 'd');
  put(match, 'a', 0, 0);
  put(match, 'b', 30, 30);
  put(match, 'c', -60, -60);
  put(match, 'd', 60, -60);
  haunt(match, 'a');
  const slimes: [string, string][] = [];
  const watch = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 20); i++) {
      match.tick();
      slimes.push(...match.view().slimes);
    }
  };
  return { match, a: who(match, 'a'), slimes, watch };
}

/** An arena with no hills, and one with a steep hill at the middle (r 20, h 10). */
const flat = { hills: [] } as unknown as Arena;
const hilly = { hills: [{ x: 0, z: 0, r: 20, h: 10 }] } as unknown as Arena;

test('touches: on a hillside, a ghost uphill or downhill of a player reaches them, as on flat ground', () => {
  const at = (x: number) => ({ x, y: groundAt(hilly, x, 0), z: 0 });
  const p = at(10);
  assert.ok(groundAt(hilly, 10.9, 0) - p.y < 0 && groundAt(hilly, 9.1, 0) - p.y > 0, 'the hill really slopes there');
  for (const x of [10, 10.9, 9.1]) {
    const g = { x, y: groundAt(hilly, x, 0) + GHOST_LOW, z: 0 };
    assert.ok(touches(hilly, g, p, 0.75, HEIGHT), `a ghost floating low at x=${x} touches`);
  }
  assert.ok(!touches(hilly, { x: 10, y: p.y + 4, z: 0 }, p, 0.75, HEIGHT), 'still not if it floats well over their head');
  // Mid-jump or on a roof (higher over the ground): a ghost floating up to them reaches too.
  const jumping = { ...p, y: p.y + 1.5 };
  assert.ok(touches(hilly, { x: 9.1, y: groundAt(hilly, 9.1, 0) + 2.5, z: 0 }, jumping, 0.75, HEIGHT));
});

test('a ghost slimes a player standing on a hillside, from uphill and from downhill', () => {
  for (const side of [-1, 1]) {
    const match = fight('a', 'b', 'c');
    match.arena!.hills = [{ x: 0, z: 0, r: 20, h: 10 }];
    put(match, 'a', -60, -60);
    put(match, 'b', 10, 0);
    put(match, 'c', 60, 60);
    who(match, 'b').y = groundAt(match.arena!, 10, 0);
    haunt(match, 'a');
    const a = who(match, 'a');
    Object.assign(a, { x: 10 + side * 0.9, z: 0 });
    a.y = groundAt(match.arena!, a.x, 0) + GHOST_LOW;
    const slimes: [string, string][] = [];
    for (let i = 0; i < 10; i++) {
      match.tick();
      slimes.push(...match.view().slimes);
    }
    assert.ok(slimes.some(([g, v]) => g === 'a' && v === 'b'), `slimed from ${side < 0 ? 'uphill' : 'downhill'}`);
  }
});

test('swap and watch presses do nothing as a ghost, or while one is on its way', () => {
  assert.equal(mayWatch(true, false, 'play'), false, 'ghosts never watch');
  assert.equal(mayWatch(true, false, 'done'), false);
  assert.equal(mayWatch(false, false, 'play'), false, 'in the wait before the ghost comes, the camera stays put');
  assert.equal(mayWatch(false, true, 'play'), true, 'alone, there is no ghost, so you watch');
  assert.equal(mayWatch(false, false, 'done'), true, 'out but not a ghost, once the round is over');
});

test('touches: the ghost has to overlap them, across the ground and up and down', () => {
  const p = { x: 0, y: 0, z: 0 };
  assert.ok(touches(flat, { x: 0, y: GHOST_LOW, z: 0 }, p, 0.75, HEIGHT), 'at its lowest it reaches someone standing');
  assert.ok(touches(flat, { x: 1.2, y: 1, z: 0 }, p, 0.75, HEIGHT));
  assert.ok(!touches(flat, { x: 1.5, y: 1, z: 0 }, p, 0.75, HEIGHT), 'too far to the side');
  assert.ok(!touches(flat, { x: 0, y: HEIGHT + 0.1, z: 0 }, p, 0.75, HEIGHT), 'floating over their head');
  assert.ok(!touches(flat, { x: 0, y: -5, z: 0 }, p, 0.75, HEIGHT), 'under them');
});

test('a ghost flying into someone slimes them, and slime does no damage', () => {
  const { match, a, slimes, watch } = slimeFight();
  const b = who(match, 'b');
  b.hp = 60;
  b.dance = 1;
  watch(0.5);
  assert.equal(slimes.length, 0, 'nobody near');
  // Fly straight at b, at its lowest.
  Object.assign(a, { x: 30, z: 26 });
  for (let i = 0; i < 40 && slimes.length === 0; i++) {
    match.input('a', [0, 1], [0, 0], false, 0, 0);
    match.tick();
    slimes.push(...match.view().slimes);
  }
  assert.deepEqual(slimes, [['a', 'b']]);
  assert.equal(b.hp, 60, 'no damage');
  assert.equal(b.alive, true);
  assert.equal(b.dance, 0, 'it stops a dance');
  assert.equal(match.view().hits.length, 0, 'not a hit');
  assert.ok(Math.abs(match.view().players.find((p) => p.id === 'b')!.slimed - SLIME_AGAIN) < 0.06);
  // It doesn't slow them or stop them shooting.
  const z = b.z;
  for (let i = 0; i < 20; i++) {
    match.input('b', [0, 1], [0, 0], true, 0, 0);
    match.tick();
  }
  assert.ok(Math.abs(b.z - z - WALK_SPEED) < 0.3, `walked ${b.z - z}`);
  assert.equal(match.view().players.find((p) => p.id === 'b')!.firing, true);
  // The ghost's tally counts it for the awards; b's doesn't.
  assert.equal(a.tally.slimes, 1);
  assert.equal(b.tally.slimes, 0);
});

test('a ghost waits SLIME_COOLDOWN before it can slime anyone again', () => {
  const { match, a, slimes, watch } = slimeFight();
  Object.assign(a, { x: 30, z: 30 });
  watch(0.1);
  assert.deepEqual(slimes, [['a', 'b']]);
  assert.ok(Math.abs(match.view().players.find((p) => p.id === 'a')!.slime - (SLIME_COOLDOWN - 0.05)) < 0.06);
  // c is fair game, but the ghost isn't ready yet.
  slimes.length = 0;
  Object.assign(a, { x: -60, z: -60 });
  watch(SLIME_COOLDOWN - 0.3);
  assert.equal(slimes.length, 0);
  watch(0.4);
  assert.deepEqual(slimes, [['a', 'c']]);
});

test('nobody is slimed again, by any ghost, for SLIME_AGAIN', () => {
  const { match, a, slimes, watch } = slimeFight();
  // A second ghost, e, ready to slime.
  const e = who(match, 'd');
  haunt(match, 'd');
  assert.equal(e.ghost, true);
  Object.assign(a, { x: 30, z: 30 });
  watch(0.1);
  assert.deepEqual(slimes, [['a', 'b']]);
  // a floats off, and the other ghost floats straight through b meanwhile.
  slimes.length = 0;
  Object.assign(a, { x: 0, z: 0 });
  Object.assign(e, { x: 30, y: GHOST_LOW, z: 30 });
  watch(SLIME_AGAIN - 0.3);
  assert.equal(slimes.length, 0);
  watch(0.4);
  assert.deepEqual(slimes, [['d', 'b']]);
});

test("ghosts don't slime other ghosts", () => {
  const { match, a, slimes, watch } = slimeFight();
  haunt(match, 'c');
  Object.assign(who(match, 'c'), { x: 0, y: GHOST_LOW, z: 0 });
  watch(0.5);
  assert.equal(slimes.length, 0);
  assert.equal(a.tally.slimes, 0);
});

test('browsers hear a ghost appear, a gift, and slime: a whoosh for the ghost and a squelch near who it got', () => {
  const match = fight('a', 'b', 'c');
  put(match, 'a', 0, 0);
  put(match, 'b', 0, 6);
  put(match, 'c', 60, 60);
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
  match.gift('a');
  match.tick();
  after = match.view();
  assert.ok(cuesFor(before, after, 'a').includes('gift'));
  assert.ok(cuesFor(before, after, 'b').includes('gift'), 'heard nearby');
  Object.assign(a, { x: 0, z: 6 });
  before = match.view();
  match.tick();
  after = match.view();
  assert.deepEqual(after.slimes, [['a', 'b']]);
  assert.ok(cuesFor(before, after, 'a').includes('slime'));
  assert.ok(cuesFor(before, after, 'b').includes('slimed'));
  assert.ok(!cuesFor(before, after, 'c').includes('slimed'), 'too far away to hear');
});

test('the trick ring fills from empty to ready over the slime recharge', () => {
  assert.equal(slimeCharge(SLIME_COOLDOWN), 0);
  assert.equal(slimeCharge(SLIME_COOLDOWN / 2), 0.5);
  assert.equal(slimeCharge(0), 1);
});

test('ghosts are a bit faster than sprinting, so they slowly gain on a sprinter', () => {
  assert.ok(GHOST_SPEED > 13.5 && GHOST_SPEED < 16, `${GHOST_SPEED}`);
});

test('the most players slimed wins Slime Time', () => {
  const tally = (slimes: number) => ({ ...newTally(), slimes, lasted: 60 });
  const awards = pickAwards([
    { id: 'a', bot: false, kills: 0, alive: false, by: 'zone', tally: tally(3) },
    { id: 'b', bot: false, kills: 0, alive: false, by: 'zone', tally: tally(1) },
    { id: 'c', bot: false, kills: 0, alive: true, by: '', tally: tally(0) },
  ], 60, false);
  assert.ok(awards.some(([kind, id, n]) => kind === 'slimes' && id === 'a' && n === 3));
  assert.equal(AWARD_LOOKS.slimes.title, 'Slime Time');
  assert.equal(AWARD_LOOKS.slimes.says(3), 'slimed 3 players (as a ghost)');
});
