/**
 * What `pnpm lag` runs: a pretend bad connection in front of a game server, for playing with lag
 * on purpose. See "Playing with lag on purpose" in the README.
 */
import { networkInterfaces } from 'node:os';
import { parseArgs } from 'node:util';
import { DEFAULT_PROFILE, PROFILES, describe, withNumbers } from './profiles.ts';
import type { Settings } from './profiles.ts';
import { startProxy } from './proxy.ts';
import { checkTarget, readTarget } from './target.ts';

const HELP = `pnpm lag [${Object.keys(PROFILES).join(' | ')}] [options]

  --to <address>  The server to sit in front of (http://localhost:5173, what pnpm dev runs)
  --port <n>      The port to open here (5180)

  Your own numbers, in milliseconds, over the profile's:
  --delay <ms>    How long every message takes, each way
  --vary <ms>     Up to this much more, at random
  --stall <ms>    How long nothing gets through (0 for never)
  --every <ms>    About how often that happens`;

async function main(): Promise<void> {
  const text = { type: 'string' } as const;
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      to: { ...text, default: 'http://localhost:5173' }, port: { ...text, default: '5180' },
      delay: text, vary: text, stall: text, every: text, help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) return console.log(HELP);

  const [name = DEFAULT_PROFILE, ...extra] = positionals;
  const base = Object.hasOwn(PROFILES, name) ? PROFILES[name] : undefined;
  if (!base || extra.length) throw new Error(`Pick one profile: ${Object.keys(PROFILES).join(', ')}.`);
  const port = Number(values.port);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error('--port takes a port number, such as 5180.');

  const numbers: Partial<Settings> = {};
  for (const key of ['delay', 'vary', 'stall', 'every'] as const) {
    if (values[key] !== undefined) numbers[key] = values[key].trim() ? Number(values[key]) : NaN;
  }
  const choices = Object.entries(PROFILES);
  let current = name;
  if (Object.keys(numbers).length) {
    current = 'yours';
    choices.push([current, withNumbers(base, numbers)]);
  }

  const target = readTarget(values.to);
  await checkTarget(target);
  const proxy = await startProxy(target, choices.find(([n]) => n === current)![1], port).catch((error: NodeJS.ErrnoException) => {
    throw error.code === 'EADDRINUSE' ? new Error(`Port ${port} is taken. Is pnpm lag already running? Or pick another with --port.`) : error;
  });

  console.log(`\nA pretend bad connection to ${target.origin}. Open:\n`);
  console.log(`  On this computer:  http://localhost:${port}`);
  for (const address of wifiAddresses()) console.log(`  On your Wi-Fi:     http://${address}:${port}`);
  console.log('');
  choices.forEach(([n, settings], i) => console.log(`  ${i + 1}  ${n.padEnd(6)} ${describe(settings)}`));
  console.log('');
  const sayNow = () => console.log(`Now: ${current}`);

  const { stdin } = process;
  if (stdin.isTTY) {
    console.log(`Press 1 to ${choices.length} to switch while you play, or q to stop.`);
    stdin.setRawMode(true).setEncoding('utf8').on('data', (key: string) => {
      if (key === 'q' || key === '\u0003') process.exit(); // Raw mode turns Ctrl+C into a key.
      const choice = choices[Number(key) - 1];
      if (!choice) return;
      current = choice[0];
      proxy.use(choice[1]);
      sayNow();
    });
  }
  sayNow();
}

function wifiAddresses(): string[] {
  return Object.values(networkInterfaces()).flatMap((list) => list ?? [])
    .filter((a) => a.family === 'IPv4' && !a.internal).map((a) => a.address);
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
