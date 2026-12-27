import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOOSTS, boxesIn, openBox, placeBoxes, roomForBoxes, takes } from '../src/boxes.ts';
import type { BoostKind, BoxGroup } from '../src/boxes.ts';
import { COURSES } from '../src/courses.ts';
import { autoDrive } from '../src/driver.ts';
import { fromSlab, fromSpot, groundFor, inPond, LAST_AGE, noHistory, youngSpots } from '../src/history.ts';
import type { Ground } from '../src/history.ts';
import type { Match } from '../src/match.ts';
import { HURTS, newBody, stepMower } from '../src/physics.ts';
import {
  BOOST_SPEED, BOX_BOOST, BOX_GAP, BOX_GROUPS, BOX_ODDS, BOX_REACH, BOX_RUNWAY, BOX_SECONDS, BOX_SIDE, BOX_SPREAD, EDGE, HALF_WIDTH, HOVER_SECONDS, MOWER_RADIUS, ROCKET_SPEED, STRIP_BOOST, TOP_SPEED,
} from '../src/tuning.ts';
import { course, dice, DT, put, racing, run } from './help.ts';

const { track } = course;
/** A straight with nothing on it. */
const HERE = 230;
const near = (a: number, b: number, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const straight = (match: Match) => () => { for (const m of match.mowers) match.steer(m.id, 0, 1, false, 1); };

/** Every track in every age, after lots of different histories. */
function grounds(each = 12): Ground[] {
  const random = dice(77);
  return COURSES.flatMap((c) => Array.from({ length: LAST_AGE + 1 }, (_, age) => Array.from({ length: each }, (_, n) => {
    const history = noHistory(c);
    c.spots.forEach((spot, i) => { if (spot.age < age && (n === 0 ? false : n === 1 ? true : random() < 0.5)) history[i] = 'x'; });
    return groundFor(c, age, history);
  })).flat());
}

/** A match with one group in front of `a`, who's about to drive into the middle one, and this in it. */
function ahead(prize: BoostKind, more: Partial<Record<'speed' | 'boost' | 'rocket' | 'hurt' | 'how' | 'hover', number>> = {}) {
  // The dice that give each prize to the front half: the rarest are at the low end.
  const roll = { rocket: 0.01, mega: 0.1, turbo: 0.3, putt: 0.9 }[prize];
  const match = racing(['a'], 1, Array(12).fill('x'));
  Object.assign(match, { random: () => roll });
  match.putBoxes([[HERE, 0]]);
  const a = put(match, 'a', HERE - 4, 0, TOP_SPEED);
  Object.assign(a, more);
  return { match, a };
}

test('what’s inside comes up about as often as it should, and the back half has better luck', () => {
  assert.deepEqual(BOX_ODDS.front, { putt: 0.45, turbo: 0.35, mega: 0.15, rocket: 0.05 });
  assert.equal(BOX_ODDS.back.mega, 0.25);
  assert.equal(BOX_ODDS.back.rocket, 0.12);
  assert.equal(BOX_ODDS.back.putt, BOX_ODDS.back.turbo);
  const random = dice(3);
  for (const behind of [false, true]) {
    const odds = BOX_ODDS[behind ? 'back' : 'front'];
    near(BOOSTS.reduce((sum, kind) => sum + odds[kind], 0), 1);
    const counts: Record<BoostKind, number> = { putt: 0, turbo: 0, mega: 0, rocket: 0 };
    for (let i = 0; i < 40_000; i++) counts[openBox(behind, random)]++;
    for (const kind of BOOSTS) near(counts[kind] / 40_000, odds[kind], 0.012);
  }
  for (const stuck of [0, 0.5, 0.999999999, 1]) assert.ok(BOOSTS.includes(openBox(false, () => stuck)));
});

test('the back half is whoever’s there when they hit it', () => {
  const match = racing(['a', 'b', 'c', 'd']);
  // The front half gets a turbo for this roll, and the back half a mega.
  Object.assign(match, { random: () => 0.3 });
  match.putBoxes([[HERE, 0]]);
  const prizes = ['a', 'b', 'c', 'd'].map((id, i) => {
    match.mowers.forEach((m, k) => put(match, m.id, 400 - k * 20, 0));
    // The order's by how far they've got, so put them in their place in it, on the box.
    const m = match.mower(id)!;
    const { progress } = m;
    Object.assign(m, track.pointAt(HERE, 0), { s: HERE, progress });
    for (const box of match.boxes) box.gone = 0;
    assert.equal(match.order().indexOf(m), i);
    match.tick();
    return m.prize;
  });
  assert.deepEqual(prizes, ['turbo', 'turbo', 'mega', 'mega']);
});

test('each boost starts at once, lasts as long as it should, and leaves your item alone', () => {
  assert.deepEqual(BOX_BOOST, { putt: 0.6, turbo: 1.2, mega: 2.2, rocket: 1.8 });
  for (const kind of BOOSTS) {
    const { match, a } = ahead(kind);
    a.held = 'egg';
    run(match, 1, () => a.boxes > 0, straight(match));
    assert.deepEqual([a.prize, a.boost, a.held], [kind, BOX_BOOST[kind], 'egg']);
    assert.equal(a.rocket, kind === 'rocket' ? BOX_BOOST.rocket : 0);
    const seen = match.view('a');
    assert.deepEqual([seen.mowers[0]!.prize, seen.mowers[0]!.boxes, seen.boxes], [kind, 1, '101']);
    let fastest = 0;
    const lasted = run(match, 4, () => a.boost <= 0, () => { straight(match)(); fastest = Math.max(fastest, a.speed); });
    near(lasted, BOX_BOOST[kind], DT + 1e-6);
    near(fastest, kind === 'rocket' ? ROCKET_SPEED : BOOST_SPEED, 0.5);
    assert.equal(a.rocket, 0);
    run(match, 1, undefined, straight(match));
    assert.ok(a.speed <= TOP_SPEED + 0.1, 'and back to normal');
  }
});

test('a new boost never cuts a longer one short, and never adds up either', () => {
  const longer = ahead('putt', { boost: 2 });
  run(longer.match, 1, () => longer.a.boxes > 0, straight(longer.match));
  assert.ok(longer.a.boost > 1.7, `${longer.a.boost}`);
  const shorter = ahead('mega', { boost: 1 });
  run(shorter.match, 1, () => shorter.a.boxes > 0, straight(shorter.match));
  near(shorter.a.boost, BOX_BOOST.mega);
  // A rocket mower that gets a mega is a rocket for as long as it was going to be, and then has the rest of the mega.
  const both = ahead('mega', { boost: 1.5, rocket: 1.5 });
  run(both.match, 1, () => both.a.boxes > 0, straight(both.match));
  assert.ok(both.a.rocket > 1.2 && both.a.rocket < 1.5);
  near(both.a.boost, BOX_BOOST.mega);
  // Boost strips and drifts are the same: the longest one counts.
  const strip = groundFor(course, 1, noHistory(course)).strips[0]!;
  const body = { ...newBody(track.pointAt(course.spots[strip.spot]!.s, course.spots[strip.spot]!.side), TOP_SPEED), boost: 2, rocket: 1.8 };
  stepMower(body, { steer: 0, gas: 1, drift: false }, groundFor(course, 1, noHistory(course)), DT, course.spots[strip.spot]!.s);
  assert.ok(body.boost > STRIP_BOOST && body.rocket > 1.7);
});

test('a hit ends it, and nobody who’s been hit can take one', () => {
  const { match, a } = ahead('rocket');
  run(match, 1, () => a.boxes > 0, straight(match));
  assert.ok(match.hurt(a, HURTS.spin, 'egg'));
  assert.deepEqual([a.boost, a.rocket], [0, 0]);
  const held = ahead('mega', { hurt: 1, how: HURTS.slow });
  run(held.match, 0.5, undefined, straight(held.match));
  assert.equal(held.a.boxes, 0);
  assert.equal(held.match.view('a').boxes, '111', 'it’s still there for the next one');
});

test('drifting carries on through one, and so does floating', () => {
  const { match, a } = ahead('turbo');
  a.drift = 1;
  a.charge = 0.4;
  run(match, 1, () => a.boxes > 0, () => match.steer('a', -0.5, 1, true, 1));
  assert.equal(a.drift, 1);
  assert.ok(a.charge > 0.4 && a.boost === BOX_BOOST.turbo);
  const over = ahead('turbo', { hover: HOVER_SECONDS });
  run(over.match, 1, () => over.a.boxes > 0, straight(over.match));
  assert.ok(over.a.hover > 1);
});

test('a box comes back in the same place, and the rest of its group doesn’t go anywhere', () => {
  const { match, a } = ahead('putt');
  const where = JSON.stringify(match.view('a').groups);
  run(match, 1, () => a.boxes > 0, straight(match));
  put(match, 'a', HERE + 100);
  match.steer('a', 0, 0, false, 1);
  assert.equal(match.view('a').boxes, '101');
  near(run(match, 9, () => match.view('a').boxes === '111'), BOX_SECONDS, DT * 2);
  assert.equal(JSON.stringify(match.view('a').groups), where);
  put(match, 'a', HERE);
  match.tick();
  assert.equal(a.boxes, 2, 'it works again');
});

test('two people can’t have the same box, but three can have one each', () => {
  const match = racing(['a', 'b', 'c', 'd']);
  match.putBoxes([[HERE, 1]]);
  [-BOX_GAP + 1, 1, BOX_GAP + 1, 1].forEach((side, i) => put(match, 'abcd'[i]!, HERE - 4 - (i === 3 ? 5 : 0), side, TOP_SPEED));
  run(match, 1, undefined, straight(match));
  assert.deepEqual(match.mowers.map((m) => m.boxes), [1, 1, 1, 0]);
  assert.equal(match.view('a').boxes, '000');
});

test('one mower can’t take two at once, whatever lane it’s in, how fast it goes, or if it comes in at an angle', () => {
  let some = 0;
  for (const speed of [TOP_SPEED, ROCKET_SPEED]) for (const turn of [-0.6, -0.3, 0, 0.3, 0.6]) for (let lane = -12; lane <= 12; lane += 0.5) {
    const match = racing(['a'], 1, Array(12).fill('x'));
    match.putBoxes([[HERE, 0]]);
    const a = put(match, 'a', HERE - 9, lane - Math.tan(turn) * 9, speed);
    if (speed > BOOST_SPEED) a.boost = a.rocket = 1;
    a.yaw -= turn;
    run(match, 0.7, undefined, straight(match));
    assert.ok(a.boxes <= 1, `took ${a.boxes} from ${lane} at ${turn}`);
    some += a.boxes;
  }
  assert.ok(some > 100, 'and most of them took one');
});

test('fast mowers don’t jump over one between two ticks', () => {
  const box = { x: 0, z: 0 };
  assert.ok(takes(box, { x: BOX_REACH - 0.1, z: -6 }, { x: BOX_REACH - 0.1, z: 6 }));
  assert.ok(!takes(box, { x: BOX_REACH + 0.1, z: -6 }, { x: BOX_REACH + 0.1, z: 6 }));
  assert.ok(takes(box, { x: 1, z: 1 }, { x: 1, z: 1 }));
  assert.ok(!takes(box, { x: 0, z: -9 }, { x: 0, z: -4 }));
});

test('every age has 5 groups of 3, one in each part of the lap, with room for a mower to get past', () => {
  const random = dice(21);
  assert.equal(BOX_GROUPS, 5);
  assert.ok(BOX_GAP > BOX_REACH * 2);
  for (const ground of grounds()) {
    const lap = ground.course.track.length;
    for (let n = 0; n < 6; n++) {
      const groups = placeBoxes(ground, random);
      assert.equal(groups.length, BOX_GROUPS, ground.key);
      groups.forEach(([s], i) => {
        assert.equal(Math.floor((s / lap) * BOX_GROUPS), i, 'one in each fifth');
        assert.ok(ground.course.track.wrap(groups[(i + 1) % BOX_GROUPS]![0] - s) >= BOX_SPREAD, `${groups.join(' ')} are bunched up`);
      });
      const boxes = boxesIn(ground.course, groups);
      assert.equal(boxes.length, 15);
      groups.forEach(([s, side], i) => {
        assert.ok(Math.abs(side) <= BOX_SIDE);
        const three = boxes.slice(i * 3, i * 3 + 3);
        assert.ok(three.every((b) => b.s === s && Math.abs(b.side) + BOX_REACH < HALF_WIDTH), 'on the track');
        three.slice(1).forEach((b, k) => near(Math.hypot(b.x - three[k]!.x, b.z - three[k]!.z), BOX_GAP, 1e-6));
        // Everywhere the middle of a mower can be, less what takes a box.
        const wide = HALF_WIDTH - EDGE;
        const [left, right] = [three[0]!.side - BOX_REACH + wide, wide - three[2]!.side - BOX_REACH];
        assert.ok(Math.max(left, right) > MOWER_RADIUS * 2, `${left} and ${right} to get past`);
      });
    }
  }
});

test('they’re never on or right beside anything else on the track', () => {
  const random = dice(5);
  for (const ground of grounds()) {
    const { course: c, age } = ground;
    for (let n = 0; n < 6; n++) {
      const groups = placeBoxes(ground, random);
      for (const box of boxesIn(c, groups)) {
        const where = `${c.name} age ${age} ${ground.key} at ${box.s}`;
        for (const i of youngSpots(c, age, noHistory(c))) assert.ok(fromSpot(c, i, box.x, box.z) > 12, `${where}: ${c.spots[i]!.name}`);
        for (const slab of [...ground.walls, ...ground.strips]) assert.ok(fromSlab(slab, box.x, box.z) > 12, `${where}: ${c.spots[slab.spot]!.name}`);
        for (const [old, i] of [[ground.nest, c.nest], [ground.weed, c.weed]] as const) if (old) assert.ok(Math.abs(c.track.gap(box.s, c.spots[i]!.s)) > 20, `${where}: ${c.spots[i]!.name}`);
        assert.ok(!inPond(c, box.x, box.z, -10), `${where}: a pond`);
        for (const p of c.pickups) assert.ok(Math.hypot(p.x - box.x, p.z - box.z) > 15, `${where}: a pick-up`);
        // Both ends of the shortcut, open or not: the sapling, and the tree it grows into, are in the first.
        for (const end of [c.track.cut.s0, c.track.cut.s1]) assert.ok(Math.abs(c.track.gap(box.s, end)) >= 20, `${where}: the shortcut`);
        const tree = c.track.cutPoint(c.track.cut.from + 3.5);
        assert.ok(Math.hypot(box.x - tree.x, box.z - tree.z) > 14, `${where}: the tree`);
        // Nothing to run into on the way out of one: walls, hedges, ponds, whatever's wandering about, and vines.
        const hard = [...ground.walls.map((w) => c.spots[w.spot]!.s), ...c.ponds.map((p) => p.s), ...(ground.nest ? [c.spots[c.nest]!.s] : []), ...(ground.weed >= 4 ? [c.spots[c.weed]!.s] : [])];
        for (const s of hard) assert.ok(!(c.track.gap(box.s, s) > 0 && c.track.gap(box.s, s) < BOX_RUNWAY), `${where}: ${c.track.gap(box.s, s)} before something hard`);
      }
    }
  }
});

test('a rocket mower that takes any of them can hold the track, without scraping the edge', () => {
  for (const ground of grounds(3)) {
    const { track } = ground.course;
    for (const s of roomForBoxes(ground).filter((_, i) => i % 5 === 0)) for (const side of [-BOX_SIDE - BOX_GAP, 0, BOX_SIDE + BOX_GAP]) {
      const body = { ...newBody(track.pointAt(s, side), TOP_SPEED), boost: BOX_BOOST.rocket, rocket: BOX_BOOST.rocket };
      let at = s;
      while (track.gap(s, at) < BOX_RUNWAY - 5) {
        at = stepMower(body, autoDrive(body, at, ground, noHistory(ground.course)), ground, DT, at);
        assert.ok(Math.abs(track.locate(body.x, body.z, at).side) < HALF_WIDTH - EDGE - 0.01, `off the edge at ${at}, after a box at ${s}, ${side} in ${ground.key}`);
      }
      assert.ok(body.speed > 44, `only ${body.speed}`);
    }
  }
});

test('they’re in new places every time, and never where they were the age before', () => {
  const random = dice(8);
  for (const c of COURSES) {
    const seen = new Set<string>();
    let before: BoxGroup[] = [];
    for (let n = 0; n < 60; n++) {
      const groups = placeBoxes(groundFor(c, n % (LAST_AGE + 1), noHistory(c)), random, before);
      for (const [s] of groups) for (const [old] of before) assert.ok(Math.abs(c.track.gap(s, old)) > 10, `${s} was ${old}`);
      seen.add(groups.join(' '));
      before = groups;
    }
    assert.equal(seen.size, 60);
    // Off to the left, off to the right, and in the middle.
    const sides = [...seen].flatMap((g) => g.split(' ').map((p) => Number(p.split(',')[1])));
    assert.ok(Math.min(...sides) < -3 && Math.max(...sides) > 3 && sides.some((side) => Math.abs(side) < 1));
  }
});

test('everyone’s told about the same ones, and the storm brings new ones, all there', () => {
  const match = racing(['a', 'b']);
  match.putBoxes([[HERE, 0]]);
  put(match, 'a', track.length - 1, 0, TOP_SPEED);
  put(match, 'b', HERE);
  run(match, 10, () => match.age === 1, straight(match));
  const [a, b] = [match.view('a'), match.view('b')];
  assert.deepEqual(a.groups, b.groups);
  assert.equal(a.groups.length, BOX_GROUPS);
  assert.equal(a.boxes, '1'.repeat(15));
  assert.equal(b.boxes, a.boxes);
});
