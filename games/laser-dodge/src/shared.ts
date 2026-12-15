/** Everything the server and the browser must agree on. */

/** The arena, in made-up units. Screens scale it to fit. */
export const WIDTH = 100;
export const HEIGHT = 80;
export const TICK_MS = 50;

export const RADIUS = 4;
export const TINY_RADIUS = 2;
export const SPEED = 30;
export const TURBO_SPEED = 46;

export const LASER_WIDTH = 4;
export const SWEEP_SPEED = 26;
/** Half the size of the hole in a sweeping laser. */
export const SWEEP_GAP = 13;

/** Seconds a ghost waits between shots. */
export const FIRE_COOLDOWN = 5;

export type Power = 'shield' | 'turbo' | 'claw' | 'tiny';
export const POWERS: Record<Power, { icon: string; name: string; does: string }> = {
  shield: { icon: '🛡️', name: 'Shield', does: 'blocks one zap' },
  turbo: { icon: '⚡', name: 'Turbo', does: 'swim faster' },
  claw: { icon: '🥊', name: 'Boxing Claw', does: 'knock friends away' },
  tiny: { icon: '🦐', name: 'Shrimp Mode', does: 'turn tiny' },
};

export interface PlayerView {
  id: string;
  x: number;
  y: number;
  /** Which way they face, in radians. */
  angle: number;
  alive: boolean;
  score: number;
  powers: Power[];
  /** Just got hit by a boxing claw. */
  knocked: boolean;
  /** Seconds until a ghost can fire again. */
  fireIn: number;
}

export type Laser = {
  id: number;
  /** It's harmless until it stops warning. */
  warning: boolean;
  /** Seconds until it turns on, or off again. */
  left: number;
} & (
  | { kind: 'line'; x: number; y: number; angle: number; by: string | null }
  | { kind: 'sweep'; axis: 'x' | 'y'; dir: 1 | -1; at: number; gap: number }
);

export interface Pickup { id: number; power: Power; x: number; y: number }

export interface State {
  phase: 'ready' | 'dodge' | 'roundOver' | 'done';
  /**
   * When this state was due, in ms since the game began. Browsers space states by this,
   * not by when they arrive, which bunches up on slow laptops.
   */
  at: number;
  /** Seconds left in this phase. Counts up while dodging. */
  clock: number;
  round: number;
  rounds: number;
  players: PlayerView[];
  lasers: Laser[];
  pickups: Pickup[];
}

export type Action = { dir: [number, number] } | { fire: true };

export const radiusOf = (powers: Power[]) => (powers.includes('tiny') ? TINY_RADIUS : RADIUS);
export const speedOf = (powers: Power[]) => (powers.includes('turbo') ? TURBO_SPEED : SPEED);

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Moves something and keeps it inside the arena. */
export function move(p: { x: number; y: number }, vx: number, vy: number, dt: number, radius: number) {
  p.x = clamp(p.x + vx * dt, radius, WIDTH - radius);
  p.y = clamp(p.y + vy * dt, radius, HEIGHT - radius);
}
