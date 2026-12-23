import { Match } from '../src/match.ts';
import type { Person, Target } from '../src/match.ts';
import { cells, cellAt, groundAt } from '../src/town.ts';
import type { BuildingKind, Lot } from '../src/town.ts';
import type { MonsterKind, Phase } from '../src/shared.ts';
import { SMASH_WAIT } from '../src/tuning.ts';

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

export function place(p: Person, x: number, z: number, yaw = p.yaw, match?: Match): void {
  Object.assign(p, { x, z, yaw, y: match ? groundAt(match.town, x, z) : 0, vx: 0, vy: 0, vz: 0, past: [] });
}

/** A game that's just said "go", with everyone in a row on the road at the front, no sign of Dad or the train, and nobody pushing anything. */
export function started(ids: string[], seed = 7): Match {
  const match = new Match(ids, seeded(seed));
  untilPhase(match, 'play');
  match.visits = [];
  match.train.backAt = Infinity;
  const road = cells(1, '=').filter((c) => c.row === 5).map((c) => cellAt(c.column, c.row));
  match.players.forEach((p, i) => place(p, road[i]!.x, road[i]!.z, 0));
  return match;
}

/** An empty table but for these buildings, new. */
export function build(match: Match, lots: Partial<Lot>[]): Target[] {
  match.town = lots.map((lot): Target => {
    const whole: Lot = { kind: 'house', x: 0, z: 0, w: 1.3, d: 1.2, floors: 1, ...lot };
    return { lot: whole, floors: Array.from({ length: whole.floors }, (_, was) => ({ was, hurt: 0 })), fall: null, rev: 0, helpers: new Map(), by: null };
  });
  return match.town;
}

/** Presses the power button, as this monster, with no wait left over from the last time. */
export function power(match: Match, id: string, kind: MonsterKind): void {
  Object.assign(match.find(id)!, { kind, powerReadyAt: 0 });
  match.power(id);
  match.tick();
}

/** One smash, and then the wait for the next. */
export function smash(match: Match, id: string, times = 1): void {
  for (let i = 0; i < times; i++) {
    match.smash(id);
    run(match, SMASH_WAIT + 0.1);
  }
}

export const score = (match: Match, id: string) => match.find(id)!.score;
export const find = (match: Match, kind: BuildingKind) => match.town.find((b) => b.lot.kind === kind)!;

/** Dad's footsteps start now. He looks for `lasts` seconds, or with `looks` false he only stops at the door. */
export function dadComes(match: Match, looks = true, lasts = 3): void {
  match.visits = [{ starts: match.now - match.startedAt, looks, lasts }];
}
