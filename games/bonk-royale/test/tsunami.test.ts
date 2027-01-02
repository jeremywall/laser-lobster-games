import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAP_KINDS, SHORE } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { cuesFor, tsunamiChange } from '../src/cues.ts';
import { manifest } from '../src/manifest.ts';
import { Match, TEST_SOON, testPicks } from '../src/match.ts';
import { MAX_HP } from '../src/shared.ts';
import {
  along, carry, frontAt, isCaught, TSUNAMI_DEPTH, TSUNAMI_END, TSUNAMI_FAR, TSUNAMI_LAND, TSUNAMI_LASTS, TSUNAMI_SLOW, TSUNAMI_STEADY, TSUNAMI_WARNING,
  TSUNAMI_WINDOW, tsunamiMoment, tsunamiStage,
} from '../src/tsunami.ts';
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

/** An empty Island match, playing, with no surprises unless a test asks. */
function island(...ids: string[]) {
  const match = new Match(ids, seeded(1));
  match.useMap('island', 7);
  match.ufoAt = match.chickenAt = match.pirateAt = match.tsunamiAt = match.krakenAt = match.lowGravityAt = match.discoAt = match.discoEnds = Infinity;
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
function put(match: Match, i: number, x: number, z: number, y = 0) {
  Object.assign(match.players[i]!, { x, z, y, vy: 0, gliding: false, past: [], shove: [0, 0] });
}
/** Sounds the siren now, with the wave coming from +z (side 0). */
function siren(match: Match) {
  match.tsunamiAt = match.playTime;
  match.tick();
  assert.ok(match.tsunami, 'the siren never sounded');
  match.tsunami.side = 0;
}

test('only the Island ever has a tsunami, in about a third of games, at a fair moment', () => {
  for (const kind of MAP_KINDS.filter((k) => k !== 'island')) {
    const random = seeded(2);
    for (let i = 0; i < 200; i++) assert.equal(tsunamiMoment(kind, random), Infinity);
  }
  const random = seeded(3);
  let some = 0;
  for (let i = 0; i < 3000; i++) {
    const at = tsunamiMoment('island', random);
    if (at === Infinity) continue;
    some++;
    assert.ok(at >= TSUNAMI_WINDOW[0] && at <= TSUNAMI_WINDOW[1]);
  }
  assert.ok(some > 850 && some < 1150, `${some} in 3000`);
});

test('the tsunami is a beta test option: Random, Never or Always, Island only', () => {
  const option = manifest.testOptions!.find((o) => o.key === 'tsunami');
  assert.ok(option);
  assert.deepEqual(option.choices.map((c) => c.value), ['random', 'never', 'always']);
  assert.deepEqual(option.needs?.values, ['island']);
  assert.deepEqual(testPicks({ tsunami: 'always' }), { tsunami: true });
  assert.deepEqual(testPicks({ tsunami: 'never' }), { tsunami: false });
  assert.deepEqual(testPicks({ tsunami: 'maybe' }), {});
  const match = new Match(['a'], seeded(5), { map: 'island', tsunami: true });
  assert.equal(match.tsunamiAt, TEST_SOON);
  while (match.phase !== 'play') match.tick();
  run(match, TEST_SOON - 0.5);
  assert.equal(match.tsunami, null);
  run(match, 1);
  assert.ok(match.tsunami);
  assert.ok(match.view().tsunami);
  for (let seed = 0; seed < 20; seed++) {
    assert.equal(new Match(['a'], seeded(seed), { map: 'island', tsunami: false }).tsunamiAt, Infinity);
    assert.equal(new Match(['a'], seeded(seed), { map: 'city', tsunami: true }).tsunamiAt, Infinity);
  }
});

test('the wave comes from the horizon to the shore in the warning, sweeps right across the island, and slows to a stop on the far beach', () => {
  assert.equal(frontAt(0), TSUNAMI_FAR);
  assert.ok(Math.abs(frontAt(TSUNAMI_WARNING) - SHORE) < 1e-9);
  assert.ok(Math.abs(frontAt(TSUNAMI_WARNING + TSUNAMI_LAND) - TSUNAMI_END) < 1e-9);
  assert.equal(frontAt(TSUNAMI_LASTS), TSUNAMI_END);
  assert.ok(TSUNAMI_END < -162 && TSUNAMI_END > -SHORE, 'on the far beach');
  // Steady over the land at the speed it hit the shore, then easing off.
  const speed = (TSUNAMI_FAR - SHORE) / TSUNAMI_WARNING;
  assert.ok(Math.abs(frontAt(TSUNAMI_WARNING + 10) - (SHORE - 10 * speed)) < 1e-9);
  assert.ok(Math.abs(frontAt(TSUNAMI_WARNING + TSUNAMI_STEADY) - (TSUNAMI_END + TSUNAMI_SLOW)) < 1e-9);
  assert.ok(TSUNAMI_LAND < 40, `it crosses in ${TSUNAMI_LAND} s`);
  for (let t = 0; t < TSUNAMI_LASTS; t += 0.05) assert.ok(frontAt(t + 0.05) <= frontAt(t) + 1e-9);
  assert.deepEqual([0, TSUNAMI_WARNING, TSUNAMI_WARNING + TSUNAMI_LAND, TSUNAMI_LASTS].map(tsunamiStage), [0, 1, 2, 3]);
});

test('it only catches things low down, right at its front', () => {
  const front = 150;
  assert.ok(isCaught(0, front, { x: 0, y: 0, z: 151 }));
  assert.ok(isCaught(0, front, { x: 40, y: 1, z: 150 }));
  assert.ok(!isCaught(0, front, { x: 0, y: TSUNAMI_DEPTH, z: 151 }), 'high up stays dry');
  assert.ok(!isCaught(0, front, { x: 0, y: 0, z: 140 }), 'ahead of it is dry');
  assert.ok(!isCaught(0, front, { x: 0, y: 0, z: 170 }), 'stepping into the shallows behind it is safe');
  assert.ok(!isCaught(Math.PI, front, { x: 0, y: 0, z: 151 }), 'the far side of the island is dry');
});

test('someone on the beach is washed right across the island and dumped in a heap, without a scratch', () => {
  const match = island('a', 'b');
  put(match, 0, 0, 185);
  put(match, 1, 0, -190);
  siren(match);
  run(match, TSUNAMI_WARNING - 0.2);
  assert.equal(match.players[0]!.washed, 0, 'not before it reaches the shore');
  let caught = false;
  let tumbled = false;
  run(match, TSUNAMI_LAND + 0.5, () => {
    const v = match.view();
    if (v.washes.includes('a')) caught = true;
    if (v.players[0]!.washed === 2) tumbled = true;
  });
  const a = match.players[0]!;
  assert.ok(caught && tumbled);
  assert.ok(a.z < TSUNAMI_END + 4 && a.z > TSUNAMI_END - 6, `dumped near where it stopped, at ${a.z}`);
  assert.equal(a.hp, MAX_HP);
  assert.ok(a.alive);
  // Right at the far shore, past where it stops, never got wet.
  assert.equal(match.players[1]!.washed, 0);
  assert.ok(Math.abs(match.players[1]!.z + 190) < 0.5);
  // It soon gets back up, and the wave is gone once it's drained.
  run(match, TSUNAMI_LASTS);
  assert.equal(a.washed, 0);
  assert.equal(match.tsunami, null);
  assert.equal(match.view().tsunami, null);
  assert.equal(match.phase, 'play', 'it never ends the game');
  assert.ok(match.players.every((p) => p.alive && p.hp === MAX_HP && p.kills === 0 && p.by === ''));
});

test("you can't walk out of it while it's carrying you", () => {
  const match = island('a');
  put(match, 0, 0, 190);
  siren(match);
  run(match, TSUNAMI_WARNING + 2, () => {
    // Trying to walk back out to sea.
    match.input('a', [0, 1], [0, 0], false, 0, 0);
  });
  const a = match.players[0]!;
  assert.equal(a.washed, 1);
  assert.ok(Math.abs(along(0, a.x, a.z) - frontAt(match.playTime - match.tsunami!.since)) < 2, 'riding the front');
});

test('high ground keeps you dry', () => {
  const match = island('a');
  // A tall rock on the beach, with someone on top.
  match.arena!.boxes.push({ x0: -2, x1: 2, z0: 178, z1: 182, h: 2.5, look: 'rock', tint: 0 });
  put(match, 0, 0, 180, 2.5);
  siren(match);
  run(match, TSUNAMI_LASTS);
  const a = match.players[0]!;
  assert.equal(a.washed, 0);
  assert.ok(Math.abs(a.z - 180) < 0.1 && Math.abs(a.y - 2.5) < 0.1);
});

test('loose drops on the beach are washed inland too', () => {
  const match = island('a');
  put(match, 0, 0, -100);
  match.drops.push({ id: 999, kind: 'health', x: 10, y: 0, z: 190, vx: 0, vy: 0, vz: 0, until: Infinity });
  siren(match);
  run(match, TSUNAMI_LASTS);
  const d = match.drops.find((o) => o.id === 999)!;
  assert.ok(d.z < TSUNAMI_END + 4, `washed to ${d.z}`);
  assert.equal(d.washed, false);
  assert.equal(d.y, 0, 'and landed again');
});

test('the carry pushes things up to the front, and lets go of anything snagged far behind', () => {
  const match = island('a');
  const body = { x: 0, y: 0, z: 160 };
  assert.ok(carry(match.arena!, body, 0, 158));
  assert.ok(body.z < 158);
  // A wall in the way: snagged, and once the front is well past, let go.
  match.arena!.boxes.push({ x0: -5, x1: 5, z0: 150, z1: 155, h: 4, look: 'hut', tint: 0 });
  const stuck = { x: 0, y: 0, z: 156 };
  let held = true;
  for (let front = 156; front > 140 && held; front -= 0.5) held = carry(match.arena!, stuck, 0, front);
  assert.ok(!held);
  assert.ok(stuck.z > 155);
});

test('browsers hear a siren as it appears and a roar as it hits the beach, and a sploosh when it catches you', () => {
  const match = island('a');
  put(match, 0, 0, 190);
  let before = match.view();
  const heard: string[] = [];
  match.tsunamiAt = match.playTime;
  run(match, TSUNAMI_WARNING + 2, () => {
    match.tsunami!.side = 0;
    match.madeAt += 50;
    const after = match.view();
    heard.push(...cuesFor(before, after, 'a'));
    before = after;
  });
  assert.equal(heard.filter((c) => c === 'siren').length, 1);
  assert.equal(heard.filter((c) => c === 'surge').length, 1);
  assert.equal(heard.filter((c) => c === 'washed').length, 1);
  assert.equal(tsunamiChange(before, before), null);
});

test('bots with no hill to climb run away from the wave when the siren sounds', () => {
  const match = island('a');
  put(match, 0, 0, 185);
  const bot = new Bot('a', seeded(9));
  siren(match);
  run(match, TSUNAMI_WARNING - 0.5, () => bot.think(match));
  assert.ok(match.players[0]!.z < 185 - 40, `got to ${match.players[0]!.z}`);
});

test('anyone in the middle of the island is washed away too, unless they climb a hill', () => {
  const match = island('a', 'b');
  match.arena!.hills = [{ x: 30, z: 0, r: 40, h: 6 }];
  put(match, 0, -40, 0);
  put(match, 1, 30, 0, 6);
  siren(match);
  run(match, TSUNAMI_LASTS - 1);
  assert.ok(match.players[0]!.z < -150, `the one in the middle was washed to ${match.players[0]!.z}`);
  assert.equal(match.players[1]!.washed, 0, 'the one up the hill stayed dry');
  assert.ok(Math.abs(match.players[1]!.x - 30) < 0.5 && Math.abs(match.players[1]!.z) < 0.5);
});

test('bots climb the nearest hill ahead of the wave and wait up there', () => {
  const match = island('a');
  match.arena!.hills = [{ x: 0, z: 60, r: 40, h: 7 }, { x: 0, z: -60, r: 40, h: 7 }];
  put(match, 0, 0, 120);
  const bot = new Bot('a', seeded(9));
  siren(match);
  const a = match.players[0]!;
  let wet = false;
  let passing: { x: number; y: number; z: number } | null = null;
  run(match, TSUNAMI_LASTS - 1, () => {
    bot.think(match);
    if (a.washed) wet = true;
    const front = frontAt(match.playTime - match.tsunami!.since);
    if (!passing && front < 60) passing = { x: a.x, y: a.y, z: a.z };
  });
  assert.ok(passing, 'the wave went by');
  const { x, y, z } = passing as { x: number; y: number; z: number };
  assert.ok(Math.hypot(x, z - 60) < 30, `up the near hill as the wave went by, at ${x}, ${z}`);
  assert.ok(y >= TSUNAMI_DEPTH, 'high enough');
  assert.ok(!wet, 'and it stayed dry');
});
