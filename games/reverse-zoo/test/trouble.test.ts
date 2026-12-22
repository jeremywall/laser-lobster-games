import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Match } from '../src/match.ts';
import { distance, door, isAtTrough, trough } from '../src/room.ts';
import {
  BURST, DAY_SECONDS, EAT_EVERY, FACE_SECONDS, KEYS_BONUS, KEYS_FLY, KEYS_SECONDS, KEYS_SLOW, KNOCK_SECONDS, POUR_SECONDS, RIGHT_SECONDS,
  SIGN_GAP, SIGN_SECONDS, WALK_SPEED,
} from '../src/tuning.ts';
import { ids, placeProp, playing, put, run, seeded, withSign } from './help.ts';

/** Plans for every day of a lot of games. */
function plans(days: number) {
  const all: { day: number; plan: Match['plan'] }[] = [];
  for (let seed = 1; seed <= 60; seed++) {
    const match = new Match(ids(3), { days, random: seeded(seed * 7919) });
    for (let day = 1; day <= days; day++) {
      all.push({ day, plan: structuredClone(match.plan) });
      while (match.day === day && !match.finished) match.tick();
    }
  }
  return all;
}

test('the first day only has the gorilla, feeding time is once a day after that, and the keys are only on the last', () => {
  for (const days of [3, 5]) {
    const all = plans(days);
    for (const { day, plan } of all) {
      assert.ok(plan.visits.length >= 1);
      if (day === 1) assert.deepEqual([plan.feed, plan.swap], [-1, -1]);
      else assert.ok(plan.feed >= 2 && plan.feed <= 3 && plan.swap !== plan.feed);
      if (day < days) assert.equal(plan.keys, false);
    }
    const last = all.filter((a) => a.day === days);
    const later = all.filter((a) => a.day > 1);
    for (const [some, of] of [[last.filter((a) => a.plan.keys), last], [later.filter((a) => a.plan.swap >= 0), later]] as const) {
      assert.ok(some.length > of.length * 0.4 && some.length < of.length, `${some.length} of ${of.length}`);
    }
  }
});

// --- Signs that change ---

test('a monkey swaps the sign halfway through, and being first counts again', () => {
  const match = playing(2);
  match.plan.swap = 0;
  while (!match.sign) match.tick();
  const old = match.sign;
  put(match.players[0]!, 0, 0);
  put(match.players[1]!, 5, 3);
  match.firstDone = true;
  run(match, SIGN_SECONDS / 2 - 0.5);
  assert.equal(match.sign, old);
  assert.equal(match.view().peek, true, 'the monkey peeks out first');
  run(match, 0.55);
  assert.notEqual(match.sign, old);
  assert.equal(match.swaps, 1);
  const { pose } = match.sign!;
  assert.ok(pose && pose !== old!.pose);
  assert.ok(Math.abs(match.view().sign!.left - SIGN_SECONDS / 2) < 0.1, 'only the time that was left');
  match.pose('p2', pose);
  run(match, RIGHT_SECONDS + 0.1);
  assert.equal(match.players[1]!.firsts, 1);
  assert.equal(match.peanuts.length, BURST);
  run(match, SIGN_SECONDS / 2);
  assert.equal(match.sign, null);
  assert.equal(match.view().peek, false);
});

test('the props the new sign needs turn up, and doing the old one stops counting', () => {
  const match = withSign('lamp-dance', 6);
  const p = put(match.players[0]!, 0, 0);
  placeProp(match, 'lamp', 0, 0, 'p1');
  match.pose('p1', 'dance');
  run(match, 1);
  assert.equal(p.doing, true);
  match.swapSign();
  assert.equal(p.doing, false);
  match.tick();
  assert.equal(p.doing, false);
  const need = match.sign!.hold ?? match.sign!.near;
  if (need) assert.ok(match.props.filter((o) => o.kind === need).length >= 3);
});

// --- Feeding time ---

/** Feeding time with the food in, and player 1 at the trough. */
function dinner(players = 2) {
  const match = playing(players);
  match.nextSignAt = Infinity;
  match.startFeeding();
  const p = put(match.players[0]!, trough.x0 - 0.6, 1.5);
  put(match.players[1]!, -3, 3);
  run(match, POUR_SECONDS);
  return { match, p };
}

test('feeding time takes a sign’s place, and then the signs carry on', () => {
  const match = playing(2);
  match.plan.feed = 1;
  run(match, SIGN_GAP + SIGN_SECONDS + SIGN_GAP + 0.2);
  assert.ok(match.feeding);
  assert.equal(match.sign, null);
  assert.equal(match.view().feeding!.ready, false);
  run(match, POUR_SECONDS);
  assert.equal(match.view().feeding!.ready, true);
  run(match, SIGN_SECONDS - POUR_SECONDS);
  assert.equal(match.feeding, null);
  run(match, SIGN_GAP);
  assert.ok(match.sign);
});

test('holding Grab at the trough eats, which earns more the longer you keep it up', () => {
  const { match, p } = dinner();
  match.hold('p1', true);
  match.tick();
  assert.equal(p.eating, true);
  const thrown = new Set<number>();
  const eat = (seconds: number) => {
    const before = thrown.size;
    for (let t = 0; t < seconds - 0.01; t += 0.05) {
      match.tick();
      for (const n of match.peanuts) thrown.add(n.id);
    }
    return thrown.size - before;
  };
  assert.equal(eat(EAT_EVERY * 2), 2);
  assert.equal(eat(EAT_EVERY * 2), 4, 'two at a time by now');
  const at = [p.x, p.z];
  match.steer('p1', -1, 0, 0);
  match.pose('p1', 'dance');
  run(match, 0.5);
  assert.deepEqual([p.x, p.z, p.pose], [...at, null], 'you stay put until you let go');
});

test('stopping pulls a face, and you can’t eat again until it’s over', () => {
  const { match, p } = dinner();
  match.hold('p1', true);
  run(match, 1);
  match.hold('p1', false);
  match.tick();
  assert.deepEqual([p.eating, p.faces, match.view().players[0]!.face], [false, 1, true]);
  match.hold('p1', true);
  run(match, FACE_SECONDS - 0.2);
  assert.equal(p.eating, false);
  run(match, 0.3);
  assert.equal(p.eating, true);
});

test('being shoved, or shoving, makes you stop', () => {
  for (const who of ['p1', 'p2']) {
    const { match, p } = dinner();
    match.hold('p1', true);
    run(match, 0.5);
    put(match.players[1]!, p.x, p.z + 1, Math.PI);
    match.shove(who);
    match.tick();
    assert.deepEqual([p.eating, p.faces], [false, 1], who);
  }
});

test('nobody eats before the food’s in, away from the trough or after it’s gone, and finishing isn’t making a face', () => {
  const { match, p } = dinner();
  put(p, 0, 0);
  match.hold('p1', true);
  run(match, 0.5);
  assert.equal(isAtTrough(p), false);
  assert.equal(p.eating, false);
  put(p, trough.x0 - 0.6, 1.5);
  match.tick();
  assert.equal(p.eating, true);
  run(match, SIGN_SECONDS);
  assert.deepEqual([match.feeding, p.eating, p.faces], [null, false, 0]);
  const early = playing(2);
  early.startFeeding();
  put(early.players[0]!, trough.x0 - 0.6, 1.5);
  early.hold('p1', true);
  run(early, POUR_SECONDS - 0.1);
  assert.equal(early.players[0]!.eating, false);
});

test('at the trough at feeding time, Grab leaves props alone', () => {
  const { match, p } = dinner();
  const duck = placeProp(match, 'duck', p.x - 0.5, p.z);
  match.grab('p1');
  assert.equal(duck.by, null);
  match.feeding = null;
  match.grab('p1');
  assert.equal(duck.by, 'p1');
});

// --- The escape ---

/** Keys on the floor in the middle, with everyone well away. */
function dropped() {
  const match = playing(3);
  match.nextSignAt = Infinity;
  match.players.forEach((p, i) => put(p, -4 + i, 2.2));
  match.dropKeys({ x: 0, z: 0 });
  run(match, KEYS_FLY);
  return match;
}

test('on the last day the gorilla drops his keys as he goes, well away from the door', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const match = playing(3, 3, seed);
    match.players.forEach((p, i) => put(p, 3.2 + i * 0.9, 3.3));
    match.nextSignAt = Infinity;
    match.plan = { visits: [1, 40], feed: -1, swap: -1, keys: true };
    while (!match.keys) match.tick();
    assert.equal(match.gorilla.does, 'leave');
    assert.ok(distance(match.keys, door) > 4, `${match.keys.x}, ${match.keys.z}`);
    assert.deepEqual(match.plan.visits, [], 'he only comes back for them');
  }
});

test('carrying the keys to the door is worth 15, and the day carries on', () => {
  const match = dropped();
  const p = put(match.players[0]!, 0, 0.5);
  match.tick();
  assert.equal(match.view().keys?.by, 'p1');
  put(p, 0, 0);
  match.steer('p1', 1, 0, 0);
  run(match, 0.5);
  assert.ok(Math.abs(p.x - WALK_SPEED * KEYS_SLOW * 0.5) < 0.01, 'they’re heavy');
  put(p, door.x, door.z + 0.5);
  match.tick();
  assert.deepEqual([p.score, p.today, p.escapes, match.keys], [KEYS_BONUS, KEYS_BONUS, 1, null]);
  run(match, KEYS_SECONDS);
  assert.equal(match.phase, 'play');
  assert.equal(match.gorilla.does, 'away', 'nothing to come back for');
});

test('a shove knocks the keys loose, for anyone to take', () => {
  const match = dropped();
  const [a, b] = match.players;
  put(a!, 0, 0.5);
  match.tick();
  put(a!, 0, 0);
  put(b!, -1, 0, Math.PI / 2);
  match.shove('p2');
  match.tick();
  assert.equal(match.keys!.by, null);
  put(b!, match.keys!.x, match.keys!.z);
  match.tick();
  assert.equal(match.keys!.by, null, 'still in the air');
  put(a!, 5, 3);
  for (let t = 0; t < KEYS_FLY; t += 0.05) {
    put(b!, match.keys!.x, match.keys!.z);
    match.tick();
  }
  assert.equal(match.keys!.by, 'p2');
});

test('after 20 seconds the gorilla comes back for the keys, and takes them from whoever has them', () => {
  for (const held of [false, true]) {
    const match = dropped();
    const p = match.players[0]!;
    if (held) {
      put(p, 0, 0.5);
      match.tick();
    }
    run(match, KEYS_SECONDS - KNOCK_SECONDS - KEYS_FLY - 0.2);
    assert.equal(match.gorilla.does, 'away');
    run(match, 0.3);
    assert.equal(match.gorilla.does, 'knock');
    run(match, KNOCK_SECONDS + 3.5);
    assert.equal(match.keys, null);
    assert.deepEqual([p.escapes, p.out], [0, null]);
    run(match, 6);
    assert.equal(match.gorilla.does, 'away');
  }
});

test('someone leaving with the keys, or getting caught with them, drops them', () => {
  for (const how of ['leave', 'caught']) {
    const match = dropped();
    const p = put(match.players[0]!, 0, 0.5);
    match.tick();
    if (how === 'leave') match.leave('p1');
    else match.stopThem(p);
    assert.equal(match.keys!.by, null, how);
  }
});

test('the keys are dropped at most once a game, and the last day still ends on time', () => {
  for (let seed = 1; seed <= 15; seed++) {
    const match = new Match(ids(3), { random: seeded(seed * 31) });
    let drops = 0;
    let had = false;
    let began = 0;
    while (match.phase !== 'over') {
      const was = match.phase;
      match.tick();
      if (match.phase === 'play' && was !== 'play') began = match.now;
      if (match.keys && !had) {
        drops++;
        assert.equal(match.day, 3);
      }
      had = !!match.keys;
    }
    assert.ok(drops <= 1);
    assert.ok(Math.abs(match.now - began - DAY_SECONDS) < 0.1);
    assert.equal(match.view().keys, null);
  }
});
