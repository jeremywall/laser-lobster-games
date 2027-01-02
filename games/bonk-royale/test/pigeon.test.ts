import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isFree, MAP_KINDS } from '../src/arena.ts';
import type { Box } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { cooAt, COO_EARSHOT, cuesFor } from '../src/cues.ts';
import { manifest } from '../src/manifest.ts';
import { Match, TEST_SOON, testPicks } from '../src/match.ts';
import { EYE } from '../src/physics.ts';
import {
  gustAt, PIGEON_ARRIVE, PIGEON_GUST, PIGEON_GUST_REACH, PIGEON_HEIGHT, PIGEON_HP, PIGEON_LEAVE, PIGEON_LOOT, PIGEON_STAYS,
  PIGEON_WINDOW, pigeonMoment,
} from '../src/pigeon.ts';
import { MAX_HP, WEAPONS } from '../src/shared.ts';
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

/** The one building on an otherwise empty City: 24 across, 10 tall, in the middle. */
const BUILDING: Box = { x0: -12, x1: 12, z0: -12, z1: 12, h: 10, look: 'building', tint: 0 };

/** A City match with one building and nothing else, and no surprises unless a test asks. */
function city(...ids: string[]) {
  const match = new Match(ids, seeded(1));
  match.useMap('city', 7);
  match.ufoAt = match.chickenAt = Infinity;
  match.pigeonAt = Infinity;
  match.arena!.boxes = [{ ...BUILDING }];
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
function put(match: Match, i: number, x: number, z: number, y = 0) {
  Object.assign(match.players[i]!, { x, z, y, vy: 0, gliding: false, past: [], shove: [0, 0] });
}
/** Brings the pigeon in now and lets it land. Everyone stays put meanwhile. */
function land(match: Match) {
  match.pigeonAt = match.playTime;
  const spots = match.players.map((p) => ({ x: p.x, y: p.y, z: p.z }));
  for (let i = 0; i < Math.round((PIGEON_ARRIVE + 0.2) * 20); i++) {
    match.tick();
    match.players.forEach((p, n) => Object.assign(p, spots[n], { vy: 0 }));
  }
  const g = match.pigeon!;
  assert.ok(g, 'the pigeon never came');
  assert.equal(g.stage, 1);
  return g;
}
/** Aims at the middle of the pigeon from wherever they stand. */
function aimAt(match: Match, id: string): [number, number] {
  const p = match.players.find((q) => q.id === id)!;
  const g = match.pigeon!;
  const [dx, dy, dz] = [g.x - p.x, g.y + PIGEON_HEIGHT / 2 - (p.y + EYE), g.z - p.z];
  return [Math.atan2(dx, dz), Math.atan2(dy, Math.hypot(dx, dz))];
}

test('only City games have a giant pigeon, about one in three, never in the first 30 seconds', () => {
  const random = seeded(11);
  for (const kind of MAP_KINDS.filter((k) => k !== 'city')) {
    for (let i = 0; i < 200; i++) assert.equal(pigeonMoment(kind, random), Infinity, kind);
  }
  let some = 0;
  for (let i = 0; i < 1500; i++) {
    const at = pigeonMoment('city', random);
    if (at === Infinity) continue;
    some++;
    assert.ok(at >= PIGEON_WINDOW[0] && at <= PIGEON_WINDOW[1], `at ${at}`);
  }
  assert.ok(some > 400 && some < 600, `${some} in 1500`);
  for (const kind of MAP_KINDS.filter((k) => k !== 'city')) {
    for (let seed = 0; seed < 20; seed++) {
      const match = new Match(['a', 'b'], seeded(seed));
      match.useMap(kind, seed);
      assert.equal(match.pigeonAt, Infinity, kind);
    }
  }
});

test('the beta test option can force the pigeon soon in the City, or keep it away', () => {
  assert.deepEqual(testPicks({ pigeon: 'always' }), { pigeon: true });
  assert.deepEqual(testPicks({ pigeon: 'never' }), { pigeon: false });
  assert.deepEqual(testPicks({ pigeon: 'random' }), {});
  assert.deepEqual(testPicks({ pigeon: 'sometimes' }), {});
  const option = manifest.testOptions!.find((o) => o.key === 'pigeon')!;
  assert.deepEqual(option.choices.map((c) => c.value), ['random', 'never', 'always']);

  const match = new Match(['a'], seeded(5), { map: 'city', pigeon: true });
  assert.equal(match.pigeonAt, TEST_SOON);
  while (match.phase !== 'play') match.tick();
  run(match, TEST_SOON - 0.5);
  assert.equal(match.pigeon, null);
  run(match, 1);
  assert.ok(match.pigeon);
  assert.equal(match.view().test, true);

  assert.equal(new Match(['a'], seeded(6), { map: 'forest', pigeon: true }).pigeonAt, Infinity);
  for (let seed = 0; seed < 20; seed++) {
    assert.equal(new Match(['a'], seeded(seed), { map: 'city', pigeon: false }).pigeonAt, Infinity);
  }
});

test('it swoops in and lands on the edge of a real rooftop in the safe zone, with open ground below for its loot', () => {
  for (let seed = 0; seed < 12; seed++) {
    const match = new Match(['a', 'b', 'c'], seeded(seed), { map: 'city', pigeon: true });
    while (match.phase !== 'play') match.tick();
    run(match, TEST_SOON + 0.1);
    const g = match.pigeon!;
    assert.equal(g.stage, 0);
    const start = { x: g.x, y: g.y, z: g.z };
    run(match, PIGEON_ARRIVE + 0.1);
    assert.equal(g.stage, 1, 'landed');
    assert.ok(start.y > g.y + 20, 'it came down from high up');
    const roof = match.arena!.boxes.find((b) => b.look === 'building' && g.x > b.x0 && g.x < b.x1 && g.z > b.z0 && g.z < b.z1);
    assert.ok(roof, 'it sits on a building');
    assert.equal(g.y, roof.h);
    // On the edge it faces, looking out.
    const edge = Math.min(g.x - roof.x0, roof.x1 - g.x, g.z - roof.z0, roof.z1 - g.z);
    assert.ok(edge < 2, `${edge} from the edge`);
    const zone = match.zone();
    assert.ok(Math.hypot(g.x - zone.x, g.z - zone.z) < zone.r);
    assert.ok(isFree(match.arena!, g.loot.x, g.loot.z, 0.5), 'the loot lands somewhere open');
    assert.ok(Math.hypot(g.loot.x - g.x, g.loot.z - g.z) < 8, 'right below it');
  }
});

test('its flap blows nearby people away from it, harder up close, and never hurts', () => {
  assert.equal(gustAt(0), PIGEON_GUST);
  assert.ok(gustAt(5) > gustAt(15) && gustAt(15) > 0);
  assert.equal(gustAt(PIGEON_GUST_REACH), 0);

  const match = city('near', 'mid', 'far', 'hidden');
  const g = land(match);
  const back = [-Math.sin(g.yaw), -Math.cos(g.yaw)] as const;
  // Two on the roof behind it, one far off, and one on the ground round the other side of the building.
  put(match, 0, g.x + back[0] * 4, g.z + back[1] * 4, BUILDING.h);
  put(match, 1, g.x + back[0] * 14, g.z + back[1] * 14, BUILDING.h);
  put(match, 2, g.x - back[0] * 60, g.z - back[1] * 60);
  put(match, 3, g.x + back[0] * 27, g.z + back[1] * 27);
  const before = match.players.map((p) => ({ x: p.x, z: p.z }));
  g.nextFlap = match.now;
  let gusts: string[] = [];
  for (let i = 0; i < 40 && gusts.length === 0; i++) {
    match.tick();
    gusts = match.view().gusts;
  }
  assert.deepEqual([...gusts].sort(), ['mid', 'near']);
  const [near, mid, far, hidden] = match.players;
  assert.ok(Math.hypot(...near!.shove) > Math.hypot(...mid!.shove), 'stronger up close');
  assert.deepEqual(far!.shove, [0, 0]);
  assert.deepEqual(hidden!.shove, [0, 0]);
  run(match, 1);
  const moved = (i: number) => Math.hypot(match.players[i]!.x - before[i]!.x, match.players[i]!.z - before[i]!.z);
  // Several units, not a nudge: the near one well over that, and the one further back too.
  assert.ok(moved(0) > 8, `the near one slid ${moved(0)}`);
  assert.ok(moved(1) > 4, `the one further back slid ${moved(1)}`);
  // Away from it.
  const away = (i: number) => Math.hypot(match.players[i]!.x - g.x, match.players[i]!.z - g.z);
  assert.ok(away(0) > 4 + 2);
  for (const p of match.players) {
    assert.equal(p.hp, MAX_HP);
    assert.ok(p.alive);
  }
});

test("a gust's push, however strong, can't carry anyone through a thin wall", () => {
  const match = city('a', 'b');
  match.arena!.boxes.push({ x0: 30, x1: 30.2, z0: -10, z1: 10, h: 1.5, look: 'fence', tint: 0 });
  put(match, 0, 28.5, 0);
  put(match, 1, -150, -150);
  match.players[0]!.shove = [PIGEON_GUST, 0];
  run(match, 1);
  assert.ok(match.players[0]!.x < 30, `ended up at ${match.players[0]!.x}`);
});

test('shooting it enough makes it panic, fly off, and drop a pile of loot below where it sat', () => {
  const match = city('a', 'b');
  const g = land(match);
  const forward = [Math.sin(g.yaw), Math.cos(g.yaw)] as const;
  put(match, 0, g.loot.x + forward[0] * 14, g.loot.z + forward[1] * 14);
  put(match, 1, -150, -150);
  g.nextFlap = Infinity;
  const loot = { ...g.loot };
  let hits = 0;
  for (let i = 0; i < 20 * 10 && match.pigeon?.stage === 1; i++) {
    match.input('a', [0, 0], aimAt(match, 'a'), true, 0, 0);
    match.tick();
    hits += match.view().hits.filter(([by, on]) => by === 'a' && on === 'pigeon').length;
  }
  assert.equal(match.pigeon?.stage, 3, 'it panicked');
  assert.ok(hits > 0);
  assert.equal(match.view().pigeon![5], 0);
  assert.equal(match.drops.length, PIGEON_LOOT);
  for (const d of match.drops) {
    assert.ok(Math.hypot(d.x - loot.x, d.z - loot.z) < 4, 'in a pile');
    assert.equal(d.y, 0);
  }
  // Nobody gets a knockout for it, and it can't be shot any more while it flies off.
  assert.equal(match.players[0]!.kills, 0);
  match.input('a', [0, 0], aimAt(match, 'a'), true, 0, 0);
  match.tick();
  assert.ok(!match.view().hits.some(([, on]) => on === 'pigeon'));
  run(match, PIGEON_LEAVE);
  assert.equal(match.pigeon, null);
  assert.equal(match.drops.length, PIGEON_LOOT);
});

test('rockets and flames scare it too', () => {
  const match = city('a', 'b');
  const g = land(match);
  const forward = [Math.sin(g.yaw), Math.cos(g.yaw)] as const;
  put(match, 0, g.loot.x + forward[0] * 20, g.loot.z + forward[1] * 20);
  put(match, 1, -150, -150);
  g.nextFlap = Infinity;
  const a = match.players[0]!;
  a.owned = 0b1111111;
  fillGuns([a]);
  a.weapon = 4;
  match.input('a', [0, 0], aimAt(match, 'a'), true, 0, 0);
  run(match, 1);
  assert.ok(g.hp < PIGEON_HP - 50, `a rocket left it at ${g.hp}`);
  const after = g.hp;
  // Up on its roof, with the flamethrower.
  put(match, 0, g.x - forward[0] * 8, g.z - forward[1] * 8, BUILDING.h);
  a.weapon = WEAPONS.indexOf('flame');
  match.input('a', [0, 0], aimAt(match, 'a'), true, 0, 0);
  run(match, 0.5);
  assert.ok(g.hp < after, 'flames');
});

test('nobody scares it off: it leaves by itself after a minute, with no loot, and never ends the game', () => {
  const match = city('a');
  const g = land(match);
  put(match, 0, g.x - Math.sin(g.yaw) * 4, g.z - Math.cos(g.yaw) * 4, BUILDING.h);
  run(match, PIGEON_STAYS - 1);
  assert.ok(match.pigeon && match.pigeon.stage <= 2, 'still here');
  run(match, 1.1);
  assert.equal(match.pigeon?.stage, 4);
  run(match, PIGEON_LEAVE + 0.1);
  assert.equal(match.pigeon, null);
  assert.equal(match.drops.length, 0);
  assert.equal(match.phase, 'play');
  assert.ok(match.players[0]!.alive);
  assert.equal(match.players.length, 1);
});

test('a bot with nobody else to shoot scares the pigeon off, and goes for the loot', () => {
  const match = city('bot');
  const bot = new Bot('bot', seeded(3));
  match.pigeonAt = 26;
  put(match, 0, 0, 30);
  let hits = 0;
  let panicked = false;
  for (let i = 0; i < 20 * 70 && !panicked; i++) {
    bot.think(match);
    match.tick();
    hits += match.view().hits.filter(([by, on]) => by === 'bot' && on === 'pigeon').length;
    panicked = match.pigeon?.stage === 3;
  }
  assert.ok(hits > 10, `${hits} hits`);
  assert.ok(panicked, 'the bot scared it off');
  const left = match.drops.length;
  for (let i = 0; i < 20 * 20; i++) {
    bot.think(match);
    match.tick();
  }
  assert.ok(match.drops.length < left, 'and picked some loot up');
});

test('cues: a heads-up for everyone when it arrives and when it panics, and a whump for those it blows', () => {
  const match = city('a', 'b');
  put(match, 0, 0, 30);
  put(match, 1, -150, -150);
  const states = [match.view()];
  match.pigeonAt = match.playTime;
  match.tick();
  states.push(match.view());
  assert.ok(cuesFor(states[0]!, states[1]!, 'b').includes('pigeon'));
  run(match, PIGEON_ARRIVE + 0.2);
  const g = match.pigeon!;
  put(match, 0, g.x - Math.sin(g.yaw) * 4, g.z - Math.cos(g.yaw) * 4, BUILDING.h);
  g.nextFlap = match.now;
  let before = match.view();
  let heard = { a: false, b: false };
  for (let i = 0; i < 40; i++) {
    match.tick();
    const after = match.view();
    if (cuesFor(before, after, 'a').includes('flap')) heard.a = true;
    if (cuesFor(before, after, 'b').includes('flap')) heard.b = true;
    before = after;
  }
  assert.deepEqual(heard, { a: true, b: false });
  g.hp = 1;
  match.input('a', [0, 0], aimAt(match, 'a'), true, 0, 0);
  before = match.view();
  match.tick();
  assert.ok(cuesFor(before, match.view(), 'b').includes('squawk'));

  assert.equal(cooAt(COO_EARSHOT), null);
  assert.ok(cooAt(10)! > cooAt(80)!);
});
