/** Everything the server and the browser must agree on. */

export const TICK_MS = 50;

// --- The round (seconds) ---
export const READY_SECONDS = 3;
export const PLAY_SECONDS = 120;
/** The match length the beta's test option can pick instead. */
export const SHORT_PLAY_SECONDS = 30;
export const DONE_SECONDS = 7;
/** For the last this many seconds, the pockets grow ("Sudden Pockets"). */
export const SUDDEN_SECONDS = 30;
/** The clock ticks through the last this many seconds. */
export const TICK_SECONDS = 10;

// --- Shooting ---
/** At least this long after your last shot before you can shoot again. */
export const COOLDOWN = 1.5;
/** Your ball must be slower than this, in units a second, to shoot: "nearly stopped". */
export const SHOOT_SPEED = 0.6;
/** A full-power shot leaves at this speed, in units a second. */
export const MAX_SPEED = 18;
/** Held, the power meter fills from empty to full in this long, steadily, then stays full. */
export const METER_FILL = 1.2;
/**
 * A shot that reaches the server just before the ball is ready is held and taken the moment it
 * is, if the cooldown has at most this long left...
 */
export const READY_MARGIN = 0.15;
/** ...and the ball is slower than this many times `SHOOT_SPEED`. */
export const READY_SPEED_MARGIN = 1.5;
/** A held shot whose ball still isn't ready after this long is dropped, and the browser told. */
export const HOLD_SHOT_MOST = 1;

// --- Scoring and respawns ---
/** A knock-in is credited to whoever hit that ball within this long. */
export const CREDIT_SECONDS = 4;
/** A pocketed ball comes back after this long... */
export const RESPAWN_SECONDS = 2;
/** ...ghostly for this long: it can't hit or be hit. */
export const GHOST_SECONDS = 1.5;
/** A knock-in whose chain went off this many cushions or more is a trick shot. */
export const TRICK_CUSHIONS = 2;

/** Power-ups on the felt, used on your next shot. */
export type PowerKind = 'heavy' | 'bouncy' | 'magnet';
export const POWER_KINDS: readonly PowerKind[] = ['heavy', 'bouncy', 'magnet'];
export const POWER_NAMES: Record<PowerKind, string> = { heavy: 'Heavy', bouncy: 'Bouncy', magnet: 'Magnet' };
export const POWER_EMOJI: Record<PowerKind, string> = { heavy: '🪨', bouncy: '🏀', magnet: '🧲' };

export type Phase = 'ready' | 'play' | 'done';

export interface BallView {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** On the table. False while pocketed, waiting to respawn. */
  live: boolean;
  /** Just respawned: can't hit or be hit. */
  ghost: boolean;
  /**
   * When this ball may next shoot, in match seconds (the same clock as `State.t`). Every browser
   * draws the countdown from it, so all screens agree.
   */
  readyAt: number;
  /** It can shoot right now: the cooldown is over and it's nearly stopped. */
  ready: boolean;
  /** Seconds since it was pocketed, while it's down; -1 when it's on the table. */
  down: number;
  /** Shots taken, so a browser can tell when the server has its shot. */
  shots: number;
  /** When the last shot was taken, in match seconds (the clock `State.t` is on); -99 before any. */
  shotAt: number;
  points: number;
  knockIns: number;
  pocketed: number;
  ownGoals: number;
  trickShots: number;
  /** A power-up waiting for the next shot. */
  held: PowerKind | null;
  /** The power-up this shot is using. */
  active: PowerKind | null;
  /** Where they're aiming, for their guide line. */
  aim: number;
  /** Holding the power meter. */
  charging: boolean;
  /** The last `n` the server got from them. */
  seen: number;
}

export interface PowerView {
  /** Counts up, so a browser can tell one from the next. */
  n: number;
  kind: PowerKind;
  x: number;
  z: number;
}

export type EventKind =
  | 'shot' | 'clack' | 'cushion' | 'pocket' | 'rattle' | 'knock' | 'own' | 'respawn' | 'power' | 'sudden' | 'break'
  /** A shot the server couldn't take: the ball wasn't ready (only its owner is told). */
  | 'missed';

/** Something that happened, for sounds and effects. Kept for a moment so nobody misses it. */
export interface GameEvent {
  /** Counts up, so a browser plays each one once. */
  n: number;
  kind: EventKind;
  /** Whose ball, or for a knock-in, who scored. */
  who: string;
  /** For a clack, the other ball; for a knock-in, the ball knocked in. */
  other?: string;
  x: number;
  z: number;
  /** How hard, for clacks and cushions, in units a second. */
  hard?: number;
  /** For a knock-in: off two or more cushions. */
  trick?: boolean;
  /** For a power-up picked up. */
  power?: PowerKind;
}

export interface Awards {
  /** Most knock-ins. */
  sharpshooter: string[];
  /** Fewest times pocketed. */
  survivor: string[];
  /** Most knock-ins off two or more cushions. */
  trickShot: string[];
  /** Most own goals. */
  ownGoal: string[];
}

export interface State {
  phase: Phase;
  /**
   * When this state was due, in milliseconds since the round began. Browsers space states by
   * this rather than by when they arrived (see Pace).
   */
  at: number;
  /** Match seconds since the round began: the clock `readyAt` is on. */
  t: number;
  /** Seconds left in this phase. */
  clock: number;
  /** Sudden Pockets: the pockets are bigger. */
  sudden: boolean;
  balls: BallView[];
  powers: PowerView[];
  events: GameEvent[];
  awards: Awards | null;
  /** Everyone who won, once it's done. */
  winners: string[];
}

/**
 * What a browser sends. `aim` (with `charging`) only shows others where you're aiming; `shoot`
 * shoots, with `power` from 0 to 1.
 */
export type Action =
  | { aim: number; charging: boolean; n: number }
  | { shoot: number; power: number; n: number };

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * The power meter after being held `held` seconds: it fills from 0 to 1 steadily over
 * `METER_FILL`, then stays at 1. Holding longer never makes it weaker.
 */
export function meterAt(held: number): number {
  return clamp(held / METER_FILL, 0, 1);
}

/** How long the meter must be held to reach `power` (0 to 1). */
export function holdFor(power: number): number {
  return clamp(power, 0, 1) * METER_FILL;
}

/** The countdown on a ball: the seconds left, rounded up to the half second ("1.5", "1.0", "0.5"). */
export function countdownText(left: number): string {
  return (Math.ceil(left * 2 - 1e-6) / 2).toFixed(1);
}

/** The angle from a to b the short way round. */
export function angleTo(a: number, b: number): number {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

/** Aims are yaws: 0 is +x along the table, π/2 is +z. */
export const dirOf = (yaw: number): [number, number] => [Math.cos(yaw), Math.sin(yaw)];
export const yawOf = (x: number, z: number) => Math.atan2(z, x);
