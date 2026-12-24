import { Gorilla } from './gorilla.ts';
import { endsByWalking, stepWalk } from './physics.ts';
import { angleTo, bin, chair, chairFront, distance, isAtDoor, isAtTrough, middleOf, pushOut, ROOM_IDS, rooms, starts, trough } from './room.ts';
import type { Room, RoomId, Spot } from './room.ts';
import { GORILLA, TICK_MS } from './shared.ts';
import type { Out, Phase, State } from './shared.ts';
import { fits, isRight, propsFor, signs, twistOf } from './signs.ts';
import type { Pose, PropKind, Sign } from './signs.ts';
import {
  BURST, DAY_CHOICES, DAY_LEVELS, DAY_SECONDS, DROP_FAR, EARLY_PRESS, EAT_EVERY, EAT_WARMS_UP, FACE_SECONDS, FIRST_READY_SECONDS,
  GORILLA_RADIUS, GORILLA_STAYS, GRAB_REACH, INPUT_LASTS, KEYS_BONUS, KEYS_CHANCE, KEYS_FLY, KEYS_REACH, KEYS_SECONDS, KEYS_SLOW,
  KNOCK_SECONDS, OVER_SECONDS, PARTNER_KEEPS, PARTNER_REACH, PEANUT_LASTS, PEEK_AFTER, PEEK_BEFORE, PICK_REACH, PLAYER_RADIUS,
  POUR_SECONDS, PROP_CLEAR, PROP_RADIUS, propCount, PUT_DOWN, READY_SECONDS, RIGHT_SECONDS, SAFE_SECONDS, SCORES_SECONDS, SHOVE_FACING, SHOVE_REACH,
  SHOVE_SLOWS, SHOVE_SPEED, SHOVE_SPILLS, SHOVE_WAIT, SIGHT_GRACE, SIGN_GAP, SIGN_SECONDS, SPILL_FAR, SPILL_SECONDS, STUN_SECONDS,
  SWAP_CHANCE, THROW_FAR, THROW_SECONDS, TIMEOUT_SECONDS, TRICKLE_EVERY, VISIT_AFTER_FOOD, VISIT_BEFORE_FOOD, VISIT_EARLY,
  VISIT_FIRST_DAY,
} from './tuning.ts';

const DT = TICK_MS / 1000;
/** Ticks add up with tiny errors, so times are compared with a little slack. */
const TINY = 1e-6;
/** The animals throw from just outside the glass. */
const CROWD_Z = 5.2;

export interface Person {
  id: string;
  x: number;
  z: number;
  yaw: number;
  /** Sliding from a shove, in meters a second. */
  vx: number;
  vz: number;
  /** Which starting spot is theirs on the first day. */
  seat: number;
  move: [number, number];
  moveUntil: number;
  pose: Pose | null;
  /** How long they've been doing what the sign says, in seconds, and whether that's long enough. */
  rightFor: number;
  doing: boolean;
  /** Who they're doing a sign for two with, and for how long, in seconds. */
  partner: string | null;
  pairedFor: number;
  /** When their next peanut of the trickle is thrown. */
  trickleAt: number;
  /** When they last pressed shove and it hasn't happened yet. */
  pressedAt: number;
  /** When they can shove again. */
  readyAt: number;
  stunUntil: number;
  safeUntil: number;
  shoves: number;
  shoved: number;
  firsts: number;
  /** Whether they're holding Grab down, how long they've been eating, and the mouthfuls that have earned something. */
  holding: boolean;
  eating: boolean;
  eatFor: number;
  bites: number;
  faceUntil: number;
  faces: number;
  /** In trouble with the gorilla, and when their time-out ends. */
  out: Out | null;
  outUntil: number;
  /** How long he's been looking at them, in seconds. */
  watchedFor: number;
  timeouts: number;
  escapes: number;
  score: number;
  today: number;
  seen: number;
}

export interface Prop extends Spot { id: number; kind: PropKind; by: string | null; binned: boolean }
/** `to` is whoever it was thrown to, or knocked out of. Anyone can have it. */
export interface Peanut extends Spot { id: number; to: string; fromX: number; fromZ: number; thrownAt: number; landsAt: number; goneAt: number }

/** The gorilla's keys, once he's dropped them. */
export interface Keys extends Spot { by: string | null; landsAt: number; backAt: number }

/** The trouble a day has in store. Signs are numbered from 0 through the day, and -1 is never. */
export interface Plan {
  /** When the gorilla knocks, in seconds into the day. */
  visits: number[];
  /** Which sign is feeding time instead. */
  feed: number;
  /** Which one a monkey swaps halfway through. */
  swap: number;
  /** Whether the gorilla drops his keys on his first visit. */
  keys: boolean;
}

export interface MatchOptions {
  days?: number;
  /** For testing: every kind of trouble, every day. */
  allTrouble?: boolean;
  /** For testing: the last day's signs, every day. */
  strangest?: boolean;
  /** For testing: every day is in this room. */
  room?: RoomId | null;
  random?: () => number;
}

const round = (n: number, by = 100) => Math.round(n * by) / by;

export class Match {
  phase: Phase = 'ready';
  players: Person[];
  props: Prop[] = [];
  peanuts: Peanut[] = [];
  day = 0;
  readonly days: number;
  /** Which enclosure today is in. */
  room: Room = rooms.living;
  /** The sign that's up, and when it comes down. */
  sign: Sign | null = null;
  signEnds = 0;
  nextSignAt = 0;
  /** Someone has already been first to do this sign. */
  firstDone = false;
  /** How many signs there have been today, counting feeding time. */
  slot = 0;
  /** When a monkey swaps this sign, and how many have been swapped this game. */
  swapAt = Infinity;
  swaps = 0;
  private swappedAt = -Infinity;
  plan: Plan = { visits: [], feed: -1, swap: -1, keys: false };
  feeding: { opensAt: number; endsAt: number } | null = null;
  readonly gorilla = new Gorilla(this);
  keys: Keys | null = null;
  winners: string[] = [];
  now = 0;
  /** When this tick was due, in ms since the game began. Set by the server; tests leave it at 0. */
  madeAt = 0;
  finished = false;
  phaseEnds = 0;

  private readonly random: () => number;
  /** The signs that haven't been up yet this game. */
  private unused: Sign[] = [...signs];
  private lastId = 0;
  private dayStart = 0;
  private readonly allTrouble: boolean;
  private readonly onlyRoom: RoomId | null;
  private readonly strangest: boolean;
  /** The twists that signs have had today. */
  private twists = new Set<string>();

  constructor(ids: string[], { days = DAY_CHOICES[0], allTrouble = false, strangest = false, room = null, random = Math.random }: MatchOptions = {}) {
    this.days = days;
    this.random = random;
    this.allTrouble = allTrouble;
    this.onlyRoom = room;
    this.strangest = strangest;
    this.players = ids.map((id, i): Person => ({
      id, x: 0, z: 0, yaw: 0, vx: 0, vz: 0, seat: i, move: [0, 0], moveUntil: 0, pose: null, rightFor: 0, doing: false,
      partner: null, pairedFor: 0, trickleAt: 0,
      pressedAt: -Infinity, readyAt: 0, stunUntil: 0, safeUntil: 0, shoves: 0, shoved: 0, firsts: 0,
      holding: false, eating: false, eatFor: 0, bites: 0, faceUntil: 0, faces: 0, out: null, outUntil: 0, watchedFor: 0, timeouts: 0, escapes: 0,
      score: 0, today: 0, seen: 0,
    }));
    this.startDay();
  }

  private between([from, to]: readonly [number, number]): number {
    return from + (to - from) * this.random();
  }

  // --- What players can do ---

  steer(id: string, x: number, z: number, n: number): void {
    const p = this.find(id);
    if (!p) return;
    p.seen = n;
    const shrink = Math.max(1, Math.hypot(x, z));
    p.move = [x / shrink, z / shrink];
    p.moveUntil = this.now + INPUT_LASTS;
  }

  /** Strikes a pose, or stops with null. Whatever they were walking toward, they stop for it, except to jump. */
  pose(id: string, pose: Pose | null): void {
    const p = this.able(id);
    // Not with their mouth full.
    if (!p || p.eating) return;
    p.pose = pose;
    if (endsByWalking(pose)) p.move = [0, 0];
  }

  /**
   * Puts down what they're holding, or else picks up the nearest prop, favoring one the sign says to hold and then one
   * it says to be near. At the trough at feeding time, Grab is for eating instead: see `hold`.
   */
  grab(id: string): void {
    const p = this.able(id);
    if (!p || (this.feeding && isAtTrough(p))) return;
    const mine = this.heldBy(p);
    if (mine) {
      this.letGo(mine, { x: p.x + Math.sin(p.yaw) * PUT_DOWN, z: p.z + Math.cos(p.yaw) * PUT_DOWN });
      return;
    }
    const { hold, near } = this.sign ?? {};
    const rank = (prop: Prop) => distance(prop, p) - GRAB_REACH * (prop.kind === hold ? 2 : prop.kind === near ? 1 : 0);
    const inReach = this.props.filter((prop) => prop.by === null && distance(prop, p) <= GRAB_REACH);
    if (inReach.length === 0) return;
    const prop = inReach.reduce((best, other) => (rank(other) < rank(best) ? other : best));
    prop.by = p.id;
    prop.binned = false;
    prop.x = p.x;
    prop.z = p.z;
  }

  /** Whether they're holding Grab down. They eat for as long as they do, at the trough at feeding time. */
  hold(id: string, isDown: boolean): void {
    const p = this.find(id);
    if (p) p.holding = isDown;
  }

  /** Asks for a shove, which happens on the next tick they can. */
  shove(id: string): void {
    const p = this.able(id);
    if (p) p.pressedAt = this.now;
  }

  leave(id: string): void {
    const p = this.find(id);
    if (!p) return;
    const prop = this.heldBy(p);
    if (prop) this.letGo(prop, p);
    this.dropTheirKeys(p, p);
    this.players = this.players.filter((other) => other !== p);
    if (this.phase !== 'over' && this.players.length < 2) this.endGame();
  }

  find(id: string): Person | undefined {
    return this.players.find((p) => p.id === id);
  }

  heldBy(p: Person): Prop | undefined {
    return this.props.find((prop) => prop.by === p.id);
  }

  /** Someone who can do things just now: it's daytime, they haven't just been shoved, and they aren't in trouble. */
  private able(id: string): Person | undefined {
    const p = this.find(id);
    return p && this.phase === 'play' && this.isFree(p) ? p : undefined;
  }

  private isFree(p: Person): boolean {
    return !this.isStunned(p) && p.out === null;
  }
  isStunned(p: Person): boolean {
    return p.stunUntil > this.now + TINY;
  }
  isSafe(p: Person): boolean {
    return p.safeUntil > this.now + TINY;
  }

  letGo(prop: Prop, at: Spot): void {
    prop.by = null;
    prop.x = at.x;
    prop.z = at.z;
    pushOut(prop, this.room, PROP_RADIUS);
  }

  // --- Days ---

  private startDay(): void {
    this.day++;
    this.room = rooms[this.onlyRoom ?? ROOM_IDS[Math.floor(this.random() * ROOM_IDS.length)]!];
    this.twists.clear();
    this.phase = 'ready';
    this.phaseEnds = this.now + (this.day === 1 ? FIRST_READY_SECONDS : READY_SECONDS);
    this.sign = null;
    this.peanuts = [];
    this.props = [];
    for (const p of this.players) {
      Object.assign(p, starts[(p.seat + this.day - 1) % starts.length]!, {
        yaw: 0, vx: 0, vz: 0, move: [0, 0], moveUntil: 0, pose: null, rightFor: 0, doing: false,
        pressedAt: -Infinity, readyAt: 0, stunUntil: 0, safeUntil: 0, today: 0,
        holding: false, eating: false, faceUntil: 0, out: null, outUntil: 0, watchedFor: 0,
      });
    }
    this.slot = 0;
    this.plan = this.planDay();
    for (const kind of this.room.props) this.addProp(kind);
  }

  /** What trouble there'll be today. It gets worse: day 1 only has the gorilla, and only the last day has his keys. */
  private planDay(): Plan {
    const pick = (list: number[]) => list[Math.floor(this.random() * list.length)]!;
    if (this.allTrouble) return { visits: [VISIT_EARLY[0]], feed: 3, swap: pick([0, 1, 2]), keys: true };
    if (this.day === 1) return { visits: [this.between(VISIT_FIRST_DAY)], feed: -1, swap: -1, keys: false };
    const isLast = this.day === this.days;
    // On the last day it's always the last thing, out of the way of the keys.
    const feed = isLast || this.random() < 0.5 ? 3 : 2;
    return {
      visits: [this.between(VISIT_EARLY), this.between(feed === 3 ? VISIT_BEFORE_FOOD : VISIT_AFTER_FOOD)],
      feed,
      swap: this.random() < SWAP_CHANCE ? pick([0, 1, 2, 3].filter((n) => n !== feed)) : -1,
      keys: isLast && this.random() < KEYS_CHANCE,
    };
  }

  private endDay(): void {
    if (this.day >= this.days) {
      this.endGame();
      return;
    }
    this.phase = 'scores';
    this.phaseEnds = this.now + SCORES_SECONDS;
    this.settle();
  }

  private endGame(): void {
    this.phase = 'over';
    this.phaseEnds = this.now + OVER_SECONDS;
    this.settle();
    const best = Math.max(...this.players.map((p) => p.score));
    this.winners = this.players.filter((p) => p.score === best).map((p) => p.id);
  }

  /** Everybody stops where they are, and any peanuts left are swept up. */
  private settle(): void {
    this.endSign();
    this.peanuts = [];
    this.feeding = this.keys = null;
    this.gorilla.vanish();
    for (const prop of this.props) if (prop.by === GORILLA) this.letGo(prop, prop);
    for (const p of this.players) {
      if (p.out) this.letOut(p);
      Object.assign(p, {
        move: [0, 0], vx: 0, vz: 0, pose: null, stunUntil: 0, safeUntil: 0, pressedAt: -Infinity, eating: false, faceUntil: 0, watchedFor: 0,
      });
    }
  }

  // --- Signs and props ---

  private changeSigns(): void {
    if (this.sign) {
      if (this.now >= this.signEnds - TINY) {
        this.endSign();
        this.nextSignAt = this.now + SIGN_GAP;
      } else if (this.now >= this.swapAt - TINY) {
        this.swapSign();
      }
    } else if (this.feeding) {
      if (this.now >= this.feeding.endsAt - TINY) {
        this.feeding = null;
        this.nextSignAt = this.now + SIGN_GAP;
      }
    } else if (this.now >= this.nextSignAt - TINY && this.phaseEnds - this.now >= SIGN_SECONDS - TINY) {
      const n = this.slot++;
      if (n === this.plan.feed) {
        this.startFeeding();
        return;
      }
      const next = this.pickSign();
      if (!next) return;
      this.startSign(next);
      if (n === this.plan.swap) this.swapAt = this.now + SIGN_SECONDS / 2;
    }
  }

  /** A monkey swaps the sign for another, for the time that's left. Being first counts all over again. */
  swapSign(): void {
    const old = this.sign;
    const ends = this.signEnds;
    // Never one that whoever's doing the old one is already doing.
    const next = this.pickSign((s) => s.pose !== undefined && s.pose !== old?.pose);
    this.swapAt = Infinity;
    if (!next) return;
    this.endSign();
    this.startSign(next);
    this.signEnds = ends;
    this.swaps++;
    this.swappedAt = this.now;
  }

  /** One that hasn't been up this game, from today's level, for today's room. A place, two props and a partner take turns. */
  private pickSign(suits: (s: Sign) => boolean = () => true): Sign | undefined {
    const pick = <T>(list: readonly T[]) => list[Math.floor(this.random() * list.length)];
    const level = this.strangest ? 3 : (DAY_LEVELS[this.days] ?? [])[this.day - 1] ?? 3;
    const here = this.unused.filter((s) => fits(s, this.room));
    const today = here.filter((s) => s.level === level);
    const from = [today.filter(suits), today, here].find((list) => list.length > 0) ?? [];
    const twists = [...new Set(from.map(twistOf))];
    const fresh = twists.filter((t) => !this.twists.has(t));
    const twist = pick(fresh.length > 0 ? fresh : twists);
    return pick(from.filter((s) => twistOf(s) === twist));
  }

  startSign(sign: Sign): void {
    this.unused = this.unused.filter((s) => s !== sign);
    // Each has had a turn, so they all go round again.
    if (this.twists.size === 3) this.twists.clear();
    this.twists.add(twistOf(sign));
    this.sign = sign;
    this.signEnds = this.now + SIGN_SECONDS;
    this.swapAt = Infinity;
    this.firstDone = false;
    const needed = propsFor(sign);
    for (const kind of this.room.props) {
      const want = needed.includes(kind) ? propCount(this.players.length) : 1;
      const have = this.props.filter((p) => p.kind === kind);
      for (let n = have.length; n < want; n++) this.addProp(kind);
      // Tidy up the extras from an earlier sign, the ones in the bin first, but never out of anyone's hands.
      const spare = have.filter((p) => p.by === null).sort((a, b) => Number(b.binned) - Number(a.binned));
      const extra = spare.slice(0, Math.max(0, have.length - want));
      this.props = this.props.filter((p) => !extra.includes(p));
    }
  }

  private endSign(): void {
    this.sign = null;
    for (const p of this.players) Object.assign(p, { rightFor: 0, doing: false, partner: null, pairedFor: 0 });
  }

  /** Puts a new prop on a random free spot, away from everyone if there is one. */
  private addProp(kind: PropKind): void {
    const { propSpots } = this.room;
    const free = propSpots.filter((s) => this.props.every((p) => p.by !== null || p.binned || distance(p, s) > PROP_RADIUS * 2));
    const clear = free.filter((s) => this.players.every((p) => distance(p, s) >= PROP_CLEAR));
    const from = clear.length > 0 ? clear : free.length > 0 ? free : propSpots;
    this.props.push({ id: ++this.lastId, kind, by: null, binned: false, ...from[Math.floor(this.random() * from.length)]! });
  }

  // --- Feeding time ---

  startFeeding(): void {
    this.feeding = { opensAt: this.now + POUR_SECONDS, endsAt: this.now + SIGN_SECONDS };
    // One kind of trouble at a time.
    this.gorilla.hurry();
  }

  /** Whoever's holding Grab at the trough eats, and earns more the longer they keep it up. */
  private eat(): void {
    const isOpen = this.feeding !== null && this.now >= this.feeding.opensAt - TINY;
    for (const p of this.players) {
      const can = isOpen && p.holding && this.isFree(p) && p.faceUntil <= this.now + TINY && isAtTrough(p);
      if (!can) {
        // There's no shame in stopping once the food's gone.
        if (isOpen) this.stopEating(p);
        p.eating = false;
        continue;
      }
      if (!p.eating) Object.assign(p, { eating: true, eatFor: 0, bites: 0, pose: null });
      p.eatFor += DT;
      if (p.eatFor < (p.bites + 1) * EAT_EVERY - TINY) continue;
      p.bites++;
      for (let n = p.bites > EAT_WARMS_UP ? 2 : 1; n > 0; n--) this.feed(p);
    }
  }

  /** They stop eating, for whatever reason, and can't hide what they think of it. */
  private stopEating(p: Person): void {
    if (!p.eating) return;
    p.eating = false;
    p.faceUntil = this.now + FACE_SECONDS;
    p.faces++;
  }

  // --- The gorilla ---

  /** He comes when the plan says, and when it's time to look for his keys. */
  private callGorilla(): void {
    const { keys, plan } = this;
    if (keys && this.now >= keys.backAt - KNOCK_SECONDS - TINY) this.gorilla.come({ stays: 0, forKeys: true });
    const next = plan.visits[0];
    if (next === undefined || this.now < this.dayStart + next - TINY) return;
    plan.visits.shift();
    this.gorilla.come({ stays: this.between(GORILLA_STAYS), dropsKeys: plan.keys });
    plan.keys = false;
  }

  putInBin(prop: Prop): void {
    Object.assign(prop, middleOf(bin), { by: null, binned: true });
  }

  /** He's seen them, so they drop everything and freeze. */
  stopThem(p: Person): void {
    this.stopEating(p);
    const prop = this.heldBy(p);
    if (prop) this.letGo(prop, this.near(p, DROP_FAR));
    this.dropTheirKeys(p, this.near(p, DROP_FAR));
    Object.assign(p, { out: 'caught', pose: null, vx: 0, vz: 0, move: [0, 0], pressedAt: -Infinity });
    p.timeouts++;
  }

  /** Into the time-out chair. Whoever was in it gets up early. */
  sitOut(p: Person): void {
    for (const other of this.players) if (other.out === 'chair') this.letOut(other);
    Object.assign(p, middleOf(chair), { yaw: 0.5, out: 'chair', outUntil: this.now + TIMEOUT_SECONDS });
  }

  private letOut(p: Person): void {
    if (p.out === 'chair') Object.assign(p, chairFront);
    p.out = null;
    p.safeUntil = this.now + SAFE_SECONDS;
    pushOut(p, this.room);
  }

  // --- The escape ---

  /** The gorilla's keys fall out of his pocket. He's done for the day, except to come back for them. */
  dropKeys(at: Spot): void {
    this.keys = { x: at.x, z: at.z, by: null, landsAt: this.now + KEYS_FLY, backAt: this.now + KEYS_SECONDS };
    pushOut(this.keys, this.room, PROP_RADIUS);
    this.plan.visits = [];
  }

  private dropTheirKeys(p: Person, at: Spot): void {
    const { keys } = this;
    if (keys?.by !== p.id) return;
    Object.assign(keys, { x: at.x, z: at.z, by: null, landsAt: this.now + KEYS_FLY });
    pushOut(keys, this.room, PROP_RADIUS);
  }

  /** Someone picks the keys up by walking into them, and gets the bonus if they make it to the door. */
  private moveKeys(): void {
    const { keys } = this;
    if (!keys) return;
    if (keys.by === null && this.now >= keys.landsAt - TINY) {
      const near = this.players.filter((p) => this.isFree(p) && distance(p, keys) <= KEYS_REACH);
      if (near.length > 0) keys.by = near.reduce((a, b) => (distance(b, keys) < distance(a, keys) ? b : a)).id;
    }
    const by = keys.by === null ? undefined : this.find(keys.by);
    if (!by) return;
    keys.x = by.x;
    keys.z = by.z;
    if (!isAtDoor(by)) return;
    by.escapes++;
    by.score += KEYS_BONUS;
    by.today += KEYS_BONUS;
    this.keys = null;
  }

  // --- Every tick ---

  tick(): void {
    this.now += DT;
    if (this.phase === 'play') {
      this.changeSigns();
      this.callGorilla();
      for (const p of this.players) this.walk(p);
      this.keepApart();
      this.gorilla.tick();
      for (const p of this.players) p.watchedFor = p.out === null && this.gorilla.sees(p) ? p.watchedFor + DT : 0;
      this.landShoves();
      this.carry();
      this.moveKeys();
      this.eat();
      this.judge();
      this.pickUp();
    }
    if (this.now < this.phaseEnds - TINY) return;
    if (this.phase === 'ready') {
      this.phase = 'play';
      this.phaseEnds = this.now + DAY_SECONDS;
      this.dayStart = this.now;
      this.nextSignAt = this.now + SIGN_GAP;
    } else if (this.phase === 'play') {
      this.endDay();
    } else if (this.phase === 'scores') {
      this.startDay();
    } else {
      this.finished = true;
    }
  }

  private walk(p: Person): void {
    if (p.out) {
      if (p.out === 'chair' && this.now >= p.outUntil - TINY) this.letOut(p);
      return;
    }
    p.x += p.vx * DT;
    p.z += p.vz * DT;
    const slow = Math.exp(-SHOVE_SLOWS * DT);
    p.vx *= slow;
    p.vz *= slow;
    if (this.isStunned(p)) {
      pushOut(p, this.room);
      return;
    }
    // You stay put to eat, and face your dinner.
    if (p.eating) {
      const { x, z } = middleOf(trough);
      p.yaw = Math.atan2(x - p.x, z - p.z);
      pushOut(p, this.room);
      return;
    }
    const [dx, dz] = p.moveUntil > this.now ? p.move : [0, 0];
    if ((dx || dz) && endsByWalking(p.pose)) p.pose = null;
    stepWalk(p, dx, dz, DT, p.pose, this.room, this.keys?.by === p.id ? KEYS_SLOW : 1);
  }

  isWatched(p: Person): boolean {
    return p.watchedFor >= SIGHT_GRACE - TINY;
  }

  /** Stops people standing inside each other, or the gorilla. */
  private keepApart(): void {
    const about = this.players.filter((p) => p.out === null || p.out === 'caught');
    for (const p of about) {
      const { gorilla } = this;
      const near = distance(p, gorilla);
      const room = PLAYER_RADIUS + GORILLA_RADIUS;
      if (gorilla.isIn && gorilla.who !== p && near < room && near > 0.01) {
        // He doesn't budge.
        p.x += ((p.x - gorilla.x) / near) * (room - near);
        p.z += ((p.z - gorilla.z) / near) * (room - near);
        pushOut(p, this.room);
      }
      for (const other of about) {
        if (p === other) continue;
        const far = distance(p, other);
        if (far >= PLAYER_RADIUS * 2) continue;
        const push = (PLAYER_RADIUS * 2 - far) / 2;
        const [nx, nz] = far > 0.01 ? [(other.x - p.x) / far, (other.z - p.z) / far] : [1, 0];
        p.x -= nx * push;
        p.z -= nz * push;
        other.x += nx * push;
        other.z += nz * push;
        pushOut(p, this.room);
        pushOut(other, this.room);
      }
    }
  }

  /** Works out every shove happening now before anyone is knocked back, so two people can shove each other. */
  private landShoves(): void {
    const hits: [Person, Person][] = [];
    for (const p of this.players) {
      if (!this.isFree(p) || p.readyAt > this.now + TINY || this.now - p.pressedAt > EARLY_PRESS + DT + TINY) continue;
      p.pressedAt = -Infinity;
      p.readyAt = this.now + SHOVE_WAIT;
      p.shoves++;
      // Lunging at someone gets you up.
      if (endsByWalking(p.pose)) p.pose = null;
      this.stopEating(p);
      const rivals = this.players.filter((rival) => rival !== p && this.canShove(p, rival));
      if (rivals.length > 0) hits.push([p, rivals.reduce((a, b) => (distance(b, p) < distance(a, p) ? b : a))]);
    }
    const done = new Set<Person>();
    for (const [p, rival] of hits) {
      if (done.has(rival)) continue;
      done.add(rival);
      this.knock(p, rival);
    }
    // Everyone's shove has landed before he does anything about it.
    for (const [p] of hits) if (this.isWatched(p)) this.gorilla.catches(p);
  }

  private canShove(p: Person, rival: Person): boolean {
    const far = distance(p, rival);
    if (this.isSafe(rival) || rival.out !== null || far > SHOVE_REACH) return false;
    return Math.cos(angleTo(p.yaw, Math.atan2(rival.x - p.x, rival.z - p.z))) >= SHOVE_FACING;
  }

  private knock(p: Person, rival: Person): void {
    const way = Math.atan2(rival.x - p.x, rival.z - p.z);
    rival.vx = Math.sin(way) * SHOVE_SPEED;
    rival.vz = Math.cos(way) * SHOVE_SPEED;
    rival.stunUntil = this.now + STUN_SECONDS;
    rival.safeUntil = rival.stunUntil + SAFE_SECONDS;
    rival.pose = null;
    rival.pressedAt = -Infinity;
    rival.move = [0, 0];
    rival.shoved++;
    const prop = this.heldBy(rival);
    if (prop) this.letGo(prop, this.near(rival, DROP_FAR));
    this.dropTheirKeys(rival, this.near(rival, DROP_FAR));
    this.stopEating(rival);
    const spill = Math.min(SHOVE_SPILLS, rival.today);
    rival.score -= spill;
    rival.today -= spill;
    for (let i = 0; i < spill; i++) this.throwPeanut(rival, SPILL_FAR, rival, SPILL_SECONDS);
  }

  /** A random spot this far from someone. */
  private near(at: Spot, far: readonly [number, number]): Spot {
    const turn = this.random() * Math.PI * 2;
    const out = this.between(far);
    return { x: at.x + Math.sin(turn) * out, z: at.z + Math.cos(turn) * out };
  }

  private carry(): void {
    for (const prop of this.props) {
      const by = prop.by === null ? undefined : prop.by === GORILLA ? this.gorilla : this.find(prop.by);
      if (!by) continue;
      prop.x = by.x;
      prop.z = by.z;
    }
  }

  /**
   * On a sign for two, puts people who are doing it and are near each other into pairs, the nearest first. A pair stays
   * together until one of them stops or moves away, so a third can't break it up, except with a shove.
   */
  private pairUp(sign: Sign): void {
    const ready = this.players.filter((p) => this.isFree(p) && p.pose === (sign.pose ?? null));
    for (const p of this.players) {
      const partner = p.partner === null ? undefined : ready.find((other) => other.id === p.partner);
      if (partner && ready.includes(p) && distance(p, partner) <= PARTNER_KEEPS) p.pairedFor += DT;
      else Object.assign(p, { partner: null, pairedFor: 0 });
    }
    const alone = ready.filter((p) => p.partner === null);
    const couples = alone.flatMap((a, i) => alone.slice(i + 1).map((b) => ({ a, b, far: distance(a, b) })));
    for (const { a, b, far } of couples.sort((one, two) => one.far - two.far)) {
      if (far > PARTNER_REACH || a.partner !== null || b.partner !== null) continue;
      Object.assign(a, { partner: b.id, pairedFor: DT });
      Object.assign(b, { partner: a.id, pairedFor: DT });
    }
  }

  /** Who's doing what the sign says, and the peanuts that earns. */
  private judge(): void {
    const { sign } = this;
    if (!sign) return;
    if (sign.partner) this.pairUp(sign);
    let started: Person[] = [];
    for (const p of this.players) {
      p.rightFor = this.isFree(p) && isRight(sign, p, this.props, this.room) ? p.rightFor + DT : 0;
      const doing = p.rightFor >= RIGHT_SECONDS - TINY;
      if (doing && !p.doing) {
        started.push(p);
        p.trickleAt = this.now + TRICKLE_EVERY;
      } else if (doing && this.now >= p.trickleAt - TINY) {
        this.feed(p);
        p.trickleAt += TRICKLE_EVERY;
      }
      p.doing = doing;
    }
    // On a sign for two, only a pair can be first, even if one of them was already doing it with the stand-in.
    if (sign.partner) started = this.players.filter((p) => p.doing && p.pairedFor >= RIGHT_SECONDS - TINY);
    // Two people who get there on the same tick were both first.
    if (this.firstDone || started.length === 0) return;
    this.firstDone = true;
    for (const p of started) {
      p.firsts++;
      for (let i = 0; i < BURST; i++) this.feed(p);
    }
  }

  /** An animal throws a peanut near someone. */
  private feed(p: Person): void {
    const from = { x: p.x * 0.6 + this.between([-2, 2]), z: CROWD_Z };
    this.throwPeanut(p, THROW_FAR, from, THROW_SECONDS);
  }

  private throwPeanut(to: Person, far: readonly [number, number], from: Spot, inAir: number): void {
    const at = { ...this.near(to, far) };
    pushOut(at, this.room, PROP_RADIUS);
    const landsAt = this.now + inAir;
    this.peanuts.push({
      id: ++this.lastId, to: to.id, x: at.x, z: at.z, fromX: from.x, fromZ: from.z, thrownAt: this.now, landsAt, goneAt: landsAt + PEANUT_LASTS,
    });
  }

  private pickUp(): void {
    this.peanuts = this.peanuts.filter((nut) => {
      if (this.now < nut.landsAt - TINY) return true;
      if (this.now >= nut.goneAt - TINY) return false;
      const takers = this.players.filter((p) => this.isFree(p) && distance(p, nut) <= PICK_REACH);
      if (takers.length === 0) return true;
      // If two people get there together, it's the nearer one's.
      const taker = takers.reduce((a, b) => (distance(b, nut) < distance(a, nut) ? b : a));
      taker.score++;
      taker.today++;
      return false;
    });
  }

  /** Everyone sees the same thing. */
  view(): State {
    /** A time on the clock browsers use. */
    const stamp = (time: number) => Math.round(this.madeAt + (time - this.now) * 1000);
    return {
      phase: this.phase,
      at: Math.round(this.madeAt),
      day: this.day,
      days: this.days,
      room: this.room.id,
      clock: round(Math.max(0, this.phaseEnds - this.now)),
      swaps: this.swaps,
      peek: this.phase === 'play' && (this.now >= this.swapAt - PEEK_BEFORE || this.now < this.swappedAt + PEEK_AFTER),
      feeding: this.feeding && {
        left: round(Math.max(0, this.feeding.endsAt - this.now)), ready: this.now >= this.feeding.opensAt - TINY,
      },
      gorilla: this.gorilla.view(),
      keys: this.keys && {
        x: round(this.keys.x), z: round(this.keys.z), by: this.keys.by, left: round(Math.max(0, this.keys.backAt - this.now)),
      },
      sign: this.sign && { id: this.sign.id, left: round(Math.max(0, this.signEnds - this.now)) },
      players: this.players.map((p) => ({
        id: p.id,
        x: round(p.x),
        z: round(p.z),
        yaw: round(angleTo(0, p.yaw)),
        pose: p.pose,
        doing: p.doing || p.eating,
        partner: p.partner,
        wait: round(Math.max(0, p.readyAt - this.now)),
        stunned: this.isStunned(p),
        safe: this.isSafe(p),
        shoves: p.shoves,
        shoved: p.shoved,
        firsts: p.firsts,
        eating: p.eating,
        face: p.faceUntil > this.now + TINY,
        out: p.out,
        outLeft: round(p.out === 'chair' ? Math.max(0, p.outUntil - this.now) : 0),
        watched: this.isWatched(p),
        faces: p.faces,
        timeouts: p.timeouts,
        escapes: p.escapes,
        score: p.score,
        today: p.today,
        seen: p.seen,
      })),
      props: this.props.map((p) => ({ id: p.id, kind: p.kind, x: round(p.x), z: round(p.z), by: p.by, binned: p.binned })),
      peanuts: this.peanuts.map((n) => ({
        id: n.id, x: round(n.x), z: round(n.z), fromX: round(n.fromX), fromZ: round(n.fromZ),
        thrownAt: stamp(n.thrownAt), landsAt: stamp(n.landsAt), goneAt: stamp(n.goneAt),
      })),
      winners: this.winners,
    };
  }
}
