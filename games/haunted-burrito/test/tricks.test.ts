import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ceilingAt } from '../src/burrito.ts';
import type { Match, Person } from '../src/match.ts';
import { FOODS, TRICKS } from '../src/shared.ts';
import type { Food } from '../src/shared.ts';
import {
  BURN_COST, BURN_LOOSE, CHILL_SECONDS, CHILL_TIRES, CHILL_WAIT, DECOYS, FIRST_TRICK_WAIT, GRIP_SECONDS, RADIUS, SLIME_SECONDS, TICK_MS, TRICK_SECONDS,
  TRICK_WAITS, TUG,
} from '../src/tuning.ts';
import { Match as Game } from '../src/match.ts';
import { begin, calm, eatNow, ids, keepHolding, place, run, seeded, started, untilPhase } from './help.ts';

const near = (a: number, b: number, by: number) => assert.ok(Math.abs(a - b) <= by, `${a} should be within ${by} of ${b}`);
const TICK = TICK_MS / 1000;

/** A quiet round with a at 0 as this ingredient, facing right, and b and c further along. */
function as(food: Food, b = 15, c = 20): { match: Match; a: Person; b: Person; c: Person } {
  const match = calm(started(3));
  const [pa, pb, pc] = match.players as [Person, Person, Person];
  match.players.forEach((p, i) => Object.assign(p, { food: i === 0 ? food : 'bean', face: 1 }));
  place(pa, 0);
  place(pb, b);
  place(pc, c);
  return { match, a: pa, b: pb, c: pc };
}
const grab = (match: Match, ...who: string[]) => { for (const id of who) match.steer(id, 0, 0, true, 0); };

// --- Starting, ending and waiting ---

for (const kind of TRICKS) {
  test(`the ${kind}’s trick starts, ends, and then has to wait`, () => {
    const { match, a } = as(kind);
    match.trick('a');
    assert.equal(a.doing, kind);
    assert.equal(a.tricks, 1);
    near(match.view().players[0]!.trickIn, TRICK_WAITS[kind], 0.01);
    match.trick('a');
    assert.equal(a.tricks, 1, 'not again so soon');
    run(match, TRICK_SECONDS[kind] + 0.1);
    assert.equal(a.doing, null);
    assert.equal(a.reel, null);
    run(match, TRICK_WAITS[kind] - TRICK_SECONDS[kind] - 0.25);
    match.trick('a');
    assert.equal(a.tricks, 1, 'still waiting');
    run(match, 0.2);
    match.trick('a');
    assert.equal(a.tricks, 2);
    assert.ok(TRICK_WAITS[kind] > TRICK_SECONDS[kind] + 3);
  });
}

test('tricks are only for ingredients inside the burrito, and not at the very start', () => {
  const match = new Game(ids(2), { random: seeded(3) });
  match.trick('a');
  untilPhase(match, 'ready');
  match.trick('a');
  untilPhase(match, 'play');
  match.trick('a');
  assert.equal(match.find('a')!.tricks, 0);
  run(match, FIRST_TRICK_WAIT);
  match.trick('a');
  assert.equal(match.find('a')!.tricks, 1);

  const out = as('bean');
  Object.assign(out.a, { mode: 'hang', dropAt: out.match.now + 2 });
  out.match.trick('a');
  assert.equal(out.a.tricks, 0);
});

// --- Each one ---

test('a bean rolls much faster than walking, even with nothing pressed, and lets go to do it', () => {
  const went = (roll: boolean) => {
    const { match, a } = as('bean', 22, -20);
    place(a, -10);
    if (roll) {
      grab(match, 'a');
      match.tick();
      assert.ok(a.stuck);
      match.trick('a');
    } else match.steer('a', 1, 0, false, 0);
    if (roll) keepHolding(match, 'a', 1);
    else run(match, 1);
    return a.x + 10;
  };
  assert.ok(went(true) > went(false) * 1.6, `${went(true)} and ${went(false)}`);
});

test('grabbing again stops a roll', () => {
  const { match, a } = as('bean');
  match.trick('a');
  run(match, 0.3);
  grab(match, 'a');
  match.tick();
  assert.equal(a.doing, null);
  assert.ok(a.stuck);
});

test('cheese that isn’t holding on swings itself far ahead', () => {
  const { match, a } = as('cheese', -15, 20);
  match.trick('a');
  assert.ok(match.view().players[0]!.reel);
  run(match, TRICK_SECONDS.cheese);
  assert.ok(a.x > 12, `swung to ${a.x}`);
  assert.equal(a.reel, null);
});

test('swinging cheese that holds the grab button ends up hanging on', () => {
  const { match, a } = as('cheese', -15, 24);
  match.trick('a');
  keepHolding(match, 'a', 0.7);
  assert.ok(a.stuck && a.y < ceilingAt(a.x) + RADIUS * 2, `at ${a.y}`);
});

test('cheese that’s holding on pulls someone far away to it, and keeps them', () => {
  const { match, a, b } = as('cheese', 13);
  grab(match, 'a');
  match.tick();
  match.trick('a');
  assert.equal(match.view().players[0]!.reels, 'b');
  keepHolding(match, 'a', 0.6);
  assert.ok(a.stuck && b.x < RADIUS * 2 + 2.5, `pulled to ${b.x}`);
  assert.equal(a.holds, b);
});

test('someone who’s holding on isn’t pulled away, but it tires them', () => {
  const { match, b } = as('cheese', 13);
  grab(match, 'a', 'b');
  match.tick();
  const { grip } = b;
  match.trick('a');
  near(b.grip, grip - TUG, 1e-6);
  grab(match, 'b');
  keepHolding(match, 'a', 0.5);
  assert.equal(b.x, 13);
});

test('an avocado leaves slime that others can’t hold on to, and it can', () => {
  const { match, a, b } = as('avocado', 6);
  grab(match, 'b');
  match.tick();
  assert.ok(b.stuck);
  place(a, 0.5);
  match.trick('a');
  match.steer('a', 1, 0, false, 0);
  place(b, 20);
  run(match, 1);
  const patches = match.view().slime;
  assert.ok(patches.length >= 3, `${patches.length} patches`);
  assert.ok(patches.every(([, owner]) => owner === 'a'));
  // It's gone under b's hands.
  const under = patches.find(([, , x]) => x > 0)![2];
  Object.assign(b, { stuck: true, grab: true, slipped: false, holds: null });
  place(b, under);
  place(a, under - 6);
  match.tick();
  assert.equal(b.stuck, false);
  assert.equal(b.slips, 1);
  match.steer('b', 0, 0, false, 0);
  match.tick();
  place(b, under);
  grab(match, 'b');
  match.tick();
  assert.equal(b.stuck, false, 'and can’t grab it again');
  place(b, 20);
  place(a, under);
  grab(match, 'a');
  match.tick();
  assert.ok(a.stuck, 'its own is fine');
  run(match, SLIME_SECONDS + TRICK_SECONDS.avocado);
  assert.equal(match.view().slime.length, 0);
});

test('people slide further on slime', () => {
  const slid = (slimy: boolean) => {
    const { match, b } = as('avocado', 0, 20);
    place(match.find('a')!, -20);
    if (slimy) match.slime = [-9, -6, -3, 0, 3].map((x, n) => ({ n, owner: 'a', x, until: Infinity }));
    match.plan = { ...match.plan, bites: [{ side: -1, from: -26, to: -20.8, warnAt: match.clock, at: 1000, tilt: -0.3, tiltIn: 0.8, rocks: 0, stays: 0.2, last: false }] };
    run(match, 1);
    return -b.x;
  };
  assert.ok(slid(true) > slid(false) * 1.3, `${slid(true)} and ${slid(false)}`);
});

test('a jalapeño makes everyone close by let go, and it costs half its grip', () => {
  const { match, a, b, c } = as('jalapeno', 7, 18);
  grab(match, 'a', 'b', 'c');
  match.tick();
  const { grip } = a;
  match.trick('a');
  assert.equal(b.stuck, false);
  assert.ok(a.stuck && c.stuck, 'not itself, or anyone far away');
  near(a.grip, grip - BURN_COST, 1e-6);
  match.steer('b', 0, 0, false, 0);
  match.tick();
  grab(match, 'b');
  run(match, BURN_LOOSE - 0.2);
  assert.equal(b.stuck, false, 'too hot to grab again');
  grab(match, 'b');
  run(match, 1);
  assert.ok(b.stuck);
});

test('a jalapeño with less than half a grip loses hold too', () => {
  const { match, a } = as('jalapeno');
  a.grip = 0.4;
  grab(match, 'a');
  match.tick();
  match.trick('a');
  match.tick();
  assert.equal(a.stuck, false);
  assert.equal(a.slips, 1);
});

test('a tomato squirts whoever’s in front away, and pushes itself back', () => {
  const { match, a, b, c } = as('tomato', 6, -6);
  match.trick('a');
  assert.ok(b.vx > 10 && a.vx < 0);
  assert.equal(c.vx, 0, 'not anyone behind');
  run(match, 0.5);
  assert.ok(b.x > 9, `squirted to ${b.x}`);

  const held = as('tomato', 6);
  grab(held.match, 'b');
  held.match.tick();
  held.match.trick('a');
  assert.equal(held.b.vx, 0);
  assert.ok(held.b.stuck && held.b.grip < 1 - TUG + 0.01, 'holding on works, but it’s tiring');
});

test('rice gets away from whoever’s holding it, among decoys that look like it', () => {
  const { match, a, b } = as('rice', -5);
  grab(match, 'b');
  match.tick();
  assert.equal(b.holds, a);
  match.trick('a');
  assert.equal(b.holds, null);
  assert.equal(match.view().decoys.length, DECOYS);
  assert.ok(match.view().decoys.every(([, owner]) => owner === 'a'));
  run(match, TRICK_SECONDS.rice + 0.1);
  assert.equal(match.decoys.length, 0);
});

test('grabbing or nudging a decoy only pops it', () => {
  const { match, a, b } = as('rice', -20);
  match.trick('a');
  match.decoys.length = 1;
  Object.assign(match.decoys[0]!, { x: 10, y: b.y, turnsAt: Infinity });
  place(a, -10);
  place(b, 5.5);
  grab(match, 'b');
  match.tick();
  assert.equal(b.holds, null);
  assert.equal(match.decoys.length, 0);

  const haunted = as('rice', -20);
  eatNow(haunted.match, 'b');
  run(haunted.match, 1);
  haunted.match.trick('a');
  haunted.match.decoys.length = 1;
  Object.assign(haunted.match.decoys[0]!, { x: 12, y: 0 });
  place(haunted.a, -10);
  Object.assign(haunted.b, { x: 10, y: 0 });
  haunted.match.nudge('b');
  assert.equal(haunted.match.decoys.length, 0);
  assert.equal(haunted.a.nudged, 0);
  assert.ok(haunted.b.nudgeAt > haunted.match.now, 'and it’s used up');
});

test('decoys go when a bite takes them, or when their rice is eaten', () => {
  const { match } = as('rice');
  match.trick('a');
  eatNow(match, 'a');
  assert.equal(match.decoys.length, 0);
  assert.equal(match.find('b')!.outlasted, 0);
});

test('a lettuce rises and comes down slowly, hardly sliding when it’s tipped', () => {
  const { match, a, b } = as('lettuce', -8, 20);
  match.plan = { ...match.plan, bites: [{ side: -1, from: -26, to: -20.8, warnAt: match.clock, at: 1000, tilt: -0.4, tiltIn: 0.8, rocks: 0, stays: 0.2, last: false }] };
  const ground = a.y;
  match.trick('a');
  run(match, 1);
  assert.ok(a.y < ground - 3, `up at ${a.y}`);
  assert.equal(a.doing, 'lettuce');
  run(match, 0.7);
  assert.ok(Math.abs(a.x) < Math.abs(b.x + 8) * 0.6, `slid ${a.x}, not ${b.x + 8}`);
  run(match, 3);
  assert.equal(a.doing, null);
});

test('a raisin has another ingredient’s trick, a new one each round, and nobody’s told which until it’s used', () => {
  const match = new Game(ids(2), { rounds: 5, random: seeded(8) });
  let before = null;
  for (let round = 1; round <= 5; round++) {
    match.pick('a', 'raisin');
    begin(match);
    calm(match);
    const a = match.find('a')!;
    assert.equal(a.food, 'raisin');
    assert.equal(match.view().players[0]!.trick, null);
    assert.ok(!JSON.stringify(match.view()).includes('mystery'));
    place(a, 0);
    match.trick('a');
    const { trick, doing } = match.view().players[0]!;
    assert.ok(trick && trick === doing && TRICKS.includes(trick));
    assert.notEqual(trick, before);
    before = trick;
    eatNow(match, 'b');
    if (round < 5) untilPhase(match, 'pick');
  }
  assert.equal(FOODS.length, TRICKS.length + 1);
});

// --- The ghosts' chill ---

/** b is a ghost beside a, who's alone at 0 but for c. */
function chilling() {
  const { match, a, b } = as('bean');
  eatNow(match, 'b');
  run(match, 1.1);
  place(a, 0);
  Object.assign(b, { x: -4, y: a.y, vx: 0, vy: 0 });
  return { match, a, b };
}

test('a chill makes someone’s grip tire faster for a few seconds, and then the ghost waits', () => {
  const { match, a, b } = chilling();
  match.trick('b');
  assert.equal(a.chills, 1);
  assert.equal(b.tricks, 0, 'it isn’t an ingredient’s trick');
  near(match.view().players[0]!.chill, CHILL_SECONDS, 0.01);
  keepHolding(match, 'a', 1);
  near(a.grip, 1 - CHILL_TIRES / GRIP_SECONDS, 0.03);
  assert.ok(a.stuck, 'they still hold on');
  match.trick('b');
  assert.equal(a.chills, 1, 'too soon');
  a.grip = 1;
  run(match, CHILL_SECONDS - 1);
  assert.equal(match.view().players[0]!.chill, 0);
  match.steer('a', 0, 0, false, 0);
  match.tick();
  a.grip = 1;
  keepHolding(match, 'a', 1);
  near(a.grip, 1 - 1 / GRIP_SECONDS, 0.03);
  run(match, CHILL_WAIT - CHILL_SECONDS - 1);
  Object.assign(b, { x: a.x - 4, y: a.y });
  match.trick('b');
  assert.equal(a.chills, 2);
});

test('a chill counts as helping with a knockout, but not as one of two nudges', () => {
  const { match, b } = chilling();
  match.trick('b');
  run(match, 2.8);
  eatNow(match, 'a');
  assert.equal(b.haunted, 1);

  const late = chilling();
  late.match.trick('b');
  run(late.match, 3.2);
  eatNow(late.match, 'a');
  assert.equal(late.b.haunted, 0);

  const match4 = calm(started(4));
  const [x, y, z, w] = match4.players as [Person, Person, Person, Person];
  eatNow(match4, y.id, z.id);
  run(match4, 1.1);
  place(x, 0);
  place(w, 20);
  for (const g of [y, z]) Object.assign(g, { x: -4, y: x.y });
  keepHolding(match4, 'a', 0.2);
  match4.trick('b');
  match4.nudge('c');
  assert.ok(x.stuck);
});

test('with nobody close by, a chill isn’t used up, and it doesn’t touch anyone hanging', () => {
  const { match, a, b } = chilling();
  b.x = -20;
  match.trick('b');
  assert.ok(b.trickAt <= match.now);
  b.x = -4;
  Object.assign(a, { mode: 'hang', dropAt: match.now + 2 });
  match.trick('b');
  assert.equal(a.chills, 0);
  assert.ok(TICK > 0);
});
