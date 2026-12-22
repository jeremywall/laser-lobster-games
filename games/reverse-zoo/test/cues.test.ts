import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cuesFor } from '../src/cues.ts';
import type { State } from '../src/shared.ts';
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
  assert.deepEqual(heard(before, match.view()), ['win']);
});
