import assert from 'node:assert/strict';
import { test } from 'node:test';
import { floorAt } from '../src/burrito.ts';
import { Match } from '../src/match.ts';
import type { Person } from '../src/match.ts';
import { FOODS } from '../src/shared.ts';
import {
  GRIP_BACK_SECONDS, GRIP_SECONDS, HALF_LENGTH, HANG_SECONDS, NUDGE_WAIT, PICK_SECONDS, RADIUS, READY_SECONDS, SKY, TICK_MS,
} from '../src/tuning.ts';
import { begin, calm, eatNow, ids, keepHolding, place, run, seeded, started, until, untilPhase } from './help.ts';

const near = (a: number, b: number, by: number) => assert.ok(Math.abs(a - b) <= by, `${a} should be within ${by} of ${b}`);
const at = (match: Match, id: string) => match.find(id)!;
const TICK = TICK_MS / 1000;

// --- Before a round ---

test('everyone picks an ingredient before each round, and two can pick the same one', () => {
  const match = new Match(ids(3), { random: seeded(1) });
  assert.equal(match.phase, 'pick');
  assert.equal(new Set(match.players.map((p) => p.food)).size, 3, 'they start off different');
  for (const id of ids(3)) match.pick(id, 'cheese');
  assert.deepEqual(match.players.map((p) => p.food), ['cheese', 'cheese', 'cheese']);
  run(match, PICK_SECONDS - 0.1);
  assert.equal(match.phase, 'pick');
  run(match, 0.15);
  assert.equal(match.phase, 'ready');
  match.pick('a', 'bean');
  assert.equal(at(match, 'a').food, 'cheese', 'too late');
  run(match, READY_SECONDS + 0.05);
  assert.equal(match.phase, 'play');
});

test('the round starts early once everybody’s ready', () => {
  const match = new Match(ids(2));
  match.setReady('a');
  run(match, 2);
  assert.equal(match.phase, 'pick');
  match.setReady('b');
  run(match, 1.1);
  assert.equal(match.phase, 'ready');
});

test('everyone starts inside, on the floor and with room, for 2 to 8 players', () => {
  for (let n = 2; n <= 8; n++) {
    const { players } = new Match(ids(n), { random: seeded(n) });
    const xs = players.map((p) => p.x).sort((a, b) => a - b);
    xs.forEach((x, i) => assert.ok(Math.abs(x) <= HALF_LENGTH - RADIUS - 1 && (i === 0 || x - xs[i - 1]! > RADIUS * 2)));
    for (const p of players) near(p.y, floorAt(p.x) - RADIUS, 0.01);
    assert.ok(players.every((p) => FOODS.includes(p.food)));
  }
});

// --- Moving ---

test('people walk, hop and come down again', () => {
  const match = calm(started(2));
  place(at(match, 'a'), -10);
  place(at(match, 'b'), 15);
  match.steer('a', 1, 0, false, 1);
  run(match, 1);
  const x = at(match, 'a').x;
  assert.ok(x > 0 && x < 5, `walked to ${x}`);
  match.steer('a', 0, 0, false, 2);
  run(match, 1);
  const ground = at(match, 'a').y;
  match.hop('a');
  let top = 0;
  for (let i = 0; i < 30; i++) {
    match.tick();
    top = Math.max(top, ground - at(match, 'a').y);
  }
  assert.ok(top > RADIUS * 2 && top < 9, `hopped ${top}`);
  near(at(match, 'a').y, ground, 0.3);
  assert.equal(at(match, 'a').hops, 1);
});

test('running into someone bumps them along, and nobody ends up inside anybody', () => {
  const match = calm(started(2));
  place(at(match, 'a'), -6);
  place(at(match, 'b'), 0);
  match.steer('a', 1, 0, false, 1);
  run(match, 0.8);
  assert.ok(at(match, 'b').x > 3, `bumped to ${at(match, 'b').x}`);
  assert.ok(at(match, 'b').x - at(match, 'a').x > RADIUS * 1.8);
});

test('tilting makes people slide toward the mouth, more the further it tips', () => {
  const slid = (i: number) => {
    const match = started(2);
    const bite = match.plan.bites[i]!;
    match.bites = i;
    match.clock = bite.warnAt;
    place(at(match, 'a'), 0);
    place(at(match, 'b'), 20);
    run(match, 1.8);
    return at(match, 'a').x;
  };
  assert.ok(slid(0) < -2, `the first tilt: ${slid(0)}`);
  assert.ok(slid(4) < slid(0) * 1.4, `the fifth tilt: ${slid(4)}`);
  assert.ok(slid(8) > 6, 'and the other way once it’s turned around');
});

test('at the steepest tilt you can still walk away from the mouth, slowly', () => {
  const match = started(2);
  match.plan.bites[0]!.tilt = -Math.max(...match.plan.bites.map((b) => Math.abs(b.tilt)));
  match.clock = match.plan.bites[0]!.warnAt;
  place(at(match, 'a'), -5);
  place(at(match, 'b'), 20);
  run(match, 1);
  const from = at(match, 'a').x;
  match.steer('a', 1, 0, false, 1);
  run(match, 1);
  const gained = at(match, 'a').x - from;
  assert.ok(gained > 1 && gained < 9, `gained ${gained}`);
});

// --- Holding on ---

test('gripping stops the slide until the grip runs out, and takes as long to come back', () => {
  const match = started(2);
  const steep = { ...match.plan.bites[0]!, tilt: -0.45, warnAt: 0, at: 1000 };
  match.plan = { first: -1, bites: [steep], troubles: [], drop: null, turns: [] };
  match.clock = 1;
  const a = at(match, 'a');
  place(a, 10);
  place(at(match, 'b'), 20);
  keepHolding(match, 'b', 0.05);
  a.x = 10;
  a.vx = 0;
  keepHolding(match, 'a', GRIP_SECONDS - 0.1);
  near(a.x, 10, 0.6);
  assert.ok(a.stuck && a.grip > 0 && a.grip < 0.05);
  keepHolding(match, 'a', 1);
  assert.equal(a.stuck, false);
  assert.equal(a.slips, 1);
  assert.ok(a.x < 8, `slid to ${a.x}`);
  // Keeping the button down doesn't catch hold again.
  match.steer('a', 0, 0, false, 0);
  match.tick();
  const from = a.grip;
  run(match, 2);
  near(a.grip - from, 2 / GRIP_BACK_SECONDS, 0.03);
  match.steer('a', 0, 0, true, 0);
  match.tick();
  assert.ok(a.stuck);
});

test('someone hopping can hang from the ceiling', () => {
  const match = calm(started(2));
  place(at(match, 'a'), 0);
  place(at(match, 'b'), 15);
  match.hop('a');
  run(match, 0.5);
  match.steer('a', 0, 0, true, 0);
  run(match, 1);
  assert.ok(at(match, 'a').stuck);
  assert.ok(at(match, 'a').y < 0, `hanging at ${at(match, 'a').y}`);
});

/** a holds the tortilla at -3 with b in front, held too. */
function holding(): { match: Match; a: Person; b: Person } {
  const match = calm(started(3));
  const [a, b, c] = match.players as [Person, Person, Person];
  place(a, -3);
  place(b, 2.2);
  place(c, 20);
  a.face = 1;
  b.face = 1;
  match.steer('a', 0, 0, true, 0);
  match.tick();
  return { match, a, b };
}

test('grabbing with someone in front holds them too, and they can’t walk off', () => {
  const { match, a, b } = holding();
  assert.equal(a.holds, b);
  assert.ok(a.stuck);
  match.steer('b', 1, 0, false, 0);
  keepHolding(match, 'a', 1);
  assert.ok(b.x < 5, `held at ${b.x}`);
  assert.equal(a.x, -3);
  match.steer('a', 0, 0, false, 0);
  match.steer('b', 1, 0, false, 0);
  run(match, 0.5);
  assert.ok(b.x > 5, 'let go');
});

test('you don’t grab someone behind you, or too far away', () => {
  const match = calm(started(2));
  const [a, b] = match.players as [Person, Person];
  place(a, 0);
  place(b, 5.5);
  a.face = -1;
  match.steer('a', 0, 0, true, 0);
  match.tick();
  assert.equal(a.holds, null);
  match.steer('a', 0, 0, false, 0);
  match.tick();
  a.face = 1;
  place(b, RADIUS * 2 + 3);
  match.steer('a', 0, 0, true, 0);
  match.tick();
  assert.equal(a.holds, null);
  assert.ok(a.stuck);
});

test('wiggling left and right shakes them off, and they can’t grab you straight back', () => {
  const { match, a, b } = holding();
  for (const way of [-1, 1, -1]) {
    match.steer('b', way, 0, false, 0);
    keepHolding(match, 'a', 0.15);
    assert.equal(a.holds, b, 'not yet');
  }
  match.steer('b', 1, 0, false, 0);
  match.tick();
  assert.equal(a.holds, null);
  assert.ok(a.stuck, 'still holding the tortilla');
  assert.equal(b.shakes, 1);
  match.steer('a', 0, 0, false, 0);
  match.steer('b', 0, 0, false, 0);
  match.tick();
  place(b, 2.2);
  match.steer('a', 0, 0, true, 0);
  match.tick();
  assert.equal(a.holds, null);
});

test('wiggling slowly doesn’t shake anyone off', () => {
  const { match, a, b } = holding();
  for (const way of [-1, 1, -1, 1]) {
    match.steer('b', way, 0, false, 0);
    keepHolding(match, 'a', 0.6);
  }
  assert.equal(a.holds, b);
});

// --- Falling out ---

test('sliding out of an open end leaves you hanging for 2 seconds, and then you’re eaten', () => {
  const match = calm(started(3), 'left');
  const a = at(match, 'a');
  place(at(match, 'b'), 5);
  place(at(match, 'c'), 15);
  place(a, -13);
  match.steer('a', -1, 0, false, 0);
  until(match, () => a.mode === 'hang');
  match.steer('a', 0, 0, false, 0);
  near(match.view().players[0]!.hang, HANG_SECONDS, 0.06);
  assert.ok(a.x < match.tube.left && a.y > floorAt(match.tube.left));
  run(match, HANG_SECONDS - 0.1);
  assert.equal(a.mode, 'hang');
  run(match, 0.15);
  assert.equal(a.mode, 'ghost');
  assert.equal(match.phase, 'play');
});

test('you can’t fall out of an end that’s still closed', () => {
  const match = calm(started(2));
  place(at(match, 'a'), -20);
  place(at(match, 'b'), 10);
  for (let i = 0; i < 10; i++) {
    match.steer('a', -1, 0, false, 0);
    match.hop('a');
    run(match, 0.5);
  }
  assert.equal(at(match, 'a').mode, 'in');
  assert.ok(at(match, 'a').x > -HALF_LENGTH);
});

/** b is hanging from the open left end, and a is just inside. */
function hanging() {
  const match = calm(started(3), 'left');
  const [a, b, c] = match.players as [Person, Person, Person];
  place(a, -10);
  place(c, 15);
  place(b, -15.9);
  match.tick();
  assert.equal(b.mode, 'hang');
  return { match, a, b };
}

test('hopping climbs back in', () => {
  const { match, b } = hanging();
  run(match, 1);
  match.hop('b');
  run(match, 1);
  assert.equal(b.mode, 'in');
  assert.ok(b.x > match.tube.left, `at ${b.x}`);
  run(match, 2);
  assert.equal(b.mode, 'in');
});

test('someone who grabs you pulls you in', () => {
  const { match, b } = hanging();
  run(match, 1);
  match.steer('a', 0, 0, true, 0);
  match.tick();
  assert.equal(b.mode, 'in');
  assert.equal(b.pulls, 1);
  match.steer('a', 0, 0, false, 0);
  run(match, 2.5);
  assert.equal(b.mode, 'in');
});

test('grabbing far from the end doesn’t pull anyone in', () => {
  const { match, a, b } = hanging();
  place(a, 0);
  match.steer('a', 0, 0, true, 0);
  match.tick();
  assert.equal(b.mode, 'hang');
});

test('a bite takes anyone hanging from that end, but not from the other', () => {
  for (const [side, mode] of [[-1, 'ghost'], [1, 'hang']] as const) {
    const match = started(4);
    place(at(match, 'b'), 0);
    place(at(match, 'c'), 6);
    place(at(match, 'd'), 12);
    match.clock = match.plan.bites[0]!.at - 0.05;
    Object.assign(at(match, 'a'), { mode: 'hang', hangSide: side, dropAt: match.now + 1 });
    match.tick();
    assert.equal(at(match, 'a').mode, mode);
  }
});

// --- Ghosts ---

/** a is standing at 0, and everyone else is a ghost at her left but the last, who's far away. */
function haunted(ghosts: number) {
  const match = calm(started(ghosts + 2));
  const last = match.players.at(-1)!;
  for (let i = 1; i <= ghosts; i++) eatNow(match, match.players[i]!.id);
  run(match, 1.1);
  const a = at(match, 'a');
  place(a, 0);
  place(last, 20);
  for (const g of match.players.slice(1, -1)) Object.assign(g, { x: -4, y: a.y, vx: 0, vy: 0 });
  return { match, a };
}

test('ghosts float in any direction, inside or out, and through everything', () => {
  const { match } = haunted(1);
  const b = at(match, 'b');
  match.steer('b', 0, -1, false, 0);
  run(match, 1);
  assert.ok(b.y < -9, `floated up to ${b.y}`);
  match.steer('b', 0.7, 0.7, false, 0);
  run(match, 1);
  assert.ok(b.x > 3 && b.y > -5);
});

test('a nudge pushes someone away from the ghost, and then the ghost waits 3 seconds', () => {
  const { match, a } = haunted(1);
  match.nudge('b');
  assert.equal(a.nudged, 1);
  run(match, 0.5);
  assert.ok(a.x > 2.5, `nudged to ${a.x}`);
  match.nudge('b');
  assert.equal(a.nudged, 1, 'too soon');
  run(match, NUDGE_WAIT - 0.6);
  Object.assign(at(match, 'b'), { x: a.x - 3, y: a.y });
  match.nudge('b');
  assert.equal(a.nudged, 1, 'still too soon');
  run(match, 0.15);
  match.nudge('b');
  assert.equal(a.nudged, 2);
});

test('with nobody close by, a nudge isn’t used up', () => {
  const { match, a } = haunted(1);
  at(match, 'b').x = -20;
  match.nudge('b');
  assert.equal(at(match, 'b').nudgeAt <= match.now, true);
  at(match, 'b').x = -4;
  match.nudge('b');
  assert.equal(a.nudged, 1);
});

test('one ghost can’t move someone who’s gripping, but two close together can', () => {
  const { match, a } = haunted(2);
  keepHolding(match, 'a', 0.2);
  const from = a.x;
  match.nudge('b');
  keepHolding(match, 'a', 0.5);
  assert.equal(a.nudged, 1);
  assert.equal(a.x, from);
  assert.ok(a.stuck);
  match.nudge('c');
  assert.equal(a.stuck, false);
  keepHolding(match, 'a', 0.5);
  assert.ok(a.x > from + 2.5, `knocked loose to ${a.x}`);
  assert.equal(a.slips, 1);
});

test('two nudges too far apart don’t move someone who’s gripping', () => {
  const { match, a } = haunted(2);
  keepHolding(match, 'a', 0.2);
  match.nudge('b');
  keepHolding(match, 'a', 1.2);
  match.nudge('c');
  assert.equal(a.nudged, 2);
  assert.ok(a.stuck);
});

test('the living can’t nudge', () => {
  const match = calm(started(2));
  place(at(match, 'a'), 0);
  place(at(match, 'b'), 5);
  match.nudge('a');
  assert.equal(at(match, 'b').nudged, 0);
});

// --- Points ---

const scores = (match: Match) => Object.fromEntries(match.players.map((p) => [p.id, p.score]));

test('a point for each player eaten before you, and 2 more for being last', () => {
  const match = calm(started(4));
  eatNow(match, 'c');
  eatNow(match, 'a');
  assert.equal(match.phase, 'play');
  eatNow(match, 'd');
  assert.equal(match.phase, 'scores');
  assert.deepEqual(scores(match), { a: 1, b: 5, c: 0, d: 2 });
  assert.deepEqual([at(match, 'b').outlasted, at(match, 'b').last], [3, 2]);
});

test('people eaten together don’t outlast each other, and the last ones eaten together share being last', () => {
  const match = calm(started(5));
  eatNow(match, 'a', 'b');
  assert.deepEqual(scores(match), { a: 0, b: 0, c: 0, d: 0, e: 0 });
  eatNow(match, 'c', 'd', 'e');
  assert.equal(match.phase, 'scores');
  assert.deepEqual(scores(match), { a: 0, b: 0, c: 4, d: 4, e: 4 });
});

test('the last bite takes everyone together', () => {
  const match = started(3);
  match.bites = match.plan.bites.length - 1;
  const last = match.plan.bites.at(-1)!;
  Object.assign(match.tube, { left: last.from, right: last.to, leftOpen: true, rightOpen: true });
  match.clock = last.at - 0.05;
  match.players.forEach((p) => place(p, (last.from + last.to) / 2));
  Object.assign(at(match, 'c'), { mode: 'hang', hangSide: -last.side, dropAt: match.now + 1 });
  match.tick();
  assert.deepEqual(scores(match), { a: 2, b: 2, c: 2 });
});

test('ghosts get a point for each player they nudged in the 3 seconds before they were eaten', () => {
  const { match, a } = haunted(3);
  const before = scores(match);
  match.nudge('b');
  run(match, 0.5);
  Object.assign(at(match, 'c'), { x: a.x - 3, y: a.y });
  match.nudge('c');
  run(match, 2);
  eatNow(match, 'a');
  const after = scores(match);
  assert.equal(after.b! - before.b!, 1);
  assert.equal(after.c! - before.c!, 1);
  assert.equal(after.d! - before.d!, 0, 'didn’t nudge');
  assert.equal(at(match, 'b').haunted, 1);
});

test('a nudge longer ago than that doesn’t count, and nudging twice counts once', () => {
  const { match, a } = haunted(2);
  match.nudge('b');
  run(match, 3.2);
  eatNow(match, 'a');
  assert.equal(at(match, 'b').haunted, 0);

  const again = haunted(1);
  again.match.nudge('b');
  run(again.match, 2.9);
  Object.assign(at(again.match, 'b'), { x: again.a.x - 3, y: again.a.y, nudgeAt: 0 });
  again.match.nudge('b');
  assert.equal(again.a.nudged, 2);
  eatNow(again.match, 'a');
  assert.equal(at(again.match, 'b').haunted, 1);
  assert.ok(a);
});

test('scores show between rounds, and add up over 3 or 5 of them to a winner', () => {
  for (const rounds of [3, 5]) {
    const match = started(3, rounds);
    for (let round = 1; round <= rounds; round++) {
      begin(match);
      calm(match);
      assert.equal(match.round, round);
      assert.ok(match.players.every((p) => p.mode === 'in' && p.outlasted === 0 && p.last === 0));
      eatNow(match, 'c');
      eatNow(match, 'b');
      assert.equal(match.phase, round === rounds ? 'done' : 'scores');
    }
    assert.deepEqual(scores(match), { a: 4 * rounds, b: rounds, c: 0 });
    assert.deepEqual(match.winnerIds(), ['a']);
    until(match, () => match.finished);
  }
});

test('a tie is a shared win', () => {
  const match = calm(started(3));
  at(match, 'a').score = 7;
  at(match, 'b').score = 7;
  at(match, 'c').score = 2;
  assert.deepEqual(match.winnerIds(), ['a', 'b']);
});

// --- It always ends ---

test('a round ends within 90 seconds for 2 to 8 players, even if nobody moves', () => {
  for (let n = 2; n <= 8; n++) {
    for (let seed = 0; seed < 4; seed++) {
      const match = new Match(ids(n), { random: seeded(seed) });
      untilPhase(match, 'play');
      const from = match.now;
      until(match, () => match.phase !== 'play');
      assert.ok(match.now - from < 90, `${n} players took ${match.now - from}`);
      assert.ok(match.players.some((p) => p.last > 0));
    }
  }
});

test('it holds together with everyone mashing everything, all game long', () => {
  let shared = 0;
  let spilled = 0;
  const lengths: number[] = [];
  const eaten = new Set<string>();
  for (let n = 2; n <= 8; n++) {
    for (let seed = 0; seed < 6; seed++) {
      const random = seeded(seed * 31 + n);
      const match = new Match(ids(n), { random });
      let from = 0;
      let before = match.phase;
      for (let i = 0; !match.finished; i++) {
        assert.ok(i < 20 * 400, 'the game ends');
        for (const p of match.players) {
          if (random() < 0.15) match.steer(p.id, random() * 2 - 1, random() * 2 - 1, random() < 0.4, i);
          if (random() < 0.05) match.hop(p.id);
          if (random() < 0.2) match.nudge(p.id);
          if (random() < 0.05) match.trick(p.id);
        }
        match.tick();
        if (match.phase === 'play' && before !== 'play') from = match.now;
        if (match.phase !== 'play' && before === 'play') {
          lengths.push(match.now - from);
          eaten.add(`${match.tube.meal} ${n}`);
          const last = match.players.filter((p) => p.last > 0);
          assert.ok(last.length > 0);
          if (last.length > 1) shared += 1;
          // Everybody was either eaten before someone, or was last.
          const living = match.living.length;
          assert.ok(living <= 1);
        }
        before = match.phase;
        for (const p of match.players) {
          assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
          if (p.mode === 'in') assert.ok(p.y < floorAt(p.x, match.tube.meal) + 0.5 && p.y > (match.tube.meal === 'taco' ? -SKY : -9), `${p.id} at ${p.x}, ${p.y}`);
          assert.ok(p.grip >= 0 && p.grip <= 1);
        }
      }
      assert.ok(match.winnerIds().length > 0);
      spilled += match.players.reduce((sum, p) => sum + p.spills, 0);
    }
  }
  assert.ok(spilled > 20, `${spilled} spilled`);
  assert.equal(eaten.size, 3 * 7, 'every food, with 2 to 8 players');
  assert.ok(Math.max(...lengths) < 90);
  assert.ok(shared < lengths.length / 2, `${shared} of ${lengths.length} rounds had a shared last place`);
});

// --- Leaving ---

test('leaving while alive isn’t being eaten: nobody scores for it, and the rest play on', () => {
  const match = calm(started(4));
  eatNow(match, 'd');
  at(match, 'b').holds = at(match, 'a');
  match.leave('a');
  assert.equal(at(match, 'b').holds, null);
  assert.equal(match.phase, 'play');
  match.leave('b');
  assert.equal(match.phase, 'scores', 'c’s the last one left');
  assert.deepEqual(scores(match), { c: 3, d: 0 });
});

test('a ghost can leave without upsetting anything, and still counts as eaten', () => {
  const { match, a } = haunted(2);
  match.nudge('b');
  match.leave('b');
  assert.equal(match.phase, 'play');
  run(match, 0.5);
  eatNow(match, 'a');
  assert.equal(match.phase, 'scores');
  assert.equal(a.outlasted, 2);
});

test('the game ends when only one player’s left, and they win', () => {
  for (const phase of ['pick', 'ready', 'play', 'scores'] as const) {
    const match = calm(new Match(ids(2)));
    if (phase === 'scores') {
      untilPhase(match, 'play');
      eatNow(match, 'b');
    } else untilPhase(match, phase);
    match.leave('a');
    assert.equal(match.phase, 'done');
    assert.deepEqual(match.winnerIds(), ['b']);
    until(match, () => match.finished);
  }
  const empty = new Match(ids(2));
  empty.leave('a');
  empty.leave('b');
  assert.ok(empty.finished);
});

test('someone whose browser goes quiet stops, and lets go', () => {
  const match = calm(started(2));
  place(at(match, 'a'), 0);
  place(at(match, 'b'), 15);
  match.steer('a', 1, 0, true, 0);
  run(match, 1.4);
  assert.ok(at(match, 'a').stuck);
  run(match, 0.3);
  assert.ok(!at(match, 'a').stuck && at(match, 'a').push[0] === 0);
  assert.ok(TICK > 0);
});
