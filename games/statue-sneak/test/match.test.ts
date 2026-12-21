import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BEAM_ANGLE, BEAM_RANGE, blocked, HALL_X, HALL_Z, inBeam, lightReach, pushOut, RADIUS, rooms, solids, tension,
} from '../src/hall.ts';
import type { Solid } from '../src/hall.ts';
import { Bot } from '../src/bot.ts';
import { hidingSpots, NOTICE_NEAR } from '../src/guard-bot.ts';
import { manifest } from '../src/manifest.ts';
import { FIRST_READY_SECONDS, Match, TEST_ROUNDS, WOBBLE_SECONDS } from '../src/match.ts';
import { walkDistance, walkTo } from '../src/paths.ts';
import { CARRY_SLOW, WALK_SPEED } from '../src/physics.ts';
import { game } from '../src/server.ts';
import {
  CATCH_POINTS, GRAB_REACH, isLook, LOOKS, roleFor, ROUND_SECONDS, SAFE_POINTS, SHOVE_COOLDOWN, SHOVE_REACH, STEAL_POINTS,
} from '../src/shared.ts';
import type { Role, State } from '../src/shared.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) match.tick();
}
/** Every spot in these tests is measured from the art gallery's stand, unless it says otherwise. */
const GALLERY = rooms[0]!;
const STAND = GALLERY.stand;
const abs = (x: number, z: number, aim = 0) => ({ x: STAND.x + x, z: STAND.z + z, aim });
const lights = (light: { x: number; z: number; aim: number }, x: number, z: number) => inBeam(light, STAND.x + x, STAND.z + z);

/** Starts the match's first round in the art gallery, so tests know what's around. */
function inGallery(match: Match) {
  match.tour = [GALLERY];
  match.room = GALLERY;
  match.treasure = { ...STAND, home: true, carrier: null };
  for (const p of match.players) Object.assign(p, match.isGuard(p) ? abs(0, -2.6) : match.homeOf(p));
  return match;
}
/** A match in play, past the ready countdown. */
function playing(...ids: string[]) {
  const match = inGallery(new Match(ids, seeded(1)));
  while (match.phase === 'ready') match.tick();
  return match;
}
const guardOf = (match: Match) => match.find(match.guard)!;
const statues = (match: Match) => match.players.filter((p) => p.id !== match.guard);
function put(match: Match, id: string, x: number, z: number, yaw = 0) {
  Object.assign(match.find(id)!, { x: STAND.x + x, z: STAND.z + z, yaw, aim: yaw });
}
/** Holds a direction for a while, as a browser would by sending it now and then. */
function hold(match: Match, id: string, x: number, z: number, seconds: number) {
  const p = match.find(id)!;
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    match.steer(id, x, z, p.aim, 0);
    match.tick();
  }
}

test('the museum: pedestals are clear of everything, and all the same walk from the treasure', () => {
  assert.equal(rooms.length, 3);
  for (const room of rooms) {
    assert.equal(room.pedestals.length, 8);
    assert.ok(solids.some((s) => s.kind === 'stand' && (s.x0 + s.x1) / 2 === room.stand.x && (s.z0 + s.z1) / 2 === room.stand.z));
    for (const p of room.pedestals) {
      for (const s of solids) {
        assert.ok(!(p.x > s.x0 - 1.5 && p.x < s.x1 + 1.5 && p.z > s.z0 - 1.5 && p.z < s.z1 + 1.5), `${room.id}: ${p.x},${p.z}`);
      }
      assert.ok(Math.abs(p.x) < HALL_X - 1.5 && Math.abs(p.z) < HALL_Z - 1.5);
      const walk = walkDistance(p, room.stand);
      assert.ok(Math.abs(walk - 22) < 0.3, `${room.id}: ${p.x},${p.z} is ${walk} m away`);
      for (const q of room.pedestals) assert.ok(p === q || Math.hypot(p.x - q.x, p.z - q.z) > 5, 'not on top of each other');
    }
  }
});

test('the museum: no gap is too narrow to walk through, so nobody gets stuck', () => {
  const gap = (a: Solid, b: Solid) => Math.hypot(
    Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.z0 - b.z1, b.z0 - a.z1),
  );
  for (const a of solids) {
    for (const b of solids) {
      if (a === b || (a.kind === 'wall' && b.kind === 'wall')) continue;
      assert.ok(gap(a, b) >= RADIUS * 2 + 0.3, `${a.kind} and ${b.kind}: ${gap(a, b)} at ${a.x0},${a.z0}`);
    }
  }
});

test('finding a way: round corners and through doorways, never through walls', () => {
  // Straight there with nothing in the way.
  assert.deepEqual(walkTo({ x: -24, z: -4 }, { x: -24, z: 4 }).next, { x: -24, z: 4 });
  // From every hall's treasure to every other's, only ever walking where there's room.
  for (const from of rooms) {
    for (const to of rooms) {
      if (from === to) continue;
      const at = { x: from.stand.x, z: from.stand.z - 2 };
      let steps = 0;
      while (Math.hypot(at.x - to.stand.x, at.z - to.stand.z) > GRAB_REACH) {
        const { next, length } = walkTo(at, to.stand);
        assert.ok(length < 60);
        const far = Math.hypot(next.x - at.x, next.z - at.z);
        at.x += ((next.x - at.x) / far) * 0.25;
        at.z += ((next.z - at.z) / far) * 0.25;
        const before = { ...at };
        pushOut(at);
        assert.ok(Math.hypot(at.x - before.x, at.z - before.z) < 0.06, 'the way doesn’t scrape anything');
        assert.ok(++steps < 300, `${from.id} to ${to.id}`);
      }
    }
  }
});

test('the beam: in range and in the cone, unless something is in the way', () => {
  const light = abs(0, -3);
  assert.equal(lights(light, 0, 5), true);
  assert.equal(inBeam({ x: -24, z: -10, aim: 0 }, -24, -10 + BEAM_RANGE - 1), true, 'through a doorway');
  assert.equal(inBeam({ x: -24, z: -10, aim: 0 }, -24, -10 + BEAM_RANGE + 1), false, 'too far');
  assert.equal(lights(light, 0, -8), false, 'behind');
  const wide = BEAM_ANGLE + 0.3;
  assert.equal(lights(light, Math.sin(wide) * 8, -3 + Math.cos(wide) * 8), false, 'off to the side');
  // A pillar stands at (11, 0): looking from (11, -6) north, it hides whoever's behind it.
  assert.equal(lights(abs(11, -6), 11, 4), false);
  assert.equal(lights(abs(11, -6), 11, -2), true);
  // Walls between the halls stop it too.
  assert.equal(blocked(-16, -3, -16, 3), true);
  assert.equal(blocked(-8, -3, -8, 3), false, 'a doorway doesn’t');
  // The low treasure stand doesn't block the light.
  assert.equal(blocked(0, STAND.z - 3, 0, STAND.z + 3), false);
});

test('the cone you can see stops where the light does', () => {
  assert.ok(Math.abs(lightReach(-8, -10, 0) - BEAM_RANGE) < 1e-9, 'all the way through a doorway');
  assert.ok(Math.abs(lightReach(-14, -3, 0) - 2.5) < 1e-9, 'up to the wall between the halls');
  assert.ok(Math.abs(lightReach(-30, -13.5, -Math.PI / 2) - 2) < 1e-9, 'up to the outside wall');
  assert.ok(Math.abs(lightReach(0, STAND.z - 3, 0) - 11.1) < 1e-9, 'over the stand, up to the pillar');
});

test('the music gets tenser as the beam comes round', () => {
  const at = (aim: number) => tension({ x: 0, z: -16, aim }, 0, -8);
  assert.equal(at(0), 1, 'in it');
  assert.ok(at(0.7) < 1 && at(0.7) > at(1.2), 'closer is tenser');
  assert.ok(at(1.2) > 0);
  assert.equal(at(Math.PI), 0, 'pointing away');
  assert.equal(tension({ x: -30, z: -25, aim: 0 }, 30, 25), 0, 'far away');
  // Behind a wall it only hints.
  assert.ok(tension({ x: -16, z: -4, aim: 0 }, -16, 4) < 0.4);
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
  const home = match.homeOf(mover!);
  assert.deepEqual([mover!.x, mover!.z], [home.x, home.z], 'back to its own pedestal');
  assert.equal(match.scores.get(guard.id), before + CATCH_POINTS);
  assert.equal(match.catches, 1);
});

test('a statue moving outside the beam, or behind a pillar, is not caught', () => {
  const match = playing('a', 'b', 'c');
  const guard = guardOf(match);
  const [behind, hidden] = statues(match);
  put(match, guard.id, 11, -6, 0);
  put(match, behind!.id, 11, -9);
  put(match, hidden!.id, 11, 4);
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
  put(match, guard.id, 0, -3, 0);
  put(match, statue!.id, 1, 4);
  hold(match, statue!.id, 1, 0, 0.05);
  assert.equal(statue!.caught, 1);
  // The guard shines the light right on its pedestal, and it walks about there.
  const home = match.homeOf(statue!);
  Object.assign(guard, { x: home.x - 3, z: home.z, yaw: Math.PI / 2, aim: Math.PI / 2 });
  hold(match, statue!.id, 0.2, 0, 1.3);
  assert.equal(inBeam(guard, statue!.x, statue!.z), true);
  assert.equal(statue!.caught, 1);
  hold(match, statue!.id, 0.2, 0, 0.3);
  assert.equal(statue!.caught, 2, 'but not for long');
});

test('grabbing, carrying more slowly, and dropping the treasure', () => {
  const match = playing('a', 'b');
  const guard = guardOf(match);
  const [statue] = statues(match);
  put(match, guard.id, -25, -12, Math.PI); // Far away, looking at the wall.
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
  assert.ok(Math.hypot(match.treasure.x - STAND.x - 1.5, match.treasure.z - STAND.z) < 0.5);
  assert.equal(match.treasure.home, false);
});

test('carrying the treasure home wins the round and scores', () => {
  const match = playing('a', 'b', 'c');
  const guard = guardOf(match);
  const [thief, other] = statues(match);
  put(match, guard.id, -25, -12, Math.PI);
  put(match, thief!.id, 1.5, 0);
  match.grab(thief!.id);
  const home = match.homeOf(thief!);
  for (let i = 0; i < 8 * 20 && match.phase === 'play'; i++) {
    const { next } = walkTo(thief!, home);
    const far = Math.hypot(next.x - thief!.x, next.z - thief!.z) || 1;
    hold(match, thief!.id, (next.x - thief!.x) / far, (next.z - thief!.z) / far, 0.05);
  }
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
    const home = match.homeOf(p);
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
  const home = match.homeOf(thief!);
  put(match, first, -25, -12, Math.PI);
  match.treasure = { x: home.x, z: home.z, home: false, carrier: null };
  Object.assign(thief!, home);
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

// --- Stage 2: the tricks and the bots ---

test('a shove pushes the nearest statue away, then has to cool down', () => {
  const match = playing('a', 'b', 'c');
  const guard = guardOf(match);
  const [shover, target] = statues(match);
  put(match, guard.id, -25, -12, Math.PI);
  put(match, shover!.id, 5.5, 2);
  put(match, target!.id, 4, 2);
  assert.equal(match.shove(guard.id), false, 'the guard can’t shove');
  assert.equal(match.shove(shover!.id), true);
  run(match, 1);
  assert.ok(target!.x < 2.4 && target!.x > 1.2, `slid about 2 m: ${target!.x}`);
  assert.ok(Math.abs(target!.z - STAND.z - 2) < 1e-6, 'straight away from the shover');
  assert.equal(shover!.x, 5.5, 'the shover stays put');
  assert.equal(target!.shoved, 1);
  // Close again, but still cooling down.
  put(match, target!.id, 4, 2);
  assert.equal(match.shove(shover!.id), false);
  assert.ok(match.view().players.find((p) => p.id === shover!.id)!.cooldown > 0);
  run(match, SHOVE_COOLDOWN - 1 - 0.2);
  assert.equal(match.shove(shover!.id), false);
  run(match, 0.25);
  assert.equal(match.shove(shover!.id), true);
});

test('nobody in reach means no shove, and the guard can’t be shoved', () => {
  const match = playing('a', 'b', 'c');
  const guard = guardOf(match);
  const [shover, other] = statues(match);
  put(match, other!.id, -20, 8);
  put(match, shover!.id, 10, -3);
  put(match, guard.id, 10 - SHOVE_REACH + 0.5, -3);
  assert.equal(match.shove(shover!.id), false);
  run(match, 0.5);
  assert.ok(Math.abs(guard.x - (10 - SHOVE_REACH + 0.5)) < 1e-6);
  // A shove that missed costs nothing: it works as soon as someone is close.
  put(match, other!.id, 10, -3 + SHOVE_REACH - 0.1);
  assert.equal(match.shove(shover!.id), true);
});

test('a statue shoved into the lit beam is caught, and the guard scores', () => {
  const match = playing('a', 'b', 'c');
  const guard = guardOf(match);
  const [shover, target] = statues(match);
  put(match, guard.id, 0, -3, 0);
  put(match, shover!.id, 5.5, 2);
  put(match, target!.id, 4, 2);
  const light = abs(0, -3);
  assert.equal(lights(light, 4, 2), false, 'starts out of the light');
  assert.equal(lights(light, 1.8, 2), true, 'and lands in it');
  match.shove(shover!.id);
  run(match, 1);
  assert.equal(target!.caught, 1);
  assert.equal(shover!.caught, 0);
  assert.equal(match.scores.get(guard.id), CATCH_POINTS);
});

test('with the flashlight off, nobody is caught; only the guard can switch it', () => {
  const match = playing('a', 'b', 'c');
  const guard = guardOf(match);
  const [mover] = statues(match);
  put(match, guard.id, 0, -3, 0);
  put(match, mover!.id, 1, 4);
  match.switchLight(mover!.id);
  assert.equal(match.light, true, 'a statue can’t switch it');
  match.switchLight(guard.id);
  assert.equal(match.view().light, false);
  hold(match, mover!.id, 0, 1, 0.5);
  assert.equal(mover!.caught, 0, 'walking in the dark beam is fine');
  match.switchLight(guard.id);
  hold(match, mover!.id, 0, 1, 0.05);
  assert.equal(mover!.caught, 1, 'until it comes back on');
  // Off again, and it's on at the start of the next round.
  match.switchLight(guard.id);
  while (match.phase !== 'ready') match.tick();
  assert.equal(match.light, true);
});

test('a statue that has just stopped wobbles, and the beam catches it then', () => {
  const match = playing('a', 'b', 'c');
  const guard = guardOf(match);
  const [wobbler] = statues(match);
  put(match, guard.id, 0, -3, 0);
  put(match, wobbler!.id, 1, 4);
  match.switchLight(guard.id);
  hold(match, wobbler!.id, 1, 0, 0.3);
  // Stopped, but still wobbling when the light comes on.
  hold(match, wobbler!.id, 0, 0, 0.1);
  assert.equal(match.view().players.find((p) => p.id === wobbler!.id)!.moving, true);
  match.switchLight(guard.id);
  match.tick();
  assert.equal(wobbler!.caught, 1);

  // Stopped long enough ago: safe.
  const [, still] = statues(match);
  put(match, still!.id, -1, 4);
  match.switchLight(guard.id);
  hold(match, still!.id, -1, 0, 0.3);
  hold(match, still!.id, 0, 0, WOBBLE_SECONDS + 0.05);
  assert.equal(match.view().players.find((p) => p.id === still!.id)!.moving, false);
  match.switchLight(guard.id);
  run(match, 0.5);
  assert.equal(still!.caught, 0);
});

test('bots are statues every round and never guard', () => {
  const match = new Match(['person', 'bot-1', 'bot-2', 'friend'], seeded(3), ['bot-1', 'bot-2']);
  assert.equal(match.rounds(), 2);
  const guards: string[] = [];
  while (match.phase !== 'over') {
    if (match.phase === 'ready' && guards.at(-1) !== match.guard) guards.push(match.guard);
    match.tick();
  }
  assert.deepEqual([...guards].sort(), ['friend', 'person']);
  assert.equal(match.find('bot-1')!.bot, true);
  assert.equal(match.view().players.find((p) => p.id === 'person')!.bot, false);
});

/** A match with one person guarding and bots as statues, in play. */
function withBots(count: number, seed = 2, setUp?: (match: Match) => void) {
  const bots = Array.from({ length: count }, (_, i) => `bot-${i + 1}`);
  const match = inGallery(new Match(['person', ...bots], seeded(seed), bots));
  const brains = bots.map((id, i) => new Bot(id, seeded(seed + i + 10)));
  const step = (seconds: number, guardDoes?: () => void) => {
    for (let i = 0; i < Math.round(seconds * 20); i++) {
      guardDoes?.();
      for (const b of brains) b.think(match);
      match.tick();
    }
  };
  setUp?.(match);
  step(FIRST_READY_SECONDS + 0.05);
  assert.equal(match.phase, 'play');
  return { match, brains, step };
}

test('a bot freezes when the beam comes near, and isn’t caught', () => {
  // The guard is a few meters along from the bot's pedestal, with the light just to one side of it.
  const { match, step } = withBots(1, 2, (m) => {
    const bot = m.find('bot-1')!;
    Object.assign(guardOf(m), { x: bot.x - 9, z: bot.z, yaw: Math.PI / 2, aim: Math.PI / 2 - 0.6 });
  });
  const bot = match.find('bot-1')!;
  const home = { x: bot.x, z: bot.z };
  step(3);
  assert.equal(bot.caught, 0);
  assert.ok(Math.hypot(bot.x - home.x, bot.z - home.z) < 0.5, 'it stayed frozen');
  // The light swings onto it: it stays frozen and isn't caught.
  const guard = guardOf(match);
  guard.aim = Math.PI / 2;
  step(3);
  assert.equal(bot.caught, 0);
  // Off: away it goes.
  match.switchLight(guard.id);
  step(4);
  assert.ok(Math.hypot(bot.x - home.x, bot.z - home.z) > 3, 'it sneaks off in the dark');
});

test('with the light pointed away, a bot sneaks to the treasure and grabs it', () => {
  const { match, step } = withBots(1);
  const guard = guardOf(match);
  // Point the light at the far wall, away from the bot.
  put(match, guard.id, -25, -12, Math.PI);
  let grabbed = false;
  for (let i = 0; i < 8 * 20 && !grabbed; i++) {
    step(0.05);
    grabbed = match.treasure.carrier === 'bot-1';
  }
  assert.ok(grabbed, 'it grabbed the treasure');
  // And then it heads for home.
  step(10);
  assert.equal(match.thief, 'bot-1');
});

test('bots playing a whole round against a guard who sweeps the light don’t get stuck or crash', () => {
  const { match, step } = withBots(6, 5);
  const guard = guardOf(match);
  let t = 0;
  step(60, () => {
    t += 0.05;
    match.steer(guard.id, 0, 0, Math.sin(t * 0.7) * 3, 0);
  });
  // Someone was caught or got the treasure: they didn't all just stand there.
  const busy = match.catches > 0 || match.treasure.carrier !== null || match.phase !== 'play';
  assert.ok(busy);
  for (const p of match.players) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z));
});

// --- Stage 3: the halls and the looks ---

test('the treasure visits every hall before any again, and the pedestals and the guard move with it', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  const match = new Match(ids, seeded(9));
  const halls: string[] = [];
  while (!match.finished) {
    if (match.phase === 'ready' && halls.length < match.round) {
      const { room, treasure } = match.view();
      halls.push(room);
      const { stand, pedestals } = rooms.find((r) => r.id === room)!;
      assert.deepEqual([treasure.x, treasure.z, treasure.home], [stand.x, stand.z, true]);
      for (const p of statues(match)) assert.deepEqual([p.x, p.z], [pedestals[p.pedestal]!.x, pedestals[p.pedestal]!.z]);
      const guard = guardOf(match);
      assert.ok(Math.hypot(guard.x - stand.x, guard.z - stand.z) < 3);
    }
    match.tick();
  }
  assert.equal(halls.length, 6);
  assert.equal(new Set(halls.slice(0, 3)).size, 3);
  assert.deepEqual(halls.slice(3), halls.slice(0, 3));
});

test('players pick a look, keep it from round to round, and it changes nothing else', () => {
  const match = playing('a', 'b', 'c');
  const [statue] = statues(match);
  const lookOf = () => match.view().players.find((p) => p.id === statue!.id)!.look;
  for (const { id } of LOOKS) {
    const before = { ...statue! };
    match.setLook(statue!.id, id);
    assert.equal(lookOf(), id);
    assert.deepEqual({ ...statue!, look: before.look }, before);
  }
  match.setLook(statue!.id, 'lobster');
  while (match.phase !== 'ready') match.tick();
  assert.equal(lookOf(), 'lobster');
  assert.equal(isLook('lobster'), true);
  for (const bad of ['toString', '', null, 3, undefined]) assert.equal(isLook(bad), false);
});

test('bots find their way to the treasure and home again in every hall', () => {
  for (const room of rooms) {
    for (let seat = 0; seat < 7; seat++) {
      const match = new Match(['person', 'bot'], seeded(4), ['bot']);
      match.tour = [room];
      match.room = room;
      match.treasure = { ...room.stand, home: true, carrier: null };
      const bot = match.find('bot')!;
      bot.pedestal = seat;
      Object.assign(bot, match.homeOf(bot));
      // With the light off, nothing stops it.
      while (match.phase === 'ready') match.tick();
      Object.assign(guardOf(match), { x: 30, z: 25.5 });
      match.switchLight('person');
      const brain = new Bot('bot', seeded(seat));
      let seconds = 0;
      while (match.phase === 'play' && seconds < 25) {
        brain.think(match);
        match.tick();
        seconds += 0.05;
      }
      assert.equal(match.thief, 'bot', `${room.id}, pedestal ${seat}: ${bot.x},${bot.z}`);
      assert.ok(seconds < 14, `${room.id}, pedestal ${seat}: took ${seconds} s`);
    }
  }
});

// --- The "Your role" test option, and the bot guard ---

/** Plays a whole game with nobody doing anything, and says who guarded each round and in which halls. */
function guardsOf(ids: string[], role: Role, hostId: string, eachRound?: (match: Match) => void) {
  const bots = ids.filter((id) => id.startsWith('bot'));
  const match = new Match(ids, seeded(6), bots, { role, hostId });
  const guards: string[] = [];
  const halls: string[] = [];
  while (!match.finished) {
    if (match.phase === 'ready' && guards.length < match.round) {
      guards.push(match.guard);
      halls.push(match.room.id);
      if (role !== 'normal') assert.equal(match.view().rounds, 3);
      eachRound?.(match);
    }
    match.tick();
  }
  assert.equal(match.phase, 'over');
  assert.equal(match.round, guards.length);
  return { guards, halls, match };
}

test('the manifest offers the role as a test option, normal play first', () => {
  const option = manifest.testOptions!.find((o) => o.key === 'role')!;
  assert.equal(option.label, 'Your role');
  assert.deepEqual(option.choices.map((c) => c.label), ['Normal', 'Always a statue', 'Always the guard']);
  assert.deepEqual(option.choices.map((c) => roleFor(c.value)), ['normal', 'statue', 'guard']);
  // Test tools off, or Normal: the game is sent nothing.
  for (const pick of [undefined, '', 'boss', 3, null]) assert.equal(roleFor(pick), 'normal');
  assert.equal(TEST_ROUNDS, 3);
});

test('the server passes the role and the host on to the match', () => {
  const player = (id: string, isBot = false) => ({ id, name: id, color: '#fff', isBot });
  const players = [player('b'), player('host'), player('bot-1', true)];
  const start = (testOptions: Record<string, string>) => {
    const none = () => () => {};
    const instance = game.create({ players, hostId: 'host', testOptions, options: {}, sync() {}, after: none, every: none, finish() {} });
    return instance.view('host') as State;
  };
  assert.deepEqual([start({ role: 'guard' }).guard, start({ role: 'guard' }).rounds], ['host', 3]);
  assert.deepEqual([start({ role: 'statue' }).guard, start({ role: 'statue' }).rounds], ['bot-1', 3]);
  assert.notEqual(start({}).guard, 'bot-1');
  assert.equal(start({}).rounds, 2);
});

test('role Normal: each person guards once and a bot never does, exactly as with no option', () => {
  for (const ids of [['host', 'b', 'c', 'd'], ['host', 'bot-1', 'bot-2'], ['b', 'host', 'bot-1']]) {
    const people = ids.filter((id) => !id.startsWith('bot'));
    const { guards, halls } = guardsOf(ids, 'normal', 'host');
    assert.deepEqual([...guards].sort(), [...people].sort());
    const plain = new Match(ids, seeded(6), ids.filter((id) => id.startsWith('bot')));
    assert.deepEqual([plain.guard, plain.room.id, plain.rounds()], [guards[0], halls[0], people.length]);
  }
});

test('role Always a statue: a bot guards all 3 rounds if there is one, one round in each hall', () => {
  // The host isn't always first in the list.
  for (const ids of [['host', 'bot-1'], ['b', 'host', 'c', 'bot-1', 'bot-2']]) {
    const { guards, halls } = guardsOf(ids, 'statue', 'host');
    assert.deepEqual(guards, ['bot-1', 'bot-1', 'bot-1']);
    assert.equal(new Set(halls).size, 3);
  }
});

test('role Always a statue with no bots: the other people take turns', () => {
  assert.deepEqual(guardsOf(['host', 'b'], 'statue', 'host').guards, ['b', 'b', 'b']);
  const two = guardsOf(['b', 'host', 'c'], 'statue', 'host').guards;
  assert.equal(two.length, 3);
  assert.deepEqual([...new Set(two)].sort(), ['b', 'c']);
  assert.ok(two[0] !== two[1] && two[1] !== two[2], 'in turn');
  const many = guardsOf(['host', 'b', 'c', 'd', 'e'], 'statue', 'host').guards;
  assert.equal(new Set(many).size, 3);
  assert.ok(!many.includes('host'));
});

test('role Always the guard: the host guards all 3 rounds, with and without bots', () => {
  for (const ids of [['host', 'bot-1'], ['b', 'host', 'bot-1'], ['b', 'c', 'host']]) {
    const { guards, halls, match } = guardsOf(ids, 'guard', 'host');
    assert.deepEqual(guards, ['host', 'host', 'host']);
    assert.equal(new Set(halls).size, 3);
    // Nobody stole it, so they scored as usual each round.
    assert.equal(match.scores.get('host'), 3 * SAFE_POINTS);
    assert.deepEqual(match.winners, ['host']);
  }
});

test('the guard leaving mid-round with a role picked: the round ends and somebody else guards the rest', () => {
  const leaveInRoundOne = (ids: string[], role: Role) => {
    let left = '';
    const { guards, match } = guardsOf(ids, role, 'host', (m) => {
      if (m.round > 1) return;
      while (m.phase === 'ready') m.tick();
      left = m.guard;
      m.leave(left);
      assert.equal(m.phase, 'scores');
      assert.equal(m.ending, 'guardLeft');
    });
    assert.equal(guards.length, 3);
    assert.equal(guards[0], left);
    assert.ok(!guards.slice(1).includes(left));
    assert.equal(match.find(left), undefined);
    return guards.slice(1);
  };
  // A host who always guards leaves: the other people take turns, not the bots.
  assert.deepEqual(leaveInRoundOne(['host', 'b', 'c', 'bot-1'], 'guard').sort(), ['b', 'c']);
  // A person guarding for a host who's always a statue leaves.
  const rest = leaveInRoundOne(['host', 'b', 'c', 'd'], 'statue');
  assert.ok(!rest.includes('host'));
  assert.equal(new Set(rest).size, 2);
});

/** The host as a statue in the art gallery, with a bot guarding, in play. The light stays on unless a test says otherwise. */
function withBotGuard(seed: number) {
  const match = inGallery(new Match(['host', 'bot-1'], seeded(seed), ['bot-1'], { role: 'statue', hostId: 'host' }));
  const brain = new Bot('bot-1', seeded(seed + 20));
  const step = (seconds: number, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds * 20); i++) {
      each?.();
      brain.think(match);
      match.tick();
    }
  };
  step(FIRST_READY_SECONDS + 0.05);
  assert.equal(match.phase, 'play');
  return { match, step, guard: guardOf(match), host: match.find('host')! };
}

test('every hall has hiding spots for the bot guard to look behind, all with room to stand', () => {
  for (const room of rooms) {
    assert.ok(hidingSpots[room.id].length >= 5, room.id);
    for (const spot of hidingSpots[room.id]) {
      const at = { ...spot };
      pushOut(at);
      assert.deepEqual(at, spot);
      assert.ok(walkDistance(spot, room.stand) < 40);
    }
  }
});

test('the bot guard strolls between the halls, sweeps the light, and switches it off for moments', () => {
  const halls = new Set<string>();
  let turned = 0;
  let dark = 0;
  for (const seed of [1, 2, 3]) {
    const { match, step, guard } = withBotGuard(seed);
    let walked = 0;
    let darkFor = 0;
    let at = { x: guard.x, z: guard.z, aim: guard.aim };
    step(ROUND_SECONDS - 1, () => {
      walked += Math.hypot(guard.x - at.x, guard.z - at.z);
      const turn = Math.abs(Math.atan2(Math.sin(guard.aim - at.aim), Math.cos(guard.aim - at.aim)));
      assert.ok(turn < 0.15, 'never snaps round');
      turned += turn;
      at = { x: guard.x, z: guard.z, aim: guard.aim };
      halls.add(rooms[guard.z < 0 ? 0 : guard.x < 0 ? 1 : 2]!.id);
      if (!match.light) dark++;
      darkFor = match.light ? 0 : darkFor + 0.05;
      assert.ok(darkFor < 2.2, 'only off for a moment');
    });
    assert.ok(walked > 100, `walked ${walked} m`);
    assert.equal(match.catches, 0, 'a statue that never moves is never caught');
  }
  assert.equal(halls.size, 3);
  assert.ok(turned > 60);
  assert.ok(dark > 20, 'the light went off now and then');
});

test('the bot guard turns to a statue moving close behind it, and catches it', () => {
  const { match, step, guard, host } = withBotGuard(4);
  put(match, guard.id, 0, -3, 0);
  put(match, host.id, 0, -3 - (NOTICE_NEAR - 3));
  // Shuffling about behind its back.
  let t = 0;
  let seconds = 0;
  while (host.caught === 0 && seconds < 6) {
    t++;
    match.steer(host.id, t % 20 < 10 ? 0.4 : -0.4, 0, 0, 0);
    step(0.05);
    seconds += 0.05;
  }
  assert.equal(host.caught, 1);
  assert.equal(match.scores.get(guard.id), CATCH_POINTS);
});

test('the bot guard doesn’t notice a statue moving far off in the dark', () => {
  // Same guard, same luck: one statue stands still, the other walks about two halls away.
  const aims = [0, 0.4].map((speed) => {
    const { match, step, guard, host } = withBotGuard(4);
    Object.assign(host, { x: 28, z: 5 });
    const seen: number[] = [];
    step(3, () => {
      match.steer(host.id, speed, 0, 0, 0);
      seen.push(guard.aim);
    });
    assert.equal(host.caught, 0);
    return seen;
  });
  assert.deepEqual(aims[0], aims[1]);
});

test('when the alarm sounds, the bot guard hurries to where the treasure was', () => {
  const { match, step, guard, host } = withBotGuard(5);
  Object.assign(guard, { x: -24, z: 4, aim: 0, yaw: 0 });
  put(match, host.id, 1.5, 0);
  match.grab(host.id);
  assert.equal(match.treasure.carrier, host.id);
  // The thief stands still with it, so the light can't catch them.
  step(12);
  assert.ok(Math.hypot(guard.x - STAND.x, guard.z - STAND.z) < 14, `at ${guard.x},${guard.z}`);
  assert.equal(host.caught, 0);
});

test('the bot guard can be beaten, and catches a statue that never freezes', () => {
  let stolen = 0;
  let caught = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const { match, step, host } = withBotGuard(seed);
    while (match.phase === 'play') {
      if (match.treasure.carrier === null) match.grab(host.id);
      const { next } = walkTo(host, match.treasure.carrier === host.id ? match.homeOf(host) : match.treasure);
      const far = Math.hypot(next.x - host.x, next.z - host.z) || 1;
      match.steer(host.id, (next.x - host.x) / far, (next.z - host.z) / far, 0, 0);
      step(0.05);
    }
    if (match.ending === 'stolen') stolen++;
    caught += host.caught;
  }
  assert.ok(stolen >= 1, `stolen ${stolen} of 6`);
  assert.ok(caught >= 3, `caught ${caught} times`);
});
