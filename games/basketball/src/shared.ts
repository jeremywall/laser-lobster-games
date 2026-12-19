/** Everything the server and the browser must agree on: the court, the timings and the state. */

export const TICK_MS = 50;
export const TICK_S = TICK_MS / 1000;

// --- Phases, in seconds ---
export const READY_SECONDS = 3;
export const PLAY_SECONDS = 180;
/** The 30 s game, a test option. */
export const SHORT_PLAY_SECONDS = 30;
export const OVERTIME_SECONDS = 60;
/** The pause to line up before overtime's tip-off. */
export const OVERTIME_LINEUP_SECONDS = 2;
export const DONE_SECONDS = 7;
export const SHOT_CLOCK = 12;

// --- The court. Units are about a metre. +x is away from the camera, +z from the baseline out. ---
/** The sidelines are at x = ±HALF_WIDTH. */
export const HALF_WIDTH = 7.5;
/** The baseline is at z = 0, the half-court line at z = HALF_LENGTH. */
export const HALF_LENGTH = 14;
/** Where the live hoop is, on the floor, and how high its rim is. */
export const HOOP = { x: 0, z: 1.6 } as const;
export const RIM_Y = 3.05;
export const RIM_RADIUS = 0.23;
/** The three-point arc's radius round the hoop. A shot from beyond it is worth 3, and a new team must clear the ball past it. */
export const ARC = 6.2;
/** Where the ball waits after a score or a shot-clock violation. */
export const TOP_OF_KEY = { x: 0, z: HOOP.z + ARC + 1.2 } as const;
/** Where the tip-off goes up. */
export const CENTRE = { x: 0, z: 11 } as const;
/** Teams line up along here, at half court, before the tip-off. */
export const LINEUP_Z = 12.4;
export const BALL_RADIUS = 0.13;
/** How far a lobster is round, for bumping into each other. */
export const LOBSTER_RADIUS = 0.45;

// --- The shot meter ---
/** Seconds of holding when the meter is full: let go here for a perfect shot. */
export const METER_PEAK = 0.6;
/** The meter falls back to empty by twice the peak. Holding longer than this lets go by itself. */
export const MAX_HOLD = 1.5;
/** How far from the peak still counts at all; a dunk's sweet spot is wider. */
export const METER_SPAN = 0.42;
export const DUNK_METER_SPAN = 0.8;
/** This close to the peak is a perfect release, which falls far more often. */
export const PERFECT_WINDOW = 0.06;
export const DUNK_PERFECT_WINDOW = 0.15;

/** How full the meter is after holding for `seconds`: 0 to 1 at the peak and back to 0. */
export function meterFill(seconds: number): number {
  if (seconds <= 0) return 0;
  if (seconds <= METER_PEAK) return seconds / METER_PEAK;
  return Math.max(0, 1 - (seconds - METER_PEAK) / METER_PEAK);
}

export const TEAM_NAMES = ['Red', 'Blue'] as const;
export const TEAM_COLORS = ['#e8443a', '#3b7ddd'] as const;
export const TEAM_SIZES = [2, 3, 4] as const;

export type Team = 0 | 1;

export const distToHoop = (x: number, z: number) => Math.hypot(x - HOOP.x, z - HOOP.z);
/** Beyond the three-point arc. */
export const beyondArc = (x: number, z: number) => distToHoop(x, z) > ARC;
export const inBounds = (x: number, z: number) => Math.abs(x) <= HALF_WIDTH && z >= 0 && z <= HALF_LENGTH;

/** One lobster on the court, people's and bots'. */
export interface RosterEntry {
  id: string;
  name: string;
  /** Their own lobster colour, shown as a trim. */
  color: string;
  team: Team;
  /** A bot from the start (from the lobby, or made to fill the team). */
  bot: boolean;
}

export type Act =
  | 'none'
  /** Holding shoot, the meter filling. */
  | 'windup'
  | 'shoot'
  | 'dunk'
  | 'pass'
  | 'steal'
  | 'spin'
  | 'jump';

export interface LobsterView {
  id: string;
  x: number;
  z: number;
  /** Height off the floor, while jumping or dunking. */
  y: number;
  vx: number;
  vz: number;
  /** Which way they face: 0 is +z, turning toward +x. */
  yaw: number;
  act: Act;
  /** Seconds into the act. */
  actT: number;
  /** Winding up a dunk rather than a shot: the meter's sweet spot is wider. */
  dunk: boolean;
  /** Seconds of being on fire left, or 0. */
  fire: number;
  /** Sprint left, 0 to 1. */
  sprint: number;
  /** The person steering this lobster, or null for a bot. */
  owner: string | null;
}

/**
 * The ball flying, from one spot to another along an arc `peak` higher than the straight line in
 * the middle, starting at match time `start`. Browsers draw it from this, so everyone sees the same
 * flight without running physics.
 */
export interface Flight {
  kind: 'shot' | 'pass' | 'loose' | 'drop';
  from: [number, number, number];
  to: [number, number, number];
  start: number;
  lasts: number;
  peak: number;
  /** A pass flies to this lobster wherever they go, so it's always caught (or picked off). */
  target?: string;
  /** A shot that will go in. */
  make?: boolean;
  dunk?: boolean;
}

export interface BallView {
  /** The lobster holding it, or null. */
  holder: string | null;
  flight: Flight | null;
  /** Where it rests on the floor when nobody holds it and it isn't flying. */
  x: number;
  z: number;
  /** Match time it came to rest, for its last little bounces. */
  restAt: number;
  /** Waiting for this team to pick it up (after a score, a violation or out of bounds). */
  reserved: Team | null;
}

export type EventKind =
  | 'tipoff' | 'swish' | 'make' | 'clank' | 'dunk' | 'dunkMiss' | 'block' | 'steal' | 'fire' | 'fireOut'
  | 'buzzer' | 'shotClock' | 'out' | 'clear' | 'pass' | 'catch' | 'overtime' | 'jump' | 'spin' | 'swipe';

/** Something that just happened, for sounds and words. `n` counts up, so browsers play each once. */
export interface GameEvent {
  n: number;
  kind: EventKind;
  /** The match time it happened. */
  time: number;
  /** The lobster it's about, if any. */
  who?: string;
  team?: Team;
  points?: number;
}

export interface Award {
  title: string;
  /** Lobster id. */
  who: string;
  /** Like "12 points". */
  detail: string;
}

export interface Stats {
  points: number;
  assists: number;
  steals: number;
  blocks: number;
  /** The best dunk's meter timing, 0 to 1, or -1 for none. */
  bestDunk: number;
}

export interface State {
  phase: 'ready' | 'play' | 'overtime' | 'done';
  /**
   * When this state was due, in milliseconds since the round began. Ticks run TICK_MS apart on
   * the clock (see pace.ts), but after a long stall the server skips ahead, so browsers space
   * states by this rather than by counting them or by when they arrived.
   */
  at: number;
  /** Match time in seconds, which flights are timed by. */
  time: number;
  /** Seconds left on the game clock (or in `ready` / `done`); -1 in overtime's sudden death. */
  clock: number;
  /** Lining up before a tip-off (the start of overtime): nobody can move. */
  lineup: boolean;
  shotClock: number;
  offense: Team;
  /** The offense has taken the ball past the arc, so it may score. */
  cleared: boolean;
  score: [number, number];
  roster: RosterEntry[];
  lobsters: LobsterView[];
  ball: BallView;
  /** The last few things that happened, oldest first. */
  events: GameEvent[];
  /** The lobster you steer, or null if you only watch. */
  you: string | null;
  /** Per lobster, by id. Only filled in `done`. */
  stats: Record<string, Stats> | null;
  awards: Award[];
  /** The winning team, once `done`. */
  winner: Team | null;
}

export type Action =
  /** The stick or keys: where to go, -1 to 1 each way, and whether sprint is held. */
  | { move: [number, number]; sprint: boolean }
  /** Shoot or jump went down. */
  | { press: 'primary' }
  /** Shoot was let go after `hold` seconds, timed in the browser so lag doesn't spoil it. */
  | { release: number }
  /** Pass, or steal on defence. */
  | { press: 'secondary' }
  | { press: 'spin' }
  /** Take over the bot teammate nearest the ball. */
  | { press: 'switch' };

/** Where a flight is at match time `t`, as [x, y, z]. */
export function flightAt(f: Flight, t: number, to: [number, number, number] = f.to): [number, number, number] {
  const u = Math.max(0, Math.min(1, (t - f.start) / f.lasts));
  const lift = 4 * f.peak * u * (1 - u);
  return [
    f.from[0] + (to[0] - f.from[0]) * u,
    f.from[1] + (to[1] - f.from[1]) * u + lift,
    f.from[2] + (to[2] - f.from[2]) * u,
  ];
}

/** Moves `from` toward `to` by at most `step`. */
export function approach(from: number, to: number, step: number): number {
  return Math.abs(to - from) <= step ? to : from + Math.sign(to - from) * step;
}

export const angleTo = (a: number, b: number) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};
