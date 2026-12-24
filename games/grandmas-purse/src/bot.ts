import { fits } from './items.ts';
import type { Trait } from './items.ts';
import type { Match, Person } from './match.ts';
import { onGround } from './physics.ts';
import { angleTo, clamp, groundAt, HALF_X, HALF_Z, outside } from './purse.ts';
import type { Spot } from './purse.ts';
import { handsOf } from './shared.ts';
import { isIn } from './tricks.ts';
import {
  BLAST_REACH, CLUE_TIMES, DROP_SECONDS, GULP_REACH, GULP_SECONDS, HAND_REACH, INK_AHEAD, ITEM_RADIUS, JINGLE_REACH, REACHES, SHOO_REACH, SHOVE_ARC,
  SHOVE_REACH, SPLASH_REACH, STEP_UP, STICK_REACH, STINK_SIZE,
} from './tuning.ts';

/**
 * A bot for one player. It works out from the clues whether it fits, then goes for the hand's shadow or keeps out from
 * under it, and shoves and does its trick along the way. It only knows what a player could: the clues given so far,
 * where the shadow is (either one, if both hands are in), and rivals it can see, a little late. In the dark it sees nothing. It's meant to be beaten, so it takes a moment to notice
 * things, misses the odd reach, and now and then gets the clues wrong.
 */

/** Seconds between a bot's decisions. */
const THINK_EVERY = 0.15;
/** How many ticks late it sees rivals, and how fast it goes as a share of full speed, at the least and most. Each bot has its own. */
const LATE = [2, 5] as const;
const PACE = [0.7, 0.9] as const;
/** How long it takes to work out a clue, to notice a shadow, and to press a button, at the least and most (random each time). */
const PONDERS = [0.4, 1.6] as const;
const NOTICES = [0.4, 1.5] as const;
const PRESSES = [0.05, 0.3] as const;
/** How often it gets the clues wrong. It finds out when the second shadow shows. */
const MIXED_UP = 0.15;
/** How often it doesn't notice a shadow at all. */
const DOZES = 0.15;
/** How far from the middle of the shadow it aims, at most, if it wants to be picked. */
const AIMS = 1.2;
/** How far past the hand's reach it wants to be if it doesn't, at the least and most. Each bot has its own. */
const WARY = [-0.1, 1.1] as const;
/** How often, each time it thinks, it takes a chance to shove or to do its trick, and to do either just for fun. */
const SHOVES = 0.6;
const TRICKS = 0.45;
const FOR_FUN = 0.012;
/** It sends a rival under the hand when it closes in less than this, and reckons they'll go about this far, in meters. */
const SEND_LATE = 1.1;
const FLIES = 2.8;
/** How far it goes after a rival to shove. */
const HUNTS = 5;
/** How often it goes to hide under some junk, when it's looking for somewhere to go. */
const HIDES = 0.3;
/** How long it heads for one place while it waits. */
const WANDERS = [0.8, 2.4] as const;

const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/** The hand, as far as a bot knows. */
interface Danger extends Spot {
  /** Seconds until it closes. */
  closes: number;
}

export class Bot {
  readonly id: string;
  private readonly random: () => number;
  private readonly late: number;
  private readonly pace: number;
  private readonly wary: number;
  private thinkAt = 0;
  private round = 0;
  /** The clues it's worked out, and when it will have worked out the next. */
  private heard: Trait[] = [];
  private hearsAt: number | null = null;
  private mixedUp = false;
  /** The reach it last saw begin, when it notices it (never, if it's dozing), and where in it it's aiming. */
  private reach = 0;
  private noticesAt = 0;
  private aim: Spot = { x: 0, z: 0 };
  /** Where it's going while it waits, and until when. */
  private wander: Spot & { junk: boolean } = { x: 0, z: 0, junk: false };
  private wanderUntil = 0;
  private shoveAt: number | null = null;
  private trickAt: number | null = null;

  constructor(id: string, random: () => number = Math.random) {
    this.id = id;
    this.random = random;
    this.late = Math.round(this.between(LATE));
    this.pace = this.between(PACE);
    this.wary = this.between(WARY);
  }

  private between([low, high]: readonly [number, number]) {
    return low + (high - low) * this.random();
  }

  think(match: Match): void {
    const me = match.find(this.id);
    if (!me || match.phase !== 'play' || me.status !== 'in' || match.holder(me)) return;
    if (match.round !== this.round) this.newRound(match);
    this.listen(match);
    this.press(match);
    if (match.now < this.thinkAt) return;
    this.thinkAt = match.now + THINK_EVERY * (0.7 + this.random() * 0.6);

    const fit = this.fit(match);
    const hand = this.hand(match, me);
    const goal = this.goal(match, me, fit, hand);
    this.go(match, me, goal);
    if (this.shoveAt === null && me.readyAt <= match.now && this.wantsShove(match, me, fit, hand)) this.shoveAt = match.now + this.between(PRESSES);
    if (this.trickAt === null && me.trickReadyAt <= match.now && this.wantsTrick(match, me, fit, hand, goal)) this.trickAt = match.now + this.between(PRESSES);
  }

  private newRound(match: Match): void {
    this.round = match.round;
    this.heard = [];
    this.hearsAt = this.shoveAt = this.trickAt = null;
    this.reach = this.wanderUntil = 0;
    this.mixedUp = this.random() < MIXED_UP;
  }

  private press(match: Match): void {
    if (this.shoveAt !== null && match.now >= this.shoveAt) {
      this.shoveAt = null;
      match.shove(this.id);
    }
    if (this.trickAt !== null && match.now >= this.trickAt) {
      this.trickAt = null;
      match.trick(this.id);
    }
  }

  // --- What it knows ---

  /** Works out each clue a moment after it's given. */
  private listen(match: Match): void {
    const given = match.given();
    if (given.length === this.heard.length) return;
    this.hearsAt ??= match.now + this.between(PONDERS);
    if (match.now < this.hearsAt) return;
    this.hearsAt = null;
    this.heard = given.slice(0, this.heard.length + 1);
  }

  /** Whether it thinks it's the one she wants: null while it could be. */
  private fit(match: Match): boolean | null {
    const me = match.find(this.id)!;
    const sure = this.heard.length === CLUE_TIMES.length;
    const right = fits(me.kind, this.heard);
    if (sure && this.mixedUp && (match.hand?.n ?? 0) < 2) return !right;
    return right ? (sure ? true : null) : false;
  }

  /** Where the hand's coming down, once it's noticed the shadow or if it's peeked. With two of them, the closer one is what matters. */
  private hand(match: Match, me: Person): Danger | null {
    const { now } = match;
    const [hand] = match.isDark() ? [] : handsOf(match).sort((a, b) => far(a, me) - far(b, me));
    if (hand && hand.n !== this.reach) {
      this.reach = hand.n;
      this.noticesAt = this.random() < DOZES ? Infinity : now + this.between(NOTICES);
      const [turn, off] = [this.random() * Math.PI * 2, this.random() * AIMS];
      this.aim = { x: Math.cos(turn) * off, z: Math.sin(turn) * off };
    }
    if (hand && hand.stage !== 'lift' && now >= this.noticesAt) return { x: hand.x, z: hand.z, closes: hand.ends - now + (hand.stage === 'shadow' ? DROP_SECONDS : 0) };
    const next = match.peeked(me);
    return next && { ...next, closes: 4 };
  }

  /** Rivals it can see, where it sees them. Not anyone under some junk or in a cloud. */
  private rivals(match: Match, me: Person): (Spot & { p: Person })[] {
    if (match.isDark()) return [];
    return match.loose()
      .filter((p) => p !== me && !match.cover(p) && !isIn(match.zones, 'cloud', me.id, p))
      .map((p) => {
        const { x, z } = p.past[Math.min(this.late, p.past.length - 1)] ?? p;
        return { p, x, z };
      });
  }

  /** Whether it knows someone isn't what she wants. */
  private isWrong(p: Person): boolean {
    return !fits(p.kind, this.heard);
  }

  // --- Where to go ---

  private goal(match: Match, me: Person, fit: boolean | null, hand: Danger | null): Spot {
    if (hand && fit) return { x: hand.x + this.aim.x, z: hand.z + this.aim.z };
    if (hand && fit === false) {
      const safe = HAND_REACH + this.wary;
      if (far(me, hand) < safe) return this.away(me, hand);
      // From a safe distance, get round behind a rival to shove them in.
      const prey = this.rivals(match, me)
        .filter((r) => this.isWrong(r.p) && far(r, hand) < HAND_REACH + 2.5 && far(r, me) < HUNTS)
        .sort((a, b) => far(a, me) - far(b, me))[0];
      if (prey) {
        const out = far(prey, hand) || 1;
        const behind = { x: prey.x + ((prey.x - hand.x) / out) * 1.1, z: prey.z + ((prey.z - hand.z) / out) * 1.1 };
        // Once there, it turns to face them.
        if (far(behind, hand) > HAND_REACH + 0.1) return far(me, behind) < 0.7 ? prey : behind;
      }
      return this.waiting(match, me, fit, hand);
    }
    return this.waiting(match, me, fit, null);
  }

  /** The way out from under the hand that gets furthest from it. */
  private away(me: Person, hand: Spot): Spot {
    let best: Spot = me;
    let bestFar = -Infinity;
    for (let i = 0; i < 16; i++) {
      const turn = (i / 16) * Math.PI * 2;
      const to = { x: me.x + Math.sin(turn) * 1.6, z: me.z + Math.cos(turn) * 1.6 };
      const out = outside(to.x, to.z, ITEM_RADIUS);
      if (out) {
        to.x += out.nx * out.far;
        to.z += out.nz * out.far;
      }
      // Ledges are slow to get up.
      const gets = far(to, hand) - (groundAt(to.x, to.z) - me.y > STEP_UP ? 0.7 : 0);
      if (gets > bestFar) [best, bestFar] = [to, gets];
    }
    return best;
  }

  /** Somewhere to be until something happens: near the middle if it might be picked, and anywhere if not. */
  private waiting(match: Match, me: Person, fit: boolean | null, hand: Danger | null): Spot {
    const near = hand && far(this.wander, hand) < HAND_REACH + this.wary;
    if (match.now < this.wanderUntil && !near) return this.wander;
    this.wanderUntil = match.now + this.between(WANDERS);
    const junk = match.junk.filter((j) => !j.on && far(j, me) < 4 && (!hand || far(j, hand) > HAND_REACH + this.wary));
    if (junk.length > 0 && this.random() < HIDES && !match.cover(me)) {
      const { x, z } = junk[Math.floor(this.random() * junk.length)]!;
      this.wander = { x, z, junk: true };
      return this.wander;
    }
    const size = fit === false ? 0.8 : 0.4;
    this.wander = { x: (this.random() * 2 - 1) * HALF_X * size, z: (this.random() * 2 - 1) * HALF_Z * size, junk: false };
    if (hand && far(this.wander, hand) < HAND_REACH + this.wary) Object.assign(this.wander, { x: me.x, z: me.z });
    return this.wander;
  }

  private go(match: Match, me: Person, goal: Spot): void {
    // Aiming short of where it's already rolling to.
    const [dx, dz] = [goal.x - me.x - me.vx * 0.15, goal.z - me.z - me.vz * 0.15];
    const away = Math.hypot(dx, dz);
    const push = away < 0.15 ? 0 : clamp(away / 0.7, 0.2, 1) * this.pace;
    const [x, z] = away > 0 ? [(dx / away) * push, (dz / away) * push] : [0, 0];
    match.steer(this.id, x, z, 0);
    if (!onGround(me) || push === 0) return;
    const ledge = groundAt(me.x + (dx / away) * 0.8, me.z + (dz / away) * 0.8) - me.y;
    // Onto a pocket, or under the junk it's after.
    if (ledge > STEP_UP || (goal === this.wander && this.wander.junk && far(me, goal) < 1.6)) match.hop(this.id);
    if (this.wander.junk && far(me, this.wander) < 1.6) this.wander.junk = false;
  }

  // --- Shoves and tricks ---

  /** Whether sending someone from `at`, straight away from `me`, takes them toward the hand. */
  private toward(me: Spot, at: Spot, hand: Spot): boolean {
    const [ax, az, bx, bz] = [at.x - me.x, at.z - me.z, hand.x - at.x, hand.z - at.z];
    const long = Math.hypot(ax, az) * Math.hypot(bx, bz);
    return long > 0 && (ax * bx + az * bz) / long > 0.6;
  }

  /** Whether a rival sent flying now would be under the hand as it closes, without time to get out again. */
  private lands(me: Spot, at: Spot, hand: Danger): boolean {
    if (hand.closes > SEND_LATE) return false;
    const away = far(me, at) || 1;
    const goes = FLIES * Math.min(1, hand.closes / 0.5);
    return far({ x: at.x + ((at.x - me.x) / away) * goes, z: at.z + ((at.z - me.z) / away) * goes }, hand) < HAND_REACH - 0.1;
  }

  private wantsShove(match: Match, me: Person, fit: boolean | null, hand: Danger | null): boolean {
    return this.rivals(match, me).some((r) => {
      const away = far(r, me);
      if (away > SHOVE_REACH - 0.1 || (away > 0.3 && Math.abs(angleTo(me.yaw, Math.atan2(r.x - me.x, r.z - me.z))) > SHOVE_ARC - 0.2)) return false;
      if (hand && fit) return far(me, hand) < 3 && !this.toward(me, r, hand) && this.random() < SHOVES;
      if (hand && fit === false) return this.isWrong(r.p) && this.lands(me, r, hand) && this.random() < SHOVES;
      return this.random() < FOR_FUN * 3;
    });
  }

  private wantsTrick(match: Match, me: Person, fit: boolean | null, hand: Danger | null, goal: Spot): boolean {
    if (this.random() > TRICKS) return false;
    const rivals = this.rivals(match, me);
    const close = (reach: number) => rivals.filter((r) => far(r, me) < reach);
    const under = hand !== null && far(me, hand) < HAND_REACH;
    const facing = Math.abs(angleTo(me.yaw, Math.atan2(goal.x - me.x, goal.z - me.z))) < 0.5;
    /** Somewhere to be in a hurry. */
    const hurry = hand !== null && fit !== null && far(me, goal) > (fit ? 2.5 : 1);
    const forFun = this.random() < FOR_FUN;
    switch (me.kind) {
      case 'mint':
        if (!hand) return forFun;
        return fit ? under && close(BLAST_REACH - 0.3).length > 0 : close(BLAST_REACH - 0.3).some((r) => this.isWrong(r.p) && this.lands(me, r, hand));
      case 'goldfish':
        if (!hand) return forFun;
        return fit ? under && close(SPLASH_REACH - 0.2).length > 0 : close(SPLASH_REACH - 0.2).some((r) => this.isWrong(r.p) && this.lands(me, r, hand));
      case 'grandpa':
        if (!hand) return forFun;
        return fit ? under && close(SHOO_REACH + 0.8).length > 0 : close(SHOO_REACH - 0.1).some((r) => this.isWrong(r.p) && this.lands(me, r, hand));
      case 'purse':
        // To get someone out of its way if it fits, and to spit them under her hand if it doesn't.
        if (!hand) return forFun;
        return fit ? close(GULP_REACH + 0.4).length > 0 && hand.closes < GULP_SECONDS + 0.4
          : !under && hand.closes > GULP_SECONDS && hand.closes < GULP_SECONDS + 0.8 && close(GULP_REACH + 0.4).some((r) => this.isWrong(r.p));
      case 'sandwich':
        if (!hand) return forFun;
        return fit ? under && close(STINK_SIZE + 1).length > 0 : !under && close(STINK_SIZE - 0.2).some((r) => this.isWrong(r.p) && this.toward(me, r, hand));
      case 'phone':
        return (hurry && facing) || forFun;
      case 'keys':
        if (!hand) return forFun;
        return fit ? close(JINGLE_REACH - 0.3).some((r) => far(r, hand) < far(me, hand) + 1) : !under && close(JINGLE_REACH - 0.3).some((r) => this.isWrong(r.p) && far(r, hand) < HAND_REACH);
      case 'coin': case 'lipstick': case 'coupon': case 'dentures':
        return (hurry && facing) || forFun;
      case 'hairpin':
        return (hurry && facing && (!fit || far(me, goal) > 4)) || forFun;
      case 'button':
        // Up and over the hand as it closes.
        return (fit === false && under && hand.closes < 0.75 && hand.closes > 0.25) || forFun;
      case 'gum':
        return hand !== null && fit === false && !under && close(STICK_REACH + 0.6).some((r) => this.isWrong(r.p));
      case 'tissues':
        return close(2.5).length > 0 && (hand !== null || this.random() < 0.1);
      case 'pen':
        return hand !== null && rivals.some((r) => Math.abs(far(r, me) - INK_AHEAD) < 1 && Math.abs(angleTo(me.yaw, Math.atan2(r.x - me.x, r.z - me.z))) < 0.5);
      case 'glasses':
        return this.heard.length === CLUE_TIMES.length && (match.hand?.n ?? 0) < REACHES && match.hand?.stage !== 'shadow';
      case 'perfume':
        return hand !== null && close(3.5).length > 0;
    }
  }
}
