import assert from 'node:assert/strict';
import { test } from 'node:test';
import type * as THREE from 'three';
import { createPerson } from '../src/models.ts';
import { Bot } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import { DANCE_EARSHOT, DANCE_LOOP, danceMoves, DANCES, isDance, type Moves, wheelPick } from '../src/dances.ts';
import { newGait } from '../src/gait.ts';
import { Match } from '../src/match.ts';
import { MAX_HP } from '../src/shared.ts';
import { giveGuns } from './guns.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) match.tick();
}

/** A match on the city map with nothing in the way, and no surprises. */
function fight(...ids: string[]) {
  const match = new Match(ids, seeded(1));
  match.useMap('city', 7);
  match.ufoAt = match.chickenAt = match.discoAt = match.lowGravityAt = Infinity;
  match.arena!.boxes = [];
  match.arena!.trees = [];
  match.arena!.hills = [];
  match.arena!.pickups = [];
  match.arena!.loot = [];
  match.arena!.pads = [];
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  giveGuns(match.players);
  return match;
}
function put(match: Match, id: string, x: number, z: number) {
  Object.assign(match.players.find((p) => p.id === id)!, { x, z, y: 0, vy: 0, gliding: false, past: [] });
}
const who = (match: Match, id: string) => match.players.find((p) => p.id === id)!;
const seen = (match: Match, id: string) => match.view().players.find((p) => p.id === id)!;
/** Holds someone's controls for a while. */
function hold(match: Match, id: string, move: [number, number], fire: boolean, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    match.input(id, move, [0, 0], fire, 0, 0);
    match.tick();
  }
}

test('starting a dance shows it to everyone, with the moment it started, until it stops', () => {
  const match = fight('a', 'b');
  put(match, 'a', 0, 0);
  match.dance('a', 2);
  match.tick();
  const view = match.view();
  assert.equal(seen(match, 'a').dance, 2);
  assert.deepEqual(view.dances, [['a', 2]]);
  assert.equal(seen(match, 'b').dance, 0);
  // It loops: still going a while later, but only started once.
  hold(match, 'a', [0, 0], false, DANCE_LOOP * 2);
  assert.equal(seen(match, 'a').dance, 2);
  assert.deepEqual(match.view().dances, []);
  // Picking another switches to it.
  match.dance('a', 4);
  match.tick();
  assert.equal(seen(match, 'a').dance, 4);
  // And 0 stops it.
  match.dance('a', 0);
  match.tick();
  assert.equal(seen(match, 'a').dance, 0);
});

test('moving, jumping or getting hit stops a dance', () => {
  const match = fight('a', 'b');
  put(match, 'a', 0, 0);
  const a = who(match, 'a');

  match.dance('a', 1);
  hold(match, 'a', [0.1, 0], false, 0.5);
  assert.equal(a.dance, 1, 'a nudge of the stick is not moving');
  hold(match, 'a', [0, 1], false, 0.1);
  assert.equal(a.dance, 0);

  hold(match, 'a', [0, 0], false, 0.2);
  match.dance('a', 1);
  match.jump('a');
  match.tick();
  assert.equal(a.dance, 0);

  run(match, 1);
  match.dance('a', 3);
  match.tick();
  match['hurt'](a, 5, 'b', 0);
  assert.equal(a.dance, 0);
  assert.ok(a.hp < MAX_HP);
});

test("you can't shoot while dancing, and can again once you stop", () => {
  const match = fight('a', 'b');
  put(match, 'a', 0, 0);
  put(match, 'b', 0, 8);
  const b = who(match, 'b');
  match.dance('a', 1);
  let shots = 0;
  for (let i = 0; i < 20; i++) {
    match.input('a', [0, 0], [0, 0], true, 0, 0);
    match.tick();
    shots += match.view().shots.length;
  }
  assert.equal(shots, 0);
  assert.equal(b.hp, MAX_HP);
  assert.equal(seen(match, 'a').firing, false);
  // Stop dancing, and the same trigger shoots.
  match.dance('a', 0);
  for (let i = 0; i < 10; i++) {
    match.input('a', [0, 0], [0, 0], true, 0, 0);
    match.tick();
    shots += match.view().shots.length;
  }
  assert.ok(shots > 0);
  assert.ok(b.hp + b.shield + b.armor < MAX_HP);
});

test('starting to dance lets go of the trigger and the stick', () => {
  const match = fight('a', 'b');
  put(match, 'a', 0, 0);
  match.input('a', [0, 1], [0, 0], true, 0, 0);
  match.dance('a', 2);
  const a = who(match, 'a');
  assert.equal(a.firing, false);
  match.tick();
  assert.equal(a.dance, 2, 'the walk sent just before the dance does not stop it');
});

test('only on your feet, in the fight or on the end-of-round screen', () => {
  const match = new Match(['a', 'b'], seeded(2));
  match.useMap('city', 7);
  match.dance('a', 1);
  assert.equal(who(match, 'a').dance, 0, 'not while dropping in');
  while (match.phase !== 'play') match.tick();
  const a = who(match, 'a');
  // Still floating down at the start.
  a.gliding = true;
  match.dance('a', 1);
  assert.equal(a.dance, 0);
  a.gliding = false;
  // Not a dance.
  match.dance('a', 9);
  match.dance('a', 1.5);
  assert.equal(a.dance, 0);
  // Knocked out, or a ghost.
  const b = who(match, 'b');
  b.hp = 1;
  match['hurt'](b, 5, 'zone', -1);
  match.dance('b', 1);
  assert.equal(b.dance, 0);
  // The winner dances on the end-of-round screen.
  match.tick();
  assert.equal(match.phase, 'done');
  match.dance('a', 3);
  match.tick();
  assert.equal(seen(match, 'a').dance, 3);
  assert.deepEqual(match.view().dances, [['a', 3]]);
});

/** Every number in a pose, by name: pairs as name.0 and name.1. */
const numbers = (m: Moves): [string, number][] =>
  Object.entries(m).flatMap(([key, v]) => (Array.isArray(v) ? v.map((x, i) => [`${key}.${i}`, x] as [string, number]) : [[key, v as number]]));

test('every dance moves, loops, and stays in a sensible range', () => {
  assert.equal(DANCES.length >= 4, true);
  for (let d = 1; d <= DANCES.length; d++) {
    let moved = false;
    for (let t = 0; t < DANCE_LOOP; t += 0.01) {
      const m = danceMoves(d, t);
      const again = danceMoves(d, t + DANCE_LOOP);
      for (const [key, v] of numbers(m)) {
        assert.ok(Number.isFinite(v) && Math.abs(v) <= 2 * Math.PI, `dance ${d} at ${t}: ${key} ${v}`);
      }
      assert.ok(Math.abs(m.lift) < 0.5);
      assert.ok(Math.abs(m.lean) < 0.4 && Math.abs(m.tip) < 0.4 && Math.abs(m.headTilt) < 0.5 && Math.abs(m.headTurn) < 0.8);
      // Arms: never swung back behind the body or across it, and the elbows only bend forward, up to a right angle.
      for (const i of [0, 1]) {
        assert.ok(m.armsUp[i]! >= 0 && m.armsUp[i]! <= Math.PI / 2 + 1e-9, `dance ${d}: armsUp ${m.armsUp[i]}`);
        assert.ok(m.armsOut[i]! >= 0 && m.armsOut[i]! <= 2.9, `dance ${d}: armsOut ${m.armsOut[i]}`);
        assert.ok(m.elbows[i]! >= 0 && m.elbows[i]! <= Math.PI / 2 + 1e-9, `dance ${d}: elbows ${m.elbows[i]}`);
        assert.ok(m.knees[i]! >= 0 && m.knees[i]! < 1.5);
      }
      // The eyes only ever wobble a little.
      assert.ok(m.wobble >= 0 && m.wobble <= 0.6, `dance ${d}: wobble ${m.wobble}`);
      const loops = new Map(numbers(again));
      for (const [key, v] of numbers(m)) {
        if (key !== 'turn') assert.ok(Math.abs(v - loops.get(key)!) < 1e-6, `${key} loops`);
      }
      if (JSON.stringify(m) !== JSON.stringify(danceMoves(d, 0))) moved = true;
    }
    assert.ok(moved, `dance ${d} moves`);
  }
  // Anything else stands still.
  assert.deepEqual(danceMoves(0, 1), danceMoves(99, 1));
  assert.deepEqual(danceMoves(0, 1).armsOut, [0, 0]);
  assert.equal(danceMoves(0, 1).wobble, 0);
  assert.equal(isDance(0), false);
  assert.equal(isDance(DANCES.length), true);
});

test('every dance flows smoothly, round the loop too, with no sudden jumps', () => {
  // A whole turn round is the same as none.
  const gap = (key: string, a: number, b: number) => {
    const d = Math.abs(a - b);
    return key === 'turn' ? Math.min(d % (2 * Math.PI), 2 * Math.PI - (d % (2 * Math.PI))) : d;
  };
  const dt = 0.002;
  for (let d = 1; d <= DANCES.length; d++) {
    // From just before the end of one loop into the next, and all through the loop.
    for (let t = -0.01; t < DANCE_LOOP + 0.01; t += dt) {
      const now = new Map(numbers(danceMoves(d, t)));
      for (const [key, v] of numbers(danceMoves(d, t + dt))) {
        // Nothing moves faster than about 50 radians (or units) a second; the robot's clicks are the quickest.
        assert.ok(gap(key, v, now.get(key)!) < 0.1, `dance ${d} jumps in ${key} at ${t.toFixed(3)}`);
      }
    }
  }
});

test('dance arms: up on each hop, out wide for the spin, overhead for the wiggle, bent for the robot', () => {
  // Happy bounce: arms up at the top of a hop, down on landing, and the eyes bounce only on landing.
  const top = danceMoves(1, DANCE_LOOP / 8);
  const land = danceMoves(1, 0);
  assert.ok(top.armsOut[0] > 2 && top.armsOut[1] > 2);
  assert.ok(land.armsOut[0] < 0.5 && land.armsOut[1] < 0.5);
  assert.ok(land.wobble > 0.3 && top.wobble < 0.01);
  // Robot: elbows at right angles, the arms taking turns, and the eyes dead still.
  for (let t = 0; t < DANCE_LOOP; t += 0.05) {
    const m = danceMoves(2, t);
    assert.equal(m.wobble, 0);
  }
  const held = (step: number) => danceMoves(2, ((step + 0.5) / 8) * DANCE_LOOP);
  assert.deepEqual(held(0).elbows, [Math.PI / 2, Math.PI / 2]);
  assert.deepEqual(held(0).armsUp, [...held(1).armsUp].reverse());
  // Spin: both arms out wide while twirling.
  const spinning = danceMoves(3, DANCE_LOOP * 0.3);
  for (const i of [0, 1]) assert.ok(Math.abs(spinning.armsOut[i]! - Math.PI / 2) < 0.4);
  assert.ok(spinning.turn > 0.5 && spinning.lift > 0);
  // Wiggle: both arms overhead all the way through, waving by turns.
  for (let t = 0; t < DANCE_LOOP; t += 0.05) {
    const m = danceMoves(4, t);
    assert.ok(m.armsOut[0] > 2 && m.armsOut[1] > 2);
  }
  const a = danceMoves(4, DANCE_LOOP / 16);
  assert.ok(a.armsOut[0] > a.armsOut[1]);
});

test('the dance wheel: keys 1–4 and the d-pad pick dances, other presses pick none', () => {
  assert.deepEqual([0, 1, 2, 3].map(wheelPick), [1, 2, 3, 4]);
  assert.equal(wheelPick(4), 0);
  assert.deepEqual(['up', 'next', 'down', 'prev'].map(wheelPick), [1, 2, 3, 4]);
  assert.equal(wheelPick('jump'), 0);
  assert.equal(wheelPick('emote'), 0);
});

test('browsers hear a dance start nearby, but not far away', () => {
  const match = fight('a', 'b', 'c');
  put(match, 'a', 0, 0);
  put(match, 'b', 5, 0);
  put(match, 'c', DANCE_EARSHOT + 20, 0);
  const before = match.view();
  match.dance('b', 1);
  match.tick();
  const after = match.view();
  assert.ok(cuesFor(before, after, 'a').includes('dance'));
  assert.ok(cuesFor(before, after, 'b').includes('dance'));
  assert.ok(!cuesFor(before, after, 'c').includes('dance'));
});

test('bots sometimes dance after a knockout, standing still, and when they win', () => {
  const match = fight('bot', 'b', 'c');
  put(match, 'bot', 0, 0);
  put(match, 'b', 100, 100);
  put(match, 'c', -100, 100);
  const bot = new Bot('bot', () => 0);
  const me = who(match, 'bot');
  for (let i = 0; i < 10; i++) {
    bot.think(match);
    match.tick();
  }
  assert.equal(me.dance, 0);
  me.kills++;
  bot.think(match);
  assert.ok(me.dance > 0);
  const { x, z } = me;
  for (let i = 0; i < 20; i++) {
    bot.think(match);
    match.tick();
  }
  assert.ok(me.dance > 0);
  assert.ok(Math.hypot(me.x - x, me.z - z) < 0.01);

  // Winning: it's the last one standing.
  for (const id of ['b', 'c']) {
    const p = who(match, id);
    p.hp = 1;
    match['hurt'](p, 5, 'zone', -1);
  }
  me.dance = 0;
  match.tick();
  assert.equal(match.phase, 'done');
  bot.think(match);
  assert.ok(me.dance > 0);
});

test('after a dance the body goes back to its normal pose, as if it never danced', (t) => {
  let now = 5000;
  t.mock.method(performance, 'now', () => now);
  // Walking along, so standing still's breathing (which goes by the clock) doesn't show.
  const gait = { ...newGait(), phase: 0.3, speed: 4.5, vz: 4.5, was: 4.5 };
  const stance = { gait, pitch: 0.2, weapon: 'smg' as const, airborne: false, hurt: 0 };
  const turns = (body: ReturnType<typeof createPerson>) => {
    const out: number[] = [];
    // The body and its limbs (the pupils move on their own, so not those; the viking hat stands still).
    const add = (o: THREE.Object3D, depth: number) => {
      // -0 and 0 are the same turn (a sway times a sine that can be either side of 0).
      out.push(...[...o.position.toArray(), o.rotation.x, o.rotation.y, o.rotation.z].map((v) => v + 0));
      if (depth < 2) o.children.forEach((c) => add(c, depth + 1));
    };
    add(body.group, 0);
    return out;
  };
  const plain = createPerson('#ff0000', 3);
  plain.pose(stance);
  const dancer = createPerson('#ff0000', 3);
  for (let d = 1; d <= DANCES.length; d++) {
    dancer.pose({ ...stance, emote: danceMoves(d, 0.37 * d) });
    // It takes a moment to blend back.
    for (let i = 0; i < 20; i++) {
      now += 16;
      dancer.pose(stance);
    }
    plain.pose(stance);
    assert.deepEqual(turns(dancer), turns(plain), `dance ${d}`);
  }
});
