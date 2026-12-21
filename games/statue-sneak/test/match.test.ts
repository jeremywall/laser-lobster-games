import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blocked, BEAM_ANGLE, BEAM_RANGE, inBeam, pedestals, solids } from '../src/hall.ts';
import { Match } from '../src/match.ts';
import { CARRY_SLOW, WALK_SPEED } from '../src/physics.ts';
import { CATCH_POINTS, ROUND_SECONDS, SAFE_POINTS, STEAL_POINTS } from '../src/shared.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) match.tick();
}
/** A match in play, past the ready countdown. */
function playing(...ids: string[]) {
  const match = new Match(ids, seeded(1));
  while (match.phase === 'ready') match.tick();
  return match;
}
const guardOf = (match: Match) => match.find(match.guard)!;
const statues = (match: Match) => match.players.filter((p) => p.id !== match.guard);
function put(match: Match, id: string, x: number, z: number, yaw = 0) {
  Object.assign(match.find(id)!, { x, z, yaw, aim: yaw });
}
/** Holds a direction for a while, as a browser would by sending it now and then. */
function hold(match: Match, id: string, x: number, z: number, seconds: number) {
  const p = match.find(id)!;
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    match.steer(id, x, z, p.aim, 0);
    match.tick();
  }
}

test('the hall: pedestals are clear of everything, and inside the walls', () => {
  for (const p of pedestals) {
    for (const s of solids) {
      assert.ok(!(p.x > s.x0 - 1.5 && p.x < s.x1 + 1.5 && p.z > s.z0 - 1.5 && p.z < s.z1 + 1.5), `${p.x},${p.z}`);
    }
    // Every pedestal is the same distance from the treasure, so it's fair.
    assert.ok(Math.abs(Math.hypot(p.x, p.z) - 19) < 1e-9);
  }
  assert.equal(pedestals.length, 8);
});

test('the beam: in range and in the cone, unless something is in the way', () => {
  const light = { x: 0, z: -3, aim: 0 };
  assert.equal(inBeam(light, 0, 5), true);
  assert.equal(inBeam(light, 0, -3 + BEAM_RANGE + 1), false, 'too far');
  assert.equal(inBeam(light, 0, -8), false, 'behind');
  const wide = BEAM_ANGLE + 0.3;
  assert.equal(inBeam(light, Math.sin(wide) * 8, -3 + Math.cos(wide) * 8), false, 'off to the side');
  // A pillar stands at (10, 10): looking from (10, 4) north, it hides whoever's behind it.
  assert.equal(blocked(10, 4, 10, 14), true);
  assert.equal(inBeam({ x: 10, z: 4, aim: 0 }, 10, 14), false);
  assert.equal(inBeam({ x: 10, z: 4, aim: 0 }, 10, 8), true);
  // The low treasure stand doesn't block the light.
  assert.equal(blocked(0, -3, 0, 3), false);
});

test('a statue moving in the beam is caught; one standing still in it is not', () => {
  const match = playing('a', 'b', 'c');
  const guard = guardOf(match);
  const [still, mover] = statues(match);
  put(match, guard.id, 0, -3, 0);
  put(match, still!.id, -1, 4);
  put(match, mover!.id, 1, 4);
  const before = match.scores.get(guard.id)!;
  hold(match, mover!.id, 1, 0, 0.05);
  assert.equal(still!.caught, 0, 'standing still in the light is fine');
  assert.equal(mover!.caught, 1);
  const home = pedestals[mover!.pedestal]!;
  assert.deepEqual([mover!.x, mover!.z], [home.x, home.z], 'back to its own pedestal');
  assert.equal(match.scores.get(guard.id), before + CATCH_POINTS);
  assert.equal(match.catches, 1);
});

test('a statue moving outside the beam, or behind a pillar, is not caught', () => {
  const match = playing('a', 'b', 'c');
  const guard = guardOf(match);
  const [behind, hidden] = statues(match);
  put(match, guard.id, 10, 4, 0);
  put(match, behind!.id, 10, -2);
  put(match, hidden!.id, 10, 14);
  hold(match, behind!.id, 1, 0, 0.5);
  hold(match, hidden!.id, 0.3, 0, 0.5);
  assert.equal(behind!.caught, 0);
  assert.equal(hidden!.caught, 0);
});

test('the guard aims the flashlight by looking around', () => {
  const match = playing('a', 'b');
  const guard = guardOf(match);
  const [statue] = statues(match);
  put(match, guard.id, 0, -3, 0);
  put(match, statue!.id, 8, -3);
  hold(match, statue!.id, 0, 1, 0.2);
  assert.equal(statue!.caught, 0, 'off to the side');
  put(match, statue!.id, 8, -3);
  match.steer(guard.id, 0, 0, Math.PI / 2, 1);
  match.tick();
  hold(match, statue!.id, 0, 1, 0.2);
  assert.equal(statue!.caught, 1);
});

test('a caught statue is safe for a moment', () => {
  const match = playing('a', 'b');
  const guard = guardOf(match);
  const [statue] = statues(match);
  const home = pedestals[statue!.pedestal]!;
  put(match, guard.id, home.x * 0.5, home.z * 0.5, Math.atan2(home.x, home.z));
  put(match, statue!.id, home.x * 0.7, home.z * 0.7);
  hold(match, statue!.id, 1, 0, 0.1);
  assert.equal(statue!.caught, 1);
  hold(match, statue!.id, 0.2, 0, 0.5);
  assert.equal(statue!.caught, 1);
});

test('grabbing, carrying more slowly, and dropping the treasure', () => {
  const match = playing('a', 'b');
  const guard = guardOf(match);
  const [statue] = statues(match);
  put(match, guard.id, 0, -20, Math.PI); // Far away, looking at the wall.
  put(match, statue!.id, 8, 0);
  match.grab(statue!.id);
  assert.equal(match.treasure.carrier, null, 'too far to grab');
  put(match, statue!.id, 1.5, 0);
  match.grab(guard.id);
  assert.equal(match.treasure.carrier, null, 'the guard can’t grab it');
  match.grab(statue!.id);
  assert.equal(match.treasure.carrier, statue!.id);
  const x = statue!.x;
  hold(match, statue!.id, 1, 0, 1);
  assert.ok(Math.abs(statue!.x - x - WALK_SPEED * CARRY_SLOW) < 0.05, `walked ${statue!.x - x}`);
  assert.deepEqual([match.treasure.x, match.treasure.z], [statue!.x, statue!.z]);
  match.grab(statue!.id);
  assert.equal(match.treasure.carrier, null);
  const dropped = [match.treasure.x, match.treasure.z];
  hold(match, statue!.id, 1, 0, 0.5);
  assert.deepEqual([match.treasure.x, match.treasure.z], dropped, 'it stays where it was put down');
  match.grab(statue!.id);
  assert.equal(match.treasure.carrier, null, 'walked away from it');
});

test('a statue caught with the treasure drops it where it was caught', () => {
  const match = playing('a', 'b');
  const guard = guardOf(match);
  const [statue] = statues(match);
  put(match, guard.id, 0, -6, 0);
  put(match, statue!.id, 1.5, 0);
  match.grab(statue!.id);
  hold(match, statue!.id, 0, 1, 0.1);
  assert.equal(statue!.caught, 1);
  assert.equal(match.treasure.carrier, null);
  assert.ok(Math.hypot(match.treasure.x - 1.5, match.treasure.z) < 0.5);
  assert.equal(match.treasure.home, false);
});

test('carrying the treasure home wins the round and scores', () => {
  const match = playing('a', 'b', 'c');
  const guard = guardOf(match);
  const [thief, other] = statues(match);
  put(match, guard.id, 0, -20, Math.PI);
  const home = pedestals[thief!.pedestal]!;
  match.treasure = { x: home.x * 0.8, z: home.z * 0.8, home: false, carrier: null };
  put(match, thief!.id, home.x * 0.8, home.z * 0.8);
  match.grab(thief!.id);
  hold(match, thief!.id, home.x / 19, home.z / 19, 2);
  assert.equal(match.phase, 'scores');
  assert.equal(match.ending, 'stolen');
  assert.equal(match.thief, thief!.id);
  assert.equal(match.scores.get(thief!.id), STEAL_POINTS);
  assert.equal(match.scores.get(other!.id), 0);
  assert.equal(match.scores.get(guard.id), 0, 'no points for the guard when it’s stolen');
});

test('the round timer: when it runs out with the treasure safe, the guard scores', () => {
  const match = playing('a', 'b');
  const guard = guardOf(match);
  assert.equal(match.view().clock, ROUND_SECONDS);
  run(match, ROUND_SECONDS - 1);
  assert.equal(match.phase, 'play');
  assert.ok(Math.abs(match.view().clock - 1) < 0.01);
  run(match, 1);
  assert.equal(match.phase, 'scores');
  assert.equal(match.ending, 'safe');
  assert.equal(match.scores.get(guard.id), SAFE_POINTS);
  assert.equal(match.view().gained[guard.id], SAFE_POINTS);
});

test('nobody moves during the countdown, and only the guard has no pedestal to start on', () => {
  const match = new Match(['a', 'b', 'c'], seeded(3));
  assert.equal(match.phase, 'ready');
  for (const p of match.players) match.steer(p.id, 1, 0, 0, 1);
  const where = match.players.map((p) => [p.x, p.z]);
  match.tick();
  assert.deepEqual(match.players.map((p) => [p.x, p.z]), where);
  for (const p of statues(match)) {
    const home = pedestals[p.pedestal]!;
    assert.deepEqual([p.x, p.z], [home.x, home.z]);
  }
  assert.equal(new Set(match.players.map((p) => p.pedestal)).size, 3, 'a pedestal each');
});

test('everyone is the guard once, then the game ends with the most points winning', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const match = new Match(ids, seeded(7));
  const guards: string[] = [];
  let lastRound = 0;
  while (!match.finished) {
    if (match.round !== lastRound && match.phase === 'ready') {
      guards.push(match.guard);
      lastRound = match.round;
      assert.equal(match.view().rounds, 4);
      assert.equal(match.view().round, guards.length);
    }
    match.tick();
  }
  assert.deepEqual([...guards].sort(), ids);
  // Every round ran out with the treasure safe, so each guard scored the same: a tie.
  assert.deepEqual([...match.winners].sort(), ids);
});

test('the winner is whoever has the most points', () => {
  const match = playing('a', 'b');
  const first = match.guard;
  const [thief] = statues(match);
  const home = pedestals[thief!.pedestal]!;
  put(match, first, 0, -20, Math.PI);
  match.treasure = { x: home.x, z: home.z, home: false, carrier: null };
  put(match, thief!.id, home.x, home.z);
  match.grab(thief!.id);
  match.tick();
  assert.equal(match.phase, 'scores');
  while ((match.phase as string) !== 'play') match.tick();
  assert.equal(match.guard, thief!.id, 'the other player guards next');
  while ((match.phase as string) === 'play') match.tick(); // Runs out: +3 for the thief as guard too.
  while (!match.finished) match.tick();
  assert.deepEqual(match.winners, [thief!.id]);
  assert.equal(match.scores.get(thief!.id), STEAL_POINTS + SAFE_POINTS);
});

test('if the guard leaves, the round ends and the next player guards', () => {
  const match = playing('a', 'b', 'c');
  const guard = match.guard;
  match.leave(guard);
  assert.equal(match.phase, 'scores');
  assert.equal(match.ending, 'guardLeft');
  while ((match.phase as string) !== 'ready') match.tick();
  assert.notEqual(match.guard, guard);
  assert.equal(match.view().rounds, 3);
});

test('a player who leaves before their turn is skipped, and one left alone ends the game', () => {
  const match = playing('a', 'b', 'c');
  const waiting = statues(match).find((p) => !match.guarded.has(p.id))!;
  match.leave(waiting.id);
  assert.equal(match.view().rounds, 2);
  match.leave(statues(match)[0]!.id);
  assert.equal(match.phase, 'over');
  while (!match.finished) match.tick();
  assert.deepEqual(match.winners, [match.players[0]!.id]);
});

test('a carrier who leaves drops the treasure', () => {
  const match = playing('a', 'b', 'c');
  const [statue] = statues(match);
  put(match, statue!.id, 1.5, 0);
  match.grab(statue!.id);
  match.leave(statue!.id);
  assert.equal(match.treasure.carrier, null);
  assert.equal(match.phase, 'play');
});
