/**
 * How hard the game is: whole games played by the scripted crews, 40 of each, for the table in DESIGN.md. It's not a
 * test, since it takes a minute or more. Run it after changing a number in tuning.ts or anything in bot.ts:
 *
 *   node test/balance.ts                      every crew, on every difficulty
 *   node test/balance.ts normal 200           one difficulty (or `all`), with more games, for a steadier answer
 *   node test/balance.ts hard 40 1+3          and one crew: 1 person and 3 bots, 1 who stands still is `0+3`
 */
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { Bot } from '../src/bot.ts';
import { Match } from '../src/match.ts';
import type { Difficulty } from '../src/tuning.ts';
import { PEOPLE, playGame, seeded } from './helpers.ts';

/** Which game to play. With no `people`, one person is there but never touches the controls. */
interface Job { difficulty: Difficulty; people: number; bots: number; seed: number }
interface Result {
  won: boolean;
  /** For each floor: how long it took and the fright meter when it was won, or null if it never was, and how many times it was lost. */
  floors: { seconds: number; fright: number; boss: number; won: boolean; lost: number }[];
  /** How many ghosts bots banked, and how many everyone did. */
  byBots: number;
  banked: number;
  overheats: number;
}

function playOne({ difficulty, people, bots: count, seed }: Job): Result {
  const crew = ['a', 'b', 'c', 'd'].slice(0, Math.max(1, people));
  const botIds = ['x', 'y', 'z'].slice(0, count);
  const m = new Match([...crew, ...botIds], difficulty, seeded(seed * 77), botIds);
  const bots = botIds.map((id, i) => new Bot(id, seeded(seed * 77 * 31 + i)));
  const floors = [0, 1, 2].map(() => ({ seconds: 0, fright: 0, boss: 0, won: false, lost: 0 }));
  const tick = m.tick.bind(m);
  m.tick = () => {
    const { phase, round, losses } = m;
    if (phase === 'play' && m.boss) floors[round - 1]!.boss += 0.05;
    tick();
    if (m.losses > losses) Object.assign(floors[round - 1]!, { lost: floors[round - 1]!.lost + 1, boss: 0 });
    // Floors are won between ticks, as the last ghost is banked.
    const next = m.phase === 'vote' || (m.phase === 'over' && m.won);
    if (next && !floors[m.round - 1]!.won) Object.assign(floors[m.round - 1]!, { won: true, seconds: m.seconds, fright: m.fright });
  };
  playGame(m, PEOPLE, bots, 3000, people === 0);
  const tally = (list: typeof m.players) => list.reduce((sum, p) => sum + p.tally.banked, 0);
  return {
    won: m.won, floors, byBots: tally(m.players.filter((p) => p.bot)), banked: tally(m.players),
    overheats: m.players.reduce((sum, p) => sum + p.overheats, 0) / m.players.length,
  };
}

const CREWS: [people: number, bots: number][] = [[1, 0], [2, 0], [3, 0], [4, 0], [1, 1], [1, 2], [1, 3], [0, 3]];
const mean = (list: number[]) => (list.length === 0 ? NaN : list.reduce((sum, n) => sum + n, 0) / list.length);
/** The middle one, and the ones a quarter of the way in from each end. */
const spread = (list: number[]) => {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted.length === 0 ? '-' : [0.25, 0.5, 0.75].map((share) => sorted[Math.floor((sorted.length - 1) * share)]!.toFixed(0)).join('/');
};

async function main(): Promise<void> {
  const [which = 'all', many = '40', only] = process.argv.slice(2);
  const games = Number(many);
  const levels = (['easy', 'normal', 'hard'] as Difficulty[]).filter((d) => which === 'all' || which.split(',').includes(d));
  const rows = levels.flatMap((difficulty) => CREWS
    .filter(([people, bots]) => !only || only.split(',').includes(`${people}+${bots}`))
    .map(([people, bots]) => ({ difficulty, people, bots, results: [] as Result[] })));
  const jobs = rows.flatMap((row, at) => Array.from({ length: games }, (_, i) => ({ at, job: { difficulty: row.difficulty, people: row.people, bots: row.bots, seed: i + 1 } })));
  await Promise.all(Array.from({ length: availableParallelism() }, () => new Promise<void>((done, fail) => {
    const worker = new Worker(new URL(import.meta.url));
    let at = 0;
    const next = () => {
      const job = jobs.pop();
      if (!job) return void worker.terminate().then(() => done());
      at = job.at;
      worker.postMessage(job.job);
    };
    worker.on('message', (result: Result) => {
      rows[at]!.results.push(result);
      next();
    });
    worker.on('error', fail);
    next();
  })));
  console.log('Fright is a quarter of the way in, the middle and three quarters, of the floors that were won.\n');
  console.log('level  crew  won      seconds (boss)       floors lost   fright 1    fright 2    fright 3    by bots  hot');
  for (const { difficulty, people, bots, results } of rows) {
    const floor = (i: number) => results.map((r) => r.floors[i]!).filter((f) => f.won);
    const seconds = [0, 1, 2].map((i) => mean(floor(i).map((f) => f.seconds)).toFixed(0)).join(', ');
    console.log([
      difficulty.padEnd(6), `${people}+${bots}`.padEnd(5), `${results.filter((r) => r.won).length}/${games}`.padEnd(8),
      `${seconds} (${mean(floor(2).map((f) => f.boss)).toFixed(0)})`.padEnd(20),
      [0, 1, 2].map((i) => results.reduce((sum, r) => sum + r.floors[i]!.lost, 0)).join(', ').padEnd(13),
      ...[0, 1, 2].map((i) => spread(floor(i).map((f) => f.fright)).padEnd(11)),
      `${((100 * results.reduce((sum, r) => sum + r.byBots, 0)) / results.reduce((sum, r) => sum + r.banked, 0)).toFixed(0)}%`.padEnd(8),
      mean(results.map((r) => r.overheats)).toFixed(1),
    ].join(' '));
  }
}

if (isMainThread) await main();
else parentPort!.on('message', (job: Job) => parentPort!.postMessage(playOne(job)));
