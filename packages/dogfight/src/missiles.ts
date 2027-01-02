import { noseOf } from './flight.ts';
import type { Plane } from './flight.ts';
import { along, angleBetween, gap, meet, muzzleOf, spotOf, unit } from './guns.ts';
import { LOCK, MISSILE, SHAKE, STEP_S } from './tuning.ts';
import { touching } from './world.ts';
import type { Spot, World } from './world.ts';

/** Seeking missiles. Plain numbers, for the server, the browser and the tests. */

export interface Missile {
  /** Its number, unlike any other's. */
  n: number;
  by: string;
  /** Who it's after, or was until it lost them. */
  on: string;
  /** It's lost them: it flies straight on for a moment, can't hurt anybody, and pops. */
  lost: boolean;
  spot: Spot;
  /** Which way it's going, one long. */
  way: Spot;
  speed: number;
  age: number;
  /** Seconds until it pops. */
  left: number;
  /** Seconds of a hard turn that began once it was near, or null if they aren't in one. */
  turned: number | null;
}

export function launched(p: Plane, n: number, by: string, on: string): Missile {
  return { n, by, on, lost: false, spot: muzzleOf(p), way: noseOf(p), speed: Math.max(MISSILE.slowest, p.speed + MISSILE.faster), age: 0, left: MISSILE.lasts, turned: null };
}

/** It can't find them any more. */
export function lose(m: Missile): void {
  if (m.lost) return;
  m.lost = true;
  m.left = Math.min(m.left, MISSILE.after);
}

const inSolid = (world: World, [x, y, z]: Spot, r: number): boolean => y < world.groundAt(x, z) + r || world.obstacles.some((o) => touching(o, x, y, z, r) !== null);

/** Whether there's nothing solid between two places. */
export function inSight(world: World, a: Spot, b: Spot): boolean {
  const far = gap(a, b);
  const steps = Math.ceil(far / 3);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (inSolid(world, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], 0)) return false;
  }
  return true;
}

const toward = (a: Spot, b: Spot): Spot => unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]) ?? [0, 0, 1];

/** Turns one way toward another by at most `most` radians. */
export function bend(from: Spot, to: Spot, most: number): Spot {
  const angle = angleBetween(from, to);
  if (angle <= most) return to;
  // What's across `from` on the way to `to`. Right behind there's none, so go over the top.
  const dot = Math.cos(angle);
  const side = unit([to[0] - from[0] * dot, to[1] - from[1] * dot, to[2] - from[2] * dot]) ?? [0, 1, 0];
  const [c, s] = [Math.cos(most), Math.sin(most)];
  return unit([from[0] * c + side[0] * s, from[1] * c + side[1] * s, from[2] * c + side[2] * s]) ?? from;
}

/** Where who it's after was before this move and is now, and how they're going. */
export interface Chased { was: Spot; now: Spot; nose: Spot; speed: number }

/** Flies a missile on by `dt`. It says whether it reached them, or popped for some other reason. */
export function seek(m: Missile, it: Chased | null, dt: number, world: World): 'flying' | 'hit' | 'popped' {
  if (!it) lose(m);
  else if (!m.lost && !inSight(world, m.spot, it.was)) lose(m);
  const steps = Math.max(1, Math.ceil(dt / STEP_S - 1e-6));
  const s = dt / steps;
  for (let i = 0; i < steps; i++) {
    const from = m.spot;
    const at = (k: number): Spot => it ? [0, 1, 2].map((a) => it.was[a]! + ((it.now[a]! - it.was[a]!) * k) / steps) as unknown as Spot : from;
    if (it && !m.lost) {
      const to = at(i);
      // Once they're well off to the side, it's been shaken off.
      if (angleBetween(m.way, toward(from, to)) > MISSILE.sees) lose(m);
      else m.way = bend(m.way, toward(from, along(to, it.nose, (it.speed * gap(from, to) * MISSILE.lead) / m.speed)), MISSILE.turn * s);
    }
    m.speed += (MISSILE.speed - m.speed) * (1 - Math.exp(-MISSILE.pickup * s));
    m.spot = along(from, m.way, m.speed * s);
    m.age += s;
    m.left -= s;
    if (it && !m.lost && m.age >= MISSILE.arms && meet(from, m.spot, at(i), at(i + 1), MISSILE.size)) return 'hit';
    if (m.left <= 1e-6 || inSolid(world, m.spot, MISSILE.solid)) return 'popped';
  }
  return 'flying';
}

/** About how many seconds until it gets to somebody, or Infinity if it isn't catching up. */
export function arrives(m: Pick<Missile, 'spot' | 'way' | 'speed'>, p: Plane): number {
  const spot = spotOf(p);
  const to = toward(m.spot, spot);
  const nose = noseOf(p);
  const closing = to.reduce((sum, v, k) => sum + v * (m.way[k]! * m.speed - nose[k]! * p.speed), 0);
  return closing > 1 ? Math.max(0, gap(m.spot, spot) - MISSILE.size) / closing : Infinity;
}

/** What a plane's just done about the missiles after it: whether it's begun a roll, is turning hard, and has only just begun to. */
export interface Dodging { rolled: boolean; hard: boolean; begun: boolean }

/** Loses whoever it's after if they've rolled just before it got there, or turned hard for long enough since it got near. */
export function dodge(m: Missile, p: Plane, { rolled, hard, begun }: Dodging, dt: number): void {
  const near = arrives(m, p);
  if (begun && near <= SHAKE.turn) m.turned = 0;
  else if (!hard) m.turned = null;
  else if (m.turned !== null) m.turned += dt;
  if ((rolled && near <= SHAKE.roll) || (m.turned ?? 0) >= SHAKE.turning - 1e-6) lose(m);
}

/** Who somebody's locking on to. */
export interface Lock {
  on: string;
  /** Seconds they've been in front. It's locked at `LOCK.takes`. */
  held: number;
  /** Seconds since they were. */
  gone: number;
}

export const isLocked = (lock: Lock | null): boolean => lock !== null && lock.held >= LOCK.takes - 1e-6;

/** How far a lock's got, 0 to 1. It's only 1 once it's locked. */
export const lockShare = (lock: Lock): number => (isLocked(lock) ? 1 : Math.min(0.99, Math.round((lock.held / LOCK.takes) * 100) / 100));

/** Somebody to lock on to. */
export interface Aimed { id: string; plane: Plane }

/** The lock a moment later: on whoever's nearest to straight ahead, in reach and in sight. It sticks with whoever it's on. */
export function lockOn(lock: Lock | null, p: Plane, others: readonly Aimed[], dt: number, world: World): Lock | null {
  const from = spotOf(p);
  const nose = noseOf(p);
  const seen = others
    .map((o) => ({ id: o.id, spot: spotOf(o.plane), off: angleBetween(nose, toward(from, spotOf(o.plane))) }))
    .filter((o) => o.off <= LOCK.angle && gap(from, o.spot) <= LOCK.range)
    .sort((a, b) => a.off * (a.id === lock?.on ? LOCK.sticks : 1) - b.off * (b.id === lock?.on ? LOCK.sticks : 1))
    .find((o) => inSight(world, from, o.spot));
  if (seen && seen.id === lock?.on) return { on: seen.id, held: Math.min(LOCK.takes, lock.held + dt), gone: 0 };
  // Out of sight for just a moment is all right.
  if (lock && lock.gone + dt <= LOCK.keeps && others.some((o) => o.id === lock.on)) return { ...lock, gone: lock.gone + dt };
  return seen ? { on: seen.id, held: dt, gone: 0 } : null;
}
