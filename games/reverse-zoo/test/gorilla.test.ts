import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Visit } from '../src/gorilla.ts';
import type { Match } from '../src/match.ts';
import { wayRound } from '../src/paths.ts';
import { bin, boxDistance, chair, distance, door, EDGE_X, EDGE_Z, middleOf, pushOut, ROOM_IDS, rooms } from '../src/room.ts';
import {
  GORILLA_RADIUS, KNOCK_SECONDS, PLAYER_RADIUS, SIGHT_FAR, SIGHT_GRACE, SIGHT_WIDE, STUN_SECONDS, TIMEOUT_SECONDS,
} from '../src/tuning.ts';
import { placeProp, playing, put, run, seeded, withSign } from './help.ts';

/** The gorilla, in the room and looking round. */
function visited(match: Match, visit: Visit = { stays: 60 }): Match {
  match.gorilla.come(visit);
  while (match.gorilla.does !== 'look') match.tick();
  return match;
}
/** Stands him in the middle of the back, facing the glass, long enough to have a good look. */
function staring(match: Match) {
  visited(match);
  const hold = () => Object.assign(match.gorilla, { does: 'look', since: match.now, x: 0, z: -1.5, yaw: 0, head: 0 });
  hold();
  return hold;
}

// --- Coming and going ---

test('he knocks, comes in by the door, and leaves by it', () => {
  const match = playing(3);
  match.gorilla.come({ stays: 5 });
  assert.equal(match.view().gorilla?.does, 'knock');
  run(match, KNOCK_SECONDS - 0.1);
  assert.equal(match.gorilla.isIn, false);
  run(match, 1.5);
  assert.equal(match.gorilla.isIn, true);
  assert.ok(distance(match.gorilla, door) < 0.2);
  run(match, 20);
  assert.equal(match.gorilla.does, 'away');
  assert.equal(match.view().gorilla, null);
  assert.equal(match.keys, null, 'he only drops his keys when that’s the plan');
});

test('he can get from anywhere to anywhere, and so can people', () => {
  const random = seeded(11);
  for (const room of ROOM_IDS.map((id) => rooms[id])) {
    for (const radius of [PLAYER_RADIUS, GORILLA_RADIUS]) {
      for (let i = 0; i < 1500; i++) {
        const spot = () => {
          const s = { x: (random() - 0.5) * EDGE_X * 2, z: (random() - 0.5) * EDGE_Z * 2 };
          pushOut(s, room, radius);
          return s;
        };
        const [at, to] = [spot(), spot()];
        const from = `${at.x}, ${at.z} to ${to.x}, ${to.z} at ${radius} in ${room.name}`;
        let steps = 0;
        for (; steps < 200 && distance(at, to) > 0.7; steps++) {
          const next = wayRound(at, to, room, radius);
          const far = distance(at, next);
          const step = Math.min(far, 0.15);
          if (far > 0) {
            at.x += ((next.x - at.x) / far) * step;
            at.z += ((next.z - at.z) / far) * step;
          }
          pushOut(at, room, radius);
        }
        assert.ok(steps < 200, from);
      }
    }
  }
});

// --- Tidying ---

test('he tidies props into the bin, and anyone can fetch them back', () => {
  const match = visited(playing(2));
  put(match.players[0]!, 2, 3);
  put(match.players[1]!, 3, 3);
  while (!match.props.some((p) => p.binned)) match.tick();
  const prop = match.props.find((p) => p.binned)!;
  assert.deepEqual([prop.x, prop.z, prop.by], [middleOf(bin).x, middleOf(bin).z, null]);
  assert.equal(match.view().props.find((p) => p.id === prop.id)!.binned, true);
  const p = put(match.players[0]!, bin.x1 + PLAYER_RADIUS + 0.05, middleOf(bin).z);
  for (const other of match.props) if (other !== prop) other.x = 5;
  match.grab('p1');
  assert.equal(match.heldBy(p), prop);
  assert.equal(prop.binned, false);
});

test('a prop in the bin still counts for a sign that needs you to be close to one', () => {
  const match = withSign('toast');
  const p = put(match.players[0]!, bin.x1 + PLAYER_RADIUS + 0.05, middleOf(bin).z);
  for (const prop of match.props.filter((o) => o.kind === 'toaster')) match.putInBin(prop);
  match.pose('p1', 'wave');
  run(match, 1);
  assert.equal(p.doing, true);
});

test('he leaves what people are holding alone, and nobody can take what he’s carrying', () => {
  const match = visited(playing(2));
  match.props = match.props.slice(0, 2);
  const [mine, his] = match.props;
  const p = put(match.players[0]!, 3, 3);
  Object.assign(mine!, { by: 'p1' });
  Object.assign(his!, { x: 0, z: 0 });
  while (his!.by === null) match.tick();
  assert.equal(match.gorilla.does, 'bin');
  put(p, match.gorilla.x, match.gorilla.z + 1);
  match.grab('p2');
  put(match.players[1]!, match.gorilla.x + 1, match.gorilla.z);
  match.grab('p2');
  assert.equal(his!.by, 'gorilla');
  put(p, 3, 3);
  run(match, 15);
  assert.deepEqual([mine!.by, mine!.binned, his!.binned], ['p1', false, true]);
});

// --- What he sees ---

test('he sees what’s in front of his eyes, not behind him, off to the side or across the room', () => {
  const match = playing(2);
  staring(match);
  const { gorilla } = match;
  assert.equal(gorilla.sees({ x: 0, z: 2 }), true);
  assert.equal(gorilla.sees({ x: 0, z: -3 }), false, 'behind');
  assert.equal(gorilla.sees({ x: 3, z: -1.5 }), false, 'beside');
  const at = (turn: number, far: number) => ({ x: Math.sin(turn) * far, z: -1.5 + Math.cos(turn) * far });
  assert.equal(gorilla.sees(at(SIGHT_WIDE - 0.02, 3)), true);
  assert.equal(gorilla.sees(at(SIGHT_WIDE + 0.02, 3)), false);
  assert.equal(gorilla.sees(at(0, SIGHT_FAR - 0.05)), true);
  assert.equal(gorilla.sees(at(0, SIGHT_FAR + 0.05)), false);
  // His head counts, not his body.
  gorilla.head = Math.PI / 2;
  assert.equal(gorilla.sees({ x: 3, z: -1.5 }), true);
  assert.equal(gorilla.sees({ x: 0, z: 2 }), false);
});

test('he sees nothing while he’s knocking', () => {
  const match = playing(2);
  match.gorilla.come({ stays: 5 });
  assert.equal(match.gorilla.sees({ x: 1.7, z: 0 }), false);
});

/** Player 1 shoves player 2 at this spot, after he's looked that way for this long. */
function shoveAt(x: number, z: number, after = SIGHT_GRACE + 0.05) {
  const match = playing(3);
  const [a, b, c] = match.players;
  put(a!, 5.4, -2);
  put(c!, -3, 3);
  const hold = staring(match);
  put(a!, x, z, Math.PI / 2);
  put(b!, x + 1, z);
  for (let t = 0; t < after - 0.01; t += 0.05) {
    hold();
    match.tick();
  }
  hold();
  match.shove('p1');
  match.tick();
  assert.equal(b!.shoved, 1);
  return { match, a: a!, b: b! };
}

test('a shove in front of him gets you caught, and one behind his back doesn’t', () => {
  const seen = shoveAt(-0.5, 1.5);
  assert.deepEqual([seen.a.out, seen.a.timeouts, seen.b.out], ['caught', 1, null]);
  assert.equal(seen.match.gorilla.does, 'catch');
  const unseen = shoveAt(-0.5, -2.9);
  assert.deepEqual([unseen.a.out, unseen.a.timeouts], [null, 0]);
  const quick = shoveAt(-0.5, 1.5, 0.1);
  assert.equal(quick.a.out, null, 'he’d only just looked');
});

test('a shove that hits nobody is nothing to him', () => {
  const match = playing(2);
  const [a, b] = match.players;
  const hold = staring(match);
  put(a!, 0, 2);
  put(b!, -5, 0);
  for (let i = 0; i < 6; i++) {
    hold();
    match.tick();
  }
  assert.equal(match.view().players[0]!.watched, true);
  match.shove('p1');
  match.tick();
  assert.deepEqual([a!.shoves, a!.out], [1, null]);
});

// --- Time-out ---

test('he carries you to the chair for four seconds, and you can’t do anything until it’s over', () => {
  const { match, a } = shoveAt(-0.5, 1.5);
  while (a.out === 'caught') match.tick();
  assert.equal(a.out, 'carried');
  match.tick();
  assert.ok(distance(a, match.gorilla) < 0.01);
  while (a.out === 'carried') match.tick();
  assert.equal(a.out, 'chair');
  assert.deepEqual([a.x, a.z], [middleOf(chair).x, middleOf(chair).z]);
  match.steer('p1', 1, 0, 0);
  match.pose('p1', 'dance');
  match.grab('p1');
  match.shove('p1');
  const { shoves } = a;
  run(match, TIMEOUT_SECONDS - 0.1);
  assert.deepEqual([a.out, a.pose, a.shoves, match.heldBy(a)], ['chair', null, shoves, undefined]);
  assert.ok(match.view().players[0]!.outLeft > 0);
  run(match, 0.15);
  assert.equal(a.out, null);
  assert.ok(boxDistance(a, chair) >= PLAYER_RADIUS - 0.01, 'out of the chair');
  assert.equal(match.isSafe(a), true);
  match.pose('p1', 'dance');
  assert.equal(a.pose, 'dance');
});

test('being caught makes you drop your prop, and he drops the one he had', () => {
  const match = playing(3);
  const [a, b] = match.players;
  const hold = staring(match);
  put(a!, 0, 1.5, Math.PI / 2);
  put(b!, 1, 1.5);
  const duck = placeProp(match, 'duck', 0, 1.5, 'p1');
  for (let i = 0; i < 5; i++) {
    hold();
    match.tick();
  }
  match.shove('p1');
  match.tick();
  assert.equal(a!.out, 'caught');
  assert.equal(duck.by, null);
  const other = playing(2);
  visited(other);
  while (other.gorilla.does !== 'bin') other.tick();
  const his = other.props.find((p) => p.by === 'gorilla')!;
  other.gorilla.catches(other.players[0]!);
  assert.deepEqual([his.by, his.binned], [null, false]);
});

test('nobody can shove someone who’s in trouble, and they do nothing for the sign', () => {
  const { match, a, b } = shoveAt(-0.5, 1.5);
  match.startSign({ id: 'x', level: 1, text: '', pose: 'sit' });
  while (a.out !== 'chair') match.tick();
  a.pose = 'sit';
  run(match, STUN_SECONDS + 0.5);
  put(b, a.x + 1, a.z, -Math.PI / 2);
  match.shove(b.id);
  match.tick();
  assert.equal(a.shoved, 0);
  assert.equal(a.doing, false);
});

test('a second person caught takes the chair from the first', () => {
  const { match, a, b } = shoveAt(-0.5, 1.5);
  while (a.out !== 'chair') match.tick();
  match.gorilla.catches(b);
  while (b.out !== 'chair') match.tick();
  assert.equal(a.out, null);
});

test('someone leaving, or the day ending, doesn’t leave him or them stuck', () => {
  for (const when of ['caught', 'carried', 'chair'] as const) {
    const { match, a } = shoveAt(-0.5, 1.5);
    while (a.out !== when) match.tick();
    match.leave('p1');
    run(match, 6);
    assert.ok(['look', 'tidy', 'bin'].includes(match.gorilla.does), match.gorilla.does);
    const ended = shoveAt(-0.5, 1.5);
    while (ended.a.out !== when) ended.match.tick();
    ended.match.phaseEnds = ended.match.now;
    ended.match.tick();
    assert.deepEqual([ended.match.phase, ended.a.out, ended.match.gorilla.does], ['scores', null, 'away']);
    assert.ok(ended.match.props.every((p) => p.by !== 'gorilla'));
  }
});

test('he won’t be pushed about, and nobody stands inside him', () => {
  const match = visited(playing(2));
  const { gorilla } = match;
  const p = put(match.players[0]!, gorilla.x + 0.3, gorilla.z + 0.3);
  run(match, 0.1);
  assert.ok(distance(p, gorilla) > PLAYER_RADIUS + GORILLA_RADIUS - 0.1);
});
