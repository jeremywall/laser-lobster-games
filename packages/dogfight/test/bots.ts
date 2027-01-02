import { Bot, spreadSkills } from '../src/bot.ts';
import { Match } from '../src/match.ts';
import { EDGE, TICK_MS } from '../src/tuning.ts';
import type { World } from '../src/world.ts';
import { dice } from './help.ts';
import { Pretend } from './players.ts';
import type { Skill } from './players.ts';

/** Whole games with bots in, for the engine's tests and each game's. */

const TICK = TICK_MS / 1000;

/** Somebody who only flies about, and never shoots or dodges. */
export const TOURIST = 'tourist';
export type Person = Skill | typeof TOURIST;

/** How one plane's game went. Times are in seconds. */
export interface Flown {
  id: string;
  score: number;
  downs: number;
  bumps: number;
  /** The longest it went round without getting 60 from where it was. */
  circled: number;
  /** The longest it was in the strip at the edge. */
  edge: number;
  /** All the time bots spent chasing it, and the longest that more than 3 were at once. */
  chased: number;
  crowded: number;
}

export interface Played {
  flown: Flown[];
  takedowns: number;
  /** Nobody got these. */
  nobody: number;
  /** How long each chase lasted. */
  chases: number[];
  shots: number;
  hits: number;
  launched: number;
  landed: number;
  /** Everything the match and the bots took, for each tick, in milliseconds. */
  matchMs: number;
  botsMs: number;
  winners: string[];
}

export function play(seed: number, bots: number, world: World, people: readonly Person[] = []): Played {
  const roll = dice(seed * 7919 + 13);
  for (let i = 0; i < 3; i++) roll();
  const ids = [...people.map((_, i) => `p${i}`), ...Array.from({ length: bots }, (_, i) => `bot-${i + 1}`)];
  const m = new Match(ids, world);
  const minds = people.map((p) => (p === TOURIST ? null : new Pretend(p, world, roll)));
  const skills = spreadSkills(bots);
  const robots = skills.map((s, i) => new Bot(`bot-${i + 1}`, s, world, roll));
  const out: Played = { flown: [], takedowns: 0, nobody: 0, chases: [], shots: 0, hits: 0, launched: 0, landed: 0, matchMs: 0, botsMs: 0, winners: [] };
  const logs = new Map(ids.map((id) => [id, { downs: 0, circled: 0, edge: 0, chased: 0, crowded: 0, at: [0, 0], since: 0, edged: 0, crowd: 0 }]));
  const chasing = robots.map(() => ({ on: null as string | null, for: 0 }));
  let ticks = 0;
  for (let t = 0; !m.finished; t += TICK) {
    const now = m.view();
    minds.forEach((mind, i) => {
      const id = ids[i]!;
      if (mind) return mind.think(id, now, m, t);
      // Gentle turns, and back to the middle now and then.
      const p = now.planes.find((o) => o.id === id)!;
      const ground = Math.max(...[0, 20, 40].map((d) => world.groundAt(p.x + Math.sin(p.yaw) * d, p.z + Math.cos(p.yaw) * d)));
      m.steer(id, Math.sin(t * 0.4) * 0.6, p.y < ground + 20 ? 0.8 : p.y > 110 ? -0.3 : Math.sin(t * 0.23) * 0.3, 0, 0);
    });
    const a = performance.now();
    for (const b of robots) b.think(now, m);
    const b = performance.now();
    m.madeAt += TICK_MS;
    m.tick();
    out.botsMs += b - a;
    out.matchMs += performance.now() - b;
    ticks++;
    const view = m.view();
    for (const n of view.news) {
      if (n.what === 'shot') out.shots++;
      else if (n.what === 'hit') out.hits++;
      else if (n.what === 'launch') out.launched++;
      else if (n.what === 'pop' && n.hit) out.landed++;
      else if (n.what === 'down') {
        out.takedowns++;
        if (n.by === null) out.nobody++;
        logs.get(n.on)!.downs++;
      }
    }
    m.sent();
    if (view.phase !== 'play') continue;
    robots.forEach((r, i) => {
      const c = chasing[i]!;
      if (r.chasing !== c.on) {
        if (c.on) out.chases.push(c.for);
        c.on = r.chasing;
        c.for = 0;
      }
      c.for += TICK;
    });
    for (const p of view.planes) {
      const l = logs.get(p.id)!;
      const after = robots.filter((r) => r.chasing === p.id).length;
      l.chased += after * TICK;
      l.crowd = after > 3 ? l.crowd + TICK : 0;
      l.crowded = Math.max(l.crowded, l.crowd);
      if (p.out > 0 || Math.hypot(p.x - l.at[0]!, p.z - l.at[1]!) > 60) {
        l.at = [p.x, p.z];
        l.since = 0;
      }
      l.since += TICK;
      l.circled = Math.max(l.circled, l.since);
      l.edged = p.out === 0 && Math.hypot(p.x, p.z) > world.radius - EDGE.band ? l.edged + TICK : 0;
      l.edge = Math.max(l.edge, l.edged);
    }
  }
  out.botsMs /= ticks;
  out.matchMs /= ticks;
  out.winners = m.winners;
  out.flown = m.view().planes.map((p) => {
    const { downs, circled, edge, chased, crowded } = logs.get(p.id)!;
    return { id: p.id, score: p.score, downs, bumps: p.bumps, circled, edge, chased, crowded };
  });
  return out;
}

const middle = (all: readonly number[]): number => [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)] ?? 0;
const sum = (all: readonly number[]): number => all.reduce((a, b) => a + b, 0);

/** One line about some games. */
export function describe(games: readonly Played[]): string {
  const all = games.flatMap((g) => g.flown);
  const chases = games.flatMap((g) => g.chases);
  const long = [...chases].sort((a, b) => a - b);
  const of = (k: 'shots' | 'hits' | 'launched' | 'landed') => sum(games.map((g) => g[k]));
  const worst = (k: 'circled' | 'edge' | 'crowded') => Math.max(...all.map((f) => f[k])).toFixed(1);
  return `${games.map((g) => g.takedowns).join(', ')} takedowns (${sum(games.map((g) => g.nobody))} to nobody); chases ${middle(chases).toFixed(1)} s in the middle, ${long[Math.floor(long.length * 0.9)]?.toFixed(1)} s at 90%, ${long.at(-1)?.toFixed(1)} s at most; `
    + `${Math.round((of('hits') / of('shots')) * 100)}% of shots hit, ${of('landed')} of ${of('launched')} missiles; ${(sum(all.map((f) => f.bumps)) / games.length).toFixed(0)} bumps a game; `
    + `at most ${worst('circled')} s in one place, ${worst('edge')} s at the edge, ${worst('crowded')} s with over 3 after one; bots take ${(sum(games.map((g) => g.botsMs)) / games.length).toFixed(3)} ms of each 50, the rest ${(sum(games.map((g) => g.matchMs)) / games.length).toFixed(3)}`;
}
