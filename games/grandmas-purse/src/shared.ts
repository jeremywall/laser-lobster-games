import type { ItemKind, Trait } from './items.ts';
import type { Body } from './physics.ts';
import type { Spot } from './purse.ts';
import { EVENTS, ROUND_CHOICES } from './tuning.ts';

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
  /** How many times this game Grandma's shaken them. */
  jolted: number;
  /** Seconds left of their trick (0 when it isn't on), seconds until they can do it again, and how many this game. */
  trick: number;
  trickWait: number;
  tricks: number;
  /** Frozen by a jingle: they can't do anything. */
  frozen: boolean;
  /** A phone's ringing close by: they can't shove or do tricks. */
  deaf: boolean;
  /** Who a stick of gum is stuck to and dragging. */
  pulls: string | null;
  /** Who a smaller purse has swallowed. */
  holds: string | null;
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

/** Something odd that happens to everyone. Each is described in tuning.ts. */
export type EventKind = keyof typeof EVENTS;
export interface EventView {
  kind: EventKind;
  /** The warning, and then the event itself. */
  stage: 'warn' | 'on';
  /** Seconds left in this stage. */
  left: number;
}

/** Something a trick left behind: a spot of a lipstick streak, a blot of ink, a cloud of perfume, a puddle or an awful smell. */
export type ZoneKind = 'streak' | 'ink' | 'cloud' | 'puddle' | 'stink';
export interface Zone extends Spot {
  /** Never used twice in a game. */
  n: number;
  kind: ZoneKind;
  size: number;
  /** Whose it is. It doesn't bother them. */
  by: string;
  /** Seconds until it's gone. */
  left: number;
}

export type JunkKind = 'tissue' | 'wrapper' | 'receipt';
/** A piece of loose junk. While it's on someone it goes where they go. */
export interface JunkView {
  /** Never used twice in a game. */
  n: number;
  kind: JunkKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Who's hiding under it. */
  on: string | null;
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
  /** Her other hand, when it joins in. It always does the same as the first, somewhere else. */
  other: HandView | null;
  event: EventView | null;
  /** Reaches still to come this round, with the one under way. */
  reaches: number;
  players: PlayerView[];
  zones: Zone[];
  junk: JunkView[];
  /** Only for someone peeking through the reading glasses: where the hand goes next. */
  next: Spot | null;
  /** Who has the most points, once the game is over. */
  winners: string[];
}

/** The hands in the purse right now. */
export const handsOf = <H>(state: { hand: H | null; other: H | null }): H[] => [state.hand, state.other].filter((h) => h !== null);

/**
 * `move` is [x, z] across the ground. `shove` and `trick` are the time (as `at`) of the moment the player's screen was
 * showing, so the server can judge it by what they saw.
 */
export type Action = { move: [number, number]; n: number } | { hop: true } | { shove: number } | { trick: number };
