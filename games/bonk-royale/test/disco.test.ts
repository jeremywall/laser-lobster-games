import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAP_KINDS } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import { DISCO_HEAL, DISCO_SHIELD, discoStage, stageEnds } from '../src/disco.ts';
import { manifest } from '../src/manifest.ts';
import { Match, TEST_SOON, testPicks, ZONE_STAGES } from '../src/match.ts';
import type { MapKind } from '../src/arena.ts';
import { MAX_HP, MAX_SHIELD } from '../src/shared.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) match.tick();
}

/** An empty match, playing, with the zone closing on the very middle and no surprises unless a test asks. */
function playing(kind: MapKind, ...ids: string[]) {
  const match = new Match(ids, seeded(1));
  match.useMap(kind, 7);
  match.zoneEnd = { x: 0, z: 0 };
  match.ufoAt = match.chickenAt = match.squatchAt = match.pigeonAt = match.pirateAt = Infinity;
  match.discoAt = match.discoEnds = Infinity;
  match.arena!.boxes = [];
  match.arena!.trees = [];
  match.arena!.hills = [];
  match.arena!.valleys = [];
  match.arena!.pickups = [];
  match.arena!.loot = [];
  match.arena!.pads = [];
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  return match;
}
function put(match: Match, i: number, x: number, z: number) {
  Object.assign(match.players[i]!, { x, z, y: 0, vy: 0, gliding: false, past: [], shove: [0, 0] });
}
/** Holds everyone still for a while, as the game goes on. */
function hold(match: Match, seconds: number) {
  const spots = match.players.map((p) => ({ x: p.x, y: p.y, z: p.z }));
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    match.tick();
    match.players.forEach((p, n) => Object.assign(p, spots[n], { vy: 0 }));
  }
}
/** Skips the fight ahead to `t` seconds in. */
function skipTo(match: Match, t: number) {
  match.playTime = t;
}

test('about one game in five has a disco storm, for the 2nd or 3rd zone stage', () => {
  const random = seeded(21);
  const seen = new Set<string>();
  let some = 0;
  for (let i = 0; i < 2000; i++) {
    const stage = discoStage(ZONE_STAGES, random);
    if (!stage) continue;
    some++;
    seen.add(stage.join('-'));
  }
  assert.ok(some > 330 && some < 470, `${some} in 2000`);
  // The 2nd stage waits from 105 s and closes until 180 s; the 3rd waits from 180 s and closes until 248 s.
  assert.deepEqual([...seen].sort(), ['105-180', '180-248']);
});

test('it can happen on any map', () => {
  for (const kind of MAP_KINDS) {
    let some = 0;
    for (let seed = 0; seed < 60; seed++) {
      const match = new Match(['a', 'b'], seeded(seed));
      match.useMap(kind, seed);
      if (match.discoAt === Infinity) continue;
      some++;
      assert.ok(match.discoAt === 105 || match.discoAt === 180, `${match.discoAt}`);
      assert.equal(match.discoEnds, stageEnds(ZONE_STAGES, match.discoAt));
    }
    assert.ok(some > 0, kind);
  }
});

test('a zone stage ends when its shrink stops', () => {
  assert.equal(stageEnds(ZONE_STAGES, 0), 105);
  assert.equal(stageEnds(ZONE_STAGES, TEST_SOON), 105);
  assert.equal(stageEnds(ZONE_STAGES, 105), 180);
  assert.equal(stageEnds(ZONE_STAGES, 200), 248);
  assert.equal(stageEnds(ZONE_STAGES, 400), Infinity);
});

test('outside the circle in a disco storm heals and gives shield, instead of hurting', () => {
  const match = playing('city', 'a', 'b');
  [match.discoAt, match.discoEnds] = [105, 180];
  skipTo(match, 110);
  put(match, 0, 0, 190);
  put(match, 1, 0, 0);
  const [out, inside] = match.players;
  Object.assign(out!, { hp: 50, shield: 0 });
  Object.assign(inside!, { hp: 50, shield: 0 });
  assert.ok(Math.hypot(out!.x, out!.z) > match.zone().r, 'they should be outside');
  hold(match, 2);
  assert.ok(Math.abs(out!.hp - (50 + DISCO_HEAL * 2)) < 0.3, `hp ${out!.hp}`);
  assert.ok(Math.abs(out!.shield - DISCO_SHIELD * 2) < 0.3, `shield ${out!.shield}`);
  // Inside the circle nothing changes.
  assert.equal(inside!.hp, 50);
  assert.equal(inside!.shield, 0);
  // It never goes past full.
  hold(match, 20);
  assert.equal(out!.hp, MAX_HP);
  assert.equal(out!.shield, MAX_SHIELD);
});

test("it doesn't change the circle, and the zone hurts again when the stage ends", () => {
  const plain = playing('city', 'a', 'b');
  const disco = playing('city', 'a', 'b');
  [disco.discoAt, disco.discoEnds] = [105, 180];
  for (const t of [104, 106, 150, 179, 181]) {
    skipTo(plain, t);
    skipTo(disco, t);
    assert.deepEqual(disco.zone(), plain.zone(), `at ${t} s`);
  }
  skipTo(disco, 179);
  put(disco, 0, 0, 190);
  put(disco, 1, 0, 0);
  const out = disco.players[0]!;
  hold(disco, 0.9);
  assert.ok(disco.view().disco! > 0);
  const healed = out.hp;
  assert.equal(healed, MAX_HP);
  hold(disco, 1.1);
  assert.equal(disco.view().disco, null);
  assert.ok(out.hp < healed - 0.75, `hp ${out.hp}`);
});

test('nothing happens before it starts', () => {
  const match = playing('forest', 'a', 'b');
  [match.discoAt, match.discoEnds] = [105, 180];
  skipTo(match, 103);
  put(match, 0, 0, 200);
  put(match, 1, 0, 0);
  hold(match, 1);
  assert.equal(match.view().disco, null);
  assert.ok(match.players[0]!.hp < MAX_HP);
});

test('the state counts down how long the disco lasts', () => {
  const match = playing('suburbs', 'a', 'b');
  [match.discoAt, match.discoEnds] = [105, 180];
  skipTo(match, 104.5);
  assert.equal(match.view().disco, null);
  run(match, 1);
  const left = match.view().disco!;
  assert.ok(left > 74 && left <= 75, `${left}`);
  run(match, 10);
  assert.ok(Math.abs(match.view().disco! - (left - 10)) < 0.11);
});

test('aliens out in the disco storm are not hurt by the zone', () => {
  const match = playing('city', 'a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 5, 0);
  match.ufoAt = match.playTime;
  run(match, 10);
  assert.ok(match.aliens.length > 0, 'no aliens came');
  [match.discoAt, match.discoEnds] = [0, 1000];
  skipTo(match, 120);
  const alien = match.aliens[0]!;
  Object.assign(alien, { x: 0, z: 195, mode: 1, hp: 30 });
  match.tick();
  assert.equal(alien.hp, 30);
});

test('it never decides the game by itself', () => {
  const match = playing('city', 'a', 'b');
  [match.discoAt, match.discoEnds] = [105, 180];
  skipTo(match, 104);
  put(match, 0, 0, 190);
  put(match, 1, 0, 0);
  hold(match, 80);
  assert.equal(match.phase, 'play');
  assert.ok(match.players.every((p) => p.alive));
});

test('its sounds: everyone hears it start, nearly end and end, and healing is not a pickup', () => {
  const match = playing('city', 'a', 'b');
  [match.discoAt, match.discoEnds] = [105, 180];
  skipTo(match, 104.95);
  put(match, 0, 0, 190);
  put(match, 1, 0, 0);
  match.players[0]!.hp = 40;
  let before = match.view();
  const heard = { a: new Set<string>(), b: new Set<string>() };
  const listen = () => {
    const after = match.view();
    for (const id of ['a', 'b'] as const) for (const cue of cuesFor(before, after, id)) heard[id].add(cue);
    before = after;
  };
  for (let i = 0; i < 20 * 76; i++) {
    match.tick();
    put(match, 0, 0, 190);
    put(match, 1, 0, 0);
    listen();
  }
  for (const id of ['a', 'b'] as const) {
    assert.ok(heard[id].has('disco'), id);
    assert.ok(heard[id].has('discoSoon'), id);
    assert.ok(heard[id].has('discoOver'), id);
  }
  assert.ok(!heard.a.has('gear'), 'healing in the disco made the pickup sound');
});

test('the beta test option forces it soon or keeps it away, on any map', () => {
  assert.deepEqual(testPicks({ disco: 'always' }), { disco: true });
  assert.deepEqual(testPicks({ disco: 'never' }), { disco: false });
  assert.deepEqual(testPicks({ disco: 'random' }), {});
  const option = manifest.testOptions!.find((o) => o.key === 'disco');
  assert.ok(option);
  assert.deepEqual(option.choices.map((c) => c.value), ['random', 'never', 'always']);
  for (const kind of MAP_KINDS) {
    const always = new Match(['a', 'b'], seeded(2), { disco: true, map: kind });
    assert.equal(always.discoAt, TEST_SOON);
    assert.equal(always.discoEnds, 105);
    for (let seed = 0; seed < 30; seed++) {
      const never = new Match(['a', 'b'], seeded(seed), { disco: false, map: kind });
      assert.equal(never.discoAt, Infinity);
    }
  }
  // Forced, it starts about 10 s into the fight.
  const match = new Match(['a', 'b'], seeded(5), { disco: true, map: 'city' });
  while (match.phase !== 'play') match.tick();
  run(match, TEST_SOON - 0.5);
  assert.equal(match.view().disco, null);
  run(match, 1);
  assert.ok(match.view().disco! > 90);
});

test('the other random rolls stay the same with the disco storm added', () => {
  // Defaults play like prod: forcing it on changes nothing else.
  for (let seed = 0; seed < 10; seed++) {
    const plain = new Match(['a', 'b'], seeded(seed), { map: 'island' });
    const forced = new Match(['a', 'b'], seeded(seed), { map: 'island', disco: true });
    assert.equal(forced.ufoAt, plain.ufoAt);
    assert.equal(forced.pirateAt, plain.pirateAt);
    assert.deepEqual(forced.zoneEnd, plain.zoneEnd);
  }
});

test('hurt bots go and dance in it, and get back in before it ends', () => {
  const match = playing('city', 'a', 'b');
  [match.discoAt, match.discoEnds] = [105, 140];
  skipTo(match, 105);
  put(match, 0, 0, 120);
  put(match, 1, 0, -120);
  for (const p of match.players) Object.assign(p, { hp: 30, shield: 0 });
  const bots = match.players.map((p) => new Bot(p.id, seeded(p.id.charCodeAt(0))));
  let outside = 0;
  // They're on opposite sides of the map, too far apart to see each other.
  const step = () => {
    for (const bot of bots) bot.think(match);
    match.tick();
  };
  while (match.playTime < 125) {
    step();
    const zone = match.zone();
    if (match.players.some((p) => Math.hypot(p.x - zone.x, p.z - zone.z) > zone.r)) outside++;
  }
  assert.ok(outside > 20 * 5, `only ${outside / 20} s outside`);
  assert.ok(match.players.every((p) => p.hp > 60), `hp ${match.players.map((p) => p.hp.toFixed(0))}`);
  while (match.playTime < 142) step();
  const zone = match.zone();
  for (const p of match.players) {
    assert.ok(Math.hypot(p.x - zone.x, p.z - zone.z) <= zone.r, `${p.id} was left outside at ${Math.hypot(p.x, p.z).toFixed(0)}`);
  }
});
