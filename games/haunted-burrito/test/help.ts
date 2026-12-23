import { floorAt, planBites } from '../src/burrito.ts';
import { Match } from '../src/match.ts';
import type { Person } from '../src/match.ts';
import type { Meal, Phase } from '../src/shared.ts';
import { MEALS } from '../src/shared.ts';
import { RADIUS, TICK_MS } from '../src/tuning.ts';

/** Random numbers that come out the same every time. */
export function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const until = (match: Match, done: () => boolean) => {
  for (let i = 0; i < 20_000; i++) {
    if (done()) return;
    match.tick();
  }
  throw new Error('It never happened');
};
export const untilPhase = (match: Match, phase: Phase) => until(match, () => match.phase === phase);
export const run = (match: Match, seconds: number) => { for (let t = 0; t < Math.round((seconds * 1000) / TICK_MS); t++) match.tick(); };

export const ids = (n: number) => Array.from({ length: n }, (_, i) => String.fromCharCode(97 + i));

/** Stands someone on the floor, going nowhere. */
export function place(p: Person, x: number, meal: Meal = 'burrito'): void {
  Object.assign(p, { x, y: floorAt(x, meal) - RADIUS, vx: 0, vy: 0, air: 0 });
}

/** A round that's just said "go", with no loose filling, and players a, b, c... The first bite is from the left. */
export function started(count: number, rounds = 3): Match {
  const match = new Match(ids(count), { rounds, random: seeded(7) });
  untilPhase(match, 'ready');
  begin(match);
  return match;
}

/** Tidies up a round, whichever way it was dealt, and runs until "go". */
export function begin(match: Match): void {
  untilPhase(match, 'play');
  match.filling = [];
  // No trouble either, unless a test asks for it.
  match.plan = planBites(-1, undefined, match.tube.meal);
  match.mouth = -1;
  // Tricks are ready at once.
  for (const p of match.players) p.trickAt = match.now;
}

/** Takes the bites out of a round, so nothing tips and nobody's bitten. An end can be open already. */
export function calm(match: Match, open: 'left' | 'none' = 'none'): Match {
  match.plan = { first: -1, bites: [], troubles: [], drop: null, turns: [] };
  if (open === 'left') Object.assign(match.tube, { left: -15, leftOpen: true });
  return match;
}

/** Keeps someone holding the grab button (browsers say so again every half a second). */
export function keepHolding(match: Match, id: string, seconds: number, push = 0): void {
  for (let t = 0; t < Math.round((seconds * 1000) / TICK_MS); t++) {
    match.steer(id, push, 0, true, 0);
    match.tick();
  }
}

/** Eats these players right now, all together. */
export function eatNow(match: Match, ...who: string[]): void {
  for (const id of who) Object.assign(match.find(id)!, { mode: 'hang', dropAt: match.now });
  match.tick();
}

/** A round with this food, just like `started`. */
export function startedWith(meal: Meal, count: number): Match {
  const match = new Match(ids(count), { random: seeded(7) });
  // Straight to the round it's on the menu.
  match.round = MEALS.indexOf(meal);
  match.phase = 'scores';
  match.clock = 0;
  match.tick();
  begin(match);
  return match;
}
