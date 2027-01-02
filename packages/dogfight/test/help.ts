import { fly, HANDS_OFF, newPlane, TRICK } from '../src/flight.ts';
import type { Plane, Stick } from '../src/flight.ts';
import { STEP_S } from '../src/tuning.ts';
import type { World } from '../src/world.ts';

/** Open sea with nothing in it. */
export const EMPTY: World = { radius: 500, ceiling: 200, groundAt: () => 0, obstacles: [], start: { out: 360, high: 70 } };

const hill = (x: number, z: number, wide: number, high: number, d = Math.hypot(x, z)) => (d >= wide ? 0 : high * (1 - (d / wide) ** 2) ** 2);

/** A bit of everything: two hills, a tall post, a ball in the air, an arch, and a tight corner. */
export const BUSY: World = {
  ...EMPTY,
  groundAt: (x, z) => hill(x - 120, z, 70, 50) + hill(x + 150, z - 60, 50, 40),
  obstacles: [
    { a: [0, 0, 150], b: [0, 90, 150], r: 9 },
    { a: [-60, 90, -60], b: [-60, 90, -60], r: 12 },
    { a: [-30, -5, -200], b: [-22, 50, -200], r: 8 },
    { a: [30, -5, -200], b: [22, 50, -200], r: 8 },
    { a: [-22, 50, -200], b: [22, 50, -200], r: 8 },
    { a: [200, 0, 200], b: [200, 120, 200], r: 10 },
    { a: [222, 0, 205], b: [222, 120, 205], r: 10 },
  ],
};

export const stick = (s: Partial<Stick>): Stick => ({ ...HANDS_OFF, ...s });

export const plane = (x = 0, y = 90, z = 0, yaw = 0): Plane => newPlane(x, y, z, yaw);

/** Flies for a while, with `look` after each step. */
export function run(p: Plane, s: Partial<Stick> | ((t: number) => Partial<Stick>), seconds: number, world = EMPTY, look: (p: Plane, t: number) => void = () => {}): Plane {
  for (let t = 0; t < seconds - 1e-9; t += STEP_S) {
    fly(p, stick(typeof s === 'function' ? s(t) : s), STEP_S, world);
    look(p, t);
  }
  return p;
}

/** Presses a trick's button once and flies until it's over. */
export function trick(p: Plane, which: Stick['trick'], world = EMPTY, look: (p: Plane, t: number) => void = () => {}): Plane {
  run(p, { trick: which }, STEP_S, world, look);
  for (let n = 0; p.trick !== TRICK.none && n < 1000; n++) run(p, {}, STEP_S, world, look);
  return p;
}

/** Random numbers that are the same every time. */
export function dice(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}
