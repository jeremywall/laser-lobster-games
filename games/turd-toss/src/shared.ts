/** Everything the server and the browser must agree on. */

export const TICK_MS = 50;

/** The ground is a circle of this radius, in made-up units, centered on (0, 0). */
export const ARENA = 40;
export const APE_RADIUS = 1.6;
export const WALK_SPEED = 11;
export const FAST_SPEED = 17;
/** Walking backwards is slower. */
export const BACK_FACTOR = 0.6;
/** Radians a second. */
export const TURN_SPEED = 2.0;

/** Seconds into a round before the storm arrives and the calm circle starts to shrink. */
export const STORM_START = 35;

export const POOP_SPEED = 42;
export const POOP_RANGE = 55;
export const POOP_RADIUS = 0.9;
/** Hearts everyone starts with, and the most they can have. */
export const HEARTS = 5;
export const MAX_HEARTS = 7;

export type Power = 'shield' | 'fast' | 'triple' | 'heal';
export const POWERS: Record<Power, { icon: string; name: string; does: string }> = {
  shield: { icon: '🥥', name: 'Coconut Shield', does: 'blocks one splat' },
  fast: { icon: '🍌', name: 'Banana Boost', does: 'run faster' },
  triple: { icon: '💩', name: 'Triple Toss', does: 'throw three at once' },
  heal: { icon: '❤️', name: 'Heart', does: 'get a heart back' },
};

export interface ApeView {
  id: string;
  x: number;
  z: number;
  /** Which way they face, in radians. Forward is (cos, sin) on the ground. */
  angle: number;
  alive: boolean;
  hearts: number;
  score: number;
  /** Timed and held powers. Hearts are instant, so they never show here. */
  powers: Power[];
  /** Seconds until there's a fresh poop to throw. 0 means one is ready. */
  reload: number;
  /** Seconds of being slimed and safe. 0 when not. */
  safe: number;
}

export interface Poop { id: number; x: number; z: number; angle: number; by: string; age: number }

export interface Pickup { id: number; power: Power; x: number; z: number }

export interface State {
  phase: 'ready' | 'play' | 'roundOver' | 'done';
  /** When this state was due, in ms since the game began. Browsers space states by this. */
  at: number;
  /** Seconds left in this phase. Counts up while playing. */
  clock: number;
  round: number;
  rounds: number;
  /** Radius of the calm circle. Outside it the storm hurts. */
  safeRadius: number;
  /** 0 at the start, up to 1 when the storm arrives and the calm circle starts to shrink. The sky darkens with it. */
  storm: number;
  apes: ApeView[];
  poops: Poop[];
  pickups: Pickup[];
}

/** `turn` and `walk` are -1 to 1: turn right and walk forward are positive. */
export type Action = { turn: number; walk: number } | { throw: true };

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export const speedOf = (powers: Power[]) => (powers.includes('fast') ? FAST_SPEED : WALK_SPEED);

/** Moves an ape and keeps it on the ground. */
export function walk(p: { x: number; z: number }, angle: number, speed: number, dt: number) {
  p.x += Math.cos(angle) * speed * dt;
  p.z += Math.sin(angle) * speed * dt;
  const out = Math.hypot(p.x, p.z);
  const limit = ARENA - APE_RADIUS;
  if (out > limit) {
    p.x *= limit / out;
    p.z *= limit / out;
  }
}
