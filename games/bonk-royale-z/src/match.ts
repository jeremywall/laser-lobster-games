import { DANCE_STOP_MOVE, isDance } from './dances.ts';
import { bitsOf, DISGUISE_AGAIN, DISGUISE_NOTICE, DISGUISE_NUDGE, DISGUISES, isDisguise, propFor } from './disguise.ts';
import type { DisguiseKind, Prop, PropView } from './disguise.ts';
import { buildArena, canSee, floorAt, groundAt, MAP_KINDS, nearestFree, pushOut, rayHit } from './arena.ts';
import type { Arena, MapKind } from './arena.ts';
import { ammoSpec, freshRounds, gunsCarried, GUNS_RANKED, isUsable, nextWeapon, noRounds, SWITCH_AFTER, total } from './ammo.ts';
import type { AmmoMode, AmmoSpec, Rounds } from './ammo.ts';
import { axesOf, withinOf } from './lean.ts';
import type { Up } from './lean.ts';
import {
  BUBBLE_GUN, BUBBLE_RADIUS, BUBBLE_SPEED, bubbleAt, CATCH_AGAIN, CATCH_RADIUS, fallDamage, floatAt, lastsFor, middleOf,
} from './bubble.ts';
import type { Bubble, Caught, Falling } from './bubble.ts';
import {
  ALIEN_GUN, ALIEN_HEIGHT, alienDrop, alienGroups, arrive, BEAM_EVERY, beamDown, LASER_DAMAGE, LASER_LASTS, LASER_SPEED, moveAlien,
  moveUfo, ufoCount, ufoMoment,
} from './invasion.ts';
import type { Alien, Laser, Ufo } from './invasion.ts';
import {
  emerge, moveSquatch, SQUATCH_DAMAGE, SQUATCH_HEIGHT, SQUATCH_RADIUS, SQUATCH_SHOVE, SQUATCH_SHOVE_FADE, SQUATCH_SHOVE_UP,
  squatchMoment,
} from './sasquatch.ts';
import type { Sasquatch } from './sasquatch.ts';
import { arrive as swoopIn, gustAt, isHittable, leave, movePigeon, PIGEON_HEIGHT, PIGEON_RADIUS, pigeonLoot, pigeonMoment } from './pigeon.ts';
import type { Pigeon } from './pigeon.ts';
import {
  aimCannon, cannonDamage, CANNON_BLAST, CANNON_FLIGHT, chestSpot, chestWeapon, CHEST_ARMOR, fireCannon, moveCannonball, moveShip, volleySize,
  pirateMoment, sailIn,
} from './pirates.ts';
import type { Cannonball, Chest, Ship } from './pirates.ts';
import {
  freeze, GNOME_DAMAGE, GNOME_HEIGHT, GNOME_HIT_RADIUS, GNOME_HP, GNOME_LASTS, GNOME_SHOVE, GNOME_SHOVE_UP, gnomeDrop, gnomeMoment, moveGnome,
  spreadOut, wakeGnomes,
} from './gnomes.ts';
import type { Gnome } from './gnomes.ts';
import { ANIMALS, breakOut, moveAnimal, spook, ZOO_LASTS, ZOO_LEAVES, zooMoment } from './zoo.ts';
import type { Animal } from './zoo.ts';
import { carry, frontAt, isCaught, TSUNAMI_DEPTH, TSUNAMI_POP, TSUNAMI_TUMBLE, tsunamiMoment, tsunamiSide, tsunamiStage } from './tsunami.ts';
import type { Tsunami } from './tsunami.ts';
import {
  isSlammed, isUp, KRAKEN_DAMAGE, KRAKEN_LASTS, KRAKEN_RADIUS, KRAKEN_SLAM_RADIUS, KRAKEN_SHOVE, KRAKEN_SHOVE_UP, krakenMoment, moveTentacle, partsOf, retreat,
  wake,
} from './kraken.ts';
import type { Kraken, Tentacle } from './kraken.ts';
import {
  CHICKEN_EVERY, CHICKEN_LASTS, CHICKEN_MOST, chickenMoment, dropChicken, EGG_BLAST, EGG_MOST, eggDamage, isRaining, layEgg,
  moveChicken, scare,
} from './chickens.ts';
import type { Chicken, Egg } from './chickens.ts';
import { DISCO_LASTS, discoHeal, discoStage, stageEnds } from './disco.ts';
import { darkAt, nightMoment } from './nightfall.ts';
import {
  areGone, areUp, EAT_REACH, mushroomMoment, rollSize, SIZE_DEALS, SIZE_LASTS, SIZE_SCALE, SIZE_SPEED, SIZE_TAKES,
  SMALL_REGROW, sproutRing,
} from './mushrooms.ts';
import type { Shroom, Size } from './mushrooms.ts';
import { LOOT_AMMO, LOOT_FROM, LOOT_POP, LOOT_TOSS, LOOT_WAIT, lootInside, lootToUse } from './loot.ts';
import {
  BLAST_SHOVE, circlesOf, clearSpot, crashDamage, DRIVER_SHOVE, HONK_EVERY, insideToUse, isAboard, longOf, newVehicle, onGround, pushFrom, RAM_AGAIN, RAM_CREDIT, RAM_SPEED,
  ramDamage, ramShove, ramUp, RUN_OVER, SEATED, SEATED_EYE, seatIn, stepDrive, STUCK_REACH, STUCK_SECONDS, TIP_BLAST, TIP_SECONDS, touching, VEHICLES, vehiclesToUse, vehiclesTouch,
} from './vehicles.ts';
import type { Vehicle } from './vehicles.ts';
import { canUse, USE_KINDS, usableNear } from './use.ts';
import type { Usable, UseKind } from './use.ts';
import { hitBuildings, packHits } from './cracks.ts';
import type { Hits } from './cracks.ts';
import { isMarkGone, scorchOn, SCORCH_MOST } from './scorch.ts';
import type { Scorch } from './scorch.ts';
import { blastThings, packIds, packSinged, ruin, thingOf } from './smash.ts';
import type { Singed } from './smash.ts';
import { MALLET_SHOVE, MALLET_SHOVE_UP, malletHit } from './mallet.ts';
import { gravityAt, gravityMoment, isLow, LOW_GRAVITY_EASE, LOW_GRAVITY_LASTS, LOW_GRAVITY_NOTICE, LOW_ROCKET_REACH } from './gravity.ts';
import {
  floatGhost, GHOST_DELAY, ghostStart, GIFT_ARMOR, GIFT_COOLDOWN, GIFT_HEAL, GIFT_RUSH, GIFT_SHIELD, giftFor, giftSpot, SLIME_AGAIN, SLIME_COOLDOWN, touches,
} from './ghost.ts';
import { planRide, RIDE_BOARD, RIDE_HEIGHT, RIDE_LEAVES, RIDE_SECONDS, seatAt } from './ride.ts';
import type { Ride, RideView } from './ride.ts';
import { newTally, pickAwards } from './awards.ts';
import type { Award, Tally } from './awards.ts';
import { newSprint, SPRINT_PACE, stepSprint } from './sprint.ts';
import type { Sprint } from './sprint.ts';
import { holdSprint, jumpOut, newSlide, SLIDE_EYE, SLIDE_HEIGHT, slideAfter, stepSlide } from './slide.ts';
import type { Slide } from './slide.ts';
import { CAP_HIT, clamp, EYE, GRAVITY, HEIGHT, isGrounded, JUMP, RADIUS, stepFlight, stepsFor, WALK_SPEED } from './physics.ts';
import type { Body, Cap, Flight } from './physics.ts';
import {
  AIM_WALK, aimDirection, ARMOR_SOAKS, BLAST_RADIUS, BOOST, CHOICES, doneSeconds, hasWeapon, MALLET, MAX_ARMOR, MAX_HP, MAX_SHIELD, PICKUPS,
  ROCKET_SPEED, SPECS, spreadOf, TICK_MS, WEAPONS,
} from './shared.ts';
import { areMates, DOWN_SECONDS, drawTeams, HELP_HP, HELP_SECONDS, isBeside, TEAM_GIFT, teamsStanding } from './teams.ts';
import type { TeamMode } from './teams.ts';
import type { PickupKind, Phase, PlayerView, Shot, State, Zone } from './shared.ts';

// Change these to tune the game. Times are in seconds.
const PICK_SECONDS = 12;
/** Once everyone has voted, wait this long so the last vote shows. */
const PICK_SETTLE = 1.2;
export const GAME_SECONDS = 360;
/** Pickups come back this long after someone takes them. */
const PICKUP_BACK_AFTER = 30;
/** What knocked-out players leave behind lasts this long. */
const DROP_LASTS = 60;
/** How close you must get to grab a pickup. */
const PICKUP_REACH = 1.7;
/** How wide a person is to a shot. A little generous, so hits feel fair. */
const HIT_RADIUS = 0.75;
/** The furthest back in time a shot is checked, to make up for the shooter's delay. */
export const MAX_REWIND = 0.35;
/** Keep still and stop firing if a player's browser goes quiet. */
const INPUT_LASTS = 1;
/** What a knocked-out player leaves is tossed out sideways this fast, and up this fast, then falls. */
const DROP_TOSS = 2;
const DROP_POP = 4;
/** You hop up this fast as you get out of a vehicle, and this fast when it breaks down under you. */
const HOP_OUT = 3;
const HOP_BROKEN = 7;
/** How fast a vehicle spins as the tsunami washes it along. */
const WASH_SPIN = 1.6;

/** The safe zone starts big enough to cover every corner (210 × √2 is about 297). */
export const ZONE_START = 305;
/** [starts shrinking, stops shrinking, radius after, damage a second outside until then] */
export const ZONE_STAGES: [number, number, number, number][] = [
  [60, 105, 158, 0.75],
  [143, 180, 84, 1.5],
  [210, 248, 34, 2.5],
  [270, 315, 0, 5],
];
/** How far from the middle the zone can end up. */
export const ZONE_DRIFT = 74;
const ZONE_FINAL_HURTS = 6.25;
/**
 * With the storm turned off (a beta test option), everything that asks where the zone is gets this:
 * nowhere is outside it, and even what only picks a place in the middle 0.6 of it can pick the corners.
 */
const WHOLE_MAP: Readonly<Zone> = { x: 0, z: 0, r: 430, nx: 0, nz: 0, nr: 430, shrinking: false, wait: 0, hurts: 0 };

const DT = TICK_MS / 1000;

export interface Fighter extends Body, Flight {
  id: string;
  alive: boolean;
  yaw: number;
  pitch: number;
  hp: number;
  shield: number;
  armor: number;
  weapon: number;
  owned: number;
  /** With limited ammo, what's loaded and spare for each weapon in WEAPONS (see ammo.ts). */
  ammo: Rounds[];
  /** When the gun they're holding will be reloaded, or 0 while they aren't reloading. */
  reloadAt: number;
  /** When they last fired. */
  shotAt: number;
  move: [number, number];
  firing: boolean;
  /** Holding the gun up to aim: slower walking, steadier shots. */
  aiming: boolean;
  inputUntil: number;
  /** How far back to check this player's shots, in seconds. */
  rewind: number;
  seen: number;
  jump: boolean;
  nextShot: number;
  kills: number;
  place: number;
  by: string;
  outAt: number;
  /** Where they were on recent ticks, newest last, for checking shots back in time. */
  past: [number, number, number][];
  /** A knock back across the ground that fades away, from a mallet, a sasquatch swipe, a pigeon's gust or a gnome popping. */
  shove: [number, number];
  /** 0 dry, 1 being washed along by the tsunami, 2 tumbling where it dumped them. They can't walk or jump unless dry. */
  washed: 0 | 1 | 2;
  /** When they stop tumbling. */
  tumbleUntil: number;
  /** Knocked out and back as a ghost (see ghost.ts). Ghosts are never `alive`. */
  ghost: boolean;
  /** When they come back as a ghost: Infinity if they won't (bots, solo games, or not out yet). */
  ghostAt: number;
  /** As a ghost: -1 floating down, 1 floating up. */
  rise: number;
  /** As a ghost, when they can next drop a gift, and when they can next slime someone. */
  giftAt: number;
  slimeAt: number;
  /** Ghosts can't slime them again until then. */
  slimeSafe: number;
  /** Still on the giant pigeon's back (see ride.ts), and which seat is theirs. They count as `gliding` too. */
  riding: boolean;
  seat: number;
  /** How far into the ride the pigeon was, on their screen, when they last pressed Jump. */
  leaveFrom: number;
  /** Not landed from the drop yet, so being up in the air doesn't count toward an award. */
  dropping: boolean;
  /** What they did this fight, for the awards at the end (see awards.ts). */
  tally: Tally;
  /** The dance they're doing (1 to DANCES.length, see dances.ts), or 0. */
  dance: number;
  /** Asking to sprint, and their sprint bar (see sprint.ts). */
  wantSprint: boolean;
  sprint: Sprint;
  /** Holding crouch, and their slide (see slide.ts). */
  wantCrouch: boolean;
  slide: Slide;
  /** Whether they were sliding (and so low) on each of the ticks in `past`, newest last. */
  lows: boolean[];
  /** Tiny or giant from a magic mushroom (see mushrooms.ts), or 0, and until when. */
  size: Size;
  sizeUntil: number;
  /** Until when a ghost's gift's sugar rush makes their sprinting free (see ghost.ts). */
  rushUntil: number;
  /** Holding Use, and what they're using and since when (see use.ts). */
  wantUse: boolean;
  using: { kind: UseKind; id: number; since: number } | null;
  /** They finished using something, or were stopped, and must let go before Use does anything more. */
  useSpent: boolean;
  /** In a bubble, or falling out of one (see bubble.ts), or null. */
  caught: Caught | null;
  falling: Falling | null;
  /** No bubble can catch them again until then, and when one last popped round them. */
  bubbleSafe: number;
  burstAt: number;
  /** The disguise they carry (see disguise.ts), and when they can next use it. */
  disguise: DisguiseKind | null;
  disguiseAt: number;
  /** What they are right now, while they're hiding as it. */
  hiding: Prop | null;
  /** What they were on each of the ticks in `past`, newest last: null for themselves. */
  forms: (Prop | null)[];
  /** Which team they're on (see teams.ts), or -1 without teams. */
  team: number;
  /** Knocked down, and waiting for a teammate: not `alive`, but not out yet either. */
  down: boolean;
  /** When they're out if nobody helps, what knocked them down (`by` says who), who's helping and for how long so far. */
  downUntil: number;
  downWeapon: number;
  helper: string;
  helped: number;
  /** The vehicle they're driving (its place in the map's list, see vehicles.ts), or -1; and what they're asking it to do: [right, gas]. */
  driving: number;
  drive: [number, number];
  /** The one they're a passenger in, or -1. */
  passenger: number;
}

export interface Rocket { id: number; owner: string; x: number; y: number; z: number; vx: number; vy: number; vz: number; until: number }
/** Something left lying about. It falls (slowly in low gravity) until it lands, then stays put. */
export interface Drop {
  id: number; kind: PickupKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; until: number;
  /** Being washed along by the tsunami. */
  washed?: boolean;
  /** A ghost's gift: the ghost who dropped it. It falls through roofs and tree tops to the ground. */
  from?: string;
  /** What's in a gun a knocked-out player left. Any other gun comes with its usual ammo. */
  rounds?: Rounds;
  /** Nobody can pick it up until then, while it's popping out of a loot box. */
  takeAfter?: number;
}

const round = (n: number) => Math.round(n * 100) / 100;
/** For which way something leans, where a hundredth would show. */
const finely = (n: number) => Math.round(n * 1e4) / 1e4;

/** A forced UFO, sasquatch, pigeon, pirate ship, gnome uprising, tsunami, kraken, chicken rain, disco storm, low gravity, zoo breakout, nightfall or mushroom ring (a beta test option) turns up this many seconds into the fight. */
export const TEST_SOON = 10;

/** The host's test options (beta only). Anything left out plays normally. */
export interface TestPicks {
  /** Skip the vote and use this map. */
  map?: MapKind;
  /** No storm and no time limit: it goes on until every real person is out. */
  stormOff?: boolean;
  /** 0 for no UFOs, or how many come, TEST_SOON seconds in. */
  ufos?: number;
  /** Whether a Forest game has a sasquatch. If it does, it comes out TEST_SOON seconds in. */
  sasquatch?: boolean;
  /** Whether a City game has a giant pigeon. If it does, it swoops in TEST_SOON seconds in. */
  pigeon?: boolean;
  /** Whether an Island game has a pirate ship. If it does, it sails in TEST_SOON seconds in. */
  pirates?: boolean;
  /** Whether a Suburbs game has a gnome uprising. If it does, it starts TEST_SOON seconds in. */
  gnomes?: boolean;
  /** Whether an Island game has a tsunami. If it does, the siren sounds TEST_SOON seconds in. */
  tsunami?: boolean;
  /** Whether an Island game has a kraken. If it does, it wakes TEST_SOON seconds in. */
  kraken?: boolean;
  /** Whether the game has chicken rain. If it does, it starts TEST_SOON seconds in. */
  chickens?: boolean;
  /** Whether the game has a disco storm. If it does, it starts TEST_SOON seconds in and lasts to the end of that zone stage, or DISCO_LASTS with the storm off. */
  disco?: boolean;
  /** Whether the game has low gravity. If it does, it starts TEST_SOON seconds in. */
  gravity?: boolean;
  /** Whether a Suburbs or City game has escaped zoo animals. If it does, they burst in TEST_SOON seconds in. */
  zoo?: boolean;
  /** Whether a Forest game has nightfall. If it does, dusk starts TEST_SOON seconds in. */
  night?: boolean;
  /** Whether a Forest game has a magic mushroom ring. If it does, it sprouts TEST_SOON seconds in. */
  mushrooms?: boolean;
}

/** Reads the test options the server passed on. Anything it doesn't know plays normally. */
export function testPicks(options: Readonly<Record<string, string>>): TestPicks {
  const picks: TestPicks = {};
  const map = options.map;
  if (map && (MAP_KINDS as string[]).includes(map)) picks.map = map as MapKind;
  if (options.storm === 'off') picks.stormOff = true;
  if (options.ufos === 'never') picks.ufos = 0;
  else if (['1', '2', '3'].includes(options.ufos ?? '')) picks.ufos = Number(options.ufos);
  if (options.sasquatch === 'never') picks.sasquatch = false;
  else if (options.sasquatch === 'always') picks.sasquatch = true;
  if (options.pigeon === 'never') picks.pigeon = false;
  else if (options.pigeon === 'always') picks.pigeon = true;
  if (options.pirates === 'never') picks.pirates = false;
  else if (options.pirates === 'always') picks.pirates = true;
  if (options.gnomes === 'never') picks.gnomes = false;
  else if (options.gnomes === 'always') picks.gnomes = true;
  if (options.tsunami === 'never') picks.tsunami = false;
  else if (options.tsunami === 'always') picks.tsunami = true;
  if (options.kraken === 'never') picks.kraken = false;
  else if (options.kraken === 'always') picks.kraken = true;
  if (options.chickens === 'never') picks.chickens = false;
  else if (options.chickens === 'always') picks.chickens = true;
  if (options.disco === 'never') picks.disco = false;
  else if (options.disco === 'always') picks.disco = true;
  if (options.gravity === 'never') picks.gravity = false;
  else if (options.gravity === 'always') picks.gravity = true;
  if (options.zoo === 'never') picks.zoo = false;
  else if (options.zoo === 'always') picks.zoo = true;
  if (options.night === 'never') picks.night = false;
  else if (options.night === 'always') picks.night = true;
  if (options.mushrooms === 'never') picks.mushrooms = false;
  else if (options.mushrooms === 'always') picks.mushrooms = true;
  return picks;
}

export class Match {
  phase: Phase = 'pick';
  players: Fighter[];
  arena: Arena | null = null;
  votes = new Map<string, number>();
  /** When each pickup spot fills again. Anything up to now means it's there. */
  pickupBackAt: number[] = [];
  drops: Drop[] = [];
  /** The line the giant pigeon flies everyone in along (see ride.ts), once there's a map. */
  ride: Ride | null = null;
  /** When it set off. */
  private rideFrom = 0;
  /** Which of the map's loot boxes have been opened (see loot.ts). */
  lootOpened: number[] = [];
  rockets: Rocket[] = [];
  /** Bubbles in the air (see bubble.ts). */
  bubbles: Bubble[] = [];
  /** The vehicles that still go (see vehicles.ts), and which ones have broken down. */
  vehicles: Vehicle[] = [];
  broken: number[] = [];
  /** The surprise UFOs, while they're here, and the aliens and laser bolts they brought. */
  ufos: Ufo[] = [];
  aliens: Alien[] = [];
  lasers: Laser[] = [];
  /** Seconds into the fight that the UFOs turn up: Infinity in games without them. Tests can set it. */
  ufoAt = Infinity;
  /** How many UFOs come. Tests can set it. */
  ufoCount = 1;
  /** The Forest's sasquatch, once it's out. */
  squatch: Sasquatch | null = null;
  /** Seconds into the fight that it comes out: Infinity in games without one. Tests can set it. */
  squatchAt = Infinity;
  /** The City's giant pigeon, from when it swoops in until it has flown off. */
  pigeon: Pigeon | null = null;
  /** Seconds into the fight that it swoops in: Infinity in games without one. Tests can set it. */
  pigeonAt = Infinity;
  /** The Island's pirate ship, from when it sails in until it has sailed off, and its cannonballs in the air. */
  ship: Ship | null = null;
  cannonballs: Cannonball[] = [];
  /** The treasure chest it left on the beach, until someone grabs it. */
  chest: Chest | null = null;
  /** Seconds into the fight that it sails in: Infinity in games without one. Tests can set it. */
  pirateAt = Infinity;
  /** The Suburbs' garden gnomes that came alive, until each pops. Frozen ones stay for the rest of the game. */
  gnomes: Gnome[] = [];
  /** Which of the map's gnome spots they came from, so browsers stop drawing those ornaments. */
  gnomeSpots: number[] = [];
  /** Seconds into the fight that they come alive: Infinity in games without an uprising. Tests can set it. */
  gnomeAt = Infinity;
  /** The Island's tsunami, from the siren until the water has drained away. */
  tsunami: Tsunami | null = null;
  /** Seconds into the fight that its siren sounds: Infinity in games without one. Tests can set it. */
  tsunamiAt = Infinity;
  /** Whether the chest is being washed along by it. */
  private chestWashed = false;
  /** The Island's kraken, from when it wakes until its last tentacle is back under the water. */
  kraken: Kraken | null = null;
  /** Seconds into the fight that it wakes: Infinity in games without one. Tests can set it. */
  krakenAt = Infinity;
  /** The chickens from the chicken rain, and the eggs they've laid, until they vanish or pop. */
  chickens: Chicken[] = [];
  eggs: Egg[] = [];
  /** Seconds into the fight that it starts raining chickens: Infinity in games without it. Tests can set it. */
  chickenAt = Infinity;
  /** Seconds into the fight that it started, from then until the last chicken and egg are gone. */
  private chickenSince: number | null = null;
  /** Seconds into the fight that the next chicken comes down. */
  private nextChicken = 0;
  /** Seconds into the fight that the disco storm starts and ends: Infinity in games without one. Tests can set them. */
  discoAt = Infinity;
  discoEnds = Infinity;
  /** Seconds into the fight that low gravity starts: Infinity in games without it. Tests can set it. */
  lowGravityAt = Infinity;
  /** The escaped zoo animals, while they're on the loose. */
  animals: Animal[] = [];
  /** Seconds into the fight that they burst in: Infinity in games without them. Tests can set it. */
  zooAt = Infinity;
  /** Seconds into the fight that they burst in, once they have. */
  private zooSince: number | null = null;
  /** Seconds into the fight that dusk starts in the Forest: Infinity in games without nightfall. Tests can set it. */
  nightAt = Infinity;
  /** The Forest's magic mushroom ring, from when it sprouts until it has shrunk away. */
  shrooms: Shroom[] = [];
  /** Seconds into the fight that it sprouts: Infinity in games without one. Tests can set it. */
  mushroomAt = Infinity;
  /** Seconds into the fight that it sprouted, until it's gone. */
  mushroomSince: number | null = null;
  /** Players who don't come back as ghosts when they're knocked out: the bots. */
  readonly noGhosts = new Set<string>();
  /** The bots, who lose ties for awards to people. */
  readonly bots = new Set<string>();
  /** The teams the host picked (see teams.ts), and whether there are any: not if they didn't work with who's here. */
  readonly teamMode: TeamMode;
  readonly teamed: boolean;
  /** Who was knocked down this tick, and who was helped up. */
  private downs: [string, string, number][] = [];
  private ups: [string, string][] = [];
  /** The round's funny awards, picked when the fight ends. */
  awards: Award[] = [];
  now = 0;
  /** When this tick was due, in ms since the round began. Set by the server; tests leave it at 0. */
  madeAt = 0;
  finished = false;
  readonly solo: boolean;
  /** Seconds into the play phase. */
  playTime = 0;
  /** Where the zone ends up. */
  zoneEnd = { x: 0, z: 0 };
  private shots: Shot[] = [];
  private hits = new Map<string, [string, string, number]>();
  /** Who swung their mallet this tick, and everything they bonked: [by, on, x, y, z]. */
  private swings: string[] = [];
  private bonks: [string, string, number, number, number][] = [];
  private booms: [number, number, number, string][] = [];
  /** The burnt marks rockets have left this match, oldest first (see scorch.ts). Only for looks: nothing here asks about them. */
  private scorches: Scorch[] = [];
  /** What rockets have destroyed this match, and the trees they've left leaning (see smash.ts), and both as states send them. */
  private smashed: number[] = [];
  private singed: Singed[] = [];
  private ruins = { smashed: '', singed: '' };
  /** Where rockets have hit each building this match (see cracks.ts), and the same as states send it. Only for looks too: nothing here asks about it. */
  private hitBuildings: Hits = new Map();
  private cracked = '';
  private outs: [string, string, number][] = [];
  /** Who a bubble caught this tick, and the bubbles that popped. */
  private catches: [string, string][] = [];
  private bursts: [number, number, number, number][] = [];
  /** Who turned into something this tick, or back; and those since the last tick, which go out with the next one. */
  private changes: State['changes'] = [];
  private changed: State['changes'] = [];
  private pops: [string, number, number, number][] = [];
  /** Who was launched by a vehicle this tick, hard crashes, breakdowns, and honks; and honks since the last tick, which go out with the next one. */
  private rams: State['rams'] = [];
  private crashes: State['crashes'] = [];
  private breakdowns: State['breakdowns'] = [];
  private honks: number[] = [];
  private swipes: string[] = [];
  private bounces: [string, number][] = [];
  private shrugs: [string, number, number, number][] = [];
  private gusts: string[] = [];
  private confetti: [string, number, number, number][] = [];
  private bumps: [number, string][] = [];
  private spooks: [number, string][] = [];
  /** Who the tsunami caught this tick. */
  private washes: string[] = [];
  /** Where the kraken's tentacles slammed onto the sand this tick. */
  private slams: [number, number][] = [];
  /** Who ate a small mushroom this tick, what it did to them, and which one it was; whose cap bounced them; and whose size went back to normal. */
  private munches: [string, number, number][] = [];
  private boings: [string, number][] = [];
  private shrunk: string[] = [];
  /** Eggs that popped this tick, and chickens that vanished in a puff of feathers. */
  private cracks: [number, number, number][] = [];
  private puffs: [number, number, number][] = [];
  private flapped = false;
  /** Who ghosts slimed this tick ([ghost, who]), and the ghosts who dropped a gift. */
  private slimes: [string, string][] = [];
  private gifts: string[] = [];
  /** Gifts dropped since the last tick, which go out with the next one. */
  private gifted: string[] = [];
  /** Gifts opened this tick: [who, the ghost who dropped it, what was inside, x, y, z]. */
  private opened: [string, string, number, number, number, number][] = [];
  /** Dances started since the last tick, which go out with the next one. */
  private danced: [string, number][] = [];
  private dances: [string, number][] = [];
  /** Where the chest goes ashore once the ship reaches its circle, and who opened it this tick. */
  private chestDue: Chest | null = null;
  private looted: [string, number] | null = null;
  /** Loot boxes opened this tick. */
  private unboxed: [string, number][] = [];
  private phaseEnds = PICK_SECONDS;
  private allVotedAt = Infinity;
  private random: () => number;
  private nextId = 1;
  /** The host's test options, if any (beta only). */
  readonly test: TestPicks;
  /** Whether the host turned the storm and the time limit off (beta only). */
  readonly stormOff: boolean;
  /** Whether guns run out and need reloading: the host's Ammo option (see ammo.ts). */
  readonly limited: boolean;

  constructor(ids: string[], random: () => number = Math.random, test: TestPicks = {}, ammo: AmmoMode = 'limited', teams: TeamMode = 'none', bots: readonly string[] = []) {
    this.random = random;
    this.test = test;
    this.stormOff = test.stormOff === true;
    this.limited = ammo === 'limited';
    this.solo = ids.length === 1;
    for (const id of bots) this.bots.add(id);
    this.teamMode = teams;
    const drawn = drawTeams(teams, ids, this.bots, random);
    this.teamed = drawn !== null;
    this.players = ids.map((id, seat): Fighter => ({
      id, alive: true, x: 0, y: RIDE_HEIGHT, z: 0, vy: 0, yaw: 0, pitch: 0,
      hp: MAX_HP, shield: 0, armor: 0, weapon: MALLET, owned: 1 << MALLET, ammo: noRounds(), reloadAt: 0, shotAt: -Infinity, move: [0, 0], firing: false, aiming: false, inputUntil: 0,
      rewind: 0, seen: 0, jump: false, nextShot: 0, gliding: true, rising: false, padReady: 0, kills: 0, place: 0, by: '', outAt: 0, past: [], shove: [0, 0],
      washed: 0, tumbleUntil: 0, ghost: false, ghostAt: Infinity, rise: 0, giftAt: 0, slimeAt: 0, slimeSafe: 0, tally: newTally(), dance: 0,
      wantSprint: false, sprint: newSprint(), wantCrouch: false, slide: newSlide(), lows: [], size: 0, sizeUntil: 0, rushUntil: 0,
      wantUse: false, using: null, useSpent: false, riding: false, seat, leaveFrom: 0, dropping: true,
      caught: null, falling: null, bubbleSafe: 0, burstAt: -Infinity, disguise: null, disguiseAt: 0, hiding: null, forms: [],
      team: drawn?.get(id) ?? -1, down: false, downUntil: 0, downWeapon: -1, helper: '', helped: 0, driving: -1, drive: [0, 0], passenger: -1,
    }));
    // A forced map skips the vote.
    if (test.map) this.useMap(test.map, Math.floor(this.random() * 1e9));
  }

  // --- What players can do ---

  vote(id: string, choice: number): void {
    if (this.phase !== 'pick' || !this.find(id) || !Number.isInteger(choice) || choice < 0 || choice >= CHOICES.length) return;
    this.votes.set(id, choice);
    if (this.players.every((p) => this.votes.has(p.id)) && this.allVotedAt === Infinity) this.allVotedAt = this.now;
  }

  input(
    id: string, move: [number, number], aim: [number, number], fire: boolean, n: number, view: number, aiming = false, rise = 0, sprint = false,
    crouch = false, use = false, drive: [number, number] = [0, 0],
  ): void {
    const p = this.find(id);
    if (!p) return;
    p.seen = n;
    const shrink = Math.max(1, Math.hypot(move[0], move[1]));
    p.move = [move[0] / shrink, move[1] / shrink];
    p.yaw = Math.atan2(Math.sin(aim[0]), Math.cos(aim[0]));
    p.pitch = clamp(aim[1], -1.45, 1.45);
    p.firing = fire;
    p.aiming = aiming;
    p.wantSprint = sprint;
    p.wantCrouch = crouch;
    p.wantUse = use;
    p.drive = [clamp(drive[0], -1, 1), clamp(drive[1], -1, 1)];
    // Both hands on the wheel.
    if (p.driving >= 0) p.firing = p.aiming = false;
    if (isAboard(p)) p.wantSprint = p.wantCrouch = false;
    p.rise = Number.isFinite(rise) ? clamp(rise, -1, 1) : 0;
    p.inputUntil = this.now + INPUT_LASTS;
    p.rewind = Number.isFinite(view) ? clamp((this.madeAt - view) / 1000, 0, MAX_REWIND) : 0;
  }

  /**
   * Jumps, or jumps off the giant pigeon. `view` is the server time, in `at` units, that their
   * screen was showing: they leave the pigeon where they saw it (see `ride`).
   */
  jump(id: string, view = NaN): void {
    const p = this.find(id);
    if (!p?.alive || !this.arena) return;
    p.jump = true;
    p.leaveFrom = this.rideTime() - (Number.isFinite(view) ? clamp((this.madeAt - view) / 1000, 0, MAX_REWIND) : 0);
  }

  /** Seconds since the giant pigeon set off. */
  rideTime(): number {
    return this.now - this.rideFrom;
  }

  /** A ghost drops a gift below it. One every GIFT_COOLDOWN. */
  gift(id: string): void {
    const p = this.find(id);
    if (!p?.ghost || this.phase !== 'play' || this.now < p.giftAt - 1e-6) return;
    p.giftAt = this.now + GIFT_COOLDOWN;
    this.gifted.push(id);
    p.tally.gifts++;
    // It falls through any roof or tree top to the ground below, or to the nearest open spot on
    // dry land if that's inside a building or out at sea, so someone can always reach it.
    const spot = giftSpot(this.arena!, p.x, p.z);
    this.drops.push({
      id: this.nextId++, kind: 'gift', x: spot.x, y: Math.max(p.y, groundAt(this.arena!, spot.x, spot.z)), z: spot.z, vx: 0, vy: 0, vz: 0,
      until: this.now + DROP_LASTS, from: id,
    });
  }

  /**
   * Starts a dance (see dances.ts), or stops one with 0. Only while in the fight or on the
   * end-of-round screen, standing in it: not floating down, washed along, or out.
   */
  dance(id: string, dance: number): void {
    const p = this.find(id);
    if (!p) return;
    if (dance === 0) {
      p.dance = 0;
      return;
    }
    if (!isDance(dance) || !p.alive || p.gliding || p.washed !== 0 || p.slide.on || p.caught || isAboard(p) || (this.phase !== 'play' && this.phase !== 'done')) return;
    this.unhide(p);
    p.dance = dance;
    // Dancing puts the gun away, so it stops a reload.
    p.reloadAt = 0;
    // Let go of the trigger and the stick: a walk sent just before the dance shouldn't stop it.
    p.firing = false;
    p.move = [0, 0];
    this.danced.push([id, dance]);
  }

  /** Turns into the disguise they carry, if they're standing still on something with nothing going on (see disguise.ts). */
  hide(id: string): void {
    const p = this.find(id);
    if (!p || !this.canHide(p)) return;
    p.hiding = propFor(this.arena!, this.nextId++, p.disguise!, p);
    this.changed.push([p.hiding.id, round(p.x), round(p.y), round(p.z), 1]);
    p.dance = 0;
    this.stopUsing(p);
    // Let go of the trigger and the stick: a walk sent just before shouldn't end it.
    p.firing = p.aiming = p.jump = false;
    p.move = [0, 0];
  }

  /** Whether they could turn into their disguise right now. */
  canHide(p: Fighter): boolean {
    return p.disguise !== null && !p.hiding && this.now >= p.disguiseAt - 1e-6 && p.alive && (this.phase === 'ready' || this.phase === 'play')
      && !isAboard(p) && !p.riding && !p.gliding && !p.rising && p.washed === 0 && !p.caught && !p.falling && !p.slide.on && p.shove[0] === 0 && p.shove[1] === 0
      && isGrounded(this.arena!, p, true);
  }

  /** Turns back into themselves, with a puff. */
  private unhide(p: Fighter): void {
    if (!p.hiding) return;
    this.changes.push([p.hiding.id, round(p.x), round(p.y), round(p.z), 0]);
    p.hiding = null;
    p.disguiseAt = this.now + DISGUISE_AGAIN;
  }

  /** Whether someone in disguise is doing something that ends it: moving, jumping, shooting, swinging or using something. */
  private isStirring(p: Fighter): boolean {
    if (p.jump || p.washed !== 0) return true;
    if (p.inputUntil <= this.now) return false;
    return Math.hypot(p.move[0], p.move[1]) > DANCE_STOP_MOVE || (p.firing && this.phase === 'play')
      || (p.wantUse && !p.useSpent && canUse(p) && usableNear(p, this.usables(p)) !== null);
  }

  /** Everyone that a creature here would notice: not anyone in disguise, unless it's right next to them. */
  private noticedFrom(at: { x: number; z: number }): Fighter[] {
    return this.players.filter((p) => !p.hiding || Math.hypot(p.x - at.x, p.z - at.z) < DISGUISE_NOTICE);
  }

  pickWeapon(id: string, weapon: number): void {
    const p = this.find(id);
    if (!p || !Number.isInteger(weapon) || !hasWeapon(p.owned, weapon)) return;
    // A gun with nothing left in it stays put away.
    if (this.limited && !isUsable(p.owned, p.ammo, weapon)) return;
    this.hold(p, weapon);
  }

  /** Swaps to a weapon. Swapping away from a gun stops it being reloaded. */
  private hold(p: Fighter, weapon: number): void {
    if (p.weapon !== weapon) p.reloadAt = 0;
    p.weapon = weapon;
  }

  /** Starts reloading the gun they're holding, if it isn't full and there's spare ammo for it. */
  reload(id: string): void {
    const p = this.find(id);
    const spec = p && this.specOf(p);
    if (!spec || !p.alive || p.dance || p.caught || p.driving >= 0 || p.reloadAt > 0 || this.phase !== 'play') return;
    const [loaded, spare] = p.ammo[p.weapon]!;
    if (loaded < spec.clip && spare > 0) p.reloadAt = this.now + spec.reload;
  }

  /** How the weapon they're holding uses ammo, or undefined if it never runs out. */
  private specOf(p: Fighter): AmmoSpec | undefined {
    return this.limited ? ammoSpec(p.weapon) : undefined;
  }

  leave(id: string): void {
    const p = this.find(id);
    if (p) this.dismount(p);
    this.players = this.players.filter((p) => p.id !== id);
    this.votes.delete(id);
  }

  winnerIds(): string[] {
    const alive = this.players.filter((p) => p.alive);
    if (this.solo) return alive.map((p) => p.id);
    if (this.teamed) {
      const best = this.phase === 'done' ? null : this.bestTeams();
      return this.players.filter((p) => (best ? best.includes(p.team) : p.place === 1)).map((p) => p.id);
    }
    if (alive.length === 0) {
      // Knocked out together on the very last tick: they share it.
      const last = Math.max(...this.players.map((p) => p.outAt));
      return this.players.filter((p) => p.outAt === last).map((p) => p.id);
    }
    const toughness = (p: Fighter) => p.hp + p.shield + p.armor;
    const best = Math.max(...alive.map(toughness));
    return alive.filter((p) => toughness(p) === best).map((p) => p.id);
  }

  /**
   * The winning team, or teams if they're level: the last one standing, or whichever has the most
   * health, shield and armor between them if time ran out. If they all went out at once, the last to go.
   */
  private bestTeams(): number[] {
    const standing = [...teamsStanding(this.players)];
    const score = standing.length > 0 ? (team: number) => this.teamToughness(team)
      : (team: number) => Math.max(...this.players.filter((p) => p.team === team).map((p) => p.outAt));
    const teams = standing.length > 0 ? standing : [...new Set(this.players.map((p) => p.team))];
    const best = Math.max(...teams.map(score));
    return teams.filter((team) => score(team) >= best - 1e-6);
  }

  /** The health, shield and armor of everyone on a team who's standing, all told. */
  private teamToughness(team: number): number {
    return this.players.filter((p) => p.alive && p.team === team).reduce((sum, p) => sum + p.hp + p.shield + p.armor, 0);
  }

  /** Whether `by` is on the same team as someone. Teammates can't do anything to each other. */
  private isMate(by: string, p: Fighter): boolean {
    if (!this.teamed) return false;
    const other = this.find(by);
    return !!other && areMates(other, p);
  }

  /** Whether nothing someone does hurts someone else: a teammate, or whoever's sharing their vehicle. */
  private isSafe(p: Fighter, other: Fighter): boolean {
    if (areMates(p, other)) return true;
    const ride = this.vehicleOf(p);
    return !!ride && ride === this.vehicleOf(other);
  }

  private isSafeFrom(by: string, p: Fighter): boolean {
    const other = this.find(by);
    return !!other && this.isSafe(other, p);
  }

  private find(id: string): Fighter | undefined {
    return this.players.find((p) => p.id === id);
  }

  // --- Every tick ---

  tick(): void {
    this.now += DT;
    this.shots = [];
    this.hits.clear();
    this.swings = [];
    this.bonks = [];
    this.booms = [];
    this.outs = [];
    this.downs = [];
    this.ups = [];
    this.catches = [];
    this.bursts = [];
    this.changes = this.changed;
    this.changed = [];
    this.pops = [];
    this.rams = [];
    this.crashes = [];
    this.breakdowns = [];
    this.honks = [];
    this.swipes = [];
    this.bounces = [];
    this.shrugs = [];
    this.gusts = [];
    this.confetti = [];
    this.bumps = [];
    this.spooks = [];
    this.washes = [];
    this.slams = [];
    this.munches = [];
    this.boings = [];
    this.shrunk = [];
    this.cracks = [];
    this.puffs = [];
    this.flapped = false;
    this.looted = null;
    this.unboxed = [];
    this.slimes = [];
    this.gifts = this.gifted;
    this.gifted = [];
    this.opened = [];
    this.dances = this.danced;
    this.danced = [];

    if (this.phase === 'pick') {
      if (this.now >= this.phaseEnds - 1e-6 || this.now >= this.allVotedAt + PICK_SETTLE) this.start();
      return;
    }
    if (this.phase === 'play') this.playTime += DT;
    this.moveVehicles();
    for (const p of this.players) this.moveFighter(p);
    if (this.phase === 'ready') {
      // Nobody can be hurt until the ride's over, but whoever has landed can start looking for gear.
      this.moveDrops();
      for (const p of this.players) this.useThings(p);
      this.grabPickups();
    }
    if (this.phase === 'play') {
      this.haunt();
      this.invade();
      this.prowl();
      this.roost();
      this.sail();
      this.uprising();
      this.flood();
      this.lurk();
      this.rain();
      this.stampede();
      this.sprout();
      for (const p of this.players) {
        this.shoot(p);
        this.loadUp(p);
      }
      this.moveRockets();
      this.moveBubbles();
      this.moveDrops();
      this.moveLasers();
      this.hurtOutsideZone();
      this.helpUp();
      for (const p of this.players) this.useThings(p);
      this.grabPickups();
      this.drops = this.drops.filter((d) => d.until > this.now);
    }

    // With teams, it's how many teams have anyone standing.
    const alive = this.teamed ? teamsStanding(this.players).size : this.players.filter((p) => p.alive).length;
    // With the storm off it goes on while any real person is in it, however long that is.
    const endless = this.stormOff && this.phase === 'play';
    const over = endless ? !this.players.some((p) => (p.alive || p.down) && !this.bots.has(p.id))
      : this.phase === 'play' && (this.solo ? alive === 0 : alive <= 1);
    if (!over && (endless || this.now < this.phaseEnds - 1e-6)) return;
    if (this.phase === 'ready') {
      // The ride's over: anyone still on is dropped off, and the fight's on.
      for (const p of this.players) if (p.riding) this.letGo(p, RIDE_SECONDS);
      this.phase = 'play';
      this.phaseEnds = this.now + GAME_SECONDS;
    } else if (this.phase === 'play') {
      this.phase = 'done';
      this.placeSurvivors();
      // Nobody's hiding from anyone now.
      for (const p of this.players) this.unhide(p);
      for (const p of this.players) if (p.alive) p.tally.lasted = this.playTime;
      this.awards = pickAwards(this.players.map((p) => ({
        id: p.id, bot: this.bots.has(p.id), kills: p.kills, alive: p.alive, by: p.by, tally: p.tally,
      })), this.playTime, this.solo);
      // Longer with awards to show, 1.5 s for each.
      this.phaseEnds = this.now + doneSeconds(this.awards.length);
    } else if (this.phase === 'done') {
      this.finished = true;
    }
  }

  /** Counts the votes, builds the map, and sets everyone off on the giant pigeon. */
  private start(): void {
    const counts = CHOICES.map((_, i) => [...this.votes.values()].filter((v) => v === i).length);
    const most = Math.max(...counts);
    const top = counts.flatMap((count, i) => (count === most ? [i] : []));
    const picked = CHOICES[top[Math.floor(this.random() * top.length)]!]!;
    const kind: MapKind = picked === 'random' ? MAP_KINDS[Math.floor(this.random() * MAP_KINDS.length)]! : picked;
    this.useMap(kind, Math.floor(this.random() * 1e9));
  }

  /** Tests call this to skip the vote. */
  useMap(kind: MapKind, seed: number): void {
    const arena = buildArena(kind, seed, this.limited);
    this.arena = arena;
    this.pickupBackAt = arena.pickups.map(() => 0);
    this.vehicles = arena.vehicles.map((spot, id) => newVehicle(id, spot));
    // The zone closes in somewhere near the middle, but not always the very middle.
    const angle = this.random() * Math.PI * 2;
    const far = this.random() * ZONE_DRIFT;
    this.zoneEnd = { x: Math.sin(angle) * far, z: Math.cos(angle) * far };
    const heading = this.random() * Math.PI * 2;
    // Only some games have an invasion, of one, two or three UFOs.
    this.ufoAt = ufoMoment(this.random);
    this.ufoCount = this.ufoAt === Infinity ? 1 : ufoCount(this.random);
    // And only some Forest games have a sasquatch.
    this.squatchAt = squatchMoment(kind, this.random);
    // And only some City games have a giant pigeon.
    this.pigeonAt = pigeonMoment(kind, this.random);
    // And only some Island games have a pirate ship.
    this.pirateAt = pirateMoment(kind, this.random);
    // And some games, on any map, have a disco storm for one zone stage.
    [this.discoAt, this.discoEnds] = discoStage(ZONE_STAGES, this.random) ?? [Infinity, Infinity];
    // And some games, on any map, have low gravity for a while.
    this.lowGravityAt = gravityMoment(this.random);
    // And only some Suburbs games have a gnome uprising.
    this.gnomeAt = gnomeMoment(kind, this.random);
    // And only some Island games have a tsunami.
    this.tsunamiAt = tsunamiMoment(kind, this.random);
    // And only some Island games have a kraken.
    this.krakenAt = krakenMoment(kind, this.random);
    // And some games, on any map, have chicken rain.
    this.chickenAt = chickenMoment(this.random);
    // And only some Suburbs and City games have escaped zoo animals. Rolled last, so adding it
    // didn't change the other surprises' rolls.
    this.zooAt = zooMoment(kind, this.random);
    // And only some Forest games have nightfall. Rolled after the zoo, so adding it didn't change the rest.
    this.nightAt = nightMoment(kind, this.random);
    // And only some Forest games have a magic mushroom ring. Rolled last, so adding it didn't change the rest.
    this.mushroomAt = mushroomMoment(kind, this.random);
    // Everyone's on the giant pigeon, setting off. Rolled last too.
    this.ride = planRide(heading, this.random());
    this.rideFrom = this.now;
    for (const p of this.players) {
      Object.assign(p, seatAt(this.ride, 0, p.seat), {
        vy: 0, riding: true, dropping: true, gliding: true, rising: false, padReady: 0, jump: false, past: [], sprint: newSprint(), slide: newSlide(),
      });
    }
    // Test options (beta only) can force them, soon, or keep them away.
    const { ufos, sasquatch, pigeon, pirates, gnomes, tsunami, kraken, chickens, disco, gravity, zoo, night, mushrooms } = this.test;
    if (ufos !== undefined) {
      this.ufoAt = ufos > 0 ? TEST_SOON : Infinity;
      this.ufoCount = Math.max(1, ufos);
    }
    if (sasquatch !== undefined) this.squatchAt = sasquatch && kind === 'forest' ? TEST_SOON : Infinity;
    if (pigeon !== undefined) this.pigeonAt = pigeon && kind === 'city' ? TEST_SOON : Infinity;
    if (pirates !== undefined) this.pirateAt = pirates && kind === 'island' ? TEST_SOON : Infinity;
    if (gnomes !== undefined) this.gnomeAt = gnomes && kind === 'suburbs' ? TEST_SOON : Infinity;
    if (tsunami !== undefined) this.tsunamiAt = tsunami && kind === 'island' ? TEST_SOON : Infinity;
    if (kraken !== undefined) this.krakenAt = kraken && kind === 'island' ? TEST_SOON : Infinity;
    if (chickens !== undefined) this.chickenAt = chickens ? TEST_SOON : Infinity;
    if (disco !== undefined) [this.discoAt, this.discoEnds] = disco ? [TEST_SOON, this.stormOff ? TEST_SOON + DISCO_LASTS : stageEnds(ZONE_STAGES, TEST_SOON)] : [Infinity, Infinity];
    if (gravity !== undefined) this.lowGravityAt = gravity ? TEST_SOON : Infinity;
    if (zoo !== undefined) this.zooAt = zoo && (kind === 'suburbs' || kind === 'city') ? TEST_SOON : Infinity;
    if (night !== undefined) this.nightAt = night && kind === 'forest' ? TEST_SOON : Infinity;
    if (mushrooms !== undefined) this.mushroomAt = mushrooms && kind === 'forest' ? TEST_SOON : Infinity;
    this.phase = 'ready';
    this.phaseEnds = this.now + RIDE_SECONDS;
  }

  /** Gravity right now, as a share of normal: below 1 only while low gravity is on (see gravity.ts). */
  gravity(): number {
    return this.phase === 'play' ? gravityAt(this.playTime - this.lowGravityAt) : 1;
  }

  /**
   * How dark it is, from 0 (day) to 1 (night): only in Forest games with nightfall, from dusk on.
   * Once night falls it stays for the rest of the game, through the end screen too.
   */
  darkness(): number {
    return this.phase === 'pick' || this.phase === 'ready' ? 0 : darkAt(this.playTime - this.nightAt);
  }

  /** When dusk began, in `at` units, once it has; null before, and in games without it. */
  private nightView(): number | null {
    const since = this.playTime - this.nightAt;
    if (this.phase === 'pick' || this.phase === 'ready' || !(since >= 0)) return null;
    return Math.round(this.madeAt - since * 1000);
  }

  /** Off the giant pigeon's back, from where it was `t` seconds into the ride: they float down from there. */
  private letGo(p: Fighter, t: number): void {
    const { x, y, z } = seatAt(this.ride!, t, p.seat);
    Object.assign(p, { x, y, z, vy: 0, riding: false, gliding: true, rising: false });
  }

  /** When the giant pigeon set off, and the line it flies, until it's out of sight; null otherwise. */
  private rideView(): RideView | null {
    const since = this.rideTime();
    if (!this.ride || (this.phase !== 'ready' && this.phase !== 'play') || since > RIDE_SECONDS + RIDE_LEAVES) return null;
    const { x0, z0, x1, z1 } = this.ride;
    return [x0, z0, x1, z1, Math.round(this.madeAt - since * 1000)];
  }

  private moveFighter(p: Fighter): void {
    const arena = this.arena!;
    if (p.riding) {
      // Sitting on the pigeon, until they jump. They leave it where it was on their own screen.
      const t = this.rideTime();
      if (p.jump && t >= RIDE_BOARD) this.letGo(p, Math.max(0, p.leaveFrom));
      else {
        const { x, y, z } = seatAt(this.ride!, t, p.seat);
        Object.assign(p, { x, y, z, vy: 0 });
      }
    } else if (p.alive && isAboard(p)) {
      this.sit(p);
    } else if (p.alive && p.caught) {
      this.floatUp(p);
    } else if (p.alive) {
      const listening = p.inputUntil > this.now;
      // Washed along by the tsunami, or tumbling where it dumped you, you can't walk or jump.
      if (p.washed === 2 && this.now >= p.tumbleUntil) p.washed = 0;
      if (p.hiding && this.isStirring(p)) this.unhide(p);
      // Moving, jumping or being washed away stops a dance.
      if (p.dance && ((listening && Math.hypot(p.move[0], p.move[1]) > DANCE_STOP_MOVE) || p.jump || p.washed !== 0)) p.dance = 0;
      // Sprinting goes faster, until the bar runs out. Aiming, firing, floating down, dancing or
      // being washed along stops it.
      const blocked = p.aiming || p.firing || p.gliding || p.rising || p.dance !== 0 || p.washed !== 0;
      // A jump out of a slide keeps the slide's speed (see slide.ts).
      const active = this.phase === 'ready' || this.phase === 'play';
      if (p.jump && p.washed === 0 && !p.gliding && active && isGrounded(arena, p, true)) {
        p.vy = JUMP;
        jumpOut(p.slide);
      }
      const want = listening && p.wantSprint;
      // In disguise, a stick that's nearly still doesn't creep you along.
      const move: [number, number] = listening && !p.hiding ? p.move : [0, 0];
      // Crouching while sprinting slides. Aiming, floating down, dancing or being washed along
      // stops a slide or keeps one from starting; firing doesn't.
      const glide = stepSlide(p.slide, p.sprint, {
        crouch: listening && p.wantCrouch,
        blocked: p.aiming || p.gliding || p.rising || p.dance !== 0 || p.washed !== 0 || !active,
        grounded: isGrounded(arena, p, true),
        move,
      }, DT);
      let sprinting = false;
      if (glide) holdSprint(p.sprint, want);
      else sprinting = stepSprint(p.sprint, want, blocked, move, p.yaw, DT, this.now < p.rushUntil - 1e-6);
      const pace = sprinting ? SPRINT_PACE : p.aiming ? AIM_WALK : 1;
      // Tiny and giant both go a bit faster (see mushrooms.ts).
      const [wx, wz] = glide ?? (p.washed === 0 ? [move[0] * pace, move[1] * pace] : [0, 0]);
      const [dx, dz] = [wx * SIZE_SPEED[p.size], wz * SIZE_SPEED[p.size]];
      const [mx, mz] = [dx + p.shove[0] / WALK_SPEED, dz + p.shove[1] / WALK_SPEED];
      const [fromX, fromY, fromZ] = [p.x, p.y, p.z];
      // A strong shove (a pigeon's gust) carries you a few units a tick: take it in short steps
      // so it can't carry you through a wall or fence. Plain walking is always one step.
      const steps = stepsFor(mx, mz, DT);
      let pad = -1;
      const caps = this.caps();
      for (let i = 0; i < steps; i++) {
        // Bounce pads only work once the fight is on.
        const hit = stepFlight(arena, p, p, mx, mz, DT / steps, this.now, this.phase === 'play', this.gravity(), caps);
        if (pad < 0) pad = hit;
      }
      for (const v of this.vehicles) pushFrom(arena, p, v, v.kind, DT);
      if (!p.gliding) p.dropping = false;
      // Blown, bounced or knocked away from where they were, they're no bush.
      if (p.hiding && Math.hypot(p.x - fromX, p.y - fromY, p.z - fromZ) > DISGUISE_NUDGE) this.unhide(p);
      if (p.hiding && this.phase === 'play') p.tally.hidden += DT;
      if (p.falling) this.fallOut(p, pad >= 0 || isGrounded(arena, p, true));
      if (pad >= CAP_HIT) {
        this.boings.push([p.id, pad - CAP_HIT]);
        p.tally.pads++;
      } else if (pad >= 0) {
        this.bounces.push([p.id, pad]);
        p.tally.pads++;
      }
      slideAfter(p.slide, Math.hypot(p.x - fromX, p.z - fromZ), p.y - fromY, isGrounded(arena, p, true), DT, this.gravity());
      if (this.phase === 'play' && !p.dropping) {
        // For the awards: walking is on the ground, under your own steam. Floating down from the pigeon doesn't count.
        if (!isGrounded(arena, p, true)) p.tally.air += DT;
        else if (p.washed === 0 && (dx !== 0 || dz !== 0)) p.tally.walked += Math.hypot(p.x - fromX, p.z - fromZ);
      }
      const fade = Math.exp(-SQUATCH_SHOVE_FADE * DT);
      p.shove = Math.hypot(...p.shove) < 0.2 ? [0, 0] : [p.shove[0] * fade, p.shove[1] * fade];
      if (!listening) p.firing = p.aiming = p.wantSprint = p.wantCrouch = p.wantUse = false;
    } else if (p.down) {
      // Sitting dizzy where they fell, once whatever knocked them down has stopped carrying them.
      const [mx, mz] = [p.shove[0] / WALK_SPEED, p.shove[1] / WALK_SPEED];
      const steps = stepsFor(mx, mz, DT);
      for (let i = 0; i < steps; i++) stepFlight(arena, p, p, mx, mz, DT / steps, this.now, false, this.gravity());
      const fade = Math.exp(-SQUATCH_SHOVE_FADE * DT);
      p.shove = Math.hypot(...p.shove) < 0.2 ? [0, 0] : [p.shove[0] * fade, p.shove[1] * fade];
    } else if (p.ghost && p.inputUntil > this.now) {
      floatGhost(arena, p, p.move, p.rise, DT);
    }
    p.jump = false;
    p.past.push([p.x, p.y, p.z]);
    p.lows.push(p.alive && p.slide.on);
    p.forms.push(p.hiding);
    if (p.past.length > Math.ceil(MAX_REWIND / DT) + 2) p.past.shift();
    if (p.lows.length > Math.ceil(MAX_REWIND / DT) + 2) p.lows.shift();
    if (p.forms.length > Math.ceil(MAX_REWIND / DT) + 2) p.forms.shift();
  }

  // --- Ghosts ---

  /**
   * Brings knocked-out players back as ghosts when it's time, and slimes anyone a ready ghost
   * touches who hasn't been slimed lately. Slime does no damage: it only splats their screen.
   */
  private haunt(): void {
    const arena = this.arena!;
    for (const p of this.players) {
      if (p.alive || p.ghost || this.now < p.ghostAt - 1e-6) continue;
      Object.assign(p, ghostStart(arena, p), {
        ghost: true, vy: 0, gliding: false, shove: [0, 0], move: [0, 0], rise: 0, giftAt: this.now, slimeAt: this.now,
      });
    }
    for (const g of this.players) {
      if (!g.ghost || this.now < g.slimeAt - 1e-6) continue;
      const victim = this.players.find((p) => p.alive && !areMates(g, p) && p.slimeSafe <= this.now + 1e-6 && touches(arena, g, p, HIT_RADIUS * SIZE_SCALE[p.size], heightOf(p)));
      if (!victim) continue;
      g.slimeAt = this.now + SLIME_COOLDOWN;
      g.tally.slimes++;
      victim.slimeSafe = this.now + SLIME_AGAIN;
      victim.dance = 0;
      this.unhide(victim);
      this.slimes.push([g.id, victim.id]);
    }
  }

  // --- Shooting ---

  /**
   * With limited ammo: finishes a reload when it's time, starts one when the gun they're holding is
   * empty, and swaps to something else when there's nothing left for it at all (see ammo.ts).
   */
  private loadUp(p: Fighter): void {
    const spec = this.specOf(p);
    if (!spec || !p.alive || p.caught || p.driving >= 0) return;
    const rounds = p.ammo[p.weapon]!;
    if (p.reloadAt > 0) {
      if (this.now < p.reloadAt - 1e-6) return;
      const more = Math.min(spec.clip - rounds[0], rounds[1]);
      rounds[0] += more;
      rounds[1] -= more;
      p.reloadAt = 0;
    } else if (rounds[0] <= 0 && rounds[1] > 0) {
      this.reload(p.id);
    } else if (total(rounds) <= 0 && this.now >= p.shotAt + SWITCH_AFTER - 1e-6) {
      this.hold(p, nextWeapon(p.owned, p.ammo));
    }
  }

  private shoot(p: Fighter): void {
    const rounds = this.specOf(p) && p.ammo[p.weapon]!;
    // No shooting while dancing, reloading or in a bubble, or with nothing loaded.
    if (!p.alive || !p.firing || p.dance || p.caught || p.driving >= 0 || (rounds && (p.reloadAt > 0 || rounds[0] <= 0))) {
      p.nextShot = Math.max(p.nextShot, this.now);
      return;
    }
    const spec = SPECS[WEAPONS[p.weapon]!];
    // Shots never save up while you aren't firing.
    if (p.nextShot < this.now - DT) p.nextShot = this.now;
    // Fast weapons can fire more than once a tick.
    while (p.nextShot <= this.now + 1e-6) {
      p.nextShot += spec.every;
      if (p.weapon === MALLET) {
        this.swing(p);
      } else {
        p.tally.shots++;
        p.shotAt = this.now;
        this.fire(p);
        if (rounds && --rounds[0] <= 0) return;
      }
      if (!p.alive || this.phase !== 'play') return;
    }
  }

  /** Swings the mallet: it bonks everything in front that's close enough, and sends people flying. */
  private swing(p: Fighter): void {
    const arena = this.arena!;
    const eye = this.eyeFrom(p);
    const { damage } = SPECS.mallet;
    this.swings.push(p.id);
    const reaches = (at: readonly [number, number, number], height: number, radius: number) => malletHit(arena, eye, p.yaw, p.pitch, at, height, radius);
    /** Whether the swing lands on something standing at `at`. If so, everyone hears about it. */
    const lands = (on: string, at: readonly [number, number, number], height: number, radius: number, spot = reaches(at, height, radius)): boolean => {
      if (!spot) return false;
      this.bonks.push([p.id, on, round(spot[0]), round(spot[1]), round(spot[2])]);
      p.tally.bonks++;
      return true;
    };
    for (const other of this.players) {
      if (other === p || !other.alive || this.isSafe(p, other)) continue;
      const shapes = this.shapesOf(other, p.rewind);
      const { at, height, radius } = shapes.find((s) => reaches(s.at, s.height, s.radius)) ?? shapes[0]!;
      if (!lands(other.id, at, height, radius)) continue;
      // Someone in a bubble only has it popped: they don't go flying.
      if (other.caught) {
        this.burst(other);
        continue;
      }
      // Away from whoever swung, and up.
      const far = Math.hypot(other.x - p.x, other.z - p.z);
      const [ax, az] = far > 0.01 ? [(other.x - p.x) / far, (other.z - p.z) / far] : [Math.sin(p.yaw), Math.cos(p.yaw)];
      other.shove = [ax * MALLET_SHOVE, az * MALLET_SHOVE];
      if (!other.gliding && !other.rising && isGrounded(arena, other, true)) other.vy = MALLET_SHOVE_UP;
      this.hurt(other, damage, p.id, MALLET);
    }
    // And everything else that guns work on.
    const landsOnAlien = (a: Alien) => {
      const { at, height, radius } = this.alienShape(a, p.rewind);
      return lands(`alien:${a.id}`, at, height, radius);
    };
    for (const a of [...this.aliens]) {
      if (a.mode !== 2 && landsOnAlien(a)) this.hurtAlien(a, damage, p.id);
    }
    for (const g of [...this.gnomes]) {
      if (g.mode !== 2 && lands(`gnome:${g.id}`, this.whereWas(g, p.rewind), GNOME_HEIGHT, GNOME_HIT_RADIUS)) this.hurtGnome(g, damage, p.id);
    }
    const s = this.squatch;
    if (s && lands('sasquatch', this.whereWas(s, p.rewind), SQUATCH_HEIGHT, SQUATCH_RADIUS)) this.shrug(p.id, s.x, eye[1], s.z);
    for (const a of this.animals) {
      if (lands(`zoo:${a.id}`, this.whereWas(a, p.rewind), ANIMALS[a.kind].height, ANIMALS[a.kind].radius)) this.spookAnimal(a, p.id, p);
    }
    // A vehicle gets a dent, and a nudge.
    for (const v of [...this.vehicles]) {
      if (this.isFriendly(p.id, v)) continue;
      const shape = this.vehicleShapes(v, p.rewind).find((s) => reaches(s.at, s.height, s.radius));
      if (!shape || !lands(`vehicle:${v.id}`, shape.at, shape.height, shape.radius)) continue;
      const far = Math.hypot(v.x - p.x, v.z - p.z) || 1;
      this.nudge(v, ((v.x - p.x) / far) * MALLET_SHOVE * DRIVER_SHOVE * 0.6, ((v.z - p.z) / far) * MALLET_SHOVE * DRIVER_SHOVE * 0.6);
      this.hurtVehicle(v, damage, p.id);
    }
    const g = this.pigeon;
    if (g && isHittable(g) && lands('pigeon', this.whereWas(g, p.rewind), PIGEON_HEIGHT, PIGEON_RADIUS)) this.hurtPigeon(damage, p.id);
    for (const t of this.kraken?.tentacles ?? []) {
      if (partsOf(t).some((part) => lands(`tentacle:${t.id}`, [part.x, part.y, part.z], part.height, KRAKEN_RADIUS))) this.hurtTentacle(t, damage, p.id);
    }
  }

  private fire(p: Fighter): void {
    const arena = this.arena!;
    const weapon = WEAPONS[p.weapon]!;
    const spec = SPECS[weapon];
    const eye = this.eyeFrom(p);
    const [dx, dy, dz] = aimDirection(p.yaw, p.pitch);

    if (weapon === 'rpg') {
      // In low gravity rockets float on further before they blow up by themselves.
      const reach = spec.range * (isLow(this.gravity()) ? LOW_ROCKET_REACH : 1);
      this.rockets.push({
        id: this.nextId++, owner: p.id, x: eye[0] + dx * 0.8, y: eye[1] + dy * 0.8, z: eye[2] + dz * 0.8,
        vx: dx * ROCKET_SPEED, vy: dy * ROCKET_SPEED, vz: dz * ROCKET_SPEED, until: this.now + reach / ROCKET_SPEED,
      });
      this.shots.push([p.id, p.weapon, ...eye.map(round) as [number, number, number], ...eye.map(round) as [number, number, number]]);
      return;
    }

    if (weapon === 'bubble') {
      // Blown out just in front of them, or against whatever's right in front of them.
      const out = Math.max(0, rayHit(arena, eye[0], eye[1], eye[2], dx, dy, dz, 0.9) - 0.1);
      const from: [number, number, number] = [eye[0] + dx * out, eye[1] + dy * out, eye[2] + dz * out];
      this.bubbles.push({ id: this.nextId++, owner: p.id, x: from[0], y: from[1], z: from[2], from, dir: [dx, dy, dz], firedAt: this.now });
      this.shots.push([p.id, p.weapon, ...eye.map(round) as [number, number, number], ...eye.map(round) as [number, number, number]]);
      return;
    }

    if (weapon === 'flame') {
      // A cone of fire: everyone in it, in reach, and not behind a wall gets burned. Aliens too.
      for (const other of [...this.players, ...this.aliens]) {
        if (other === p || ('kills' in other ? !other.alive || this.isSafe(p, other) : other.mode === 2)) continue;
        // Tiny and giant people are smaller and bigger targets (see mushrooms.ts).
        const scale = 'kills' in other ? SIZE_SCALE[other.size] : 1;
        const cx = other.x - eye[0];
        const cy = other.y + scale - eye[1];
        const cz = other.z - eye[2];
        const far = Math.hypot(cx, cy, cz);
        if (far > spec.range || far < 1e-6) continue;
        const along = (cx * dx + cy * dy + cz * dz) / far;
        const wide = spec.spread + Math.atan((HIT_RADIUS * scale) / far);
        if (Math.acos(clamp(along, -1, 1)) > wide) continue;
        if (!canSee(arena, eye[0], eye[1], eye[2], other.x, other.y + scale, other.z)) continue;
        if ('kills' in other) this.hurt(other, spec.damage, p.id, p.weapon);
        else this.hurtAlien(other, spec.damage, p.id);
      }
      // Gnomes are small, so they're burned if they're low down in the cone too.
      for (const g of [...this.gnomes]) {
        if (g.mode === 2) continue;
        const cx = g.x - eye[0];
        const cy = g.y + GNOME_HEIGHT / 2 - eye[1];
        const cz = g.z - eye[2];
        const far = Math.max(Math.hypot(cx, cy, cz), 1e-6);
        const wide = spec.spread + Math.atan(GNOME_HIT_RADIUS / far);
        if (far > spec.range || Math.acos(clamp((cx * dx + cy * dy + cz * dz) / far, -1, 1)) > wide) continue;
        if (!canSee(arena, eye[0], eye[1], eye[2], g.x, g.y + GNOME_HEIGHT / 2, g.z)) continue;
        this.hurtGnome(g, spec.damage, p.id);
      }
      // Fire just makes the sasquatch shake its fur.
      const s = this.squatch;
      if (s) {
        const cx = s.x - eye[0];
        const cy = s.y + SQUATCH_HEIGHT / 2 - eye[1];
        const cz = s.z - eye[2];
        const far = Math.hypot(cx, cy, cz);
        const wide = spec.spread + Math.atan(SQUATCH_RADIUS / Math.max(far, 1e-6));
        if (far < spec.range + SQUATCH_RADIUS && Math.acos(clamp((cx * dx + cy * dy + cz * dz) / Math.max(far, 1e-6), -1, 1)) < wide
          && canSee(arena, eye[0], eye[1], eye[2], s.x, s.y + SQUATCH_HEIGHT / 2, s.z)) {
          this.shrug(p.id, s.x - (cx / far) * SQUATCH_RADIUS, eye[1] + cy, s.z - (cz / far) * SQUATCH_RADIUS);
        }
      }
      // Fire sends zoo animals running off the other way.
      for (const a of this.animals) {
        const { height, radius } = ANIMALS[a.kind];
        const cx = a.x - eye[0];
        const cy = a.y + height / 2 - eye[1];
        const cz = a.z - eye[2];
        const far = Math.max(Math.hypot(cx, cy, cz), 1e-6);
        const wide = spec.spread + Math.atan(radius / far);
        if (far < spec.range + radius && Math.acos(clamp((cx * dx + cy * dy + cz * dz) / far, -1, 1)) < wide
          && canSee(arena, eye[0], eye[1], eye[2], a.x, a.y + height / 2, a.z)) {
          this.spookAnimal(a, p.id, p);
        }
      }
      // Fire singes the pigeon's tail feathers, which counts as scaring it.
      const g = this.pigeon;
      if (g && isHittable(g)) {
        const cx = g.x - eye[0];
        const cy = g.y + PIGEON_HEIGHT / 2 - eye[1];
        const cz = g.z - eye[2];
        const far = Math.max(Math.hypot(cx, cy, cz), 1e-6);
        const wide = spec.spread + Math.atan(PIGEON_RADIUS / far);
        if (far < spec.range + PIGEON_RADIUS && Math.acos(clamp((cx * dx + cy * dy + cz * dz) / far, -1, 1)) < wide
          && canSee(arena, eye[0], eye[1], eye[2], g.x, g.y + PIGEON_HEIGHT / 2, g.z)) {
          this.hurtPigeon(spec.damage, p.id);
        }
      }
      // It scorches vehicles too.
      for (const v of [...this.vehicles]) {
        const [cx, cy, cz] = [v.x - eye[0], v.y + VEHICLES[v.kind].body / 2 - eye[1], v.z - eye[2]];
        const far = Math.max(Math.hypot(cx, cy, cz), 1e-6);
        const wide = spec.spread + Math.atan(longOf(v.kind) / far);
        if (this.isFriendly(p.id, v) || far > spec.range || Math.acos(clamp((cx * dx + cy * dy + cz * dz) / far, -1, 1)) > wide) continue;
        if (canSee(arena, eye[0], eye[1], eye[2], v.x, v.y + 0.6, v.z)) this.hurtVehicle(v, spec.damage, p.id);
      }
      // And it makes the kraken's tentacles pull back, aimed at the middle of each bit of them.
      for (const t of this.kraken?.tentacles ?? []) {
        const burnt = partsOf(t).some((part) => {
          const cx = part.x - eye[0];
          const cy = part.y + part.height / 2 - eye[1];
          const cz = part.z - eye[2];
          const far = Math.max(Math.hypot(cx, cy, cz), 1e-6);
          const wide = spec.spread + Math.atan(KRAKEN_RADIUS / far);
          return far < spec.range + KRAKEN_RADIUS && Math.acos(clamp((cx * dx + cy * dy + cz * dz) / far, -1, 1)) < wide
            && canSee(arena, eye[0], eye[1], eye[2], part.x, Math.max(0.3, part.y + part.height / 2), part.z);
        });
        if (burnt) this.hurtTentacle(t, spec.damage, p.id);
      }
      return;
    }

    const spread = spreadOf(spec, p.aiming);
    for (let i = 0; i < spec.pellets; i++) {
      const yaw = p.yaw + (this.random() - 0.5) * 2 * spread;
      const pitch = p.pitch + (this.random() - 0.5) * 2 * spread;
      const [ax, ay, az] = aimDirection(yaw, pitch);
      let reach = rayHit(arena, eye[0], eye[1], eye[2], ax, ay, az, spec.range);
      let target: Fighter | Alien | Gnome | null = null;
      for (const other of this.players) {
        // Shots go right past a teammate, and whoever's in the next seat.
        if (other === p || !other.alive || this.isSafe(p, other)) continue;
        // Someone sliding is low, so shots at standing height go over them. Someone in a bubble is as big as it is.
        // Someone in disguise is as big as whatever they are.
        for (const shape of this.shapesOf(other, p.rewind)) {
          const t = hitShape(eye, [ax, ay, az], shape);
          if (t === null || t >= reach) continue;
          reach = t;
          target = other;
        }
      }
      for (const alien of this.aliens) {
        if (alien.mode === 2) continue;
        const { at, height, radius } = this.alienShape(alien, p.rewind);
        const t = hitPerson(eye, [ax, ay, az], at, height, radius);
        if (t !== null && t < reach) {
          reach = t;
          target = alien;
        }
      }
      for (const g of this.gnomes) {
        if (g.mode === 2) continue;
        const t = hitPerson(eye, [ax, ay, az], this.whereWas(g, p.rewind), GNOME_HEIGHT, GNOME_HIT_RADIUS);
        if (t !== null && t < reach) {
          reach = t;
          target = g;
        }
      }
      // The sasquatch stops bullets, but they don't hurt it.
      let shrugged = false;
      if (this.squatch) {
        const t = hitPerson(eye, [ax, ay, az], this.whereWas(this.squatch, p.rewind), SQUATCH_HEIGHT, SQUATCH_RADIUS);
        if (t !== null && t < reach) {
          reach = t;
          target = null;
          shrugged = true;
        }
      }
      // So does the pigeon, and it doesn't like it.
      let startled = false;
      if (this.pigeon && isHittable(this.pigeon)) {
        const t = hitPerson(eye, [ax, ay, az], this.whereWas(this.pigeon, p.rewind), PIGEON_HEIGHT, PIGEON_RADIUS);
        if (t !== null && t < reach) {
          reach = t;
          target = null;
          shrugged = false;
          startled = true;
        }
      }
      // So do zoo animals, which run off another way.
      let spooked: Animal | null = null;
      for (const a of this.animals) {
        const t = hitPerson(eye, [ax, ay, az], this.whereWas(a, p.rewind), ANIMALS[a.kind].height, ANIMALS[a.kind].radius);
        if (t !== null && t < reach) {
          reach = t;
          target = null;
          shrugged = startled = false;
          spooked = a;
        }
      }
      // And so do the kraken's tentacles, which pull back under the water if they're shot enough.
      let poked: Tentacle | null = null;
      for (const t of this.kraken?.tentacles ?? []) {
        for (const part of partsOf(t)) {
          const hit = hitPerson(eye, [ax, ay, az], [part.x, part.y, part.z], part.height, KRAKEN_RADIUS);
          if (hit !== null && hit < reach) {
            reach = hit;
            target = null;
            shrugged = startled = false;
            spooked = null;
            poked = t;
          }
        }
      }
      // Vehicles stop shots low down: whoever is in one sticks out over its bodywork.
      let dented: Vehicle | null = null;
      for (const v of this.vehicles) {
        if (this.isFriendly(p.id, v)) continue;
        for (const shape of this.vehicleShapes(v, p.rewind)) {
          const t = hitShape(eye, [ax, ay, az], shape);
          if (t === null || t >= reach) continue;
          reach = t;
          target = spooked = poked = null;
          shrugged = startled = false;
          dented = v;
        }
      }
      if (dented) this.hurtVehicle(dented, spec.damage * (weapon === 'shotgun' ? 1 - 0.5 * Math.min(1, reach / spec.range) : 1), p.id);
      if (poked) {
        const falloff = weapon === 'shotgun' ? 1 - 0.5 * Math.min(1, reach / spec.range) : 1;
        this.hurtTentacle(poked, spec.damage * falloff, p.id);
      }
      if (shrugged) this.shrug(p.id, eye[0] + ax * reach, eye[1] + ay * reach, eye[2] + az * reach);
      if (spooked) this.spookAnimal(spooked, p.id, p);
      if (startled) {
        const falloff = weapon === 'shotgun' ? 1 - 0.5 * Math.min(1, reach / spec.range) : 1;
        this.hurtPigeon(spec.damage * falloff, p.id);
      }
      if (target) {
        // Shotgun pellets lose some punch with distance.
        const falloff = weapon === 'shotgun' ? 1 - 0.5 * Math.min(1, reach / spec.range) : 1;
        if ('kills' in target) this.hurt(target, spec.damage * falloff, p.id, p.weapon);
        else if ('ufo' in target) this.hurtAlien(target, spec.damage * falloff, p.id);
        else this.hurtGnome(target, spec.damage * falloff, p.id);
      }
      this.shots.push([
        p.id, p.weapon, round(eye[0]), round(eye[1]), round(eye[2]),
        round(eye[0] + ax * reach), round(eye[1] + ay * reach), round(eye[2] + az * reach),
      ]);
    }
  }

  /** How tall a player was `ago` seconds back: lower if they were sliding. Tiny or giant, at their size now. */
  private heightWas(p: Fighter, ago: number): number {
    const back = Math.round(ago / DT);
    const low = p.lows[p.lows.length - 1 - back] ?? p.lows[0] ?? p.slide.on;
    return (low ? SLIDE_HEIGHT : HEIGHT) * SIZE_SCALE[p.size];
  }

  /** What someone was hiding as `ago` seconds back, or null. For the rest of the tick a disguise ends in, they're still it. */
  private formWas(p: Fighter, ago: number): Prop | null {
    if (p.forms.length === 0) return p.hiding;
    return p.forms[Math.max(0, p.forms.length - 1 - Math.round(ago / DT))]!;
  }

  /** What shots can hit of a player, now or `ago` seconds back: them, the whole bubble they're caught in, or every bit of what they've turned into. */
  private shapesOf(p: Fighter, ago?: number): Shape[] {
    const form = this.formWas(p, ago ?? 0);
    if (form && !p.caught) return shapesOfProp(form);
    const at = ago === undefined ? [p.x, p.y, p.z] as const : this.whereWas(p, ago);
    const scale = SIZE_SCALE[p.size];
    if (p.caught) return [bubbleShape(at, middleOf(scale), CATCH_RADIUS * scale)];
    if (isAboard(p)) return [{ at, height: SEATED * scale, radius: HIT_RADIUS * scale }];
    return [{ at, height: ago === undefined ? heightOf(p) : this.heightWas(p, ago), radius: HIT_RADIUS * scale }];
  }

  /**
   * Where someone's shots start. A passenger is being carried along, so it's where their own screen
   * had them, like everyone they're aiming at.
   */
  private eyeFrom(p: Fighter): [number, number, number] {
    const [x, y, z] = p.passenger >= 0 ? this.whereWas(p, p.rewind) : [p.x, p.y, p.z];
    return [x, y + eyeOf(p), z];
  }

  private alienShape(a: Alien, ago?: number): Shape {
    const at = ago === undefined ? [a.x, a.y, a.z] as const : this.whereWas(a, ago);
    return a.caught ? bubbleShape(at, ALIEN_HEIGHT / 2, CATCH_RADIUS) : { at, height: ALIEN_HEIGHT, radius: HIT_RADIUS };
  }

  /** Where someone was `ago` seconds back, from the last few ticks. */
  private whereWas(p: { x: number; y: number; z: number; past: [number, number, number][] }, ago: number): [number, number, number] {
    const back = Math.round(ago / DT);
    return p.past[p.past.length - 1 - back] ?? p.past[0] ?? [p.x, p.y, p.z];
  }

  private moveRockets(): void {
    const arena = this.arena!;
    const STEPS = 3;
    this.rockets = this.rockets.filter((r) => {
      for (let s = 0; s < STEPS; s++) {
        const step = (ROCKET_SPEED * DT) / STEPS;
        const [dx, dy, dz] = [r.vx / ROCKET_SPEED, r.vy / ROCKET_SPEED, r.vz / ROCKET_SPEED];
        const wall = rayHit(arena, r.x, r.y, r.z, dx, dy, dz, step);
        r.x += dx * wall;
        r.y += dy * wall;
        r.z += dz * wall;
        const person = this.players.some((p) => p.alive && p.id !== r.owner && !this.isSafeFrom(r.owner, p) && this.shapesOf(p).some((s) => isTouching(s, r, 0.2)))
          || this.aliens.some((a) => a.mode !== 2 && isTouching(this.alienShape(a), r, 0.2))
          || this.gnomes.some((g) => g.mode !== 2
            && Math.hypot(g.x - r.x, g.z - r.z) < GNOME_HIT_RADIUS + 0.2 && r.y > g.y - 0.2 && r.y < g.y + GNOME_HEIGHT + 0.2);
        const s = this.squatch;
        const squatch = !!s && Math.hypot(s.x - r.x, s.z - r.z) < SQUATCH_RADIUS + 0.2 && r.y > s.y - 0.2 && r.y < s.y + SQUATCH_HEIGHT + 0.2;
        if (squatch) this.shrug(r.owner, r.x, r.y, r.z);
        const g = this.pigeon;
        const pigeon = !!g && isHittable(g) && Math.hypot(g.x - r.x, g.z - r.z) < PIGEON_RADIUS + 0.2
          && r.y > g.y - 0.2 && r.y < g.y + PIGEON_HEIGHT + 0.2;
        const tentacle = this.kraken?.tentacles.some((t) => partsOf(t).some((part) => Math.hypot(part.x - r.x, part.z - r.z) < KRAKEN_RADIUS + 0.2
          && r.y > part.y - 0.2 && r.y < part.y + part.height + 0.2)) ?? false;
        const animal = this.animals.some((a) => Math.hypot(a.x - r.x, a.z - r.z) < ANIMALS[a.kind].radius + 0.2
          && r.y > a.y - 0.2 && r.y < a.y + ANIMALS[a.kind].height + 0.2);
        const vehicle = this.vehicles.some((v) => !this.isFriendly(r.owner, v) && this.vehicleShapes(v).some((shape) => isTouching(shape, r, 0.2)));
        if (wall < step - 1e-6 || person || squatch || pigeon || tentacle || animal || vehicle) {
          this.explode(r);
          return false;
        }
      }
      if (r.until > this.now) return true;
      this.explode(r);
      return false;
    });
  }

  private explode(r: Rocket): void {
    const arena = this.arena!;
    this.booms.push([round(r.x), round(r.y), round(r.z), r.owner]);
    const spec = SPECS.rpg;
    const rpg = WEAPONS.indexOf('rpg');
    for (const p of this.players) {
      // Your own rockets never hurt you, or your team.
      if (!p.alive || p.id === r.owner || this.isSafeFrom(r.owner, p)) continue;
      // Measured to their middle, which is higher on a giant and lower on someone tiny.
      let middle = SIZE_SCALE[p.size];
      let far = Math.hypot(p.x - r.x, p.y + middle - r.y, p.z - r.z);
      const form = this.formWas(p, 0);
      if (form) {
        // In disguise, to the nearest bit of what they are.
        const near = shapesOfProp(form).map((s) => ({ s, far: farFrom(s, r) })).sort((a, b) => a.far - b.far)[0]!;
        far = near.far;
        middle = clamp(r.y, near.s.at[1] + 0.2, near.s.at[1] + near.s.height - 0.2) - p.y;
      }
      if (far > BLAST_RADIUS) continue;
      // Step back from the wall a little, so the wall it hit doesn't block it.
      const back = Math.hypot(r.vx, r.vy, r.vz) || 1;
      const from = [r.x - (r.vx / back) * 0.3, r.y - (r.vy / back) * 0.3 + 0.1, r.z - (r.vz / back) * 0.3] as const;
      if (!canSee(arena, ...from, p.x, p.y + middle, p.z)) continue;
      this.hurt(p, spec.damage * (1 - 0.6 * (far / BLAST_RADIUS)), r.owner, rpg);
    }
    for (const a of [...this.aliens]) {
      if (a.mode === 2) continue;
      const far = Math.hypot(a.x - r.x, a.y + 0.8 - r.y, a.z - r.z);
      if (far > BLAST_RADIUS) continue;
      const back = Math.hypot(r.vx, r.vy, r.vz) || 1;
      const from = [r.x - (r.vx / back) * 0.3, r.y - (r.vy / back) * 0.3 + 0.1, r.z - (r.vz / back) * 0.3] as const;
      if (!canSee(arena, ...from, a.x, a.y + 0.8, a.z)) continue;
      this.hurtAlien(a, spec.damage * (1 - 0.6 * (far / BLAST_RADIUS)), r.owner);
    }
    for (const g of [...this.gnomes]) {
      if (g.mode === 2) continue;
      const far = Math.hypot(g.x - r.x, g.y + GNOME_HEIGHT / 2 - r.y, g.z - r.z);
      if (far > BLAST_RADIUS) continue;
      const back = Math.hypot(r.vx, r.vy, r.vz) || 1;
      const from = [r.x - (r.vx / back) * 0.3, r.y - (r.vy / back) * 0.3 + 0.1, r.z - (r.vz / back) * 0.3] as const;
      if (!canSee(arena, ...from, g.x, g.y + GNOME_HEIGHT / 2, g.z)) continue;
      this.hurtGnome(g, spec.damage * (1 - 0.6 * (far / BLAST_RADIUS)), r.owner);
    }
    this.blastVehicles(r.x, r.y, r.z, BLAST_RADIUS, (far) => spec.damage * (1 - 0.6 * (far / BLAST_RADIUS)), r.owner);
    // Chickens near it flap off in a fright, unhurt.
    this.startle(r.x, r.y, r.z, BLAST_RADIUS);
    // And zoo animals run off, away from it.
    for (const a of this.animals) {
      const { height, radius } = ANIMALS[a.kind];
      const across = Math.max(0, Math.hypot(a.x - r.x, a.z - r.z) - radius);
      const up = r.y < a.y ? a.y - r.y : r.y > a.y + height ? r.y - a.y - height : 0;
      if (Math.hypot(across, up) <= BLAST_RADIUS) this.spookAnimal(a, r.owner, r);
    }
    // The pigeon is big, so the blast is measured to the nearest bit of it.
    const g = this.pigeon;
    if (g && isHittable(g)) {
      const across = Math.max(0, Math.hypot(g.x - r.x, g.z - r.z) - PIGEON_RADIUS);
      const up = r.y < g.y ? g.y - r.y : r.y > g.y + PIGEON_HEIGHT ? r.y - g.y - PIGEON_HEIGHT : 0;
      const far = Math.hypot(across, up);
      if (far <= BLAST_RADIUS) this.hurtPigeon(spec.damage * (1 - 0.6 * (far / BLAST_RADIUS)), r.owner);
    }
    // So are tentacles, to the nearest bit of each.
    for (const t of this.kraken?.tentacles ?? []) {
      const far = Math.min(...partsOf(t).map((part) => {
        const across = Math.max(0, Math.hypot(part.x - r.x, part.z - r.z) - KRAKEN_RADIUS);
        const up = r.y < part.y ? part.y - r.y : r.y > part.y + part.height ? r.y - part.y - part.height : 0;
        return Math.hypot(across, up);
      }));
      if (far <= BLAST_RADIUS) this.hurtTentacle(t, spec.damage * (1 - 0.6 * (far / BLAST_RADIUS)), r.owner);
    }
    // Last, so whatever it breaks still shielded whoever was behind it.
    this.smash(r);
    if (hitBuildings(arena, this.hitBuildings, r.x, r.y, r.z)) this.cracked = packHits(this.hitBuildings);
    const marked = scorchOn(arena, r.x, r.y, r.z);
    if (marked !== null) this.scorches = [...this.scorches, [(this.scorches.at(-1)?.[0] ?? 0) + 1, round(r.x), round(r.y), round(r.z), marked] as const].slice(-SCORCH_MOST);
  }

  /** Breaks the trees and smaller things a rocket's blast gets to (see smash.ts). From then on they're gone for everything here. */
  private smash(r: Rocket): void {
    const arena = this.arena!;
    const back = Math.hypot(r.vx, r.vy, r.vz) || 1;
    const broken = blastThings(arena, r, [r.x - (r.vx / back) * 0.3, r.y - (r.vy / back) * 0.3 + 0.1, r.z - (r.vz / back) * 0.3], BLAST_RADIUS, (x, z) => groundAt(arena, x, z));
    // An uprising's gnome that has frozen is just for show again, wherever it stopped.
    const frozen = this.gnomes.filter((g) => g.mode === 2 && Math.hypot(g.x - r.x, g.y + GNOME_HEIGHT / 2 - r.y, g.z - r.z) <= BLAST_RADIUS
      && canSee(arena, r.x - (r.vx / back) * 0.3, r.y - (r.vy / back) * 0.3 + 0.1, r.z - (r.vz / back) * 0.3, g.x, g.y + GNOME_HEIGHT / 2, g.z));
    if (frozen.length > 0) {
      this.gnomes = this.gnomes.filter((g) => !frozen.includes(g));
      for (const g of frozen) this.confetti.push(['gnome', round(g.x), round(g.y), round(g.z)]);
    }
    // One that came alive isn't on its spot any more, so there's nothing there to break.
    const gone = broken.gone.filter((id) => {
      const thing = thingOf(arena, id);
      return thing.kind !== 'gnome' || !this.gnomeSpots.includes(thing.index);
    });
    if (gone.length + broken.singed.length === 0) return;
    this.smashed.push(...gone);
    this.singed = [...this.singed.filter(([id]) => !gone.includes(id)), ...broken.singed];
    ruin(arena, this.smashed, this.singed);
    this.ruins = { smashed: packIds(this.smashed), singed: packSinged(this.singed) };
    // The marks on it go with it, and whatever was resting on it falls. Everyone and everything else moves every tick anyway.
    this.scorches = this.scorches.filter((mark) => !isMarkGone(arena, mark[4]));
    for (const v of this.vehicles) if (v.asleep && !onGround(arena, v)) this.stir(v);
    for (const e of this.eggs) e.y = Math.min(e.y, floorAt(arena, e.x, e.z, e.y));
  }

  // --- Vehicles (see vehicles.ts) ---

  /** The vehicle someone's in, driving or not, if they are. */
  vehicleOf(p: Fighter): Vehicle | undefined {
    return isAboard(p) ? this.vehicles.find((v) => v.id === p.driving || v.id === p.passenger) : undefined;
  }

  /** Everyone in one, the driver first. */
  private riders(v: Vehicle): Fighter[] {
    return [v.driver, v.passenger].flatMap((id) => (id ? this.find(id) ?? [] : []));
  }

  /** Whether it's `by`'s own, with them in it, or a teammate's: nothing `by` does touches it. */
  private isFriendly(by: string, v: Vehicle): boolean {
    return this.riders(v).some((p) => p.id === by || this.isMate(by, p));
  }

  /** What shots can hit of one, now or `ago` seconds back: its bodywork, up to where whoever's in it sticks out. */
  private vehicleShapes(v: Vehicle, ago = 0): Shape[] {
    const { body, radius } = VEHICLES[v.kind];
    const [x, y, z, yaw] = v.past[Math.max(0, v.past.length - 1 - Math.round(ago / DT))] ?? [v.x, v.y, v.z, v.yaw];
    return circlesOf({ x, z, yaw }, v.kind).map((c) => ({ at: [c.x, y, c.z], height: body, radius }));
  }

  /** Something's happened to one: it's awake, and browsers need telling about it. */
  private stir(v: Vehicle): void {
    v.asleep = false;
    v.touched = true;
  }

  private nudge(v: Vehicle, vx: number, vz: number): void {
    this.stir(v);
    v.vx += vx;
    v.vz += vz;
  }

  /** Behind the wheel, whatever they were up to: from outside, or over from the other seat. */
  private getIn(p: Fighter, id: number): void {
    const v = this.vehicles.find((o) => o.id === id);
    if (!v || v.driver) return;
    this.climbIn(p, v);
    if (v.passenger === p.id) v.passenger = '';
    p.passenger = -1;
    p.driving = v.id;
    Object.assign(v, { driver: p.id, steer: 0, gas: 0, stuckAt: this.now, stuckSpot: { x: v.x, z: v.z } });
  }

  /** Into the seat next to whoever's driving. */
  private hopIn(p: Fighter, id: number): void {
    const v = this.vehicles.find((o) => o.id === id);
    if (!v || !v.driver || v.passenger || VEHICLES[v.kind].seats.length < 2) return;
    this.climbIn(p, v);
    v.passenger = p.id;
    p.passenger = v.id;
  }

  private climbIn(p: Fighter, v: Vehicle): void {
    this.stir(v);
    this.unhide(p);
    Object.assign(p, { drive: [0, 0], dance: 0, reloadAt: 0, firing: false, aiming: false, shove: [0, 0], vy: 0, slide: newSlide(), falling: null });
    p.sprint.on = false;
  }

  /** Out of their seat, just as they are. With nobody driving it rolls on by itself, to a stop. */
  private dismount(p: Fighter): Vehicle | undefined {
    const v = this.vehicleOf(p);
    p.driving = p.passenger = -1;
    if (!v) return undefined;
    if (v.passenger === p.id) v.passenger = '';
    else Object.assign(v, { driver: '', last: p.id, lastUntil: this.now + RAM_CREDIT, steer: 0, gas: 0 });
    this.stir(v);
    v.spared.set(p.id, this.now + RAM_AGAIN);
    return v;
  }

  /** Gets out beside it: their own side if there's room, else whichever side there is. Never inside anything solid. */
  private getOut(p: Fighter, hop = HOP_OUT): void {
    const side = p.passenger >= 0 ? -1 : 1;
    const v = this.dismount(p);
    if (!v) return;
    const { x, y, z } = this.besides(v, side);
    Object.assign(p, { x, y, z, vy: hop, shove: [0, 0] });
  }

  private besides(v: Vehicle, mySide: 1 | -1): { x: number; y: number; z: number } {
    const arena = this.arena!;
    const wide = (VEHICLES[v.kind].radius + RADIUS + 0.3) * mySide;
    const long = longOf(v.kind) + RADIUS + 0.3;
    for (const [left, ahead] of [[wide, 0], [-wide, 0], [wide, -1], [-wide, -1], [wide, 1], [-wide, 1], [0, -long], [0, long]] as const) {
      const [sin, cos] = [Math.sin(v.yaw), Math.cos(v.yaw)];
      const [x, z] = [v.x + cos * left + sin * ahead, v.z - sin * left + cos * ahead];
      const y = Math.max(v.y, groundAt(arena, x, z));
      if (y > v.y + 1.2 || pushOut(arena, { x, y, z }, RADIUS)) continue;
      if (!canSee(arena, v.x, v.y + 0.9, v.z, x, y + 0.9, z)) continue;
      if (this.vehicles.some((o) => o !== v && touching({ x, y, z }, RADIUS, HEIGHT, o, o.kind))) continue;
      return { x, y, z };
    }
    const spot = nearestFree(arena, v.x, v.z, RADIUS);
    return { ...spot, y: groundAt(arena, spot.x, spot.z) };
  }

  /** Sitting in one: they go where it goes. Jump honks. A passenger looks where they like. */
  private sit(p: Fighter): void {
    const v = this.vehicleOf(p);
    if (!v) {
      p.driving = p.passenger = -1;
      return;
    }
    Object.assign(p, seatIn(v, v.kind, p.driving >= 0 ? 0 : 1), { vy: 0, yaw: p.driving >= 0 ? v.yaw : p.yaw, gliding: false, rising: false, dropping: false, washed: 0 });
    // The sprint bar fills up meanwhile.
    stepSprint(p.sprint, false, true, [0, 0], p.yaw, DT);
    if (p.jump && this.now >= v.honkAt - 1e-6) {
      v.honkAt = this.now + HONK_EVERY;
      this.honks.push(v.id);
    }
    if (p.inputUntil <= this.now) p.wantUse = p.firing = p.aiming = false;
  }

  /** Drives, rolls, crashes and bumps every vehicle along, and launches anyone one runs into. */
  private moveVehicles(): void {
    const arena = this.arena!;
    const caps = this.caps();
    for (const v of this.vehicles) {
      const driver = v.driver ? this.find(v.driver) : undefined;
      // Whatever knocked someone in it back knocks it back instead: just the once, if it got them both.
      const riders = this.riders(v);
      const shoved = riders.sort((a, b) => Math.hypot(...b.shove) - Math.hypot(...a.shove))[0];
      if (shoved && Math.hypot(...shoved.shove) > 0) this.nudge(v, shoved.shove[0] * DRIVER_SHOVE, shoved.shove[1] * DRIVER_SHOVE);
      for (const p of riders) p.shove = [0, 0];
      if (v.mode === 2 && this.now >= v.tipUntil) this.rightUp(v);
      if (!v.asleep) {
        [v.steer, v.gas] = driver && driver.inputUntil > this.now && v.mode === 0 ? driver.drive : [0, 0];
        const [fromX, fromZ] = [v.x, v.z];
        const step = stepDrive(arena, v, v.kind, v.steer, v.gas, DT, this.gravity(), this.phase === 'play', caps, !driver || v.mode !== 0);
        if (driver && v.mode === 0 && this.phase === 'play') driver.tally.driven += Math.hypot(v.x - fromX, v.z - fromZ);
        if (step.pad !== -1) for (const p of riders) p.tally.pads++;
        if (step.pad >= 0) this.bounces.push([v.driver, step.pad]);
        this.crash(v, step.crash);
        this.unstick(v);
        if (!driver && v.mode === 0 && Math.hypot(v.vx, v.vz) < 0.05 && v.vy === 0 && onGround(arena, v)) v.asleep = true;
      }
    }
    this.vehicles.forEach((v, i) => {
      for (const o of this.vehicles.slice(i + 1)) if (!v.asleep || !o.asleep) this.collide(v, o);
    });
    for (const v of [...this.vehicles]) {
      if (!v.asleep) this.runOver(v);
      v.past.push([v.x, v.y, v.z, v.yaw]);
      if (v.past.length > Math.ceil(MAX_REWIND / DT) + 2) v.past.shift();
    }
  }

  /** Ran into something solid this fast. A gentle knock does nothing. */
  private crash(v: Vehicle, speed: number, by = v.driver): void {
    const damage = crashDamage(speed);
    if (damage <= 0 || this.now < v.crashAt - 1e-6) return;
    v.crashAt = this.now + 0.4;
    this.crashes.push([v.id, round(speed)]);
    this.hurtVehicle(v, damage, by);
  }

  /** Two vehicles that have run into each other are pushed apart, and swap some of their speed: the heavier one keeps more. */
  private collide(v: Vehicle, o: Vehicle): void {
    const over = vehiclesTouch(v, v.kind, o, o.kind);
    if (!over) return;
    this.stir(v);
    this.stir(o);
    const [mine, its] = [VEHICLES[v.kind].weight, VEHICLES[o.kind].weight];
    const share = its / (mine + its);
    const { nx, nz, depth } = over;
    v.x += nx * depth * share;
    v.z += nz * depth * share;
    o.x -= nx * depth * (1 - share);
    o.z -= nz * depth * (1 - share);
    const into = (o.vx - v.vx) * nx + (o.vz - v.vz) * nz;
    if (into <= 0) return;
    v.vx += nx * into * 1.4 * share;
    v.vz += nz * into * 1.4 * share;
    o.vx -= nx * into * 1.4 * (1 - share);
    o.vz -= nz * into * 1.4 * (1 - share);
    const [first, second] = [v.driver, o.driver];
    this.crash(v, into, second || first);
    this.crash(o, into, first || second);
  }

  /** Whether one can hit this person or creature now. If so, it can't again for a moment. */
  private strikes(v: Vehicle, who: string): boolean {
    if (this.now < (v.spared.get(who) ?? 0) - 1e-6) return false;
    v.spared.set(who, this.now + RAM_AGAIN);
    return true;
  }

  /** Launches anyone it has driven into fast enough. Any slower, and `pushFrom` just moves them out of the way. */
  private runOver(v: Vehicle): void {
    const arena = this.arena!;
    const by = v.driver || (this.now < v.lastUntil ? v.last : '');
    const speed = Math.hypot(v.vx, v.vz);
    if (this.phase !== 'play' || !by || speed < RAM_SPEED * 0.5) return;
    for (const p of this.players) {
      if (!p.alive || p.id === by || isAboard(p) || p.riding || p.caught || p.washed === 1 || this.isMate(by, p)) continue;
      const over = touching(p, RADIUS, heightOf(p), v, v.kind);
      if (!over) continue;
      const into = v.vx * over.nx + v.vz * over.nz;
      if (into < RAM_SPEED || !this.strikes(v, p.id)) continue;
      // Off the way it's going, and a bit to the side they're on.
      const [ax, az] = [over.nx + v.vx / speed, over.nz + v.vz / speed];
      const far = Math.hypot(ax, az) || 1;
      p.shove = [(ax / far) * ramShove(into), (az / far) * ramShove(into)];
      if (!p.gliding && !p.rising) p.vy = Math.max(p.vy, ramUp(into));
      this.rams.push([by, p.id, v.id, round(into)]);
      const driver = this.find(by);
      if (driver) driver.tally.rammed++;
      this.hurt(p, ramDamage(into), by, RUN_OVER);
    }
    for (const a of [...this.aliens]) {
      if (a.mode === 1 && speed >= RAM_SPEED && touching(a, HIT_RADIUS, ALIEN_HEIGHT, v, v.kind) && this.strikes(v, `alien:${a.id}`)) this.hurtAlien(a, ramDamage(speed), by);
    }
    for (const g of [...this.gnomes]) if (g.mode !== 2 && touching(g, GNOME_HIT_RADIUS, GNOME_HEIGHT, v, v.kind)) this.hurtGnome(g, GNOME_HP, by);
    // Animals run off, and it's knocked back a bit. The sasquatch doesn't budge.
    for (const a of this.animals) {
      const over = touching(a, ANIMALS[a.kind].radius, ANIMALS[a.kind].height, v, v.kind);
      if (!over || !this.strikes(v, `zoo:${a.id}`)) continue;
      this.spookAnimal(a, by, v);
      this.bounceOff(v, over, 0.5);
    }
    const s = this.squatch;
    const over = s && touching(s, SQUATCH_RADIUS, SQUATCH_HEIGHT, v, v.kind);
    if (s && over) {
      v.x -= over.nx * over.depth;
      v.z -= over.nz * over.depth;
      if (this.strikes(v, 'sasquatch')) this.shrug(by, s.x, s.y + 1.5, s.z);
      this.crash(v, this.bounceOff(v, over, 1.3));
    }
    if (this.chickens.length > 0) this.startle(v.x, v.y, v.z, longOf(v.kind) + 1.5);
    pushOut(arena, v, VEHICLES[v.kind].radius);
  }

  /** Takes this share of the speed it hit something with off it. Returns how fast that was. */
  private bounceOff(v: Vehicle, { nx, nz }: { nx: number; nz: number }, share: number): number {
    const into = Math.max(0, v.vx * nx + v.vz * nz);
    v.vx -= nx * into * share;
    v.vz -= nz * into * share;
    return into;
  }

  /** One that's getting nowhere with the gas held hops somewhere clear, facing a way it can go. */
  private unstick(v: Vehicle): void {
    const moved = Math.hypot(v.x - v.stuckSpot.x, v.z - v.stuckSpot.z);
    if (v.mode === 0 && Math.abs(v.gas) >= 0.4 && moved < STUCK_REACH) {
      if (this.now >= v.stuckAt + STUCK_SECONDS - 1e-6) this.rightUp(v, true);
      return;
    }
    v.stuckAt = this.now;
    v.stuckSpot = { x: v.x, z: v.z };
  }

  /** Over onto its side, with a hop. It rights itself in a moment. */
  private tip(v: Vehicle, up: number): void {
    this.stir(v);
    v.mode = 2;
    v.tipUntil = this.now + TIP_SECONDS;
    v.vy = Math.max(v.vy, up);
  }

  /** Back onto its wheels with a hop: right where it is, or if it's stuck, on the nearest clear bit of ground. */
  private rightUp(v: Vehicle, stuck = false): void {
    const arena = this.arena!;
    const wedged = stuck || circlesOf(v, v.kind).some((c) => pushOut(arena, { x: c.x, y: v.y, z: c.z }, VEHICLES[v.kind].radius * 0.9));
    if (wedged) {
      Object.assign(v, clearSpot(arena, v, v.kind, (x, z) => this.vehicles.some((o) => o !== v && vehiclesTouch({ ...v, x, z }, v.kind, o, o.kind))));
      v.y = Math.max(v.y, floorAt(arena, v.x, v.z, v.y));
    }
    Object.assign(v, { mode: 0, vx: 0, vz: 0, vy: Math.max(v.vy, 4), stuckAt: this.now, stuckSpot: { x: v.x, z: v.z } });
  }

  /** Shots, blasts and crashes wear one down. At 0 it breaks down in a puff of smoke, and everyone in it hops out unhurt. */
  private hurtVehicle(v: Vehicle, amount: number, by: string): void {
    if (this.phase !== 'play' || amount <= 0 || v.hp <= 0) return;
    this.stir(v);
    v.hp -= amount;
    if (by !== v.driver) {
      const key = `${by}>vehicle:${v.id}`;
      const hit = this.hits.get(key) ?? [by, `vehicle:${v.id}`, 0];
      hit[2] += amount;
      this.hits.set(key, hit);
    }
    if (v.hp > 0.001) return;
    v.hp = 0;
    for (const p of this.riders(v)) this.getOut(p, HOP_BROKEN);
    this.vehicles = this.vehicles.filter((o) => o !== v);
    this.broken.push(v.id);
    this.breakdowns.push([v.id, round(v.x), round(v.y), round(v.z)]);
  }

  /** A blast hurts every vehicle near it, shoves it away, and tips it over if it's right beside it. */
  private blastVehicles(x: number, y: number, z: number, reach: number, damageAt: (far: number) => number, by: string, shoves = true): void {
    for (const v of [...this.vehicles]) {
      if (this.isFriendly(by, v)) continue;
      const far = Math.min(...this.vehicleShapes(v).map((shape) => farFrom(shape, { x, y, z })));
      if (far > reach || !canSee(this.arena!, x, y + 0.2, z, v.x, v.y + 0.8, v.z)) continue;
      if (shoves) {
        const across = Math.hypot(v.x - x, v.z - z);
        const push = (BLAST_SHOVE * (1 - 0.6 * (far / reach))) / Math.sqrt(VEHICLES[v.kind].weight);
        if (across > 0.05) this.nudge(v, ((v.x - x) / across) * push, ((v.z - z) / across) * push);
        if (far < TIP_BLAST && v.mode === 0) this.tip(v, 6);
      }
      this.hurtVehicle(v, damageAt(far), by);
    }
  }

  // --- The bubble gun ---

  /**
   * Bubbles wobble along until they touch something. A person or an alien who can be caught is; on
   * anything else, from a wall to the sasquatch, they just pop, and so they do in the end.
   */
  private moveBubbles(): void {
    const arena = this.arena!;
    const reach = SPECS.bubble.range / BUBBLE_SPEED;
    this.bubbles = this.bubbles.filter((b) => {
      const since = this.now - b.firedAt;
      const [x, y, z] = bubbleAt(b, Math.min(since, reach));
      const step = Math.hypot(x - b.x, y - b.y, z - b.z);
      if (step > 1e-6) {
        const [dx, dy, dz] = [(x - b.x) / step, (y - b.y) / step, (z - b.z) / step];
        // In two goes, so it can't slip past anyone.
        for (let i = 0; i < 2; i++) {
          const wall = rayHit(arena, b.x, b.y, b.z, dx, dy, dz, step / 2);
          b.x += dx * wall;
          b.y += dy * wall;
          b.z += dz * wall;
          if (this.bubbleTouches(b) || wall < step / 2 - 1e-6) {
            this.bursts.push([round(b.x), round(b.y), round(b.z), BUBBLE_RADIUS]);
            return false;
          }
        }
      }
      if (since < reach) return true;
      this.bursts.push([round(b.x), round(b.y), round(b.z), BUBBLE_RADIUS]);
      return false;
    });
  }

  /**
   * Whether a bubble has touched something here that stops it. If it's someone it can catch, it
   * does, and then it's round them instead. If they're in one already, that one pops too.
   */
  private bubbleTouches(b: Bubble): boolean {
    const touches = (shape: Shape) => isTouching(shape, b, BUBBLE_RADIUS);
    for (const p of this.players) {
      if (!p.alive || p.id === b.owner || this.isSafeFrom(b.owner, p) || !this.shapesOf(p).some(touches)) continue;
      if (p.caught) this.burst(p);
      else if (this.now >= p.bubbleSafe - 1e-6) this.catchPlayer(p, b);
      return true;
    }
    for (const a of this.aliens) {
      if (a.mode === 2 || !touches(this.alienShape(a))) continue;
      if (a.caught) this.burstAlien(a);
      else if (a.mode === 1 && this.now >= a.bubbleSafe - 1e-6) {
        a.falling = null;
        a.vy = 0;
        a.caught = { by: b.owner, at: this.now, from: a.y, lasts: lastsFor(this.arena!, a.x, a.y, a.z) };
        this.catches.push([b.owner, `alien:${a.id}`]);
      }
      return true;
    }
    // Touching a vehicle, it lifts the driver right out of the seat, and that rolls on without them. If it can't, it's the passenger.
    for (const v of this.vehicles) {
      if (this.isFriendly(b.owner, v) || !this.vehicleShapes(v).some(touches)) continue;
      const lifted = this.riders(v).find((p) => this.now >= p.bubbleSafe - 1e-6);
      if (lifted) this.catchPlayer(lifted, b);
      return true;
    }
    const still = (at: { x: number; y: number; z: number }, height: number, radius: number) => touches({ at: [at.x, at.y, at.z], height, radius });
    const g = this.pigeon;
    return this.gnomes.some((o) => o.mode !== 2 && still(o, GNOME_HEIGHT, GNOME_HIT_RADIUS))
      || (!!this.squatch && still(this.squatch, SQUATCH_HEIGHT, SQUATCH_RADIUS))
      || (!!g && isHittable(g) && still(g, PIGEON_HEIGHT, PIGEON_RADIUS))
      || this.animals.some((o) => still(o, ANIMALS[o.kind].height, ANIMALS[o.kind].radius))
      || (this.kraken?.tentacles.some((t) => partsOf(t).some((part) => still(part, part.height, KRAKEN_RADIUS))) ?? false);
  }

  /** A bubble catches someone: whatever they were doing stops, and up they go. */
  private catchPlayer(p: Fighter, { owner }: Bubble): void {
    this.dismount(p);
    p.caught = { by: owner, at: this.now, from: p.y, lasts: lastsFor(this.arena!, p.x, p.y, p.z, SIZE_SCALE[p.size]) };
    Object.assign(p, { falling: null, vy: 0, shove: [0, 0], gliding: false, rising: false, dropping: false, washed: 0, dance: 0, reloadAt: 0, slide: newSlide() });
    this.stopUsing(p);
    this.unhide(p);
    this.catches.push([owner, p.id]);
    const shooter = this.find(owner);
    if (!shooter) return;
    shooter.tally.bubbled++;
    shooter.tally.longest = Math.max(shooter.tally.longest, Math.hypot(shooter.x - p.x, shooter.y - p.y, shooter.z - p.z));
  }

  /** Floating up in a bubble, until it's all the way up or touches something. */
  private floatUp(p: Fighter): void {
    const { at, from, lasts } = p.caught!;
    const since = this.now - at;
    p.y = from + floatAt(Math.min(since, lasts));
    p.vy = 0;
    p.shove = [0, 0];
    if (since >= lasts - 1e-6) this.burst(p);
    if (p.inputUntil <= this.now) p.firing = p.aiming = p.wantSprint = p.wantCrouch = p.wantUse = false;
  }

  /** The bubble round someone pops, and they start to fall. */
  private burst(p: Fighter): void {
    if (!p.caught) return;
    const scale = SIZE_SCALE[p.size];
    this.bursts.push([round(p.x), round(p.y + middleOf(scale)), round(p.z), round(CATCH_RADIUS * scale)]);
    Object.assign(p, { falling: { by: p.caught.by, from: p.y }, caught: null, vy: 0, shove: [0, 0], bubbleSafe: this.now + CATCH_AGAIN, burstAt: this.now });
  }

  private burstAlien(a: Alien): void {
    if (!a.caught) return;
    this.bursts.push([round(a.x), round(a.y + ALIEN_HEIGHT / 2), round(a.z), CATCH_RADIUS]);
    Object.assign(a, { falling: { by: a.caught.by, from: a.y }, caught: null, vy: 0, bubbleSafe: this.now + CATCH_AGAIN, burstAt: this.now });
  }

  /**
   * Falling out of a bubble. Landing, on the ground or up on anything, hurts, and it's a hit from
   * whoever fired. The tsunami breaks the fall, and nobody's hurt once the fight is over.
   */
  private fallOut(p: Fighter, landed: boolean): void {
    const { by, from } = p.falling!;
    if (this.phase === 'play' && p.washed === 0 && !landed) return;
    p.falling = null;
    if (this.phase === 'play' && p.washed === 0) this.hurt(p, fallDamage(from - p.y), by, BUBBLE_GUN);
  }

  /** Moves an alien that's in a bubble, or notices it landing from one. Returns whether it's still stuck in it. */
  private floatAlien(a: Alien): boolean {
    // Its saucer beaming it back up gets it out of anything.
    if (a.mode === 2) a.caught = a.falling = null;
    if (a.falling && isGrounded(this.arena!, a)) {
      const { by, from } = a.falling;
      a.falling = null;
      this.hurtAlien(a, fallDamage(from - a.y), by);
    }
    if (!a.caught) return false;
    const since = this.now - a.caught.at;
    a.y = a.caught.from + floatAt(Math.min(since, a.caught.lasts));
    if (since >= a.caught.lasts - 1e-6) this.burstAlien(a);
    return true;
  }

  /** Drops fall until they land, slowly in low gravity, and then stay put. */
  private moveDrops(): void {
    const arena = this.arena!;
    const gravity = this.gravity();
    for (const d of this.drops) {
      // A ghost's gift falls through roofs and tree tops to the ground.
      const floorOf = () => (d.from === undefined ? floorAt(arena, d.x, d.z, d.y) : groundAt(arena, d.x, d.z));
      if (d.vy === 0 && d.vx === 0 && d.vz === 0 && floorOf() >= d.y - 0.01) continue;
      d.x += d.vx * DT;
      d.z += d.vz * DT;
      pushOut(arena, d, 0.3);
      const floor = floorOf();
      d.vy -= GRAVITY * gravity * DT;
      d.y += d.vy * DT;
      if (d.y > floor) continue;
      d.y = floor;
      d.vx = d.vy = d.vz = 0;
    }
  }

  // --- The magic mushroom ring ---

  /**
   * Sprouts the mushroom ring when it's due, lets people eat the small ones, grows eaten ones
   * back, wears off anyone's size when it's time, and clears the ring away once it has shrunk.
   */
  private sprout(): void {
    const arena = this.arena!;
    if (this.mushroomSince === null && this.playTime >= this.mushroomAt) {
      this.shrooms = sproutRing(arena, this.zone(), this.players, this.random);
      this.mushroomSince = this.playTime;
      this.mushroomAt = Infinity;
    }
    // Being tiny or giant wears off, ring or no ring.
    for (const p of this.players) {
      if (!p.size || this.now < p.sizeUntil - 1e-6) continue;
      p.size = 0;
      this.shrunk.push(p.id);
    }
    if (this.mushroomSince === null) return;
    const since = this.playTime - this.mushroomSince;
    if (areGone(since)) {
      this.shrooms = [];
      this.mushroomSince = null;
      return;
    }
    if (!areUp(since)) return;
    for (const m of this.shrooms) {
      if (m.kind !== 1) continue;
      if (m.backAt > 0) {
        if (this.playTime >= m.backAt - 1e-6) m.backAt = 0;
        continue;
      }
      const eater = this.players.find((p) => p.alive && !p.gliding && !p.rising && !p.caught && !p.hiding && !isAboard(p)
        && Math.hypot(p.x - m.x, p.z - m.z) < EAT_REACH && Math.abs(p.y - m.y) < 1.5);
      if (!eater) continue;
      // A new roll every time, and the clock starts over.
      eater.size = rollSize(this.random);
      eater.sizeUntil = this.now + SIZE_LASTS;
      m.backAt = this.playTime + SMALL_REGROW;
      this.munches.push([eater.id, eater.size, m.id]);
    }
  }

  /** The mushroom caps that bounce right now: only while the ring is fully up. */
  private caps(): Cap[] {
    if (this.mushroomSince === null || this.phase !== 'play' || !areUp(this.playTime - this.mushroomSince)) return [];
    return this.shrooms.filter((m) => m.kind === 0);
  }

  /** When the mushroom ring sprouted, in `at` units, until it has shrunk away; null otherwise. */
  private mushroomView(): number | null {
    if (this.mushroomSince === null || this.phase !== 'play') return null;
    return Math.round(this.madeAt - (this.playTime - this.mushroomSince) * 1000);
  }

  // --- The sasquatch ---

  /** Brings the sasquatch out when it's due, and lets it hunt. It never hurts or chases aliens. */
  private prowl(): void {
    const arena = this.arena!;
    if (!this.squatch && this.playTime >= this.squatchAt) {
      this.squatch = emerge(arena, this.zone(), this.players, this.now, this.random);
      this.squatchAt = Infinity;
    }
    const s = this.squatch;
    if (!s) return;
    const victim = moveSquatch(arena, s, this.noticedFrom(s), this.zone(), this.now, this.random);
    s.past.push([s.x, s.y, s.z]);
    if (s.past.length > Math.ceil(MAX_REWIND / DT) + 2) s.past.shift();
    if (!victim) return;
    this.swipes.push(victim.id);
    victim.tally.swipes++;
    // Knocked back, away from it, and a little up.
    const far = Math.hypot(victim.x - s.x, victim.z - s.z) || 1;
    const [ax, az] = far > 0.01 ? [(victim.x - s.x) / far, (victim.z - s.z) / far] : [Math.sin(s.yaw), Math.cos(s.yaw)];
    victim.shove = [ax * SQUATCH_SHOVE, az * SQUATCH_SHOVE];
    if (isGrounded(arena, victim, true)) victim.vy = SQUATCH_SHOVE_UP;
    this.hurt(victim, SQUATCH_DAMAGE, 'sasquatch', -1);
  }

  // --- The escaped zoo animals ---

  /** Lets the animals out when they're due, runs them about, bumps anyone in their way, and rounds them up in the end. */
  private stampede(): void {
    const arena = this.arena!;
    if (this.zooSince === null && this.playTime >= this.zooAt) {
      this.animals = breakOut(arena, this.zone(), this.players, this.now, this.random);
      this.zooSince = this.playTime;
      this.zooAt = Infinity;
    }
    if (this.zooSince === null || this.animals.length === 0) return;
    // The zookeepers round them up.
    if (this.playTime >= this.zooSince + ZOO_LASTS - 1e-6) {
      this.animals = [];
      return;
    }
    const zone = this.zone();
    const since = this.now - (this.playTime - this.zooSince);
    for (const a of this.animals) {
      const spec = ANIMALS[a.kind];
      for (const victim of moveAnimal(arena, a, this.players, zone, this.now, since, this.random)) {
        // Knocked back, away from it, and up: the gorilla tosses you.
        const far = Math.hypot(victim.x - a.x, victim.z - a.z);
        const [ax, az] = far > 0.01 ? [(victim.x - a.x) / far, (victim.z - a.z) / far] : [Math.sin(a.yaw), Math.cos(a.yaw)];
        victim.shove = [victim.shove[0] + ax * spec.shove, victim.shove[1] + az * spec.shove];
        if (isGrounded(arena, victim, true)) victim.vy = Math.max(victim.vy, spec.shoveUp);
        this.bumps.push([a.id, victim.id]);
        this.hurt(victim, spec.damage, 'zoo', -1, ZOO_LEAVES);
      }
      a.past.push([a.x, a.y, a.z]);
      if (a.past.length > Math.ceil(MAX_REWIND / DT) + 2) a.past.shift();
    }
  }

  /** Something hit a zoo animal: it doesn't hurt, but it runs off away from it. */
  private spookAnimal(a: Animal, by: string, from: { x: number; z: number }): void {
    spook(a, from, this.now, this.random);
    if (!this.spooks.some(([id, who]) => id === a.id && who === by)) this.spooks.push([a.id, by]);
  }

  /** Seconds left before the zookeepers round the animals up, while they're on the loose; null otherwise. */
  private zooLeft(): number | null {
    if (this.zooSince === null || this.animals.length === 0 || this.phase !== 'play') return null;
    return round(Math.max(0, this.zooSince + ZOO_LASTS - this.playTime));
  }

  /** Something hit the sasquatch, and did nothing. */
  private shrug(by: string, x: number, y: number, z: number): void {
    if (this.shrugs.length < 6) this.shrugs.push([by, round(x), round(y), round(z)]);
  }

  // --- The giant pigeon ---

  /** Brings the pigeon in when it's due, lets it flap, and sends out its gusts. */
  private roost(): void {
    const arena = this.arena!;
    if (!this.pigeon && this.playTime >= this.pigeonAt) {
      const people = this.players.filter((p) => p.alive);
      this.pigeon = swoopIn(arena, this.zone(), people, this.now, this.random);
      this.pigeonAt = Infinity;
    }
    const g = this.pigeon;
    if (!g) return;
    const what = movePigeon(g, this.now, this.random);
    if (what === 'gone') {
      this.pigeon = null;
      return;
    }
    g.past.push([g.x, g.y, g.z]);
    if (g.past.length > Math.ceil(MAX_REWIND / DT) + 2) g.past.shift();
    if (what !== 'gust') return;
    this.flapped = true;
    // Everyone near enough, and not behind a wall from it, is blown away from it across the ground.
    const chest = g.y + PIGEON_HEIGHT / 2;
    for (const p of this.players) {
      if (!p.alive) continue;
      const push = gustAt(Math.hypot(p.x - g.x, p.y + 1 - chest, p.z - g.z));
      if (push <= 0 || !canSee(arena, g.x, chest, g.z, p.x, p.y + 1, p.z)) continue;
      const across = Math.hypot(p.x - g.x, p.z - g.z);
      const [ax, az] = across > 0.3 ? [(p.x - g.x) / across, (p.z - g.z) / across] : [Math.sin(g.yaw), Math.cos(g.yaw)];
      p.shove = [p.shove[0] + ax * push, p.shove[1] + az * push];
      this.gusts.push(p.id);
    }
  }

  /** Being shot scares the pigeon. Enough of it and it panics, flies off, and drops its loot. */
  private hurtPigeon(amount: number, by: string): void {
    const g = this.pigeon;
    if (!g || !isHittable(g) || amount <= 0) return;
    g.hp -= amount;
    const key = `${by}>pigeon`;
    const hit = this.hits.get(key) ?? [by, 'pigeon', 0];
    hit[2] += amount;
    this.hits.set(key, hit);
    if (g.hp > 0.001) return;
    g.hp = 0;
    leave(g, this.now, 3);
    // A pile of loot tumbles down onto the street below where it sat.
    pigeonLoot(this.random).forEach((kind, i, all) => {
      const a = (i / all.length) * Math.PI * 2;
      const spot = nearestFree(this.arena!, g.loot.x + Math.sin(a) * 1.6, g.loot.z + Math.cos(a) * 1.6, 0.6);
      this.drops.push({ id: this.nextId++, kind, x: spot.x, y: groundAt(this.arena!, spot.x, spot.z), z: spot.z, vx: 0, vy: 0, vz: 0, until: this.now + DROP_LASTS });
    });
  }

  // --- The garden gnomes ---

  /** Wakes the gnomes when they're due, waddles them after people, pops them on whoever they reach, and freezes the rest in the end. */
  private uprising(): void {
    const arena = this.arena!;
    if (this.gnomeSpots.length === 0 && this.playTime >= this.gnomeAt) {
      this.gnomes = wakeGnomes(arena, this.zone(), this.players, this.now, this.random);
      this.gnomeSpots = this.gnomes.map((g) => g.id);
      // Nothing to wake (no lawns left in the zone): it just doesn't happen.
      this.gnomeAt = this.gnomes.length > 0 ? this.playTime : Infinity;
    }
    if (this.gnomes.length === 0) return;
    if (this.playTime >= this.gnomeAt + GNOME_LASTS) for (const g of this.gnomes) freeze(g);
    for (const g of [...this.gnomes]) {
      if (g.mode === 2) continue;
      const victim = moveGnome(arena, g, this.noticedFrom(g), this.now);
      g.past.push([g.x, g.y, g.z]);
      if (g.past.length > Math.ceil(MAX_REWIND / DT) + 2) g.past.shift();
      if (!victim) continue;
      // It pops on them in a burst of confetti, and knocks them back a little, away from it.
      this.gnomes = this.gnomes.filter((o) => o !== g);
      this.confetti.push(['gnome', round(g.x), round(g.y), round(g.z)]);
      const far = Math.hypot(victim.x - g.x, victim.z - g.z);
      const [ax, az] = far > 0.01 ? [(victim.x - g.x) / far, (victim.z - g.z) / far] : [Math.sin(g.yaw), Math.cos(g.yaw)];
      victim.shove = [victim.shove[0] + ax * GNOME_SHOVE, victim.shove[1] + az * GNOME_SHOVE];
      if (isGrounded(arena, victim, true)) victim.vy = Math.max(victim.vy, GNOME_SHOVE_UP);
      this.hurt(victim, GNOME_DAMAGE, 'gnome', -1);
    }
    spreadOut(this.gnomes);
  }

  /** Gnomes have no shield or armor. A shot one pops in confetti, and sometimes leaves a pickup. */
  private hurtGnome(g: Gnome, amount: number, by: string): void {
    if (g.mode === 2 || amount <= 0 || !this.gnomes.includes(g)) return;
    g.hp -= amount;
    const key = `${by}>gnome:${g.id}`;
    const hit = this.hits.get(key) ?? [by, `gnome:${g.id}`, 0];
    hit[2] += amount;
    this.hits.set(key, hit);
    if (g.hp > 0.001) return;
    this.gnomes = this.gnomes.filter((o) => o !== g);
    this.confetti.push([by, round(g.x), round(g.y), round(g.z)]);
    const popper = this.find(by);
    if (popper) popper.tally.gnomes++;
    const kind = gnomeDrop(this.random);
    if (kind) this.drops.push({ id: this.nextId++, kind, x: g.x, y: g.y, z: g.z, vx: 0, vy: 0, vz: 0, until: this.now + DROP_LASTS });
  }

  // --- The tsunami ---

  /**
   * Sounds the siren when it's due, rolls the wave in, washes along everyone and everything low
   * down at its front, and dumps them in a tumbling heap when it stops. It never hurts anyone.
   */
  private flood(): void {
    const arena = this.arena!;
    if (!this.tsunami && this.playTime >= this.tsunamiAt) {
      this.tsunami = { side: tsunamiSide(this.random), since: this.playTime };
      this.tsunamiAt = Infinity;
    }
    const wave = this.tsunami;
    if (!wave) return;
    const since = this.playTime - wave.since;
    const stage = tsunamiStage(since);
    if (stage >= 2) {
      this.dump();
      if (stage === 3) this.tsunami = null;
      return;
    }
    if (stage === 0) return;
    const front = frontAt(since);
    for (const p of this.players) {
      if (!p.alive || p.gliding || p.caught || isAboard(p)) continue;
      if (p.washed !== 1 && isCaught(wave.side, front, p)) {
        p.washed = 1;
        this.washes.push(p.id);
        p.tally.washes++;
      }
      if (p.washed !== 1) continue;
      // Bounced up off a pad, snagged behind something, or washed up a hill: the wave lets go.
      if (p.rising || !carry(arena, p, wave.side, front) || groundAt(arena, p.x, p.z) >= TSUNAMI_DEPTH) this.release(p);
    }
    // Vehicles bob along with it, everyone in them and all.
    for (const v of this.vehicles) {
      if (v.mode !== 1 && isCaught(wave.side, front, v)) {
        this.stir(v);
        Object.assign(v, { mode: 1, vx: 0, vz: 0 });
        for (const p of this.riders(v)) {
          this.washes.push(p.id);
          p.tally.washes++;
        }
      }
      if (v.mode !== 1) continue;
      v.yaw += WASH_SPIN * DT;
      if (!carry(arena, v, wave.side, front, VEHICLES[v.kind].radius) || groundAt(arena, v.x, v.z) >= TSUNAMI_DEPTH) this.tip(v, TSUNAMI_POP);
    }
    for (const d of this.drops) {
      if (!d.washed && isCaught(wave.side, front, d)) d.washed = true;
      if (d.washed && (!carry(arena, d, wave.side, front, 0.3) || groundAt(arena, d.x, d.z) >= TSUNAMI_DEPTH)) this.releaseDrop(d);
    }
    if (this.chest) {
      const c = { ...this.chest, y: groundAt(arena, this.chest.x, this.chest.z) };
      if (!this.chestWashed && isCaught(wave.side, front, c)) this.chestWashed = true;
      if (this.chestWashed) {
        if (!carry(arena, c, wave.side, front, 1.2) || groundAt(arena, c.x, c.z) >= TSUNAMI_DEPTH) this.chestWashed = false;
        this.chest = { x: c.x, z: c.z };
      }
    }
  }

  /** The wave has stopped: everyone and everything it was carrying tumbles out where it is. */
  private dump(): void {
    for (const p of this.players) if (p.washed === 1) this.release(p);
    for (const v of this.vehicles) if (v.mode === 1) this.tip(v, TSUNAMI_POP);
    for (const d of this.drops) if (d.washed) this.releaseDrop(d);
    if (this.chestWashed) {
      this.chestWashed = false;
      this.chest = this.chest && nearestFree(this.arena!, this.chest.x, this.chest.z, 1.2);
    }
  }

  /** Let go by the wave: thrown up a little, and tumbling for a moment. */
  private release(p: Fighter): void {
    if (p.washed !== 1) return;
    p.washed = 2;
    p.tumbleUntil = this.now + TSUNAMI_TUMBLE;
    if (!p.rising) p.vy = Math.max(p.vy, TSUNAMI_POP);
  }

  /** A drop let go by the wave pops up a little and falls back down. */
  private releaseDrop(d: Drop): void {
    d.washed = false;
    d.vy = Math.max(d.vy, TSUNAMI_POP * 0.6);
  }

  /** When the siren sounded, in `at` units, and the side the wave comes from, until a moment after it's over. */
  private tsunamiView(): [number, number] | null {
    const wave = this.tsunami;
    if (!wave || this.phase !== 'play') return null;
    const since = this.playTime - wave.since;
    return [Math.round(this.madeAt - since * 1000), round(wave.side)];
  }

  // --- The kraken ---

  /**
   * Wakes the kraken when it's due, sways its tentacles, slams them down on the sand, and puts it
   * back to sleep after KRAKEN_LASTS. A slam never counts as anyone's knockout.
   */
  private lurk(): void {
    const arena = this.arena!;
    if (!this.kraken && this.playTime >= this.krakenAt) {
      this.kraken = wake(this.now, this.playTime, this.random, () => this.nextId++);
      this.krakenAt = Infinity;
    }
    const kraken = this.kraken;
    if (!kraken) return;
    if (this.playTime - kraken.since >= KRAKEN_LASTS) kraken.sleeping = true;
    for (const t of kraken.tentacles) {
      if (moveTentacle(arena, t, this.noticedFrom(t), this.now, kraken.sleeping, this.random) !== 'slam') continue;
      this.slams.push([round(t.tx), round(t.tz)]);
      this.blastVehicles(t.tx, groundAt(arena, t.tx, t.tz) + 0.3, t.tz, KRAKEN_SLAM_RADIUS, () => KRAKEN_DAMAGE, 'kraken');
      for (const p of this.players) {
        if (!isSlammed(t.tx, t.tz, p)) continue;
        // Knocked back away from where it landed, or inland if it landed right on them.
        const far = Math.hypot(p.x - t.tx, p.z - t.tz);
        const inland = Math.hypot(t.x, t.z) || 1;
        const [ax, az] = far > 0.3 ? [(p.x - t.tx) / far, (p.z - t.tz) / far] : [-t.x / inland, -t.z / inland];
        p.shove = [p.shove[0] + ax * KRAKEN_SHOVE, p.shove[1] + az * KRAKEN_SHOVE];
        if (isGrounded(arena, p, true)) p.vy = Math.max(p.vy, KRAKEN_SHOVE_UP);
        if (p.alive) p.tally.slams++;
        this.hurt(p, KRAKEN_DAMAGE, 'kraken', -1);
      }
    }
    if (kraken.sleeping && kraken.tentacles.every((t) => t.mode === 0)) this.kraken = null;
  }

  /** Being shot hurts a tentacle. Enough of it and it pulls back under the water for a while. */
  private hurtTentacle(t: Tentacle, amount: number, by: string): void {
    if (!isUp(t) || amount <= 0) return;
    t.hp -= amount;
    const key = `${by}>tentacle:${t.id}`;
    const hit = this.hits.get(key) ?? [by, `tentacle:${t.id}`, 0];
    hit[2] += amount;
    this.hits.set(key, hit);
    if (t.hp <= 0.001) retreat(t, this.now);
  }

  /** Seconds left before the kraken goes back to sleep, or 0 once it has, or null with no kraken. */
  private krakenLeft(): number | null {
    const kraken = this.kraken;
    if (!kraken || this.phase !== 'play') return null;
    return kraken.sleeping ? 0 : round(Math.max(0, kraken.since + KRAKEN_LASTS - this.playTime));
  }

  // --- The chicken rain ---

  /**
   * Starts the chicken rain when it's due, brings chickens down while it rains, struts them about,
   * lays and pops their eggs, and makes them vanish in the end. An egg never counts as anyone's knockout.
   */
  private rain(): void {
    const arena = this.arena!;
    if (this.chickenSince === null && this.playTime >= this.chickenAt) {
      this.chickenSince = this.nextChicken = this.playTime;
      this.chickenAt = Infinity;
    }
    if (this.chickenSince === null) return;
    const since = this.playTime - this.chickenSince;
    while (isRaining(since) && this.playTime >= this.nextChicken - 1e-6) {
      this.nextChicken += CHICKEN_EVERY;
      if (this.chickens.length >= CHICKEN_MOST) continue;
      this.chickens.push(dropChicken(arena, this.zone(), this.players, this.nextId++, this.now, since, this.random));
    }
    for (const c of [...this.chickens]) {
      if (this.now >= c.goAt) {
        this.chickens = this.chickens.filter((o) => o !== c);
        this.puffs.push([round(c.x), round(c.y), round(c.z)]);
        continue;
      }
      if (moveChicken(arena, c, this.noticedFrom(c), this.now, this.random) === 'egg' && this.eggs.length < EGG_MOST) {
        this.eggs.push(layEgg(c, this.nextId++, this.now));
      }
    }
    this.eggs = this.eggs.filter((e) => {
      if (this.now < e.popAt) return true;
      this.crack(e);
      return false;
    });
    if (since >= CHICKEN_LASTS && this.chickens.length === 0 && this.eggs.length === 0) this.chickenSince = null;
  }

  /** An egg pops: a small blast, like a weak rocket's, that hurts anyone near and not behind a wall. */
  private crack(e: Egg): void {
    const arena = this.arena!;
    const mid = e.y + 0.3;
    this.cracks.push([round(e.x), round(e.y), round(e.z)]);
    for (const p of this.players) {
      if (!p.alive) continue;
      const damage = eggDamage(Math.hypot(p.x - e.x, p.y + 1 - mid, p.z - e.z));
      if (damage <= 0 || !canSee(arena, e.x, mid, e.z, p.x, p.y + 1, p.z)) continue;
      p.tally.eggs++;
      this.hurt(p, damage, 'chicken', -1);
    }
    this.blastVehicles(e.x, mid, e.z, EGG_BLAST, eggDamage, 'chicken', false);
    this.startle(e.x, mid, e.z, EGG_BLAST * 2);
  }

  /** Every chicken on the ground within `reach` of a bang flaps off away from it. */
  private startle(x: number, y: number, z: number, reach: number): void {
    for (const c of this.chickens) {
      const far = Math.hypot(c.x - x, c.y - y, c.z - z);
      if (far > reach) continue;
      scare(c, far > 0.1 ? Math.atan2(c.x - x, c.z - z) : c.yaw, this.now);
    }
  }

  /** Seconds left before the last chickens vanish, or 0 once they have, while there's chicken rain; null otherwise. */
  private chickenLeft(): number | null {
    if (this.chickenSince === null || this.phase !== 'play') return null;
    return round(Math.max(0, this.chickenSince + CHICKEN_LASTS - this.playTime));
  }

  // --- The pirate ship ---

  /** Brings the ship in when it's due, sails it round, fires its cannons, and lands the cannonballs. */
  private sail(): void {
    const arena = this.arena!;
    if (!this.ship && this.playTime >= this.pirateAt) {
      this.chestDue = chestSpot(arena, this.zone(), this.random);
      this.ship = sailIn(this.chestDue, this.now);
      this.pirateAt = Infinity;
    }
    const ship = this.ship;
    if (ship) {
      const what = moveShip(ship, this.now, DT, this.random);
      if (what === 'gone') this.ship = null;
      if (what === 'anchored' && this.chestDue) {
        this.chest = this.chestDue;
        this.chestDue = null;
      }
      if (what === 'fire') {
        const count = volleySize(this.random);
        for (let i = 0; i < count; i++) {
          const to = aimCannon(arena, this.players.filter((p) => !p.hiding), this.chest, i === 0, this.random);
          this.cannonballs.push(fireCannon(this.nextId++, ship, to, this.now));
        }
      }
    }
    this.cannonballs = this.cannonballs.filter((ball) => {
      if (!moveCannonball(ball, this.now)) return true;
      this.splash(ball);
      return false;
    });
  }

  /** A cannonball lands: a splash-explosion like a small rocket blast. It never counts as anyone's knockout. */
  private splash(ball: Cannonball): void {
    const arena = this.arena!;
    const { x, y, z } = ball.to;
    this.booms.push([round(x), round(y), round(z), 'pirates']);
    for (const p of this.players) {
      if (!p.alive) continue;
      const far = Math.hypot(p.x - x, p.y + 1 - (y + 0.5), p.z - z);
      if (far > CANNON_BLAST || !canSee(arena, x, y + 0.5, z, p.x, p.y + 1, p.z)) continue;
      this.hurt(p, cannonDamage(far), 'pirates', -1);
    }
    this.blastVehicles(x, y + 0.5, z, CANNON_BLAST, cannonDamage, 'pirates');
  }

  /** Opens the treasure chest: a good weapon (one they haven't got, if it can) and full armor. */
  private openChest(p: Fighter): void {
    const weapon = chestWeapon(p.owned, this.random);
    this.giveGun(p, weapon, freshRounds(weapon));
    this.hold(p, weapon);
    p.tally.gear += Math.max(0, CHEST_ARMOR - p.armor);
    p.armor = Math.max(p.armor, CHEST_ARMOR);
    this.chest = null;
    this.looted = [p.id, weapon];
  }

  // --- The UFO and its aliens ---

  /** Brings the UFOs when they're due, moves them and the aliens along, and fires their lasers. */
  private invade(): void {
    const arena = this.arena!;
    if (this.ufos.length === 0 && this.playTime >= this.ufoAt) {
      // They all come at once, each to its own spot, and each brings its own share of the aliens.
      const zone = this.zone();
      for (const aliens of alienGroups(this.players.filter((p) => p.alive).length, this.ufoCount)) {
        const taken = this.ufos.map((u) => u.spot);
        this.ufos.push(arrive(arena, zone, this.now, this.random, { id: this.nextId++, aliens, taken }));
      }
      this.ufoAt = Infinity;
    }
    for (const ufo of this.ufos) {
      if (ufo.stage !== 1 || this.now < ufo.nextBeam || ufo.toBeam <= 0) continue;
      this.aliens.push(beamDown(ufo, this.nextId++, this.random));
      ufo.toBeam--;
      ufo.nextBeam = this.now + BEAM_EVERY;
    }
    const ufoOf = (a: Alien) => this.ufos.find((u) => u.id === a.ufo) ?? null;
    for (const alien of [...this.aliens]) {
      const aim = this.floatAlien(alien) ? null : moveAlien(arena, alien, this.noticedFrom(alien), ufoOf(alien), this.now, this.random);
      alien.past.push([alien.x, alien.y, alien.z]);
      if (alien.past.length > Math.ceil(MAX_REWIND / DT) + 2) alien.past.shift();
      if (!aim) continue;
      const [dx, dy, dz] = aim;
      const gun = [alien.x + dx * 0.6, alien.y + ALIEN_GUN + dy * 0.6, alien.z + dz * 0.6] as const;
      this.lasers.push({
        id: this.nextId++, x: gun[0], y: gun[1], z: gun[2],
        vx: dx * LASER_SPEED, vy: dy * LASER_SPEED, vz: dz * LASER_SPEED, until: this.now + LASER_LASTS,
      });
    }
    // Aliens beamed back up are gone once they reach their saucer.
    this.aliens = this.aliens.filter((a) => a.mode !== 2 || a.y < (ufoOf(a)?.y ?? 0) - 2);
    // Each UFO leaves on its own, once its own aliens are gone or its time is up.
    this.ufos = this.ufos.filter((u) => moveUfo(u, this.aliens.filter((a) => a.ufo === u.id), this.now));
  }

  /** Laser bolts fly straight, and stop at walls, the ground, or a person. */
  private moveLasers(): void {
    const arena = this.arena!;
    const STEPS = 2;
    const step = (LASER_SPEED * DT) / STEPS;
    this.lasers = this.lasers.filter((l) => {
      const [dx, dy, dz] = [l.vx / LASER_SPEED, l.vy / LASER_SPEED, l.vz / LASER_SPEED];
      for (let s = 0; s < STEPS; s++) {
        const wall = rayHit(arena, l.x, l.y, l.z, dx, dy, dz, step);
        l.x += dx * wall;
        l.y += dy * wall;
        l.z += dz * wall;
        const person = this.players.find((p) => p.alive && this.shapesOf(p).some((s) => isTouching(s, l, 0.15)));
        if (person) {
          this.hurt(person, LASER_DAMAGE, 'alien', -1);
          return false;
        }
        const vehicle = this.vehicles.find((v) => this.vehicleShapes(v).some((s) => isTouching(s, l, 0.15)));
        if (vehicle) {
          this.hurtVehicle(vehicle, LASER_DAMAGE, 'alien');
          return false;
        }
        if (wall < step - 1e-6) return false;
      }
      return l.until > this.now;
    });
  }

  /** Aliens have no shield or armor. A knocked-out one pops and leaves a pickup behind. */
  private hurtAlien(a: Alien, amount: number, by: string): void {
    if (a.hp <= 0 || amount <= 0 || !this.aliens.includes(a)) return;
    // A hit on the bubble it's in only pops that, however many pellets there were.
    if (by !== 'zone') {
      if (a.caught) this.burstAlien(a);
      if (a.burstAt >= this.now - 1e-6) return;
    }
    a.hp -= amount;
    if (by !== 'zone') {
      const key = `${by}>alien:${a.id}`;
      const hit = this.hits.get(key) ?? [by, `alien:${a.id}`, 0];
      hit[2] += amount;
      this.hits.set(key, hit);
    }
    if (a.hp > 0.001) return;
    this.aliens = this.aliens.filter((o) => o !== a);
    this.pops.push([by, round(a.x), round(a.y), round(a.z)]);
    const hunter = this.find(by);
    if (hunter) hunter.tally.aliens++;
    this.drops.push({
      id: this.nextId++, kind: alienDrop(this.random), x: a.x, y: a.y, z: a.z, vx: 0, vy: 0, vz: 0, until: this.now + DROP_LASTS,
    });
  }

  /**
   * Shields take hits first, then armor soaks up half of what's left. With `leaves`, it never
   * takes them below that much health, so it can't knock them out.
   */
  private hurt(p: Fighter, amount: number, by: string, weapon: number, leaves = 0): void {
    if (!p.alive || amount <= 0 || this.isMate(by, p)) return;
    // A hit on the bubble they're in only pops that, however many pellets there were.
    if (p.caught) this.burst(p);
    if (p.burstAt >= this.now - 1e-6) return;
    // A tiny shooter's shots are weaker, and giants take less from everything (see mushrooms.ts).
    const shooter = weapon >= 0 ? this.find(by) : undefined;
    amount *= SIZE_TAKES[p.size] * (shooter ? SIZE_DEALS[shooter.size] : 1);
    // Getting hit stops a dance, a disguise, and whatever they were using.
    p.dance = 0;
    this.unhide(p);
    this.stopUsing(p);
    p.tally.taken += amount;
    // A bubble's hit was noted when it caught them: by the time they land, anyone could be anywhere.
    if (shooter && shooter !== p && weapon !== BUBBLE_GUN) shooter.tally.longest = Math.max(shooter.tally.longest, Math.hypot(shooter.x - p.x, shooter.y - p.y, shooter.z - p.z));
    const shield = Math.min(p.shield, amount);
    p.shield -= shield;
    let left = amount - shield;
    const soak = Math.min(p.armor, left * ARMOR_SOAKS);
    p.armor -= soak;
    left -= soak;
    p.hp = leaves > 0 ? Math.max(Math.min(p.hp, leaves), p.hp - left) : p.hp - left;
    const key = `${by}>${p.id}`;
    const hit = this.hits.get(key) ?? [by, p.id, 0];
    hit[2] += amount;
    this.hits.set(key, hit);
    if (p.hp <= 0.001) this.fell(p, by, weapon);
  }

  // --- Knocked down (see teams.ts) ---

  /** Someone's out of health: out, or with a teammate still standing, only knocked down. */
  private fell(p: Fighter, by: string, weapon: number): void {
    if (this.players.some((o) => o.alive && areMates(o, p))) {
      this.knockDown(p, by, weapon);
      return;
    }
    this.knockOut(p, by, weapon);
    this.teamOut(p.team);
  }

  /** Down they go, to sit dizzy. They keep everything they carry, in case someone gets them up. */
  private knockDown(p: Fighter, by: string, weapon: number): void {
    this.unhide(p);
    this.getOut(p);
    Object.assign(p, {
      alive: false, down: true, downUntil: this.now + DOWN_SECONDS, downWeapon: weapon, helper: '', helped: 0, by, hp: 0, size: 0, sizeUntil: 0, rushUntil: 0,
      dance: 0, washed: 0, slide: newSlide(), reloadAt: 0, using: null, caught: null, falling: null, firing: false, aiming: false, gliding: false, rising: false,
    });
    this.downs.push([by, p.id, weapon]);
  }

  /** Teammates beside someone knocked down get them up; anyone nobody gets to in time is out. */
  private helpUp(): void {
    if (!this.teamed) return;
    // The last one standing on a team may have left the game.
    const standing = teamsStanding(this.players);
    for (const p of this.players) if (!standing.has(p.team) && p.place === 0) this.teamOut(p.team);
    for (const p of this.players) {
      if (!p.down) continue;
      // A bush doesn't help anyone up: that would give it away.
      const helpers = this.players.filter((o) => o.alive && areMates(o, p) && !o.gliding && !o.caught && !o.hiding && !isAboard(o) && o.washed === 0 && isBeside(o, p));
      const helper = helpers.find((o) => o.id === p.helper) ?? helpers[0];
      if (!helper) {
        p.helper = '';
        p.helped = 0;
        if (this.now >= p.downUntil - 1e-6) this.knockOut(p, p.by, p.downWeapon);
        continue;
      }
      p.helper = helper.id;
      p.helped += DT;
      p.downUntil += DT;
      if (p.helped < HELP_SECONDS - 1e-6) continue;
      this.getUp(p);
      helper.tally.helped++;
      this.ups.push([helper.id, p.id]);
    }
  }

  private getUp(p: Fighter): void {
    Object.assign(p, { alive: true, down: false, hp: HELP_HP, by: '', helper: '', helped: 0, shove: [0, 0], jump: false });
  }

  /** Nobody on this team is standing, so anyone still down is out too, and the whole team's place is settled. */
  private teamOut(team: number): void {
    if (team < 0) return;
    for (const p of this.players) if (p.down && p.team === team) this.knockOut(p, p.by, p.downWeapon);
    const place = teamsStanding(this.players).size + 1;
    for (const p of this.players) if (p.team === team) p.place = place;
  }

  private knockOut(p: Fighter, by: string, weapon: number): void {
    // If it was the zone, they were still hiding.
    this.unhide(p);
    this.getOut(p);
    p.disguise = null;
    p.alive = false;
    p.down = false;
    p.helper = '';
    p.helped = 0;
    p.size = 0;
    p.sizeUntil = 0;
    p.rushUntil = 0;
    p.dance = 0;
    p.washed = 0;
    p.slide = newSlide();
    p.reloadAt = 0;
    p.using = null;
    p.caught = p.falling = null;
    p.hp = 0;
    p.firing = false;
    if (!this.teamed) p.place = this.players.filter((o) => o.alive).length + 1;
    p.by = by;
    p.outAt = this.now;
    p.tally.lasted = this.playTime;
    // After the puff of smoke they come back as a ghost, unless they're a bot or it's a solo game.
    p.ghostAt = this.solo || this.noGhosts.has(p.id) ? Infinity : this.now + GHOST_DELAY;
    const killer = this.find(by);
    if (killer && killer !== p) killer.kills++;
    this.outs.push([by, p.id, weapon]);
    // Leave something useful behind: their best gun, if they found one, and some health. Never the
    // mallet. With limited ammo it's the best one with any left, and it has what's left in it.
    const guns = GUNS_RANKED.filter((i) => hasWeapon(p.owned, i));
    const best = (this.limited ? guns.findLast((i) => isUsable(p.owned, p.ammo, i)) : undefined) ?? guns.at(-1) ?? -1;
    const leave: PickupKind[] = best >= 0 ? [WEAPONS[best] as PickupKind, 'health'] : ['health'];
    // Tossed out either side, so they float further in low gravity.
    leave.forEach((kind, i) => {
      const side = i ? 1 : -1;
      const spot = { x: p.x + side * 1.2, y: p.y, z: p.z };
      pushOut(this.arena!, spot, 0.3);
      this.drops.push({
        id: this.nextId++, kind, ...spot, vx: side * DROP_TOSS, vy: DROP_POP, vz: 0, until: this.now + DROP_LASTS,
        ...(this.limited && WEAPONS[best] === kind ? { rounds: [...p.ammo[best]!] as Rounds } : {}),
      });
    });
  }

  /** The safe circle. With the storm off it's the whole map, and then some. */
  zone(): Zone {
    if (this.stormOff) return WHOLE_MAP;
    const t = this.phase === 'play' || this.phase === 'done' ? this.playTime : 0;
    let r = ZONE_START;
    let next = ZONE_START;
    let shrinking = false;
    let wait = 0;
    let hurts = ZONE_FINAL_HURTS;
    for (const [from, to, after, damage] of ZONE_STAGES) {
      if (t < from) {
        next = after;
        wait = from - t;
        hurts = damage;
        break;
      }
      if (t < to) {
        r = r + (after - r) * ((t - from) / (to - from));
        next = after;
        shrinking = true;
        hurts = damage;
        break;
      }
      r = next = after;
    }
    // The middle slides toward where it ends up as the circle shrinks, so each circle fits inside the last.
    const center = (radius: number) => {
      const share = 1 - radius / ZONE_START;
      return { x: this.zoneEnd.x * share, z: this.zoneEnd.z * share };
    };
    const now = center(r);
    const then = center(next);
    return { x: now.x, z: now.z, r, nx: then.x, nz: then.z, nr: next, shrinking, wait, hurts };
  }

  /** Seconds left of the disco storm while it's on, or 0. */
  discoLeft(): number {
    if (this.phase !== 'play' || this.playTime < this.discoAt || this.playTime >= this.discoEnds) return 0;
    return this.discoEnds - this.playTime;
  }

  private hurtOutsideZone(): void {
    const zone = this.zone();
    // In a disco storm the zone heals instead, and hurts nobody.
    const disco = this.discoLeft() > 0;
    if (this.stormOff) {
      // No storm to hurt anyone, and a disco storm has no outside, so it heals everyone.
      if (disco) for (const p of this.players) if (p.alive) discoHeal(p, DT);
      return;
    }
    for (const p of this.players) {
      if (!p.alive || Math.hypot(p.x - zone.x, p.z - zone.z) <= zone.r) continue;
      if (disco) {
        discoHeal(p, DT);
        continue;
      }
      // The zone goes straight through shields and armor.
      p.hp -= zone.hurts * DT;
      p.tally.taken += zone.hurts * DT;
      if (p.hp <= 0.001) this.fell(p, 'zone', -1);
    }
    // It hurts aliens too, but not in a disco storm.
    if (disco) return;
    for (const a of [...this.aliens]) {
      if (a.mode === 1 && Math.hypot(a.x - zone.x, a.z - zone.z) > zone.r) this.hurtAlien(a, zone.hurts * DT, 'zone');
    }
  }

  // --- The Use button ---

  /**
   * Holding Use next to something fills its ring, and uses it once that's full (see use.ts).
   * Letting go, walking away, shooting or being hit stops it. After that, or once it's done, you
   * have to let go before you can use anything again.
   */
  private useThings(p: Fighter): void {
    if (!p.wantUse) {
      p.using = null;
      p.useSpent = false;
      return;
    }
    if (p.useSpent) return;
    const thing = canUse(p) ? usableNear(p, this.usables(p)) : null;
    if (p.using && (thing?.kind !== p.using.kind || thing.id !== p.using.id)) {
      this.stopUsing(p);
      return;
    }
    if (!thing) return;
    p.using ??= { kind: thing.kind, id: thing.id, since: this.now };
    if (this.now < p.using.since + thing.seconds - 1e-6) return;
    this.stopUsing(p);
    if (thing.kind === 'loot') this.openLoot(p, thing.id);
    else if (thing.kind === 'drive' || thing.kind === 'take') this.getIn(p, thing.id);
    else if (thing.kind === 'hop') this.hopIn(p, thing.id);
    else this.getOut(p);
  }

  /** Everything Use works on for someone right now: in a vehicle, only getting out of it, or taking the wheel. */
  private usables(p: Fighter): Usable[] {
    const mine = this.vehicleOf(p);
    return mine ? [insideToUse(mine, p.passenger >= 0)] : [
      ...lootToUse(this.arena!, this.lootOpened), ...vehiclesToUse(this.vehicles, (id) => !this.teamed || this.isMate(id, p)),
    ];
  }

  private stopUsing(p: Fighter): void {
    if (!p.using) return;
    p.using = null;
    p.useSpent = true;
  }

  /** What they're using and how far along it is, for the ring. */
  private usingView(p: Fighter): State['players'][number]['using'] {
    if (!p.using) return null;
    const thing = this.usables(p).find((t) => t.kind === p.using!.kind && t.id === p.using!.id);
    if (!thing) return null;
    return [USE_KINDS.indexOf(p.using.kind), p.using.id, round(clamp((this.now - p.using.since) / thing.seconds, 0, 1))];
  }

  /** A loot box bursts open, and what's inside flies out all round it (see loot.ts). */
  private openLoot(p: Fighter, id: number): void {
    const box = this.arena!.loot[id]!;
    this.lootOpened.push(id);
    this.unboxed.push([p.id, id]);
    const things = lootInside(this.limited, this.random);
    const turn = this.random() * Math.PI * 2;
    things.forEach((kind, i) => {
      const angle = turn + (i / things.length) * Math.PI * 2;
      this.drops.push({
        id: this.nextId++, kind, x: box.x, y: box.y + LOOT_FROM, z: box.z,
        vx: Math.sin(angle) * LOOT_TOSS, vy: LOOT_POP, vz: Math.cos(angle) * LOOT_TOSS,
        until: this.now + DROP_LASTS, takeAfter: this.now + LOOT_WAIT,
      });
    });
  }

  private grabPickups(): void {
    const arena = this.arena!;
    for (const p of this.players) {
      // A bush doesn't pick things up.
      // Nor does anyone in a vehicle: they'd have to lean right out.
      if (!p.alive || p.gliding || p.caught || p.hiding || isAboard(p)) continue;
      const near = (x: number, y: number, z: number) => Math.hypot(p.x - x, p.z - z) < PICKUP_REACH && Math.abs(p.y - y) < 2;
      arena.pickups.forEach((spot, i) => {
        if (this.pickupBackAt[i]! > this.now || !near(spot.x, spot.y, spot.z) || !this.take(p, spot.kind)) return;
        this.pickupBackAt[i] = this.now + PICKUP_BACK_AFTER;
      });
      this.drops = this.drops.filter((d) => !(this.now >= (d.takeAfter ?? 0) - 1e-6 && near(d.x, d.y, d.z) && (d.kind === 'gift' ? this.openGift(p, d) : this.take(p, d.kind, d.rounds))));
      if (this.chest && near(this.chest.x, groundAt(arena, this.chest.x, this.chest.z), this.chest.z)) this.openChest(p);
    }
  }

  /** Opens a ghost's gift: it always opens, with whatever they need most (see giftFor in ghost.ts). */
  private openGift(p: Fighter, d: Drop): true {
    const inside = giftFor(p, MAX_HP, MAX_SHIELD, MAX_ARMOR);
    // It's best for the ghost's own team.
    const much = d.from !== undefined && this.isMate(d.from, p) ? TEAM_GIFT : 1;
    if (inside === 0) {
      p.hp = Math.min(MAX_HP, p.hp + GIFT_HEAL * much);
    } else if (inside === 1) {
      p.tally.gear += Math.min(MAX_SHIELD, p.shield + GIFT_SHIELD * much) - p.shield;
      p.shield = Math.min(MAX_SHIELD, p.shield + GIFT_SHIELD * much);
    } else if (inside === 2) {
      p.tally.gear += Math.min(MAX_ARMOR, p.armor + GIFT_ARMOR * much) - p.armor;
      p.armor = Math.min(MAX_ARMOR, p.armor + GIFT_ARMOR * much);
    } else {
      // A sugar rush: a full sprint bar, and free sprinting for a while.
      p.sprint.bar = 1;
      p.sprint.spent = false;
      p.sprint.rest = 0;
      p.rushUntil = this.now + GIFT_RUSH * much;
    }
    this.opened.push([p.id, d.from ?? '', inside, round(d.x), round(d.y), round(d.z)]);
    return true;
  }

  /** Hands over a gun with this much ammo. If they already have one, its ammo is added to theirs. */
  private giveGun(p: Fighter, weapon: number, [loaded, spare]: Rounds): void {
    const rounds = p.ammo[weapon]!;
    if (hasWeapon(p.owned, weapon)) rounds[1] += loaded + spare;
    else p.ammo[weapon] = [loaded, spare];
    p.owned |= 1 << weapon;
  }

  /** Picks up a gun. A new one is switched to, unless it's empty. With endless ammo, one they have already stays put. */
  private takeGun(p: Fighter, weapon: number, rounds: Rounds): boolean {
    const isNew = !hasWeapon(p.owned, weapon);
    if (!isNew && (!this.limited || total(rounds) <= 0)) return false;
    // With nothing else left to shoot, ammo for a gun they had brings it back out.
    const dry = !this.canShoot(p);
    this.giveGun(p, weapon, rounds);
    if (!this.limited || (total(rounds) > 0 && (isNew || dry))) this.hold(p, weapon);
    return true;
  }

  /** Some ammo for every gun they carry, or nothing if they don't have one. `boxes` is how many ordinary ammo boxes it's worth. */
  private takeAmmo(p: Fighter, boxes = 1): boolean {
    const guns = gunsCarried(p.owned);
    if (!this.limited || guns.length === 0) return false;
    const dry = !this.canShoot(p);
    for (const i of guns) p.ammo[i]![1] += ammoSpec(i)!.box * boxes;
    if (dry) this.hold(p, nextWeapon(p.owned, p.ammo));
    return true;
  }

  /** Whether they have a gun with anything left in it. */
  private canShoot(p: Fighter): boolean {
    return nextWeapon(p.owned, p.ammo) !== MALLET;
  }

  /** Uses a pickup, if it would do any good. `rounds` is what's in a gun someone left. */
  private take(p: Fighter, kind: PickupKind, rounds?: Rounds): boolean {
    if (kind === 'health' || kind === 'gift') {
      if (p.hp >= MAX_HP) return false;
      p.hp = Math.min(MAX_HP, p.hp + BOOST.health);
    } else if (kind === 'shield') {
      if (p.shield >= MAX_SHIELD) return false;
      p.tally.gear += Math.min(MAX_SHIELD, p.shield + BOOST.shield) - p.shield;
      p.shield = Math.min(MAX_SHIELD, p.shield + BOOST.shield);
    } else if (kind === 'armor') {
      if (p.armor >= MAX_ARMOR) return false;
      p.tally.gear += Math.min(MAX_ARMOR, p.armor + BOOST.armor) - p.armor;
      p.armor = Math.min(MAX_ARMOR, p.armor + BOOST.armor);
    } else if (kind === 'ammo') {
      return this.takeAmmo(p);
    } else if (kind === 'bigammo') {
      return this.takeAmmo(p, LOOT_AMMO);
    } else if (isDisguise(kind)) {
      // One at a time: a different one takes the old one's place.
      if (p.disguise === kind) return false;
      p.disguise = kind;
    } else {
      const weapon = WEAPONS.indexOf(kind);
      return this.takeGun(p, weapon, rounds ?? freshRounds(weapon));
    }
    return true;
  }

  /** At the end, whoever is still in shares first place. With teams it goes to the winning one, and anyone still down gets up. */
  private placeSurvivors(): void {
    if (this.teamed) {
      const best = this.bestTeams();
      const standing = [...teamsStanding(this.players)].map((team) => [team, this.teamToughness(team)] as const);
      for (const p of this.players) {
        const mine = standing.find(([team]) => team === p.team);
        if (best.includes(p.team)) p.place = 1;
        else if (mine) p.place = standing.filter(([, tough]) => tough > mine[1] + 1e-6).length + 1;
      }
      for (const p of this.players) if (p.down) this.getUp(p);
      return;
    }
    for (const p of this.players) if (p.alive) p.place = 1;
  }

  /**
   * When low gravity starts, in `at` units, from LOW_GRAVITY_NOTICE before it starts until a
   * moment after it's over, so browsers can change gravity at the same moment as the server.
   */
  private lowGravityView(): number | null {
    const since = this.playTime - this.lowGravityAt;
    if (this.phase !== 'play' || since < -LOW_GRAVITY_NOTICE || since > LOW_GRAVITY_LASTS + LOW_GRAVITY_EASE + 1) return null;
    return Math.round(this.madeAt - since * 1000);
  }

  /** What the other side is told about a player in disguise: that they're still in, and nothing more (see disguise.ts). */
  private hiddenView(p: Fighter): PlayerView {
    return {
      id: p.id, alive: true, hidden: true, x: 0, y: 0, z: 0, vy: 0, yaw: 0, pitch: 0, hp: 0, shield: 0, armor: 0, weapon: MALLET, owned: 0, ammo: [], reload: 0,
      using: null, firing: false, gliding: false, riding: false, kills: p.kills, place: 0, by: '', seen: 0, washed: 0, ghost: false, gift: 0, slime: 0, slimed: 0,
      dance: 0, sprinting: false, sprint: 0, sliding: false, size: 0, sizeLeft: 0, caught: null, rush: 0, disguise: null,
      team: p.team, down: 0, helper: '', help: 0, as: 0, driving: -1, passenger: -1,
    };
  }

  /** Whether `viewer` knows who and where someone is: always, unless they're in disguise and on nobody's side but their own. */
  private isKnownTo(viewer: string, p: Fighter): boolean {
    return !p.hiding || p.id === viewer || this.isMate(viewer, p);
  }

  /** The state as `viewer` is sent it. It's the same for everyone, but for people in disguise: only they and their team know who and where they are. */
  view(viewer = ''): State {
    return {
      phase: this.phase,
      at: Math.round(this.madeAt),
      clock: round(Math.max(0, this.phaseEnds - this.now)),
      votes: Object.fromEntries(this.votes),
      map: this.arena && { kind: this.arena.kind, seed: this.arena.seed },
      limited: this.limited,
      players: this.players.map((p): PlayerView => (!this.isKnownTo(viewer, p) ? this.hiddenView(p) : {
        id: p.id,
        alive: p.alive,
        x: round(p.x),
        y: round(p.y),
        z: round(p.z),
        vy: round(p.vy),
        yaw: round(p.yaw),
        pitch: round(p.pitch),
        hp: Math.ceil(Math.max(0, p.hp)),
        shield: Math.ceil(p.shield),
        armor: Math.ceil(p.armor),
        weapon: p.weapon,
        owned: p.owned,
        ammo: this.limited ? gunsCarried(p.owned).map((i) => [i, ...p.ammo[i]!]) : [],
        reload: p.reloadAt > 0 && this.phase === 'play' ? round(Math.max(0.01, p.reloadAt - this.now)) : 0,
        using: this.usingView(p),
        firing: p.alive && p.firing && !p.dance && !p.caught && this.phase === 'play',
        gliding: p.gliding,
        riding: p.riding,
        kills: p.kills,
        place: p.place,
        by: p.by,
        seen: p.seen,
        washed: p.washed,
        ghost: p.ghost,
        gift: p.ghost ? round(Math.max(0, p.giftAt - this.now)) : 0,
        slime: p.ghost ? round(Math.max(0, p.slimeAt - this.now)) : 0,
        slimed: p.alive ? round(Math.max(0, p.slimeSafe - this.now)) : 0,
        dance: p.dance,
        sprinting: p.alive && p.sprint.on,
        sprint: round(p.sprint.bar),
        sliding: p.alive && p.slide.on,
        size: p.size,
        sizeLeft: p.size ? round(Math.max(0, p.sizeUntil - this.now)) : 0,
        rush: p.alive ? round(Math.max(0, p.rushUntil - this.now)) : 0,
        caught: p.caught && [Math.round(this.madeAt - (this.now - p.caught.at) * 1000), round(p.caught.from), round(p.caught.lasts)],
        hidden: false,
        disguise: p.disguise && p.id === viewer
          ? [DISGUISES.indexOf(p.disguise), p.hiding?.id ?? 0, p.hiding ? DISGUISE_AGAIN : round(Math.max(0, p.disguiseAt - this.now))] : null,
        team: p.team,
        down: p.down ? round(Math.max(0.01, p.downUntil - this.now)) : 0,
        helper: p.helper,
        help: p.down ? round(Math.min(1, p.helped / HELP_SECONDS)) : 0,
        as: p.hiding?.id ?? 0,
        driving: p.driving,
        passenger: p.passenger,
      })),
      teams: this.teamMode === 'none' ? null : { mode: this.teamMode, off: !this.teamed },
      downs: this.downs,
      ups: this.ups,
      // In the order they were made, which says nothing about whose they are.
      props: this.players.flatMap((p) => (p.hiding ? [p.hiding] : [])).sort((a, b) => a.id - b.id)
        .map((h): PropView => [h.id, DISGUISES.indexOf(h.kind), round(h.x), round(h.y), round(h.z), round(h.yaw), ...(h.up ? [finely(h.up[0]), finely(h.up[2])] as const : [] as const)]),
      changes: this.changes,
      ride: this.rideView(),
      zone: this.stormOff ? null : this.arena && this.zone(),
      stormOff: this.stormOff,
      gone: this.pickupBackAt.flatMap((at, i) => (at > this.now ? [i] : [])),
      lootOpened: this.lootOpened,
      unboxed: this.unboxed,
      vehicles: this.vehicles.filter((v) => v.touched).map((v) => [
        v.id, round(v.x), round(v.y), round(v.z), round(v.yaw), round(v.vx), round(v.vz), round(v.steer), Math.ceil(v.hp), v.mode, v.driver, v.passenger,
      ]),
      broken: this.broken,
      rams: this.rams,
      crashes: this.crashes,
      breakdowns: this.breakdowns,
      honks: this.honks,
      drops: this.drops.map((d) => [d.id, PICKUPS.indexOf(d.kind), round(d.x), round(d.y), round(d.z)]),
      rockets: this.rockets.map((r) => {
        const speed = Math.hypot(r.vx, r.vy, r.vz) || 1;
        return [r.id, round(r.x), round(r.y), round(r.z), round(Math.atan2(r.vx, r.vz)), round(Math.asin(r.vy / speed))];
      }),
      bubbles: this.bubbles.map((b) => [b.id, round(b.x), round(b.y), round(b.z)]),
      catches: this.catches,
      bursts: this.bursts,
      shots: this.shots,
      hits: [...this.hits.values()].map(([by, on, damage]) => [by, on, Math.round(damage)]),
      swings: this.swings,
      bonks: this.bonks,
      booms: this.booms,
      scorches: this.scorches,
      ...this.ruins,
      cracked: this.cracked,
      outs: this.outs,
      ufos: this.ufos.map((u) => [u.id, round(u.x), round(u.y), round(u.z), u.stage]),
      aliens: this.aliens.map((a) => [a.id, round(a.x), round(a.y), round(a.z), round(a.yaw), Math.ceil(Math.max(0, a.hp)), a.caught ? 3 : a.mode]),
      lasers: this.lasers.map((l) => [
        l.id, round(l.x), round(l.y), round(l.z), round(Math.atan2(l.vx, l.vz)), round(Math.asin(l.vy / LASER_SPEED)),
      ]),
      pops: this.pops,
      squatch: this.squatch && [round(this.squatch.x), round(this.squatch.y), round(this.squatch.z), round(this.squatch.yaw), this.squatch.mode],
      swipes: this.swipes,
      pigeon: this.pigeon && [
        round(this.pigeon.x), round(this.pigeon.y), round(this.pigeon.z), round(this.pigeon.yaw), this.pigeon.stage,
        Math.ceil(Math.max(0, this.pigeon.hp)),
      ],
      gusts: this.gusts,
      gnomes: this.gnomes.map((g) => [g.id, round(g.x), round(g.y), round(g.z), round(g.yaw), g.mode]),
      gnomeSpots: this.gnomeSpots,
      confetti: this.confetti,
      flapped: this.flapped,
      ship: this.ship && [round(this.ship.x), round(this.ship.z), round(this.ship.yaw), this.ship.stage],
      cannonballs: this.cannonballs.map((b) => [
        b.id, round(b.x), round(b.y), round(b.z), round(b.to.x), round(b.to.y), round(b.to.z),
        round(Math.max(0, b.firedAt + CANNON_FLIGHT - this.now)),
      ]),
      chest: this.chest && [round(this.chest.x), round(this.chest.z)],
      looted: this.looted,
      disco: this.discoLeft() > 0 ? round(this.discoLeft()) : null,
      bounces: this.bounces,
      shrugs: this.shrugs,
      lowGravity: this.lowGravityView(),
      night: this.nightView(),
      mushrooms: this.mushroomView(),
      shrooms: this.shrooms.filter((m) => m.backAt === 0).map((m) => [m.id, m.kind, round(m.x), round(m.y), round(m.z)]),
      munches: this.munches,
      boings: this.boings,
      // Being back to normal size is nobody else's business while you're a bush.
      shrunk: this.shrunk.filter((id) => !this.find(id)?.hiding || this.isKnownTo(viewer, this.find(id)!)),
      tsunami: this.tsunamiView(),
      washes: this.washes,
      kraken: this.krakenLeft(),
      tentacles: this.phase === 'play' ? (this.kraken?.tentacles ?? []).filter((t) => t.mode !== 0).map((t) => [
        t.id, round(t.x), round(t.z), t.mode, round(this.now - t.since), round(t.tx), round(t.tz),
      ]) : [],
      slams: this.slams,
      chickenRain: this.chickenLeft(),
      chickens: this.chickens.map((c) => [c.id, round(c.x), round(c.y), round(c.z), round(c.yaw), c.mode]),
      zoo: this.zooLeft(),
      animals: this.animals.map((a) => [a.id, round(a.x), round(a.y), round(a.z), round(a.yaw), a.mode]),
      bumps: this.bumps,
      spooks: this.spooks,
      eggs: this.eggs.map((e) => [e.id, round(e.x), round(e.y), round(e.z), round(Math.max(0, e.popAt - this.now))]),
      cracks: this.cracks,
      puffs: this.puffs,
      slimes: this.slimes,
      gifts: this.gifts,
      opened: this.opened,
      // Only dances still going: one stopped in the same tick it started isn't worth a tune.
      dances: this.dances.filter(([id, dance]) => this.find(id)?.dance === dance),
      awards: this.phase === 'done' ? this.awards : [],
      solo: this.solo,
      test: Object.keys(this.test).length > 0,
    };
  }
}

/** Something shots can hit: a cylinder, standing at `at`, or a square block, `radius` from its middle to each side. */
interface Shape { at: readonly [number, number, number]; height: number; radius: number; square?: boolean; lean?: Leaning }
/** Something leaning on a slope is where it would be standing upright, tipped about its foot, with its sides pointing these ways (see lean.ts). */
interface Leaning { x: number; y: number; z: number; axes: readonly [Up, Up, Up] }

/** Every bit of something someone has turned into (see disguise.ts). */
export const shapesOfProp = ({ kind, x, y, z, up }: Pick<Prop, 'kind' | 'x' | 'y' | 'z' | 'up'>): Shape[] => {
  const lean = up && { x, y, z, axes: axesOf(up) };
  return bitsOf(kind).map((b) => ({ at: [x, y + b.up, z], height: b.height, radius: b.radius, ...(b.square ? { square: true } : {}), ...(lean ? { lean } : {}) }));
};
/** Where something is for a shape that leans, as if it were the shape that's upright. */
const uprightFor = (l: Leaning, x: number, y: number, z: number): [number, number, number] => {
  const [u, v, w] = withinOf(l, l.axes, x, y, z);
  return [l.x + u, l.y + v, l.z + w];
};
const besideOf = (shape: Shape, b: { x: number; y: number; z: number }) => {
  if (!shape.lean) return b;
  const [x, y, z] = uprightFor(shape.lean, b.x, b.y, b.z);
  return { x, y, z };
};

/** A bubble round someone whose feet are at `at`. */
const bubbleShape = ([x, y, z]: readonly [number, number, number], middle: number, radius: number): Shape => (
  { at: [x, y + middle - radius, z], height: radius * 2, radius }
);

/** Whether something this wide, here, touches a shape. */
const isTouching = (shape: Shape, where: { x: number; y: number; z: number }, wide: number) => {
  const b = besideOf(shape, where);
  return acrossTo(shape, b) < wide && b.y > shape.at[1] - wide && b.y < shape.at[1] + shape.height + wide;
};
/** How far something is from a shape's side, across the ground: 0 or less inside it. */
const acrossTo = ({ at, radius, square }: Shape, b: { x: number; z: number }) => (
  square ? Math.hypot(Math.max(0, Math.abs(at[0] - b.x) - radius), Math.max(0, Math.abs(at[2] - b.z) - radius)) : Math.hypot(at[0] - b.x, at[2] - b.z) - radius
);
/** How far something is from the nearest bit of a shape. */
const farFrom = (shape: Shape, where: { x: number; y: number; z: number }) => {
  const b = besideOf(shape, where);
  return Math.hypot(Math.max(0, acrossTo(shape, b)), Math.max(0, shape.at[1] - b.y, b.y - shape.at[1] - shape.height));
};

/** How tall a player is right now: about half height while sliding (see slide.ts), and scaled when tiny or giant (see mushrooms.ts). */
export const heightOf = (p: { slide: Slide; size: Size }) => (p.slide.on ? SLIDE_HEIGHT : HEIGHT) * SIZE_SCALE[p.size];
/** From a player's feet (or in a vehicle, their seat) to their eyes right now, where their shots start. */
export const eyeOf = (p: { slide: Slide; size: Size; passenger?: number }) => ((p.passenger ?? -1) >= 0 ? SEATED_EYE : p.slide.on ? SLIDE_EYE : EYE) * SIZE_SCALE[p.size];

/** How far along a ray it first touches a shape, or null if it misses. */
export function hitShape(eye: readonly [number, number, number], dir: readonly [number, number, number], { at, height, radius, square, lean }: Shape): number | null {
  if (lean) {
    const from = uprightFor(lean, ...eye);
    const to = uprightFor(lean, eye[0] + dir[0], eye[1] + dir[1], eye[2] + dir[2]);
    return hitShape(from, [to[0] - from[0], to[1] - from[1], to[2] - from[2]], { at, height, radius, ...(square ? { square } : {}) });
  }
  if (!square) return hitPerson(eye, dir, at, height, radius);
  let enter = 0;
  let exit = Infinity;
  for (const [o, d, min, max] of [
    [eye[0], dir[0], at[0] - radius, at[0] + radius], [eye[1], dir[1], at[1], at[1] + height], [eye[2], dir[2], at[2] - radius, at[2] + radius],
  ] as const) {
    if (Math.abs(d) < 1e-9) {
      if (o < min || o > max) return null;
      continue;
    }
    enter = Math.max(enter, Math.min((min - o) / d, (max - o) / d));
    exit = Math.min(exit, Math.max((min - o) / d, (max - o) / d));
  }
  return enter <= exit ? enter : null;
}

/**
 * How far along a ray it first touches a standing person, who is a cylinder from their
 * feet to the top of their head. Null if it misses.
 */
export function hitPerson(
  eye: readonly [number, number, number], dir: readonly [number, number, number], at: readonly [number, number, number],
  height = HEIGHT, radius = HIT_RADIUS,
): number | null {
  const [ox, oy, oz] = eye;
  const [dx, dy, dz] = dir;
  const fx = ox - at[0];
  const fz = oz - at[2];
  const flat = dx * dx + dz * dz;
  const c = fx * fx + fz * fz - radius * radius;
  let enter = 0;
  let exit = Infinity;
  if (flat > 1e-9) {
    const b = 2 * (fx * dx + fz * dz);
    const disc = b * b - 4 * flat * c;
    if (disc < 0) return null;
    enter = (-b - Math.sqrt(disc)) / (2 * flat);
    exit = (-b + Math.sqrt(disc)) / (2 * flat);
  } else if (c > 0) {
    return null;
  }
  // And between their feet and the top of their head.
  const bottom = at[1] - 0.1;
  const top = at[1] + height + 0.1;
  if (Math.abs(dy) > 1e-9) {
    const t0 = (bottom - oy) / dy;
    const t1 = (top - oy) / dy;
    enter = Math.max(enter, Math.min(t0, t1));
    exit = Math.min(exit, Math.max(t0, t1));
  } else if (oy < bottom || oy > top) {
    return null;
  }
  if (enter > exit || exit < 0) return null;
  return Math.max(0, enter);
}
