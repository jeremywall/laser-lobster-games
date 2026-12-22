import assert from 'node:assert/strict';
import { test } from 'node:test';
import { manifest } from '../src/manifest.ts';
import { Match } from '../src/match.ts';
import { distance } from '../src/room.ts';
import { daysFor } from '../src/shared.ts';
import {
  BURST, DAY_SECONDS, FIRST_READY_SECONDS, PEANUT_LASTS, propCount, RIGHT_SECONDS, SAFE_SECONDS, SCORES_SECONDS, SHOVE_SPILLS,
  SHOVE_WAIT, SIGN_GAP, SIGN_SECONDS, STUN_SECONDS, THROW_SECONDS, TRICKLE_EVERY,
} from '../src/tuning.ts';
import { ids, placeProp, playing, put, run, seeded, withSign } from './help.ts';

const HALF = RIGHT_SECONDS;

// --- Moving and posing ---

test('nobody can move until the day starts', () => {
  const match = new Match(ids(2), { random: seeded() });
  const { x, z } = match.players[0]!;
  match.steer('p1', 1, 0, 1);
  match.pose('p1', 'dance');
  run(match, 1);
  assert.deepEqual([match.players[0]!.x, match.players[0]!.z, match.players[0]!.pose], [x, z, null]);
  run(match, FIRST_READY_SECONDS);
  assert.equal(match.phase, 'play');
});

test('sitting, dancing, waving and lying down last until you move, and jumping until you stop it', () => {
  const match = playing();
  const [p] = match.players;
  for (const pose of ['sit', 'dance', 'wave', 'lie'] as const) {
    match.steer('p1', 1, 0, 0);
    match.pose('p1', pose);
    run(match, 0.6);
    assert.equal(p!.pose, pose, 'striking a pose stops you walking');
    match.steer('p1', 0, 1, 0);
    match.tick();
    assert.equal(p!.pose, null);
  }
  match.pose('p1', 'jump');
  match.steer('p1', 1, 0, 0);
  run(match, 0.5);
  assert.equal(p!.pose, 'jump', 'you can walk while jumping');
  match.pose('p1', null);
  assert.equal(p!.pose, null);
});

// --- Props ---

test('you hold one prop at a time, and it comes with you until you put it down', () => {
  const match = playing();
  const p = put(match.players[0]!, 0, 0);
  const shoe = placeProp(match, 'shoe', 0.5, 0);
  placeProp(match, 'banana', -0.8, 0);
  match.grab('p1');
  assert.equal(match.heldBy(p), shoe, 'the nearest');
  match.steer('p1', 0, 1, 0);
  run(match, 0.5);
  assert.deepEqual([shoe.x, shoe.z], [p.x, p.z]);
  match.grab('p1');
  assert.equal(shoe.by, null);
  assert.equal(match.heldBy(p), undefined);
  assert.ok(shoe.z > p.z, 'in front of them');
});

test('what someone else is holding, or is too far away, can’t be grabbed', () => {
  const match = playing();
  put(match.players[0]!, 0, 0);
  for (const prop of match.props) Object.assign(prop, { x: 5, z: 3 });
  placeProp(match, 'shoe', 0.5, 0, 'p2');
  match.grab('p1');
  assert.equal(match.heldBy(match.players[0]!), undefined);
});

test('a player leaving puts down what they were holding', () => {
  const match = playing(3);
  const p = put(match.players[0]!, 3, 1);
  const duck = placeProp(match, 'duck', 3, 1, 'p1');
  match.leave('p1');
  assert.equal(duck.by, null);
  assert.ok(match.props.includes(duck));
  assert.ok(distance(duck, p) < 0.01);
  put(match.players[0]!, 3, 1.5);
  match.grab('p2');
  assert.equal(duck.by, 'p2');
});

test('extra props come for a sign, and are tidied away later, but not out of anyone’s hands', () => {
  const match = withSign('one-shoe', 6);
  const shoes = () => match.props.filter((p) => p.kind === 'shoe').length;
  assert.equal(shoes(), propCount(6));
  for (const p of match.props.filter((s) => s.kind === 'shoe').slice(0, 2)) p.by = p.id % 2 ? 'p1' : 'p2';
  run(match, SIGN_SECONDS + SIGN_GAP + 0.1);
  assert.ok(match.sign);
  assert.ok(match.props.filter((p) => p.kind === 'shoe' && p.by).length >= 1);
  for (const kind of ['lamp', 'phone', 'shoe', 'pillow', 'toaster', 'umbrella', 'banana', 'duck']) {
    assert.ok(match.props.some((p) => p.kind === kind), `there's still a ${kind}`);
  }
});

// --- Doing it right ---

test('it counts after exactly half a second, and stopping starts the half second again', () => {
  const match = withSign('wave');
  const [p] = match.players;
  match.pose('p1', 'wave');
  run(match, HALF - 0.05);
  assert.equal(p!.doing, false);
  assert.equal(match.peanuts.length, 0);
  match.pose('p1', 'dance');
  match.tick();
  match.pose('p1', 'wave');
  run(match, HALF - 0.05);
  assert.equal(p!.doing, false);
  match.tick();
  assert.equal(p!.doing, true);
  assert.equal(match.view().players[0]!.doing, true);
  match.steer('p1', 1, 0, 0);
  match.tick();
  assert.equal(p!.doing, false);
});

test('the first gets a burst, and then everyone doing it gets a trickle', () => {
  const match = withSign('wave');
  const [a, b] = match.players;
  match.pose('p1', 'wave');
  run(match, HALF);
  assert.equal(match.peanuts.length, BURST);
  assert.equal(a!.firsts, 1);
  match.pose('p2', 'wave');
  run(match, HALF);
  assert.equal(match.peanuts.length, BURST, 'being second gets no burst');
  assert.equal(b!.firsts, 0);
  let thrown = match.peanuts.length;
  let last = Math.max(...match.peanuts.map((n) => n.id));
  for (let i = 0; i < Math.round((TRICKLE_EVERY * 2) / 0.05); i++) {
    match.tick();
    const fresh = match.peanuts.filter((n) => n.id > last);
    thrown += fresh.length;
    last = Math.max(last, ...fresh.map((n) => n.id));
  }
  assert.equal(thrown, BURST + 4, 'two each');
});

test('two people who get there at the same moment were both first', () => {
  const match = withSign('wave', 3);
  match.pose('p1', 'wave');
  match.pose('p2', 'wave');
  run(match, HALF);
  assert.deepEqual(match.players.map((p) => p.firsts), [1, 1, 0]);
  assert.equal(match.peanuts.length, BURST * 2);
});

test('nothing counts between signs', () => {
  const match = withSign('wave');
  match.pose('p1', 'wave');
  run(match, SIGN_SECONDS + 0.05);
  assert.equal(match.sign, null);
  assert.equal(match.players[0]!.doing, false);
  assert.equal(match.view().sign, null);
});

// --- Peanuts ---

test('peanuts land near whoever earned them, and inside the room', () => {
  const match = withSign('wave');
  const p = put(match.players[0]!, 5.4, 3.4);
  match.pose('p1', 'wave');
  run(match, HALF);
  for (const nut of match.peanuts) {
    assert.ok(distance(nut, p) < 2.5, `${nut.x}, ${nut.z}`);
    assert.ok(Math.abs(nut.x) < 6 && Math.abs(nut.z) < 4);
  }
});

test('anyone can steal a peanut by walking over it, once it lands', () => {
  const match = withSign('wave');
  put(match.players[0]!, -3, 2.5);
  const thief = put(match.players[1]!, 4, 1);
  match.pose('p1', 'wave');
  run(match, HALF);
  const [nut] = match.peanuts;
  match.peanuts = [Object.assign(nut!, { x: 4, z: 1 })];
  run(match, THROW_SECONDS - 0.1);
  assert.equal(thief.score, 0, 'still in the air');
  run(match, 0.15);
  assert.deepEqual([thief.score, thief.today], [1, 1]);
  assert.equal(match.peanuts.includes(nut!), false);
  assert.equal(match.players[0]!.score, 0);
});

test('peanuts nobody picks up vanish', () => {
  const match = withSign('wave');
  put(match.players[0]!, -3, 2.5);
  put(match.players[1]!, -3, -1.5);
  match.pose('p1', 'wave');
  run(match, HALF);
  match.pose('p1', null);
  for (const nut of match.peanuts) Object.assign(nut, { x: 5, z: 3 });
  run(match, THROW_SECONDS + PEANUT_LASTS - 0.1);
  assert.equal(match.peanuts.length, BURST);
  run(match, 0.15);
  assert.equal(match.peanuts.length, 0);
});

// --- Shoving ---

/** Player 1 facing player 2, a meter away. */
function faceOff(match: Match) {
  return [put(match.players[0]!, 0, 0, Math.PI / 2), put(match.players[1]!, 1, 0)] as const;
}

test('a shove knocks someone back, out of their pose, and makes them drop their prop and a few of today’s peanuts', () => {
  const match = withSign('lamp-dance');
  const [, rival] = faceOff(match);
  const lamp = placeProp(match, 'lamp', 1, 0, 'p2');
  match.pose('p2', 'dance');
  rival.score = 20;
  rival.today = 10;
  match.shove('p1');
  match.tick();
  assert.equal(rival.shoved, 1);
  assert.equal(rival.pose, null);
  assert.equal(lamp.by, null);
  assert.deepEqual([rival.score, rival.today], [20 - SHOVE_SPILLS, 10 - SHOVE_SPILLS]);
  assert.equal(match.peanuts.length, SHOVE_SPILLS);
  match.steer('p2', -1, 0, 0);
  match.pose('p2', 'wave');
  match.grab('p2');
  run(match, STUN_SECONDS - 0.1);
  assert.ok(rival.x > 1.5, `only slid to ${rival.x}`);
  assert.deepEqual([rival.pose, match.heldBy(rival)], [null, undefined], 'they can’t do anything yet');
});

test('only today’s peanuts can be knocked out of someone', () => {
  const match = playing();
  const [, rival] = faceOff(match);
  rival.score = 20;
  rival.today = 1;
  match.shove('p1');
  match.tick();
  assert.deepEqual([rival.score, rival.today, match.peanuts.length], [19, 0, 1]);
});

test('there’s a wait between shoves, and a safe moment after being shoved', () => {
  const match = playing();
  const [p, rival] = faceOff(match);
  const again = () => {
    put(p, 0, 0, Math.PI / 2);
    put(rival, 1, 0);
    match.shove('p1');
    match.tick();
  };
  again();
  assert.deepEqual([p.shoves, rival.shoved], [1, 1]);
  run(match, 0.5);
  again();
  assert.equal(p.shoves, 1, 'too soon');
  run(match, SHOVE_WAIT - 0.5);
  again();
  assert.deepEqual([p.shoves, rival.shoved], [2, 1], 'they’re still safe');
  run(match, STUN_SECONDS + SAFE_SECONDS);
  again();
  assert.deepEqual([p.shoves, rival.shoved], [3, 2]);
});

test('a shove misses anyone behind you or out of reach, and hits only the nearest', () => {
  const match = playing(4);
  const [a, b, c, d] = match.players;
  put(a!, 0, 0, Math.PI / 2);
  put(b!, -1, 0);
  put(c!, 1, 0);
  put(d!, 1.2, 0.9);
  match.shove('p1');
  match.tick();
  assert.deepEqual([b!.shoved, c!.shoved, d!.shoved], [0, 1, 0]);
});

test('two people can shove each other at once', () => {
  const match = playing();
  const [a, b] = faceOff(match);
  b.yaw = -Math.PI / 2;
  match.shove('p1');
  match.shove('p2');
  match.tick();
  assert.deepEqual([a.shoved, b.shoved], [1, 1]);
});

// --- Days and winning ---

test('the host can pick 3 or 5 days, and 3 is the default', () => {
  const [option] = manifest.options!;
  assert.deepEqual(option!.choices.map((c) => daysFor(c.value)), [3, 5]);
  for (const pick of [undefined, '4', 5, 'lots']) assert.equal(daysFor(pick), 3);
  assert.equal(new Match(ids(2)).days, 3);
});

test('days follow each other with the scores in between, and scores carry over', () => {
  const match = playing(2);
  match.players[0]!.score = 7;
  match.players[0]!.today = 7;
  run(match, DAY_SECONDS);
  assert.equal(match.phase, 'scores');
  assert.equal(match.view().players[0]!.today, 7);
  run(match, SCORES_SECONDS);
  assert.deepEqual([match.phase, match.day], ['ready', 2]);
  assert.deepEqual([match.players[0]!.score, match.players[0]!.today], [7, 0]);
  assert.equal(match.props.length, 8);
  assert.ok(match.props.every((p) => p.by === null));
});

test('the most peanuts wins, and a tie is a shared win', () => {
  for (const [scores, winners] of [[[5, 9, 2], ['p2']], [[9, 9, 2], ['p1', 'p2']]] as const) {
    const match = playing(3);
    while (match.phase !== 'over') {
      match.tick();
      match.players.forEach((p, i) => { p.score = scores[i]!; });
    }
    assert.equal(match.day, 3);
    assert.deepEqual(match.winners, winners);
    run(match, 11);
    assert.equal(match.finished, true);
  }
});

test('the last player left wins', () => {
  const match = playing(3);
  match.leave('p1');
  assert.equal(match.phase, 'play');
  match.leave('p3');
  assert.deepEqual([match.phase, match.winners], ['over', ['p2']]);
});
