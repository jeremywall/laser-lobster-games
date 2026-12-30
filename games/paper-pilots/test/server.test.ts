import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameContext } from '@lobster/game-sdk';
import { testPicks } from '../src/match.ts';
import { AREAS, isOrder } from '../src/office.ts';
import { game } from '../src/server.ts';
import type { State } from '../src/shared.ts';
import { SURPRISES } from '../src/surprise.ts';
import { PICK_SECONDS, READY_SECONDS } from '../src/tuning.ts';
import { dice } from './help.ts';

function start(options: Record<string, string> = { races: '3' }, players: GameContext['players'] = [{ id: 'a', name: 'A', color: '#f00' }, { id: 'b', name: 'B', color: '#00f' }], testOptions: Record<string, string> = {}) {
  let check = () => {};
  let winners: string[] | null = null;
  const ctx: GameContext = {
    players, hostId: 'a', testOptions, options,
    sync() {}, after: () => () => {}, every: (_ms, fn) => { check = fn; return () => {}; }, finish: (result) => { winners = result.winnerIds; },
  };
  const g = game.create(ctx);
  return { g, check: () => check(), view: () => g.view('a') as State, winners: () => winners };
}

test('nonsense from a browser is ignored', () => {
  const { g, view } = start();
  const before = JSON.stringify(view());
  for (const action of [
    null, undefined, 7, 'fly', [], {}, { fly: 'up' }, { fly: [1, 1] }, { fly: [NaN, 0, 0] }, { fly: [Infinity, 0, 0], n: 1 }, { fly: [1, 1, '1'] },
    { fold: 'dart' }, { fold: -1 }, { fold: 4 }, { fold: 1.5 }, { fold: null }, { paper: 6 }, { paper: -1 }, { paper: 'pizza' }, { throw: 1 }, { throw: 'true' }, { throw: true },
  ]) {
    g.onAction('a', action);
    g.onAction('nobody', action);
  }
  assert.equal(JSON.stringify(view()), before);
});

test('it runs on the clock and does what players ask', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  t.mock.method(Math, 'random', dice(5));
  const { g, check, view, winners } = start();
  g.onAction('a', { fold: 3 });
  g.onAction('a', { paper: 4 });
  assert.equal(view().planes[0]!.fold, 3);
  assert.equal(view().planes[0]!.paper, 4);
  const tick = (until: () => boolean) => { for (; !until() && now < 1_200_000; now += 10) check(); };
  tick(() => view().phase === 'race');
  assert.ok(Math.abs(now - (PICK_SECONDS + READY_SECONDS) * 1000) < 100, `it began at ${now}`);
  // Way over the limit counts as flat out.
  g.onAction('b', { fly: [99, 0, 0], n: 3 });
  const at = now;
  tick(() => now > at + 1000);
  const after = view().planes[1]!;
  assert.ok(after.yaw < -0.8 && after.yaw > -2, `${after.yaw}`);
  assert.equal(after.seen, 3);
  g.onPlayerLeave!('b');
  assert.equal(view().planes.length, 1);
  tick(() => winners() !== null);
  assert.deepEqual(winners(), ['a']);
});

test('bots fly for anyone who is one, and nobody else', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  t.mock.method(Math, 'random', dice(6));
  const { check, view } = start(undefined, [{ id: 'a', name: 'A', color: '#f00' }, { id: 'b', name: 'B', color: '#00f', isBot: true }]);
  for (; now < (PICK_SECONDS + READY_SECONDS + 20) * 1000; now += 10) check();
  const [a, b] = view().planes;
  assert.ok(b!.far > 120, `${b!.far}`);
  assert.ok(a!.far < b!.far && b!.seen === 0);
  assert.equal(game.manifest.bots, true);
});

test('the host picks three races or five, and it is only on beta', () => {
  assert.equal(start().view().races, 3);
  assert.equal(start({ races: '5' }).view().races, 5);
  assert.deepEqual(game.manifest.options![0]!.choices.map((c) => c.value), ['3', '5']);
  assert.equal(game.manifest.testOnly, true);
  assert.deepEqual([game.manifest.minPlayers, game.manifest.maxPlayers], [1, 8]);
});

test('the host picks how good the bots are, on every site, and it is Normal unless they do', () => {
  const pick = game.manifest.options!.find((o) => o.key === 'botSkill')!;
  assert.equal(pick.label, 'Bot skill');
  assert.deepEqual(pick.choices, [{ value: 'normal', label: 'Normal' }, { value: 'easy', label: 'Easy' }, { value: 'hard', label: 'Hard' }]);
  assert.ok(!game.manifest.testOptions!.some((o) => o.key === 'botSkill'));
});

test('the bot skill the host picks is how the bots fly', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const how = (botSkill: string) => {
    now = 0;
    const random = t.mock.method(Math, 'random', dice(7));
    const { check, view } = start({ races: '3', botSkill }, [{ id: 'b', name: 'B', color: '#00f', isBot: true }]);
    for (; now < (PICK_SECONDS + READY_SECONDS + 20) * 1000; now += 10) check();
    random.mock.restore();
    return JSON.stringify(view().planes);
  };
  const [easy, normal, hard] = ['easy', 'normal', 'hard'].map(how);
  assert.equal(new Set([easy, normal, hard]).size, 3);
  assert.equal(how('nonsense'), normal);
});

test('the beta test options pick the first and last areas, and a surprise', () => {
  const options = game.manifest.testOptions!;
  assert.deepEqual(options.map((o) => o.key), ['first', 'last', 'surprise']);
  for (const [i, area] of AREAS.entries()) {
    for (const o of options.slice(0, 2)) assert.ok(o.choices.some((c) => c.value === area), area);
    const last = AREAS[(i + 2) % AREAS.length]!;
    const { order } = start(undefined, undefined, { first: area, last }).view();
    assert.deepEqual([order[0], order[4]], [i, AREAS.indexOf(last)]);
    assert.ok(isOrder(order));
    assert.ok(isOrder(start(undefined, undefined, { first: area, last: area }).view().order), 'even the same one twice');
  }
  for (const kind of SURPRISES) {
    assert.ok(options[2]!.choices.some((c) => c.value === kind));
    assert.deepEqual(start(undefined, undefined, { surprise: kind }).view().surprises, [{ kind, section: 1, at: null }]);
  }
  assert.deepEqual(start(undefined, undefined, { surprise: 'never' }).view().surprises, []);
  // The first choice of each is normal play.
  const usual = Object.fromEntries(options.map((o) => [o.key, o.choices[0]!.value]));
  assert.deepEqual(testPicks(usual), { first: undefined, last: undefined, surprise: undefined });
});
