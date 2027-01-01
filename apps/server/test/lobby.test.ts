import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import type { GameContext, ServerGame } from '@lobster/game-sdk';
import { cleanCode, cleanName, COLORS, parseClientMessage } from '@lobster/protocol';
import type { ServerMessage, LobbySnapshot } from '@lobster/protocol';
import { game as bonkRoyale } from '@lobster/bonk-royale/server';
import { game as bonkRoyaleZ } from '@lobster/bonk-royale-z/server';
import { game as bubbleZap } from '@lobster/bubble-zap/server';
import { game as inputTest } from '@lobster/input-test/server';
import { Hub } from '../src/hub.ts';
import type { Session } from '../src/hub.ts';
import { HOST_GRACE_MS, LEAVE_GRACE_MS, pickTestOptions } from '../src/lobby.ts';

/** A game that shows each player a secret, and breaks when told to. */
let ctx: GameContext;
let ticks = 0;
const testGame: ServerGame = {
  manifest: {
    id: 'test', name: 'Test', version: '1.0.0', tagline: '', emoji: '', minPlayers: 2, maxPlayers: 8,
    testOptions: [
      { key: 'boss', label: 'Boss', choices: [{ value: 'random', label: 'Random' }, { value: 'always', label: 'Always' }] },
      {
        key: 'lava', label: 'Lava', choices: [{ value: 'random', label: 'Random' }, { value: 'always', label: 'Always' }],
        needs: { key: 'boss', values: ['always'] },
      },
    ],
  },
  create(context) {
    ctx = context;
    ctx.every(1_000, () => { ticks++; });
    return {
      view: (id) => ({ secretFor: id }),
      onAction: () => { throw new Error('test game broke on purpose'); },
    };
  },
};

let hub: Hub;
beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  // Bubble Zap is archived (beta only); the lobby tests just need a real game, so show it here.
  const zap = { ...bubbleZap, manifest: { ...bubbleZap.manifest, testOnly: false } };
  hub = new Hub([testGame, zap]);
  ticks = 0;
});

/** A pretend browser. */
class Friend {
  inbox: ServerMessage[] = [];
  session: Session;
  constructor(ip = '1.1.1.1') {
    this.session = {
      ip,
      seat: null,
      conn: {
        send: (m) => {
          if (m.type === 'left') this.session.seat = null;
          this.inbox.push(structuredClone(m));
        },
      },
    };
  }
  do(message: Parameters<Hub['handle']>[1]) { hub.handle(this.session, message); return this; }
  last<T extends ServerMessage['type']>(type: T) {
    return this.inbox.findLast((m) => m.type === type) as Extract<ServerMessage, { type: T }> | undefined;
  }
  get lobby(): LobbySnapshot { return this.last('lobby')!.lobby; }
  get me() { return this.last('welcome')!; }
  get error() { return this.last('error')?.code; }
  drop() { hub.disconnect(this.session); }
}

const host = (name = 'Claws') => new Friend().do({ type: 'create', name, color: COLORS[0] });
const join = (code: string, name = 'Pinchy', color: string = COLORS[1]) =>
  new Friend().do({ type: 'join', code, name, color });

test('friends join with the code and everyone sees each other', () => {
  const a = host();
  const b = join(a.lobby.code.toLowerCase().replace('-', ' '));
  assert.deepEqual(a.lobby.players.map((p) => p.name), ['Claws', 'Pinchy']);
  assert.deepEqual(a.lobby, b.lobby);
  assert.equal(a.lobby.hostId, a.me.you);
});

test('player tokens are only ever sent to their owner', () => {
  const a = host();
  const b = join(a.lobby.code);
  assert.ok(!JSON.stringify(b.inbox).includes(a.me.token));
  assert.ok(!JSON.stringify(a.inbox).includes(b.me.token));
});

test('two players never share a color, and a ninth is turned away', () => {
  const a = host();
  for (let i = 0; i < 7; i++) join(a.lobby.code, `P${i}`, COLORS[0]);
  assert.equal(new Set(a.lobby.players.map((p) => p.color)).size, 8);
  assert.equal(join(a.lobby.code).error, 'lobby-full');
});

test('rude nicknames are refused, not changed, when creating or joining', () => {
  const rude = host('sh1t');
  assert.equal(rude.error, 'rude-name');
  assert.equal(rude.session.seat, null);
  assert.equal(host('').error, 'bad-name');
  const a = host();
  const b = join(a.lobby.code, 'f.u.c.k');
  assert.equal(b.error, 'rude-name');
  assert.equal(b.session.seat, null);
  assert.deepEqual(a.lobby.players.map((p) => p.name), ['Claws']);
  join(a.lobby.code, 'Pussycat');
  assert.deepEqual(a.lobby.players.map((p) => p.name), ['Claws', 'Pussycat']);
});

test('wrong codes are refused, then blocked after too many guesses', () => {
  const a = host();
  const stranger = new Friend('6.6.6.6');
  const guess = (code: string) => stranger.do({ type: 'join', code, name: 'X', color: '' }).error;
  assert.equal(guess('hello'), 'bad-code');
  for (let i = 0; i < 15; i++) assert.equal(guess('NOPE-0000'), 'no-lobby');
  assert.equal(guess(a.lobby.code), 'slow-down');
  assert.equal(join(a.lobby.code).error, undefined);
  mock.timers.tick(60_000);
  guess(a.lobby.code);
  assert.equal(a.lobby.players.length, 3);
});

test('only the host can lock, kick, start, or end', () => {
  const a = host();
  const b = join(a.lobby.code);
  b.do({ type: 'lock', locked: true }).do({ type: 'kick', playerId: a.me.you })
    .do({ type: 'start', gameId: 'test' });
  assert.equal(a.lobby.locked, false);
  assert.equal(a.lobby.players.length, 2);
  assert.equal(a.lobby.game, null);
  a.do({ type: 'start', gameId: 'test' });
  b.do({ type: 'endGame' });
  assert.ok(a.lobby.game);
});

test('a kicked player cannot come back with the code or their old token', () => {
  const a = host();
  const b = join(a.lobby.code);
  a.do({ type: 'kick', playerId: b.me.you });
  assert.equal(b.last('left')?.reason, 'kicked');
  assert.equal(join(a.lobby.code).error, 'lobby-locked');
  const again = new Friend().do({ type: 'resume', code: a.lobby.code, token: b.me.token });
  assert.equal(again.error, 'no-lobby');
});

test('refreshing keeps your spot, and the host stays host', () => {
  const a = host();
  const b = join(a.lobby.code);
  a.drop();
  assert.equal(b.lobby.players[0]!.connected, false);
  mock.timers.tick(HOST_GRACE_MS - 1);
  const back = new Friend().do({ type: 'resume', code: a.lobby.code, token: a.me.token });
  mock.timers.tick(LEAVE_GRACE_MS);
  assert.equal(back.me.you, a.me.you);
  assert.equal(b.lobby.hostId, a.me.you);
  assert.equal(b.lobby.players.length, 2);
});

test('a missing host is replaced, then removed', () => {
  const a = host();
  const b = join(a.lobby.code);
  a.drop();
  mock.timers.tick(HOST_GRACE_MS);
  assert.equal(b.lobby.hostId, b.me.you);
  mock.timers.tick(LEAVE_GRACE_MS);
  assert.equal(b.lobby.players.length, 1);
});

test('a game is told who started it, even when they aren’t first in the list, and it stays the same all round', () => {
  const a = host();
  const b = join(a.lobby.code);
  join(a.lobby.code, 'Coral');
  a.drop();
  mock.timers.tick(HOST_GRACE_MS);
  assert.equal(b.lobby.hostId, b.me.you);
  const back = new Friend().do({ type: 'resume', code: a.me.code, token: a.me.token });
  b.do({ type: 'start', gameId: 'test' });
  assert.equal(ctx.players[0]!.id, back.me.you);
  assert.equal(ctx.hostId, b.me.you);
  b.do({ type: 'leave' });
  assert.notEqual(back.lobby.hostId, b.me.you);
  assert.equal(ctx.hostId, b.me.you);
});

test('the first one back becomes host if everyone dropped', () => {
  const a = host();
  const b = join(a.lobby.code);
  a.drop();
  b.drop();
  mock.timers.tick(HOST_GRACE_MS);
  const back = new Friend().do({ type: 'resume', code: a.lobby.code, token: b.me.token });
  assert.equal(back.lobby.hostId, b.me.you);
});

test('opening the same seat twice moves it to the newest window', () => {
  const a = host();
  const second = new Friend().do({ type: 'resume', code: a.lobby.code, token: a.me.token });
  assert.equal(a.last('left')?.reason, 'replaced');
  a.drop();
  assert.equal(second.lobby.players[0]!.connected, true);
});

test('empty lobbies are closed', () => {
  const a = host();
  const b = host();
  a.do({ type: 'leave' });
  b.drop();
  assert.equal(hub.lobbyCount, 1);
  mock.timers.tick(LEAVE_GRACE_MS);
  assert.equal(hub.lobbyCount, 0);
});

test('each player only gets their own view, and late arrivals wait', () => {
  const a = host();
  assert.equal(a.do({ type: 'start', gameId: 'test' }).error, 'cant-start');
  const b = join(a.lobby.code);
  a.do({ type: 'start', gameId: 'test' });
  const late = join(a.lobby.code, 'Late');
  assert.deepEqual(a.last('gameState')?.state, { secretFor: a.me.you });
  assert.deepEqual(b.last('gameState')?.state, { secretFor: b.me.you });
  assert.equal(late.last('gameState'), undefined);
  assert.equal(late.lobby.game!.players.length, 2);
});

test('finishing records the winner and stops the game timers', () => {
  const a = host();
  const b = join(a.lobby.code);
  a.do({ type: 'start', gameId: 'test' });
  mock.timers.tick(1_000);
  ctx.finish({ winnerIds: [b.me.you] });
  ctx.finish({ winnerIds: [a.me.you] });
  mock.timers.tick(5_000);
  assert.equal(ticks, 1);
  assert.equal(a.lobby.game, null);
  assert.deepEqual(a.lobby.lastResult, { gameId: 'test', winnerNames: ['Pinchy'] });
  assert.deepEqual(a.lobby.players.map((p) => p.wins), [0, 1]);
});

test('a game can also say it was a team round, and its stars', () => {
  const a = host();
  const b = join(a.lobby.code);
  a.do({ type: 'start', gameId: 'test' });
  const both = [a.me.you, b.me.you];
  ctx.finish({ winnerIds: both, team: true, stars: { got: 3, outOf: 5, playerIds: both } });
  const names = ['Claws', 'Pinchy'];
  assert.deepEqual(a.lobby.lastResult, { gameId: 'test', winnerNames: names, team: true, stars: { got: 3, outOf: 5, names } });
  a.do({ type: 'start', gameId: 'test' });
  ctx.finish({ winnerIds: [a.me.you, b.me.you], team: false });
  assert.deepEqual(a.lobby.lastResult, { gameId: 'test', winnerNames: ['Claws', 'Pinchy'], team: false });
});

test('stars name the players who got them, but only winners get a 👑', () => {
  const a = host();
  const b = join(a.lobby.code);
  const c = join(a.lobby.code, 'Robin');
  const all = [a.me.you, b.me.you, c.me.you];
  const wins = () => a.lobby.players.map((p) => p.wins);
  a.do({ type: 'start', gameId: 'test' });
  ctx.finish({ winnerIds: [], team: true, stars: { got: 2, outOf: 5, playerIds: all } });
  assert.deepEqual(a.lobby.lastResult, { gameId: 'test', winnerNames: [], team: true, stars: { got: 2, outOf: 5, names: ['Claws', 'Pinchy', 'Robin'] } });
  assert.deepEqual(wins(), [0, 0, 0]);
  // Someone who left early gets neither, even if the game still lists them.
  a.do({ type: 'start', gameId: 'test' });
  c.do({ type: 'leave' });
  ctx.finish({ winnerIds: all, team: true, stars: { got: 3, outOf: 5, playerIds: all } });
  assert.deepEqual(a.lobby.lastResult!.stars!.names, ['Claws', 'Pinchy']);
  assert.deepEqual(wins(), [1, 1]);
});

test('a broken game ends its round and leaves the lobby working', (t) => {
  t.mock.method(console, 'error', () => {});
  const a = host();
  join(a.lobby.code);
  a.do({ type: 'start', gameId: 'test' });
  a.do({ type: 'action', round: a.lobby.game!.round, action: {} });
  assert.equal(a.lobby.game, null);
  a.do({ type: 'start', gameId: 'test' });
  assert.equal(a.lobby.game!.round, 2);
});

test('Bubble Zap plays a full round', () => {
  const a = host();
  const b = join(a.lobby.code);
  a.do({ type: 'start', gameId: 'bubble-zap' });
  const round = a.lobby.game!.round;
  const state = () => a.last('gameState')!.state as any;
  assert.equal(state().phase, 'ready');
  mock.timers.tick(3_000);
  assert.equal(state().phase, 'zapping');
  const bubble = state().bubbles[0];
  b.do({ type: 'action', round, action: { zap: bubble.id } });
  a.do({ type: 'action', round, action: { zap: bubble.id } }); // Too late.
  a.do({ type: 'action', round, action: null });
  assert.deepEqual(state().scores, { [a.me.you]: 0, [b.me.you]: bubble.gold ? 3 : 1 });
  mock.timers.tick(30_000);
  assert.equal(state().phase, 'done');
  mock.timers.tick(5_000);
  assert.deepEqual(a.lobby.lastResult, { gameId: 'bubble-zap', winnerNames: ['Pinchy'] });
});

test('bots fill empty spots and make room for friends', () => {
  const a = host();
  const b = join(a.lobby.code);
  b.do({ type: 'bots', count: 3 });
  assert.equal(a.lobby.bots.length, 0); // Only the host can add them.
  a.do({ type: 'bots', count: 99 });
  assert.equal(a.lobby.bots.length, 6);
  join(a.lobby.code, 'Third', a.lobby.bots[0]!.color);
  assert.equal(a.lobby.bots.length, 5);
  assert.equal(new Set([...a.lobby.players, ...a.lobby.bots].map((p) => p.color)).size, 8);
  b.do({ type: 'leave' });
  assert.equal(a.lobby.bots.length, 6);
});

test('bots only play games that support them', () => {
  const a = host();
  a.do({ type: 'bots', count: 2 });
  assert.equal(a.do({ type: 'start', gameId: 'test' }).error, 'cant-start');
  a.do({ type: 'start', gameId: 'bubble-zap' });
  assert.equal(a.lobby.game!.players.length, 3);
});

test('a round stops once only bots are left in it', () => {
  const a = host();
  a.do({ type: 'bots', count: 2 }).do({ type: 'start', gameId: 'bubble-zap' });
  const b = join(a.lobby.code);
  a.do({ type: 'leave' });
  assert.equal(b.lobby.game, null);
});

test('bots score in Bubble Zap', () => {
  const a = host();
  a.do({ type: 'bots', count: 1 }).do({ type: 'start', gameId: 'bubble-zap' });
  for (let i = 0; i < 60; i++) mock.timers.tick(500);
  assert.ok((a.last('gameState')!.state as any).scores['bot-1'] > 0);
});

test('messages from browsers are checked', () => {
  assert.equal(cleanName('  Sir ​  Pinch-a-lot the Great '), 'Sir Pinch-a-');
  assert.equal(cleanName(' ​ '), '');
  assert.equal(cleanCode(' taco 4827 '), 'TACO-4827');
  assert.equal(cleanCode('4827'), null);
  for (const bad of ['', 'null', '[]', '{"type":"nope"}', '{"type":"join"}', '{"type":"lock","locked":1}', '{"type":"bots","count":1.5}']) {
    assert.equal(parseClientMessage(bad), null);
  }
});

test('every welcome, joining or coming back, says which build the server is', () => {
  assert.equal(host().me.build, 'dev');
  hub = new Hub([testGame], { build: 'abc1234' });
  const a = host();
  assert.equal(a.me.build, 'abc1234');
  const b = join(a.lobby.code);
  assert.equal(b.me.build, 'abc1234');
  const back = new Friend().do({ type: 'resume', code: a.lobby.code, token: b.me.token });
  assert.equal(back.me.build, 'abc1234');
});

test('test options reach the game only when the server has test tools on', () => {
  const sent = { boss: 'always', sneaky: 'yes' };
  const a = host();
  join(a.lobby.code);
  assert.equal(a.lobby.testTools, false);
  a.do({ type: 'start', gameId: 'test', testOptions: sent });
  assert.ok(a.lobby.game);
  assert.deepEqual(ctx.testOptions, {});

  hub = new Hub([testGame], { testTools: true });
  const b = host();
  const friend = join(b.lobby.code);
  assert.equal(b.lobby.testTools, true);
  // Only the host's start counts.
  friend.do({ type: 'start', gameId: 'test', testOptions: sent });
  assert.equal(b.lobby.game, null);
  b.do({ type: 'start', gameId: 'test', testOptions: sent });
  assert.deepEqual(ctx.testOptions, { boss: 'always' }); // Unknown options are dropped.
  b.do({ type: 'endGame' }).do({ type: 'start', gameId: 'test', testOptions: { boss: 'random' } });
  assert.deepEqual(ctx.testOptions, {}); // So are defaults.
  b.do({ type: 'endGame' }).do({ type: 'start', gameId: 'test', testOptions: { boss: 'sometimes' } });
  assert.deepEqual(ctx.testOptions, {}); // And choices the game doesn't have.
  b.do({ type: 'endGame' }).do({ type: 'start', gameId: 'test', testOptions: { lava: 'always' } });
  assert.deepEqual(ctx.testOptions, {}); // And options whose needs aren't met.
  b.do({ type: 'endGame' }).do({ type: 'start', gameId: 'test', testOptions: { boss: 'always', lava: 'always' } });
  assert.deepEqual(ctx.testOptions, { boss: 'always', lava: 'always' });
});

test('test options from a browser are checked', () => {
  const start = (testOptions: unknown) =>
    parseClientMessage(JSON.stringify({ type: 'start', gameId: 'x', testOptions }));
  assert.deepEqual(parseClientMessage('{"type":"start","gameId":"x"}'), { type: 'start', gameId: 'x' });
  assert.deepEqual(start({ map: 'forest', bad: 3 }), { type: 'start', gameId: 'x', testOptions: { map: 'forest' } });
  assert.deepEqual(start('forest'), { type: 'start', gameId: 'x', testOptions: {} });
});

test('test-only games only start when the server has test tools on', () => {
  hub = new Hub([inputTest]);
  assert.equal(host().do({ type: 'start', gameId: 'input-test' }).error, 'cant-start');
  hub = new Hub([inputTest], { testTools: true });
  const a = host().do({ type: 'start', gameId: 'input-test' });
  assert.equal(a.lobby.game?.id, 'input-test');
});

test('game options reach the game checked, with defaults, and cap the players', () => {
  const sized: ServerGame = {
    ...testGame,
    manifest: {
      ...testGame.manifest, id: 'sized', minPlayers: 1, bots: true,
      options: [{
        key: 'size', label: 'Size', choices: [
          { value: 'small', label: 'Small', players: 2 }, { value: 'big', label: 'Big', players: 4 },
        ],
      }],
    },
  };
  hub = new Hub([sized]);
  const a = host();
  a.do({ type: 'bots', count: 5 });
  a.do({ type: 'start', gameId: 'sized' });
  assert.deepEqual(ctx.options, { size: 'small' }); // The default, on every site.
  assert.equal(ctx.players.length, 2); // Bots only fill up to the size picked.
  a.do({ type: 'endGame' }).do({ type: 'start', gameId: 'sized', options: { size: 'big', sneaky: 'x' } });
  assert.deepEqual(ctx.options, { size: 'big' });
  assert.equal(ctx.players.length, 4);
  a.do({ type: 'endGame' }).do({ type: 'start', gameId: 'sized', options: { size: 'huge' } });
  assert.deepEqual(ctx.options, { size: 'small' }); // Choices the game doesn't have are dropped.

  // Too many people for the size picked: it won't start. With nothing picked, the default fits.
  const b = host();
  join(b.lobby.code, 'Pinchy', COLORS[1]);
  join(b.lobby.code, 'Snappy', COLORS[2]);
  b.do({ type: 'start', gameId: 'sized', options: { size: 'small' } });
  assert.equal(b.error, 'cant-start');
  b.do({ type: 'start', gameId: 'sized' });
  assert.deepEqual(ctx.options, { size: 'big' });
});

test('a choice that needs more players won’t start without them', () => {
  const voting = (bots: boolean): ServerGame => ({
    ...testGame,
    manifest: {
      ...testGame.manifest, id: 'voting', minPlayers: 1, bots,
      options: [{ key: 'mode', label: 'Mode', choices: [{ value: 'team', label: 'Team' }, { value: 'vote', label: 'Voting', minPlayers: 3 }] }],
    },
  });
  hub = new Hub([voting(false)]);
  const a = host();
  a.do({ type: 'bots', count: 5 });
  const b = join(a.lobby.code, 'Pinchy', COLORS[1]);
  a.do({ type: 'start', gameId: 'voting', options: { mode: 'vote' } });
  assert.equal(a.error, 'cant-start'); // This game doesn't take bots, so they don't count.
  assert.equal(a.lobby.game, null);
  const c = join(a.lobby.code, 'Snappy', COLORS[2]);
  c.drop(); // Nor does anyone who's away.
  a.do({ type: 'start', gameId: 'voting', options: { mode: 'vote' } });
  assert.equal(a.lobby.game, null);
  join(a.lobby.code, 'Shelly', COLORS[3]);
  a.do({ type: 'start', gameId: 'voting', options: { mode: 'vote' } });
  assert.deepEqual(ctx.options, { mode: 'vote' });
  assert.equal(ctx.players.length, 3);
  assert.equal(b.lobby.game?.id, 'voting');

  hub = new Hub([voting(true)]);
  const d = host();
  d.do({ type: 'bots', count: 2 }).do({ type: 'start', gameId: 'voting', options: { mode: 'vote' } });
  assert.equal(ctx.players.length, 3);
});

test('game options from a browser are checked', () => {
  const start = (options: unknown) => parseClientMessage(JSON.stringify({ type: 'start', gameId: 'x', options }));
  assert.deepEqual(start({ size: 'big', bad: 3 }), { type: 'start', gameId: 'x', options: { size: 'big' } });
  assert.deepEqual(start(['big']), { type: 'start', gameId: 'x', options: {} });
});

test('the storm in Bonk Royale and Bonk Royale Z can only be turned off with test tools on', () => {
  for (const { manifest } of [bonkRoyale, bonkRoyaleZ]) {
    assert.deepEqual(pickTestOptions(manifest, { storm: 'off' }, false), {}, manifest.id);
    assert.deepEqual(pickTestOptions(manifest, { storm: 'off' }, true), { storm: 'off' }, manifest.id);
    assert.deepEqual(pickTestOptions(manifest, { storm: 'normal' }, true), {}, manifest.id);
  }
});
