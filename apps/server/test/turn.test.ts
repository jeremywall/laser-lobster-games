import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { cleanIceServers, COLORS, VOICE_STUN } from '@lobster/protocol';
import type { ClientMessage, LobbySnapshot, ServerMessage, VoiceIceServer } from '@lobster/protocol';
import { Hub } from '../src/hub.ts';
import type { Session } from '../src/hub.ts';
import { ICE_REFRESH_MS, ICE_REUSE_MS } from '../src/lobby.ts';
import { cloudflareIce, TURN_TIMEOUT_MS, TURN_TTL_S } from '../src/turn.ts';
import type { IceSource } from '../src/turn.ts';

/** Voice chat's TURN relay: Cloudflare's logins, handed out over the lobby connection only. */

const KEY_ID = 'key-id-123';
const TOKEN = 'secret-token-do-not-leak';
const STUN_ONLY: VoiceIceServer[] = [{ urls: [VOICE_STUN] }];
const CLOUDFLARE = {
  iceServers: [
    { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] },
    {
      urls: [
        'turn:turn.cloudflare.com:3478?transport=udp',
        'turn:turn.cloudflare.com:80?transport=tcp',
        'turns:turn.cloudflare.com:443?transport=tcp',
      ],
      username: 'opaque-user',
      credential: 'opaque-credential',
    },
  ],
};

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

interface Call { url: string; init: RequestInit }

/** A pretend Cloudflare: `reply` decides what each request gets. */
function fakeCloudflare(reply: () => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>) {
  const calls: Call[] = [];
  const logs: string[] = [];
  const ice = cloudflareIce({
    keyId: KEY_ID,
    token: TOKEN,
    fetch: (url, init) => {
      calls.push({ url, init });
      return reply() as Promise<Response>;
    },
    log: (line) => logs.push(line),
  })!;
  return { ice, calls, logs };
}
const answer = (status: number, body: unknown) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });

beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
});

// --- Asking Cloudflare ---

test('without both secrets there is no TURN', () => {
  assert.equal(cloudflareIce({ keyId: undefined, token: undefined }), null);
  assert.equal(cloudflareIce({ keyId: KEY_ID, token: undefined }), null);
  assert.equal(cloudflareIce({ keyId: undefined, token: TOKEN }), null);
  assert.equal(cloudflareIce({ keyId: ' ', token: TOKEN }), null);
});

test('asks Cloudflare for 12-hour logins and passes on its servers', async () => {
  const { ice, calls, logs } = fakeCloudflare(answer(201, CLOUDFLARE));
  assert.deepEqual(await ice(), CLOUDFLARE.iceServers);
  assert.equal(calls.length, 1);
  const { url, init } = calls[0]!;
  assert.equal(url, `https://rtc.live.cloudflare.com/v1/turn/keys/${KEY_ID}/credentials/generate-ice-servers`);
  assert.equal(init.method, 'POST');
  assert.deepEqual(init.headers, { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' });
  assert.deepEqual(JSON.parse(init.body as string), { ttl: TURN_TTL_S });
  assert.equal(TURN_TTL_S, 43_200);
  assert.deepEqual(logs, []);
});

test('Cloudflare failing falls back to STUN, with one short line logged and no token', async () => {
  const cases: [string, () => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>, string][] = [
    ['an error status', answer(503, { error: 'down' }), 'TURN credentials failed: 503'],
    ['a network error', async () => { throw new Error(`fetch failed for ${TOKEN}`); }, 'TURN credentials failed: network'],
    ['bad JSON', async () => ({ ok: true, status: 201, json: async () => { throw new SyntaxError('bad'); } }), 'TURN credentials failed: network'],
    ['no servers', answer(201, { iceServers: [] }), 'TURN credentials failed: bad reply'],
    ['nonsense', answer(201, 'hello'), 'TURN credentials failed: bad reply'],
  ];
  for (const [name, reply, line] of cases) {
    const { ice, logs } = fakeCloudflare(reply);
    assert.deepEqual(await ice(), STUN_ONLY, name);
    assert.deepEqual(logs, [line], name);
    assert.ok(!logs.join().includes(TOKEN), name);
  }
});

test('Cloudflare too slow falls back to STUN after 5 seconds', async () => {
  let aborted = false;
  const logs: string[] = [];
  const ice = cloudflareIce({
    keyId: KEY_ID,
    token: TOKEN,
    fetch: (_url, init) => new Promise(() => init.signal!.addEventListener('abort', () => { aborted = true; })),
    log: (line) => logs.push(line),
  })!;
  let got: VoiceIceServer[] | null = null;
  void ice().then((servers) => { got = servers; });
  await flush();
  mock.timers.tick(TURN_TIMEOUT_MS - 1);
  await flush();
  assert.equal(got, null);
  mock.timers.tick(1);
  await flush();
  assert.deepEqual(got, STUN_ONLY);
  assert.ok(aborted);
  assert.deepEqual(logs, ['TURN credentials failed: timeout']);
});

test('only well-formed ICE servers are kept', () => {
  assert.deepEqual(cleanIceServers('nope'), []);
  assert.deepEqual(cleanIceServers(null), []);
  assert.deepEqual(cleanIceServers([
    { urls: 'stun:a.example:3478' }, // A single URL becomes a list.
    { urls: ['https://evil.example', 'javascript:alert(1)', 'turn:b.example'], username: 'u', credential: 'c' },
    { urls: 'turn:no-login.example' }, // TURN without a login.
    { urls: 'turns:c.example:443', username: 'u', credential: 7 },
    { urls: 'turns:d.example:443', username: 'x'.repeat(513), credential: 'c' },
    { urls: [] },
    { urls: 'stun:has space' },
    null,
    'stun:e.example',
  ]), [
    { urls: ['stun:a.example:3478'] },
    { urls: ['turn:b.example'], username: 'u', credential: 'c' },
  ]);
  // Extra fields are dropped, and there's a cap on how many.
  assert.deepEqual(cleanIceServers([{ urls: 'stun:a', extra: 1 }]), [{ urls: ['stun:a'] }]);
  assert.equal(cleanIceServers(Array(50).fill({ urls: 'stun:a' })).length, 8);
});

// --- Handing them out in the lobby ---

let hub: Hub;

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
  get ices() { return this.inbox.filter((m) => m.type === 'voiceIce').map((m) => (m as any).iceServers); }
  listen(on = true) { return this.do({ type: 'voiceMe', listening: on, mic: false }); }
}
const host = () => new Friend().do({ type: 'create', name: 'Claws', color: COLORS[0] });
const join = (code: string, name = 'Pinchy') => new Friend().do({ type: 'join', code, name, color: COLORS[1] });

/** A pretend ICE source that counts fetches and numbers each set of logins. */
function countingIce(): { ice: IceSource; fetches: () => number } {
  let n = 0;
  return {
    ice: async () => [{ urls: ['turn:t.example'], username: `user-${++n}`, credential: 'c' }],
    fetches: () => n,
  };
}

test('a player turning voice on gets their ICE servers first, then joins', async () => {
  const { ice } = countingIce();
  hub = new Hub([], { testTools: true, ice });
  const a = host();
  const b = join(a.lobby.code);
  a.do({ type: 'voiceSwitch', on: true });
  a.listen();
  assert.equal(a.lobby.voice!.players[a.id], undefined); // Not in voice until the servers come.
  await flush();
  assert.deepEqual(a.ices, [[{ urls: ['turn:t.example'], username: 'user-1', credential: 'c' }]]);
  assert.ok(a.lobby.voice!.players[a.id]);
  // Only to that player.
  assert.deepEqual(b.ices, []);
  b.listen();
  await flush();
  assert.equal(b.ices.length, 1);
  // The servers came before the lobby said they were in, so before anyone's setup messages.
  const iceAt = b.inbox.findIndex((m) => m.type === 'voiceIce');
  const inAt = b.inbox.findIndex((m) => m.type === 'lobby' && m.lobby.voice!.players[b.id]);
  assert.ok(iceAt >= 0 && iceAt < inAt);
  assert.equal(a.ices.length, 1);
});

test('no ICE servers on prod, or while the host has voice off', async () => {
  const { ice, fetches } = countingIce();
  hub = new Hub([], { testTools: false, ice });
  const a = host();
  a.do({ type: 'voiceSwitch', on: true });
  a.listen();
  await flush();

  hub = new Hub([], { testTools: true, ice });
  const b = host();
  b.listen();
  await flush();
  assert.equal(fetches(), 0);
  assert.deepEqual(a.ices, []);
  assert.deepEqual(b.ices, []);

  // The host turning voice off while the servers are on their way: nobody joins.
  b.do({ type: 'voiceSwitch', on: true });
  b.listen();
  b.do({ type: 'voiceSwitch', on: false });
  await flush();
  assert.deepEqual(b.ices, []);
  assert.deepEqual(b.lobby.voice!.players, {});
});

test('without the TURN key, players get STUN only', () => {
  hub = new Hub([], { testTools: true });
  const a = host();
  a.do({ type: 'voiceSwitch', on: true });
  a.listen();
  assert.deepEqual(a.ices, [STUN_ONLY]);
  assert.ok(a.lobby.voice!.players[a.id]);
});

test('a player’s logins are fetched at most once a minute', async () => {
  const { ice, fetches } = countingIce();
  hub = new Hub([], { testTools: true, ice });
  const a = host();
  a.do({ type: 'voiceSwitch', on: true });
  for (let i = 0; i < 5; i++) {
    a.listen().listen();
    await flush();
    a.listen(false);
  }
  assert.equal(fetches(), 1);
  assert.deepEqual(a.ices.map((s) => s[0].username), Array(5).fill('user-1'));

  mock.timers.tick(ICE_REUSE_MS);
  a.listen();
  await flush();
  assert.equal(fetches(), 2);
  assert.equal(a.ices.at(-1)[0].username, 'user-2');

  // Someone else in the lobby has their own.
  const b = join(a.lobby.code);
  b.listen();
  await flush();
  assert.equal(fetches(), 3);
});

test('players still in voice get new logins after 11 hours', async () => {
  const { ice, fetches } = countingIce();
  hub = new Hub([], { testTools: true, ice });
  const a = host();
  a.do({ type: 'voiceSwitch', on: true });
  a.listen();
  await flush();
  const session = a.lobby.voice!.players[a.id]!.session;
  mock.timers.tick(ICE_REFRESH_MS - 1);
  await flush();
  assert.equal(fetches(), 1);
  mock.timers.tick(1);
  await flush();
  assert.equal(fetches(), 2);
  assert.deepEqual(a.ices.map((s) => s[0].username), ['user-1', 'user-2']);
  // Still the same voice session: nobody's connection drops.
  assert.equal(a.lobby.voice!.players[a.id]!.session, session);
  mock.timers.tick(ICE_REFRESH_MS);
  await flush();
  assert.equal(a.ices.length, 3);

  // Not once they've turned voice off.
  a.listen(false);
  mock.timers.tick(ICE_REFRESH_MS);
  await flush();
  assert.equal(a.ices.length, 3);
});

test('leaving or dropping while the servers are on their way: nobody joins', async () => {
  const { ice } = countingIce();
  hub = new Hub([], { testTools: true, ice });
  const a = host();
  const b = join(a.lobby.code);
  a.do({ type: 'voiceSwitch', on: true });
  b.listen();
  hub.disconnect(b.session);
  await flush();
  assert.deepEqual(b.ices, []);
  assert.deepEqual(a.lobby.voice!.players, {});
});

test('the TURN token never reaches a browser', async () => {
  const { ice } = fakeCloudflare(answer(201, CLOUDFLARE));
  hub = new Hub([], { testTools: true, ice });
  const a = host();
  const b = join(a.lobby.code);
  a.do({ type: 'voiceSwitch', on: true });
  a.listen();
  b.listen();
  await flush();
  mock.timers.tick(ICE_REFRESH_MS);
  await flush();
  assert.equal(a.ices.length, 2);
  assert.deepEqual(a.ices[0], CLOUDFLARE.iceServers);
  const sent = JSON.stringify([a.inbox, b.inbox]);
  assert.ok(!sent.includes(TOKEN));
  assert.ok(!sent.includes(KEY_ID));
});
