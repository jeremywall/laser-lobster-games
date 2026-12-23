import { isShaded } from './cat.ts';
import type { Match, Person, Target } from './match.ts';
import { Ground } from './paths.ts';
import type { Way } from './paths.ts';
import { angleTo, clamp } from './physics.ts';
import { isSmall, isStraight, lotAlong, REACHES, spotAlong } from './powers.ts';
import { MONSTERS } from './shared.ts';
import { gapTo, groundAt, HALF_X, HALF_Z, isTall, strengthOf } from './town.ts';
import type { Spot } from './town.ts';
import { nearestTrack, trackAhead, TRACK_LONG } from './track.ts';
import {
  BUILDINGS, HEIGHT, LAST_BLOW_SHARE, PAW_REACH, SMASH_ARC, SMASH_RIVAL_REACH, SMASH_WAIT, SPIN_REACH, SPIN_RIVAL_REACH, TOY_POINTS, TRAIN_GAP, TRAIN_PARTS, TRAIN_SPEED, WALK_SPEED,
} from './tuning.ts';

/**
 * A bot for one player. It goes for whatever's worth the most for the time it'll take, which often means the last blow on something
 * somebody else has nearly brought down. It knocks people over, uses its power, dodges or derails the train, steps out of the cat's shadow, and
 * freezes for Dad, mostly in time.
 * It only knows what a player could see. It's meant to be beaten: it takes a moment to do anything, walks slower and smashes less often than a person.
 */

type Range = readonly [number, number];
/** Seconds between decisions, and before it presses a button. Random each time, unless it says each bot has its own. */
const THINK: Range = [0.12, 0.24];
const PRESS: Range = [0.05, 0.4];
/** How fast it walks, as a share of full speed. Each bot has its own. */
const PACE: Range = [0.74, 0.92];
/** How likely it is, each time it could, to smash a rival in front of it, to go after one nearby, and to use its power. */
const KNOCKS: Range = [0.08, 0.3];
const HUNTS = 0.025;
const HUNT_NEAR = 3.5;
const POWERS_UP = 0.5;
/** How often it's minding the footsteps. If it is, it lets go this long before the door could open. If it isn't, it only stops this long after seeing him. */
const MINDS_DAD = 0.75;
const LETS_GO: Range = [0.1, 1.1];
const LATE: Range = [0.15, 0.65];
/** How long it waits after he's gone. */
const THAWS: Range = [0.15, 0.7];
/** How often it notices the train coming, and how often it has a go at it. */
const MINDS_TRAIN = 0.8;
const DERAILS = 0.3;
/** How often it notices the shadow of the cat's paw, and how soon after it appears. */
const MINDS_CAT = 0.65;
const NOTICES_PAW: Range = [0.3, 0.75];
/** How near the edge of the shadow it won't go, in meters. */
const KEEPS_CLEAR = 1;
/** How much one bot fancies a building more or less than another does. */
const TASTE: Range = [0.6, 1.5];
/** After this long getting nowhere, it steps aside. */
const STUCK_AFTER = 0.6;

const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

type Goal = { type: 'building'; b: Target } | { type: 'toy'; n: number } | { type: 'rival'; id: string; until: number };

/** Shared by every bot in the same town. */
let ground: Ground | null = null;

export class Bot {
  readonly id: string;
  private readonly random: () => number;
  private readonly pace: number;
  private readonly mean: number;
  private readonly picksAt: number;
  private picked = false;
  private thinkAt = 0;
  private goal: Goal | null = null;
  private taste = new Map<Target, number>();
  private smashAt: number | null = null;
  private powerAt: number | null = null;
  /** Which of Dad's visits it's made up its mind about, and when it stops for it. */
  private visit = '';
  private stopsAt = 0;
  private thawsAt = 0;
  /** Which lap of the train's it last thought about. */
  private lap = '';
  private mindsTrain = false;
  private fanciesTrain = false;
  /** Which swipe of the cat's it last thought about, and when it steps out of the way. */
  private swipe = -1;
  private fleesAt = 0;
  private last: Spot = { x: 0, z: 0 };
  private stuckFor = 0;
  private asideUntil = 0;
  private aside = 0;
  private n = 0;

  constructor(id: string, random: () => number = Math.random) {
    this.id = id;
    this.random = random;
    this.pace = this.between(PACE);
    this.mean = this.between(KNOCKS);
    this.picksAt = this.between([1, 5]);
  }

  private between([low, high]: Range) {
    return low + (high - low) * this.random();
  }

  think(match: Match): void {
    const me = match.find(this.id);
    if (!me) return;
    if (match.phase === 'ready' && match.round === 1) this.pick(match);
    if (match.phase !== 'play') {
      this.goal = this.smashAt = this.powerAt = null;
      this.visit = '';
      return;
    }
    if (me.status !== 'in') return;
    if (this.freeze(match)) {
      this.smashAt = this.powerAt = null;
      this.steer(match, me, 0, 0);
      return;
    }
    this.press(match);
    if (match.now < this.thinkAt || match.isDown(me)) return;
    const took = match.now - this.thinkAt;
    this.thinkAt = match.now + this.between(THINK);
    this.act(match, me, clamp(took, 0, 0.3) + 0.15);
  }

  /** Something nobody else has, if it can. */
  private pick(match: Match): void {
    if (this.picked || match.now < this.picksAt) return;
    this.picked = true;
    const taken = new Set(match.players.filter((p) => p.id !== this.id).map((p) => p.kind));
    const free = MONSTERS.filter((kind) => !taken.has(kind));
    const list = free.length > 0 ? free : MONSTERS;
    match.pick(this.id, list[Math.floor(this.random() * list.length)]!);
  }

  // --- Dad ---

  /** Whether it's standing still for him. Now and then it isn't listening, and only stops once it sees him. */
  private freeze(match: Match): boolean {
    const dad = match.dad();
    if (!dad) return match.now < this.thawsAt;
    const visit = `${match.round} ${dad.n}`;
    if (visit !== this.visit) {
      this.visit = visit;
      this.stopsAt = this.random() < MINDS_DAD ? match.now + Math.max(0.35, dad.left - this.between(LETS_GO)) : Infinity;
    }
    if (dad.stage === 'look' && this.stopsAt === Infinity) this.stopsAt = match.now + this.between(LATE);
    if (match.now < this.stopsAt) return false;
    this.thawsAt = match.now + this.between(THAWS);
    return true;
  }

  // --- What to do ---

  private press(match: Match): void {
    if (this.smashAt !== null && match.now >= this.smashAt) {
      this.smashAt = null;
      match.smash(this.id);
    }
    if (this.powerAt !== null && match.now >= this.powerAt) {
      this.powerAt = null;
      match.power(this.id);
    }
  }

  private smashSoon(match: Match, me: Person): void {
    if (this.smashAt === null) this.smashAt = Math.max(match.now, me.readyAt) + this.between(PRESS);
  }

  private act(match: Match, me: Person, took: number): void {
    if (!ground?.isFor(match.town)) ground = new Ground(match.town);
    const aside = this.flee(match, me) ?? this.dodge(match, me);
    if (aside) {
      this.steer(match, me, aside.x - me.x, aside.z - me.z);
      return;
    }
    if (this.powerAt === null && !me.doing && me.powerReadyAt <= match.now && this.wantsPower(match, me) && this.random() < POWERS_UP) {
      this.powerAt = match.now + this.between(PRESS) * 0.6;
    }
    // A rival right in front of it is hard to resist.
    const rival = this.rivals(match, me).find((r) => far(r, me) < SMASH_RIVAL_REACH - 0.1);
    if (rival && me.readyAt <= match.now + 0.1 && this.random() < this.mean) {
      this.steer(match, me, (rival.x - me.x) * 0.3, (rival.z - me.z) * 0.3);
      if (Math.abs(angleTo(me.yaw, Math.atan2(rival.x - me.x, rival.z - me.z))) < SMASH_ARC) this.smashSoon(match, me);
      return;
    }
    const way = ground.from(me);
    this.choose(match, me, way);
    this.follow(match, me, way, took);
  }

  private rivals(match: Match, me: Person): Person[] {
    return match.onTop()
      .filter((p) => p !== me && !match.isDown(p) && !match.isSafe(p) && !match.isRolling(p) && Math.abs(p.y - me.y) < HEIGHT)
      .sort((a, b) => far(a, me) - far(b, me));
  }

  /** Points for each second it'd take, more or less. */
  private worth(match: Match, me: Person, way: Way, b: Target): number {
    if (b.floors.length === 0) return 0;
    const to = way.to(b.lot, 0.95);
    if (!to) return 0;
    const strength = strengthOf(b.lot.kind, match.tough);
    const left = b.floors.reduce((sum, f) => sum + strength - f.hurt, 0);
    const { points } = BUILDINGS[b.lot.kind];
    const share = [...b.helpers.keys()].some((id) => id !== me.id) ? LAST_BLOW_SHARE : 1;
    let taste = this.taste.get(b);
    if (!taste) this.taste.set(b, taste = this.between(TASTE));
    const mine = this.goal?.type === 'building' && this.goal.b === b ? 1.4 : 1;
    return (Math.max(1, points * share) * taste * mine) / (to.far / (WALK_SPEED * this.pace) + left * (SMASH_WAIT + 0.2) + 0.6);
  }

  private choose(match: Match, me: Person, way: Way): void {
    if (this.goal?.type === 'rival' && match.now < this.goal.until && this.rivals(match, me).some((r) => r.id === (this.goal as { id: string }).id)) return;
    const prey = this.rivals(match, me).find((r) => far(r, me) < HUNT_NEAR);
    if (prey && this.random() < HUNTS * (1 + this.mean * 3)) {
      this.goal = { type: 'rival', id: prey.id, until: match.now + 2 };
      return;
    }
    let best = 0;
    this.goal = [...match.town].reduce<Goal | null>((found, b) => {
      const worth = this.worth(match, me, way, b);
      if (worth <= best) return found;
      best = worth;
      return { type: 'building', b };
    }, null);
    for (const u of match.army.units) {
      if (u.kind === 'heli' || u.landing > 0) continue;
      const to = way.to(u, 1);
      const worth = to ? TOY_POINTS / (to.far / (WALK_SPEED * this.pace) + 1.4) : 0;
      if (worth <= best) continue;
      best = worth;
      this.goal = { type: 'toy', n: u.n };
    }
  }

  private follow(match: Match, me: Person, way: Way, took: number): void {
    const { goal } = this;
    const at = goal?.type === 'building' ? goal.b.lot : goal?.type === 'toy' ? match.army.units.find((u) => u.n === goal.n) : goal && match.find(goal.id);
    if (!at) {
      this.steer(match, me, 0, 0);
      return;
    }
    const gap = 'w' in at ? gapTo(at, me) : far(at, me) - 0.6;
    const [dx, dz] = 'w' in at
      ? [clamp(me.x, at.x - at.w / 2, at.x + at.w / 2) - me.x, clamp(me.z, at.z - at.d / 2, at.z + at.d / 2) - me.z]
      : [at.x - me.x, at.z - me.z];
    if (gap < 1) {
      this.stuckFor = 0;
      // Close enough: turn to face it, and smash. A step on the spot turns it round.
      const off = Math.abs(angleTo(me.yaw, Math.atan2(dx, dz)));
      const long = Math.hypot(dx, dz) || 1;
      const push = off > 0.5 ? 0.35 : gap > 0.75 ? 0.4 : 0;
      this.steer(match, me, (dx / long) * push, (dz / long) * push);
      if (off < SMASH_ARC && !me.doing) this.smashSoon(match, me);
      return;
    }
    const to = way.to(at, 'w' in at ? 0.95 : 1);
    if (!to) {
      this.goal = null;
      this.steer(match, me, 0, 0);
      return;
    }
    const next = way.first(to.i);
    let turn = Math.atan2(next.x - me.x, next.z - me.z);
    this.stuckFor = far(me, this.last) < 0.12 ? this.stuckFor + took : 0;
    this.last = { x: me.x, z: me.z };
    if (this.stuckFor > STUCK_AFTER) {
      this.stuckFor = 0;
      this.asideUntil = match.now + 0.4;
      this.aside = this.random() < 0.5 ? 1.5 : -1.5;
      this.taste.clear();
    }
    if (match.now < this.asideUntil) turn += this.aside;
    this.steer(match, me, Math.sin(turn), Math.cos(turn));
  }

  /** Pushing the stick, never harder than its own pace. */
  private steer(match: Match, me: Person, x: number, z: number): void {
    const long = Math.max(1, Math.hypot(x, z));
    // Not off the table, though a shove or its own ball might still take it there.
    const [mx, mz] = [(x / long) * this.pace, (z / long) * this.pace];
    const out = (at: number, move: number, half: number) => (at > half - 0.3 && move > 0) || (at < -half + 0.3 && move < 0);
    match.steer(this.id, out(me.x, mx, HALF_X) ? 0 : mx, out(me.z, mz, HALF_Z) ? 0 : mz, ++this.n);
  }

  // --- Powers ---

  /** Whether its power would do something useful from here. */
  private wantsPower(match: Match, me: Person): boolean {
    const standing = match.town.filter((b) => b.floors.length > 0);
    const rivals = this.rivals(match, me);
    const { kind, yaw } = me;
    if (isStraight(kind)) {
      const reach = REACHES[kind] * 0.9;
      const hits = standing.filter((b) => lotAlong(kind, me, yaw, reach, b.lot) !== null);
      const people = rivals.filter((r) => spotAlong(kind, me, yaw, reach, r) !== null).length;
      if (kind === 'lizard') return hits.length + people >= 2;
      if (kind === 'frog') return people > 0 || hits.some((b) => !isSmall(b) || b.floors.length === 1);
      return people > 0 || hits.some((b) => isTall(b.lot.kind) || b.floors.length >= 3) || hits.length >= 3;
    }
    if (kind === 'dino') return standing.filter((b) => gapTo(b.lot, me) < SPIN_REACH).length + rivals.filter((r) => far(r, me) < SPIN_RIVAL_REACH - 0.2).length >= 2;
    if (kind === 'hamster') return standing.some((b) => isSmall(b) && lotAlong('frog', me, yaw, 3, b.lot) !== null);
    return standing.some((b) => lotAlong('frog', me, yaw, 4, b.lot) !== null) || rivals.some((r) => spotAlong('frog', me, yaw, 4, r) !== null);
  }

  // --- The cat ---

  /** Somewhere to step to if the shadow of its paw is over it, if it's noticed. Once it's out, it waits there until the paw's come down. */
  private flee(match: Match, me: Person): Spot | null {
    const { paw, swipes } = match.cat;
    if (!paw || paw.landed) return null;
    const under = isShaded(paw, me);
    if (!under && far(me, paw) > PAW_REACH + KEEPS_CLEAR) return null;
    if (swipes !== this.swipe) {
      this.swipe = swipes;
      this.fleesAt = this.random() < MINDS_CAT ? match.now + this.between(NOTICES_PAW) : Infinity;
    }
    if (match.now < this.fleesAt) return null;
    if (!under && far(me, paw) > PAW_REACH + 0.3) return me;
    // The way out with the most room, of eight.
    const ways = Array.from({ length: 8 }, (_, i) => {
      const [nx, nz] = [Math.sin((i * Math.PI) / 4), Math.cos((i * Math.PI) / 4)];
      let clear = 0;
      while (clear < 2 && groundAt(match.town, me.x + nx * (clear + 0.3), me.z + nz * (clear + 0.3)) === 0) clear += 0.3;
      const at = { x: me.x + nx * clear, z: me.z + nz * clear };
      return { at, far: far(at, paw) };
    });
    return ways.reduce((best, way) => (way.far > best.far ? way : best)).at;
  }

  // --- The train ---

  /** Somewhere to step to if it's coming, or null if it isn't, or hasn't noticed. It may have a go at it instead. */
  private dodge(match: Match, me: Person): Spot | null {
    if (!match.train.onTrack) return null;
    const { far: at, gap } = nearestTrack(me);
    if (gap > 1.7) return null;
    const ahead = trackAhead(match.train.at, at);
    const passing = TRACK_LONG - ahead < (TRAIN_PARTS - 1) * TRAIN_GAP + 0.6;
    if (ahead > TRAIN_SPEED * 1.1 && !passing) return null;
    const lap = `${match.round} ${match.train.derails} ${Math.floor(match.now / 5)}`;
    if (lap !== this.lap) {
      this.lap = lap;
      this.mindsTrain = this.random() < MINDS_TRAIN;
      this.fanciesTrain = this.random() < DERAILS;
    }
    if (this.fanciesTrain && match.train.inReach(me)) this.smashSoon(match, me);
    if (!this.mindsTrain || gap > 1.1) return null;
    // In toward the middle if there's room, or else out to the very edge.
    const inside = { x: me.x - Math.sign(me.x) * (Math.abs(me.x) > HALF_X - 1.8 ? 0.9 : 0), z: me.z - Math.sign(me.z) * (Math.abs(me.z) > HALF_Z - 1.8 ? 0.9 : 0) };
    const blocked = match.town.some((b) => b.floors.length > 0 && gapTo(b.lot, inside) < 0.4);
    if (!blocked) return inside;
    return { x: Math.abs(me.x) > HALF_X - 1.8 ? Math.sign(me.x) * (HALF_X - 0.2) : me.x, z: Math.abs(me.z) > HALF_Z - 1.8 ? Math.sign(me.z) * (HALF_Z - 0.2) : me.z };
  }
}
