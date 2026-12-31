import { trunkHeight } from './arena.ts';
import type { Arena, Tree } from './arena.ts';
import { HEIGHT, RADIUS } from './physics.ts';
import { SPECS, WEAPONS } from './shared.ts';

/**
 * The bubble gun: it blows a slow, wobbling bubble. Whoever it touches is caught in a big one that
 * floats them straight up, pops, and drops them. In the bubble you can look around, but not shoot,
 * swing or move. Anyone who shoots or bonks it pops it early, so the fall is shorter and hurts less,
 * and that hit doesn't hurt you too. It's the only fall in the game that hurts, and it counts as a
 * hit from whoever fired. Aliens can be caught as well, but nothing bigger.
 *
 * `Match` runs it on the server. Your own browser floats you up the same way, with `floatAt`, so
 * it's smooth. How often it fires, how far it reaches and what the fall does are with the other
 * weapons, in `SPECS` (shared.ts), and its ammo is in ammo.ts.
 */

// Change these to tune the bubble gun. Distances are in units and times in seconds.
export const BUBBLE_GUN = WEAPONS.indexOf('bubble');
/** How fast a bubble flies: slow enough to see coming and step out of the way. Walking is 9. */
export const BUBBLE_SPEED = 18;
/** How big it is as it flies. It catches anyone it touches. */
export const BUBBLE_RADIUS = 0.5;
/** How far it wobbles to the side of its line, and up and down it. */
export const BUBBLE_WOBBLE: [number, number] = [0.45, 0.25];
/** How big it is round someone, and round someone tiny or giant that's as much smaller or bigger as they are. */
export const CATCH_RADIUS = 1.4;
/** How long it takes to float someone all the way up, and how far that is. Then it pops. */
export const CATCH_SECONDS = 3;
export const CATCH_HEIGHT = 12;
/** You can't be caught again for this long after a bubble pops. */
export const CATCH_AGAIN = 3;

/** A bubble in the air. */
export interface Bubble {
  id: number;
  owner: string;
  x: number;
  y: number;
  z: number;
  /** The straight line it wobbles along: where it was fired from, and which way. */
  from: [number, number, number];
  dir: [number, number, number];
  firedAt: number;
}

/** Someone caught in a bubble. */
export interface Caught {
  /** Whoever fired it. */
  by: string;
  /** When it caught them, and how high their feet were. */
  at: number;
  from: number;
  /** It pops this long after that: CATCH_SECONDS, or sooner under a roof or a tree. */
  lasts: number;
}
/** Someone falling out of a bubble: who fired it, and how high their feet were when it popped. */
export interface Falling { by: string; from: number }

/** Where a bubble is this long after it was fired, if nothing's in the way. */
export function bubbleAt({ from, dir, id }: Pick<Bubble, 'from' | 'dir' | 'id'>, since: number): [number, number, number] {
  const [dx, dy, dz] = dir;
  const out = BUBBLE_SPEED * since;
  // It comes out straight, then starts to wobble, each its own way.
  const wide = Math.min(1, since / 0.5);
  const side = Math.sin(since * 6 + id * 2.4) * BUBBLE_WOBBLE[0] * wide;
  const up = Math.sin(since * 8.5 + id * 1.7) * BUBBLE_WOBBLE[1] * wide;
  const flat = Math.hypot(dx, dz) || 1;
  return [from[0] + dx * out + (dz / flat) * side, from[1] + dy * out + up, from[2] + dz * out - (dx / flat) * side];
}

/** How far a bubble has floated someone up, this long after it caught them. It starts and stops gently. */
export function floatAt(since: number): number {
  const t = Math.max(0, Math.min(1, since / CATCH_SECONDS));
  return CATCH_HEIGHT * t * t * (3 - 2 * t);
}

/** How long a bubble takes to float someone up this far, up to CATCH_SECONDS. */
export function floatTime(up: number): number {
  if (up >= CATCH_HEIGHT) return CATCH_SECONDS;
  let [low, high] = [0, CATCH_SECONDS];
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2;
    if (floatAt(mid) < up) low = mid;
    else high = mid;
  }
  return low;
}

/** How far a tree's leaves reach out from its trunk, for a bubble floating up into them. They start at the top of the trunk. */
const leavesReach = (t: Pick<Tree, 'kind' | 'size'>) => (t.kind === 'pine' ? 1.9 : t.kind === 'round' ? 2.2 : 1.6) * t.size;

/**
 * How far a bubble round someone standing here can float up before it touches something solid: the
 * eaves of a roof, or the leaves of a tree. Infinity under the open sky. Everything else stands on
 * the ground, so there's nothing else to float up into. `scale` is how big they are.
 */
export function roomAbove(a: Pick<Arena, 'boxes' | 'trees'>, x: number, y: number, z: number, scale = 1): number {
  const wide = RADIUS * scale;
  const top = y + middleOf(scale) + CATCH_RADIUS * scale;
  let room = Infinity;
  for (const { roof } of a.boxes) {
    if (!roof || x < roof.x0 - wide || x > roof.x1 + wide || z < roof.z0 - wide || z > roof.z1 + wide) continue;
    // Already up on it. No part of a roof is lower than the top of the walls.
    if (y >= roof.base - 0.01) continue;
    room = Math.min(room, Math.max(0, roof.base - top));
  }
  for (const t of a.trees) {
    const leaves = t.y + trunkHeight(t);
    if (y + HEIGHT * scale > leaves || Math.hypot(x - t.x, z - t.z) > leavesReach(t) + wide) continue;
    room = Math.min(room, Math.max(0, leaves - top));
  }
  return room;
}

/** From someone's feet to the middle of the bubble they're in. */
export const middleOf = (scale: number) => (HEIGHT / 2) * scale;

/** How long a bubble that catches someone here lasts, before it's all the way up or touches something. */
export const lastsFor = (a: Pick<Arena, 'boxes' | 'trees'>, x: number, y: number, z: number, scale = 1) => floatTime(roomAbove(a, x, y, z, scale));

/** How much falling this far out of a bubble hurts: SPECS.bubble's damage from all the way up, and less from lower. */
export const fallDamage = (drop: number) => SPECS.bubble.damage * Math.max(0, Math.min(1, drop / CATCH_HEIGHT));
