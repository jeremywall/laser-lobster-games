import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NullEngine, Scene } from '@babylonjs/core';
import { setScene } from '../src/engine.ts';
import { createPerson } from '../src/models.ts';
import { Bot } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import { DANCE_EARSHOT, DANCE_LOOP, danceMoves, DANCES, isDance, wheelPick } from '../src/dances.ts';
import { newGait } from '../src/gait.ts';
import { Match } from '../src/match.ts';
import { MAX_HP } from '../src/shared.ts';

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
  match.arena!.pads = [];
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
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

test('every dance moves, loops, and stays in a sensible range', () => {
  assert.equal(DANCES.length >= 4, true);
  for (let d = 1; d <= DANCES.length; d++) {
    let moved = false;
    for (let t = 0; t < DANCE_LOOP; t += 0.05) {
      const m = danceMoves(d, t);
      const again = danceMoves(d, t + DANCE_LOOP);
      const values = [m.lift, m.turn, m.lean, m.tip, m.arms, m.armsTwist, m.armsTilt, m.headTurn, m.headTilt, ...m.legs, ...m.knees];
      assert.ok(values.every((v) => Number.isFinite(v) && Math.abs(v) <= 2 * Math.PI), `dance ${d} at ${t}`);
      assert.ok(Math.abs(m.lift) < 0.5);
      for (const [key, value] of Object.entries(m)) {
        if (typeof value === 'number' && key !== 'turn') assert.ok(Math.abs(value - (again[key as 'lift'] as number)) < 1e-6, `${key} loops`);
      }
      if (JSON.stringify(m) !== JSON.stringify(danceMoves(d, 0))) moved = true;
    }
    assert.ok(moved, `dance ${d} moves`);
  }
  // Anything else stands still.
  assert.deepEqual(danceMoves(0, 1), danceMoves(99, 1));
  assert.equal(danceMoves(0, 1).arms, 0);
  assert.equal(isDance(0), false);
  assert.equal(isDance(DANCES.length), true);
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

test('after a dance the body goes back to its normal pose, as if it never danced', () => {
  setScene(new Scene(new NullEngine()));
  // Walking along, so standing still's breathing (which goes by the clock) doesn't show.
  const gait = { ...newGait(), phase: 0.3, speed: 4.5, vz: 4.5, was: 4.5 };
  const stance = { gait, pitch: 0.2, weapon: 'smg' as const, airborne: false, hurt: 0 };
  const turns = (body: ReturnType<typeof createPerson>) => {
    const out: number[] = [];
    // The body and its limbs (the pupils move on their own, so not those; the viking hat stands still).
    const add = (o: typeof body.group, depth: number) => {
      // -0 and 0 are the same turn (a sway times a sine that can be either side of 0).
      out.push(...[...o.position.asArray(), ...o.rotation.asArray()].map((v) => v + 0));
      if (depth < 2) o.getChildren((n) => 'rotation' in n, true).forEach((c) => add(c as typeof o, depth + 1));
    };
    add(body.group, 0);
    return out;
  };
  const plain = createPerson('#ff0000', 3);
  plain.pose(stance);
  const dancer = createPerson('#ff0000', 3);
  for (let d = 1; d <= DANCES.length; d++) {
    dancer.pose({ ...stance, emote: danceMoves(d, 0.37 * d) });
    dancer.pose(stance);
    assert.deepEqual(turns(dancer), turns(plain), `dance ${d}`);
  }
  setScene(null);
});
