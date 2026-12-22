import { ITEMS, KINDS } from '../src/items.ts';
import type { ItemKind } from '../src/items.ts';
import { Match } from '../src/match.ts';
import type { MatchOptions, Person } from '../src/match.ts';
import { groundAt } from '../src/purse.ts';
import type { Phase } from '../src/shared.ts';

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
  for (let i = 0; i < 10_000; i++) {
    if (done()) return;
    match.tick();
  }
  throw new Error('It never happened');
};
export const untilPhase = (match: Match, phase: Phase) => until(match, () => match.phase === phase);
export const run = (match: Match, seconds: number) => { for (let t = 0; t < Math.round(seconds * 20); t++) match.tick(); };

export function place(p: Person, x: number, z: number): void {
  Object.assign(p, { x, z, y: groundAt(x, z), vx: 0, vy: 0, vz: 0, past: [] });
}

/** Makes these players what she wants, and everyone else something she doesn't. */
export function choose(match: Match, right: string[], wanted: ItemKind = 'coin'): void {
  match.wanted = wanted;
  match.clues = [...ITEMS[wanted].traits];
  const others = KINDS.filter((k) => k !== wanted);
  match.players.forEach((p, i) => { p.kind = right.includes(p.id) ? wanted : others[i % others.length]!; });
}

/** A game that's just said "go", with the hand coming down in the middle of the floor each time and nobody near. */
export function started(ids: string[], right: string[], options: MatchOptions = {}): Match {
  const match = new Match(ids, { random: seeded(7), ...options });
  untilPhase(match, 'play');
  choose(match, right);
  match.spots = match.spots.map(() => ({ x: 0, z: 0 }));
  spread(match);
  return match;
}

/** Far from the middle, and from each other. */
export const spread = (match: Match) => match.players.forEach((p, i) => place(p, i % 2 ? 4 : -4, -1.6 + (i >> 1) * 1.3));

/** Runs until just after the hand closes, with these players put under it (nearest first) at the last moment. */
export function reach(match: Match, under: string[] = []): void {
  until(match, () => match.hand?.stage === 'drop');
  spread(match);
  under.forEach((id, i) => place(match.find(id)!, i * 1.15, 0));
  until(match, () => match.hand?.stage === 'lift');
}

/** Runs until the hand has gone, or the round is over. */
export const lifted = (match: Match) => until(match, () => match.hand?.stage !== 'lift');
