import type { Body } from './physics.ts';
import type { Change } from './town.ts';

/** Everything the server and the browser must agree on. */

export const TICK_MS = 50;

export type Phase = 'ready' | 'play' | 'scores' | 'over';

/** They only look different, for now. */
export const MONSTERS = ['lizard', 'crab', 'hamster'] as const;
export type MonsterKind = (typeof MONSTERS)[number];
export const isMonster = (kind: unknown): kind is MonsterKind => MONSTERS.includes(kind as MonsterKind);

/** On the table, fallen off it, or in the toy box. */
export type Status = 'in' | 'off' | 'box';

export interface PlayerView extends Body {
  id: string;
  kind: MonsterKind;
  status: Status;
  /** Seconds until they're back on the table (0 when they're on it). */
  back: number;
  /** Knocked over: they can't do anything. */
  down: boolean;
  /** Can't be knocked over just now. */
  safe: boolean;
  /** Seconds until they can smash again (0 when ready). */
  wait: number;
  /** How many times this game each of these has happened to them, so browsers can tell when it does. */
  smashes: number;
  hops: number;
  knocks: number;
  caught: number;
  falls: number;
  score: number;
  /** Points this round. Being caught can make it less than zero. */
  gained: number;
  /** The last `n` the server got from them, so their browser can work out the delay. */
  seen: number;
}

/**
 * `steps` are his footsteps, which sound the same whichever comes next: `look`, when he's looking and anyone who
 * moves is caught, or `pause`, when he only stops at the door.
 */
export type DadStage = 'steps' | 'look' | 'pause';
export interface DadView {
  /** Which of this round's visits it is, from 1. */
  n: number;
  stage: DadStage;
  /** Seconds left of this stage. */
  left: number;
}

/**
 * Only the buildings that have changed since `from`, which is the last change this player's browser said it had. Every change
 * raises `rev` by one, and it never goes down. A new round starts with every building new (see town.ts).
 */
export interface TownView {
  from: number;
  rev: number;
  changed: Change[];
}

export interface State {
  phase: Phase;
  /** When this state was due, in milliseconds since the game began. Browsers space states by it. */
  at: number;
  /** From 1. It also says which layout the village has. */
  round: number;
  rounds: number;
  /** Seconds left in this phase. */
  clock: number;
  /** How many times tougher the buildings are than with two players. */
  tough: number;
  town: TownView;
  /** The whole town is flat, so the round's about to end. */
  flat: boolean;
  dad: DadView | null;
  players: PlayerView[];
  winners: string[];
}

/** `move` is [x, z] across the table. `smash` is the moment (as `at`) their screen was showing. `have` is the last town change they have. */
export type Action =
  | { move: [number, number]; n: number }
  | { hop: true }
  | { smash: number }
  | { pick: MonsterKind }
  | { have: number };
