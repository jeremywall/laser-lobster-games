import { BACK_Z, CANOPY, FRONT_Z, HALF_X, UMBRELLAS } from './beach.ts';
import { clamp, topAt } from './physics.ts';
import type { Body } from './physics.ts';
import { FRIES, HOT_DOG, ICE_CREAM, PIZZA, SODA, WATERMELON } from './snacks.ts';
import type { SnackKind } from './snacks.ts';
import { TICK_MS } from './tuning.ts';

/**
 * How a dropped snack comes down, and how much of a mess it makes. The browser runs the same code to show where yours would
 * land, so the ring on the sand is right.
 */

export interface Falling {
  kind: SnackKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Seconds since it was let go. */
  age: number;
  bounces: number;
}

export interface Splat {
  /** How far round it people get hit, and gulls, and how far above it. */
  people: number;
  gulls: number;
  high: number;
  /** It carries on after hitting somebody, and hits whoever it touches on the way. */
  through: boolean;
}

const SPLATS: Record<SnackKind, Splat> = {
  [FRIES]: { people: 2.5, gulls: 3, high: 2, through: false },
  [HOT_DOG]: { people: 1.6, gulls: 1.8, high: 1.5, through: true },
  [ICE_CREAM]: { people: 1.9, gulls: 2.2, high: 1.8, through: false },
  [SODA]: { people: 3, gulls: 4, high: 3, through: false },
  [WATERMELON]: { people: 3.6, gulls: 4.2, high: 3, through: false },
  [PIZZA]: { people: 1.8, gulls: 2.1, high: 1.6, through: true },
};
export const splatOf = (kind: SnackKind): Splat => SPLATS[kind]!;

/** How much of your own speed goes with it, how hard it falls, and how high it lies. */
const CARRIED = 0.6;
const FALL = 22;
const LYING = 0.3;
/** A hot dog bounces this many times, this high. */
export const HOPS = 3;
const HOP = 8;
/** A pizza flies off this much faster than you were going, and hardly falls at first. */
const FRISBEE = { faster: 13, fall: 5, seconds: 1.5 } as const;
/** Nothing's in the air for longer than this. */
const LONGEST = 5;

/** What a gull's snack does when it's let go. */
export function launch(b: Pick<Body, 'x' | 'y' | 'z' | 'yaw' | 'speed' | 'vy'>, kind: SnackKind): Falling {
  const speed = b.speed * CARRIED + (kind === PIZZA ? FRISBEE.faster : 0);
  return {
    kind, x: b.x, y: Math.max(LYING + 0.05, b.y - 0.6), z: b.z, vx: Math.sin(b.yaw) * speed, vy: kind === PIZZA ? 0 : Math.min(0, b.vy * 0.5), vz: Math.cos(b.yaw) * speed, age: 0, bounces: 0,
  };
}

/** What a snack touched on its way down: an umbrella, or the ground, the pier or the sea. */
export interface Touch { umbrella: number; done: boolean }

/** Moves it by `dt`, and says if it touched anything. */
export function stepFall(f: Falling, dt: number): Touch | null {
  const frisbee = f.kind === PIZZA && f.age < FRISBEE.seconds;
  f.age += dt;
  f.vy -= (frisbee ? FRISBEE.fall : FALL) * dt;
  const was = f.y;
  f.x = clamp(f.x + f.vx * dt, -HALF_X, HALF_X);
  f.z = clamp(f.z + f.vz * dt, BACK_Z, FRONT_Z);
  f.y += f.vy * dt;
  const umbrella = UMBRELLAS.findIndex((u) => {
    const far = Math.hypot(f.x - u.x, f.z - u.z);
    // Only from above: it falls straight past from the side.
    return far < CANOPY.radius && was > CANOPY.low && f.y <= CANOPY.high + LYING - (far / CANOPY.radius) * (CANOPY.high - CANOPY.low);
  });
  const { through } = splatOf(f.kind);
  if (umbrella >= 0) {
    // A pizza spins on, and a hot dog bounces off.
    if (f.kind === HOT_DOG) hop(f, CANOPY.high + LYING);
    return { umbrella, done: !through || f.bounces > HOPS };
  }
  const ground = topAt(f.x, f.z, was + 0.5) + LYING;
  if (f.y > ground) return f.age > LONGEST ? { umbrella: -1, done: true } : null;
  f.y = ground;
  if (f.kind === HOT_DOG) hop(f, ground);
  return { umbrella: -1, done: f.kind !== HOT_DOG || f.bounces > HOPS };
}

function hop(f: Falling, y: number): void {
  f.y = y;
  f.vy = HOP * (1 - f.bounces * 0.18);
  f.bounces++;
}

/** Everywhere it would touch if you let go now, the last one being where it ends up, and the way it goes there. */
export function landing(b: Pick<Body, 'x' | 'y' | 'z' | 'yaw' | 'speed' | 'vy'>, kind: SnackKind): { touches: { x: number; y: number; z: number }[]; path: { x: number; y: number; z: number }[] } {
  const f = launch(b, kind);
  const touches = [];
  const path = [];
  for (;;) {
    const touch = stepFall(f, TICK_MS / 1000);
    const at = { x: f.x, y: f.y, z: f.z };
    path.push(at);
    if (!touch) continue;
    touches.push(at);
    if (touch.done) return { touches, path };
  }
}
