import type { Award } from './awards.ts';
import type { DropKind } from './boss.ts';
import type { Prop } from './hotel.ts';
import type { Difficulty, GhostKind } from './tuning.ts';
import type { Offer, Upgrades } from './upgrades.ts';

/** Everything the server and the browser must agree on. The numbers are in tuning.ts. */

/** `vote` is the pay and the vote for an upgrade, between rounds. */
export type Phase = 'ready' | 'play' | 'vote' | 'lost' | 'over';

/** Where a beam goes: to the ghost it's locked on, to furniture it's shining at, or off into the air. */
export interface BeamView {
  x: number;
  z: number;
  /** The ghost it's locked on, or null. */
  ghost: number | null;
}

export interface PlayerView {
  id: string;
  x: number;
  z: number;
  yaw: number;
  /** Their beam, or null while it's off. */
  beam: BeamView | null;
  /** The number of the trap they're carrying, or null. */
  carrying: number | null;
  /** Seconds of slime left (0 when clean). */
  slimed: number;
  /** Seconds until the ghost inside them comes out by itself (0 when there isn't one). Their controls are flipped until then. */
  possessed: number;
  /** How hot their beam is, from 0 to 1. */
  heat: number;
  /** It overheated, and won't come on again until `heat` is back to 0. */
  hot: boolean;
  /** How many more splats their raincoat will shrug off. */
  coat: number;
  /** Which of the upgrades on offer they've voted for, by its place in `offers`. */
  vote: number | null;
  /** How many times each has happened to them this game, so browsers can tell when it does. */
  slimes: number;
  cleans: number;
  blasted: number;
  overheats: number;
  shrugs: number;
  /** Hit by falling furniture. */
  bonks: number;
  /** The last `n` the server got from them, so their browser can work out the delay. */
  seen: number;
}

/**
 * What a ghost you can see is up to. Hidden ghosts aren't sent at all: the scanner is how you
 * find them. `warn` is puffing up, about to swoop. `raid` is after a full trap. `load` is helping
 * itself to food, and `aim` is winding up to throw some. Only the boss gets up (`wake`), puffs up to
 * `spit` slime, raises his arms to `slam` the roof, and sits `dazed` once he's worn out.
 */
export type GhostMood = 'float' | 'flee' | 'warn' | 'swoop' | 'raid' | 'load' | 'aim' | 'wake' | 'spit' | 'slam' | 'dazed';

export interface GhostView {
  id: number;
  /** A splitter turns into a little one, with the same `id`, when it bursts. */
  kind: GhostKind;
  x: number;
  z: number;
  yaw: number;
  mood: GhostMood;
  /** How many beams hold it. */
  beams: number;
  /** How tired it is, from 0 to 1. */
  tired: number;
  /** Worn out, so one person can drag it. */
  sleepy: boolean;
  /** How many pies and plates it's carrying. */
  food: number;
}

/** A pie, a plate or a blob of the boss's slime in the air, or where one has just landed. */
export interface FoodView {
  id: number;
  kind: 'pie' | 'plate' | 'goo';
  x: number;
  z: number;
  down: boolean;
}

/** Furniture falling out of the sky onto a spot, `falls` seconds from now. 0 once it's landed. */
export interface DropView {
  id: number;
  kind: DropKind;
  x: number;
  z: number;
  falls: number;
}

/** A lamp, chair or plant. One that's a ghost pretending looks a little odd. */
export interface PropView extends Prop { odd: boolean }

/** `full` is shut with no room left. One that holds two can be shut, or open, with one inside. */
export type TrapState = 'closed' | 'open' | 'full';

export interface TrapView {
  id: number;
  x: number;
  z: number;
  state: TrapState;
  /** How many ghosts are inside, and how many fit. */
  ghosts: number;
  room: number;
  /** By the van, where it starts. */
  home: boolean;
  carrier: string | null;
  /** Sliding, and about to open by itself, or only just open. Use leaves it alone until then. */
  settling: boolean;
  /** A ghost is on its way to open it, or fiddling with its catch: from 0 to 1, or null. */
  raid: number | null;
}

/** What the crew earns for this try at the round, in dollars. */
export interface Pay {
  /** For the ghosts in the van. */
  ghosts: number;
  /** Taken off for what's broken. */
  damage: number;
  /** What's left, and never below 0. */
  total: number;
}

export interface State {
  phase: Phase;
  /** When this state was due, in milliseconds since the game began. Browsers space states by it. */
  at: number;
  /** Seconds left in this phase (0 during play, which has no clock: the fright meter is the clock). */
  clock: number;
  difficulty: Difficulty;
  /** Which round this is, from 1, and how many there are. Each is on its own floor (floors.ts). */
  round: number;
  rounds: number;
  /** This is the crew's second go at the round. */
  retry: boolean;
  /** Ghosts in this round, and how many are in the van. */
  ghostsTotal: number;
  banked: number;
  /** From 0 to 100. Full means the crew has lost the round. */
  fright: number;
  /** Seconds spent on this round so far. */
  seconds: number;
  players: PlayerView[];
  ghosts: GhostView[];
  traps: TrapView[];
  /** The pies, plates and slime in the air, or just landed. */
  food: FoodView[];
  drops: DropView[];
  /**
   * The boss, once he's up: how long before he gets up again if he's worn out (else 0), and whether he's been
   * caught, half in each trap. Where he is and how worn out he is are in `ghosts`, like anyone else's.
   */
  boss: { daze: number; caught: boolean } | null;
  /** The lamps, chairs and plants standing about. */
  props: PropView[];
  /** Hiding places (by their number in `places`) shaking because a beam is flushing a ghost out of it. */
  shaking: number[];
  /** Where beams are crossing, and how close each is to a blast, from 0 to 1. */
  sparks: { x: number; z: number; heat: number }[];
  /** What's broken, by its number in the floor's `fragiles`. */
  broken: number[];
  /** How many thrown plates have broken this round. */
  plates: number;
  pay: Pay;
  /** Pay from the rounds already won. */
  earned: number;
  upgrades: Upgrades;
  /** What the crew is voting on. Empty except during the vote. */
  offers: Offer[];
  /** What the last vote chose, and whether a tie had to be settled. */
  picked: (Offer & { tie: boolean }) | null;
  /** How near this player is to a hidden ghost, from 0 (nothing) to 1 (right here). Only theirs. */
  scan: number;
  /** How many times each has happened this game, and where the last blast was. */
  blast: { n: number; x: number; z: number };
  locks: number;
  wriggles: number;
  flushes: number;
  catches: number;
  breakouts: number;
  slides: number;
  opens: number;
  /** Splitters burst, and pretenders found out. */
  bursts: number;
  reveals: number;
  /** The boss banging on the roof, being worn out, and getting up again without being caught. */
  slams: number;
  dazes: number;
  recoveries: number;
  /** One for everybody, once the game is over. */
  awards: Award[];
  /** The crew won. Only means something once the game is over. */
  won: boolean;
}

/**
 * `move` is [x, z] across the floor, `aim` is where the camera looks and points the beam, and `beam`
 * is whether the beam button is held. `use` does whatever `whatUse` (use.ts) says.
 */
export type Action =
  | { move: [number, number]; aim: number; beam: boolean; n: number }
  | { press: 'use'; aim: number }
  | { vote: number };
