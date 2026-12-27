import assert from 'node:assert/strict';
import { test } from 'node:test';
import { itemFor, ITEMS } from '../src/items.ts';
import type { ItemKind } from '../src/items.ts';
import type { Match } from '../src/match.ts';
import { HURTS } from '../src/physics.ts';
import {
  BAG_LEAST, BAG_SLOW, GOLD, HATCH_SECONDS, HOVER_SECONDS, HURT_SECONDS, LANCE_SECONDS, PICKUP_SECONDS, PUDDLE_SECONDS, PUFF_SECONDS, SAFE_SECONDS, TOP_SPEED,
} from '../src/tuning.ts';
import { auto, course, DT, put, racing, run, pond } from './help.ts';

const { track, pickups } = course;
const near = (a: number, b: number, by = 0.11) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
/** Two on a straight, `behind` following `front`. */
function pair(apart: number, side = 0, age = 0): Match {
  const match = racing(['front', 'behind'], age, Array(12).fill('x'));
  put(match, 'front', 230 + apart, side, 25);
  put(match, 'behind', 230, 0, 25);
  return match;
}
const give = (match: Match, id: string, held: ItemKind, gold = false) => Object.assign(match.mower(id)!, { held, gold });
const straight = (match: Match) => () => { for (const m of match.mowers) match.steer(m.id, 0, 1, false, 1); };

test('each age has its own pick-up, and holding one leaves the rest where they are', () => {
  for (const [age, kind] of ITEMS.entries()) {
    assert.equal(itemFor(age), kind);
    const match = racing(['a'], age, Array(12).fill('x'));
    const at = pickups.findIndex((p) => p.s === 285 && p.side === 0);
    const a = put(match, 'a', 283, 0, 10);
    run(match, 1, () => a.held !== null, straight(match));
    assert.equal(a.held, kind);
    assert.equal(match.view('a').mowers[0]!.held, kind);
    assert.equal(match.view('a').pickups[at], '0');
    run(match, PICKUP_SECONDS + 0.2);
    assert.equal(match.view('a').pickups[at], '1', 'it comes back');
    put(match, 'a', 285);
    match.tick();
    assert.equal(match.view('a').pickups[at], '1', 'one at a time');
  }
});

test('the back half get golden ones', () => {
  const match = racing(['a', 'b', 'c', 'd']);
  ['a', 'b', 'c', 'd'].forEach((id, i) => put(match, id, 285 - i * 0.1, pickups[3 + (i % 3)]!.side));
  for (const id of ['a', 'b', 'c', 'd']) {
    match.pickups.fill(0);
    match.mower(id)!.held = null;
    match.tick();
  }
  assert.deepEqual(['a', 'b', 'c', 'd'].map((id) => match.mower(id)!.gold), [false, false, true, true]);
  const alone = racing(['a']);
  put(alone, 'a', 285);
  alone.tick();
  assert.equal(alone.mower('a')!.gold, false);
});

test('an item is kept through the storm, and used only once', () => {
  const match = racing(['a']);
  give(match, 'a', 'egg');
  put(match, 'a', track.length - 1, 0, 30);
  run(match, 20, () => match.age === 1 && match.phase === 'play', straight(match));
  const a = match.mower('a')!;
  assert.equal(a.held, 'egg');
  match.use('a');
  assert.equal(a.held, null);
  match.use('a');
  assert.equal(match.things.length, 1);
});

test('egg: it hatches behind you and trips the next person, but never you', () => {
  const match = pair(30);
  give(match, 'front', 'egg');
  const { x, z } = match.mower('front')!;
  match.use('front');
  assert.equal(match.things[0]!.kind, 'egg');
  run(match, HATCH_SECONDS + 0.1);
  assert.equal(match.things[0]!.kind, 'baby');
  Object.assign(match.mower('front')!, { x, z });
  match.tick();
  assert.equal(match.mower('front')!.hits, 0);
  const behind = match.mower('behind')!;
  run(match, 3, () => behind.hits > 0, straight(match));
  assert.deepEqual([behind.what, behind.by, behind.how], ['egg', 'front', HURTS.spin]);
  assert.equal(match.things.length, 0, 'it only gets one person');
  const gold = pair(30);
  give(gold, 'front', 'egg', true);
  gold.use('front');
  assert.equal(gold.things.length, 2);
});

test('lance: a charge that knocks people aside, straight through them', () => {
  const match = pair(10, 0.6);
  give(match, 'behind', 'lance');
  match.use('behind');
  const [front, behind] = [match.mower('front')!, match.mower('behind')!];
  assert.ok(Math.abs(behind.joust - LANCE_SECONDS) < 1e-9);
  const before = track.locate(front.x, front.z, front.s).side;
  run(match, 1.1, undefined, straight(match));
  assert.deepEqual([front.what, front.by], ['lance', 'behind']);
  assert.ok(track.locate(front.x, front.z, front.s).side - before > 3, 'off to the side they were on');
  assert.ok(track.gap(front.s, behind.s) > 0 && behind.speed > 33 && behind.bumps === 0, 'the charge carries on');
});

test('lasso: pulls you up to the person ahead and slows them', () => {
  const match = pair(22, 8);
  give(match, 'behind', 'lasso');
  match.use('behind');
  const [front, behind] = [match.mower('front')!, match.mower('behind')!];
  assert.deepEqual([front.what, front.how], ['lasso', HURTS.slow]);
  assert.equal(match.view('front').mowers[1]!.rope![0], 'front');
  run(match, 1.4, undefined, straight(match));
  assert.ok(track.gap(behind.s, front.s) < 5, `still ${track.gap(behind.s, front.s)} behind`);
  assert.ok(track.locate(behind.x, behind.z, behind.s).side > 1, `pulled toward them, to ${track.locate(behind.x, behind.z, behind.s).side}`);
  assert.equal(behind.rope, null);
});

test('lasso with nobody ahead catches a fence post, for a little tug', () => {
  const match = pair(45);
  give(match, 'front', 'lasso');
  match.use('front');
  assert.equal(match.view('front').mowers[0]!.rope![0], '');
  assert.ok(match.mower('front')!.boost > 0.4);
  assert.equal(match.mower('behind')!.hits, 0);
});

test('hose: whoever’s ahead slides, and the puddles get whoever comes next', () => {
  const match = pair(14);
  give(match, 'behind', 'hose');
  match.use('behind');
  match.tick();
  const front = match.mower('front')!;
  assert.deepEqual([front.what, front.by, front.how], ['hose', 'behind', HURTS.slide]);
  // Steering hardly works.
  const yaw = front.yaw;
  run(match, 0.5, undefined, () => { match.steer('front', 1, 1, false, 1); match.steer('behind', 0, 1, false, 1); });
  assert.ok(Math.abs(front.yaw - yaw) < 0.2);
  const puddle = match.things.find((t) => t.kind === 'puddle')!;
  Object.assign(front, { x: puddle.x, z: puddle.z, safe: 0, hurt: 0 });
  match.tick();
  assert.equal(front.hits, 2);
  run(match, PUDDLE_SECONDS + 2);
  assert.equal(match.things.length, 0, 'they dry up');
});

test('hover: over the pond, the vines, puddles and eggs, and never dropped in the water', () => {
  const match = racing(['a', 'b'], 4);
  const a = put(match, 'a', pond.s - 16, -11, 30);
  put(match, 'b', 400);
  give(match, 'a', 'hover');
  match.use('a');
  near(a.hover, HOVER_SECONDS);
  let over = false;
  let fastest = 0;
  run(match, 1.2, undefined, () => {
    match.steer('a', 0, 1, false, 1);
    if (Math.hypot(a.x - pond.x, a.z - pond.z) < pond.r) over = true;
    fastest = Math.max(fastest, a.speed);
    assert.equal(a.dunk, 0);
  });
  assert.ok(over, 'missed the pond');
  assert.ok(fastest > 35, `only ${fastest}`);
  // It runs out over the middle, but waits for dry land.
  Object.assign(a, { x: pond.x, z: pond.z, s: pond.s, hover: 0.1, boost: 0, speed: 0, kx: 0, kz: 0 });
  match.steer('a', 0, 0, false, 1);
  run(match, 1);
  assert.equal(a.dunk, 0);
  match.things.push({ id: 99, kind: 'puddle', x: a.x, z: a.z, by: 'b', old: 0, left: 5 });
  match.tick();
  assert.equal(a.hits, 0);
});

test('golden ones last longer', () => {
  for (const [kind, key] of [['lance', 'joust'], ['hover', 'hover'], ['hose', 'hose']] as const) {
    const [plain, gold] = [false, true].map((g) => {
      const match = pair(200);
      give(match, 'behind', kind, g);
      match.use('behind');
      return match.mower('behind')![key];
    });
    near(gold! / plain!, GOLD, 0.001);
  }
});

test('being hit costs about a second, whatever it was, and then nothing can hit you for two', () => {
  const far = (how: number) => {
    const match = racing(['a'], 1, Array(12).fill('x'));
    const a = put(match, 'a', 200, 4, 30);
    if (how) assert.ok(match.hurt(a, how, 'egg', 'b'));
    run(match, 4, undefined, () => {
      auto(match, { a: {} });
      if (how && a.safe > 0) assert.equal(match.hurt(a, how, 'lance', 'b'), false);
    });
    assert.equal(a.hits, how ? 1 : 0);
    assert.equal(a.safe, 0);
    return a.progress;
  };
  const clean = far(0);
  for (const how of Object.values(HURTS)) {
    const lost = (clean - far(how)) / TOP_SPEED;
    assert.ok(lost > 0.5 && lost < 1.3, `${lost} s`);
  }
  // Safe from the moment it hits, for the second it takes and two more.
  const match = pair(20);
  const front = match.mower('front')!;
  match.hurt(front, HURTS.spin, 'egg', 'behind');
  near(run(match, 9, () => match.hurt(front, HURTS.spin, 'egg', 'behind')), HURT_SECONDS + SAFE_SECONDS);
});

test('nothing hits anyone in the pond, in the storm, or home already', () => {
  const match = pair(20);
  const front = match.mower('front')!;
  for (const state of [{ dunk: 1 }, { dunk: 0, hold: 1 }, { hold: 0, finishedAt: 50 }]) {
    Object.assign(front, state);
    assert.equal(match.hurt(front, HURTS.spin, 'egg'), false);
  }
});

test('clippings: fresh grass fills the bag, and a full one is a bit slower', () => {
  const match = racing(['a']);
  const a = match.mower('a')!;
  assert.equal(a.bag, 0);
  run(match, 6, undefined, () => auto(match, { a: {} }));
  assert.ok(a.bag > 0.15 && a.bag < 1, `${a.bag}`);
  run(match, 12, undefined, () => auto(match, { a: {} }));
  assert.equal(a.bag, 1);
  near(a.speed, TOP_SPEED * (1 - BAG_SLOW), 0.3);
});

test('spraying empties the bag out of the back, on whoever is behind', () => {
  const match = pair(9);
  const [front, behind] = [match.mower('front')!, match.mower('behind')!];
  front.bag = BAG_LEAST - 0.05;
  match.spray('front');
  match.tick();
  assert.equal(match.things.length, 0, 'not enough to spray');
  front.bag = 1;
  match.spray('front');
  run(match, 1.2, undefined, straight(match));
  // It's had 0.2 s to start filling again.
  assert.ok(front.bag < 0.05 && !front.spraying);
  assert.deepEqual([behind.what, behind.by, behind.how], ['clippings', 'front', HURTS.slow]);
  assert.equal(behind.hits, 1, 'one cloud, one hit');
  assert.equal(front.hits, 0);
  run(match, PUFF_SECONDS + DT * 2, undefined, straight(match));
  assert.equal(match.things.length, 0, 'it blows away');
  // Half a bag makes half the cloud.
  const puffs = (bag: number) => {
    const m = pair(200);
    m.mower('front')!.bag = bag;
    m.spray('front');
    run(m, 1.1);
    return m.things.length;
  };
  assert.ok(puffs(1) >= 6 && puffs(0.5) <= puffs(1) / 2 + 1);
});

test('what’s on the track is gone by the next age', () => {
  const match = pair(20);
  give(match, 'front', 'egg');
  match.use('front');
  put(match, 'front', track.length - 1, 0, 30);
  run(match, 10, () => match.age === 1, straight(match));
  assert.deepEqual(match.view('front').things, []);
});

test('puddles stay on the lawn', () => {
  const match = racing(['a', 'b'], 3);
  const a = put(match, 'a', 230, 11);
  a.yaw = track.pointAt(230, 0).yaw - Math.PI / 2;
  give(match, 'a', 'hose');
  match.use('a');
  run(match, 0.5);
  assert.equal(match.things.length, 0);
});
