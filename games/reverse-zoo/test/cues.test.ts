import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cuesFor } from '../src/cues.ts';
import { newsFor } from '../src/news.ts';
import { door, trough } from '../src/room.ts';
import type { State } from '../src/shared.ts';
import { POUR_SECONDS } from '../src/tuning.ts';
import { placeProp, playing, put, run, withSign } from './help.ts';

/** What this player hears between two moments. */
const heard = (before: State, after: State, me = 'p1') => cuesFor(before, after, me).sort();

test('a sign going up and coming down', () => {
  const match = playing();
  const before = match.view();
  while (!match.sign) match.tick();
  const up = match.view();
  assert.deepEqual(heard(before, up), ['sign']);
  while (match.sign) match.tick();
  assert.deepEqual(heard(up, match.view()), ['signGone']);
});

test('the crowd cheers whoever is first, and you hear when you get it right yourself', () => {
  const match = withSign('wave');
  const before = match.view();
  match.pose('p2', 'wave');
  run(match, 0.5);
  const first = match.view();
  assert.deepEqual(heard(before, first), ['cheer']);
  assert.deepEqual(heard(before, first, 'p2'), ['cheer', 'first']);
  match.pose('p1', 'wave');
  run(match, 0.5);
  assert.deepEqual(heard(first, match.view()), ['right']);
});

test('shoving, dropping, grabbing and picking up', () => {
  const match = playing();
  put(match.players[0]!, 0, 0, Math.PI / 2);
  put(match.players[1]!, 1, 0);
  placeProp(match, 'duck', 1, 0, 'p2');
  const before = match.view();
  match.shove('p1');
  match.tick();
  const after = match.view();
  assert.deepEqual(heard(before, after), ['hit']);
  assert.deepEqual(heard(before, after, 'p2'), ['drop', 'ouch', 'shoveFar']);
  match.players[0]!.score++;
  const duck = match.props.find((p) => p.kind === 'duck')!;
  Object.assign(duck, { x: 0.1, z: 0 });
  for (const p of match.props) if (p !== duck) p.x = 5;
  match.grab('p1');
  assert.deepEqual(heard(after, match.view()), ['grab', 'pick']);
});

test('the winner hears the win jingle, and nobody hears a prop drop as the day ends', () => {
  const match = playing();
  placeProp(match, 'duck', 1, 0, 'p1');
  const before = match.view();
  match.leave('p2');
  assert.deepEqual(heard(before, match.view()), ['shop', 'win']);
});

/** What each player is told between two moments. */
const told = (before: State, after: State, me = 'p1') => newsFor(before, after, me, (id) => id.toUpperCase());

test('the gorilla knocking, catching someone and taking them to the chair', () => {
  const match = playing(2);
  let before = match.view();
  match.gorilla.come({ stays: 9 });
  let after = match.view();
  assert.deepEqual(heard(before, after), ['knock']);
  assert.match(told(before, after)!.text, /gorilla/);
  while (match.gorilla.does !== 'look') match.tick();
  before = match.view();
  match.gorilla.catches(match.players[1]!);
  after = match.view();
  assert.deepEqual(heard(before, after), ['caught']);
  assert.match(told(before, after)!.text, /P2/);
  assert.equal(told(before, after, 'p2')!.isYours, true);
  while (match.players[1]!.out !== 'chair') match.tick();
  assert.ok(heard(after, match.view()).includes('chair'));
});

test('a monkey peeking out and swapping the sign', () => {
  const match = withSign('wave');
  const before = match.view();
  match.swapAt = match.now + 0.5;
  match.tick();
  const peeking = match.view();
  assert.deepEqual(heard(before, peeking), ['monkey']);
  assert.equal(told(before, peeking), null, 'the news waits for the swap');
  run(match, 0.5);
  assert.deepEqual(heard(peeking, match.view()), ['sign']);
  assert.match(told(peeking, match.view())!.text, /monkey/);
});

test('feeding time, and the gasp when someone stops', () => {
  const match = playing(2);
  match.nextSignAt = Infinity;
  const before = match.view();
  match.startFeeding();
  const up = match.view();
  assert.deepEqual(heard(before, up), ['feed']);
  put(match.players[0]!, trough.x0 - 0.6, 1.5);
  put(match.players[1]!, -3, 3);
  match.hold('p1', true);
  run(match, POUR_SECONDS + 0.2);
  const eating = match.view();
  assert.ok(heard(up, eating).includes('slop'));
  match.hold('p1', false);
  match.tick();
  assert.deepEqual(heard(eating, match.view()), ['yuck']);
  assert.deepEqual(heard(eating, match.view(), 'p2'), ['gasp']);
});

test('the keys being dropped, picked up, got to the door and taken back', () => {
  const match = playing(2);
  match.nextSignAt = Infinity;
  const before = match.view();
  match.dropKeys({ x: 0, z: 0 });
  const dropped = match.view();
  assert.deepEqual(heard(before, dropped), ['keys']);
  assert.match(told(before, dropped)!.text, /dropped/);
  match.keys!.by = 'p2';
  const held = match.view();
  assert.deepEqual(heard(dropped, held), ['keys']);
  assert.match(told(dropped, held)!.text, /P2 has the keys/);
  assert.match(told(dropped, held, 'p2')!.text, /You have the keys/);
  const back = { ...held, keys: null };
  assert.deepEqual(heard(held, back), ['keysBack']);
  assert.match(told(held, back)!.text, /took his keys back/);
  put(match.players[1]!, door.x, door.z);
  match.tick();
  const out = match.view();
  assert.deepEqual(heard(held, out), ['escape']);
  assert.match(told(held, out)!.text, /P2 opened the door/);
  assert.match(told(held, out, 'p2')!.text, /You opened the door/);
  match.phaseEnds = match.now;
  match.tick();
  assert.equal(told(out, match.view()), null);
});

test('you hear when you get a partner, and nobody else’s', () => {
  const match = withSign('feet', 3);
  put(match.players[0]!, 0, 3);
  put(match.players[1]!, 1, 3);
  put(match.players[2]!, 5, 3);
  const before = match.view();
  match.pose('p1', 'sit');
  match.pose('p2', 'sit');
  match.tick();
  const after = match.view();
  assert.deepEqual(heard(before, after), ['pair']);
  assert.deepEqual(heard(before, after, 'p3'), []);
});
