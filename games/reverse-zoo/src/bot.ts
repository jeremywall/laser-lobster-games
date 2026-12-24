import type { Match, Peanut, Person, Prop } from './match.ts';
import { wayRound } from './paths.ts';
import { angleTo, distance, door, EDGE_X, EDGE_Z, isAt, isAtTrough, middleOf, places, pushOut, trough } from './room.ts';
import type { PlaceId, Spot } from './room.ts';
import { isRight, POSES } from './signs.ts';
import type { Sign } from './signs.ts';
import { GRAB_REACH, NEAR_REACH, PARTNER_REACH, PLAYER_RADIUS, SHOVE_REACH } from './tuning.ts';

/**
 * A bot for one player. It reads the sign, fetches what it needs and strikes the pose, dives for peanuts, shoves
 * now and then, and joins in with feeding time and the keys. It only presses what a person could. It's meant to be beaten: it
 * takes a moment to notice things, walks slower than a person, and sometimes reads the sign all wrong. How much depends on the
 * bot skill the host picked.
 */

/** Seconds between a bot's decisions, at the least and most (random each time). */
const THINK = [0.1, 0.22] as const;
type Range = readonly [number, number];

/** How good a bot is. Ranges are rolled once for each bot, or each time where it says so. */
export interface Skill {
  /** Seconds to read a new sign, or to notice feeding time or the keys. Each time. */
  reads: Range;
  /** A pause before pressing Grab or striking a pose. Each time. */
  press: Range;
  /** How fast it walks, as a share of full speed. */
  pace: Range;
  /** How often it gets a sign wrong at first, and how long before it notices, once it's read it. */
  wrong: number;
  wrongLasts: Range;
  /** It leaves off posing to pick up peanuts once this many have landed near it. */
  greed: Range;
  /** Seconds a peanut's been on the floor before it sees it could have it. */
  spots: Range;
  /** How often it fancies a peanut that was thrown to somebody else. Rolled for each one. */
  pinches: number;
  /** How often, each time it could, it shoves someone in front of it who's doing well. */
  mean: Range;
  /** How often it goes and shoves someone for a prop when they're all taken. Rolled for each sign. */
  snatches: number;
  /** How often it forgets the gorilla's looking. */
  reckless: number;
  /** How likely it is to go after the keys, or after whoever has them. */
  fanciesKeys: number;
  /** On a sign for two, how long it looks for a partner before it settles for the stand-in. Each time. */
  patience: Range;
  /** How long it eats before it can't stand any more. Each time. */
  eats: Range;
}

/** How good the bots are: the host picks it in the lobby (`botSkill` in manifest.ts). */
export type BotSkill = 'easy' | 'normal' | 'hard';
/** The one the host picked, from the lobby's options. Anything it doesn't know is Normal. */
export function botSkillOf(options: Readonly<Record<string, string>>): BotSkill {
  const picked = options.botSkill;
  return picked === 'easy' || picked === 'hard' ? picked : 'normal';
}

/** What the host's pick changes: only how well they play. The tests also have two that play like people (test/bot.test.ts). */
export const BOT_SKILLS: Record<BotSkill, Skill> = {
  // For young kids and first-timers.
  easy: {
    reads: [1.8, 3.5], press: [0.3, 0.8], pace: [0.71, 0.86], wrong: 0.3, wrongLasts: [3.5, 6], greed: [2, 4], spots: [0.3, 1], pinches: 0.25,
    mean: [0.0005, 0.002], snatches: 0.15, reckless: 0.3, fanciesKeys: 0.6, patience: [3, 6], eats: [4, 10],
  },
  // An even match for someone new to the game.
  normal: {
    reads: [1.6, 3.2], press: [0.25, 0.7], pace: [0.74, 0.89], wrong: 0.25, wrongLasts: [3.2, 5.7], greed: [2, 4], spots: [0.25, 0.9], pinches: 0.45,
    mean: [0.003, 0.012], snatches: 0.7, reckless: 0.4, fanciesKeys: 0.6, patience: [3, 6], eats: [4, 10],
  },
  // For people who know the game: as the bots were before there was a choice.
  hard: {
    reads: [1, 2.4], press: [0.12, 0.45], pace: [0.8, 0.95], wrong: 0.18, wrongLasts: [3, 5.5], greed: [2, 4], spots: [0, 0], pinches: 1,
    mean: [0.008, 0.03], snatches: 1, reckless: 0.45, fanciesKeys: 0.7, patience: [3, 6], eats: [4, 12],
  },
};

/** How near a peanut has to be for it to break off, and how far it goes for one with no sign to do. */
const PEANUT_NEAR = 2.1;
const PEANUT_FAR = 4.5;
/** After this long getting nowhere, it steps aside for a moment. */
const STUCK_AFTER = 0.5;
const SIDESTEP = 0.45;

export class Bot {
  readonly id: string;
  private readonly random: () => number;
  readonly skill: Skill;
  private readonly pace: number;
  private readonly greed: number;
  private readonly mean: number;
  private readonly spots: number;
  private thinkAt = 0;
  /** What it last saw on the board, when it will have read it, and what it thinks it says until it knows better. */
  private board = '';
  private readAt = 0;
  private mistake: Sign | null = null;
  private wrongUntil = 0;
  /** Where in the sign's place it's going to stand. */
  private stand: Spot | null = null;
  /** When it gives up on finding a partner. */
  private aloneAt = 0;
  /** When it will press what it's about to. */
  private pressAt: number | null = null;
  private collecting = false;
  /** Whether it fancies each peanut thrown to somebody else, by the peanut's id. */
  private fancied = new Map<number, boolean>();
  /** Whether it'll shove someone for a prop on this sign. */
  private snatching = false;
  private wantsKeys = false;
  private sawKeys = false;
  private keysAt = 0;
  private stopEatingAt = 0;
  private wander: Spot = { x: 0, z: 0 };
  private wanderUntil = 0;
  /** Where it was a moment ago while walking, to notice when it's stuck. */
  private was: Spot & { at: number } = { x: 0, z: 0, at: 0 };
  private sidestep = { until: 0, way: 1 };

  constructor(id: string, random: () => number = Math.random, skill: Skill = BOT_SKILLS.normal) {
    this.id = id;
    this.skill = skill;
    this.random = random;
    this.pace = this.between(this.skill.pace);
    this.greed = Math.round(this.between(this.skill.greed));
    this.mean = this.between(this.skill.mean);
    this.spots = this.between(this.skill.spots);
  }

  private between([low, high]: Range): number {
    return low === high ? low : low + (high - low) * this.random();
  }
  private chance(often: number): boolean {
    return often >= 1 || this.random() < often;
  }
  private pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.random() * list.length)]!;
  }

  think(match: Match): void {
    const me = match.find(this.id);
    if (!me) return;
    if (match.phase !== 'play') {
      this.board = '';
      this.sawKeys = false;
      this.fancied.clear();
      return;
    }
    this.notice(match);
    if (match.now < this.thinkAt || me.out || match.isStunned(me)) return;
    this.thinkAt = match.now + this.between(THINK);
    if (this.temper(match, me)) return;
    if (this.keys(match, me)) return;
    if (match.feeding && match.now >= this.readAt) return this.dine(match, me);
    if (me.holding) match.hold(this.id, false);
    const sign = match.now < this.readAt ? null : match.now < this.wrongUntil ? this.mistake : match.sign;
    if (this.peanuts(match, me, sign)) return;
    if (sign) this.perform(match, me, sign);
    else this.potter(match, me);
  }

  /** Sees when the board or the keys change, and takes a moment to take it in. */
  private notice(match: Match): void {
    const board = match.feeding ? 'food' : match.sign?.id ?? '';
    if (board !== this.board) {
      this.board = board;
      this.readAt = match.now + this.between(this.skill.reads);
      this.stand = this.pressAt = null;
      this.collecting = false;
      this.snatching = this.chance(this.skill.snatches);
      this.aloneAt = this.readAt + this.between(this.skill.patience);
      this.mistake = match.sign && this.random() < this.skill.wrong ? this.misread(match, match.sign) : null;
      this.wrongUntil = this.mistake ? this.readAt + this.between(this.skill.wrongLasts) : 0;
      this.stopEatingAt = 0;
    }
    if (!!match.keys !== this.sawKeys) {
      this.sawKeys = !!match.keys;
      this.keysAt = match.now + this.between(this.skill.reads);
      this.wantsKeys = this.random() < this.skill.fanciesKeys;
    }
  }

  /** The same sign with one thing wrong: "wave at the lamp" when it says to dance with it. */
  private misread(match: Match, sign: Sign): Sign {
    const pose = sign.pose && this.pick(POSES.filter((p) => p !== sign.pose));
    const kind = this.pick(match.room.props.filter((k) => k !== sign.hold && k !== sign.near));
    if (sign.pose && (this.random() < 0.5 || !(sign.hold || sign.near))) return { ...sign, pose };
    if (sign.hold) return { ...sign, hold: kind };
    if (sign.near) return { ...sign, near: kind };
    return { ...sign, pose };
  }

  /** Shoves whoever's in front of it, now and then. */
  private temper(match: Match, me: Person): boolean {
    if (me.eating || me.readyAt > match.now) return false;
    const rival = match.players.find((p) => p !== me && this.inFront(match, me, p));
    if (!rival) return false;
    const hasKeys = match.keys?.by === rival.id;
    const worth = hasKeys ? 0.6 : rival.doing || match.heldBy(rival) ? this.mean : this.mean * 0.2;
    if (this.random() >= worth || !this.dares(match, me)) return false;
    match.shove(this.id);
    return true;
  }

  private inFront(match: Match, me: Person, p: Person): boolean {
    if (match.isSafe(p) || p.out || distance(p, me) > SHOVE_REACH * 0.92) return false;
    return Math.abs(angleTo(me.yaw, Math.atan2(p.x - me.x, p.z - me.z))) < 1;
  }

  /** It behaves while the gorilla's looking, mostly. */
  private dares(match: Match, me: Person): boolean {
    return !match.gorilla.sees(me) || this.random() < this.skill.reckless;
  }

  // --- The keys ---

  private keys(match: Match, me: Person): boolean {
    const { keys } = match;
    if (!keys || match.now < this.keysAt) return false;
    if (keys.by === this.id) this.walk(match, me, door);
    // Going for them means leaving the sign, so it only does if it fancies it.
    else if (!this.wantsKeys) return false;
    else this.walk(match, me, keys);
    if (me.holding) match.hold(this.id, false);
    return true;
  }

  // --- Feeding time ---

  private dine(match: Match, me: Person): void {
    if (!isAtTrough(me) || (!me.eating && distance(me, this.seat(match)) > 0.5 && !this.isCrowded(match, me))) {
      this.walk(match, me, this.seat(match));
      return;
    }
    this.stop(match);
    if (this.stopEatingAt === 0 && me.eating) this.stopEatingAt = match.now + this.between(this.skill.eats);
    if (this.stopEatingAt > 0 && match.now >= this.stopEatingAt) {
      this.stopEatingAt = 0;
      if (me.holding) match.hold(this.id, false);
    } else if (!me.holding && me.faceUntil <= match.now) {
      match.hold(this.id, true);
    }
  }

  /** Its own place at the trough. */
  private seat(match: Match): Spot {
    if (!this.stand) {
      const { x, z } = middleOf(trough);
      const turn = this.random() * Math.PI * 2;
      this.stand = { x: x + Math.sin(turn) * 1.1, z: z + Math.cos(turn) * 1.7 };
      pushOut(this.stand, match.room, PLAYER_RADIUS + 0.1);
    }
    return this.stand;
  }

  private isCrowded = (match: Match, me: Person) => match.players.some((p) => p !== me && distance(p, me) < PLAYER_RADIUS * 2.2);

  // --- Peanuts ---

  private peanuts(match: Match, me: Person, sign: Sign | null): boolean {
    const landed = match.peanuts.filter((n) => match.now >= n.landsAt - 0.15 + this.spots && n.goneAt > match.now + 0.4);
    const reach = sign ? PEANUT_NEAR : PEANUT_FAR;
    const near = landed.filter((n) => distance(n, me) <= reach && this.fancies(n));
    if (near.length === 0) {
      this.collecting = false;
      return false;
    }
    if (sign && !this.collecting) {
      // Only when there are plenty, and there's nothing better to do or it's already doing the sign.
      const isBusy = !isRight(sign, me, match.props, match.room) && this.canDo(match, me, sign);
      if (isBusy || near.length < this.greed) return false;
    }
    this.collecting = true;
    this.walk(match, me, near.reduce((a, b) => (distance(b, me) < distance(a, me) ? b : a)));
    return true;
  }

  /** Its own, always. Anyone else's, only as often as its skill says. */
  private fancies({ id, to }: Peanut): boolean {
    if (to === this.id) return true;
    if (!this.fancied.has(id)) this.fancied.set(id, this.chance(this.skill.pinches));
    return this.fancied.get(id)!;
  }

  // --- Signs ---

  private free(match: Match, sign: Sign): Prop[] {
    return match.props.filter((p) => p.kind === sign.hold && p.by === null);
  }
  private canDo(match: Match, me: Person, sign: Sign): boolean {
    return !sign.hold || match.heldBy(me)?.kind === sign.hold || this.free(match, sign).length > 0;
  }

  private perform(match: Match, me: Person, sign: Sign): void {
    const mine = match.heldBy(me);
    if (sign.hold && mine?.kind !== sign.hold) {
      const free = this.free(match, sign);
      if (free.length > 0) {
        const prop = free.reduce((a, b) => (distance(b, me) < distance(a, me) ? b : a));
        if (distance(prop, me) > GRAB_REACH * 0.8) this.walk(match, me, prop);
        // Whatever it had goes down first, with another press.
        else this.press(match, () => match.grab(this.id));
        return;
      }
      // All taken, so it has to come out of someone's hands, or it waits for one to be put down.
      if (!this.snatching) return this.potter(match, me);
      const holders = match.players.filter((p) => p !== me && !p.out && match.heldBy(p)?.kind === sign.hold);
      if (holders.length === 0) return this.potter(match, me);
      const rival = holders.reduce((a, b) => (distance(b, me) < distance(a, me) ? b : a));
      if (match.isSafe(rival) || !this.dares(match, me)) return this.potter(match, me);
      if (!this.inFront(match, me, rival)) this.walk(match, me, rival);
      else if (me.readyAt <= match.now) this.press(match, () => match.shove(this.id));
      return;
    }
    if (sign.near) {
      const all = match.props.filter((p) => p.kind === sign.near);
      const prop = all.reduce((a, b) => (distance(b, me) < distance(a, me) ? b : a));
      if (prop.by !== me.id && distance(prop, me) > NEAR_REACH * 0.8) return this.walk(match, me, prop);
    }
    if (sign.partner && me.partner === null && this.join(match, me, sign)) return;
    if (sign.place && !isAt(me, sign.place)) {
      this.stand ??= this.spotAt(match, sign.place);
      return this.walk(match, me, this.stand);
    }
    if (me.pose === (sign.pose ?? null)) this.stop(match);
    else this.press(match, () => match.pose(this.id, sign.pose ?? null));
  }

  /**
   * Goes to someone who hasn't got a partner, someone already in the pose if there is one, or to the stand-in once it's
   * had enough of looking. True while it's on its way.
   */
  private join(match: Match, me: Person, sign: Sign): boolean {
    const { standIn } = match.room;
    const free = match.players.filter((p) => p !== me && p.partner === null && !p.out);
    // Somebody's right there waiting for it.
    if (free.some((p) => p.pose === sign.pose && distance(p, me) <= PARTNER_REACH * 0.9)) return false;
    if (free.length === 0 || match.now >= this.aloneAt) {
      if (isAt(me, standIn)) return false;
      this.stand ??= this.spotAt(match, standIn);
      this.walk(match, me, this.stand);
      return true;
    }
    const rank = (p: Person) => distance(p, me) - (p.pose === sign.pose ? 3 : 0);
    const friend = free.reduce((a, b) => (rank(b) < rank(a) ? b : a));
    if (distance(friend, me) <= PARTNER_REACH * 0.85) return false;
    this.walk(match, me, friend);
    return true;
  }

  /** Somewhere to stand at one of the places signs send people. */
  private spotAt(match: Match, id: PlaceId): Spot {
    const { box, reach } = places[id];
    for (let i = 0; i < 40; i++) {
      const out = reach * 0.7;
      const spot = { x: this.between([box.x0 - out, box.x1 + out]), z: this.between([box.z0 - out, box.z1 + out]) };
      pushOut(spot, match.room);
      if (isAt(spot, id)) return spot;
    }
    return { x: (box.x0 + box.x1) / 2, z: box.z1 + 0.5 };
  }

  /** Nothing to do but wander about. */
  private potter(match: Match, me: Person): void {
    if (me.pose === 'jump') match.pose(this.id, null);
    if (match.now >= this.wanderUntil) {
      this.wanderUntil = match.now + this.between([1.5, 3.5]);
      this.wander = this.random() < 0.3 ? { x: me.x, z: me.z } : { x: this.between([-EDGE_X + 2, EDGE_X - 2]), z: this.between([-1.5, EDGE_Z - 1]) };
    }
    if (distance(me, this.wander) > 0.5) this.walk(match, me, this.wander, 0.7);
    else this.stop(match);
  }

  // --- Fingers and feet ---

  /** Presses a button after a human sort of pause. */
  private press(match: Match, action: () => void): void {
    this.stop(match);
    if (this.pressAt === null) {
      this.pressAt = match.now + this.between(this.skill.press);
    } else if (match.now >= this.pressAt) {
      this.pressAt = null;
      action();
    }
  }

  private stop(match: Match): void {
    match.steer(this.id, 0, 0, 0);
    this.was.at = match.now;
  }

  private walk(match: Match, me: Person, to: Spot, pace = 1): void {
    this.pressAt = null;
    if (match.now - this.was.at > STUCK_AFTER) {
      if (match.now - this.was.at < STUCK_AFTER * 2 && distance(me, this.was) < 0.25) {
        this.sidestep = { until: match.now + SIDESTEP, way: this.random() < 0.5 ? 1 : -1 };
      }
      this.was = { x: me.x, z: me.z, at: match.now };
    }
    const next = wayRound(me, to, match.room, PLAYER_RADIUS);
    let way = Math.atan2(next.x - me.x, next.z - me.z);
    if (match.now < this.sidestep.until) way += this.sidestep.way * 1.3;
    // The last little bit is slower, so it doesn't dither about on top of something.
    const speed = this.pace * pace * Math.min(1, 0.35 + distance(me, next) * 1.5);
    match.steer(this.id, Math.sin(way) * speed, Math.cos(way) * speed, 0);
  }
}
