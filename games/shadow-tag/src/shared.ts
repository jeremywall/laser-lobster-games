import { PLACE_IDS } from './places.ts';
import type { PlaceId } from './places.ts';
import { POWER_SECONDS, STUCK } from './tuning.ts';

/** Everything the server and the browser must agree on. Nothing is secret: everyone sees everything. */

export const TICK_MS = 50;

/** The host's test option: a normal day, or the sun stuck in one place. Anything but a known choice is normal. */
export type TimeOfDay = 'normal' | keyof typeof STUCK;
export const timeOfDayFor = (pick: unknown): TimeOfDay =>
  (pick === 'morning' || pick === 'noon' || pick === 'sunset' ? pick : 'normal');

/** The host's other test option: a new place each round, or always the same one. Anything but a known place is null, a new one each round. */
export const placeFor = (pick: unknown): PlaceId | null => PLACE_IDS.find((id) => id === pick) ?? null;

/** Umbrella: your shadow is hidden. Stretch: everyone else's shadow grows. Shoes: you run faster. */
export type PowerKind = keyof typeof POWER_SECONDS;

export type Phase = 'ready' | 'play' | 'scores' | 'over';

export interface PlayerView {
  id: string;
  x: number;
  z: number;
  /** Which way they face. */
  yaw: number;
  /** How high off the ground they are in a stomp's hop, from 0 to 1. */
  hop: number;
  /** Seconds until they can stomp again (0 when ready). */
  wait: number;
  /** Just stomped: they can't move or stomp. */
  stumbling: boolean;
  /** Just stomped: their shadow can't be stomped again yet. */
  safe: boolean;
  /** Shade that still works for them, an umbrella or a cloud hides their shadow, so it can't be stomped. */
  hidden: boolean;
  /** Seconds of shade they have left. */
  shade: number;
  /** They used all their shade time, so shade doesn't hide them until it's full again. */
  usedUp: boolean;
  /** The power-up they're using, and the seconds left of it. */
  power: { kind: PowerKind; left: number } | null;
  /** How far a rival's Stretch has grown their shadow: 0 is not at all, and 1 all the way. */
  grown: number;
  /** How many times this game they've landed a stomp, and been stomped, so browsers can tell when it happens. */
  stomps: number;
  stomped: number;
  score: number;
  /** Points scored this round. */
  gained: number;
  /** The last `n` the server got from them, so their browser can work out the delay. */
  seen: number;
}

export interface State {
  phase: Phase;
  /** When this state was due, in milliseconds since the game began. Browsers space states by it. */
  at: number;
  /** Which round this is, from 1. */
  round: number;
  rounds: number;
  /** Where this round is played. */
  place: PlaceId;
  /** Seconds left in this phase. */
  clock: number;
  /** How far through the day it is: 0 is sunrise, 0.5 noon and 1 sunset. */
  day: number;
  /** A cloud on its way or overhead: seconds until it covers the sun (0 once it does), and until it's gone. */
  cloud: { wait: number; left: number } | null;
  players: PlayerView[];
  /** The power-up waiting to be taken, if there is one. */
  powerUp: { kind: PowerKind; x: number; z: number } | null;
  /** Who has the most points, once the game is over. */
  winners: string[];
}

/**
 * `move` is [x, z] across the ground. `stomp` starts a stomp, and is the time (as `at`) of the moment
 * the player's screen was showing, so the server can judge it by what they saw.
 */
export type Action = { move: [number, number]; n: number } | { stomp: number };
