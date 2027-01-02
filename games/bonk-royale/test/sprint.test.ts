import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildArena } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { BUTTON, newPresses } from '../src/gamepad.ts';
import { GHOST_SPEED } from '../src/ghost.ts';
import { Match } from '../src/match.ts';
import { WALK_SPEED } from '../src/physics.ts';
import { Self } from '../src/self.ts';
import {
  isForward, newSprint, SPRINT_LASTS, SPRINT_PACE, SPRINT_REFILL, SPRINT_REST, SPRINT_SPEED, stepSprint,
} from '../src/sprint.ts';
import type { Sprint } from '../src/sprint.ts';
import { giveGuns } from './guns.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** A match on the city map with nothing in the way, and no surprises. */
function fight(...ids: string[]) {
  const match = new Match(ids, seeded(1));
  match.useMap('city', 7);
  match.ufoAt = match.chickenAt = match.discoAt = match.lowGravityAt = Infinity;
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
function put(match: Match, id: string, x: number, z: number) {
  Object.assign(match.players.find((p) => p.id === id)!, { x, z, y: 0, vy: 0, gliding: false, past: [] });
}
const who = (match: Match, id: string) => match.players.find((p) => p.id === id)!;
/** Holds the controls for a while: walking forward (+z, facing +z) unless told otherwise. */
function hold(match: Match, id: string, seconds: number, o: { sprint?: boolean; fire?: boolean; aiming?: boolean; move?: [number, number]; yaw?: number } = {}) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    match.input(id, o.move ?? [0, 1], [o.yaw ?? 0, 0], o.fire ?? false, 0, 0, o.aiming ?? false, 0, o.sprint ?? false);
    match.tick();
  }
}
/** Runs a sprint for `seconds` in 0.05 s steps, and says how long of it was spent sprinting. */
function sprintFor(s: Sprint, seconds: number, want = true, blocked = false, move: [number, number] = [0, 1], yaw = 0): number {
  let sprinted = 0;
  for (let i = 0; i < Math.round(seconds * 20); i++) if (stepSprint(s, want, blocked, move, yaw, 0.05)) sprinted += 0.05;
  return sprinted;
}
const near = (a: number, b: number, within = 0.06) => Math.abs(a - b) < within;

test('sprinting is about 1.5 times walking, and ghosts are a bit faster still', () => {
  assert.equal(SPRINT_SPEED, 13.5);
  assert.ok(near(SPRINT_PACE, 1.5, 0.01));
  assert.ok(GHOST_SPEED > SPRINT_SPEED && GHOST_SPEED < SPRINT_SPEED * 1.2, `${GHOST_SPEED}`);
});

test('a full bar lasts about 4 s, and then you walk until you let go and press again', () => {
  const s = newSprint();
  assert.ok(near(sprintFor(s, SPRINT_LASTS + 0.5), SPRINT_LASTS), 'sprinted for the length of a full bar');
  assert.equal(s.bar, 0);
  assert.equal(s.spent, true);
  // Still holding sprint: no more sprinting, even once the bar has partly refilled.
  assert.equal(sprintFor(s, 3), 0);
  assert.ok(s.bar > 0.2);
  // Let go and press again: it sprints on what's refilled.
  stepSprint(s, false, false, [0, 1], 0, 0.05);
  assert.ok(sprintFor(s, 0.5) > 0.4);
});

test('the bar refills after a short rest, from empty to full in about 6 s, and only drains while sprinting', () => {
  const s = newSprint();
  sprintFor(s, SPRINT_LASTS + 0.1);
  assert.equal(s.bar, 0);
  // Holding sprint while blocked (or not holding it) doesn't drain it.
  sprintFor(s, SPRINT_REST - 0.1, false);
  assert.equal(s.bar, 0, 'still resting');
  sprintFor(s, 0.2, false);
  assert.ok(s.bar > 0 && s.bar < 0.05, 'started refilling after the rest');
  sprintFor(s, SPRINT_REFILL / 2, false);
  assert.ok(near(s.bar, 0.5 + 0.1 / SPRINT_REFILL, 0.03), `${s.bar}`);
  sprintFor(s, SPRINT_REFILL, false);
  assert.equal(s.bar, 1);
  // Walking along with sprint held but blocked never drains it.
  assert.equal(sprintFor(s, 2, true, true), 0);
  assert.equal(s.bar, 1);
});

test('a partly refilled bar gives a shorter sprint', () => {
  const s = newSprint();
  sprintFor(s, SPRINT_LASTS + 0.1);
  sprintFor(s, SPRINT_REST + SPRINT_REFILL * 0.25, false);
  assert.ok(near(s.bar, 0.25, 0.02), `${s.bar}`);
  assert.ok(near(sprintFor(s, 4), SPRINT_LASTS * 0.25, 0.1));
});

test('only forwards and forwards-diagonally sprint, and the stick must be pushed', () => {
  const d = Math.SQRT1_2;
  assert.equal(isForward([0, 1], 0), true);
  assert.equal(isForward([d, d], 0), true, 'forward and right');
  assert.equal(isForward([-d, d], 0), true, 'forward and left');
  assert.equal(isForward([1, 0], 0), false, 'sideways');
  assert.equal(isForward([0, -1], 0), false, 'backwards');
  assert.equal(isForward([-d, -d], 0), false, 'backwards and left');
  assert.equal(isForward([0, 0.1], 0), false, 'barely pushed');
  assert.equal(isForward([1, 0], Math.PI / 2), true, 'facing +x');
  const s = newSprint();
  assert.equal(sprintFor(s, 1, true, false, [0, -1]), 0);
  assert.equal(s.bar, 1);
});

test('on the server, sprinting goes faster than walking and drains the bar', () => {
  const match = fight('a', 'b');
  put(match, 'a', 0, 0);
  hold(match, 'a', 1);
  const walked = who(match, 'a').z;
  assert.ok(near(walked, WALK_SPEED, 0.3), `walked ${walked}`);
  put(match, 'a', 0, 0);
  hold(match, 'a', 1, { sprint: true });
  const a = who(match, 'a');
  assert.ok(near(a.z, SPRINT_SPEED, 0.4), `sprinted ${a.z}`);
  const view = match.view().players.find((p) => p.id === 'a')!;
  assert.equal(view.sprinting, true);
  assert.ok(near(view.sprint, 1 - 1 / SPRINT_LASTS, 0.03), `${view.sprint}`);
  // Backwards isn't a sprint.
  put(match, 'a', 0, 0);
  hold(match, 'a', 0.5, { sprint: true, move: [0, -1] });
  assert.ok(near(a.z, -WALK_SPEED / 2, 0.3), `${a.z}`);
  assert.equal(match.view().players.find((p) => p.id === 'a')!.sprinting, false);
});

test('firing and aiming stop a sprint, floating down keeps one from starting, and a jump keeps its speed', () => {
  const match = fight('a', 'b');
  const a = who(match, 'a');
  put(match, 'a', 0, 0);
  hold(match, 'a', 0.5, { sprint: true });
  assert.equal(a.sprint.on, true);
  hold(match, 'a', 0.2, { sprint: true, fire: true });
  assert.equal(a.sprint.on, false, 'firing stops it');
  hold(match, 'a', 0.2, { sprint: true });
  assert.equal(a.sprint.on, true, 'holding Shift, it carries on once you stop firing');
  hold(match, 'a', 0.2, { sprint: true, aiming: true });
  assert.equal(a.sprint.on, false, 'aiming stops it');
  // Floating down, it can't start.
  put(match, 'a', 0, 0);
  Object.assign(a, { y: 20, gliding: true });
  const bar = a.sprint.bar;
  hold(match, 'a', 0.5, { sprint: true });
  assert.equal(a.sprint.on, false);
  assert.ok(a.sprint.bar >= bar);
  // A jump mid-sprint keeps the sprint's speed in the air.
  put(match, 'a', 0, 0);
  a.sprint = newSprint();
  hold(match, 'a', 0.2, { sprint: true });
  match.jump('a');
  const from = a.z;
  hold(match, 'a', 0.4, { sprint: true });
  assert.ok(a.y > 0.5, 'in the air');
  assert.ok(near(a.z - from, SPRINT_SPEED * 0.4, 0.3), `${a.z - from}`);
});

test('sprinting can\'t start while dancing or washed along', () => {
  const match = fight('a', 'b');
  const a = who(match, 'a');
  put(match, 'a', 0, 0);
  match.dance('a', 1);
  // Standing still holding sprint while dancing: nothing happens and the dance goes on.
  hold(match, 'a', 0.3, { sprint: true, move: [0, 0] });
  assert.equal(a.dance, 1);
  assert.equal(a.sprint.on, false);
  a.dance = 0;
  a.washed = 1;
  hold(match, 'a', 0.3, { sprint: true });
  assert.equal(a.sprint.on, false);
  assert.equal(a.sprint.bar, 1);
});

test('your own browser sprints the same as the server, and agrees with it', () => {
  const match = fight('a', 'b');
  put(match, 'a', 0, 0);
  const view = match.view().players.find((p) => p.id === 'a')!;
  const arena = buildArena('city', 7);
  arena.boxes = [];
  arena.trees = [];
  arena.hills = [];
  arena.valleys = [];
  arena.pads = [];
  const self = new Self(arena, view);
  for (let i = 0; i < 40; i++) {
    const fast = self.sprintStep(true, false, [0, 1], 0, 0.05);
    self.step([0, fast ? SPRINT_PACE : 1], 0.05, i * 50, true);
    match.input('a', [0, 1], [0, 0], false, 0, 0, false, 0, true);
    match.tick();
  }
  const a = who(match, 'a');
  assert.ok(Math.abs(self.body.z - a.z) < 0.05, `${self.body.z} vs ${a.z}`);
  assert.ok(Math.abs(self.sprint.bar - a.sprint.bar) < 0.01);
  // When the server's bar is well off ours, ours is put right.
  self.correct({ ...match.view().players.find((p) => p.id === 'a')!, sprint: 0.1 }, 39 * 50);
  assert.ok(self.sprint.bar < 0.2, `${self.sprint.bar}`);
});

test('bots sprint back into the zone, and let go when the bar runs out', () => {
  const match = fight('bot', 'b');
  // With nothing about to drive instead.
  match.vehicles = [];
  const bot = new Bot('bot', () => 0.01);
  // Well into the fight, with the circle small and the bot far outside it.
  match.playTime = 250;
  const zone = match.zone();
  put(match, 'bot', zone.x + 120, zone.z);
  put(match, 'b', zone.x - 200, zone.z - 200);
  const me = who(match, 'bot');
  let sprinted = 0;
  let spentOnce = false;
  let againAfterSpent = false;
  for (let i = 0; i < 20 * 14; i++) {
    bot.think(match);
    match.tick();
    if (me.sprint.on) {
      sprinted += 0.05;
      if (spentOnce && !me.sprint.spent) againAfterSpent = true;
    }
    if (me.sprint.bar === 0) spentOnce = true;
    assert.ok(me.sprint.bar >= 0 && me.sprint.bar <= 1);
  }
  assert.ok(sprinted > SPRINT_LASTS * 0.9, `sprinted ${sprinted}`);
  assert.ok(spentOnce, 'it ran the bar out');
  assert.ok(againAfterSpent, 'it sprinted again once the bar refilled');
});

test('bots sprint away from an egg about to pop', () => {
  const match = fight('bot', 'b');
  const bot = new Bot('bot', () => 0.01);
  put(match, 'bot', 0, 0);
  put(match, 'b', 150, 150);
  const me = who(match, 'bot');
  match.eggs.push({ id: 99, x: 1, y: 0, z: 0, popAt: Infinity });
  let ran = false;
  for (let i = 0; i < 20; i++) {
    bot.think(match);
    match.tick();
    ran ||= me.sprint.on;
  }
  assert.ok(ran, 'it never sprinted');
  assert.ok(me.x < -3, `ran away to ${me.x}`);
});

test('clicking the left stick (L3) is a sprint press', () => {
  assert.deepEqual(newPresses(new Set(), new Set([BUTTON.l3])), ['sprint']);
  assert.deepEqual(newPresses(new Set([BUTTON.l3]), new Set([BUTTON.l3])), [], 'only once per click');
});
