import type { MansionId } from './mansions.ts';

/** Everything the server and the browser must agree on. Nothing is secret: everyone sees everything. */

export const TICK_MS = 50;
export const DT = TICK_MS / 1000;

/** The host's pick of how many rounds. Anything but a known choice is the normal five. */
export const roundsFor = (pick: unknown): number => (pick === '3' ? 3 : 5);

/** `rewind` runs the night backward between rounds, and `ready` is the countdown. */
export type Phase = 'ready' | 'play' | 'rewind' | 'scores' | 'over';

/** Something somebody set off: which tick, and which thing (by number in the mansion's `things`). */
export type Use = [tick: number, thing: number];

/** What the house is doing. */
export interface HouseView {
  /** Whether the vault is open. */
  vault: boolean;
  /** Which floor plates are held down. */
  plates: boolean[];
  /** For each of the mansion's things, how many ticks ago it was set off, or -1 if it's not going off. */
  things: number[];
}

export interface PlayerView {
  id: string;
  x: number;
  z: number;
  /** Which way they face. */
  yaw: number;
  /** Which front door is theirs, by number in the mansion's `doors`. */
  door: number;
  dashing: boolean;
  /** Seconds until they can dash again (0 when ready). */
  wait: number;
  /** Seconds left lying knocked down (0 when up). */
  down: number;
  /** Seconds left of falling through a trapdoor (0 when not). */
  fall: number;
  /** Seconds left of being safe from ghosts and dashes, after being knocked down. */
  safe: number;
  /** What each piece they're carrying is worth, first picked up first. */
  carrying: number[];
  /** Counts of what's happened to them this game, so browsers can tell when it happens again. */
  picked: number;
  scored: number;
  dashes: number;
  downs: number;
  /** The last knockdown was the chandelier's doing, not a ghost's. */
  crushed: boolean;
  /** Times they've fallen through a trapdoor. */
  falls: number;
  /** Times a rival's dash knocked a piece loose. */
  bumps: number;
  score: number;
  /** Points scored this round. */
  gained: number;
  /** The last `n` the server got from them, so their browser can work out the delay. */
  seen: number;
}

/** A piece of treasure on the floor: its number, where it is, and what it's worth. */
export type TreasureView = [id: number, x: number, z: number, worth: number];

/** Someone's whole run of one round, as sent to browsers. See `pack` and `unpack` in ghosts.ts. */
export interface PackedRun {
  /** Runs are numbered from 1, in the order they were made. */
  id: number;
  owner: string;
  /** The owner's color, for browsers that arrive after they've left. */
  color: string;
  round: number;
  /** Each tick's change in centimeters and hundredths of a radian, starting from 0. */
  x: number[];
  z: number[];
  yaw: number[];
  /** How many ticks of each state: [ticks, state, ticks, state...]. */
  state: number[];
  uses: Use[];
}

export interface State {
  phase: Phase;
  /** When this state was due, in milliseconds since the game began. Browsers space states by it. */
  at: number;
  /** Which round this is, from 1. */
  round: number;
  rounds: number;
  /** Where it's being played: the same mansion all game. */
  mansion: MansionId;
  /** Seconds left in this phase. */
  clock: number;
  /** How many ticks of the round have been played. Ghosts are that far through their runs. */
  tick: number;
  players: PlayerView[];
  treasure: TreasureView[];
  house: HouseView;
  /** The runs replaying as ghosts this round, by id. */
  ghosts: number[];
  /** Between rounds: the ghosts that won't be back next round. */
  fading: number[];
  /** The id of the newest finished run. A browser that doesn't have them all asks for them. */
  runs: number;
  /** Runs this browser hasn't been sent yet. */
  paths?: PackedRun[];
  /** Who has the most points, once the game is over. */
  winners: string[];
}

/**
 * `move` is [x, z] across the ground. `dash` is which way to dash, and `at` is the time (as `at` in State) of the
 * moment the player's screen was showing, so the server can judge the dash by what they saw. `use` is which thing
 * to set off, by number in the mansion's `things`. `have` asks for every run after that one.
 */
export type Action =
  | { move: [number, number]; n: number }
  | { dash: [number, number]; at: number }
  | { use: number }
  | { have: number };
