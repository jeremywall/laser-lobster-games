import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cuesFor } from '../src/cues.ts';
import { Match } from '../src/match.ts';
import { PLACE_IDS, places, pushOut } from '../src/places.ts';
import { TICK_MS } from '../src/shared.ts';
import type { PowerKind, TimeOfDay } from '../src/shared.ts';
import { playerShadow, sunAt } from '../src/sun.ts';
import {
  FIRST_POWER, FIRST_READY_SECONDS, HOP_SECONDS, PLAYER_HEIGHT, POWER_CLEAR, POWER_GAP, POWER_REACH, POWER_SECONDS, ROUND_SECONDS,
  SCORES_SECONDS, SHADE_SECONDS, SHOES_SPEED, STRETCH_GROW, STRETCH_LONG, WALK_SPEED,
} from '../src/tuning.ts';

const DT = TICK_MS / 1000;
function run(match: Match, seconds: number) {
  for (let i = Math.round(seconds / DT); i > 0; i--) {
    match.madeAt += TICK_MS;
    match.tick();
  }
}
/** In play in the park, with no clouds, and no power-ups but the ones a test puts out. At sunset, shadows are long and point left. */
function playing(ids: string[], time: TimeOfDay = 'sunset') {
  const match = new Match(ids, { time, place: 'park' });
  run(match, FIRST_READY_SECONDS);
  match.clouds = [];
  match.nextPowerAt = Infinity;
  return match;
}
const of = (match: Match, id: string) => match.find(id)!;
const put = (match: Match, id: string, x: number, z: number) => Object.assign(of(match, id), { x, z, past: [] });
const near = (a: number, b: number, slack = 1e-6) => assert.ok(Math.abs(a - b) <= slack, `${a} is not ${b}`);
/** Puts a power-up under someone's feet, and lets them take it. */
function take(match: Match, id: string, kind: PowerKind) {
  const { x, z } = of(match, id);
  match.powerUp = { kind, x, z };
  run(match, DT);
  match.nextPowerAt = Infinity;
  assert.equal(of(match, id).power?.kind, kind);
}
/** The power-up that's out. */
const waiting = (match: Match): NonNullable<Match['powerUp']> => match.powerUp!;
function stomp(match: Match, id: string) {
  match.stomp(id);
  run(match, HOP_SECONDS + DT);
}
// Clear lawn at sunset, and a spot in the wall's shade.
const OPEN = { x: 0, z: 8 };
const SHADY = { x: 1, z: 3 };

test('an umbrella hides your shadow in the sun, until it wears off', () => {
  const match = playing(['a', 'b']);
  put(match, 'b', OPEN.x, OPEN.z);
  put(match, 'a', OPEN.x - 3, OPEN.z);
  const b = () => match.view().players.find((p) => p.id === 'b')!;
  assert.equal(b().hidden, false);
  take(match, 'b', 'umbrella');
  assert.equal(b().hidden, true);
  near(b().power!.left, POWER_SECONDS.umbrella);
  stomp(match, 'a');
  assert.equal(of(match, 'a').score, 0);
  run(match, POWER_SECONDS.umbrella - HOP_SECONDS - DT * 2);
  assert.equal(b().hidden, true);
  run(match, DT);
  assert.equal(b().power, null);
  assert.equal(b().hidden, false);
  stomp(match, 'a');
  assert.equal(of(match, 'a').score, 1);
});

test('an umbrella hides you even with your shade time used up, and doesn’t use any', () => {
  const match = playing(['a', 'b']);
  put(match, 'b', SHADY.x, SHADY.z);
  run(match, 1);
  near(of(match, 'b').shade, SHADE_SECONDS - 1);
  take(match, 'b', 'umbrella');
  run(match, 2);
  near(of(match, 'b').shade, SHADE_SECONDS - 1);
  of(match, 'b').usedUp = true;
  assert.equal(match.view().players[1]!.hidden, true);
});

test('Stretch grows everyone else’s shadow, not your own, and they shrink back after', () => {
  const match = playing(['a', 'b', 'c']);
  put(match, 'a', -6, -1);
  put(match, 'b', OPEN.x, OPEN.z);
  put(match, 'c', 8, 0);
  take(match, 'a', 'stretch');
  run(match, STRETCH_GROW);
  assert.deepEqual(match.view().players.map((p) => p.grown), [0, 1, 1]);
  // Now b's shadow can be stomped from further away than it could.
  const long = PLAYER_HEIGHT * match.sun.stretch;
  put(match, 'a', OPEN.x - long * STRETCH_LONG + 0.5, OPEN.z);
  run(match, DT);
  stomp(match, 'a');
  assert.equal(of(match, 'a').score, 1);
  run(match, POWER_SECONDS.stretch - STRETCH_GROW - HOP_SECONDS - DT * 3);
  assert.equal(of(match, 'a').power?.kind, 'stretch');
  run(match, DT + STRETCH_GROW);
  assert.equal(of(match, 'a').power, null);
  assert.deepEqual(match.view().players.map((p) => p.grown), [0, 0, 0]);
  run(match, 3);
  stomp(match, 'a');
  assert.equal(of(match, 'a').score, 1, 'out of reach again');
});

test('a grown shadow is longer and wider at every time of day, and still doesn’t cross the park', () => {
  for (let day = 0; day <= 1; day += 0.1) {
    const before = playerShadow({ x: 0, z: 0 }, sunAt(day));
    const after = playerShadow({ x: 0, z: 0 }, sunAt(day), 1);
    const reach = (s: typeof before) => Math.hypot(s.x1, s.z1) + s.r;
    near(reach(after), reach(before) * STRETCH_LONG);
    assert.ok(after.r > before.r);
    assert.ok(reach(after) < 9);
  }
});

test('when the player with Stretch leaves, the shadows shrink back', () => {
  const match = playing(['a', 'b', 'c']);
  take(match, 'a', 'stretch');
  run(match, 1);
  match.leave('a');
  run(match, STRETCH_GROW);
  assert.deepEqual(match.view().players.map((p) => p.grown), [0, 0]);
});

test('speedy shoes make you faster, until they wear off', () => {
  const match = playing(['a', 'b']);
  put(match, 'a', -11, -1.5);
  take(match, 'a', 'shoes');
  const from = of(match, 'a').x;
  match.steer('a', 1, 0, 1);
  run(match, 1);
  near(of(match, 'a').x - from, WALK_SPEED * SHOES_SPEED, 0.01);
  match.steer('a', 0, 0, 2);
  run(match, POWER_SECONDS.shoes - 1);
  assert.equal(of(match, 'a').power, null);
  put(match, 'a', -11, -1.5);
  match.steer('a', 1, 0, 3);
  run(match, 1);
  near(of(match, 'a').x, -11 + WALK_SPEED, 0.01);
});

test('power-ups appear one at a time, each kind in turn, and only once the last has worn off', () => {
  const match = new Match(['a', 'b']);
  run(match, FIRST_READY_SECONDS + FIRST_POWER - DT);
  assert.equal(match.powerUp, null);
  run(match, DT);
  assert.ok(match.powerUp);
  const kinds: PowerKind[] = [];
  for (let i = 0; i < 6; i++) {
    const { kind, x, z } = waiting(match);
    kinds.push(kind);
    // It waits to be taken, for as long as that takes.
    run(match, 1);
    assert.deepEqual(match.powerUp, { kind, x, z });
    put(match, 'a', x, z);
    run(match, DT);
    assert.equal(match.powerUp, null);
    assert.equal(of(match, 'a').power?.kind, kind);
    put(match, 'a', -6, -1);
    // Well inside the round, however long this takes.
    match.phaseEnds = match.now + ROUND_SECONDS;
    let waited = 0;
    while (!match.powerUp) {
      run(match, DT);
      waited += DT;
      assert.ok(waited < POWER_GAP[1] + DT * 2);
    }
    assert.ok(waited > POWER_GAP[0] - DT * 2);
    assert.equal(of(match, 'a').power, null);
  }
  assert.equal(new Set(kinds.slice(0, 3)).size, 3);
  assert.equal(new Set(kinds.slice(3)).size, 3);
  assert.ok(POWER_GAP[0] >= Math.max(...Object.values(POWER_SECONDS)));
});

test('the nearer of two people gets it, and you have to be close', () => {
  const match = playing(['a', 'b']);
  put(match, 'a', 0, 8);
  put(match, 'b', 0, 9);
  match.powerUp = { kind: 'shoes', x: 0, z: 8 - POWER_REACH - 0.1 };
  run(match, DT);
  assert.ok(match.powerUp);
  match.powerUp = { kind: 'shoes', x: 0, z: 8.6 };
  run(match, DT);
  assert.equal(match.powerUp, null);
  assert.equal(of(match, 'a').power, null);
  assert.equal(of(match, 'b').power?.kind, 'shoes');
});

test('every spot for a power-up is clear of everything solid, and they appear away from people', () => {
  for (const id of PLACE_IDS) {
    const { powerSpots, starts } = places[id];
    for (const spot of powerSpots) {
      const at = { ...spot };
      pushOut(at, places[id]);
      assert.deepEqual(at, spot, id);
      for (const start of starts) assert.ok(Math.hypot(start.x - spot.x, start.z - spot.z) > POWER_REACH * 2, `${id} ${spot.x}, ${spot.z}`);
    }
    for (let i = 0; i < 50; i++) {
      const match = new Match(['a', 'b', 'c'], { place: id });
      run(match, FIRST_READY_SECONDS + FIRST_POWER);
      for (const p of match.players) assert.ok(Math.hypot(p.x - match.powerUp!.x, p.z - match.powerUp!.z) >= POWER_CLEAR);
    }
  }
});

test('a new round starts with no power-ups', () => {
  const match = playing(['a', 'b']);
  run(match, ROUND_SECONDS - 1);
  take(match, 'a', 'stretch');
  run(match, 1);
  assert.equal(match.phase, 'scores');
  match.powerUp = null;
  const clean = () => match.view().players.every((p) => p.power === null && p.grown === 0) && match.view().powerUp === null;
  assert.ok(clean());
  run(match, SCORES_SECONDS + 2);
  assert.equal(match.round, 2);
  assert.ok(clean());
});

test('the sounds for power-ups', () => {
  const match = playing(['a', 'b']);
  const heard = (id: string, seconds: number) => {
    const cues: string[] = [];
    for (let i = Math.round(seconds / DT); i > 0; i--) {
      const before = match.view();
      run(match, DT);
      cues.push(...cuesFor(before, match.view(), id));
    }
    return cues;
  };
  match.nextPowerAt = match.now;
  assert.deepEqual(heard('a', DT * 2), ['powerUp']);
  for (const [kind, far] of [['stretch', 'stretched'], ['shoes', 'powerFar']] as const) {
    const { x, z } = of(match, 'a');
    match.powerUp = { kind, x, z };
    const before = match.view();
    run(match, DT);
    match.nextPowerAt = Infinity;
    assert.deepEqual(cuesFor(before, match.view(), 'a'), ['power']);
    assert.deepEqual(cuesFor(before, match.view(), 'b'), [far]);
    assert.deepEqual(heard('a', POWER_SECONDS[kind]), ['powerEnd']);
  }
});
