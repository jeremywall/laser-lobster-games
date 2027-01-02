import assert from 'node:assert/strict';
import { test } from 'node:test';
import { INCOMING_FADE, INCOMING_MOST, INCOMING_RANGE, IncomingFire, markerAngle, strength } from '../src/incoming.ts';
import { Match } from '../src/match.ts';
import type { State } from '../src/shared.ts';
import { giveGuns } from './guns.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** A match on an empty field, already fighting. */
function fight(...ids: string[]) {
  const match = new Match(ids, seeded(1));
  match.useMap('city', 7);
  match.ufoAt = match.chickenAt = Infinity;
  match.arena!.boxes = [];
  match.arena!.trees = [];
  match.arena!.hills = [];
  match.arena!.valleys = [];
  match.arena!.pickups = [];
  match.arena!.loot = [];
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  for (const p of match.players) p.hp = 1e9;
  giveGuns(match.players);
  return match;
}
function put(match: Match, i: number, x: number, z: number, yaw = 0) {
  Object.assign(match.players[i]!, { x, z, yaw, y: 0, vy: 0, gliding: false, past: [] });
}
/** Ticks with `id` firing at `aim`, noting each state for `me`, and returns the time it got to. */
function shoot(match: Match, incoming: IncomingFire, me: string, id: string, aim: [number, number], ticks: number, start = 0) {
  let now = start;
  for (let i = 0; i < ticks; i++) {
    const before = match.view();
    match.input(id, [0, 0], aim, true, 0, 0);
    match.tick();
    now += 0.05;
    incoming.note(before, match.view(), me, now);
  }
  return now;
}

test('markers point the right way on screen, including behind', () => {
  // Facing +z: ahead is up, -x is to the right, +x to the left, -z behind.
  assert.ok(Math.abs(markerAngle(0, 0, 0, 0, 10)) < 1e-9);
  assert.ok(Math.abs(markerAngle(0, 0, 0, -10, 0) - Math.PI / 2) < 1e-9);
  assert.ok(Math.abs(markerAngle(0, 0, 0, 10, 0) + Math.PI / 2) < 1e-9);
  assert.ok(Math.abs(Math.abs(markerAngle(0, 0, 0, 0, -10)) - Math.PI) < 1e-9);
  // Turning to face it brings it round to the front.
  assert.ok(Math.abs(markerAngle(0, 0, Math.PI, 0, -10)) < 1e-9);
});

test('a shot that hits you shows red, pointing at the shooter, even from behind', () => {
  const match = fight('a', 'b');
  put(match, 0, 0, 0, 0);
  put(match, 1, 0, -10, 0);
  const incoming = new IncomingFire();
  const now = shoot(match, incoming, 'a', 'b', [0, 0], 1);
  const [m] = incoming.live(now);
  assert.ok(m, 'no marker');
  assert.equal(m.hit, true);
  assert.equal(m.key, 'b');
  const a = match.players[0]!;
  assert.ok(Math.abs(Math.abs(markerAngle(a.x, a.z, a.yaw, m.x, m.z)) - Math.PI) < 0.05, 'should point behind');
});

test('near misses are soft, your own shots and far-off shots never show', () => {
  const match = fight('a', 'b', 'c');
  put(match, 0, 0, 0);
  put(match, 1, 30, 0);
  put(match, 2, 150, 0);
  const incoming = new IncomingFire();
  // b fires away from a.
  let now = shoot(match, incoming, 'a', 'b', [Math.PI / 2, 0], 1);
  const [m] = incoming.live(now);
  assert.equal(m?.hit, false);
  assert.equal(m?.key, 'b');
  // a's own shots and c's, too far away, add nothing.
  match.input('b', [0, 0], [Math.PI / 2, 0], false, 0, 0);
  const fresh = new IncomingFire();
  now = shoot(match, fresh, 'a', 'a', [0, 0], 3);
  now = shoot(match, fresh, 'a', 'c', [Math.PI / 2, 0], 3, now);
  assert.ok(150 > INCOMING_RANGE);
  assert.equal(fresh.live(now).length, 0);
});

test('a stream of SMG fire is one marker, which fades out once it stops', () => {
  const match = fight('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 20, 0);
  const incoming = new IncomingFire();
  const now = shoot(match, incoming, 'a', 'b', [Math.PI / 2, 0], 20);
  assert.equal(incoming.live(now).length, 1);
  assert.equal(incoming.live(now)[0]!.strength, 1);
  assert.ok(incoming.live(now + INCOMING_FADE * 0.8)[0]!.strength < 0.5);
  assert.equal(incoming.live(now + INCOMING_FADE).length, 0);
  assert.equal(strength(0), 1);
});

test('rocket blasts, alien lasers and hits from them show; your own blasts do not', () => {
  const match = fight('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 0, 40);
  const quiet: State = { ...match.view(), shots: [], hits: [], booms: [], lasers: [], aliens: [] };
  const incoming = new IncomingFire();
  incoming.note(quiet, { ...quiet, booms: [[5, 0, 5, 'b'], [3, 0, 3, 'a']] }, 'a', 1);
  assert.deepEqual(incoming.live(1).map((m) => m.key), ['boom:b']);

  const lasers = new IncomingFire();
  const fired: State = { ...quiet, aliens: [[7, -20, 0, 0, 0, 60, 1]], lasers: [[9, -19.4, 0.7, 0, 0, 0]] };
  lasers.note(quiet, fired, 'a', 1);
  assert.deepEqual(lasers.live(1).map((m) => [m.key, m.hit]), [['alien:7', false]]);
  // The bolt flies over, and hits.
  const flying: State = { ...fired, lasers: [[9, -0.5, 0.7, 0, 0, 0]] };
  lasers.note(fired, flying, 'a', 1.5);
  lasers.note(flying, { ...quiet, aliens: fired.aliens, hits: [['alien', 'a', 10]] }, 'a', 1.6);
  const [m] = lasers.live(1.6);
  assert.equal(m?.key, 'alien:7');
  assert.equal(m?.hit, true);
  assert.ok(Math.abs(m.x - -19.4) < 1e-9, 'points back where it was fired from');
});

test('it never shows more than a few markers at once', () => {
  const match = fight('a');
  put(match, 0, 0, 0);
  const quiet: State = { ...match.view(), shots: [], hits: [], booms: [], lasers: [], aliens: [] };
  const incoming = new IncomingFire();
  const many: State = {
    ...quiet,
    shots: Array.from({ length: 12 }, (_, i) => [`x${i}`, 0, i, 1.6, 10, i, 1.6, 30] as State['shots'][number]),
  };
  incoming.note(quiet, many, 'a', 1);
  assert.equal(incoming.live(1).length, INCOMING_MOST);
});
