import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PROFILES, describe, withNumbers } from '../src/profiles.ts';
import { checkTarget, readTarget } from '../src/target.ts';

const MAIN = fileURLToPath(new URL('../src/main.ts', import.meta.url));

/** Runs `pnpm lag` with these words after it, until it stops by itself. */
const run = (...args: string[]) => new Promise<{ code: unknown; said: string }>((resolve) => {
  execFile(process.execPath, [MAIN, ...args], (error, out, err) => resolve({ code: error?.code ?? 0, said: out + err }));
});

test('prod is refused, however it is written', async () => {
  for (const address of [
    'https://play.laserlobster.com', 'http://play.laserlobster.com', 'https://PLAY.LaserLobster.com/#TACO-4827',
    'https://play.laserlobster.com.', 'https://play.laserlobster.com:443', 'https://laserlobster.com', 'https://www.laserlobster.com',
    'https://beta.laserlobster.com@play.laserlobster.com',
  ]) assert.throws(() => readTarget(address), /real site/, address);

  const { code, said } = await run('--to', 'https://play.laserlobster.com');
  assert.equal(code, 1);
  assert.match(said, /real site/);
});

test('a server that says it is prod is refused under any address', async (t) => {
  let environment: string | null = 'prod';
  const server = createServer((_, res) => res.end(JSON.stringify({ environment })));
  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  t.after(() => server.close());
  const target = readTarget(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  await assert.rejects(checkTarget(target), /real site/);
  for (environment of ['beta', null]) await checkTarget(target);
});

test('beta and local servers are allowed', () => {
  assert.equal(readTarget('https://beta.laserlobster.com/#TACO-4827').href, 'https://beta.laserlobster.com/');
  assert.equal(readTarget('http://beta.laserlobster.com').href, 'https://beta.laserlobster.com/');
  assert.equal(readTarget('http://localhost:5173').href, 'http://localhost:5173/');
  assert.throws(() => readTarget('localhost:5173'), /whole address/);
  assert.throws(() => readTarget('beta.laserlobster.com'), /whole address/);
});

test('numbers set by hand go over the profile', () => {
  assert.deepEqual(withNumbers(PROFILES.bumpy!, { delay: 80 }), { ...PROFILES.bumpy, delay: 80 });
  assert.deepEqual(withNumbers(PROFILES.bumpy!, { stall: 0 }), { ...PROFILES.bumpy, stall: 0, every: 0 });
  assert.throws(() => withNumbers(PROFILES.lag!, { delay: -1 }), /--delay/);
  assert.throws(() => withNumbers(PROFILES.lag!, { vary: NaN }), /--vary/);
  assert.throws(() => withNumbers(PROFILES.lag!, { stall: 500 }), /--every/);
  assert.throws(() => withNumbers(PROFILES.lag!, { every: 5_000 }), /--stall/);
  assert.equal(describe(PROFILES.bumpy!), '40 to 100 ms each way, stuck for 0.3 s about every 5 s');
});

test('a wrong word on the command line says what to do', async () => {
  const { code, said } = await run('terrible');
  assert.equal(code, 1);
  assert.match(said, /good, lag, bumpy, bad/);
});
