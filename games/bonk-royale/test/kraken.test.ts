import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAP_KINDS, SHORE } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import {
  aimSlam, KRAKEN_ARMS, KRAKEN_DAMAGE, KRAKEN_DOWN, KRAKEN_EVERY, KRAKEN_HIDE, KRAKEN_HP, KRAKEN_LASTS, KRAKEN_OUT, KRAKEN_REACH, KRAKEN_RISE,
  KRAKEN_SINK, KRAKEN_SLAM_RADIUS, KRAKEN_STAGGER, KRAKEN_WARN, KRAKEN_WINDOW, krakenMoment,
} from '../src/kraken.ts';
import type { Tentacle } from '../src/kraken.ts';
import { manifest } from '../src/manifest.ts';
import { Match, TEST_SOON, testPicks } from '../src/match.ts';
import { MAX_HP } from '../src/shared.ts';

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
  match.arena!.pickups = [];
  match.arena!.pads = [];
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  return match;
}
function put(match: Match, i: number, x: number, z: number, y = 0) {
  Object.assign(match.players[i]!, { x, z, y, vy: 0, gliding: false, past: [], shove: [0, 0], hp: MAX_HP, shield: 0, armor: 0 });
}
/** Wakes the kraken now. */
function wakeUp(match: Match) {
  match.krakenAt = match.playTime;
  match.tick();
  assert.ok(match.kraken, 'the kraken never woke');
  return match.kraken;
}
/** Puts one tentacle at the +z shore, up and swaying, and sends every other one to sleep under the water. */
function onlyArm(match: Match): Tentacle {
  const [arm, ...rest] = match.kraken!.tentacles;
  for (const t of rest) Object.assign(t, { mode: 0, until: Infinity });
  Object.assign(arm!, { x: 0, z: KRAKEN_OUT, mode: 2, since: match.now, until: match.now + 100, hp: KRAKEN_HP });
  return arm!;
}

test('only the Island ever has a kraken, in about a third of games, at a fair moment', () => {
  for (const kind of MAP_KINDS.filter((k) => k !== 'island')) {
    const random = seeded(2);
    for (let i = 0; i < 200; i++) assert.equal(krakenMoment(kind, random), Infinity);
  }
  const random = seeded(3);
  let some = 0;
  for (let i = 0; i < 3000; i++) {
    const at = krakenMoment('island', random);
    if (at === Infinity) continue;
    some++;
    assert.ok(at >= KRAKEN_WINDOW[0] && at <= KRAKEN_WINDOW[1]);
  }
  assert.ok(some > 850 && some < 1150, `${some} in 3000`);
});

test('the kraken is a beta test option: Random, Never or Always, Island only', () => {
  const option = manifest.testOptions!.find((o) => o.key === 'kraken');
  assert.ok(option);
  assert.deepEqual(option.choices.map((c) => c.value), ['random', 'never', 'always']);
  assert.deepEqual(option.needs?.values, ['island']);
  assert.deepEqual(testPicks({ kraken: 'always' }), { kraken: true });
  assert.deepEqual(testPicks({ kraken: 'never' }), { kraken: false });
  assert.deepEqual(testPicks({ kraken: 'maybe' }), {});
  const match = new Match(['a'], seeded(5), { map: 'island', kraken: true });
  assert.equal(match.krakenAt, TEST_SOON);
  while (match.phase !== 'play') match.tick();
  run(match, TEST_SOON - 0.5);
  assert.equal(match.kraken, null);
  run(match, 1);
  assert.ok(match.kraken);
  for (let seed = 0; seed < 20; seed++) {
    assert.equal(new Match(['a'], seeded(seed), { map: 'island', kraken: false }).krakenAt, Infinity);
    assert.equal(new Match(['a'], seeded(seed), { map: 'forest', kraken: true }).krakenAt, Infinity);
  }
});

test('its tentacles come up one after another just off the shore, spread round the island', () => {
  const match = island('a');
  put(match, 0, 0, 0);
  const kraken = wakeUp(match);
  assert.equal(kraken.tentacles.length, KRAKEN_ARMS);
  for (const t of kraken.tentacles) assert.ok(Math.abs(Math.hypot(t.x, t.z) - KRAKEN_OUT) < 1e-6);
  // No two on top of each other.
  for (const a of kraken.tentacles) {
    for (const b of kraken.tentacles) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 60);
  }
  run(match, KRAKEN_STAGGER * (KRAKEN_ARMS - 1) + KRAKEN_RISE + 0.2);
  assert.ok(kraken.tentacles.every((t) => t.mode >= 2 && t.mode <= 4), 'all up');
  assert.equal(match.view().kraken, KRAKEN_LASTS - Math.round((match.playTime - kraken.since) * 100) / 100);
  assert.equal(match.view().tentacles.length, KRAKEN_ARMS);
});

test('a slam lands where its shadow showed, hurts and knocks back anyone there, and never counts as a knockout', () => {
  const match = island('a', 'b');
  wakeUp(match);
  const arm = onlyArm(match);
  put(match, 0, 0, SHORE - 15);
  put(match, 1, 0, 0);
  arm.until = match.now;
  match.tick();
  assert.equal(arm.mode, 3);
  // It aims at whoever's in reach.
  assert.ok(Math.hypot(arm.tx - 0, arm.tz - (SHORE - 15)) <= 1.01);
  const shadow = match.view().tentacles[0]!;
  assert.deepEqual([shadow[3], shadow[5], shadow[6]], [3, Math.round(arm.tx * 100) / 100, Math.round(arm.tz * 100) / 100]);
  // Standing still, they get slammed.
  let slammed = false;
  run(match, KRAKEN_WARN + 0.1, () => {
    if (match.view().slams.length > 0) slammed = true;
  });
  assert.ok(slammed);
  assert.equal(arm.mode, 4);
  const p = match.players[0]!;
  assert.equal(p.hp, MAX_HP - KRAKEN_DAMAGE);
  // Knocked back, away from where it landed.
  run(match, 0.5);
  assert.ok(Math.hypot(p.x - arm.tx, p.z - arm.tz) > KRAKEN_SLAM_RADIUS, 'knocked clear');
  assert.equal(match.players[1]!.hp, MAX_HP);
  // A slam that knocks someone out gives nobody a knockout.
  run(match, KRAKEN_DOWN);
  put(match, 0, 0, SHORE - 15);
  p.hp = 10;
  arm.until = match.now;
  run(match, KRAKEN_WARN + 0.2);
  assert.equal(p.alive, false);
  assert.equal(p.by, 'kraken');
  assert.ok(match.players.every((o) => o.kills === 0));
});

test('a slam can be dodged by walking out of its shadow, and high ground is safe', () => {
  const match = island('a');
  wakeUp(match);
  const arm = onlyArm(match);
  put(match, 0, 0, SHORE - 15);
  arm.until = match.now;
  match.tick();
  assert.equal(arm.mode, 3);
  match.input('a', [0, -1], [Math.PI, 0], false, 0, match.madeAt);
  run(match, KRAKEN_WARN + 0.1, () => match.input('a', [0, -1], [Math.PI, 0], false, 0, match.madeAt));
  assert.equal(match.players[0]!.hp, MAX_HP);
  // Standing up high (on a big rock, say) is out of reach too.
  run(match, KRAKEN_DOWN);
  put(match, 0, 0, SHORE - 15, 3);
  arm.until = match.now;
  run(match, KRAKEN_WARN + 0.2, () => Object.assign(match.players[0]!, { y: 3, vy: 0 }));
  assert.equal(match.players[0]!.hp, MAX_HP);
});

test('with nobody in reach it slams the sand near the shore, never further inland than it reaches', () => {
  const match = island('a');
  put(match, 0, 0, 0);
  wakeUp(match);
  const arm = onlyArm(match);
  const random = seeded(11);
  for (let i = 0; i < 300; i++) {
    const spot = aimSlam(match.arena!, arm, match.players, random);
    assert.ok(Math.hypot(spot.x - arm.x, spot.z - arm.z) <= KRAKEN_REACH + 1);
    assert.ok(Math.hypot(spot.x, spot.z) <= SHORE);
  }
});

test('shooting a tentacle enough makes it pull back under the water for a while', () => {
  const match = island('a');
  wakeUp(match);
  const arm = onlyArm(match);
  // Standing inland, facing it, with the sniper: 90 a shot.
  put(match, 0, 0, SHORE - 40);
  const p = match.players[0]!;
  p.owned |= 1 << 2;
  p.weapon = 2;
  const pitch = 0;
  let hits = 0;
  for (let i = 0; i < 100 && arm.mode !== 5; i++) {
    match.input('a', [0, 0], [0, pitch], true, 0, match.madeAt);
    match.tick();
    hits += match.view().hits.filter(([by, on]) => by === 'a' && on === `tentacle:${arm.id}`).length;
  }
  assert.equal(hits, Math.ceil(KRAKEN_HP / 90));
  assert.equal(arm.mode, 5);
  match.input('a', [0, 0], [0, pitch], false, 0, match.madeAt);
  while ((arm.mode as number) !== 0) match.tick();
  // It stays under, and comes back up whole.
  run(match, KRAKEN_HIDE - 0.5);
  assert.equal(arm.mode, 0);
  assert.deepEqual(match.view().tentacles, []);
  run(match, 1);
  assert.equal(arm.mode, 1);
  assert.equal(arm.hp, KRAKEN_HP);
});

test('after a minute it goes back to sleep and is gone', () => {
  const match = island('a');
  put(match, 0, 0, 0);
  wakeUp(match);
  run(match, KRAKEN_LASTS - 1);
  assert.ok(match.kraken);
  assert.ok((match.view().kraken ?? 0) > 0);
  run(match, 1.1);
  assert.equal(match.view().kraken, 0);
  run(match, KRAKEN_SINK + 0.2);
  assert.equal(match.kraken, null);
  assert.equal(match.view().kraken, null);
  assert.deepEqual(match.view().tentacles, []);
  // It doesn't come back.
  run(match, 20);
  assert.equal(match.kraken, null);
});

test('heading inland is safe: nothing reaches the middle of the island in a whole kraken', () => {
  const match = island('a');
  put(match, 0, 0, SHORE - KRAKEN_REACH - 10);
  wakeUp(match);
  run(match, KRAKEN_LASTS + 3, () => Object.assign(match.players[0]!, { x: 0, z: SHORE - KRAKEN_REACH - 10 }));
  assert.equal(match.players[0]!.hp, MAX_HP);
});

test('browsers hear it wake, its tentacles splash up and slam, and hear it go back to sleep', () => {
  const match = island('a');
  put(match, 0, 0, 0);
  let before = match.view();
  const heard: string[] = [];
  const listen = () => {
    match.madeAt += 50;
    const after = match.view();
    heard.push(...cuesFor(before, after, 'a'));
    // Stay in the game, so the kraken is still about to be heard going back to sleep.
    match.players[0]!.hp = MAX_HP;
    before = after;
  };
  match.krakenAt = match.playTime;
  match.tick();
  listen();
  const arm = onlyArm(match);
  arm.mode = 0;
  arm.until = match.now + 0.5;
  put(match, 0, 0, SHORE - 15);
  listen();
  run(match, KRAKEN_RISE + Math.max(...KRAKEN_EVERY) + KRAKEN_WARN + 0.5, listen);
  run(match, KRAKEN_LASTS, listen);
  run(match, KRAKEN_SINK + 0.5, listen);
  assert.equal(heard.filter((c) => c === 'kraken').length, 1);
  assert.equal(heard.filter((c) => c === 'krakenSleep').length, 1);
  assert.ok(heard.includes('emerge'));
  assert.ok(heard.includes('slam'));
});

test('bots run from where a tentacle is about to slam, and keep out of its reach', () => {
  const match = island('a');
  wakeUp(match);
  const arm = onlyArm(match);
  put(match, 0, 0, SHORE - 15);
  match.players[0]!.weapon = 0;
  const bot = new Bot('a', seeded(9));
  arm.until = match.now;
  run(match, KRAKEN_WARN + 0.2, () => bot.think(match));
  assert.equal(match.players[0]!.hp, MAX_HP);
  run(match, 3, () => bot.think(match));
  const me = match.players[0]!;
  assert.ok(Math.hypot(me.x - arm.x, me.z - arm.z) > KRAKEN_REACH, `still ${Math.hypot(me.x - arm.x, me.z - arm.z)} away`);
});
