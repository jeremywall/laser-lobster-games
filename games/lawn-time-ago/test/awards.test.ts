import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AWARDS, awardsFor } from '../src/awards.ts';
import type { Deeds } from '../src/awards.ts';
import { LAST_AGE } from '../src/history.ts';
import { HURTS } from '../src/physics.ts';
import { auto, course, put, racing, run } from './help.ts';

const deeds = (id: string, more: Partial<Deeds> = {}): Deeds => ({ id, cut: 100, mowed: 0, got: 0, hits: 1, splashes: 0, bumps: 1, ...more });
const given = (list: Deeds[]) => Object.fromEntries(awardsFor(list).map((a) => [a.kind, [a.ids.join(' '), a.n]]));

test('each award goes to whoever did the most of it', () => {
  assert.deepEqual(given([
    deeds('a', { cut: 900 }), deeds('b', { mowed: 4 }), deeds('c', { got: 3 }), deeds('d', { hits: 6 }), deeds('e', { splashes: 2 }), deeds('f', { hits: 0, bumps: 0 }),
  ]), { lawn: ['a', 900], history: ['b', 4], menace: ['c', 3], magnet: ['d', 6], pond: ['e', 2], socks: ['f', 0] });
});

test('two can share one, but if nobody stands out, or nobody did it, there isn’t one', () => {
  const shared = given([deeds('a', { mowed: 2 }), deeds('b', { mowed: 2 }), deeds('c', { mowed: 1 })]);
  assert.deepEqual(shared.history, ['a b', 2]);
  assert.equal(shared.pond, undefined);
  assert.equal(shared.magnet, undefined, 'everyone was hit once');
  assert.deepEqual(awardsFor([]), []);
  assert.deepEqual(given([deeds('a', { cut: 0, hits: 0, bumps: 0 }), deeds('b'), deeds('c', { hits: 3 })]).socks, ['b', 2], 'sitting still doesn’t count');
  assert.equal(given([deeds('a')]).socks, undefined, 'nobody to be cleaner than');
});

test('every award says what it’s for', () => {
  for (const { icon, name, why } of Object.values(AWARDS)) for (const n of [1, 2, 7]) assert.ok(icon && name && why(n));
  assert.equal(AWARDS.pond.why(1), 'fell in once');
  assert.equal(AWARDS.history.why(1), 'mowed 1 spot');
  assert.equal(AWARDS.socks.why(0), 'not a scratch');
});

test('a race counts what everyone got up to, and starts again for the next', () => {
  const match = racing(['a', 'b', 'c'], LAST_AGE, [], [0, 1]);
  match.history.fill('b', 0, 3);
  const { ponds: [pond], track } = course;
  const c = put(match, 'c', 300);
  match.hurt(match.mower('a')!, HURTS.spin, 'egg', 'b');
  match.hurt(c, HURTS.slow, 'vines');
  Object.assign(c, { x: pond.x, z: pond.z, s: pond.s });
  match.tick();
  assert.equal(match.view('a').awards, null);
  put(match, 'a', track.length - 1, 0, 30);
  match.steer('a', 0, 1, false, 1);
  run(match, 40, () => match.phase === 'done', () => auto(match, { a: {} }));
  const awards = Object.fromEntries(match.view('a').awards!.map((x) => [x.kind, x.ids]));
  assert.deepEqual([awards.history, awards.menace, awards.pond], [['b'], ['b'], ['c']]);
  run(match, 30, () => match.race === 1);
  assert.equal(match.awards, null);
  assert.ok(match.mowers.every((m) => m.got === 0 && m.splashes === 0));
});
