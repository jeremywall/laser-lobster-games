import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameContext, GameManifest } from '@lobster/game-sdk';
import { fly, HANDS_OFF } from '../src/flight.ts';
import { startSpot } from '../src/match.ts';
import { createServer } from '../src/server.ts';
import { HELD } from '../src/shared.ts';
import type { State } from '../src/shared.ts';
import { DONE_SECONDS, PLAY_SECONDS, READY_SECONDS } from '../src/tuning.ts';
import { EMPTY } from './help.ts';

const manifest: GameManifest = { id: 'test', name: 'Test', version: '1.0.0', tagline: '', emoji: '', minPlayers: 1, maxPlayers: 8 };

function start(bots: string[] = []) {
  let check = () => {};
  let winners: string[] | null = null;
  const ctx: GameContext = {
    players: ['a', 'b'].map((id) => ({ id, name: id, color: '#f00', isBot: bots.includes(id) })), hostId: 'a', testOptions: {}, options: {},
    sync() {}, after: () => () => {}, every: (_ms, fn) => { check = fn; return () => {}; }, finish: (result) => { winners = result.winnerIds; },
  };
  const g = createServer(manifest, EMPTY).create(ctx);
  return { g, check: () => check(), view: () => g.view('a') as State, winners: () => winners };
}

test('nonsense from a browser is ignored', () => {
  const { g, view } = start();
  const before = JSON.stringify(view());
  for (const action of [
    null, undefined, 7, 'fly', [], {}, { fly: 'left' }, { fly: [1, 1] }, { fly: [NaN, 0, 0], n: 1 }, { fly: [Infinity, 0, 0], n: 1 },
    { fly: [1, 1, '1'], n: 1 }, { fly: [1, 1, 1.5], n: 1 }, { fly: [1, 1, -1], n: 1 }, { fly: [1, 1, 64], n: 1 }, { press: 'loop' },
    { shots: [[0, 0, 0, 0, 0, 1, 0]] }, { fly: [0, 0, 0], shots: 7 }, { fly: [0, 0, 0], shots: [null, [1, 2], ['0', 0, 0, 0, 0, 1, 0], [0, 0, 0, 0, 0, NaN, 0]] },
  ]) {
    g.onAction('a', action);
    g.onAction('nobody', action);
  }
  assert.equal(JSON.stringify(view()), before);
});

test('a round runs on the clock: in, 4 minutes of flying where you steer, and out', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const { g, check, view, winners } = start();
  const run = (until: () => boolean) => { for (; !until() && now < 1_000_000; now += 10) check(); };
  // Nobody can steer yet.
  g.onAction('a', { fly: [1, 0, 0], n: 1 });
  const { yaw } = view().planes[0]!;
  run(() => view().phase === 'play');
  assert.ok(Math.abs(now - READY_SECONDS * 1000) < 100, `it began at ${now}`);
  assert.ok(Math.abs(view().planes[0]!.yaw - yaw) < 0.01);
  // Way over the limit counts as all the way.
  g.onAction('a', { fly: [-99, 0, 0], n: 3 });
  const at = now;
  run(() => now > at + 1000);
  const mine = view().planes[0]!;
  assert.ok(mine.turn < -1 && mine.turn > -1.4, `turning at ${mine.turn}`);
  assert.equal(mine.seen, 3);
  // A tap shorter than a tick still counts.
  g.onAction('a', { fly: [0, 0, HELD.loop], n: 4 });
  g.onAction('a', { fly: [0, 0, 0], n: 5 });
  run(() => now > at + 1200);
  assert.ok(view().planes[0]!.age > 0);
  g.onPlayerLeave!('b');
  assert.equal(view().planes.length, 1);
  run(() => winners() !== null);
  assert.ok(Math.abs(now - (READY_SECONDS + PLAY_SECONDS + DONE_SECONDS) * 1000) < 200, `it ended at ${now}`);
  // Nobody took anybody down, and the one who's left shares that with nobody.
  assert.deepEqual(winners(), ['a']);
});

test('bots play by themselves, and nobody else does', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const { check, view } = start(['b']);
  let [mine, theirs, shots] = [0, 0, 0];
  for (; now < 40_000; now += 10) {
    check();
    const [a, b] = view().planes;
    mine = Math.max(mine, Math.abs(a!.turn));
    theirs = Math.max(theirs, Math.abs(b!.turn));
    shots = Math.max(shots, a!.health < 100 ? 1 : 0);
  }
  assert.ok(mine < 0.01, `the one who did nothing turned at ${mine}`);
  assert.ok(theirs > 0.5, `the bot only turned at ${theirs}`);
  assert.equal(shots, 1, 'the bot never hit them');
});

test('everyone starts apart, facing the middle', () => {
  const spots = Array.from({ length: 8 }, (_, i) => startSpot(EMPTY, i, 8));
  for (const p of spots) {
    const from = Math.hypot(p.x, p.z);
    for (const q of spots) assert.ok(p === q || Math.hypot(p.x - q.x, p.z - q.z) > 100);
    fly(p, HANDS_OFF, 1, EMPTY);
    assert.ok(Math.hypot(p.x, p.z) < from - 40);
  }
});
