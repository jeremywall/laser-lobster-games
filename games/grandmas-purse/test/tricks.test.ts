import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KINDS } from '../src/items.ts';
import type { ItemKind } from '../src/items.ts';
import type { Match, Person } from '../src/match.ts';
import { onGround } from '../src/physics.ts';
import { groundAt } from '../src/purse.ts';
import {
  CLOUD_LASTS, DROP_SECONDS, FREEZE_SECONDS, GULP_SECONDS, HAND_REACH, INK_LASTS, ITEM_STATS, OVER_HAND, PUDDLE_LASTS, REACHES, RING_AFTER, SHOVE_POINTS,
  STICK_SECONDS, STINK_LASTS, STINK_SIZE, STREAK_LASTS, TRICK_STATS,
} from '../src/tuning.ts';
import { choose, place, run, started, until } from './help.ts';

const near = (a: number, b: number, by = 0.06) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

/** 'a' is this item (and not wanted), facing +x in the middle, with 'b' (a wrong item) beside it. 'c' is wanted, and far off. */
function ready(kind: ItemKind, gap = 1.3, other: ItemKind = 'keys'): { match: Match; a: Person; b: Person } {
  const match = started(['a', 'b', 'c'], ['c']);
  const wanted = KINDS.find((k) => k !== kind && k !== other)!;
  choose(match, ['c'], wanted);
  const [a, b] = [match.find('a')!, match.find('b')!];
  a.kind = kind;
  b.kind = other;
  match.junk = [];
  place(a, 0, 1);
  place(b, gap, 1);
  a.yaw = Math.PI / 2;
  return { match, a, b };
}
const go = (match: Match, x = 1) => match.steer('a', x, 0, 1);

test('every trick starts at once, ends when it should, and has to wait a few seconds', () => {
  for (const kind of KINDS) {
    const { match, a } = ready(kind, 5);
    const { lasts, wait } = TRICK_STATS[kind];
    assert.ok(wait >= 4 && wait <= 8 && wait > lasts, `${kind} waits ${wait}`);
    match.trick('a');
    match.tick();
    assert.equal(a.tricks, 1, `${kind} started`);
    const at = match.now;
    const view = match.view('a').players[0]!;
    near(view.trickWait, wait);
    assert.equal(view.trick > 0, lasts > 0);
    until(match, () => !match.tricking(a));
    assert.ok(match.now - at <= lasts + 0.06, `${kind} lasted ${match.now - at}`);
    // Mashing the button does nothing until the wait is over. The hand is kept out of it.
    until(match, () => {
      match.hand = null;
      match.startedAt = match.now;
      match.trick('a');
      return a.tricks === 2 || match.now - at > 12;
    });
    near(match.now - at, wait, 0.11);
  }
});

test('a trick can’t start before "go", or while dizzy or frozen', () => {
  for (const stop of ['dizzyUntil', 'frozenUntil'] as const) {
    const { match, a } = ready('mint');
    a[stop] = match.now + 1;
    match.trick('a');
    run(match, 0.5);
    assert.equal(a.tricks, 0, stop);
    run(match, 0.6);
    match.trick('a');
    match.tick();
    assert.equal(a.tricks, 1);
  }
  const { match, a } = ready('mint');
  match.phase = 'ready';
  match.trick('a');
  match.phase = 'play';
  match.tick();
  assert.equal(a.tricks, 0);
});

test('mint: blows everyone close by back, all round, and nobody further away', () => {
  const { match, b } = ready('mint', -1.5);
  const c = match.find('c')!;
  place(c, 4, 1);
  match.trick('a');
  run(match, 0.4);
  assert.equal(b.shoved, 1);
  assert.ok(b.x < -2.5, `only went to ${b.x}`);
  assert.equal(c.shoved, 0);
});

test('coin: rolls faster for a moment, and knocks over whoever is in the way', () => {
  const far = (trick: boolean) => {
    const { match, a } = ready('coin', 6);
    place(a, -4, 1.5);
    place(match.find('b')!, 4, -2);
    go(match);
    if (trick) match.trick('a');
    run(match, 1);
    return a.x;
  };
  assert.ok(far(true) > far(false) + 1.5);
  const { match, b } = ready('coin', 3);
  go(match);
  match.trick('a');
  run(match, 0.8);
  assert.equal(b.shoved, 1);
  // Without the trick it just bumps into them.
  const slow = ready('coin', 3);
  go(slow.match);
  run(slow.match, 0.8);
  assert.equal(slow.b.shoved, 0);
});

test('button: bounces high enough to get out of the hand’s reach, and an ordinary hop doesn’t', () => {
  for (const [trick, caught] of [[true, null], [false, 'a']] as const) {
    const { match, a } = ready('button', 5);
    until(match, () => match.hand?.stage === 'shadow' && match.hand.ends - match.now < 0.25);
    place(a, 0, 0);
    place(match.find('b')!, 5, -2);
    if (trick) match.trick('a');
    else match.hop('a');
    let top = 0;
    until(match, () => {
      top = Math.max(top, a.y - groundAt(a.x, a.z));
      return match.hand?.stage === 'lift';
    });
    assert.equal(top > OVER_HAND, trick);
    assert.equal(match.hand!.caught, caught);
  }
});

test('keys: everyone close by freezes for a moment, and can’t move, hop or shove', () => {
  const { match, a, b } = ready('keys', 1.2);
  match.steer('b', 1, 0, 1);
  run(match, 0.2);
  match.trick('a');
  run(match, 0.3);
  const { x, hops, shoves } = b;
  assert.ok(match.view().players[1]!.frozen);
  match.hop('b');
  match.shove('b');
  run(match, FREEZE_SECONDS - 0.4);
  assert.ok(Math.abs(b.x - x) < 0.2);
  assert.deepEqual([b.hops, b.shoves], [hops, shoves]);
  run(match, 0.4);
  assert.ok(!match.view().players[1]!.frozen);
  assert.ok(b.x > x + 0.3);
  assert.equal(a.frozenUntil, 0);
});

test('lipstick: leaves a streak that rivals can’t stop on, and that goes away', () => {
  const { match, a, b } = ready('lipstick', 5);
  place(a, -3, 1.5);
  go(match);
  match.trick('a');
  run(match, 1);
  match.steer('a', 0, 0, 2);
  assert.ok(match.zones.length > 5 && match.zones.every((z) => z.kind === 'streak'));
  const slide = (slippery: boolean) => {
    place(b, -2.5, 1.5);
    b.vx = 5;
    if (!slippery) match.zones = [];
    run(match, 0.5);
    return b.x;
  };
  place(a, 5, -2);
  assert.ok(slide(true) > slide(false) + 0.6);
  const again = ready('lipstick', 5);
  go(again.match);
  again.match.trick('a');
  run(again.match, TRICK_STATS.lipstick.lasts + STREAK_LASTS + 0.1);
  assert.deepEqual(again.match.zones, []);
});

test('gum: sticks to a rival, drags them along, and lets go after a couple of seconds', () => {
  const { match, a, b } = ready('gum', 1.4);
  match.trick('a');
  match.tick();
  assert.equal(match.view().players[0]!.pulls, 'b');
  const at = match.now;
  go(match, -1);
  run(match, 0.8);
  assert.ok(b.x < -0.8, `only dragged to ${b.x}`);
  until(match, () => a.pulls === null);
  near(match.now - at, STICK_SECONDS, 0.11);
  // With nobody near it, it just stops being sticky.
  const alone = ready('gum', 5);
  alone.match.trick('a');
  run(alone.match, TRICK_STATS.gum.lasts + 0.1);
  assert.equal(alone.a.pulls, null);
  assert.ok(!alone.match.tricking(alone.a));
});

test('gum: a shove breaks its hold, and so does leaving', () => {
  for (const how of ['shove', 'leave'] as const) {
    const { match, a, b } = ready('gum', 1.4);
    match.trick('a');
    match.tick();
    assert.equal(a.pulls, 'b');
    if (how === 'shove') {
      b.yaw = -Math.PI / 2;
      match.shove('b');
    } else {
      match.leave('b');
    }
    match.tick();
    assert.equal(a.pulls, null);
  }
});

test('tissues: hides under a tissue that takes one shove, and comes off by itself', () => {
  const { match, a, b } = ready('tissues');
  match.trick('a');
  match.tick();
  assert.equal(match.cover(a)?.kind, 'tissue');
  b.yaw = -Math.PI / 2;
  match.shove('b');
  match.tick();
  assert.equal(a.shoved, 0);
  assert.equal(match.cover(a), undefined);
  assert.ok(!match.tricking(a));
  run(match, 1.3);
  match.shove('b');
  b.yaw = -Math.PI / 2;
  match.tick();
  assert.equal(a.shoved, 1, 'only one');

  const alone = ready('tissues', 5);
  alone.match.trick('a');
  run(alone.match, TRICK_STATS.tissues.lasts - 0.1);
  assert.ok(alone.match.cover(alone.a));
  run(alone.match, 0.2);
  assert.equal(alone.match.cover(alone.a), undefined);
  assert.equal(alone.match.junk.length, 1, 'the tissue is left lying about');
});

test('coupon: hops, then floats down much more slowly than it would fall', () => {
  const up = (trick: boolean) => {
    const { match, a } = ready('coupon', 5);
    if (trick) match.trick('a');
    else match.hop('a');
    match.tick();
    const at = match.now;
    until(match, () => onGround(a));
    assert.ok(!match.tricking(a), 'it’s over once it lands');
    return match.now - at;
  };
  assert.ok(up(true) > up(false) + 0.8);
});

test('pen: a blot of ink in front slows rivals but not the pen, and dries up', () => {
  const { match, a, b } = ready('pen', 4);
  match.trick('a');
  match.tick();
  const [ink] = match.zones;
  assert.equal(ink!.kind, 'ink');
  assert.ok(ink!.x > 1);
  const through = (p: Person, other: Person) => {
    place(other, -5, -2);
    place(p, ink!.x - 1, ink!.z);
    match.steer(p.id, 1, 0, 1);
    run(match, 0.5);
    match.steer(p.id, 0, 0, 1);
    return (p.x - ink!.x + 1) / ITEM_STATS[p.kind].speed;
  };
  assert.ok(through(b, a) < through(a, b) * 0.7);
  run(match, INK_LASTS);
  assert.deepEqual(match.zones, []);
});

test('hairpin: jumps a long way forward', () => {
  const { match, a } = ready('hairpin', 9);
  place(a, -4, 1);
  match.trick('a');
  match.tick();
  until(match, () => onGround(a));
  assert.ok(a.x > 1, `only got to ${a.x}`);
  assert.ok(!match.tricking(a));
});

test('glasses: only the one peeking is told where the hand goes next, until its shadow shows', () => {
  const { match, a } = ready('glasses', 5);
  match.spots = match.spots.map((_, i) => ({ x: i, z: 0 }));
  assert.equal(match.view('a').next, null);
  match.trick('a');
  match.tick();
  assert.deepEqual(match.view('a').next, { x: 0, z: 0 });
  for (const view of [match.view('b'), match.view()]) assert.equal(view.next, null);
  a.trickReadyAt = 0;
  until(match, () => match.hand?.stage === 'shadow');
  match.tick();
  assert.equal(match.view('a').next, null, 'everyone can see that one now');
  match.trick('a');
  match.tick();
  assert.deepEqual(match.view('a').next, { x: 1, z: 0 });
  // With no reaches left there's nothing to see, so it isn't wasted.
  until(match, () => match.hand?.n === REACHES);
  a.trickReadyAt = 0;
  const { tricks } = a;
  match.trick('a');
  match.tick();
  assert.equal(a.tricks, tricks);
});

test('perfume: a cloud hangs where it was sprayed, and clears', () => {
  const { match, a } = ready('perfume', 5);
  match.trick('a');
  match.tick();
  const { kind, by, x } = match.view().zones[0]!;
  assert.deepEqual([kind, by, x], ['cloud', 'a', 0]);
  go(match, -1);
  run(match, 1);
  assert.equal(match.zones[0]!.x, 0);
  assert.ok(a.x < -1);
  run(match, CLOUD_LASTS);
  assert.deepEqual(match.zones, []);
});

test('goldfish: washes everyone close by back, and leaves a slippery puddle that dries up', () => {
  const { match, a, b } = ready('goldfish', -1.5);
  const c = match.find('c')!;
  place(c, 4, 1);
  match.trick('a');
  match.tick();
  assert.deepEqual([b.shoved, c.shoved], [1, 0]);
  const [puddle] = match.zones;
  assert.deepEqual([puddle!.kind, puddle!.by], ['puddle', 'a']);
  run(match, 0.6);
  // Rivals slide across it, and the fish doesn't.
  const slide = (p: Person, other: Person) => {
    place(other, 5, -2);
    place(p, puddle!.x - 1, puddle!.z);
    p.vx = 5;
    run(match, 0.3);
    return p.vx;
  };
  assert.ok(slide(b, a) > slide(a, b) + 1);
  run(match, PUDDLE_LASTS);
  assert.deepEqual(match.zones, []);
});

test('Tiny Grandpa: sends off anyone who comes near while he shakes his cane, and nobody after', () => {
  const { match, a, b } = ready('grandpa', 3.2);
  match.trick('a');
  match.steer('b', -1, 0, 1);
  until(match, () => b.shoved > 0);
  assert.ok(match.tricking(a));
  assert.ok(b.x > 1 && b.vx > 3, `sent off at ${b.vx}`);
  assert.equal(a.shoved, 0);
  until(match, () => !match.tricking(a));
  const { shoved } = b;
  place(b, 1.3, 1);
  run(match, 0.5);
  assert.equal(b.shoved, shoved);
});

test('smaller purse: swallows a rival, carries them for a second and spits them out in front', () => {
  const { match, a, b } = ready('purse', -1.4);
  match.trick('a');
  match.tick();
  assert.equal(match.view().players[0]!.holds, 'b');
  const at = match.now;
  // They go where it goes, and can't do anything about it.
  go(match);
  match.steer('b', -1, 0, 1);
  for (const press of ['hop', 'shove', 'trick'] as const) match[press]('b');
  run(match, 0.6);
  assert.ok(a.x > 1);
  assert.deepEqual([b.x, b.z, b.hops, b.shoves, b.tricks], [a.x, a.z, 0, 0, 0]);
  until(match, () => a.holds === null);
  near(match.now - at, GULP_SECONDS, 0.06);
  assert.equal(b.shoved, 1);
  run(match, 0.3);
  assert.ok(b.x > a.x + 0.5, `${b.x} isn't in front of ${a.x}`);
  // With nobody near, its mouth just shuts.
  const alone = ready('purse', 5);
  alone.match.trick('a');
  run(alone.match, TRICK_STATS.purse.lasts + 0.1);
  assert.equal(alone.a.holds, null);
  assert.ok(!alone.match.tricking(alone.a));
});

test('smaller purse: a shove, leaving or being grabbed lets out whoever is inside, and they can’t be grabbed until then', () => {
  for (const how of ['shove', 'purse leaves', 'they leave', 'grab'] as const) {
    const { match, a, b } = ready('purse');
    const c = match.find('c')!;
    if (how === 'grab') until(match, () => match.hand?.stage === 'drop');
    place(a, 0, 0);
    place(b, 0.6, 0);
    match.trick('a');
    match.tick();
    assert.equal(a.holds, 'b');
    if (how === 'shove') {
      place(c, -1.3, 0);
      c.yaw = Math.PI / 2;
      match.shove('c');
      match.tick();
      assert.equal(a.shoved, 1);
      assert.equal(b.shoved, 0, 'the purse took it for them');
    }
    if (how === 'purse leaves') match.leave('a');
    if (how === 'they leave') match.leave('b');
    if (how === 'grab') {
      until(match, () => match.hand?.stage === 'lift');
      assert.equal(match.hand!.caught, 'a');
      assert.equal(b.status, 'in');
    }
    assert.equal(a.holds, null, how);
    if (how !== 'they leave') {
      match.hop('b');
      match.tick();
      assert.equal(b.hops, 1, `${how}: they’re free again`);
    }
  }
});

test('smaller purse: only gets the tissue off someone hiding under the pack’s own', () => {
  const { match, a, b } = ready('purse', 1.4, 'tissues');
  match.trick('b');
  match.tick();
  assert.ok(b.hiding);
  match.trick('a');
  match.tick();
  assert.deepEqual([a.holds, b.hiding], [null, false]);
  run(match, 0.5);
  assert.equal(a.holds, null, 'one gulp each time');
});

test('sandwich: the smell drives rivals out of it, but not the sandwich, and clears', () => {
  const { match, a, b } = ready('sandwich', 0.9);
  match.trick('a');
  match.tick();
  assert.equal(match.zones[0]!.kind, 'stink');
  // Even holding toward it.
  match.steer('b', -0.3, 0, 1);
  run(match, 1.2);
  assert.ok(b.x > STINK_SIZE - 0.3, `only driven to ${b.x}`);
  assert.ok(Math.abs(a.x) < 0.8, `it went to ${a.x}`);
  run(match, STINK_LASTS);
  assert.deepEqual(match.zones, []);
  place(b, 1.3, 1);
  match.steer('b', 0, 0, 2);
  run(match, 0.5);
  near(b.x, 1.3, 0.2);
});

test('dentures: chatter off faster, and whoever they nip jumps in the air', () => {
  const far = (trick: boolean) => {
    const { match, a } = ready('dentures', 6);
    place(a, -4, 1.5);
    place(match.find('b')!, 4, -2);
    go(match);
    if (trick) match.trick('a');
    run(match, 1);
    return a.x;
  };
  assert.ok(far(true) > far(false) + 0.8);
  const { match, b } = ready('dentures', 2.5);
  go(match);
  match.trick('a');
  let top = 0;
  until(match, () => {
    top = Math.max(top, b.y - groundAt(b.x, b.z));
    return top > 0.9;
  });
  assert.equal(b.shoved, 1);
});

test('phone: shuffles off by itself, and nobody near it can shove or do tricks until it stops', () => {
  const { match, a, b } = ready('phone', 1.6, 'mint');
  match.trick('a');
  run(match, 0.2);
  assert.ok(match.view().players[1]!.deaf);
  match.shove('b');
  match.trick('b');
  run(match, 0.5);
  assert.deepEqual([b.shoves, b.tricks], [0, 0]);
  // They can still get away.
  match.hop('b');
  match.tick();
  assert.equal(b.hops, 1);
  assert.ok(a.x > 1.5, `only shuffled to ${a.x}`);
  until(match, () => !match.tricking(a));
  run(match, RING_AFTER + 0.05);
  assert.ok(Math.abs(a.vx) < 0.5, 'it’s stopped');
  assert.ok(!match.view().players[1]!.deaf);
  match.trick('b');
  match.tick();
  assert.equal(b.tricks, 1);
});

test('a wrong rival moved into the hand by a trick scores just like a shove', () => {
  // Each starts with the rival out of the hand's reach, and does its trick this long before it closes in the middle.
  for (const [kind, from, gap, before, way] of [['mint', 4.2, -1.2, 0.7, 0], ['coin', -4.6, 1.6, 0.8, 1], ['gum', 2.6, 1.3, 1, -1],
    ['goldfish', 4, -1.2, 0.7, 0], ['grandpa', 3.8, -1.2, 0.6, 0], ['purse', 3.6, 1.2, 1.4, -0.05], ['sandwich', 3, -0.8, 0.9, 0], ['dentures', -4, 1.6, 0.8, 1]] as const) {
    const { match, a, b } = ready(kind, 5);
    until(match, () => match.hand?.stage === 'shadow' && match.hand.ends + DROP_SECONDS - match.now <= before + 0.001);
    place(a, from, 0);
    place(b, from + gap, 0);
    assert.ok(Math.abs(b.x) > HAND_REACH);
    match.steer('a', way, 0, 1);
    match.trick('a');
    until(match, () => match.hand?.stage === 'lift');
    assert.equal(match.hand!.caught, 'b', `${kind} left them at ${b.x}, and is at ${a.x}`);
    assert.equal(a.score, SHOVE_POINTS, kind);
  }
});

test('gum lets go, but its pull still counts for the next couple of seconds', () => {
  const { match, a, b } = ready('gum', 1.3);
  until(match, () => match.hand?.stage === 'shadow' && match.hand.ends - match.now < 1);
  place(a, 4, 0);
  place(b, 2.8, 0);
  match.trick('a');
  match.tick();
  assert.equal(a.pulls, 'b');
  match.tick();
  a.pulls = null;
  a.trickUntil = 0;
  place(a, 5, -2);
  until(match, () => {
    place(b, 0, 0);
    return match.hand?.stage === 'lift';
  });
  assert.equal(match.hand!.caught, 'b');
  assert.equal(a.score, SHOVE_POINTS);
});
