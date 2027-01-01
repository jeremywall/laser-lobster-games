import { BOT_DANCE_KO, BOT_DANCE_SAFE, BOT_DANCE_SECONDS, BOT_DANCE_WIN, DANCES } from './dances.ts';
import { BUBBLE_GUN, BUBBLE_SPEED } from './bubble.ts';
import { BOT_HIDE_CHANCE, BOT_HIDE_HURT, BOT_HIDE_SECONDS, BOT_POUNCE, BOT_SAW, bitsOf, DISGUISE_NOTICE, isDisguise } from './disguise.ts';
import { ammoSpec, isUsable, loadsLeft, nextWeapon, total } from './ammo.ts';
import { canSee, groundAt, HALF, isInside, nearestFree, SHORE } from './arena.ts';
import type { Arena } from './arena.ts';
import { GNOME_HEIGHT } from './gnomes.ts';
import type { Gnome } from './gnomes.ts';
import type { Alien } from './invasion.ts';
import type { Fighter, Match } from './match.ts';
import { isLow } from './gravity.ts';
import { sightIn } from './nightfall.ts';
import { angleTo, EYE, findWay, isGrounded, WALK_SPEED } from './physics.ts';
import { isHittable, PIGEON_HEIGHT } from './pigeon.ts';
import type { Pigeon } from './pigeon.ts';
import { CANNON_BLAST } from './pirates.ts';
import { EGG_BLAST } from './chickens.ts';
import { isUp, KRAKEN_SLAM_RADIUS, partsOf } from './kraken.ts';
import type { Tentacle } from './kraken.ts';
import { along, frontAt, TSUNAMI_DEPTH, TSUNAMI_END, TSUNAMI_SPEED, tsunamiStage } from './tsunami.ts';
import { RIDE_BOARD, RIDE_SECONDS, seatAt } from './ride.ts';
import { SLIDE_COST } from './slide.ts';
import { LOOT_OPEN_REACH } from './loot.ts';
import { areUp, SIZE_SCALE } from './mushrooms.ts';
import { areMates, HELP_LEVEL, HELP_SECONDS, isBeside } from './teams.ts';
import { CHOICES, hasGun, hasWeapon, isAmmo, MALLET, MAX_ARMOR, MAX_HP, MAX_SHIELD, SPECS, TICK_MS, WEAPONS } from './shared.ts';
import type { PickupKind, WeaponId } from './shared.ts';
import { Chauffeur } from './chauffeur.ts';
import { ENTER_REACH, ENTER_SPEED, forwardOf, isAboard, VEHICLES } from './vehicles.ts';
import type { Vehicle } from './vehicles.ts';

/**
 * A computer player. It looks for a gun, grabs gear, keeps inside the zone, and shoots at people
 * it can see, or bonks them with its mallet up close or when that's all it has. But it waits a
 * while before its first shot, pauses between bursts, and doesn't aim perfectly, so it's fun
 * rather than mean. With limited ammo it only shoots when it could hit, reloads when it's got a
 * moment, and looks for more when it's running low. It walks right past anyone in disguise, unless
 * it saw them change or comes close, and hides in one itself now and then. The host picks how good it is.
 * It jumps out of the way of vehicles (see vehicles.ts), and drives one now and then, mostly to get
 * back into the zone (see chauffeur.ts). On a team (see teams.ts),
 * it jumps off the giant pigeon after whoever it follows, stays fairly near them, hops in with one who's driving, and gets
 * teammates back up when it's safe.
 */

const DT = TICK_MS / 1000;
const THINK_EVERY = 0.25;
/** Seconds into the fight before its first shot, so everyone can grab some gear. */
const FIRST_SHOT: [number, number] = [15, 25];
/** It jumps off the giant pigeon at a moment of its own, and picks somewhere to land this far off to one side of there (it can float about 90). */
const LAND_OUT: [number, number] = [15, 65];
/** It lands by a gun if there's one within this distance of the place it picked. */
const LAND_GUN = 25;
/** It lands at least this far in from the edge of the map. */
const LAND_EDGE = 15;
/** How long it shoots for before a rest, in seconds. */
const BURST: [number, number] = [0.8, 1.8];

/** How good the bots are: the host picks it in the lobby (`botSkill` in manifest.ts). */
export type BotSkill = 'easy' | 'normal' | 'hard';
/**
 * What the skill changes: only how well they aim, how fast they react and how long they rest.
 * Their health, their damage and everything else about them is the same at every skill.
 */
export const BOT_SKILLS: Record<BotSkill, {
  /** Seconds of seeing someone before it starts shooting at them. */
  reaction: [number, number];
  /** Seconds between bursts. */
  rest: [number, number];
  /** How far off its aim starts, in radians... */
  wobbleStart: number;
  /** ...and how far off it still is after tracking someone a while. */
  wobbleBest: number;
}> = {
  easy: { reaction: [1.2, 2.2], rest: [1.8, 3.2], wobbleStart: 0.25, wobbleBest: 0.11 },
  normal: { reaction: [0.5, 1.1], rest: [0.8, 1.8], wobbleStart: 0.13, wobbleBest: 0.045 },
  hard: { reaction: [0.25, 0.55], rest: [0.35, 0.8], wobbleStart: 0.08, wobbleBest: 0.025 },
};
/** The skill the host picked, from the lobby's options. Anything it doesn't know is Normal. */
export function botSkillOf(options: Readonly<Record<string, string>>): BotSkill {
  const picked = options.botSkill;
  return picked === 'easy' || picked === 'hard' ? picked : 'normal';
}
/** It doesn't notice anyone further away than this. */
const SIGHT = 75;
/** How far it notices people right now, from how dark it is (see nightfall.ts). */
export const sightOf = (match: Pick<Match, 'darkness'>) => sightIn(match.darkness(), SIGHT);
/** It goes for pickups within this distance. */
const LOOT_REACH = 60;
/** With only its mallet (or nothing left to shoot), a gun this close comes before anything else but the zone. */
export const GUN_REACH = 120;
/** It switches to its mallet for someone this close, whatever else it's carrying. */
export const MALLET_CLOSE = 4;
/** With limited ammo, it looks for more once it has under this many full loads left, over all its guns... */
export const LOW_LOADS = 2;
/** ...and goes this far for an ammo box or another gun. */
const AMMO_REACH = 90;
/** It doesn't waste ammo on anyone further away than this. A gun that isn't here can hit whoever it can see. */
const SAVE_AMMO: Partial<Record<WeaponId, number>> = { smg: 50, shotgun: 24, bubble: 28 };
/** Nor when its aim is further off than this many units to the side of them, on top of the gun's own spread. */
const AIM_CLOSE = 1.2;
/** Resting between bursts, it reloads a gun with under this share of a full load, if they're at least this far away. */
const REST_RELOAD = 0.4;
const RELOAD_ROOM = 12;
/** It only shoots at things that can wait (the pigeon, a tentacle) while it has more full loads than this, to keep some for people. */
const KEEP_LOADS = 1;
/** It gets out its bubble gun (see bubble.ts) for someone this far away, if a bubble can catch them. */
export const BUBBLE_MIDDLE: [number, number] = [8, 26];
/** It likes to stand this far away while it blows bubbles. */
const BUBBLE_STAND = 15;
/** Bubbles are slow, so it aims this share of the way ahead of someone running, to where they'll be when it gets there. */
const BUBBLE_LEAD = 0.75;
/** The chance that it pops the bubble someone's floating up in. It makes up its mind once for each. */
export const BUBBLE_POP_CHANCE = 0.15;
/** Passing an ammo box, it picks it up unless it has this many. */
const ENOUGH = 5;
/** On its way to its first gun, it only stops to fight someone this close. */
const MALLET_FIGHT = 10;
/** Fighting with the mallet, it walks right up to this close... */
const MALLET_STAND = 2;
/** ...swings once they're this close, and leaves anyone this far above or below it alone. */
const MALLET_SWING = SPECS.mallet.range + 0.4;
const MALLET_LEVEL = 2.5;
/** It holds its ground with the mallet until a garden gnome is this close, so it can bonk it first. */
const GNOME_BONK_BACK_OFF = 1.7;
/** A ghost's gift always does some good (see ghost.ts), so it's worth a short detour within this distance, whatever its health. */
export const GIFT_DETOUR = 30;
/** Under this much health it's badly hurt, and goes for a real health pack before a gift. */
const BADLY_HURT = 50;
/** It opens a loot box this close (see loot.ts), if nobody it can see is this near to it, or to the box. */
const BOX_REACH = 45;
const BOX_ALONE = 30;
/** It stands this close to a box to open it. */
const BOX_STAND = LOOT_OPEN_REACH - 0.8;
/** If it still hasn't opened a box after this many seconds, it can't get to it, so it leaves it alone. */
const BOX_GIVE_UP = 15;
/** It sidesteps alien lasers heading its way from this close, when it notices them. */
const DODGE_REACH = 14;
/** The share of lasers it notices. */
const DODGE_SHARE = 0.6;
/** It runs from the sasquatch once it's this close. */
const FLEE_REACH = 20;
/** It gets out of the way of an escaped zoo animal heading for it from this close... */
const ZOO_DODGE = 8;
/** ...or right next to it, whichever way it's going. */
const ZOO_BACK_OFF = 3;
/** It gets out of the way of a vehicle going faster than this and heading for it, once it's this close... */
const VEHICLE_FAST = 4;
const VEHICLE_DODGE = 14;
/** ...or this close, if it's coming up behind it. */
const VEHICLE_BEHIND = 6;
/** It clears its path by this much. */
const VEHICLE_CLEAR = 1.6;
/** Outside the zone, with at least this far to go, this is the chance that it takes a vehicle this close, if nobody it can see is this near. */
export const RIDE_CHANCE = 0.75;
const RIDE_TRIP = 25;
const RIDE_REACH = 45;
const RIDE_ALONE = 18;
/** Each time it picks somewhere new to wander, the chance that it goes for a spin instead. */
const SPIN_CHANCE = 0.2;
/** A trip lasts this long at most, in seconds. It gets out within this distance of where it's going, or with someone it can see this close, once it's in the zone. */
const RIDE_LASTS = 35;
const RIDE_THERE = 9;
const RIDE_FIGHT = 25;
/** It drives this far in from the edge of the safe circle before it gets out. */
const RIDE_IN = 10;
/** It doesn't bother with one that has less than this share of its health left. */
const RIDE_SOUND = 0.3;
/** If it still hasn't got in after this many seconds, or it got stuck in it, it leaves that one alone for this long. */
const BOARD_GIVE_UP = 12;
const RIDE_SKIP = 40;
/** It hops in with a teammate who's driving from this far away, and gets out after this long going nowhere. Then it walks for a while. */
const HOP_REACH = 16;
const HOP_BORED = 6;
const HOP_AGAIN = 12;
/** It shoots garden gnomes coming for it from this close... */
const GNOME_SHOOT = 30;
/** ...and backs away from any this close, so they don't reach it. */
const GNOME_BACK_OFF = 5;
/** With the giant pigeon perched this close, it goes out in front of it to shoot at it... */
const PIGEON_WATCH = 90;
/** ...to a spot this far out past where its loot will land, so the roof's edge doesn't hide it. */
const PIGEON_WATCH_FROM = 8;
/** It goes for the pirates' treasure chest from this far away, cannons or not. */
const CHEST_HUNT = 110;
/** It runs from where a cannonball will land once it's this close to the marker. */
const CANNON_DODGE = CANNON_BLAST + 2.5;
/** The share of cannonball markers it notices. */
const CANNON_NOTICE = 0.6;
/** It runs from a wobbling egg once it's this close to it. */
const EGG_DODGE = EGG_BLAST + 2.5;
/** With a tsunami coming, it heads for high ground if it's within this far of where the wave will stop, and isn't this far behind its front. */
const TSUNAMI_MARGIN = 8;
/** Climbing a hill to get away from the tsunami, it stops once the ground is this much higher than the water can reach. */
const HIGH_ENOUGH = 0.5;

/**
 * The nearest hill a bot can climb to get out of the tsunami's way: high enough at the top, and
 * far enough ahead of the wave's front to get up it in time. Null if there's none.
 */
function highGround(arena: Arena, me: Point, side: number, front: number): Point | null {
  let best: Point | null = null;
  let bestFar = Infinity;
  for (const hill of arena.hills) {
    if (hill.h < TSUNAMI_DEPTH + 2 * HIGH_ENOUGH) continue;
    const d = far(hill, me);
    // The wave gets there in (front - along) / speed; walking up takes about d / WALK_SPEED.
    if (front - along(side, hill.x, hill.z) < d * (TSUNAMI_SPEED / WALK_SPEED) * 0.8) continue;
    if (d < bestFar) [best, bestFar] = [hill, d];
  }
  return best;
}
/** It runs from where a tentacle is about to slam once it's this close to the shadow... */
const SLAM_DODGE = KRAKEN_SLAM_RADIUS + 2.5;
/** In a disco storm, it goes this far out past the safe circle's edge to heal, when it's hurt... */
const DISCO_DIP = 10;
/** ...and heads back in once the time left is under this much more than it needs to walk back, times 1.5. */
const DISCO_HURRY = 5;
/** It takes a bounce pad within this distance, when its goal is further than PAD_GOAL. */
const PAD_REACH = 35;
const PAD_GOAL = 45;
/** How far out of its way it'll go for a pad. */
const PAD_DETOUR = 10;
/** In low gravity a pad throws it much higher and further, so it takes one from further away, for shorter trips. */
const LOW_PAD_REACH = 50;
const LOW_PAD_GOAL = 25;
/** It grabs a small magic mushroom this close, when nothing better needs doing. */
const MUSHROOM_GRAB = 20;
/** Each time it picks somewhere new to wander, the chance it goes for a bounce on a mushroom cap this close instead. */
const CAP_CHANCE = 0.35;
const CAP_REACH = 35;

/**
 * Why it might sprint: to get back into the zone, to run from danger, to close in on someone
 * it's fighting, or to reach a teammate who's down. The share of times it does, for each.
 */
type Rush = 'zone' | 'flee' | 'chase' | 'help';
const SPRINT_CHANCE: Record<Rush, number> = { zone: 0.8, flee: 0.7, chase: 0.4, help: 0.9 };
/** It only starts a sprint with at least this much bar, so it doesn't stutter on a nearly empty one. */
const SPRINT_MIN = 0.35;
/** It sprints to close in on someone only when they're this much further than it likes. */
const CHASE_GAP = 12;
/**
 * Sprinting away from danger or back to the zone, the chance each tick that it slides (see
 * slide.ts): about once every 2 s of sprinting. It just taps crouch, and the slide runs on its own.
 */
const SLIDE_CHANCE = 0.025;

// On a team. It follows the nearest person on it, or with only bots, the first one standing.
/** It jumps off the giant pigeon this long after whoever it follows, in seconds, and lands this far from where they're heading. */
const FOLLOW_JUMP: [number, number] = [0.25, 1.1];
const FOLLOW_LAND = 9;
/** It goes back to them once they're this far away, and wanders within this far of them. */
export const TEAM_FAR = 40;
const TEAM_WANDER = 16;
/** It goes for a teammate who's down from this far away... */
const HELP_FROM = 90;
/** ...with nobody it can see this near to them or to itself. Once it's beside them it stays, unless someone's this close. */
const HELP_ALONE = 26;
const HELP_BRAVE = 9;
/** It stands this close to them. */
const HELP_STAND = 1.6;

interface Point { x: number; z: number }
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** Which guns it likes at each distance, best first. The bubble gun has its own rules, in `gunFor`. */
function favorites(distance: number): WeaponId[] {
  if (distance < 14) return ['flame', 'shotgun', 'smg', 'rpg'];
  if (distance < 22) return ['shotgun', 'smg', 'rpg', 'flame'];
  if (distance < 45) return ['smg', 'rpg', 'sniper', 'shotgun'];
  return ['sniper', 'rpg', 'smg'];
}

/** How far to either side of a vehicle's path isn't safe. */
const wideOf = (v: Vehicle) => VEHICLES[v.kind].radius + VEHICLE_CLEAR;

/** Whether someone (or an alien) is floating up in a bubble. */
const isCaught = (p: object): p is { id: string | number; caught: { at: number } } => 'caught' in p && p.caught !== null;

export class Bot {
  readonly id: string;
  readonly skill: BotSkill;
  private random: () => number;
  private now = 0;
  private play = 0;
  private voteAt: number;
  private nextThought = 0;
  private shootFrom: number;
  private target: Fighter | Alien | Gnome | Pigeon | Tentacle | null = null;
  private seenSince = 0;
  private reaction = 1;
  private burstUntil = 0;
  private restUntil = 0;
  private goal: Point | null = null;
  /** When it jumps off the giant pigeon, in seconds into the ride, once it has decided; and where it's floating down to, until it lands. */
  private jumpAt = Infinity;
  private landing: Point | null = null;
  private goalUntil = 0;
  private strafe = 1;
  private strafeUntil = 0;
  private checkAt = 2;
  private checkSpot: Point = { x: Infinity, z: 0 };
  private unstickUntil = 0;
  private unstickTurn = 1;
  private wobble: number;
  /** Knockouts it's seen, so it notices a new one. */
  private kills = 0;
  /** Dancing until then. */
  private danceUntil = 0;
  /** Whether it's had its chance to dance for winning. */
  private celebrated = false;
  /** Heading for safety, out of the zone. */
  private outside = false;
  /** With only its mallet, and on its way to a gun. */
  private hunting = false;
  /** The loot box it's going for (its place in the map's list), or -1, since when, and any it couldn't get to. */
  private box = -1;
  private boxSince = 0;
  private skipBoxes = new Set<number>();
  /** The teammate it's going to get back up, if there is one. */
  private helping: Fighter | null = null;
  /** Standing at that box with nothing to run from or fight, so it holds Use. */
  private atBox = false;
  /**
   * The vehicle it's going to get into (its place in the map's list), or -1, and since when; any it's
   * had enough of, and until when; and standing at it with nothing to run from, so it holds Use.
   */
  private boarding = -1;
  private boardingSince = 0;
  private skipRides = new Map<number, number>();
  private atRide = false;
  /** Whether it fancies driving back into the zone, this time out of it. */
  private rideKeen = false;
  /** Behind the wheel: which one it's in, who's steering, when it's had enough, and where it's off to for a spin. */
  private trip: { id: number; wheel: Chauffeur; until: number; spin: Point | null; stopping: number } | null = null;
  /** As a passenger, since when it has been going nowhere; and when it'll next hop in with someone. */
  private stillSince = 0;
  private hopAgainAt = 0;
  /** It has just picked somewhere new to wander, so it might hide instead. */
  private whim = false;
  /** The last bubble it made up its mind about popping: who's in it and since when, and whether it will. */
  private popping = { key: '', yes: false };
  /** While it hides in a disguise (see disguise.ts): until when. */
  private hideUntil = 0;
  /** Everyone in disguise it has made up its mind about: the id of what they are now, and whether it knows it's them. */
  private disguised = new Map<string, { id: number; knows: boolean }>();
  /** Why it's in a hurry this tick, if it is; and the last reason, and whether it chose to sprint for it. */
  private rush: Rush | null = null;
  private lastRush: Rush | null = null;
  private keen = false;

  constructor(id: string, random: () => number = Math.random, skill: BotSkill = 'normal') {
    this.id = id;
    this.skill = skill;
    this.random = random;
    this.voteAt = this.between(1, 4);
    this.shootFrom = this.between(...FIRST_SHOT);
    this.wobble = this.random() * 100;
  }

  private between(min: number, max: number) {
    return min + this.random() * (max - min);
  }

  think(match: Match): void {
    this.now += DT;
    if (match.phase === 'pick') {
      if (this.now > this.voteAt && !match.votes.has(this.id)) match.vote(this.id, Math.floor(this.random() * CHOICES.length));
      return;
    }
    const me = match.players.find((p) => p.id === this.id);
    if (me?.alive && match.phase === 'done') {
      this.celebrate(match, me);
      return;
    }
    if (!me?.alive || !match.arena || (match.phase !== 'ready' && match.phase !== 'play')) return;
    if (match.phase === 'play') this.play += DT;
    if (me.riding) {
      if (!this.landing) this.pickLanding(match, me);
      this.followDown(match, me);
      if (match.rideTime() >= this.jumpAt) match.jump(this.id);
      return;
    }

    if (me.driving >= 0) {
      this.takeTrip(match, me);
      return;
    }
    if (this.trip) {
      // Out again: it doesn't get straight back in.
      this.skipRides.set(this.trip.id, this.now + RIDE_SKIP);
      this.trip = null;
      this.hopAgainAt = this.now + HOP_AGAIN;
    }

    // Caught in a bubble, there's nothing to do but look about until it pops.
    if (me.caught) {
      this.danceUntil = 0;
      this.atBox = false;
      match.input(this.id, [0, 0], [me.yaw + Math.sin(this.now * 3 + this.wobble) * 0.15, -0.3], false, 0, match.madeAt);
      return;
    }

    // Sometimes it dances after knocking someone out, if nobody else is close.
    if (me.kills > this.kills) {
      this.kills = me.kills;
      const alone = !match.players.some((p) => p !== me && p.alive && !areMates(p, me) && !this.isFooled(p) && far(p, me) < BOT_DANCE_SAFE)
        && !match.players.some((p) => p.down && areMates(p, me));
      if (alone && this.random() < BOT_DANCE_KO) this.startDance(match);
    }
    if (this.now < this.danceUntil) {
      // Stood still dancing, until it's done or something stops it.
      if (me.dance) {
        match.input(this.id, [0, 0], [me.yaw, 0], false, 0, match.madeAt);
        return;
      }
      this.danceUntil = 0;
    }

    this.watchChanges(match, me);
    if (this.now >= this.nextThought) {
      this.nextThought = this.now + THINK_EVERY;
      this.plan(match, me);
      if (!me.hiding && this.wantsToHide(match, me)) {
        this.hideUntil = this.now + this.between(...BOT_HIDE_SECONDS);
        match.hide(this.id);
      }
    }
    // Hiding, it keeps dead still until it's had enough, or there's a reason to come out.
    if (me.hiding) {
      if (this.staysHidden(me)) {
        this.atBox = false;
        this.rush = null;
        match.input(this.id, [0, 0], [me.yaw, 0], false, 0, match.madeAt);
        return;
      }
      // It carries on as usual, and the first step it takes ends the disguise.
      this.hideUntil = 0;
      // Beside a teammate who's down it wouldn't take a step, so it hops out.
      if (this.helping) match.jump(this.id);
    }

    // Aim at the target with a wobble that settles down the longer it watches them.
    const target = this.target;
    let aim: [number, number] = [me.yaw, 0];
    let fire = false;
    if (target) {
      const watched = this.now - this.seenSince;
      const { wobbleStart, wobbleBest } = BOT_SKILLS[this.skill];
      const error = wobbleBest + (wobbleStart - wobbleBest) * Math.exp(-watched / 1.5);
      const t = this.now * 2.3 + this.wobble;
      const [leadX, leadZ] = me.weapon === BUBBLE_GUN ? this.lead(me, target) : [0, 0];
      const dx = target.x + leadX - me.x;
      const dz = target.z + leadZ - me.z;
      const chest = target === match.pigeon ? PIGEON_HEIGHT * 0.45 : match.aliens.includes(target as Alien) ? 0.8
        : match.gnomes.includes(target as Gnome) ? GNOME_HEIGHT * 0.5 : 'tx' in target ? 3 : this.chestOf(target as Fighter);
      const dy = target.y + chest - (me.y + EYE * SIZE_SCALE[me.size]);
      aim = [
        Math.atan2(dx, dz) + Math.sin(t) * error,
        Math.atan2(dy, Math.hypot(dx, dz)) + Math.sin(t * 1.3 + 2) * error * 0.6,
      ];
      fire = me.weapon === MALLET ? this.wantsToSwing(match, me, target, watched)
        : this.wantsToShoot(match, watched) && this.couldHit(match, me, target, aim, [Math.atan2(dx, dz), Math.atan2(dy, Math.hypot(dx, dz))]);
      if (fire && isCaught(target) && !this.willPop(target)) fire = false;
      if (!fire && this.now < this.restUntil && far(target, me) > RELOAD_ROOM) this.topUp(match, me, REST_RELOAD);
    }
    if (me.passenger >= 0) {
      // Someone else is driving, so all it does is shoot, and hop out when it's had enough.
      this.atBox = this.atRide = false;
      match.input(this.id, [0, 0], aim, fire, 0, match.madeAt, false, 0, false, false, !me.useSpent && this.hadEnough(match, me));
      return;
    }
    const move = this.steer(match, me, aim[0]);
    const sprint = this.wantsToSprint(me, fire);
    // Running away or back to the zone, it turns to face where it's going, so it can sprint there.
    if (sprint && this.rush !== 'chase' && (move[0] !== 0 || move[1] !== 0)) {
      aim = [Math.atan2(move[0], move[1]), 0];
      fire = false;
    }
    match.input(this.id, move, aim, fire, 0, match.madeAt, false, 0, sprint, this.wantsToSlide(me, sprint),
      // Stopped by a hit, it lets go for a moment and then tries again.
      (this.atBox || this.atRide) && !fire && !me.useSpent);
  }

  // --- Vehicles ---

  /** Whether it's far enough in from the edge of the next safe circle to stop driving for it. */
  private isIn(match: Match, at: Point): boolean {
    const zone = match.zone();
    return far(at, { x: zone.nx, z: zone.nz }) < Math.max(RIDE_THERE, zone.nr - RIDE_IN);
  }

  /** Behind the wheel: back into the zone, or off for a spin. If it isn't there to do either, or it's there, or stuck, it stops and gets out. */
  private takeTrip(match: Match, me: Fighter): void {
    const arena = match.arena!;
    const v = match.vehicleOf(me)!;
    this.atBox = this.atRide = false;
    const zone = match.zone();
    if (this.trip?.id !== v.id) {
      // It may only have been reaching for a loot box beside it.
      const meant = this.boarding === v.id;
      if (!meant && this.box >= 0) this.skipBoxes.add(this.box);
      this.trip = { id: v.id, wheel: new Chauffeur(), until: this.now + RIDE_LASTS, spin: null, stopping: 0 };
      if (meant && this.isIn(match, me)) {
        if (match.stormOff) this.trip.spin = this.anywhere(arena, 2);
        else {
          const angle = this.random() * Math.PI * 2;
          const out = (0.3 + 0.5 * this.random()) * Math.max(0, zone.nr - RIDE_IN);
          this.trip.spin = nearestFree(arena, zone.nx + Math.sin(angle) * out, zone.nz + Math.cos(angle) * out, 2);
        }
      }
    }
    this.box = this.boarding = -1;
    const { trip } = this;
    const inside = this.isIn(match, me);
    const goal = trip.spin ?? { x: zone.nx, z: zone.nz };
    const someone = () => match.players.some((p) => p !== me && p.alive && !isAboard(p) && !areMates(p, me) && !this.isFooled(p) && far(p, me) < RIDE_FIGHT
      && canSee(arena, me.x, me.y + EYE, me.z, p.x, p.y + 1.2, p.z));
    const done = trip.wheel.stuck || this.now > trip.until || far(goal, me) < RIDE_THERE || (inside && (!trip.spin || someone()));
    if (done && !trip.stopping) trip.stopping = this.now;
    if (trip.stopping) {
      // On the brakes first, unless there's no stopping it.
      const speed = forwardOf(v);
      const rolling = Math.hypot(v.vx, v.vz) > 4 && this.now < trip.stopping + 2;
      match.input(this.id, [0, 0], [v.yaw, 0], false, 0, match.madeAt, false, 0, false, false, !rolling && !me.useSpent, [0, rolling ? -Math.sign(speed) : 0]);
      return;
    }
    const drive = trip.wheel.drive(arena, v, v.kind, goal, this.now, (x, z) => match.vehicles.some((o) => o !== v && Math.hypot(o.x - x, o.z - z) < 3));
    match.input(this.id, [0, 0], [v.yaw, 0], false, 0, match.madeAt, false, 0, false, false, false, drive);
  }

  /** As a passenger, whether it's time to use Use: to take the wheel, or to get out, to help someone up or because it's going nowhere. */
  private hadEnough(match: Match, me: Fighter): boolean {
    const v = match.vehicleOf(me)!;
    if (Math.hypot(v.vx, v.vz) > 1.5 || this.stillSince === 0) this.stillSince = this.now;
    this.hopAgainAt = this.now + HOP_AGAIN;
    if (!v.driver) return true;
    const mate = this.helping;
    return this.now > this.stillSince + HOP_BORED || (!!mate && far(mate, me) < HOP_REACH && Math.hypot(v.vx, v.vz) < 6);
  }

  /** A teammate's vehicle close by, with room for it and slow enough to hop into, or null. */
  private mateDriving(match: Match, me: Fighter): Vehicle | null {
    if (me.team < 0 || this.now < this.hopAgainAt || isAboard(me)) return null;
    return match.vehicles.find((v) => v.driver && !v.passenger && v.mode === 0 && VEHICLES[v.kind].seats.length > 1 && far(v, me) < HOP_REACH
      && Math.hypot(v.vx, v.vz) <= ENTER_SPEED && Math.abs(v.y - me.y) < 2 && !this.isSkipped(v)
      && match.players.some((p) => p.id === v.driver && areMates(p, me))) ?? null;
  }

  private isSkipped(v: Vehicle): boolean {
    return this.now < (this.skipRides.get(v.id) ?? 0);
  }

  /** The nearest empty vehicle worth getting into, or null. */
  private rideNear(match: Match, me: Fighter, people: readonly Point[], reach: number): Vehicle | null {
    if (match.phase !== 'play' || isAboard(me) || me.gliding || people.some((p) => far(p, me) < RIDE_ALONE)) return null;
    let best: Vehicle | null = null;
    for (const v of match.vehicles) {
      if (v.driver || v.passenger || v.mode !== 0 || this.isSkipped(v) || v.hp < VEHICLES[v.kind].hp * RIDE_SOUND || Math.abs(v.y - me.y) > 3) continue;
      if (Math.hypot(v.vx, v.vz) <= ENTER_SPEED && far(v, me) < (best ? far(best, me) : reach)) best = v;
    }
    return best;
  }

  /** Heads for a vehicle's nearest side, to get in. It gives up on one it can't get to. */
  private board(v: Vehicle, me: Fighter, was: number): boolean {
    if (v.id !== was) this.boardingSince = this.now;
    else if (this.now - this.boardingSince > BOARD_GIVE_UP) {
      this.skipRides.set(v.id, this.now + RIDE_SKIP);
      return false;
    }
    const wide = VEHICLES[v.kind].radius + 1;
    const [x, z] = [Math.cos(v.yaw) * wide, -Math.sin(v.yaw) * wide];
    const sides = [{ x: v.x + x, z: v.z + z }, { x: v.x - x, z: v.z - z }];
    this.boarding = v.id;
    this.goal = far(sides[0]!, me) <= far(sides[1]!, me) ? sides[0]! : sides[1]!;
    this.goalUntil = this.now + 2;
    return true;
  }

  /**
   * Whether it holds crouch this tick. Now and then, sprinting away from danger or back to the
   * zone, it taps crouch to slide; never while chasing someone.
   */
  private wantsToSlide(me: Fighter, sprint: boolean): boolean {
    if (me.slide.on) return false;
    // Only with bar to spare, so a slide doesn't leave it too little to sprint on.
    if (!sprint || !me.sprint.on || this.rush === 'chase' || me.slide.cooldown > 0 || me.sprint.bar < SPRINT_MIN + SLIDE_COST) return false;
    if (this.random() >= SLIDE_CHANCE) return false;
    return true;
  }

  /**
   * Whether it asks to sprint this tick: only when it's in a hurry, and not every time. It
   * follows the same bar as everyone, and when the bar runs out it lets go, so it can press again
   * once it's refilled a bit. It never sprints while shooting, which would stop the sprint anyway.
   */
  private wantsToSprint(me: Fighter, fire: boolean): boolean {
    const rush = this.rush;
    if (rush !== this.lastRush) {
      this.lastRush = rush;
      this.keen = rush !== null && this.random() < SPRINT_CHANCE[rush];
    }
    if (!rush || !this.keen || me.sprint.spent || me.gliding || me.rising) return false;
    if (rush === 'chase' && fire) return false;
    // Mid-slide it keeps holding sprint, so it sprints on afterwards.
    return me.sprint.on || me.slide.on || me.sprint.bar >= SPRINT_MIN;
  }

  // --- Disguises ---

  /**
   * Makes up its mind about everyone in disguise. It knows who someone is if it saw them change
   * (they were in sight and in front of it, or it was already after them), or once it's right next
   * to them. Then it knows until they come out.
   */
  private watchChanges(match: Match, me: Fighter): void {
    for (const p of match.players) {
      if (p === me || areMates(p, me)) continue;
      if (!p.hiding) {
        this.disguised.delete(p.id);
        continue;
      }
      const inSight = () => canSee(match.arena!, me.x, me.y + EYE, me.z, p.x, p.y + 1.2, p.z);
      let mind = this.disguised.get(p.id);
      if (mind?.id !== p.hiding.id) {
        const facing = Math.abs(angleTo(me.yaw, Math.atan2(p.x - me.x, p.z - me.z))) < BOT_SAW;
        mind = { id: p.hiding.id, knows: this.target === p || (facing && far(p, me) < sightOf(match) && inSight()) };
        this.disguised.set(p.id, mind);
      }
      if (!mind.knows && far(p, me) < DISGUISE_NOTICE && inSight()) mind.knows = true;
    }
  }

  /** Whether someone's disguise has it fooled. */
  private isFooled(p: Fighter): boolean {
    return !!p.hiding && !this.disguised.get(p.id)?.knows;
  }

  /**
   * Whether to stop here and hide: it has a disguise ready, it's nowhere it has to leave, and nobody's
   * about. It's keener when it's badly hurt, and otherwise it's a whim, now and then.
   */
  private wantsToHide(match: Match, me: Fighter): boolean {
    const whim = this.whim;
    this.whim = false;
    if (match.phase !== 'play' || this.target || this.outside || this.hunting || this.helping || this.box >= 0 || !match.canHide(me)) return false;
    if (match.zone().shrinking) return false;
    return this.random() < (whim ? BOT_HIDE_CHANCE : me.hp < BADLY_HURT ? BOT_HIDE_HURT : 0);
  }

  /** Whether it goes on hiding, rather than coming out to fight someone close, to get back in the zone, or because it's bored. */
  private staysHidden(me: Fighter): boolean {
    if (this.now >= this.hideUntil || this.outside || this.helping) return false;
    return !this.target || far(this.target, me) > BOT_POUNCE;
  }

  /** How far up someone to aim: their chest, or the middle of something shorter they've turned into. */
  private chestOf(p: Fighter): number {
    if (isAboard(p)) return 0.85 * SIZE_SCALE[p.size];
    return p.hiding ? Math.min(1.1, bitsOf(p.hiding.kind)[0]!.height / 2) : 1.1 * SIZE_SCALE[p.size];
  }

  private startDance(match: Match): void {
    match.dance(this.id, 1 + Math.floor(this.random() * DANCES.length));
    this.danceUntil = this.now + this.between(...BOT_DANCE_SECONDS);
  }

  /** On the end-of-round screen: if it won, it usually dances, just once. */
  private celebrate(match: Match, me: Fighter): void {
    if (this.celebrated || me.dance) return;
    this.celebrated = true;
    if (match.winnerIds().includes(this.id) && this.random() < BOT_DANCE_WIN) this.startDance(match);
  }

  private wantsToShoot(match: Match, watched: number): boolean {
    if (match.phase !== 'play' || this.play < this.shootFrom || watched < this.reaction) return false;
    if (this.now < this.restUntil) return false;
    if (this.now < this.burstUntil) return true;
    if (this.burstUntil > 0 && this.now - this.burstUntil < 0.1) {
      this.restUntil = this.now + this.between(...BOT_SKILLS[this.skill].rest);
      this.burstUntil = 0;
      return false;
    }
    this.burstUntil = this.now + this.between(...BURST);
    return true;
  }

  /** With limited ammo, whether a shot now could hit: they're near enough for the gun, and its aim isn't way off. */
  private couldHit(match: Match, me: Fighter, target: Point, aim: [number, number], at: [number, number]): boolean {
    if (!match.limited) return true;
    const gun = WEAPONS[me.weapon]!;
    const d = far(target, me);
    if (d > (SAVE_AMMO[gun] ?? Infinity)) return false;
    return Math.hypot(angleTo(aim[0], at[0]), aim[1] - at[1]) < SPECS[gun].spread + Math.atan2(AIM_CLOSE, d);
  }

  /** Reloads the gun it's holding, if it has under this share of a full load. */
  private topUp(match: Match, me: Fighter, share: number): void {
    const spec = match.limited ? ammoSpec(me.weapon) : undefined;
    if (spec && me.ammo[me.weapon]![0] < spec.clip * share) match.reload(this.id);
  }

  /**
   * Whether it has a gun it can knock people out with: with limited ammo, one with anything left in
   * it. A bubble gun on its own isn't enough, so it keeps looking for another.
   */
  private isArmed(match: Match, me: Fighter): boolean {
    const owned = me.owned & ~(1 << BUBBLE_GUN);
    return match.limited ? nextWeapon(owned, me.ammo) !== MALLET : hasGun(owned);
  }

  /** How far ahead of someone running to aim a bubble, from how far they've come over the last few ticks. */
  private lead(me: Fighter, target: Point): [number, number] {
    const past = 'past' in target ? target.past as [number, number, number][] : [];
    const back = Math.min(4, past.length - 1);
    if (back <= 0) return [0, 0];
    const [x, , z] = past[past.length - 1 - back]!;
    const share = (far(target, me) / BUBBLE_SPEED) * BUBBLE_LEAD / (back * DT);
    return [(target.x - x) * share, (target.z - z) * share];
  }

  /** Whether it'll pop the bubble someone's in, rather than wait for it to drop them: only now and then. */
  private willPop(target: { id: string | number; caught: { at: number } | null }): boolean {
    const key = `${target.id}@${target.caught!.at}`;
    if (this.popping.key !== key) this.popping = { key, yes: this.random() < BUBBLE_POP_CHANCE };
    return this.popping.yes;
  }

  /**
   * The best gun it has for someone this far away: with limited ammo, one that's loaded and
   * reaches them if it can, else one it could reload. Undefined with nothing to shoot. At middle
   * range it's the bubble gun, if it's loaded and a bubble would catch them (`bubbles`).
   */
  private gunFor(match: Match, me: Fighter, distance: number, bubbles: boolean): number | undefined {
    if (bubbles && hasWeapon(me.owned, BUBBLE_GUN) && distance >= BUBBLE_MIDDLE[0] && distance <= BUBBLE_MIDDLE[1]
      && (!match.limited || me.ammo[BUBBLE_GUN]![0] > 0)) return BUBBLE_GUN;
    const guns = favorites(distance).map((w) => WEAPONS.indexOf(w)).filter((i) => hasWeapon(me.owned, i));
    if (!match.limited) return guns[0];
    const usable = guns.filter((i) => isUsable(me.owned, me.ammo, i));
    const reaches = (i: number) => distance <= (SAVE_AMMO[WEAPONS[i]!] ?? Infinity);
    const loaded = (i: number) => !ammoSpec(i) || me.ammo[i]![0] > 0;
    // Everything it has may be out of its list for this distance (a shotgun, far off), so there's nextWeapon.
    const any = nextWeapon(me.owned & ~(1 << BUBBLE_GUN), me.ammo);
    return usable.find((i) => loaded(i) && reaches(i)) ?? usable.find(reaches) ?? usable[0] ?? (any === MALLET ? undefined : any);
  }

  /** With nobody about, it reloads whatever isn't full: the gun it's holding first, then any that are empty. */
  private tidyUp(match: Match, me: Fighter): void {
    if (!match.limited || me.reloadAt > 0) return;
    const [loaded, spare] = me.ammo[me.weapon]!;
    const spec = ammoSpec(me.weapon);
    if (spec && loaded < spec.clip && spare > 0) {
      match.reload(this.id);
      return;
    }
    const empty = WEAPONS.findIndex((_, i) => i !== me.weapon && ammoSpec(i) && hasWeapon(me.owned, i) && me.ammo[i]![0] <= 0 && me.ammo[i]![1] > 0);
    // Holding an empty gun reloads it.
    if (empty >= 0) match.pickWeapon(this.id, empty);
  }

  /** Swings once at someone close enough, then rests as it would between bursts of shots. */
  private wantsToSwing(match: Match, me: Fighter, target: Point & { y: number }, watched: number): boolean {
    if (match.phase !== 'play' || this.play < this.shootFrom || watched < this.reaction || this.now < this.restUntil) return false;
    if (far(target, me) > MALLET_SWING || Math.abs(target.y - me.y) > MALLET_LEVEL || me.nextShot > match.now + DT + 1e-6) return false;
    this.restUntil = this.now + this.between(...BOT_SKILLS[this.skill].rest);
    return true;
  }

  // --- Deciding what to do ---

  /**
   * When to jump off the giant pigeon, and where to land. Everyone aboard has their own share of
   * the ride, so bots jump one by one, all along it, and each heads off to one side at random.
   */
  private pickLanding(match: Match, me: Fighter): void {
    const arena = match.arena!;
    const ride = match.ride!;
    const count = match.players.length;
    // Not the same bot first every game: the line it flies is random, so it says who starts.
    const turn = (match.players.indexOf(me) + Math.floor(Math.abs(ride.x0 * 100))) % count;
    this.jumpAt = RIDE_BOARD + 0.1 + ((turn + this.random()) / count) * (RIDE_SECONDS - RIDE_BOARD - 0.3);
    const from = seatAt(ride, this.jumpAt, me.seat);
    const guns = arena.pickups.filter((p) => (WEAPONS as string[]).includes(p.kind) && isInside(arena, p.x, p.z, LAND_EDGE));
    let spot: Point = from;
    for (let i = 0; i < 20; i++) {
      const way = from.yaw + (this.random() < 0.5 ? 1 : -1) * this.between(0.5, 2.6);
      const out = this.between(...LAND_OUT);
      spot = { x: from.x + Math.sin(way) * out, z: from.z + Math.cos(way) * out };
      if (isInside(arena, spot.x, spot.z, LAND_EDGE)) break;
      spot = from;
    }
    const gun = guns.reduce<Point | null>((best, g) => (far(g, spot) < (best ? far(best, spot) : LAND_GUN) ? g : best), null);
    this.landing = gun ?? nearestFree(arena, spot.x, spot.z, 1);
  }

  // --- On a team ---

  /** Who it sticks with: the nearest person on its team, or with only bots, the first one standing. Null if that's itself, or there's nobody. */
  private leaderOf(match: Match, me: Fighter): Fighter | null {
    const mates = match.players.filter((p) => p.alive && areMates(p, me));
    const people = mates.filter((p) => !match.bots.has(p.id));
    if (people.length > 0) return people.reduce((best, p) => (far(p, me) < far(best, me) ? p : best));
    const first = match.players.find((p) => p.alive && p.team === me.team);
    return me.team < 0 || first === me ? null : first ?? null;
  }

  /** On the giant pigeon, it waits for whoever it follows to jump, and then goes after them. */
  private followDown(match: Match, me: Fighter): void {
    const leader = this.leaderOf(match, me);
    if (!leader) return;
    if (leader.riding) this.jumpAt = Infinity;
    else if (this.jumpAt === Infinity) this.jumpAt = match.rideTime() + this.between(...FOLLOW_JUMP);
  }

  /** Where to land so it's near whoever it follows: a spot of its own to one side of them. */
  private landNear(match: Match, me: Fighter): Point | null {
    const leader = this.leaderOf(match, me);
    if (!leader || leader.riding) return null;
    const side = this.wobble;
    const spot = { x: leader.x + Math.sin(side) * FOLLOW_LAND, z: leader.z + Math.cos(side) * FOLLOW_LAND };
    return nearestFree(match.arena!, spot.x, spot.z, 1);
  }

  /**
   * A knocked-down teammate to go and get up: the nearest it can reach in time, when it's safe there
   * and on the way, unless someone else has it covered.
   */
  private mateToHelp(match: Match, me: Fighter, enemies: readonly (Point & { y: number })[]): Fighter | null {
    if (match.phase !== 'play') return null;
    const zone = match.zone();
    const downs = match.players.filter((p) => p.down && areMates(p, me)).sort((a, b) => far(a, me) - far(b, me));
    for (const p of downs) {
      const d = far(p, me);
      if (d > HELP_FROM || (p.helper !== me.id && d / WALK_SPEED > p.downUntil - match.now)) continue;
      // Right under them, or over them, it can't get any closer.
      if (d < HELP_STAND + 1 && Math.abs(p.y - me.y) > HELP_LEVEL) continue;
      // Someone's already with them, or another bot's nearer.
      if (p.helper !== me.id && match.players.some((o) => o !== me && o.alive && areMates(o, p) && far(o, p) < d && (o.id === p.helper || match.bots.has(o.id)))) continue;
      const room = isBeside(me, p) ? HELP_BRAVE : HELP_ALONE;
      if (enemies.some((e) => far(e, p) < room || far(e, me) < room)) continue;
      // Out in the zone it's only worth it with health to spare for the way there, the wait and the way back.
      const out = Math.max(0, far(p, zone) - zone.r);
      const inZone = out > 0 ? (d + out) / WALK_SPEED + HELP_SECONDS : 0;
      if (match.discoLeft() <= 0 && inZone * zone.hurts > me.hp - 25) continue;
      return p;
    }
    return null;
  }

  private plan(match: Match, me: Fighter): void {
    const arena = match.arena!;
    this.noticeIfStuck(match, me);
    // The nearest person or alien it can see: not so far at night.
    const sight = sightOf(match);
    const people = match.players.filter((p) => p !== me && p.alive && !areMates(p, me) && !this.isFooled(p) && far(p, me) < sight
      && canSee(arena, me.x, me.y + EYE, me.z, p.x, p.y + 1.2, p.z));
    const aliens = match.aliens.filter((a) => a.mode !== 2 && far(a, me) < sight
      && canSee(arena, me.x, me.y + EYE, me.z, a.x, a.y + 0.9, a.z));
    // Garden gnomes waddling its way are worth popping before they reach it.
    const gnomes = match.gnomes.filter((g) => g.mode !== 2 && far(g, me) < GNOME_SHOOT
      && canSee(arena, me.x, me.y + EYE, me.z, g.x, g.y + GNOME_HEIGHT * 0.5, g.z));
    // With nobody else about, it shoots the giant pigeon, to scare it into dropping its loot. That,
    // and shooting tentacles, takes a gun with ammo to spare.
    const armed = this.isArmed(match, me);
    const loads = match.limited ? loadsLeft(me.owned, me.ammo) : Infinity;
    const spare = armed && loads > KEEP_LOADS;
    const pigeon = spare ? match.pigeon : null;
    const scare = pigeon && isHittable(pigeon) && far(pigeon, me) < SIGHT
      && canSee(arena, me.x, me.y + EYE, me.z, pigeon.x, pigeon.y + PIGEON_HEIGHT * 0.45, pigeon.z) ? pigeon : null;
    // Or a kraken's tentacle it can see, to make it pull back under.
    const tentacle = match.kraken?.tentacles.find((t) => spare && isUp(t) && far(t, me) < SIGHT * 0.6
      && partsOf(t).length > 0 && canSee(arena, me.x, me.y + EYE, me.z, t.x, 3, t.z)) ?? null;
    // Someone in a bubble can wait, while there's anyone else about.
    const seen = [...people, ...aliens, ...gnomes]
      .sort((a, b) => Number(isCaught(a)) - Number(isCaught(b)) || far(a, me) - far(b, me))[0] ?? scare ?? tentacle;
    if (seen !== this.target) {
      this.seenSince = this.now;
      this.reaction = this.between(...BOT_SKILLS[this.skill].reaction);
    }
    this.target = seen;

    if (seen) {
      // Up close the mallet comes out, for anyone (or anything) it can reach.
      const close = far(seen, me) < MALLET_CLOSE && Math.abs(seen.y - me.y) < MALLET_LEVEL && seen !== pigeon && seen !== tentacle;
      const catchable = 'bubbleSafe' in seen && !seen.caught && match.now >= seen.bubbleSafe && !('mode' in seen && seen.mode !== 1);
      const gun = this.gunFor(match, me, far(seen, me), catchable);
      const choice = close || gun === undefined ? MALLET : gun;
      if (choice !== me.weapon) match.pickWeapon(this.id, choice);
    } else {
      this.tidyUp(match, me);
    }

    // Floating down off the giant pigeon, it steers for the place it picked. After that it's on its own.
    this.helping = null;
    if (this.landing && me.gliding) {
      // On a team, that follows whoever it's with as they float down.
      this.landing = this.landNear(match, me) ?? this.landing;
      this.outside = this.hunting = false;
      this.box = -1;
      this.goal = this.landing;
      this.goalUntil = this.now + 1;
      return;
    }
    this.landing = null;

    const zone = match.zone();
    const center = { x: zone.nx, z: zone.nz };
    // In a disco storm, outside is fine as long as there's plenty of time to get back in.
    const disco = match.discoLeft();
    const dancing = (p: Point) => disco > (Math.max(0, far(p, zone) - zone.r) / WALK_SPEED) * 1.5 + DISCO_HURRY;
    const safe = (p: Point, margin: number) => far(p, center) < Math.max(4, zone.nr - margin)
      || (zone.wait > 20 && far(p, zone) < zone.r - margin) || dancing(p);
    const wasOut = this.outside;
    this.outside = !safe(me, 4);
    if (this.outside && !wasOut) this.rideKeen = this.random() < RIDE_CHANCE;
    this.hunting = false;
    const boardingWas = this.boarding;
    this.boarding = -1;
    const boxWas = this.box;
    this.box = -1;
    // Getting a teammate back up comes first, when it's safe to.
    this.helping = this.mateToHelp(match, me, [...people, ...aliens, ...gnomes]);
    if (this.helping) {
      this.goal = this.helping;
      this.goalUntil = this.now + 2;
      return;
    }
    // A lift from a teammate is always welcome.
    const lift = this.mateDriving(match, me);
    if (lift && this.board(lift, me, boardingWas)) return;
    if (this.outside) {
      // Driving beats walking, with a long way to go and something to drive close by.
      const ride = this.rideKeen && far(me, center) - zone.nr > RIDE_TRIP ? this.rideNear(match, me, people, RIDE_REACH) : null;
      if (ride && this.board(ride, me, boardingWas)) return;
      // Head for safety before anything else.
      this.goal = { x: center.x + (me.x - center.x) * 0.3, z: center.z + (me.z - center.z) * 0.3 };
      this.goalUntil = this.now + 2;
      return;
    }
    // Off for a spin: it made up its mind when it last had nothing to do.
    const spin = boardingWas >= 0 && !this.target ? match.vehicles.find((v) => v.id === boardingWas) : undefined;
    if (spin && !spin.driver && !spin.passenger && spin.mode === 0 && !this.isSkipped(spin) && safe(spin, 2) && this.board(spin, me, boardingWas)) return;
    // With only its mallet, or nothing left to shoot, it goes for the nearest gun or ammo.
    const gun = armed ? null : this.gunNear(match, me, (p) => safe(p, 2), GUN_REACH);
    if (gun) {
      this.hunting = true;
      this.goal = gun;
      this.goalUntil = this.now + 2;
      return;
    }
    // A long way from the rest of its team, it goes back to them.
    const leader = this.leaderOf(match, me);
    if (leader && far(leader, me) > TEAM_FAR && safe(leader, 2)) {
      this.goal = this.near(arena, leader);
      this.goalUntil = this.now + 2;
      return;
    }
    // A disco storm heals, so when it's hurt it goes and dances just outside the circle. With the storm off it heals right here.
    if (disco > 0 && !match.stormOff && (me.hp < MAX_HP - 10 || me.shield < MAX_SHIELD - 5)) {
      const out = Math.max(1, far(me, zone));
      const reach = zone.r + DISCO_DIP;
      const spot = nearestFree(arena, zone.x + ((me.x - zone.x) / out) * reach, zone.z + ((me.z - zone.z) / out) * reach, 1);
      const onMap = arena.round ? Math.hypot(spot.x, spot.z) < SHORE - 6 : Math.max(Math.abs(spot.x), Math.abs(spot.z)) < HALF - 6;
      if (onMap && dancing(spot)) {
        this.goal = spot;
        this.goalUntil = this.now + 2;
        return;
      }
    }
    // The pirates' treasure is worth the risk.
    const chest = match.chest;
    if (chest && match.phase === 'play' && far(chest, me) < CHEST_HUNT && safe(chest, 2)) {
      this.goal = chest;
      this.goalUntil = this.now + 2;
      return;
    }
    // Running low, it goes for more ammo before other gear, unless it's badly hurt.
    const ammo = loads < LOW_LOADS && me.hp >= BADLY_HURT ? this.gunNear(match, me, (p) => safe(p, 2), AMMO_REACH) : null;
    if (ammo) {
      this.goal = ammo;
      this.goalUntil = this.now + 3;
      return;
    }
    // A loot box close by is worth more than anything else lying about.
    if (this.boxNear(match, me, boxWas, people, (p) => safe(p, 2))) return;
    const loot = this.lootNear(match, me);
    if (loot && safe(loot, 2)) {
      this.goal = loot;
      this.goalUntil = this.now + 3;
      return;
    }
    // A magic mushroom close by is worth a nibble, to see what it does.
    const shroom = this.mushroomNear(match, me, 1, MUSHROOM_GRAB);
    if (shroom && safe(shroom, 2)) {
      this.goal = shroom;
      this.goalUntil = this.now + 3;
      return;
    }
    // The giant pigeon is worth scaring off for its loot, from out in front where it can be seen.
    if (pigeon && isHittable(pigeon) && match.phase === 'play' && far(pigeon, me) < PIGEON_WATCH) {
      const out = nearestFree(arena, pigeon.loot.x + Math.sin(pigeon.yaw) * PIGEON_WATCH_FROM,
        pigeon.loot.z + Math.cos(pigeon.yaw) * PIGEON_WATCH_FROM, 1);
      if (safe(out, 2)) {
        this.goal = out;
        this.goalUntil = this.now + 2;
        return;
      }
    }
    if (!this.goal || this.now > this.goalUntil || far(me, this.goal) < 3) {
      // Sometimes it goes for a bounce on a mushroom cap, for fun and to look about.
      const cap = this.mushroomNear(match, me, 0, CAP_REACH);
      if (cap && safe(cap, 2) && !me.gliding && !me.rising && this.random() < CAP_CHANCE) {
        this.goal = cap;
        this.goalUntil = this.now + 5;
        return;
      }
      if (leader && safe(leader, 4)) {
        this.goal = this.near(arena, leader);
        this.goalUntil = this.now + this.between(3, 6);
        this.whim = true;
        return;
      }
      const ride = this.rideNear(match, me, people, RIDE_REACH);
      if (ride && safe(ride, 2) && zone.nr > RIDE_TRIP && this.random() < SPIN_CHANCE && this.board(ride, me, boardingWas)) return;
      if (match.stormOff) {
        // No circle to keep to, so it goes right across the map, with time to get there.
        this.goal = this.anywhere(arena, 1);
        this.goalUntil = this.now + far(me, this.goal) / WALK_SPEED + this.between(6, 12);
        this.whim = true;
        return;
      }
      const angle = this.random() * Math.PI * 2;
      const out = this.random() * Math.max(5, Math.min(zone.nr, zone.r) * 0.7);
      this.goal = { x: center.x + Math.sin(angle) * out, z: center.z + Math.cos(angle) * out };
      this.goalUntil = this.now + this.between(6, 12);
      this.whim = true;
    }
  }

  /** An open spot anywhere on the map, corners and all, with this much room. */
  private anywhere(arena: Arena, room: number): Point {
    const [angle, out] = [this.random() * Math.PI * 2, Math.sqrt(this.random()) * (SHORE - 6)];
    const across = () => (this.random() * 2 - 1) * (HALF - 6);
    return arena.round ? nearestFree(arena, Math.sin(angle) * out, Math.cos(angle) * out, room) : nearestFree(arena, across(), across(), room);
  }

  /** Somewhere to wander to near a teammate. */
  private near(arena: Arena, p: Point): Point {
    const angle = this.random() * Math.PI * 2;
    const out = 4 + this.random() * (TEAM_WANDER - 4);
    return nearestFree(arena, p.x + Math.sin(angle) * out, p.z + Math.cos(angle) * out, 1);
  }

  /**
   * The nearest gun lying about with something in it, or an ammo box if it has a gun to use it in,
   * or the pirates' treasure (there's a gun in it), within `reach`, that it's safe to go for.
   */
  private gunNear(match: Match, me: Fighter, safe: (p: Point) => boolean, reach: number): Point | null {
    const isGun = (kind: PickupKind) => (WEAPONS as string[]).includes(kind) || (isAmmo(kind) && hasGun(me.owned));
    const guns: Point[] = [
      ...match.arena!.pickups.filter((p, i) => match.pickupBackAt[i]! <= match.now && isGun(p.kind)),
      ...match.drops.filter((d) => isGun(d.kind) && !(d.rounds && total(d.rounds) <= 0)),
      ...(match.chest ? [match.chest] : []),
    ];
    let best: Point | null = null;
    for (const gun of guns) if (far(gun, me) < (best ? far(best, me) : reach) && safe(gun)) best = gun;
    return best;
  }

  /** Picks a loot box to open, if there's one near that's safe to go for, and heads for it. */
  private boxNear(match: Match, me: Fighter, was: number, people: readonly Point[], safe: (p: Point) => boolean): boolean {
    if (people.some((p) => far(p, me) < BOX_ALONE)) return false;
    let best = -1;
    let bestFar = BOX_REACH;
    match.arena!.loot.forEach((box, i) => {
      if (match.lootOpened.includes(i) || this.skipBoxes.has(i) || far(box, me) >= bestFar || !safe(box)) return;
      if (people.some((p) => far(p, box) < BOX_ALONE)) return;
      best = i;
      bestFar = far(box, me);
    });
    if (best < 0) return false;
    if (best !== was) this.boxSince = this.now;
    else if (this.now - this.boxSince > BOX_GIVE_UP) {
      this.skipBoxes.add(best);
      return false;
    }
    this.box = best;
    this.goal = match.arena!.loot[best]!;
    this.goalUntil = this.now + 2;
    return true;
  }

  /**
   * The nearest pickup that would do it some good. A ghost's gift always would, within
   * GIFT_DETOUR; when it's badly hurt, a real health pack comes first.
   */
  private lootNear(match: Match, me: Fighter): Point | null {
    const arena = match.arena!;
    const wants = (kind: PickupKind) => {
      if (kind === 'health' || kind === 'gift') return me.hp < 80;
      if (kind === 'shield') return me.shield < MAX_SHIELD;
      if (kind === 'armor') return me.armor < MAX_ARMOR;
      // An ammo box is worth picking up on the way until it has enough. When it's low that's in `plan`.
      if (isAmmo(kind)) return hasGun(me.owned) && loadsLeft(me.owned, me.ammo) < ENOUGH;
      // Any disguise will do, so it keeps the first one it finds.
      if (isDisguise(kind)) return me.disguise === null;
      return !hasWeapon(me.owned, WEAPONS.indexOf(kind));
    };
    const options: (Point & { kind: PickupKind })[] = [
      ...arena.pickups.filter((p, i) => match.pickupBackAt[i]! <= match.now && wants(p.kind)),
      ...match.drops.filter((d) => d.kind !== 'gift' && wants(d.kind) && !(d.rounds && total(d.rounds) <= 0)),
    ];
    const reachable = options.filter((p) => far(p, me) < LOOT_REACH).sort((a, b) => far(a, me) - far(b, me));
    const pack = me.hp < BADLY_HURT ? reachable.find((p) => p.kind === 'health') : undefined;
    if (pack) return pack;
    const gift = match.drops.filter((d) => d.kind === 'gift' && far(d, me) < GIFT_DETOUR).sort((a, b) => far(a, me) - far(b, me))[0];
    const best = reachable[0];
    if (gift && (!best || far(gift, me) <= far(best, me))) return gift;
    return best ?? null;
  }

  /** The nearest magic mushroom of this kind (0 a cap, 1 a small one) within `reach`, while they're up. */
  private mushroomNear(match: Match, me: Fighter, kind: 0 | 1, reach: number): Point | null {
    if (match.mushroomSince === null || match.phase !== 'play' || !areUp(match.playTime - match.mushroomSince)) return null;
    let best: Point | null = null;
    for (const m of match.shrooms) {
      if (m.kind !== kind || m.backAt > 0 || far(m, me) > reach || Math.abs(m.y - me.y) > 3) continue;
      if (!best || far(m, me) < far(best, me)) best = m;
    }
    return best;
  }

  private noticeIfStuck(match: Match, me: Fighter): void {
    if (this.now < this.checkAt) return;
    this.checkAt = this.now + 1.5;
    if (!me.gliding && !me.using && !me.hiding && !isAboard(me) && !(this.helping && isBeside(me, this.helping)) && far(me, this.checkSpot) < 1) {
      this.unstickUntil = this.now + 0.8;
      this.unstickTurn = this.random() < 0.5 ? -1 : 1;
      this.goal = null;
      match.jump(this.id);
    }
    this.checkSpot = { x: me.x, z: me.z };
  }

  // --- Getting there ---

  /** Which way to step to get out of the way of an alien laser coming at it, if one is. */
  private dodge(match: Match, me: Fighter): number | null {
    let nearest = DODGE_REACH;
    let away: number | null = null;
    for (const l of match.lasers) {
      // It doesn't notice every one.
      if ((l.id * 0.618 + this.wobble) % 1 >= DODGE_SHARE) continue;
      const speed = Math.hypot(l.vx, l.vz);
      if (speed < 1e-6) continue;
      const [ux, uz] = [l.vx / speed, l.vz / speed];
      const [rx, rz] = [me.x - l.x, me.z - l.z];
      const along = rx * ux + rz * uz;
      const side = rx * uz - rz * ux;
      if (along < 0 || along > nearest || Math.abs(side) > 2) continue;
      nearest = along;
      const sign = side >= 0 ? 1 : -1;
      away = Math.atan2(uz * sign, -ux * sign);
    }
    return away;
  }

  /**
   * Which way to run to get out of the way of a vehicle heading for it, if one is: off to whichever
   * side of its path it's on. It hears one coming up behind it, but not till it's close.
   */
  private outOfTheWay(match: Match, me: Fighter): number | null {
    let nearest = VEHICLE_DODGE;
    let away: number | null = null;
    for (const v of match.vehicles) {
      const speed = Math.hypot(v.vx, v.vz);
      const mate = v.driver && match.players.some((p) => p.id === v.driver && areMates(p, me));
      if (speed < VEHICLE_FAST || mate || Math.abs(v.y - me.y) > 3) continue;
      const [ux, uz] = [v.vx / speed, v.vz / speed];
      const [rx, rz] = [me.x - v.x, me.z - v.z];
      const ahead = rx * ux + rz * uz;
      const side = rx * uz - rz * ux;
      const behind = Math.abs(angleTo(me.yaw, Math.atan2(-rx, -rz))) > 2;
      if (ahead < -1 || ahead > Math.min(nearest, behind ? VEHICLE_BEHIND : VEHICLE_DODGE) || Math.abs(side) > wideOf(v)) continue;
      nearest = ahead;
      const sign = Math.sign(side) || this.strafe;
      away = Math.atan2(uz * sign, -ux * sign);
    }
    return away;
  }

  /**
   * Where to head for the goal: a bounce pad on the way, if there's one close by and the goal is
   * far, so it can sail over whatever's in between. That's handy for reaching a fight or getting
   * back into the zone. Otherwise, the goal itself.
   */
  private viaPad(match: Match, me: Fighter, goal: Point): Point {
    if (match.phase !== 'play' || me.gliding || me.rising || me.padReady > match.now + 0.5) return goal;
    const low = isLow(match.gravity());
    const distance = far(me, goal);
    if (distance < (low ? LOW_PAD_GOAL : PAD_GOAL)) return goal;
    let best: Point | null = null;
    for (const pad of match.arena!.pads) {
      const near = far(pad, me);
      if (near < (low ? LOW_PAD_REACH : PAD_REACH) && near + far(pad, goal) < distance + PAD_DETOUR && (!best || near < far(best, me))) best = pad;
    }
    return best ?? goal;
  }

  /** Which way to walk: toward the goal, around anything in the way, dodging while fighting. */
  private steer(match: Match, me: Fighter, facing: number): [number, number] {
    const arena = match.arena!;
    const goal = this.goal && this.viaPad(match, me, this.goal);
    let heading: number | null = goal ? Math.atan2(goal.x - me.x, goal.z - me.z) : null;
    const target = this.target;
    // With the mallet it has to get right up to them, so on its way to a gun, or back to the zone,
    // it only fights someone close.
    const melee = me.weapon === MALLET;
    const fighting = !!target && match.phase === 'play' && this.play >= this.shootFrom
      && (!melee || (Math.abs(target.y - me.y) < MALLET_LEVEL && ((!this.hunting && !this.outside) || far(target, me) < MALLET_FIGHT)));
    this.rush = this.helping && !isBeside(me, this.helping) ? 'help' : this.outside && heading !== null && !fighting ? 'zone' : null;
    let flee = false;
    if (fighting && !this.helping) {
      // Sidestep back and forth, keeping a comfortable distance.
      if (this.now > this.strafeUntil) {
        this.strafe = -this.strafe;
        this.strafeUntil = this.now + this.between(0.8, 2);
        // In low gravity it floats about in big hops while it fights, which makes it harder to hit.
        if (isLow(match.gravity()) && !me.gliding && isGrounded(arena, me, true)) match.jump(this.id);
      }
      const spec = SPECS[WEAPONS[me.weapon]!];
      const ideal = me.weapon === BUBBLE_GUN ? BUBBLE_STAND : Math.min(spec.range * 0.6, 30);
      const distance = far(target, me);
      if (distance > ideal + 5) heading = facing + this.strafe * 0.6;
      if (melee) {
        // Right up to them, then round them.
        heading = facing + this.strafe * (distance > MALLET_STAND ? 0.15 : Math.PI / 2);
        if (distance > MALLET_FIGHT) this.rush = 'chase';
      } else if (distance > ideal + CHASE_GAP) this.rush = 'chase';
      else if (distance < ideal - 5) heading = facing + Math.PI - this.strafe * 0.6;
      else heading = facing + this.strafe * (Math.PI / 2);
    }
    // Nothing hurts the sasquatch, so it runs.
    const squatch = match.squatch;
    if (squatch && match.phase === 'play' && far(squatch, me) < FLEE_REACH) {
      heading = Math.atan2(me.x - squatch.x, me.z - squatch.z) + this.strafe * 0.35;
      flee = true;
    }
    // And it keeps out of reach of gnomes, which are slower than it is.
    const gnome = match.phase === 'play'
      ? match.gnomes.find((g) => g.mode !== 2 && far(g, me) < (melee && fighting && this.now >= this.restUntil ? GNOME_BONK_BACK_OFF : GNOME_BACK_OFF) && Math.abs(g.y - me.y) < 2) : undefined;
    if (gnome) {
      heading = Math.atan2(me.x - gnome.x, me.z - gnome.z) + this.strafe * 0.35;
      flee = true;
    }
    // Zoo animals can't be hurt, so it steps out of the way of any running at it.
    const animal = match.phase === 'play' ? match.animals.find((a) => {
      const d = far(a, me);
      if (d > ZOO_DODGE || Math.abs(a.y - me.y) > 2.5) return false;
      return d < ZOO_BACK_OFF || Math.abs(angleTo(a.yaw, Math.atan2(me.x - a.x, me.z - a.z))) < 0.8;
    }) : undefined;
    if (animal) {
      // Off to the side of where it's going, the side it's already on.
      const across = Math.sign(angleTo(animal.yaw, Math.atan2(me.x - animal.x, me.z - animal.z))) || this.strafe;
      heading = far(animal, me) < ZOO_BACK_OFF
        ? Math.atan2(me.x - animal.x, me.z - animal.z)
        : animal.yaw + across * (Math.PI / 2);
      flee = true;
    }
    const vehicle = this.outOfTheWay(match, me);
    if (vehicle !== null) {
      heading = vehicle;
      flee = true;
    }
    const dodge = this.dodge(match, me);
    if (dodge !== null) heading = dodge;
    // It runs from where a cannonball is about to land.
    const ball = match.cannonballs.find((b) => (b.id * 0.618 + this.wobble) % 1 < CANNON_NOTICE
      && far(b.to, me) < CANNON_DODGE && Math.abs(b.to.y - me.y) < 3);
    if (ball) {
      heading = far(ball.to, me) > 0.3 ? Math.atan2(me.x - ball.to.x, me.z - ball.to.z) : Math.atan2(-me.x, -me.z);
      flee = true;
    }
    // It runs from a wobbling egg before it pops. Chickens themselves are harmless, so it ignores them.
    const egg = match.eggs.find((e) => far(e, me) < EGG_DODGE && Math.abs(e.y - me.y) < 3);
    if (egg) {
      heading = far(egg, me) > 0.3 ? Math.atan2(me.x - egg.x, me.z - egg.z) : facing + Math.PI;
      flee = true;
    }
    // A kraken's tentacles reach almost everywhere, so it just runs from where one is about to slam.
    if (match.kraken && match.phase === 'play') {
      const slam = match.kraken.tentacles.find((t) => t.mode === 3 && far({ x: t.tx, z: t.tz }, me) < SLAM_DODGE);
      if (slam) {
        const d = far({ x: slam.tx, z: slam.tz }, me);
        heading = d > 0.3 ? Math.atan2(me.x - slam.tx, me.z - slam.tz) : Math.atan2(-me.x, -me.z);
        flee = true;
      }
    }
    // With a tsunami coming, it heads for high ground: up the nearest hill ahead of the wave, and
    // it stays up there until the wave has gone by. With no hill to climb, it runs straight away
    // from the wave. Already up on something high (a rock, a roof), it carries on as usual.
    const wave = match.tsunami;
    if (wave && match.phase === 'play') {
      const since = match.playTime - wave.since;
      const front = frontAt(since);
      const at = along(wave.side, me.x, me.z);
      if (tsunamiStage(since) <= 1 && at > TSUNAMI_END - TSUNAMI_MARGIN && at < front + TSUNAMI_MARGIN) {
        if (groundAt(arena, me.x, me.z) >= TSUNAMI_DEPTH + HIGH_ENOUGH) heading = null;
        else if (me.y < TSUNAMI_DEPTH) {
          const hill = highGround(arena, me, wave.side, front);
          heading = hill ? Math.atan2(hill.x - me.x, hill.z - me.z) : wave.side + Math.PI;
          flee = true;
        }
      }
    }
    // Right over the place it's landing, it comes straight down.
    if (this.landing && me.gliding && !flee && far(this.landing, me) < 0.6) heading = null;
    // Next to the loot box it wants, it stops and opens it.
    const box = arena.loot[this.box];
    this.atBox = !!box && !match.lootOpened.includes(this.box) && !flee && !fighting && dodge === null && !me.gliding
      && far(box, me) < BOX_STAND && Math.abs(box.y - me.y) < 1.5;
    if (this.atBox) heading = null;
    // And beside the vehicle it wants, it gets in.
    const ride = this.boarding >= 0 ? match.vehicles.find((v) => v.id === this.boarding) : undefined;
    this.atRide = !!ride && !flee && !fighting && dodge === null && !me.gliding && far(ride, me) < ENTER_REACH - 0.15 && Math.abs(ride.y - me.y) < 1.5;
    if (this.atRide) heading = null;
    // Beside a teammate who's down, it stands still until they're up, shooting if it has to.
    const mate = this.helping;
    if (mate?.down && !flee && dodge === null && far(mate, me) < HELP_STAND && Math.abs(mate.y - me.y) < HELP_LEVEL) heading = null;
    if (flee) this.rush = 'flee';
    if (heading === null) {
      this.rush = null;
      return [0, 0];
    }
    if (this.now < this.unstickUntil) heading += this.unstickTurn * Math.PI / 2;

    const way = findWay(arena, me, heading);
    if (way.hop) match.jump(this.id);
    const best = way.heading;
    return [Math.sin(best), Math.cos(best)];
  }
}
