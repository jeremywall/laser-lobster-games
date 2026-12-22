import type { ItemKind, Trait } from './items.ts';
import type { Body } from './physics.ts';
import { ROUND_CHOICES } from './tuning.ts';

/** Everything the server and the browser must agree on. */

export const TICK_MS = 50;

/** The "Rounds" lobby option. Anything but a known choice is the default. */
export const roundsFor = (pick: unknown): number => ROUND_CHOICES.find((n) => String(n) === pick) ?? ROUND_CHOICES[0];

/** The "View" lobby option: the same purse from two places. */
export type ViewKind = 'above' | 'cutaway';
export const viewFor = (pick: unknown): ViewKind => (pick === 'cutaway' ? 'cutaway' : 'above');

export type Phase = 'ready' | 'play' | 'scores' | 'over';

/** In the purse, in the hand, lifted out happily, or tossed out. */
export type Status = 'in' | 'held' | 'picked' | 'tossed';

export interface PlayerView extends Body {
  id: string;
  kind: ItemKind;
  status: Status;
  /** Seconds until they can shove again (0 when ready). */
  wait: number;
  /** Just shoved: they can't steer. */
  dizzy: boolean;
  /** How many times this game they've shoved, hopped and been shoved, so browsers can tell when it happens. */
  shoves: number;
  hops: number;
  shoved: number;
  score: number;
  /** Points scored this round. */
  gained: number;
  /** The last `n` the server got from them, so their browser can work out the delay. */
  seen: number;
}

/** The shadow shows where it's coming, it drops, and it lifts what it caught. */
export type HandStage = 'shadow' | 'drop' | 'lift';

export interface HandView {
  /** Which reach this is, from 1. */
  n: number;
  x: number;
  z: number;
  stage: HandStage;
  /** Seconds left in this stage. */
  left: number;
  /** Who it caught, once it's lifting. */
  caught: string | null;
  /** Whether they're what she wanted. */
  right: boolean;
}

export interface State {
  phase: Phase;
  /** When this state was due, in milliseconds since the game began. Browsers space states by it. */
  at: number;
  /** Which round this is, from 1. */
  round: number;
  rounds: number;
  /** Which way everyone looks into the purse. The rules don't care. */
  view: ViewKind;
  /** Seconds left in this phase. While playing, it's how long is left if every reach is needed. */
  clock: number;
  /** The clues given so far. The rest are secret until she says them. */
  clues: Trait[];
  /** What she wanted, once the round is over. */
  wanted: ItemKind | null;
  hand: HandView | null;
  /** Reaches still to come this round, with the one under way. */
  reaches: number;
  players: PlayerView[];
  /** Who has the most points, once the game is over. */
  winners: string[];
}

/**
 * `move` is [x, z] across the ground. `shove` is the time (as `at`) of the moment the player's screen was
 * showing, so the server can judge it by what they saw.
 */
export type Action = { move: [number, number]; n: number } | { hop: true } | { shove: number };
