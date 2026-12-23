import { angleTo, clamp, STILL } from '../src/physics.ts';
import type { Body, Fly } from '../src/physics.ts';
import { Match } from '../src/match.ts';
import type { Gull } from '../src/match.ts';
import type { SnackKind } from '../src/snacks.ts';
import { TICK_MS } from '../src/tuning.ts';

export const DT = TICK_MS / 1000;

/** Repeatable random numbers. */
export function dice(seed: number): () => number {
  let n = seed;
  return () => ((n = (n * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

/** A match whose first round has just begun. */
export function playing(ids: string[] = ['a', 'b'], rounds = 3, seed = 7): Match {
  const match = new Match(ids, rounds, dice(seed));
  run(match, 60, () => match.phase === 'play');
  return match;
}

/** Runs until `until` says so, or `seconds` have gone. Returns how long it took. */
export function run(match: Match, seconds: number, until: () => boolean = () => false, each: () => void = () => {}): number {
  let ticks = 0;
  while (!match.finished && ticks * DT < seconds && !until()) {
    each();
    match.madeAt += TICK_MS;
    match.tick();
    ticks++;
  }
  return ticks * DT;
}

export function put(match: Match, id: string, x: number, y: number, z: number, more: Partial<Gull> = {}): Gull {
  return Object.assign(match.gull(id)!, { x, y, z, yaw: 0, vy: 0, speed: 16, tumble: 0, safe: 0, fly: STILL }, more);
}

/** The only snack about is this one, lying at a place. */
export function lying(match: Match, kind: SnackKind, x: number, y: number, z: number) {
  const snack = { id: 9999, kind, spot: -1, x, y, z, vx: 0, vy: 0, vz: 0, age: 2, by: '' };
  match.snacks = [snack];
  return snack;
}

/** Stops new snacks turning up, for tests that count them. */
export function noMore(match: Match): void {
  Object.defineProperty(match, 'wanted', { value: 0 });
}

/** The controls that take a gull to somewhere. It slows down and comes round again if it's too close to turn. */
export function toward(b: Body, to: { x: number; y: number; z: number }): Fly {
  const far = Math.hypot(to.x - b.x, to.z - b.z);
  const off = angleTo(b.yaw, Math.atan2(to.x - b.x, to.z - b.z));
  const sharp = Math.abs(off) > 0.5;
  // Inside its own turning circle it flies on a bit first.
  const past = far < 9 && Math.abs(off) > 1.2;
  return {
    steer: past ? 0 : clamp(-off * 3, -1, 1), push: sharp ? -1 : 0, flap: b.y < to.y - 0.4, dive: b.y > to.y + Math.max(1.2, far * 0.6),
  };
}
