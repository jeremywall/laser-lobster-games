import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildArena, HALF, isFree, MAP_KINDS, rayHit, SHORE } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import { GAME_SECONDS, hitPerson, Match, ZONE_DRIFT, ZONE_START, ZONE_STAGES } from '../src/match.ts';
import { RADIUS } from '../src/physics.ts';
import { CHOICES, MAX_HP, WEAPONS } from '../src/shared.ts';
import type { State } from '../src/shared.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) match.tick();
}

/** A match on an empty forest-free field: the city map with everything solid taken away. */
function fight(...ids: string[]) {
  const match = new Match(ids, seeded(1));
  match.useMap('city', 7);
  match.arena!.boxes = [];
  match.arena!.trees = [];
  match.arena!.pickups = [];
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  return match;
}
function put(match: Match, i: number, x: number, z: number) {
  Object.assign(match.players[i]!, { x, z, y: 0, vy: 0, gliding: false, past: [] });
}
/** Keeps a player aiming and firing for a while. */
function hold(match: Match, id: string, aim: [number, number], seconds: number, fire = true) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    match.input(id, [0, 0], aim, fire, 0, 0);
    match.tick();
  }
}

test('every map builds the same way from the same seed, with pickups in the open', () => {
  for (const kind of MAP_KINDS) {
    const a = buildArena(kind, 1234);
    const b = buildArena(kind, 1234);
    assert.deepEqual(a, b, kind);
    assert.ok(a.pickups.length >= 30, `${kind} has ${a.pickups.length} pickups`);
    for (const p of a.pickups) assert.ok(isFree(a, p.x, p.z, 1), `${kind} pickup at ${p.x},${p.z}`);
    assert.ok(a.boxes.length > 20, `${kind} has ${a.boxes.length} boxes`);
  }
});

test('everyone lands somewhere open, spread out, by the time the fight starts', () => {
  for (const kind of MAP_KINDS) {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const match = new Match(ids, seeded(3));
    match.useMap(kind, 99);
    while (match.phase !== 'play') match.tick();
    for (const p of match.players) {
      assert.equal(p.gliding, false, `${kind}: ${p.id} still gliding`);
      assert.ok(isFree(match.arena!, p.x, p.z, RADIUS - 0.05) || p.y > 0, `${kind}: ${p.id} inside something`);
    }
    for (const p of match.players) {
      for (const q of match.players) if (p !== q) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 15, kind);
    }
  }
});

test('the most votes picks the map, and the vote ends early once everyone has voted', () => {
  const match = new Match(['a', 'b', 'c'], seeded(2));
  match.vote('a', CHOICES.indexOf('forest'));
  match.vote('b', CHOICES.indexOf('forest'));
  match.vote('c', CHOICES.indexOf('island'));
  match.vote('c', 99);
  run(match, 1.5);
  assert.equal(match.phase, 'ready');
  assert.equal(match.view().map?.kind, 'forest');
});

test('nobody voting still picks a map when time runs out', () => {
  const match = new Match(['a'], seeded(2));
  run(match, 11.9);
  assert.equal(match.phase, 'pick');
  run(match, 0.2);
  assert.equal(match.phase, 'ready');
  assert.ok(MAP_KINDS.includes(match.arena!.kind));
});

test('the SMG hits someone in front, but not through a wall', () => {
  const match = fight('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 0, 20);
  hold(match, 'a', [0, 0], 1);
  const b = match.players[1]!;
  assert.ok(b.hp < MAX_HP && b.hp > 0, `hp ${b.hp}`);

  const hp = b.hp;
  match.arena!.boxes.push({ x0: -5, x1: 5, z0: 9, z1: 11, h: 6, look: 'building', tint: 0 });
  hold(match, 'a', [0, 0], 1);
  assert.equal(b.hp, hp);
});

test('shields take hits first, then armor soaks half', () => {
  const match = fight('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 0, 30);
  const b = match.players[1]!;
  Object.assign(b, { shield: 10, armor: 50 });
  match.players[0]!.weapon = WEAPONS.indexOf('sniper');
  match.players[0]!.owned = 0b11111;
  hold(match, 'a', [0, 0], 0.05);
  // 90 damage: 10 on the shield, then 80 split between armor and health.
  assert.equal(b.shield, 0);
  assert.equal(b.armor, 10);
  assert.equal(b.hp, 60);
});

test('rockets blow up on walls and hurt people nearby, but never the shooter', () => {
  const match = fight('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 3, 20);
  match.arena!.boxes.push({ x0: -10, x1: 10, z0: 21, z1: 23, h: 8, look: 'building', tint: 0 });
  const a = match.players[0]!;
  a.owned = 0b11111;
  a.weapon = WEAPONS.indexOf('rpg');
  hold(match, 'a', [0, 0], 0.05);
  hold(match, 'a', [0, 0], 1, false);
  assert.ok(match.players[1]!.hp < MAX_HP);
  assert.equal(a.hp, MAX_HP);
  assert.equal(match.rockets.length, 0);
});

test('the flamethrower reaches 18 units and no further', () => {
  const match = fight('a', 'b', 'c');
  put(match, 0, 0, 0);
  put(match, 1, 0, 15);
  put(match, 2, 0, 22);
  match.players[0]!.owned = 0b11111;
  match.players[0]!.weapon = WEAPONS.indexOf('flame');
  hold(match, 'a', [0, -0.1], 0.5);
  assert.ok(match.players[1]!.hp < MAX_HP);
  assert.equal(match.players[2]!.hp, MAX_HP);
});

test('shots can hit where someone was on the shooter\'s screen', () => {
  const match = fight('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 0, 20);
  run(match, 0.3);
  // They've since stepped well out of the way, but the shooter saw them 250 ms ago.
  Object.assign(match.players[1]!, { x: 6 });
  match.madeAt = 1000;
  match.players[0]!.owned = 0b11111;
  match.players[0]!.weapon = WEAPONS.indexOf('sniper');
  match.input('a', [0, 0], [0, 0], true, 0, 750);
  match.tick();
  assert.ok(match.players[1]!.hp < MAX_HP);
});

test('a ray along a person hits them, and one beside them misses', () => {
  assert.ok(hitPerson([0, 1.5, 0], [0, 0, 1], [0, 0, 10]) !== null);
  assert.equal(hitPerson([0, 1.5, 0], [0, 0, 1], [2, 0, 10]), null);
  assert.equal(hitPerson([0, 5, 0], [0, 0, 1], [0, 0, 10]), null);
  assert.equal(rayHit(buildArena('forest', 1), 0, 1, 0, 0, -1, 0, 50), 1);
});

test('the zone shrinks in stages, each circle inside the last, and hurts anyone outside', () => {
  const match = fight('a', 'b');
  let last = match.zone();
  assert.equal(last.r, ZONE_START);
  for (let t = 0; t < ZONE_STAGES.at(-1)![1] + 5; t += 1) {
    run(match, 1);
    const zone = match.zone();
    assert.ok(Math.hypot(zone.x - last.x, zone.z - last.z) + zone.r <= last.r + 1e-6, `at ${t}`);
    last = zone;
    if (!match.players.some((p) => p.alive) || match.phase !== 'play') break;
  }
  assert.ok(match.players.every((p) => !p.alive) || match.phase === 'done');
});

test('the zone starts over every corner, closes on the map, and is gone before time runs out', () => {
  // Square maps were 200 across and the island's edge was 96 out: every map is more than twice as wide now.
  assert.ok(HALF * 2 > 400 && SHORE > 192);
  assert.ok(ZONE_START >= Math.hypot(HALF, HALF));
  assert.ok(ZONE_DRIFT < SHORE - 20);
  let last = 0;
  for (const [from, to] of ZONE_STAGES) {
    assert.ok(from >= last && to > from);
    last = to;
  }
  assert.ok(last < GAME_SECONDS);
  // A zone that ends as far out as it can still shrinks each circle inside the last.
  const match = fight('a');
  match.zoneEnd = { x: ZONE_DRIFT, z: 0 };
  match.players[0]!.hp = 1e9;
  let previous = match.zone();
  for (let t = 0; t < last; t++) {
    run(match, 1);
    const zone = match.zone();
    assert.ok(Math.hypot(zone.x - previous.x, zone.z - previous.z) + zone.r <= previous.r + 1e-6, `at ${t}`);
    previous = zone;
  }
  assert.equal(previous.r, 0);
});

test('weapons are picked up once and switched to; health only when hurt', () => {
  const match = fight('a');
  const a = match.players[0]!;
  match.arena!.pickups = [{ x: 0, z: 5, kind: 'shotgun' }, { x: 0, z: 10, kind: 'health' }];
  match.pickupBackAt = [0, 0];
  put(match, 0, 0, 5);
  run(match, 0.1);
  assert.equal(WEAPONS[a.weapon], 'shotgun');
  put(match, 0, 0, 10);
  run(match, 0.1);
  assert.deepEqual(match.view().gone, [0]);
  a.hp = 30;
  run(match, 0.1);
  assert.equal(a.hp, 70);
  assert.deepEqual(match.view().gone, [0, 1]);
});

test('the last one standing wins', () => {
  const match = fight('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 0, 15);
  match.players[1]!.hp = 5;
  hold(match, 'a', [0, 0], 0.5);
  assert.equal(match.phase, 'done');
  assert.deepEqual(match.winnerIds(), ['a']);
  assert.equal(match.players[1]!.place, 2);
  assert.equal(match.players[0]!.place, 1);
  // They dropped some health behind them.
  assert.ok(match.drops.length > 0);
});

test('bots play a whole game to the end on every map', () => {
  for (const kind of MAP_KINDS) {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const random = seeded(kind.length * 7);
    const match = new Match(ids, random);
    const bots = ids.map((id) => new Bot(id, random));
    for (let i = 0; i < 20 * (GAME_SECONDS + 30) && !match.finished; i++) {
      for (const bot of bots) bot.think(match);
      if (match.phase === 'pick' && i === 0) match.useMap(kind, 5);
      match.tick();
    }
    assert.ok(match.finished, kind);
    assert.ok(match.winnerIds().length >= 1, kind);
    const kills = match.players.reduce((sum, p) => sum + p.kills, 0);
    assert.ok(kills >= 1, `${kind}: bots never knocked anyone out`);
  }
});

test('sounds: your shots, your hits, getting hurt, and the end', () => {
  const match = fight('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 0, 20);
  const before: State = match.view();
  match.input('a', [0, 0], [0, 0], true, 0, 0);
  match.tick();
  const after = match.view();
  assert.ok(cuesFor(before, after, 'a').includes('hit'));
  assert.ok(cuesFor(before, after, 'b').includes('hurt'));
});
