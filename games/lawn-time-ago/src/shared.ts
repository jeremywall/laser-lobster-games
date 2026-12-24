/** Everything the server and the browser must agree on. */
import type { Award } from './awards.ts';
import type { BoostKind, BoxGroup } from './boxes.ts';
import type { Outfit } from './garage.ts';
import type { Harm, ItemKind } from './items.ts';
import type { Cuts } from './lawn.ts';

export interface MowerView {
  id: string;
  outfit: Outfit;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  /** The slide from a bump, in units/s, fading away. */
  kx: number;
  kz: number;
  /** Sliding round a corner: -1 left, 1 right, 0 not. */
  drift: number;
  /** How much boost the slide has earned (see `chargeLevel`). */
  charge: number;
  /** Seconds of boost left. */
  boost: number;
  /** Seconds of it left as a rocket mower. */
  rocket: number;
  /** How many boost boxes they've taken this race, and what was in the last. */
  boxes: number;
  prize: BoostKind | '';
  /** Seconds left of floating. */
  hover: number;
  /** Seconds left of being held up, and how (see HURTS). */
  hurt: number;
  how: number;
  /** Seconds until something can hit them again. */
  safe: number;
  /** How many things have hit them, what the last was, and whose it was ('' for nobody's). */
  hits: number;
  what: Harm | '';
  by: string;
  /** How full their bag of clippings is, 0 to 1, and whether they're spraying it (0 or 1). */
  bag: number;
  spray: number;
  /** The item they're holding, and whether it's a golden one (0 or 1). */
  held: ItemKind | '';
  gold: number;
  /** Seconds left of charging with a lance, and of spraying a hose. */
  joust: number;
  hose: number;
  /** The other end of their lasso: who's on it ('' for a fence post), and where that is. */
  rope: [id: string, x: number, z: number] | null;
  /** Seconds from the end of the countdown after a storm until it's their turn to set off. Until then they wait in line, and nothing can touch them. */
  hold: number;
  /** Seconds left in the pond. */
  dunk: number;
  /** How many hard bumps this mower has had; when it goes up, browsers play a bump. */
  bumps: number;
  /** How hard the last bump was (closing speed, units/s). */
  hit: number;
  /** 1 is in front. */
  place: number;
  /** Squares of grass they've cut all race. */
  cut: number;
  /** Seconds into the race when they finished, or -1. */
  finished: number;
  /** The last `n` the server got from them, so their browser can work out the delay. */
  seen: number;
}

export interface Result {
  id: string;
  place: number;
  cut: number;
  /** Points for the place, for the grass, and in all, this race. */
  forPlace: number;
  forGrass: number;
  total: number;
  /** Points over every race so far. */
  sum: number;
}

/** News of the lawn: the squares cut since the last state this player was sent. If there are a lot, the rest come in the next ones. */
export interface LawnView {
  /** How many squares had been cut before these, and with them. */
  from: number;
  rev: number;
  cuts: Cuts;
}

export interface State {
  /** `set` is the countdown at the start line after each storm. */
  phase: 'pick' | 'ready' | 'play' | 'storm' | 'set' | 'done';
  /**
   * When this state was due, in milliseconds since the round began. Ticks run TICK_MS apart
   * on the clock (see pace.ts), but after a long stall the server skips ahead, so browsers
   * space states by this rather than by counting them or by when they arrived.
   */
  at: number;
  /** Which race this is, from 0, and how many there are. */
  race: number;
  races: number;
  /** The track this race is on: an index into COURSES. */
  track: number;
  /** An index into AGES. During the storm it's still the one that's ending, and from `set` on it's the next. */
  age: number;
  /** Seconds left in `pick`, `ready`, `storm`, `set` and `done`; seconds since this age began in `play`. */
  clock: number;
  /** Seconds left to finish, once someone has; otherwise -1. */
  lastChance: number;
  mowers: MowerView[];
  /** Who mowed each of the track's spots, or null. */
  spots: (string | null)[];
  /** A 1 for each of the track's pick-ups that's there, and a 0 for each that's been taken. */
  pickups: string;
  /** Where this age's groups of boost boxes are, and a 1 or a 0 for each box, as for the pick-ups (`boxesIn` has them in order). */
  groups: BoxGroup[];
  boxes: string;
  /** What's been left on the track: its id, which of THINGS it is, and where. */
  things: [id: number, kind: number, x: number, z: number][];
  lawn: LawnView;
  /** The numbers `lawn.cuts` uses for people: everyone who started, in order. */
  crew: string[];
  /** The most points first, once the race is over. */
  results: Result[] | null;
  /** Given out with the results. */
  awards: Award[] | null;
}

/** Whether someone's driving their own mower: racing, and not waiting their turn, in the pond or home already. */
export const driving = (state: Pick<State, 'phase'>, m: MowerView | undefined): boolean => state.phase === 'play' && !!m && m.finished < 0 && m.hold === 0 && m.dunk === 0;

export type Action =
  | { drive: [steer: number, gas: number, drift: 0 | 1]; n: number }
  /** Which mower and dad to be, before the first race. */
  | { outfit: Outfit }
  /** Spray clippings, or use the item. */
  | { press: 'spray' | 'item' }
  /** This browser has only this many squares, and has missed some since. */
  | { lawn: number };
