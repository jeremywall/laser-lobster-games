import { ROOM_IDS } from './room.ts';
import type { RoomId } from './room.ts';
import type { Pose, PropKind } from './signs.ts';
import { DAY_CHOICES } from './tuning.ts';

/** Everything the server and the browser must agree on. Nothing in it is secret: the next sign is never sent. */

export const TICK_MS = 50;

/** The host's pick of how many days to play. Anything but a known choice is the default. */
export const daysFor = (pick: unknown): number => DAY_CHOICES.find((n) => String(n) === pick) ?? DAY_CHOICES[0];

/** For testing: always the same room. Anything but a room is a random one each day. */
export const roomFor = (pick: unknown): RoomId | null => ROOM_IDS.find((id) => id === pick) ?? null;

export type Phase = 'ready' | 'play' | 'scores' | 'over';

/**
 * Being told off: `caught` is frozen while the gorilla comes for them, `carried` is over his head, and `chair` is
 * the time-out itself.
 */
export type Out = 'caught' | 'carried' | 'chair';

/** What the gorilla's up to. `tidy` is going for a prop, and `bin` is carrying one to his bin. */
export type GorillaDoes = 'away' | 'knock' | 'enter' | 'look' | 'tidy' | 'bin' | 'catch' | 'carry' | 'keys' | 'leave';

export interface GorillaView {
  does: GorillaDoes;
  x: number;
  z: number;
  yaw: number;
  /** Which way his eyes point. See `SIGHT_FAR` and `SIGHT_WIDE` in tuning.ts. */
  look: number;
}

export interface PlayerView {
  id: string;
  x: number;
  z: number;
  /** Which way they face. 0 is toward the glass. */
  yaw: number;
  pose: Pose | null;
  /** Doing what the sign says, and has been for long enough. */
  doing: boolean;
  /** Who they're doing a sign for two with. */
  partner: string | null;
  /** Seconds until they can shove again (0 when ready). */
  wait: number;
  /** Just shoved: they can't do anything. */
  stunned: boolean;
  /** Can't be shoved just now. */
  safe: boolean;
  /** How many times this game they've shoved, been shoved, and been first to do a sign, so browsers can tell when it happens. */
  shoves: number;
  shoved: number;
  firsts: number;
  /** Eating happily at the trough, and pulling a face after stopping. */
  eating: boolean;
  face: boolean;
  /** In trouble with the gorilla, and the seconds left in the chair. */
  out: Out | null;
  outLeft: number;
  /** He's looking right at them, so a shove now would be seen. */
  watched: boolean;
  /** How many times this game they've pulled a face, been caught, and got the keys to the door. */
  faces: number;
  timeouts: number;
  escapes: number;
  /** Peanuts all game, and the ones picked up today. */
  score: number;
  today: number;
  /** The last `n` the server got from them, so their browser can work out the delay. */
  seen: number;
}

/** Whoever holds a prop has their id in its `by`. This is the gorilla's. */
export const GORILLA = 'gorilla';

export interface PropView {
  id: number;
  kind: PropKind;
  x: number;
  z: number;
  /** Who's holding it. Then x and z are theirs. Or `GORILLA`. */
  by: string | null;
  /** In the gorilla's bin, where anyone can fetch it. */
  binned: boolean;
}

/** A peanut in the air or on the floor. Times are on the same clock as `State.at`. */
export interface PeanutView {
  id: number;
  /** Where it lands. */
  x: number;
  z: number;
  /** Where it was thrown from. */
  fromX: number;
  fromZ: number;
  /** When it was thrown, lands and vanishes. */
  thrownAt: number;
  landsAt: number;
  goneAt: number;
}

export interface State {
  phase: Phase;
  /** When this state was due, in milliseconds since the game began. Browsers space states by it. */
  at: number;
  /** Which day this is, from 1. */
  day: number;
  days: number;
  /** Which enclosure they're in today. */
  room: RoomId;
  /** Seconds left in this phase. */
  clock: number;
  /** The sign that's up and the seconds it has left, or null in the gap between signs. */
  sign: { id: string; left: number } | null;
  /** How many times a monkey has swapped a sign this game, and whether it's peeking out just now. */
  swaps: number;
  peek: boolean;
  /** Feeding time: the seconds it has left, and whether the food's in the trough yet. */
  feeding: { left: number; ready: boolean } | null;
  gorilla: GorillaView | null;
  /** The gorilla's keys, once he's dropped them, and the seconds until he's back for them. */
  keys: { x: number; z: number; by: string | null; left: number } | null;
  players: PlayerView[];
  props: PropView[];
  peanuts: PeanutView[];
  /** Who has the most peanuts, once the game is over. */
  winners: string[];
}

/** `move` is [x, z] across the room. `pose` null stops posing, which only jumping needs. */
export type Action =
  | { move: [number, number]; n: number }
  | { pose: Pose | null }
  | { grab: true }
  /** Whether Grab is being held down, for eating. */
  | { hold: boolean }
  | { shove: true };
