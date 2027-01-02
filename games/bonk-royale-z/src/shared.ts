/** Everything the server and the browser must agree on. */

import type { MapKind } from './arena.ts';
import type { Award } from './awards.ts';
import type { DisguiseKind, PropView } from './disguise.ts';
import type { RideView } from './ride.ts';
import type { Scorch } from './scorch.ts';
import type { TeamMode } from './teams.ts';
import type { Using } from './use.ts';
import type { VehicleView } from './vehicles.ts';

export const TICK_MS = 50;
export const MAX_HP = 100;
export const MAX_SHIELD = 50;
export const MAX_ARMOR = 50;
/** Armor soaks up this share of each hit, until it runs out. */
export const ARMOR_SOAKS = 0.5;

export type WeaponId = 'mallet' | 'smg' | 'shotgun' | 'sniper' | 'rpg' | 'bubble' | 'flame';
/** In slot order: key 1 is the mallet, 2 the SMG, and so on. The archived flamethrower is last, out of the way. */
export const WEAPONS: WeaponId[] = ['mallet', 'smg', 'shotgun', 'sniper', 'rpg', 'bubble', 'flame'];
/** Everyone starts with the mallet and nothing else, and always has it (see mallet.ts). */
export const MALLET = WEAPONS.indexOf('mallet');

export interface WeaponSpec {
  name: string;
  /** Seconds between shots (or swings). How much ammo each gun has is in ammo.ts. */
  every: number;
  /** Per pellet, or the most a rocket's blast, or a fall out of a bubble (see bubble.ts), can do. */
  damage: number;
  pellets: number;
  /** How far shots wander from where you aim, in radians. */
  spread: number;
  range: number;
}

export const SPECS: Record<WeaponId, WeaponSpec> = {
  mallet: { name: 'Mallet', every: 0.8, damage: 25, pellets: 1, spread: 0, range: 3 },
  smg: { name: 'SMG', every: 0.1, damage: 8, pellets: 1, spread: 0.035, range: 70 },
  shotgun: { name: 'Shotgun', every: 0.85, damage: 11, pellets: 8, spread: 0.09, range: 30 },
  sniper: { name: 'Sniper', every: 1.2, damage: 90, pellets: 1, spread: 0, range: 260 },
  rpg: { name: 'RPG', every: 1.4, damage: 85, pellets: 1, spread: 0, range: 200 },
  bubble: { name: 'Bubble gun', every: 1, damage: 20, pellets: 1, spread: 0, range: 40 },
  flame: { name: 'Flamethrower', every: 0.05, damage: 5, pellets: 1, spread: 0.22, range: 18 },
};

/**
 * Aiming, by holding L2 on a controller: the gun comes up to your eye, you walk at this share
 * of your usual speed, and shots wander only this share as far and kick up only this share as much.
 */
export const AIM_WALK = 0.5;
export const AIM_STEADY = 0.4;

/** How far a weapon's shots wander, in radians, aiming or not. */
export function spreadOf(spec: WeaponSpec, aiming: boolean): number {
  return aiming ? spec.spread * AIM_STEADY : spec.spread;
}

export const ROCKET_SPEED = 45;
export const BLAST_RADIUS = 5.5;

/**
 * A 'gift' is the surprise a ghost drops (see ghost.ts): it always opens. Only ghosts leave them.
 * 'ammo' is a box with some ammo for every gun you carry (see ammo.ts), only with limited ammo, and
 * 'bigammo' is a bigger one with more in it, only from loot boxes (see loot.ts). The last ones are
 * disguises (see disguise.ts).
 */
export type PickupKind = 'smg' | 'shotgun' | 'sniper' | 'rpg' | 'bubble' | 'flame' | 'health' | 'shield' | 'armor' | 'gift' | 'ammo' | 'bigammo' | DisguiseKind;
export const PICKUPS: PickupKind[] = [
  'smg', 'shotgun', 'sniper', 'rpg', 'bubble', 'flame', 'health', 'shield', 'armor', 'gift', 'ammo', 'bigammo', 'bush', 'tree', 'gnome', 'crate', 'trashcan', 'palm',
];
export const isAmmo = (kind: PickupKind) => kind === 'ammo' || kind === 'bigammo';
/** How much a health, shield, or armor pickup gives. */
export const BOOST = { health: 40, shield: 25, armor: 25 } as const;

/** What the vote at the start offers. The last one picks for you. */
export const CHOICES = ['city', 'island', 'suburbs', 'forest', 'neon', 'random'] as const;
export type Choice = (typeof CHOICES)[number];
export const CHOICE_NAMES: Record<Choice, string> = {
  city: 'City', island: 'Island', suburbs: 'Suburbs', forest: 'Forest', neon: 'Neon', random: 'Random',
};

/** `ready` is the ride in on the giant pigeon (see ride.ts). */
export type Phase = 'pick' | 'ready' | 'play' | 'done';

/** How long the `done` phase shows the result, in seconds, when there are no awards. */
export const DONE_SECONDS = 7;
/** Into the `done` phase, the first award card pops in this many seconds in, just after the result. */
export const AWARDS_AFTER = 0.4;
/** Then each next card pops in this much later, so five take well under a second. */
export const AWARD_POP = 0.15;
/** With awards, the `done` phase is this much longer, so there's time to read them all. */
export const AWARDS_READ = 5;
/** How long the `done` phase lasts with this many awards. */
export const doneSeconds = (awards: number) => DONE_SECONDS + (awards > 0 ? AWARDS_READ : 0);
/**
 * How many of the `count` award cards are showing, `clock` seconds before the end of a `done`
 * phase: none at first, then one more every AWARD_POP seconds until they all are.
 */
export function awardsShown(clock: number, count: number): number {
  const into = doneSeconds(count) - clock - AWARDS_AFTER;
  if (count === 0 || into < 0) return 0;
  return Math.min(count, Math.floor(into / AWARD_POP) + 1);
}

export interface PlayerView {
  id: string;
  alive: boolean;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  /** Looking up (+) or down (-), in radians. */
  pitch: number;
  hp: number;
  shield: number;
  armor: number;
  /** Index into WEAPONS. */
  weapon: number;
  /** A bit for each weapon in WEAPONS that they've picked up. */
  owned: number;
  /** With limited ammo, [index into WEAPONS, loaded, spare] for each gun they have that uses it. Empty with endless ammo. */
  ammo: [number, number, number][];
  /** Seconds left of reloading the weapon they're holding, or 0 when they aren't. */
  reload: number;
  /** What they're holding Use on, and how far along it is (see use.ts), or null. */
  using: Using | null;
  firing: boolean;
  /** Floating down under a parachute, or still on the giant pigeon. */
  gliding: boolean;
  /** Still on the giant pigeon's back (see ride.ts). */
  riding: boolean;
  kills: number;
  /** 1 for the winner, 2 for the last one knocked out, and so on. 0 while still in. With teams it's the whole team's, once they're all out. */
  place: number;
  /** Who knocked them out: a player id, 'zone', 'alien', 'sasquatch', 'pirates', 'gnome', 'kraken', 'chicken' (an egg), or '' while they're still in. */
  by: string;
  /** The last `n` the server got from them, so their browser can work out the delay. */
  seen: number;
  /** 0 dry, 1 being washed along by the tsunami, 2 tumbling where it dumped them. Unless dry, they can't walk or jump. */
  washed: number;
  /** Knocked out and back as a ghost, floating about (see ghost.ts). Never `alive`. */
  ghost: boolean;
  /** As a ghost, seconds until they can next drop a gift: 0 when they can. */
  gift: number;
  /** As a ghost, seconds until they can next slime someone: 0 when they can (and they glow brighter green). */
  slime: number;
  /** Still in, seconds until ghosts can slime them again: 0 when they can. They drip, then shimmer, meanwhile. */
  slimed: number;
  /** The dance they're doing (1 to DANCES.length, see dances.ts), or 0. */
  dance: number;
  /** Sprinting right now (see sprint.ts). */
  sprinting: boolean;
  /** How full their sprint bar is, 0 to 1. */
  sprint: number;
  /** Sliding right now (see slide.ts): low, about half height. */
  sliding: boolean;
  /** 0 normal size, 1 tiny, 2 giant, from a magic mushroom (see mushrooms.ts). */
  size: number;
  /** While tiny or giant, seconds until it wears off; 0 otherwise. */
  sizeLeft: number;
  /**
   * While caught in a bubble (see bubble.ts): [when it caught them, in `at` units, how high their
   * feet were, how many seconds it lasts]. They float up from there by floatAt(seconds since). Null otherwise.
   */
  caught: [number, number, number] | null;
  /** In a sugar rush from a ghost's gift, seconds left of free sprinting; 0 otherwise (see ghost.ts). */
  rush: number;
  /**
   * In disguise (see disguise.ts), and it isn't you. Everything else here is made to say nothing, so
   * all it gives away is that they're still in: they're at 0, 0, 0 with nothing in their hands.
   */
  hidden: boolean;
  /**
   * Your own disguise: [index into DISGUISES of the one you carry, the id in `props` of what you are
   * right now (0 when you aren't hiding), seconds until you can use it again]. Null without one, and
   * for everyone else.
   */
  disguise: [number, number, number] | null;
  /** Which team they're on (see teams.ts), or -1 without teams. */
  team: number;
  /**
   * Knocked down (see teams.ts), seconds left for a teammate to help before they're out; 0 otherwise.
   * They aren't `alive` meanwhile: nothing can hit them. If they're out in the end, `by` is whoever knocked them down.
   */
  down: number;
  /** Who's helping them up, or '', and how far along that is, 0 to 1. */
  helper: string;
  help: number;
  /** You or a teammate, in disguise: the id in `props` of what they are right now; 0 otherwise. Anyone else in disguise is `hidden`. */
  as: number;
  /** The vehicle they're driving (its place in the map's list, see vehicles.ts), or -1. They're where its seat is, and `yaw` is the way it faces. */
  driving: number;
  /** Or the one they're a passenger in, or -1. They look where they like. */
  passenger: number;
}

export interface Zone {
  /** The safe circle right now. */
  x: number;
  z: number;
  r: number;
  /** Where it's heading next. */
  nx: number;
  nz: number;
  nr: number;
  shrinking: boolean;
  /** Seconds until it next starts shrinking, or 0 while it is. */
  wait: number;
  /** Damage a second outside it. */
  hurts: number;
}

export interface State {
  phase: Phase;
  /**
   * When this state was due, in milliseconds since the round began. Ticks run TICK_MS apart
   * on the clock (see pace.ts), but after a long stall the server skips ahead, so browsers
   * space states by this rather than by counting them or by when they arrived.
   */
  at: number;
  /** Seconds left in this phase. While playing, it's seconds left before time runs out; with `stormOff`, it stops at 0 and nothing happens. */
  clock: number;
  /** Index into CHOICES for each player who has voted. */
  votes: Record<string, number>;
  /** The map, once chosen. Every browser builds the same one from the seed. */
  map: { kind: MapKind; seed: number } | null;
  /** Whether ammo is limited: guns run out and need reloading, and there are ammo boxes (see ammo.ts). */
  limited: boolean;
  players: PlayerView[];
  /** The teams the host picked (see teams.ts), or null. When they're `off`, that didn't work with who's here, so everyone's for themselves. */
  teams: { mode: TeamMode; off: boolean } | null;
  /** Who was knocked down this tick, with teams: [by, who, weapon], as in `outs`. */
  downs: [string, string, number][];
  /** Who was helped back up this tick: [by, who]. */
  ups: [string, string][];
  /** The giant pigeon everyone rides in on, from when it sets off until it has flown out of sight (see ride.ts); null otherwise. */
  ride: RideView | null;
  /** The storm, or null before there's a map, and all through a match without one. */
  zone: Zone | null;
  /** The host turned the storm and the time limit off (a beta test option). */
  stormOff: boolean;
  /** Which of the map's pickup spots are empty right now. */
  gone: number[];
  /** Which of the map's loot boxes have been opened (see loot.ts). They stay open. */
  lootOpened: number[];
  /** Loot boxes that burst open this tick: [who opened it, which one]. */
  unboxed: [string, number][];
  /** The vehicles that aren't just as the map has them any more (see vehicles.ts, and vehiclesIn there for all of them), and those that broke down. */
  vehicles: VehicleView[];
  broken: number[];
  /** Who was launched by a vehicle this tick: [who was driving, who, which vehicle, how fast it hit them]. The damage is in `hits`. */
  rams: [string, string, number, number][];
  /** Hard crashes this tick: [which vehicle, how fast]. */
  crashes: [number, number][];
  /** Vehicles that broke down this tick, in a puff of smoke: [which one, x, y, z]. */
  breakdowns: [number, number, number, number][];
  /** Which vehicles honked this tick. */
  honks: number[];
  /** Things knocked-out players left behind, and things from loot boxes: [id, index into PICKUPS, x, y, z]. */
  drops: [number, number, number, number, number][];
  /** What people in disguise have turned into (see disguise.ts). Nothing says who any of them is. */
  props: PropView[];
  /** People turning into something this tick, or back: [which of `props`, x, y, z, 1 into it and 0 back]. There's a puff. */
  changes: [number, number, number, number, number][];
  /** [id, x, y, z, yaw, pitch] */
  rockets: [number, number, number, number, number, number][];
  /** Bubbles in the air (see bubble.ts): [id, x, y, z]. */
  bubbles: [number, number, number, number][];
  /** Who a bubble caught this tick: [whose it was, who]. Who is a player, or 'alien:<id>'. */
  catches: [string, string][];
  /**
   * Bubbles that popped this tick: [x, y, z, how big it was]. Little ones are BUBBLE_RADIUS, and
   * popped on something they can't catch. The rest had someone in, who's falling now.
   */
  bursts: [number, number, number, number][];
  /** What happened this tick. */
  shots: Shot[];
  /**
   * [by, on, damage]. `by` is 'alien' for a laser, 'sasquatch' for a swipe, 'pirates' for a
   * cannonball, 'gnome' for a gnome popping on someone, 'kraken' for a tentacle's slam, 'chicken' for
   * an egg popping, 'zoo' for a zoo animal bumping into someone, and `on` is
   * 'alien:<id>' for an alien, 'gnome:<id>' for a gnome, 'pigeon' for the giant pigeon,
   * 'tentacle:<id>' for one of the kraken's tentacles, or 'vehicle:<id>' for a vehicle.
   */
  hits: [string, string, number][];
  /** Who swung their mallet this tick. */
  swings: string[];
  /**
   * What those swings bonked: [by, on, x, y, z]. `on` is as in `hits`, or 'sasquatch', or
   * 'zoo:<id>' for a zoo animal. Any damage is in `hits` too. A person it hit goes flying.
   */
  bonks: [string, string, number, number, number][];
  /** Rocket blasts: [x, y, z, whose rocket it was], or 'pirates' for a cannonball landing. */
  booms: [number, number, number, string][];
  /** The burnt marks rockets have left, oldest first: at most `SCORCH_MOST` of them (see scorch.ts). They stay until the match is over. */
  scorches: Scorch[];
  /**
   * Which of the map's trees and smaller things rockets have destroyed, as a short text of ids (`unpackIds` in smash.ts), and the
   * big trees that have had one rocket and lean (`unpackSinged`). Every browser takes the same ones out of its map.
   */
  smashed: string;
  singed: string;
  /** Which buildings rockets have damaged, and where each was hit, as a short text (`unpackHits` in cracks.ts). It's only a look: they're as solid as ever. */
  cracked: string;
  /** [by, on, weapon]: `by` is 'zone', 'alien', 'sasquatch', 'pirates', 'gnome', 'kraken' or 'chicken', and `weapon` is -1, when one of those did it, or -2 (RUN_OVER) for driving into them. */
  outs: [string, string, number][];
  /** The surprise UFOs while they're here: [id, x, y, z, stage]. See UfoStage in invasion.ts. */
  ufos: [number, number, number, number, number][];
  /** [id, x, y, z, yaw, hp, mode]: mode 0 is floating down the beam, 1 on the ground, 2 floating back up, 3 caught in a bubble. */
  aliens: [number, number, number, number, number, number, number][];
  /** Alien laser bolts: [id, x, y, z, yaw, pitch] */
  lasers: [number, number, number, number, number, number][];
  /** Aliens knocked out this tick: [by, x, y, z]. `by` is 'zone' if the zone did it. */
  pops: [string, number, number, number][];
  /** The Forest's sasquatch, once it's out: [x, y, z, yaw, mode]. Mode 0 is roaring where it came out, 1 hunting. */
  squatch: [number, number, number, number, number] | null;
  /** Who a bounce pad threw up this tick: [who, index into the map's pads]. `who` is '' for a vehicle with nobody in it. */
  bounces: [string, number][];
  /** Who the sasquatch swiped this tick. */
  swipes: string[];
  /** Shots, rockets or flames that hit the sasquatch this tick, and did nothing: [by, x, y, z]. */
  shrugs: [string, number, number, number][];
  /**
   * The City's giant pigeon, while it's here: [x, y, z, yaw, stage, hp]. See PigeonStage in
   * pigeon.ts. Its feet are at (x, y, z); hp counts down from PIGEON_HP.
   */
  pigeon: [number, number, number, number, number, number] | null;
  /** Whether the pigeon's flap sent out a gust this tick, and who it blew. */
  flapped: boolean;
  gusts: string[];
  /**
   * The Suburbs' garden gnomes that came alive: [id, x, y, z, yaw, mode]. `id` is the index of
   * the map's gnome spot it came from. Mode 0 is hopping off its spot, 1 waddling, 2 frozen back
   * into an ornament (just for show). See gnomes.ts.
   */
  gnomes: [number, number, number, number, number, number][];
  /** Every gnome spot whose gnome came alive this game, so its ornament isn't drawn there any more. */
  gnomeSpots: number[];
  /**
   * Gnomes that popped this tick, in a burst of confetti: [by, x, y, z]. `by` is whoever shot
   * it, or 'gnome' when it popped on someone it reached.
   */
  confetti: [string, number, number, number][];
  /** The Island's pirate ship, while it's here: [x, z, yaw, stage]. See ShipStage in pirates.ts. It floats at sea level. */
  ship: [number, number, number, number] | null;
  /**
   * Its cannonballs in the air: [id, x, y, z, landing x, landing y, landing z, seconds until it lands].
   * Each lands as a blast in `booms`, by 'pirates'.
   */
  cannonballs: [number, number, number, number, number, number, number, number][];
  /** The treasure chest on the beach, until someone grabs it: [x, z]. */
  chest: [number, number] | null;
  /** Who opened the chest this tick, and the weapon (index into WEAPONS) it gave them. */
  looted: [string, number] | null;
  /**
   * Seconds left of the disco storm while it's on, or null. Outside the safe circle heals
   * instead of hurting while it's on (see disco.ts), or with `stormOff`, everywhere does.
   */
  disco: number | null;
  /**
   * When low gravity starts (or started), in `at` units, from a moment before it starts until a
   * moment after it's over; null otherwise. See gravity.ts: gravity is gravityAt(seconds since).
   */
  lowGravity: number | null;
  /**
   * When the Forest's nightfall began, in `at` units, once dusk has started; null otherwise. It
   * stays dark from then to the end. See nightfall.ts: darkness is darkAt(seconds since).
   */
  night: number | null;
  /**
   * When the Forest's magic mushroom ring sprouted, in `at` units, until it has shrunk away; null
   * otherwise. See mushrooms.ts: how far up they are is grownAt(seconds since).
   */
  mushrooms: number | null;
  /** Its mushrooms, leaving out small ones that have been eaten and not grown back: [id, kind, x, y, z]. Kind 0 is a bounce cap, 1 a small one to eat. */
  shrooms: [number, number, number, number, number][];
  /** Who ate a small mushroom this tick: [who, the size it made them (1 tiny, 2 giant), mushroom id]. */
  munches: [string, number, number][];
  /** Who a mushroom cap bounced up this tick: [who, mushroom id]. */
  boings: [string, number][];
  /** Whose tiny or giant size wore off this tick. */
  shrunk: string[];
  /**
   * The Island's tsunami, from its siren until the water has drained away: [when the siren
   * sounded, in `at` units, the side it comes from as a yaw]. Everything else about it follows
   * from those: see frontAt and tsunamiStage in tsunami.ts.
   */
  tsunami: [number, number] | null;
  /** Who the tsunami caught this tick. */
  washes: string[];
  /**
   * The Island's kraken, while it's awake: seconds left before it goes back to sleep, then 0
   * while its tentacles sink away. Null with no kraken.
   */
  kraken: number | null;
  /**
   * Its tentacles that are out of the water: [id, x, z, mode, seconds into that mode, slam x,
   * slam z]. (x, z) is where it comes up, just off the shore. See TentacleMode in kraken.ts.
   */
  tentacles: [number, number, number, number, number, number, number][];
  /** Where tentacles slammed onto the sand this tick: [x, z]. Anyone hit is in `hits`, by 'kraken'. */
  slams: [number, number][];
  /**
   * While there's chicken rain: seconds left before the last chickens vanish, then 0 while any
   * eggs are still to pop. Null otherwise. It rains chickens for the first CHICKEN_RAIN of
   * CHICKEN_LASTS (see chickens.ts).
   */
  chickenRain: number | null;
  /** [id, x, y, z, yaw, mode]. Mode 0 is flapping down from the sky, 1 strutting about, 2 flapping off after a bump. */
  chickens: [number, number, number, number, number, number][];
  /**
   * While escaped zoo animals are on the loose (Suburbs and City): seconds left before the
   * zookeepers round them up. Null otherwise. See zoo.ts.
   */
  zoo: number | null;
  /**
   * The zoo animals: [id, x, y, z, yaw, mode]. `id` is the index into ZOO_KINDS (0 the ostrich,
   * 1 the kangaroo, 2 the gorilla). Mode 0 is bursting in, 1 running about, 2 spooked by a shot.
   */
  animals: [number, number, number, number, number, number][];
  /** Who a zoo animal bumped into this tick: [animal id, who]. Any damage is in `hits`, by 'zoo'. */
  bumps: [number, string][];
  /** Zoo animals that were shot this tick, and ran off: [animal id, by]. They can't be hurt. */
  spooks: [number, string][];
  /** Eggs about to pop: [id, x, y, z, seconds until it pops]. */
  eggs: [number, number, number, number, number][];
  /** Eggs that popped this tick: [x, y, z]. Anyone hurt is in `hits`, by 'chicken'. */
  cracks: [number, number, number][];
  /** Chickens that vanished in a puff of feathers this tick: [x, y, z]. */
  puffs: [number, number, number][];
  /** Ghosts that slimed someone this tick: [ghost, who]. Their screen is covered in slime for SLIME_SPLAT. */
  slimes: [string, string][];
  /** Ghosts that dropped a gift this tick. */
  gifts: string[];
  /**
   * Gifts opened this tick: [who opened it, the ghost who dropped it, what was inside (see
   * GiftKind in ghost.ts), x, y, z]. It bursts into confetti there.
   */
  opened: [string, string, number, number, number, number][];
  /** Dances that started this tick: [who, dance]. Everyone near hears a little tune and sees a burst of music notes. */
  dances: [string, number][];
  /** The round's funny awards, once it's `done` (see awards.ts); empty before then. */
  awards: Award[];
  /** Started with one player, so it's about surviving rather than winning. */
  solo: boolean;
  /** The host forced something with a test option (beta only), so this isn't a normal game. */
  test: boolean;
}

/** [shooter, weapon, from x, y, z, to x, y, z] */
export type Shot = [string, number, number, number, number, number, number, number];

export type Action =
  | { vote: number }
  /**
   * `move` is [x, z] across the ground, never longer than 1. `aim` is [yaw, pitch].
   * `view` is the server time, in `at` units, that the player's screen was showing.
   * `aiming` is holding the gun up (L2): slower walking, steadier shots.
   * `sprint` is asking to sprint: the server decides whether they are (see sprint.ts).
   * `crouch` is holding crouch, which slides while sprinting (see slide.ts).
   * `use` is holding Use: the server decides whether there's anything to use (see use.ts).
   */
  | {
    move: [number, number]; aim: [number, number]; fire: boolean; aiming?: boolean; sprint?: boolean; crouch?: boolean; use?: boolean; n: number; view: number;
    /** As a ghost: -1 floats down, 1 floats up. */
    rise?: number;
    /** Driving a vehicle: [right, gas], each -1 to 1 (see driveFrom in vehicles.ts). */
    drive?: [number, number];
  }
  /** As a ghost: drop a gift. */
  | { gift: true }
  /** Jump, or jump off the giant pigeon, or honk in a vehicle. `view` is as above, so you leave it where you saw it. */
  | { press: 'jump'; view?: number }
  /** Start a dance (1 to DANCES.length, see dances.ts), or 0 to stop. */
  | { dance: number }
  /** Reload the gun they're holding, with limited ammo. The server decides whether they can (see ammo.ts). */
  | { reload: true }
  /** Turn into the disguise they carry (see disguise.ts). The server decides whether they can. */
  | { disguise: true }
  | { weapon: number };

/** The way a yaw and pitch point. A yaw of 0 faces +z. */
export function aimDirection(yaw: number, pitch: number): [number, number, number] {
  const flat = Math.cos(pitch);
  return [Math.sin(yaw) * flat, Math.sin(pitch), Math.cos(yaw) * flat];
}

export const hasWeapon = (owned: number, weapon: number) => (owned & (1 << weapon)) !== 0;
/** Whether they've found anything besides the mallet. */
export const hasGun = (owned: number) => (owned & ~(1 << MALLET)) !== 0;
