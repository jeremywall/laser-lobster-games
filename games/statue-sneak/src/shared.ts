import type { Room } from './hall.ts';

/**
 * Everything the server and the browser must agree on. Nothing is secret: the guard is told
 * where every statue is, and the dark is only in how the browser draws the hall.
 */

export const TICK_MS = 50;
/** How long a round lasts. The one place to tune it. */
export const ROUND_SECONDS = 120;
/** How close a statue must be to the treasure to grab it. */
export const GRAB_REACH = 2.3;
/** How close to your own pedestal the treasure must come to count as stolen. */
export const HOME_REACH = 1.8;

/** How close (middle to middle) another statue must be to shove it. */
export const SHOVE_REACH = 2.2;
/** Seconds between one statue's shoves. */
export const SHOVE_COOLDOWN = 4;

export const STEAL_POINTS = 3;
export const CATCH_POINTS = 1;
export const SAFE_POINTS = 3;

/**
 * How a statue can look. Players pick one between rounds. They all move, and are caught, just the
 * same. To add one, put it here and carve it in models.ts.
 */
export const LOOKS = [
  { id: 'classic', name: 'Classic', emoji: '🗿' },
  { id: 'knight', name: 'Knight', emoji: '🛡️' },
  { id: 'dinosaur', name: 'Dinosaur', emoji: '🦖' },
  { id: 'mummy', name: 'Mummy', emoji: '🧻' },
  { id: 'lobster', name: 'Lobster', emoji: '🦞' },
] as const;
export type Look = (typeof LOOKS)[number]['id'];
export const isLook = (look: unknown): look is Look => LOOKS.some((l) => l.id === look);

/**
 * The host's test option: play normally, or be a statue or the guard every round. Anything but a
 * known choice is normal play.
 */
export type Role = 'normal' | 'statue' | 'guard';
export const roleFor = (pick: unknown): Role => (pick === 'statue' || pick === 'guard' ? pick : 'normal');

export type Phase = 'ready' | 'play' | 'scores' | 'over';

export interface PlayerView {
  id: string;
  x: number;
  z: number;
  /** Which way they face. For the guard, it's where the flashlight points. */
  yaw: number;
  guard: boolean;
  carrying: boolean;
  /** Just caught and sent home, so the beam can't catch them again yet. */
  safe: boolean;
  /** How many times they've been caught this game, so browsers can tell when it happens. */
  caught: number;
  /** Moving, or wobbling just after stopping: the beam catches them now. */
  moving: boolean;
  /** How many times they've been shoved this game, so browsers can play the thump. */
  shoved: number;
  /** Seconds until they can shove again (0 when ready). */
  cooldown: number;
  /** A computer player. Bots are always statues, unless the test option has one guard. */
  bot: boolean;
  /** Which statue they've picked to be. */
  look: Look;
  /** Which of the round's pedestals is theirs (see `rooms` in hall.ts). */
  pedestal: number;
  /** The last `n` the server got from them, so their browser can work out the delay. */
  seen: number;
}

export interface Treasure {
  x: number;
  z: number;
  /** On its stand, where it starts each round. */
  home: boolean;
  carrier: string | null;
}

/** How the last round ended. */
export type Ending = 'stolen' | 'safe' | 'guardLeft';

export interface State {
  phase: Phase;
  /** When this state was due, in milliseconds since the game began. Browsers space states by it. */
  at: number;
  /** Which round this is, from 1, and how many there will be: one per person, or 3 with the test option. */
  round: number;
  rounds: number;
  /** Which hall the treasure's stand is in this round. It also says where the pedestals are. */
  room: Room['id'];
  /** Seconds left in this phase. */
  clock: number;
  guard: string;
  /** Whether the guard's flashlight is on. While it's off, nobody can be caught. */
  light: boolean;
  players: PlayerView[];
  treasure: Treasure;
  /** Everyone's points so far, by id. */
  scores: Record<string, number>;
  /** Points scored this round, by id. */
  gained: Record<string, number>;
  /** How many statues the guard caught this round. */
  catches: number;
  /** How the round ended, once it has. */
  ending: Ending | null;
  /** Who stole the treasure, if anyone did. */
  thief: string | null;
  /** Who has the most points, once the game is over. */
  winners: string[];
}

/**
 * `move` is [x, z] across the floor. `aim` is where the camera looks, which points the guard's
 * flashlight. `grab` and `shove` are for statues, `light` switches the guard's flashlight off and on.
 * `look` picks which statue to be.
 */
export type Action =
  | { move: [number, number]; aim: number; n: number }
  | { press: 'grab' | 'shove' | 'light' }
  | { look: Look };
