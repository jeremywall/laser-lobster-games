import assert from 'node:assert/strict';
import { test } from 'node:test';
import { endOf, groundOf } from '../src/burrito.ts';
import type { Match, Person } from '../src/match.ts';
import { MEALS } from '../src/shared.ts';
import type { Meal } from '../src/shared.ts';
import { FALL_SECONDS, FLOOR_ROOM, FLOOR_SECONDS, FUMBLE_SECONDS, HAUNT_POINTS, PICKUP_SECONDS, RADIUS } from '../src/tuning.ts';
import { calm, ids, keepHolding, place, run, startedWith, until } from './help.ts';

/** A round of this food that's about to be dropped, with the left end bitten off, and everyone 5 apart. */
function dropping(count: number, meal: Meal = 'burrito'): { match: Match; people: Person[] } {
  const match = calm(startedWith(meal, count));
  Object.assign(match.tube, { left: -14, leftOpen: true });
  const warnAt = match.clock;
  const falls = warnAt + FUMBLE_SECONDS;
  const lands = falls + FALL_SECONDS;
  match.plan = { ...match.plan, drop: { warnAt, falls, lands, picked: lands + FLOOR_SECONDS, ends: lands + FLOOR_SECONDS + PICKUP_SECONDS } };
  const people = ids(count).map((id) => match.find(id)!);
  people.forEach((p, i) => place(p, -10 + i * 5, meal));
  return { match, people };
}
const lands = (match: Match) => until(match, () => match.tube.drop?.stage === 'floor');
const picked = (match: Match) => until(match, () => match.tube.drop === null || match.phase !== 'play');

test('after a warning it’s dropped, and half of whoever isn’t holding on spill out, nearest the ends first', () => {
  for (const meal of MEALS) {
    for (let count = 2; count <= 6; count++) {
      const { match, people } = dropping(count, meal);
      match.tick();
      assert.equal(match.view().drop!.stage, 'fumble');
      until(match, () => match.tube.drop?.stage === 'fall');
      people.forEach((p, i) => place(p, -10 + i * 5, meal));
      lands(match);
      const out = people.filter((p) => p.mode === 'floor');
      assert.equal(out.length, Math.ceil(count / 2), `${count} in a ${meal}`);
      assert.ok(people[0]!.mode === 'floor' && people[0]!.hangSide === -1);
      assert.ok(people.every((p) => p.mode === 'floor' || p.mode === 'in'));
    }
  }
});

test('holding on keeps you in', () => {
  const { match, people: [a, b] } = dropping(2);
  run(match, FUMBLE_SECONDS - 0.4);
  for (let i = 0; i < 40; i++) {
    match.steer('a', 0, 0, true, 0);
    match.steer('b', 0, 0, true, 0);
    match.tick();
  }
  assert.equal(match.tube.drop!.stage, 'floor');
  assert.deepEqual([a!.mode, b!.mode], ['in', 'in']);
});

test('there are five seconds, counted down, and anyone still on the floor then is out', () => {
  const { match, people: [a, b, c] } = dropping(3);
  lands(match);
  assert.ok(Math.abs(match.view().drop!.left - FLOOR_SECONDS) < 0.06);
  const seconds = new Set<number>();
  const from = match.clock;
  until(match, () => {
    const { drop } = match.view();
    if (drop?.stage === 'floor' && drop.left > 0) seconds.add(Math.ceil(drop.left));
    return a!.mode === 'ghost';
  });
  assert.ok(Math.abs(match.clock - from - FLOOR_SECONDS) < 0.11, `out after ${match.clock - from}`);
  assert.deepEqual([...seconds], [5, 4, 3, 2, 1]);
  assert.equal(match.tube.drop!.stage, 'pickup');
  assert.ok([b, c].some((p) => p!.mode === 'in'));
});

test('running back to the end and hopping gets you in, from either end, open or not', () => {
  for (const meal of MEALS) {
    for (const side of [-1, 1] as const) {
      const { match, people: [a, b] } = dropping(2, meal);
      lands(match);
      Object.assign(a!, { mode: 'floor', hangSide: side, x: endOf(match.tube, side) + side * 13, y: groundOf(meal) - RADIUS, vx: 0, vy: 0 });
      Object.assign(b!, { mode: 'in' });
      place(b!, 4, meal);
      // Too far away, it's only a hop.
      match.hop('a');
      match.tick();
      assert.equal(a!.mode, 'floor');
      const from = match.clock;
      until(match, () => {
        match.steer('a', -side, 0, false, 0);
        match.hop('a');
        return a!.mode !== 'floor';
      });
      assert.equal(a!.mode, 'in');
      assert.ok(match.clock - from < 3, `took ${match.clock - from}`);
      picked(match);
      assert.equal(a!.mode, 'in', `${meal} ${side}`);
      assert.ok(a!.x > match.tube.left && a!.x < match.tube.right);
    }
  }
});

test('someone inside can pull them in', () => {
  const { match, people: [a, b] } = dropping(2);
  lands(match);
  Object.assign(a!, { mode: 'floor', hangSide: -1, x: -17.5, y: groundOf('burrito') - RADIUS, vx: 0, vy: 0 });
  Object.assign(b!, { mode: 'in' });
  place(b!, -12);
  keepHolding(match, 'b', 0.05);
  assert.equal(a!.mode, 'in');
  assert.equal(a!.pulls, 1);
});

test('ghosts can nudge people away from the burrito and slow them down, and score for it', () => {
  const race = (haunt: (match: Match) => void): { match: Match; a: Person; at: number } => {
    const { match, people: [a, b, c] } = dropping(4);
    lands(match);
    Object.assign(a!, { mode: 'floor', hangSide: -1, x: -14 - 12, y: groundOf('burrito') - RADIUS, vx: 0, vy: 0 });
    for (const [p, x] of [[b, 0], [c, 8]] as const) {
      Object.assign(p!, { mode: 'in' });
      place(p!, x);
    }
    Object.assign(match.find('d')!, { mode: 'ghost', x: -20, y: 6, nudgeAt: 0, trickAt: 0 });
    haunt(match);
    match.steer('a', 1, 0, false, 0);
    run(match, 1);
    return { match, a: a!, at: a!.x };
  };
  const alone = race(() => {});
  const nudged = race((match) => { match.find('a')!.x = -26; match.nudge('d'); });
  const chilled = race((match) => match.trick('d'));
  assert.ok(nudged.at < alone.at - 2.5, `${nudged.at} against ${alone.at}`);
  assert.ok(chilled.at < alone.at - 2, `${chilled.at} against ${alone.at}`);
  // Nudged just before it's picked up, and left behind.
  const { match, a } = alone;
  match.steer('a', 0, 0, false, 0);
  until(match, () => match.tube.drop!.left < 0.5);
  const d = match.find('d')!;
  Object.assign(d, { x: a.x + 2, y: a.y });
  match.nudge('d');
  until(match, () => a.mode === 'ghost');
  assert.equal(d.haunted, HAUNT_POINTS);
});

test('nobody leaves the picture, or gets back in by running through the end', () => {
  const { match, people: [a] } = dropping(2);
  lands(match);
  until(match, () => {
    match.steer('a', match.tube.drop!.left > 2.5 ? -1 : 1, 0, false, 0);
    if (a!.mode === 'floor') assert.ok(a!.x <= -14 - RADIUS && a!.x >= -14 - FLOOR_ROOM + RADIUS - 0.01 && a!.y <= groundOf('burrito') - RADIUS + 0.01);
    return a!.mode !== 'floor';
  });
  assert.equal(a!.mode, 'ghost');
});

test('walking out of the open end while it’s down there puts you on the floor too', () => {
  const { match, people: [a, b] } = dropping(2);
  lands(match);
  Object.assign(a!, { mode: 'in' });
  Object.assign(b!, { mode: 'in' });
  place(a!, -12);
  place(b!, 5);
  const { spills } = a!;
  match.steer('a', -1, 0, false, 0);
  run(match, 0.6);
  assert.deepEqual([a!.mode, a!.spills], ['floor', spills + 1]);
});

test('if everybody else leaves while you’re on the floor, you’re put back', () => {
  const { match, people: [a] } = dropping(3);
  lands(match);
  assert.equal(a!.mode, 'floor');
  match.leave('b');
  match.leave('c');
  assert.equal(match.phase, 'done');
  match.tick();
  assert.equal(a!.mode, 'in');
  assert.equal(match.view().drop, null);
});
