import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameContext } from '@lobster/game-sdk';
import { Bot, BOT_SKILLS } from '../src/bot.ts';
import { game } from '../src/server.ts';
import type { State } from '../src/shared.ts';
import { signById } from '../src/signs.ts';

function start(days: string, testOptions: Record<string, string> = {}) {
  const ctx: GameContext = {
    players: [{ id: 'a', name: 'A', color: '#f00' }, { id: 'b', name: 'B', color: '#00f' }],
    hostId: 'a', testOptions, options: { days },
    sync() {}, after: () => () => {}, every: () => () => {}, finish() {},
  };
  return game.create(ctx);
}

test('the lobby option sets how many days there are', () => {
  assert.equal((start('3').view('a') as State).days, 3);
  assert.equal((start('5').view('a') as State).days, 5);
});

test('the test options pick the room and the strangest signs', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  for (const room of ['living', 'office']) assert.equal((start('3', { room }).view('a') as State).room, room);
  assert.ok(['living', 'office'].includes((start('3', { room: 'random' }).view('a') as State).room));
  let check = () => {};
  const g = game.create({
    players: [{ id: 'a', name: 'A', color: '#f00' }, { id: 'b', name: 'B', color: '#00f' }],
    hostId: 'a', testOptions: { signs: 'strange' }, options: { days: '3' },
    sync() {}, after: () => () => {}, every: (_ms, fn) => { check = fn; return () => {}; }, finish() {},
  });
  now = 0;
  while (!(g.view('a') as State).sign && now < 20_000) {
    now += 10;
    check();
  }
  assert.equal(signById((g.view('a') as State).sign?.id)?.level, 3);
});

test('nonsense from a browser is ignored', () => {
  const g = start('3');
  const before = JSON.stringify(g.view('a'));
  for (const action of [null, undefined, 7, 'grab', [], {}, { pose: 'explode' }, { pose: 3 }, { grab: 'yes' }, { hold: 1 }, { hold: 'yes' }, { shove: 1 }, { move: 'left' }, { move: [1] }, { move: [NaN, 0] }, { move: [Infinity, 0], n: 1 }]) {
    g.onAction('a', action);
    g.onAction('nobody', action);
  }
  assert.equal(JSON.stringify(g.view('a')), before);
});

test('bots play by themselves, and the test option brings on the trouble', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  let check = () => {};
  const ctx: GameContext = {
    players: [{ id: 'a', name: 'A', color: '#f00' }, { id: 'b', name: 'B', color: '#00f', isBot: true }],
    hostId: 'a', testOptions: { trouble: 'all' }, options: { days: '3' },
    sync() {}, after: () => () => {}, every: (_ms, fn) => { check = fn; return () => {}; }, finish() {},
  };
  const g = game.create(ctx);
  const bot = () => (g.view('a') as State).players[1]!;
  const from = bot();
  let sawGorilla = false;
  // The furthest the bot gets, not where it ends up: that could be right back where it began.
  let furthest = 0;
  for (; now < 30_000; now += 10) {
    check();
    if ((g.view('a') as State).gorilla) sawGorilla = true;
    furthest = Math.max(furthest, Math.hypot(bot().x - from.x, bot().z - from.z));
  }
  assert.equal((g.view('a') as State).phase, 'play');
  assert.ok(furthest > 0, 'the bot just stood there');
  assert.equal(sawGorilla, true);
  g.onPlayerLeave!('b');
  check();
  assert.deepEqual((g.view('a') as State).winners, ['a']);
});

test('the host picks how good the bots are, on every site, and it’s Normal unless they do', () => {
  const pick = game.manifest.options!.find((o) => o.key === 'botSkill')!;
  assert.equal(pick.label, 'Bot skill');
  assert.deepEqual(pick.choices, [{ value: 'normal', label: 'Normal' }, { value: 'easy', label: 'Easy' }, { value: 'hard', label: 'Hard' }]);
  assert.ok(!game.manifest.testOptions!.some((o) => o.key === 'botSkill'));
});

test('every bot gets the skill the host picked', (t) => {
  const used = (options: Record<string, string>) => {
    let now = 0;
    const clock = t.mock.method(performance, 'now', () => now);
    const skills = new Set<unknown>();
    const think = t.mock.method(Bot.prototype, 'think', function (this: Bot) { skills.add(this.skill); });
    let check = () => {};
    game.create({
      players: ['a', 'b', 'c'].map((id) => ({ id, name: id, color: '#f00', isBot: id !== 'a' })),
      hostId: 'a', testOptions: {}, options,
      sync() {}, after: () => () => {}, every: (_ms, fn) => { check = fn; return () => {}; }, finish() {},
    });
    for (; now < 200; now += 10) check();
    think.mock.restore();
    clock.mock.restore();
    return [...skills];
  };
  for (const botSkill of ['easy', 'normal', 'hard'] as const) assert.deepEqual(used({ days: '3', botSkill }), [BOT_SKILLS[botSkill]]);
  assert.deepEqual(used({ days: '3' }), [BOT_SKILLS.normal]);
});
