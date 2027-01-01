import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { WebSocket, WebSocketServer } from 'ws';
import type { Settings } from '../src/profiles.ts';
import { startProxy } from '../src/proxy.ts';

const QUICK: Settings = { delay: 0, vary: 0, stall: 0, every: 0 };
const SLOW: Settings = { delay: 100, vary: 20, stall: 0, every: 0 };

/** A small stand-in for the real server, with its rule about Origin, and the proxy in front of it. */
async function setUp(t: TestContext, settings: Settings) {
  const asked: IncomingMessage[] = [];
  const http = createServer((req, res) => {
    asked.push(req);
    if (req.url === '/away') return void res.writeHead(302, { location: `http://${req.headers.host}/there?x=1` }).end();
    let body = '';
    req.on('data', (data) => { body += data; }).on('end', () => res.writeHead(201, { 'x-from': 'stand-in' }).end(`${req.method} ${req.url} ${body}`));
  });
  const wss = new WebSocketServer({ noServer: true });
  http.on('upgrade', (req, socket, head) => {
    asked.push(req);
    const { origin, host } = req.headers;
    if (origin && new URL(origin).host !== host) return void socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });
  await new Promise<void>((resolve) => { http.listen(0, '127.0.0.1', resolve); });
  const target = new URL(`http://127.0.0.1:${(http.address() as AddressInfo).port}`);
  const proxy = await startProxy(target, settings, 0, '127.0.0.1');
  const host = `127.0.0.1:${proxy.port}`;

  t.after(async () => {
    await proxy.close();
    for (const ws of wss.clients) ws.terminate();
    http.closeAllConnections();
    http.close();
  });

  /** Opens a WebSocket through the proxy, as a page there would, and returns both ends. */
  const join = async (path = '/ws') => {
    const arrives = once(wss, 'connection');
    const browser = new WebSocket(`ws://${host}${path}`, { origin: `http://${host}` });
    await once(browser, 'open');
    return { browser, game: (await arrives)[0] as WebSocket };
  };
  return { asked, target, proxy, host, http, join };
}

/** What a WebSocket gets, with when it came. */
function listen(ws: WebSocket) {
  const got: { text: string; at: number }[] = [];
  ws.on('message', (data) => got.push({ text: String(data), at: performance.now() }));
  return {
    got,
    async until(count: number) {
      while (got.length < count) await once(ws, 'message');
      return got;
    },
  };
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test('messages are late both ways, in order, with none lost', async (t) => {
  const { join } = await setUp(t, SLOW);
  const { browser, game } = await join();
  const ends = [[browser, listen(game)], [game, listen(browser)]] as const;
  const sent: number[] = [];
  for (let n = 0; n < 40; n++) {
    sent.push(performance.now());
    for (const [from] of ends) from.send(`${n}`);
    await pause(5);
  }
  for (const [, to] of ends) {
    const got = await to.until(40);
    assert.deepEqual(got.map((m) => m.text), sent.map((_, n) => `${n}`));
    const delays = got.map((m, n) => m.at - sent[n]!);
    assert.ok(Math.min(...delays) >= 99, `one took only ${Math.min(...delays)} ms`);
    // The exact most is checked in link.test.ts. This only allows for a busy computer.
    assert.ok(Math.min(...delays) < 400, `the quickest took ${Math.min(...delays)} ms`);
  }
});

test('a stall lets everything go in order, and a big message comes whole', async (t) => {
  const { join } = await setUp(t, { delay: 0, vary: 0, stall: 150, every: 300 });
  const { browser, game } = await join();
  const to = listen(browser);
  const sent: string[] = [];
  for (let n = 0; n < 150; n++) {
    sent.push(n % 50 ? `${n}` : `${n} ${'x'.repeat(300_000)}`);
    game.send(sent[n]!);
    await pause(5);
  }
  const got = await to.until(150);
  assert.ok(got.every((m, n) => m.text === sent[n]));
  const longest = Math.max(...got.slice(1).map((m, n) => m.at - got[n]!.at));
  assert.ok(longest > 100, `the longest wait was ${longest} ms`);
});

test('switching profile changes the delay and keeps the connection', async (t) => {
  const { join, proxy } = await setUp(t, QUICK);
  const { browser, game } = await join();
  game.on('message', (data) => game.send(String(data)));
  const to = listen(browser);
  let count = 0;
  const thereAndBack = async () => {
    const start = performance.now();
    browser.send('hi');
    await to.until(++count);
    return performance.now() - start;
  };
  await thereAndBack();
  proxy.use(SLOW);
  assert.ok(await thereAndBack() >= 199);
  proxy.use(QUICK);
  const times = [await thereAndBack(), await thereAndBack(), await thereAndBack()];
  assert.ok(Math.min(...times) < 100, `took ${times} ms`);
  assert.equal(browser.readyState, WebSocket.OPEN);
});

test('closing either end closes the other, after what was sent before it', async (t) => {
  const { join } = await setUp(t, SLOW);
  for (const way of ['browser', 'game'] as const) {
    const ends = await join();
    const [from, other] = way === 'browser' ? [ends.browser, ends.game] : [ends.game, ends.browser];
    const to = listen(other);
    from.send('bye');
    from.close(4001, 'done');
    const [code, reason] = await once(other, 'close');
    assert.deepEqual([code, String(reason)], [4001, 'done']);
    assert.deepEqual(to.got.map((m) => m.text), ['bye']);
  }
});

test('an end that vanishes without saying goodbye closes the other too', async (t) => {
  const { join } = await setUp(t, SLOW);
  for (const way of ['browser', 'game'] as const) {
    const ends = await join();
    const [from, other] = way === 'browser' ? [ends.browser, ends.game] : [ends.game, ends.browser];
    from.terminate();
    const [code] = await once(other, 'close');
    assert.equal(code, 1006);
  }
});

test('a ping from the server gets its answer from the browser, late', async (t) => {
  const { join } = await setUp(t, SLOW);
  const { game } = await join();
  const start = performance.now();
  game.ping('there?');
  const [data] = await once(game, 'pong');
  assert.equal(String(data), 'there?');
  assert.ok(performance.now() - start >= 199);
});

test('only /ws is held up', async (t) => {
  const { join, host } = await setUp(t, { ...SLOW, delay: 5_000 });
  const start = performance.now();
  const { browser, game } = await join('/?token=vite');
  const to = listen(browser);
  game.send('reload');
  await to.until(1);
  await fetch(`http://${host}/`);
  assert.ok(performance.now() - start < 4_000);
});

test('the server sees its own address as Host and Origin, but not for another website', async (t) => {
  const { join, asked, target, host } = await setUp(t, QUICK);
  await join();
  assert.equal(asked[0]!.headers.host, target.host);
  assert.equal(asked[0]!.headers.origin, target.origin);

  const other = new WebSocket(`ws://${host}/ws`, { origin: 'https://example.com' });
  const [error] = await once(other, 'error') as [Error];
  assert.match(error.message, /403/);
  assert.equal(asked[1]!.headers.origin, 'https://example.com');
});

test('pages pass through as they are', async (t) => {
  const { host, asked, target } = await setUp(t, QUICK);
  const answer = await fetch(`http://${host}/a/b?c=d`, { method: 'POST', body: 'hello' });
  assert.equal(answer.status, 201);
  assert.equal(answer.headers.get('x-from'), 'stand-in');
  assert.equal(await answer.text(), 'POST /a/b?c=d hello');
  assert.equal(asked[0]!.headers.host, target.host);
  // A redirect stays on the proxy rather than going around it.
  const away = await fetch(`http://${host}/away`, { redirect: 'manual' });
  assert.equal(away.headers.get('location'), '/there?x=1');
});

test('when the server is not there, it says so', async (t) => {
  const { host, http } = await setUp(t, QUICK);
  http.closeAllConnections();
  await new Promise((resolve) => http.close(resolve));
  const answer = await fetch(`http://${host}/`);
  assert.equal(answer.status, 502);
  assert.match(await answer.text(), /Nothing answers/);
  const [error] = await once(new WebSocket(`ws://${host}/ws`), 'error') as [Error];
  assert.match(error.message, /502/);
});
