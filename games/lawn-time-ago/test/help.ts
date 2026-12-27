import { COURSES } from '../src/courses.ts';
import { autoDrive } from '../src/driver.ts';
import type { Plan } from '../src/driver.ts';
import { groundFor } from '../src/history.ts';
import { Lawn } from '../src/lawn.ts';
import { Match } from '../src/match.ts';
import type { Mower } from '../src/match.ts';
import { TICK_MS } from '../src/tuning.ts';

export const DT = TICK_MS / 1000;

/** The first track, which most tests use. The ones about tracks go through them all. */
export const course = COURSES[0]!;
/** Its first pond. */
export const pond = course.ponds[0]!;

/** A match that has just started racing, with everyone sitting still. `picks` is the track of each race. There are no boost boxes in this first age: `putBoxes` puts some out. */
export function racing(ids: string[] = ['a', 'b'], age = 0, history: (string | null)[] = [], picks = [0]): Match {
  const match = new Match(ids, picks, dice(7));
  while (match.phase !== 'play') match.tick();
  match.putBoxes([]);
  if (age > 0) {
    match.age = age;
    history.forEach((by, i) => { match.history[i] = by; });
    match.ground = groundFor(match.course, age, match.history);
    match.lawn = new Lawn(match.ground);
  }
  return match;
}

export function put(match: Match, id: string, s: number, side = 0, speed = 0): Mower {
  const m = match.mower(id)!;
  const { track } = match.course;
  Object.assign(m, track.pointAt(s, side), { speed, kx: 0, kz: 0, drift: 0, charge: 0, boost: 0, hold: 0, dunk: 0, hurt: 0, safe: 0, hover: 0 });
  m.s = track.locate(m.x, m.z, s).s;
  // As if they'd driven there from the start.
  m.progress = s > track.length / 2 ? s : track.gap(0, m.s);
  m.stuck = { x: m.x, z: m.z, time: 0 };
  return m;
}

/** Runs until `until` says so, or `seconds` have gone. Returns how long it took. */
export function run(match: Match, seconds: number, until: () => boolean = () => false, each: () => void = () => {}): number {
  let ticks = 0;
  while (!match.finished && ticks * DT < seconds && !until()) {
    each();
    match.tick();
    ticks++;
  }
  return ticks * DT;
}

/** Repeatable random numbers. */
export function dice(seed: number): () => number {
  let n = seed;
  return () => ((n = (n * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

/** Lets the simple driver drive these players for a tick. */
export function auto(match: Match, plans: Record<string, Plan>): void {
  for (const [id, plan] of Object.entries(plans)) {
    const m = match.mower(id);
    if (!m) continue;
    const d = autoDrive(m, m.s, match.ground, match.history, plan);
    match.steer(id, d.steer, d.gas, d.drift, 0);
  }
}
