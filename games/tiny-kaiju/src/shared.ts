import type { Award } from './awards.ts';
import type { Body } from './physics.ts';
import type { Change } from './town.ts';
import { POWERS } from './tuning.ts';

/** Everything the server and the browser must agree on. */

export const TICK_MS = 50;

export type Phase = 'ready' | 'play' | 'scores' | 'over';

/** Each has a power of its own (see powers.ts). */
export const MONSTERS = ['lizard', 'crab', 'hamster', 'moth', 'frog', 'dino'] as const;
export type MonsterKind = (typeof MONSTERS)[number];
export const isMonster = (kind: unknown): kind is MonsterKind => MONSTERS.includes(kind as MonsterKind);

/**
 * How someone's moving: `still` is planted to the spot for a power, `slip` is being pushed along (they can still do everything), and
 * `roll` is the hamster in its ball.
 */
export type Going = 'walk' | 'still' | 'slip' | 'down' | 'roll';
/** What a power does to how you move while it lasts. */
export const GOING_WITH: Record<MonsterKind, Going> = { lizard: 'still', crab: 'walk', hamster: 'roll', moth: 'still', frog: 'still', dino: 'walk' };

/** How long a power lasts, and how long until the next, in seconds. */
export const lastsFor = (kind: MonsterKind) => POWERS[kind].lasts;
export const waitFor = (kind: MonsterKind) => POWERS[kind].wait;

/** What a crab throws. */
export type Throwable = 'car' | 'tree' | 'tank';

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
  /** Being pushed along by a gust or a dart. */
  slip: boolean;
  /** Seconds until they can smash again (0 when ready). */
  wait: number;
  /** Seconds until they can use their power again (0 when ready), and seconds left of using it now (0 when they aren't). */
  powerWait: number;
  busy: number;
  /** How far the soda, the gust or the tongue has got, in meters, and what the crab's holding. */
  far: number;
  holding: Throwable | null;
  /** How many times this game each of these has happened to them, so browsers can tell when it does. */
  smashes: number;
  powers: number;
  hops: number;
  knocks: number;
  /** Every time something else sent them flying or sliding: knocked over, or only pushed. */
  flung: number;
  caught: number;
  falls: number;
  /** Sent flying off the table by the cat. */
  batted: number;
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

/** The model train: `at` is how far round the track its engine is, in meters. */
export interface TrainView {
  at: number;
  /** It's going round. If not, it's stopped for Dad, off the rails, or hasn't set off yet. */
  running: boolean;
  /** Where each part of it is, once it's been knocked off the rails: [x, z, yaw], and null for a part that's hit something. */
  wreck: ([number, number, number] | null)[] | null;
  /** Off the table until it's put back on the track. */
  away: boolean;
  /** How many times it's come off this game. */
  derails: number;
}

/** One of the toy army. `yaw` is the way it's going and `aim` the way it's pointing. */
export interface UnitView {
  n: number;
  kind: 'tank' | 'heli';
  x: number;
  y: number;
  z: number;
  yaw: number;
  aim: number;
  /** Coming down by parachute. */
  landing: boolean;
  /** About to fire. */
  aiming: boolean;
}

/** Something in the air: a foam dart, or whatever a crab threw. */
export interface FlyingView {
  n: number;
  what: 'dart' | Throwable;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/** Coming in, playing with everyone, or leaving because it's bored or Dad shooed it away. */
export type CatStage = 'comes' | 'plays' | 'leaves';
export interface CatView {
  stage: CatStage;
  shooed: boolean;
  /** How many times its paw has come down this game. */
  swipes: number;
  /** Where the paw's shadow is, how many seconds until it lands, and whether it's down. */
  paw: { x: number; z: number; lands: number; down: boolean } | null;
}

export interface State {
  phase: Phase;
  /** When this state was due, in milliseconds since the game began. Browsers space states by it. */
  at: number;
  /** From 1. It also says which town it is. */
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
  train: TrainView;
  army: UnitView[];
  /** The family cat, while it's here. */
  cat: CatView | null;
  flying: FlyingView[];
  players: PlayerView[];
  winners: string[];
  /** One for everybody, at the very end. */
  awards: Award[];
}

/** `move` is [x, z] across the table. `smash` and `power` are the moment (as `at`) their screen was showing. `have` is the last town change they have. */
export type Action =
  | { move: [number, number]; n: number }
  | { hop: true }
  | { smash: number }
  | { power: number }
  | { pick: MonsterKind }
  | { have: number };
