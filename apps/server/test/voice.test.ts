import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { COLORS, MAX_SDP_LENGTH, parseClientMessage } from '@lobster/protocol';
import type { ClientMessage, LobbySnapshot, ServerMessage, VoiceSignal } from '@lobster/protocol';
import { Hub } from '../src/hub.ts';
import type { Session } from '../src/hub.ts';
import { LEAVE_GRACE_MS } from '../src/lobby.ts';

/** Voice chat: the lobby relays WebRTC setup messages, beta only. */

let hub: Hub;
beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  hub = new Hub([], { testTools: true });
});

class Friend {
  inbox: ServerMessage[] = [];
  session: Session;
  constructor() {
    this.session = {
      ip: '1.1.1.1',
      seat: null,
      conn: {
        send: (m) => {
          if (m.type === 'left') this.session.seat = null;
          this.inbox.push(structuredClone(m));
        },
      },
    };
  }
  do(message: ClientMessage) { hub.handle(this.session, message); return this; }
  get lobby(): LobbySnapshot { return (this.inbox.findLast((m) => m.type === 'lobby') as any).lobby; }
  get id(): string { return (this.inbox.findLast((m) => m.type === 'welcome') as any).you; }
  get token(): string { return (this.inbox.findLast((m) => m.type === 'welcome') as any).token; }
  get signals() { return this.inbox.filter((m) => m.type === 'voiceSignal'); }
  listen(mic = false) { return this.do({ type: 'voiceMe', listening: true, mic }); }
  signal(to: Friend, signal: VoiceSignal = OFFER) { return this.do({ type: 'voiceSignal', to: to.id, signal }); }
}

const OFFER: VoiceSignal = { session: 1, toSession: 2, description: { type: 'offer', sdp: 'v=0' } };
const host = () => new Friend().do({ type: 'create', name: 'Claws', color: COLORS[0] });
const join = (code: string, name = 'Pinchy') => new Friend().do({ type: 'join', code, name, color: COLORS[1] });

/** A host and a friend, with voice switched on and both listening. */
function talking() {
  const a = host();
  const b = join(a.lobby.code);
  a.do({ type: 'voiceSwitch', on: true });
  a.listen();
  b.listen();
  return { a, b };
}

test('voice is off for a new lobby, and only the host can switch it', () => {
  const a = host();
  const b = join(a.lobby.code);
  assert.deepEqual(a.lobby.voice, { on: false, players: {}, muted: [] });
  b.do({ type: 'voiceSwitch', on: true });
  assert.equal(a.lobby.voice?.on, false);
  a.do({ type: 'voiceSwitch', on: true });
  assert.equal(b.lobby.voice?.on, true);
});

test('setup messages only reach players in the same lobby', () => {
  const { a, b } = talking();
  a.signal(b);
  assert.deepEqual(b.signals, [{ type: 'voiceSignal', from: a.id, signal: OFFER }]);

  // A player in another lobby, even with voice on there, gets nothing.
  const { a: c, b: d } = talking();
  a.signal(c).signal(d);
  c.signal(a);
  assert.equal(c.signals.length, 0);
  assert.equal(d.signals.length, 0);
  assert.equal(a.signals.length, 0);
  // Nor does a made-up id, or yourself.
  a.do({ type: 'voiceSignal', to: 'nobody', signal: OFFER }).signal(a);
  assert.equal(a.signals.length, 0);
});

test('setup messages only go between players who have voice on', () => {
  const a = host();
  const b = join(a.lobby.code);
  a.do({ type: 'voiceSwitch', on: true });
  a.listen();
  a.signal(b);
  b.signal(a);
  assert.equal(a.signals.length + b.signals.length, 0);
  b.listen();
  a.signal(b);
  assert.equal(b.signals.length, 1);
});

test('voice is refused on prod', () => {
  hub = new Hub([], { testTools: false });
  const a = host();
  const b = join(a.lobby.code);
  assert.equal(a.lobby.voice, null);
  a.do({ type: 'voiceSwitch', on: true });
  a.listen(true);
  b.listen(true);
  a.signal(b);
  b.signal(a);
  assert.equal(a.lobby.voice, null);
  assert.equal(a.signals.length + b.signals.length, 0);
});

test('voice is refused while the host has it off, and turning it off ends everyone’s', () => {
  const a = host();
  const b = join(a.lobby.code);
  a.listen(true);
  b.listen(true);
  a.signal(b);
  assert.deepEqual(a.lobby.voice?.players, {});
  assert.equal(b.signals.length, 0);

  a.do({ type: 'voiceSwitch', on: true });
  a.listen(true);
  b.listen();
  assert.deepEqual(Object.keys(b.lobby.voice!.players).sort(), [a.id, b.id].sort());
  assert.equal(b.lobby.voice!.players[a.id]!.mic, true);

  a.do({ type: 'voiceSwitch', on: false });
  assert.deepEqual(b.lobby.voice, { on: false, players: {}, muted: [] });
  a.signal(b);
  assert.equal(b.signals.length, 0);
});

test('mics are off until a player turns theirs on', () => {
  const { a, b } = talking();
  assert.equal(a.lobby.voice!.players[b.id]!.mic, false);
  b.listen(true);
  assert.equal(a.lobby.voice!.players[b.id]!.mic, true);
  b.listen(false);
  assert.equal(a.lobby.voice!.players[b.id]!.mic, false);
});

test('the host’s mute is enforced until the host allows the mic again', () => {
  const { a, b } = talking();
  b.listen(true);
  b.do({ type: 'voiceMute', playerId: a.id, muted: true }); // Only the host can.
  assert.deepEqual(a.lobby.voice!.muted, []);

  a.do({ type: 'voiceMute', playerId: b.id, muted: true });
  assert.deepEqual(b.lobby.voice!.muted, [b.id]);
  assert.equal(b.lobby.voice!.players[b.id]!.mic, false);
  b.listen(true);
  assert.equal(b.lobby.voice!.players[b.id]!.mic, false);
  // They can still hear and set up connections.
  b.signal(a);
  assert.equal(a.signals.length, 1);

  a.do({ type: 'voiceMute', playerId: b.id, muted: false });
  b.listen(true);
  assert.equal(b.lobby.voice!.players[b.id]!.mic, true);
});

test('leaving, being kicked, dropping or reconnecting ends a player’s voice', () => {
  const { a, b } = talking();
  const c = join(a.lobby.code, 'Snappy');
  c.listen(true);
  a.do({ type: 'voiceMute', playerId: c.id, muted: true });
  a.do({ type: 'kick', playerId: c.id });
  assert.equal(a.lobby.voice!.players[c.id], undefined);
  assert.deepEqual(a.lobby.voice!.muted, []);

  // Dropping ends voice straight away, and coming back starts with it off and a new session.
  b.listen(true);
  const session = a.lobby.voice!.players[b.id]!.session;
  hub.disconnect(b.session);
  assert.equal(a.lobby.voice!.players[b.id], undefined);
  const back = new Friend().do({ type: 'resume', code: a.lobby.code, token: b.token });
  assert.equal(back.lobby.voice!.players[back.id], undefined);
  back.listen();
  assert.notEqual(a.lobby.voice!.players[back.id]!.session, session);
  assert.equal(a.lobby.voice!.players[back.id]!.mic, false);

  back.do({ type: 'leave' });
  assert.equal(a.lobby.voice!.players[back.id], undefined);
  a.signal(back);
  assert.equal(back.signals.length, 0);
  mock.timers.tick(LEAVE_GRACE_MS);
});

test('voice messages from browsers are checked', () => {
  const parse = (m: unknown) => parseClientMessage(JSON.stringify(m));
  assert.deepEqual(parse({ type: 'voiceSignal', to: 'x', signal: OFFER }), { type: 'voiceSignal', to: 'x', signal: OFFER });
  const ice = { session: 3, toSession: 4, candidates: [{ candidate: 'candidate:1 1 udp 1 1.2.3.4 5 typ host', sdpMid: '0', sdpMLineIndex: 0 }] };
  assert.deepEqual(parse({ type: 'voiceSignal', to: 'x', signal: ice }), { type: 'voiceSignal', to: 'x', signal: ice });
  for (const signal of [
    null, {}, { session: 1, toSession: 2 }, { ...OFFER, session: -1 },
    { ...OFFER, description: { type: 'rollback', sdp: '' } },
    { ...OFFER, description: { type: 'offer', sdp: 'x'.repeat(MAX_SDP_LENGTH + 1) } },
    { session: 1, toSession: 2, candidates: [{ candidate: 5 }] },
    { session: 1, toSession: 2, candidates: Array(21).fill({ candidate: '' }) },
  ]) {
    assert.equal(parse({ type: 'voiceSignal', to: 'x', signal }), null);
  }
  assert.equal(parse({ type: 'voiceMe', listening: true }), null);
  assert.equal(parse({ type: 'voiceSwitch', on: 'yes' }), null);
  assert.equal(parse({ type: 'voiceMute', playerId: 'x' }), null);
});
