/**
 * Where every moving thing is at a given moment, from the hole's clock alone: seconds since the
 * hole's flyover began. The server's physics and every browser's drawing call these with the same
 * time, so everyone sees the windmill in the same place.
 */
import type { Cup, Hazard, Mover, Pad, Pt } from './holes.ts';

type Of<K extends Mover['kind']> = Extract<Mover, { kind: K }>;

const TAU = Math.PI * 2;
const frac = (v: number) => v - Math.floor(v);

// --- The windmill ---

/** The windmill has this many blades. */
export const BLADES = 4;
/** Each blade shuts the tunnel for this share of the time between blades. */
export const WINDMILL_SHUT = 0.35;

/** How far round the blades are, in radians. */
export const windmillAngle = (m: Of<'windmill'>, t: number) => (t / m.period) * TAU;

/** Whether a blade is down across the tunnel. */
export function windmillShut(m: Of<'windmill'>, t: number): boolean {
  return frac((t / m.period) * BLADES) < WINDMILL_SHUT;
}

// --- The kraken ---

/** When in each slam the arm comes down, after rising from the water. */
export const KRAKEN_SLAM = 1.6;
/** It lies across the fairway until this, then sinks back. */
export const KRAKEN_LIES = 2.4;
export const KRAKEN_GONE = 3.0;

/** A whole number shuffled into another, the same on every computer. */
export function hash(n: number): number {
  let h = (n | 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * The kraken's arm: which slam this is, which spot it's going for, and how far through the slam
 * it is (`u`, in seconds: rising until KRAKEN_SLAM, down until KRAKEN_LIES, gone by KRAKEN_GONE).
 */
export function krakenAt(m: Of<'kraken'>, t: number): { n: number; spot: Pt; u: number } {
  const n = Math.floor(t / m.every);
  const spot = m.spots[hash(n) % m.spots.length]!;
  return { n, spot, u: t - n * m.every };
}

/** The slam that lands between `from` and `to`, if one does. */
export function krakenSlams(m: Of<'kraken'>, from: number, to: number): Pt | null {
  const at = krakenAt(m, to);
  const when = at.n * m.every + KRAKEN_SLAM;
  return when > from && when <= to ? at.spot : null;
}

// --- The cannon ---

/** The cannon's aim, a yaw, sweeping back and forth. */
export const cannonAim = (m: Of<'cannon'>, t: number) => m.yaw + Math.sin((t / m.period) * TAU) * m.sweep;
/** A ball sits in the barrel this long before it's fired. */
export const CANNON_HOLD = 0.6;
/** Where a fired ball comes out, along its aim from the mouth. */
export const MUZZLE = 1.0;
/** How high above the floor a fired ball starts. */
export const MUZZLE_HEIGHT = 0.6;

// --- The turntable ---

export const turntableAngle = (m: Of<'turntable'>, t: number) => m.spin * t;

/** The bar across the turntable, end to end. */
export function turntableBar(m: Of<'turntable'>, t: number): [Pt, Pt] {
  const a = turntableAngle(m, t);
  const dx = Math.sin(a) * m.r;
  const dz = Math.cos(a) * m.r;
  return [[m.x - dx, m.z - dz], [m.x + dx, m.z + dz]];
}

// --- Flippers ---

const FLICK_UP = 0.12;
const FLICK_HOLD = 0.45;
const FLICK_DOWN = 0.8;

/** A flipper's yaw. It flicks up fast, holds, and comes back down slowly. */
export function flipperAngle(m: Of<'flipper'>, t: number): number {
  const u = frac((t + m.offset) / m.every) * m.every;
  const swing = m.up - m.rest;
  if (u < FLICK_UP) return m.rest + swing * (u / FLICK_UP);
  if (u < FLICK_HOLD) return m.up;
  if (u < FLICK_DOWN) return m.up - swing * ((u - FLICK_HOLD) / (FLICK_DOWN - FLICK_HOLD));
  return m.rest;
}

export function flipperTip(m: Of<'flipper'>, t: number): Pt {
  const a = flipperAngle(m, t);
  return [m.x + Math.sin(a) * m.len, m.z + Math.cos(a) * m.len];
}

// --- Crabs ---

/** Where a crab is, walking back and forth from a to b. */
export function crabAt(m: Of<'crab'>, t: number): Pt {
  const s = (1 - Math.cos(((t + m.offset) / m.period) * TAU)) / 2;
  return [m.a[0] + (m.b[0] - m.a[0]) * s, m.a[1] + (m.b[1] - m.a[1]) * s];
}

// --- The seesaw green, lava streams and the crater ---

/** A tilting pad's rise per unit of x right now. */
export const tiltSlope = (p: Pad, t: number) => (p.tilt ? Math.sin((t / p.tilt.period) * TAU) * p.tilt.amp : 0);

/** How far a lava stream has slid sideways. */
export const hazardShift = (h: Hazard, t: number) => (h.sway ? Math.sin((t / h.sway.period) * TAU) * h.sway.dx : 0);

/** Whether the crater is erupting. Calm for the first part of each cycle, erupting at the end. */
export function erupting(cup: Cup, t: number): boolean {
  if (!cup.erupt) return false;
  return frac(t / cup.erupt.every) * cup.erupt.every >= cup.erupt.every - cup.erupt.lasts;
}

/** Whether an eruption starts between `from` and `to`. */
export function eruptionStarts(cup: Cup, from: number, to: number): boolean {
  return !!cup.erupt && !erupting(cup, from) && erupting(cup, to);
}

/**
 * Whether a ball arriving at mover `index` (or at the cup, for -1) at time `t` gets through:
 * the bots' timing. The windmill's tunnel must be open as it passes, the cannon must fire at the
 * green, and the crater must stay calm while it drops.
 */
export function goodAt(movers: readonly Mover[], cup: Cup, index: number, t: number): boolean {
  if (index === -1) return !erupting(cup, t) && !erupting(cup, t + 1.2);
  const m = movers[index];
  if (!m) return true;
  if (m.kind === 'windmill') {
    // Open now, and still open as it rolls through the tunnel.
    return !windmillShut(m, t - 0.1) && !windmillShut(m, t + 0.25);
  }
  if (m.kind === 'cannon') return Math.abs(cannonAim(m, t + CANNON_HOLD) - m.yaw) < 0.25;
  return true;
}
