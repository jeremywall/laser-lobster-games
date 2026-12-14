import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import type { GameContext, ServerGame } from '@lobster/game-sdk';
import { cleanCode, cleanName, COLORS, parseClientMessage } from '@lobster/protocol';
import type { ServerMessage, TankSnapshot } from '@lobster/protocol';
import { game as bubbleZap } from '@lobster/bubble-zap/server';
import { Lobby } from '../src/lobby.ts';
import type { Session } from '../src/lobby.ts';
import { HOST_GRACE_MS, LEAVE_GRACE_MS } from '../src/tank.ts';

/** A game that shows each player a secret, and breaks when told to. */
let ctx: GameContext;
let ticks = 0;
const testGame: ServerGame = {
  manifest: { id: 'test', name: 'Test', tagline: '', emoji: '', minPlayers: 2, maxPlayers: 8 },
  create(context) {
    ctx = context;
    ctx.every(1_000, () => { ticks++; });
    return {
      view: (id) => ({ secretFor: id }),
      onAction: () => { throw new Error('test game broke on purpose'); },
    };
  },
};

let lobby: Lobby;
beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  lobby = new Lobby([testGame, bubbleZap]);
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
  do(message: Parameters<Lobby['handle']>[1]) { lobby.handle(this.session, message); return this; }
  last<T extends ServerMessage['type']>(type: T) {
    return this.inbox.findLast((m) => m.type === type) as Extract<ServerMessage, { type: T }> | undefined;
  }
  get tank(): TankSnapshot { return this.last('tank')!.tank; }
  get me() { return this.last('welcome')!; }
  get error() { return this.last('error')?.code; }
  drop() { lobby.disconnect(this.session); }
}

const host = (name = 'Claws') => new Friend().do({ type: 'create', name, color: COLORS[0] });
const join = (code: string, name = 'Pinchy', color: string = COLORS[1]) =>
  new Friend().do({ type: 'join', code, name, color });

test('friends join with the code and everyone sees each other', () => {
  const a = host();
  const b = join(a.tank.code.toLowerCase().replace('-', ' '));
  assert.deepEqual(a.tank.players.map((p) => p.name), ['Claws', 'Pinchy']);
  assert.deepEqual(a.tank, b.tank);
  assert.equal(a.tank.hostId, a.me.you);
});

test('player tokens are only ever sent to their owner', () => {
  const a = host();
  const b = join(a.tank.code);
  assert.ok(!JSON.stringify(b.inbox).includes(a.me.token));
  assert.ok(!JSON.stringify(a.inbox).includes(b.me.token));
});

test('two players never share a colour, and a ninth is turned away', () => {
  const a = host();
  for (let i = 0; i < 7; i++) join(a.tank.code, `P${i}`, COLORS[0]);
  assert.equal(new Set(a.tank.players.map((p) => p.color)).size, 8);
  assert.equal(join(a.tank.code).error, 'tank-full');
});

test('wrong codes are refused, then blocked after too many guesses', () => {
  const a = host();
  const stranger = new Friend('6.6.6.6');
  const guess = (code: string) => stranger.do({ type: 'join', code, name: 'X', color: '' }).error;
  assert.equal(guess('hello'), 'bad-code');
  for (let i = 0; i < 15; i++) assert.equal(guess('NOPE-0000'), 'no-tank');
  assert.equal(guess(a.tank.code), 'slow-down');
  assert.equal(join(a.tank.code).error, undefined);
  mock.timers.tick(60_000);
  guess(a.tank.code);
  assert.equal(a.tank.players.length, 3);
});

test('only the host can lock, kick, start, or end', () => {
  const a = host();
  const b = join(a.tank.code);
  b.do({ type: 'lock', locked: true }).do({ type: 'kick', playerId: a.me.you })
    .do({ type: 'start', gameId: 'test' });
  assert.equal(a.tank.locked, false);
  assert.equal(a.tank.players.length, 2);
  assert.equal(a.tank.game, null);
  a.do({ type: 'start', gameId: 'test' });
  b.do({ type: 'endGame' });
  assert.ok(a.tank.game);
});

test('a kicked player cannot come back with the code or their old token', () => {
  const a = host();
  const b = join(a.tank.code);
  a.do({ type: 'kick', playerId: b.me.you });
  assert.equal(b.last('left')?.reason, 'kicked');
  assert.equal(join(a.tank.code).error, 'tank-locked');
  const again = new Friend().do({ type: 'resume', code: a.tank.code, token: b.me.token });
  assert.equal(again.error, 'no-tank');
});

test('refreshing keeps your spot, and the host stays host', () => {
  const a = host();
  const b = join(a.tank.code);
  a.drop();
  assert.equal(b.tank.players[0]!.connected, false);
  mock.timers.tick(HOST_GRACE_MS - 1);
  const back = new Friend().do({ type: 'resume', code: a.tank.code, token: a.me.token });
  mock.timers.tick(LEAVE_GRACE_MS);
  assert.equal(back.me.you, a.me.you);
  assert.equal(b.tank.hostId, a.me.you);
  assert.equal(b.tank.players.length, 2);
});

test('a missing host is replaced, then removed', () => {
  const a = host();
  const b = join(a.tank.code);
  a.drop();
  mock.timers.tick(HOST_GRACE_MS);
  assert.equal(b.tank.hostId, b.me.you);
  mock.timers.tick(LEAVE_GRACE_MS);
  assert.equal(b.tank.players.length, 1);
});

test('the first one back becomes host if everyone dropped', () => {
  const a = host();
  const b = join(a.tank.code);
  a.drop();
  b.drop();
  mock.timers.tick(HOST_GRACE_MS);
  const back = new Friend().do({ type: 'resume', code: a.tank.code, token: b.me.token });
  assert.equal(back.tank.hostId, b.me.you);
});

test('opening the same seat twice moves it to the newest window', () => {
  const a = host();
  const second = new Friend().do({ type: 'resume', code: a.tank.code, token: a.me.token });
  assert.equal(a.last('left')?.reason, 'replaced');
  a.drop();
  assert.equal(second.tank.players[0]!.connected, true);
});

test('empty tanks are closed', () => {
  const a = host();
  const b = host();
  a.do({ type: 'leave' });
  b.drop();
  assert.equal(lobby.tankCount, 1);
  mock.timers.tick(LEAVE_GRACE_MS);
  assert.equal(lobby.tankCount, 0);
});

test('each player only gets their own view, and late arrivals wait', () => {
  const a = host();
  assert.equal(a.do({ type: 'start', gameId: 'test' }).error, 'cant-start');
  const b = join(a.tank.code);
  a.do({ type: 'start', gameId: 'test' });
  const late = join(a.tank.code, 'Late');
  assert.deepEqual(a.last('gameState')?.state, { secretFor: a.me.you });
  assert.deepEqual(b.last('gameState')?.state, { secretFor: b.me.you });
  assert.equal(late.last('gameState'), undefined);
  assert.equal(late.tank.game!.players.length, 2);
});

test('finishing records the winner and stops the game timers', () => {
  const a = host();
  const b = join(a.tank.code);
  a.do({ type: 'start', gameId: 'test' });
  mock.timers.tick(1_000);
  ctx.finish({ winnerIds: [b.me.you] });
  ctx.finish({ winnerIds: [a.me.you] });
  mock.timers.tick(5_000);
  assert.equal(ticks, 1);
  assert.equal(a.tank.game, null);
  assert.deepEqual(a.tank.lastResult, { gameId: 'test', winnerNames: ['Pinchy'] });
  assert.deepEqual(a.tank.players.map((p) => p.wins), [0, 1]);
});

test('a broken game ends its round and leaves the tank working', (t) => {
  t.mock.method(console, 'error', () => {});
  const a = host();
  join(a.tank.code);
  a.do({ type: 'start', gameId: 'test' });
  a.do({ type: 'action', round: a.tank.game!.round, action: {} });
  assert.equal(a.tank.game, null);
  a.do({ type: 'start', gameId: 'test' });
  assert.equal(a.tank.game!.round, 2);
});

test('Bubble Zap plays a full round', () => {
  const a = host();
  const b = join(a.tank.code);
  a.do({ type: 'start', gameId: 'bubble-zap' });
  const round = a.tank.game!.round;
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
  assert.deepEqual(a.tank.lastResult, { gameId: 'bubble-zap', winnerNames: ['Pinchy'] });
});

test('bots fill empty spots and make room for friends', () => {
  const a = host();
  const b = join(a.tank.code);
  b.do({ type: 'bots', count: 3 });
  assert.equal(a.tank.bots.length, 0); // Only the host can add them.
  a.do({ type: 'bots', count: 99 });
  assert.equal(a.tank.bots.length, 6);
  join(a.tank.code, 'Third', a.tank.bots[0]!.color);
  assert.equal(a.tank.bots.length, 5);
  assert.equal(new Set([...a.tank.players, ...a.tank.bots].map((p) => p.color)).size, 8);
  b.do({ type: 'leave' });
  assert.equal(a.tank.bots.length, 6);
});

test('bots only play games that support them', () => {
  const a = host();
  a.do({ type: 'bots', count: 2 });
  assert.equal(a.do({ type: 'start', gameId: 'test' }).error, 'cant-start');
  a.do({ type: 'start', gameId: 'bubble-zap' });
  assert.equal(a.tank.game!.players.length, 3);
});

test('a round stops once only bots are left in it', () => {
  const a = host();
  a.do({ type: 'bots', count: 2 }).do({ type: 'start', gameId: 'bubble-zap' });
  const b = join(a.tank.code);
  a.do({ type: 'leave' });
  assert.equal(b.tank.game, null);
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
