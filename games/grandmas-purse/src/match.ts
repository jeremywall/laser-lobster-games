import { deal } from './deal.ts';
import type { ItemKind, Trait } from './items.ts';
import { fits } from './items.ts';
import { landsOn, layJunk, moveJunk, newJunk, pushJunk } from './junk.ts';
import type { Junk } from './junk.ts';
import { BODY_KEYS, hop, keepInside, nudge, onGround, step } from './physics.ts';
import type { Body } from './physics.ts';
import { angleTo, groundAt, HAND_SPOTS, STARTS } from './purse.ts';
import type { Spot } from './purse.ts';
import { handsOf, TICK_MS } from './shared.ts';
import type { EventKind, HandStage, HandView, Phase, State, Status, ViewKind, Zone, ZoneKind } from './shared.ts';
import { goingFor, isJump, launch, needsGround, zoneAt } from './tricks.ts';
import {
  BLAST_LIFT, BLAST_REACH, BLAST_SPEED, CLOUD_LASTS, CLOUD_SIZE, CLUE_TIMES, DIZZY_SECONDS, DROP_SECONDS, EARLY_PRESS, EVENTS, EVENT_CHANCE,
  EVENT_REACHES, EVENT_WARNING, FIRST_POINTS, FIRST_REACH, FIRST_READY_SECONDS, FREEZE_SECONDS, GULP_REACH, GULP_SECONDS, HAND_APART, HAND_REACH,
  HAND_WANDER, INK_AHEAD, INK_LASTS, INK_SIZE, INPUT_LASTS, ITEM_HEIGHT, ITEM_RADIUS, ITEM_STATS, JINGLE_REACH, JOLT_EVERY, JOLT_LIFT, JOLT_SPEED,
  JUNK_COVERS, JUNK_LIFT, JUNK_MOST, JUNK_SHOVED, LATER_POINTS, LIFT_SECONDS, MAX_REWIND, NIP_LIFT, NIP_SPEED, OVER_HAND, OVER_SECONDS, PUDDLE_LASTS,
  PUDDLE_SIZE, REACHES, READY_SECONDS, RING_AFTER, RING_REACH, ROLL_KNOCK, ROLL_KNOCKS_ABOVE, ROUND_CHOICES, SCORES_SECONDS, SHADOW_SECONDS,
  SHOO_LIFT, SHOO_REACH, SHOO_SPEED, SHOVE_ARC, SHOVE_COUNTS, SHOVE_LIFT, SHOVE_POINTS, SHOVE_REACH, SHOVE_SPEED, SHOVE_WAIT, SPIT_LIFT, SPIT_SPEED,
  SPLASH_LIFT, SPLASH_REACH, SPLASH_SPEED, STAY_POINTS, STICK_REACH, STICK_ROPE, STICK_SECONDS, STICK_SNAPS, STINK_LASTS, STINK_SIZE, STREAK_APART,
  STREAK_LASTS, STREAK_SIZE, TRICK_STATS,
} from './tuning.ts';

const DT = TICK_MS / 1000;
/** Ticks add up with tiny errors, so times are compared with a little slack. */
const TINY = 1e-6;
/** How many ticks back a shove can look. */
const REWIND_TICKS = Math.round(MAX_REWIND / DT);
const REACH_SECONDS = SHADOW_SECONDS + DROP_SECONDS + LIFT_SECONDS;
/** What everyone starts a round with. */
const FRESH = {
  move: [0, 0] as [number, number], moveUntil: 0, hopPressed: -Infinity, shovePressed: -Infinity, trickPressed: -Infinity, readyAt: 0, dizzyUntil: 0,
  frozenUntil: 0, deafUntil: 0, trickUntil: 0, trickReadyAt: 0, pulls: null, pullsUntil: 0, holds: null, holdsUntil: 0, hiding: false, peek: 0, drewAt: null, shovedBy: null,
  shovedAt: -Infinity, gained: 0,
};
/** How long a round lasts if every reach is needed. */
export const PLAY_SECONDS = FIRST_REACH + REACHES * REACH_SECONDS;

export interface Person extends Body {
  id: string;
  /** Which starting spot is theirs in the first round. */
  seat: number;
  kind: ItemKind;
  /** How many rounds they've been the right item. */
  fitted: number;
  status: Status;
  move: [number, number];
  moveUntil: number;
  /** When they last pressed each button and it hasn't happened yet. */
  hopPressed: number;
  shovePressed: number;
  trickPressed: number;
  /** How many ticks behind the server their screen was when they pressed shove, and when they pressed trick. */
  behind: number;
  trickBehind: number;
  /** When they can shove again. */
  readyAt: number;
  dizzyUntil: number;
  frozenUntil: number;
  /** Until when they can't shove or do tricks, because of a phone. */
  deafUntil: number;
  /** When their trick ends, and when they can do it again. */
  trickUntil: number;
  trickReadyAt: number;
  tricks: number;
  /** Gum: who's stuck to it, and until when. */
  pulls: string | null;
  pullsUntil: number;
  /** Smaller purse: who it's swallowed, and until when. */
  holds: string | null;
  holdsUntil: number;
  /** Tissues: under one that popped out of the pack. */
  hiding: boolean;
  /** Glasses: which of this round's reaches they're peeking at, from 0. */
  peek: number;
  /** Lipstick: where it last left a spot of its streak. */
  drewAt: Spot | null;
  /** Who last shoved them, or moved them with a trick, and when. */
  shovedBy: string | null;
  shovedAt: number;
  /** Where they were in the last few ticks, newest first, for judging a shove by what the shover saw. */
  past: { x: number; y: number; z: number }[];
  shoves: number;
  hops: number;
  shoved: number;
  jolted: number;
  score: number;
  gained: number;
  seen: number;
}

export interface Hand extends Spot {
  n: number;
  stage: HandStage;
  /** When this stage ends. */
  ends: number;
  caught: string | null;
  right: boolean;
}

/** The odd thing that happens this round. */
export interface OddEvent {
  kind: EventKind;
  /** Which reach it goes with, from 1. */
  reach: number;
  /** When it starts and ends, in seconds after "go". The warning comes first. */
  starts: number;
  ends: number;
  /** How many times she's shaken the purse. */
  jolts: number;
}

export interface MatchOptions {
  rounds?: number;
  view?: ViewKind;
  random?: () => number;
}

export const eventAt = (kind: EventKind, reach: number): OddEvent => {
  const { before, lasts } = EVENTS[kind];
  const starts = FIRST_REACH + (reach - 1) * REACH_SECONDS - before;
  return { kind, reach, starts, ends: starts + lasts, jolts: 0 };
};

const round = (n: number, by = 100) => Math.round(n * by) / by;

export class Match {
  phase: Phase = 'ready';
  players: Person[];
  round = 0;
  winners: string[] = [];
  now = 0;
  /** When this tick was due, in ms since the game began. Set by the server; tests leave it at 0. */
  madeAt = 0;
  finished = false;
  phaseEnds = 0;
  /** When "go" was. */
  startedAt = 0;
  wanted: ItemKind = 'mint';
  /** All three clues, in the order she gives them. */
  clues: Trait[] = [];
  hand: Hand | null = null;
  /** Her other hand, while it's joining in. It does everything at the same time as the first. */
  other: Hand | null = null;
  /** Where the hand comes down this round, in order, and where the other one would. */
  spots: Spot[] = [];
  otherSpots: Spot[] = [];
  /** This round's odd event, and the last one there was. */
  event: OddEvent | null = null;
  private lastEvent: EventKind | null = null;
  /** How many right items have been picked this round. */
  picked = 0;
  /** What tricks have left lying about. */
  zones: Zone[] = [];
  junk: Junk[] = [];
  /** Numbers for the zones and junk, so browsers can tell them apart. */
  private made = 0;

  readonly rounds: number;
  private readonly viewKind: ViewKind;
  private readonly random: () => number;

  constructor(ids: string[], { rounds = ROUND_CHOICES[0], view = 'above', random = Math.random }: MatchOptions = {}) {
    this.rounds = rounds;
    this.viewKind = view;
    this.random = random;
    this.players = ids.map((id, i): Person => ({
      id, seat: i, kind: 'mint', fitted: 0, status: 'in', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, gone: 0,
      ...FRESH, behind: 0, trickBehind: 0, past: [], shoves: 0, hops: 0, shoved: 0, jolted: 0, tricks: 0, score: 0, seen: 0,
    }));
    this.startRound();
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

  /** Asks for a hop, which starts on the next tick they're on the ground. */
  hop(id: string): void {
    const p = this.find(id);
    if (p && this.phase === 'play') p.hopPressed = this.now;
  }

  /** Asks for a shove, on the next tick they can. `shownAt` is the moment (as `at`) their screen was showing. */
  shove(id: string, shownAt = this.madeAt): void {
    const p = this.find(id);
    if (!p || this.phase !== 'play') return;
    p.shovePressed = this.now;
    p.behind = this.ticksSince(shownAt);
  }

  /** Asks for their item's trick, the same way. */
  trick(id: string, shownAt = this.madeAt): void {
    const p = this.find(id);
    if (!p || this.phase !== 'play') return;
    p.trickPressed = this.now;
    p.trickBehind = this.ticksSince(shownAt);
  }

  private ticksSince(shownAt: number): number {
    return Math.min(REWIND_TICKS, Math.max(0, Math.round((this.madeAt - shownAt) / TICK_MS)));
  }

  leave(id: string): void {
    const leaver = this.find(id);
    if (!leaver) return;
    this.uncover(leaver);
    this.letOut(leaver);
    const held = this.holder(leaver);
    if (held) this.letOut(held);
    this.players = this.players.filter((p) => p.id !== id);
    // The hand carries on, empty.
    for (const hand of handsOf(this)) if (hand.caught === id) hand.caught = null;
    if (this.phase !== 'over' && this.players.length < 2) this.endGame();
  }

  find(id: string): Person | undefined {
    return this.players.find((p) => p.id === id);
  }

  isRight(p: Person): boolean {
    return fits(p.kind, this.clues);
  }

  /** The clues she's given so far. */
  given(): Trait[] {
    return this.phase === 'play' ? this.clues.filter((_, i) => this.now - this.startedAt >= CLUE_TIMES[i]! - TINY) : [];
  }

  /** Whether their trick is on right now. */
  tricking(p: Person): boolean {
    return p.trickUntil > this.now + TINY;
  }

  /** Dizzy or frozen, so they can't do anything. */
  stunned(p: Person): boolean {
    return Math.max(p.dizzyUntil, p.frozenUntil) > this.now + TINY;
  }

  /** Can't shove or do tricks, for a phone ringing. */
  deaf(p: Person): boolean {
    return p.deafUntil > this.now + TINY;
  }

  /** The purse that's swallowed them, if one has. They go where it goes, and nothing else can happen to them. */
  holder(p: Person): Person | undefined {
    return this.players.find((o) => o.holds === p.id);
  }

  /** Whether she's shut the purse, so nobody can see. */
  isDark(): boolean {
    return this.eventNow()?.kind === 'dark';
  }

  /** The event that's happening right now, if one is. Not while it's only a warning. */
  eventNow(): OddEvent | null {
    const since = this.now - this.startedAt;
    return this.phase === 'play' && this.event && since >= this.event.starts - TINY && since < this.event.ends - TINY ? this.event : null;
  }

  /** The junk someone's hiding under, if they are. */
  cover(p: Person): Junk | undefined {
    return this.junk.find((j) => j.on === p.id);
  }

  /** Where the hand goes next, for someone peeking through the glasses. */
  peeked(p: Person): Spot | null {
    return p.kind === 'glasses' && this.tricking(p) ? this.spots[p.peek] ?? null : null;
  }

  // --- Rounds ---

  private startRound(): void {
    this.round++;
    this.phase = 'ready';
    this.phaseEnds = this.now + (this.round === 1 ? FIRST_READY_SECONDS : READY_SECONDS);
    this.hand = this.other = null;
    this.picked = 0;
    const seats = this.players.map((p) => ({ id: p.id, fitted: p.fitted, kind: this.round === 1 ? null : p.kind }));
    const { kinds, wanted, clues } = deal(seats, this.round, this.rounds, this.random);
    this.wanted = wanted;
    this.clues = clues;
    this.spots = this.planReaches();
    this.otherSpots = this.spots.map((spot) => {
      const far = HAND_SPOTS.filter((s) => Math.hypot(s.x - spot.x, s.z - spot.z) >= HAND_APART);
      return this.wander(far[Math.floor(this.random() * far.length)]!);
    });
    for (const p of this.players) {
      const start = STARTS[(p.seat + this.round - 1) % STARTS.length]!;
      Object.assign(p, start, {
        kind: kinds.get(p.id)!, status: 'in', y: groundAt(start.x, start.z), vx: 0, vy: 0, vz: 0, yaw: Math.atan2(-start.x, -start.z), gone: 0,
        ...FRESH, past: [],
      });
      if (this.isRight(p)) p.fitted++;
    }
    this.event = this.planEvent();
    this.zones = [];
    this.junk = layJunk(this.made, this.random);
    this.made += this.junk.length;
  }

  /** A different part of the purse each time, and never close to the last one. */
  private planReaches(): Spot[] {
    const left = [...HAND_SPOTS];
    const plan: Spot[] = [];
    let last: Spot | null = null;
    while (plan.length < REACHES) {
      const from: Spot | null = last;
      const far: Spot[] = left.filter((s) => !from || Math.hypot(s.x - from.x, s.z - from.z) >= HAND_APART);
      const choices: Spot[] = far.length > 0 ? far : left;
      const spot: Spot = choices[Math.floor(this.random() * choices.length)]!;
      left.splice(left.indexOf(spot), 1);
      plan.push(this.wander(spot));
      last = spot;
    }
    return plan;
  }

  /** Not quite the same place each time. */
  private wander(spot: Spot): Spot {
    const [turn, off] = [this.random() * Math.PI * 2, this.random() * HAND_WANDER];
    return { x: spot.x + Math.cos(turn) * off, z: spot.z + Math.sin(turn) * off };
  }

  /** From the middle of the game on, most rounds have an odd event, and never the same one as last time. */
  private planEvent(): OddEvent | null {
    if (this.round * 2 <= this.rounds || (this.round < this.rounds && this.random() >= EVENT_CHANCE)) return null;
    const kinds = (Object.keys(EVENTS) as EventKind[]).filter((k) => k !== this.lastEvent);
    this.lastEvent = kinds[Math.floor(this.random() * kinds.length)]!;
    // With only one to pick, the round could be over after the first reach.
    const reaches = Math.min(EVENT_REACHES, this.players.filter((p) => this.isRight(p)).length);
    return eventAt(this.lastEvent, 1 + Math.floor(this.random() * reaches));
  }

  private endRound(): void {
    for (const p of this.players) {
      if (p.status === 'in' && !this.isRight(p)) this.score(p, STAY_POINTS);
    }
    if (this.round >= this.rounds) {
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

  /** Everybody stops where they are. */
  private settle(): void {
    this.hand = this.other = null;
    this.event = null;
    this.zones = [];
    for (const p of this.players) {
      p.pulls = p.holds = null;
      p.trickUntil = p.frozenUntil = p.deafUntil = 0;
      p.move = [0, 0];
      p.vx = p.vy = p.vz = 0;
      p.y = groundAt(p.x, p.z);
      p.dizzyUntil = 0;
      if (p.status === 'held') p.status = this.isRight(p) ? 'picked' : 'tossed';
    }
  }

  private score(p: Person, points: number): void {
    p.score += points;
    p.gained += points;
  }

  // --- Every tick ---

  tick(): void {
    this.now += DT;
    if (this.phase === 'play') {
      this.useShoves();
      this.useTricks();
      this.shake();
      for (const p of this.loose()) this.walk(p);
      this.pull();
      this.gulp();
      this.rollOver();
      this.shoo();
      this.ring();
      this.keepApart();
      this.carryOn();
      this.moveLooseJunk();
      for (const p of this.inside()) {
        p.past.unshift({ x: p.x, y: p.y, z: p.z });
        p.past.length = Math.min(p.past.length, REWIND_TICKS + 1);
      }
      if (this.reachIn()) this.endRound();
      return;
    }
    if (this.now < this.phaseEnds - TINY) return;
    if (this.phase === 'ready') {
      this.phase = 'play';
      this.startedAt = this.now;
      this.phaseEnds = this.now + PLAY_SECONDS;
    } else if (this.phase === 'scores') {
      this.startRound();
    } else {
      this.finished = true;
    }
  }

  inside(): Person[] {
    return this.players.filter((p) => p.status === 'in');
  }

  /** Everyone in the purse who isn't swallowed by a smaller one. */
  loose(): Person[] {
    return this.inside().filter((p) => !this.holder(p));
  }

  private pressed(at: number): boolean {
    return this.now - at <= EARLY_PRESS + DT + TINY;
  }

  private walk(p: Person): void {
    const up = !onGround(p);
    if (!this.stunned(p) && this.pressed(p.hopPressed) && !up) {
      p.hopPressed = -Infinity;
      p.hops++;
      this.uncover(p);
      hop(p, p.kind);
    }
    const [dx, dz] = p.moveUntil > this.now ? p.move : [0, 0];
    step(p, dx, dz, DT, p.kind, goingFor({
      id: p.id, kind: p.kind, tricking: this.tricking(p), dizzy: p.dizzyUntil > this.now + TINY, frozen: p.frozenUntil > this.now + TINY,
      pulling: p.pulls !== null, pulled: this.puller(p) !== undefined,
    }, p, this.zones));
    if (!up || !onGround(p)) return;
    // Landed.
    if (isJump(p.kind)) p.trickUntil = Math.min(p.trickUntil, this.now);
    this.getUnder(p);
  }

  /** Works out everyone's shoves before anybody goes flying, so two people can shove each other. */
  private useShoves(): void {
    const hits: { by: Person; rival: Person; nx: number; nz: number }[] = [];
    for (const p of this.loose()) {
      if (!this.pressed(p.shovePressed) || p.readyAt > this.now + TINY || this.stunned(p) || this.deaf(p)) continue;
      p.shovePressed = -Infinity;
      p.readyAt = this.now + SHOVE_WAIT;
      p.shoves++;
      this.uncover(p);
      for (const j of this.junk) {
        const [dx, dz] = [j.x - p.x, j.z - p.z];
        const far = Math.hypot(dx, dz);
        if (j.on || far > SHOVE_REACH || (far > 0.3 && Math.abs(angleTo(p.yaw, Math.atan2(dx, dz))) > SHOVE_ARC)) continue;
        this.blow(j, dx, dz);
      }
      for (const rival of this.loose()) {
        if (rival === p) continue;
        const saw = rival.past[Math.min(p.behind, rival.past.length - 1)] ?? rival;
        const [dx, dz] = [saw.x - p.x, saw.z - p.z];
        const far = Math.hypot(dx, dz);
        if (far > SHOVE_REACH || Math.abs(saw.y - p.y) > ITEM_HEIGHT) continue;
        // Right on top of each other, every way is ahead.
        if (far > 0.3 && Math.abs(angleTo(p.yaw, Math.atan2(dx, dz))) > SHOVE_ARC) continue;
        hits.push({ by: p, rival, nx: far > 0.01 ? dx / far : Math.sin(p.yaw), nz: far > 0.01 ? dz / far : Math.cos(p.yaw) });
      }
    }
    for (const { by, rival, nx, nz } of hits) this.fling(rival, by, nx, nz, SHOVE_SPEED, SHOVE_LIFT);
  }

  /** Sends someone flying. If they're then grabbed by mistake, `by` gets the point. */
  private fling(rival: Person, by: Person, nx: number, nz: number, speed: number, lift: number): void {
    // A tissue from the pack takes it for them.
    const saved = rival.hiding;
    this.uncover(rival, nx, nz);
    if (saved) return;
    rival.vx = (nx * speed) / ITEM_STATS[rival.kind].weight;
    rival.vz = (nz * speed) / ITEM_STATS[rival.kind].weight;
    rival.vy = lift;
    rival.dizzyUntil = this.now + DIZZY_SECONDS;
    rival.frozenUntil = 0;
    rival.shoved++;
    this.movedBy(rival, by);
    this.breakHolds(rival);
  }

  /** Whatever's sticking to someone, or in them, comes loose. */
  private breakHolds(p: Person): void {
    for (const gum of [p, this.puller(p)]) if (gum?.pulls) this.unstick(gum);
    this.letOut(p);
  }

  private movedBy(rival: Person, by: Person): void {
    rival.shovedBy = by.id;
    rival.shovedAt = this.now;
  }

  // --- Tricks. How they change your own moves is in tricks.ts. ---

  private useTricks(): void {
    for (const p of this.loose()) {
      if (!this.pressed(p.trickPressed) || p.trickReadyAt > this.now + TINY || this.stunned(p) || this.deaf(p)) continue;
      if (needsGround(p.kind) && !onGround(p)) continue;
      // Nothing to peek at once the last reach has begun.
      if (p.kind === 'glasses' && (this.hand?.n ?? 0) >= REACHES) continue;
      const { lasts, wait } = TRICK_STATS[p.kind];
      p.trickPressed = -Infinity;
      p.trickUntil = this.now + lasts;
      p.trickReadyAt = this.now + wait;
      p.tricks++;
      if (p.kind !== 'tissues') this.uncover(p);
      launch(p, p.kind, p.moveUntil > this.now ? p.move : [0, 0]);
      if (p.kind === 'mint') this.blast(p, BLAST_REACH, BLAST_SPEED, BLAST_LIFT);
      if (p.kind === 'goldfish') {
        this.blast(p, SPLASH_REACH, SPLASH_SPEED, SPLASH_LIFT);
        this.leaveBehind('puddle', p, PUDDLE_SIZE, PUDDLE_LASTS, p);
      }
      if (p.kind === 'sandwich') this.leaveBehind('stink', p, STINK_SIZE, STINK_LASTS, p);
      if (p.kind === 'keys') for (const { rival } of this.near(p, JINGLE_REACH)) this.freeze(rival);
      if (p.kind === 'tissues') this.popTissue(p);
      if (p.kind === 'pen') this.leaveBehind('ink', { x: p.x + Math.sin(p.yaw) * INK_AHEAD, z: p.z + Math.cos(p.yaw) * INK_AHEAD }, INK_SIZE, INK_LASTS, p);
      if (p.kind === 'perfume') this.leaveBehind('cloud', p, CLOUD_SIZE, CLOUD_LASTS, p);
      if (p.kind === 'glasses') p.peek = this.hand?.n ?? 0;
      p.drewAt = null;
    }
  }

  /** Rivals this close to where they were on `p`'s screen, and which way they are. */
  private near(p: Person, reach: number): { rival: Person; nx: number; nz: number }[] {
    return this.loose().flatMap((rival) => {
      const saw = rival.past[Math.min(p.trickBehind, rival.past.length - 1)] ?? rival;
      const [dx, dz] = [saw.x - p.x, saw.z - p.z];
      const far = Math.hypot(dx, dz);
      if (rival === p || far > reach) return [];
      return [{ rival, nx: far > 0.01 ? dx / far : Math.sin(p.yaw), nz: far > 0.01 ? dz / far : Math.cos(p.yaw) }];
    });
  }

  private blast(p: Person, reach: number, speed: number, lift: number): void {
    for (const { rival, nx, nz } of this.near(p, reach)) this.fling(rival, p, nx, nz, speed, lift);
    for (const j of this.junk) if (!j.on && Math.hypot(j.x - p.x, j.z - p.z) < reach) this.blow(j, j.x - p.x, j.z - p.z);
  }

  private freeze(rival: Person): void {
    rival.frozenUntil = this.now + FREEZE_SECONDS;
    if (rival.pulls) this.unstick(rival);
    this.letOut(rival);
  }

  private leaveBehind(kind: ZoneKind, at: Spot, size: number, left: number, by: Person): void {
    this.zones.push({ n: this.made++, kind, x: at.x, z: at.z, size, by: by.id, left });
  }

  private puller(p: Person): Person | undefined {
    return this.players.find((gum) => gum.pulls === p.id);
  }

  private unstick(gum: Person): void {
    gum.pulls = null;
    gum.trickUntil = Math.min(gum.trickUntil, this.now);
  }

  /** Gum sticks to the first rival it gets close to, and drags them along on a strand. */
  private pull(): void {
    for (const p of this.players) {
      const inside = p.status === 'in';
      if (!p.pulls && inside && p.kind === 'gum' && this.tricking(p)) {
        const far = (o: Person) => Math.hypot(o.x - p.x, o.z - p.z);
        const [nearest] = this.loose()
          .filter((o) => o !== p && o.pulls !== p.id && !this.puller(o) && far(o) <= STICK_REACH && Math.abs(o.y - p.y) < ITEM_HEIGHT)
          .sort((a, b) => far(a) - far(b));
        if (nearest) {
          p.pulls = nearest.id;
          p.pullsUntil = p.trickUntil = this.now + STICK_SECONDS;
        }
      }
      if (!p.pulls) continue;
      const rival = this.find(p.pulls);
      const [dx, dz] = rival ? [p.x - rival.x, p.z - rival.z] : [0, 0];
      const far = Math.hypot(dx, dz);
      if (!inside || rival?.status !== 'in' || p.pullsUntil <= this.now + TINY || far > STICK_SNAPS) {
        this.unstick(p);
        continue;
      }
      this.movedBy(rival, p);
      const tight = far - STICK_ROPE;
      if (tight <= 0) continue;
      const [nx, nz] = [dx / far, dz / far];
      nudge(rival, nx * tight, nz * tight);
      const lag = (p.vx - rival.vx) * nx + (p.vz - rival.vz) * nz;
      if (lag > 0) {
        rival.vx += nx * lag;
        rival.vz += nz * lag;
      }
      keepInside(rival);
      rival.y = Math.max(rival.y, groundAt(rival.x, rival.z));
    }
  }

  /** A smaller purse swallows the first rival it gets close to, carries them for a moment and spits them out in front. */
  private gulp(): void {
    for (const p of this.loose()) {
      if (p.kind !== 'purse') continue;
      if (!p.holds && this.tricking(p)) {
        const far = (o: Person) => Math.hypot(o.x - p.x, o.z - p.z);
        const [nearest] = this.loose()
          .filter((o) => o !== p && !o.holds && far(o) <= GULP_REACH && Math.abs(o.y - p.y) < ITEM_HEIGHT)
          .sort((a, b) => far(a) - far(b));
        if (nearest) this.swallow(p, nearest);
      }
      const rival = p.holds ? this.find(p.holds) : undefined;
      if (!rival) continue;
      Object.assign(rival, { x: p.x, y: p.y, z: p.z, vx: p.vx, vy: 0, vz: p.vz, yaw: p.yaw });
      if (p.holdsUntil > this.now + TINY) continue;
      this.letOut(p);
      const [nx, nz] = [Math.sin(p.yaw), Math.cos(p.yaw)];
      // They start in front of it, or they'd bump it out of the way.
      nudge(rival, nx * ITEM_RADIUS * 2, nz * ITEM_RADIUS * 2);
      keepInside(rival);
      rival.y = Math.max(rival.y, groundAt(rival.x, rival.z));
      this.fling(rival, p, nx, nz, SPIT_SPEED, SPIT_LIFT);
    }
  }

  private swallow(p: Person, rival: Person): void {
    // It only gets the tissue.
    if (rival.hiding) {
      this.uncover(rival);
      p.trickUntil = this.now;
      return;
    }
    this.uncover(rival);
    this.breakHolds(rival);
    rival.trickUntil = Math.min(rival.trickUntil, this.now);
    p.holds = rival.id;
    p.holdsUntil = p.trickUntil = this.now + GULP_SECONDS;
  }

  /** Whoever a purse has swallowed is back where it is. */
  private letOut(p: Person): void {
    if (!p.holds) return;
    p.holds = null;
    p.trickUntil = Math.min(p.trickUntil, this.now);
  }

  /** Tiny Grandpa sends off anyone who comes near while he's shaking his cane. */
  private shoo(): void {
    for (const p of this.loose()) {
      if (p.kind !== 'grandpa' || !this.tricking(p) || this.stunned(p)) continue;
      for (const rival of this.loose()) {
        const [dx, dz] = [rival.x - p.x, rival.z - p.z];
        const far = Math.hypot(dx, dz);
        if (rival === p || far > SHOO_REACH || Math.abs(rival.y - p.y) > ITEM_HEIGHT || rival.dizzyUntil > this.now + TINY) continue;
        this.fling(rival, p, far > 0.01 ? dx / far : 1, far > 0.01 ? dz / far : 0, SHOO_SPEED, SHOO_LIFT);
      }
    }
  }

  /** Nobody near a ringing phone can think. */
  private ring(): void {
    for (const p of this.loose()) {
      if (p.kind !== 'phone' || !this.tricking(p)) continue;
      for (const rival of this.loose()) {
        if (rival !== p && Math.hypot(rival.x - p.x, rival.z - p.z) <= RING_REACH) rival.deafUntil = this.now + RING_AFTER;
      }
    }
  }

  /** A coin on a speedy roll knocks people out of its way, and dentures nip whoever they run into. */
  private rollOver(): void {
    for (const p of this.loose()) {
      const speed = Math.hypot(p.vx, p.vz);
      const nips = p.kind === 'dentures';
      if ((!nips && p.kind !== 'coin') || !this.tricking(p) || (nips && this.stunned(p)) || speed < (nips ? 1 : ROLL_KNOCKS_ABOVE)) continue;
      for (const rival of this.loose()) {
        const [dx, dz] = [rival.x - p.x, rival.z - p.z];
        const far = Math.hypot(dx, dz) || 0.01;
        const ahead = (dx * p.vx + dz * p.vz) / (far * speed);
        if (rival === p || far > ITEM_RADIUS * 2 + 0.15 || ahead < 0.2 || Math.abs(rival.y - p.y) > ITEM_HEIGHT * 0.75 || rival.dizzyUntil > this.now + TINY) continue;
        this.fling(rival, p, dx / far, dz / far, nips ? NIP_SPEED : ROLL_KNOCK, nips ? NIP_LIFT : SHOVE_LIFT);
      }
    }
  }

  /** Draws lipstick streaks, ends the tricks that end by themselves, and clears away what's been left behind. */
  private carryOn(): void {
    for (const zone of this.zones) zone.left -= DT;
    this.zones = this.zones.filter((z) => z.left > TINY);
    for (const p of this.loose()) {
      if (p.kind === 'lipstick' && this.tricking(p) && onGround(p) && (!p.drewAt || Math.hypot(p.x - p.drewAt.x, p.z - p.drewAt.z) >= STREAK_APART)) {
        p.drewAt = { x: p.x, z: p.z };
        this.leaveBehind('streak', p, STREAK_SIZE, STREAK_LASTS, p);
      }
      if (p.hiding && !this.tricking(p)) this.uncover(p);
      // Whoever's driven off by a smell was moved by whoever made it.
      const maker = this.find(zoneAt(this.zones, 'stink', p.id, p)?.by ?? '');
      if (maker) this.movedBy(p, maker);
      // Everyone can see that one now.
      if (p.kind === 'glasses' && (this.hand?.n ?? 0) > p.peek) p.trickUntil = Math.min(p.trickUntil, this.now);
    }
  }

  // --- Odd events ---

  /** Grandma shaking the purse throws everyone, and everything, the same way. */
  private shake(): void {
    const event = this.eventNow();
    if (event?.kind !== 'shake' || this.now < this.startedAt + event.starts + event.jolts * JOLT_EVERY - TINY) return;
    // From side to side, more or less.
    const turn = (event.jolts % 2) * Math.PI + (this.random() - 0.5);
    event.jolts++;
    const [vx, vz] = [Math.cos(turn) * JOLT_SPEED, Math.sin(turn) * JOLT_SPEED];
    for (const p of this.loose()) {
      Object.assign(p, { vx, vy: JOLT_LIFT, vz });
      p.jolted++;
    }
    for (const j of this.junk) if (!j.on) Object.assign(j, { vx, vy: JOLT_LIFT, vz });
  }

  // --- Loose junk ---

  private moveLooseJunk(): void {
    for (const j of this.junk) {
      const under = j.on ? this.find(j.on) : undefined;
      if (under) {
        Object.assign(j, { x: under.x, y: under.y, z: under.z, yaw: under.yaw });
        continue;
      }
      for (const p of this.loose()) pushJunk(j, p);
      moveJunk(j, DT);
      const hit = this.loose().find((p) => landsOn(j, p) && !this.cover(p));
      if (hit) j.on = hit.id;
    }
  }

  /** Coming down from a hop onto a piece of junk puts you under it. */
  private getUnder(p: Person): void {
    if (this.cover(p)) return;
    const j = this.junk.find((one) => !one.on && one.from !== p.id && onGround(one) && Math.abs(one.y - p.y) < 0.5 && Math.hypot(one.x - p.x, one.z - p.z) < JUNK_COVERS);
    if (j) j.on = p.id;
  }

  private popTissue(p: Person): void {
    p.hiding = true;
    if (this.cover(p)) return;
    // Only so many, so the oldest one lying about goes.
    const oldest = this.junk.findIndex((j) => !j.on);
    if (this.junk.length >= JUNK_MOST && oldest >= 0) this.junk.splice(oldest, 1);
    this.junk.push({ ...newJunk(this.made++, 'tissue', p, p.yaw), on: p.id });
  }

  /** Whatever's on someone comes off: behind them, or the way they were shoved. */
  private uncover(p: Person, nx = 0, nz = 0): void {
    if (p.hiding) {
      p.hiding = false;
      p.trickUntil = Math.min(p.trickUntil, this.now);
    }
    const j = this.cover(p);
    if (!j) return;
    Object.assign(j, { on: null, from: p.id, x: p.x, y: p.y + 0.7, z: p.z, vy: 2 });
    j.vx = nx || nz ? nx * JUNK_SHOVED : -Math.sin(p.yaw) * 2.5;
    j.vz = nx || nz ? nz * JUNK_SHOVED : -Math.cos(p.yaw) * 2.5;
  }

  /** Sends a loose piece flying. */
  private blow(j: Junk, dx: number, dz: number): void {
    const far = Math.hypot(dx, dz) || 1;
    j.vx = (dx / far) * JUNK_SHOVED;
    j.vz = (dz / far) * JUNK_SHOVED;
    j.vy = JUNK_LIFT;
  }

  /** Stops items standing inside each other. Heavy ones give way less, and you can hop over someone. */
  private keepApart(): void {
    const people = this.loose();
    people.forEach((p, i) => {
      for (const other of people.slice(i + 1)) {
        const dx = other.x - p.x;
        const dz = other.z - p.z;
        const far = Math.hypot(dx, dz);
        const overlap = ITEM_RADIUS * 2 - far;
        if (overlap <= 0 || Math.abs(other.y - p.y) > ITEM_HEIGHT * 0.75) continue;
        const [nx, nz] = far > 0.01 ? [dx / far, dz / far] : [1, 0];
        const share = ITEM_STATS[other.kind].weight / (ITEM_STATS[p.kind].weight + ITEM_STATS[other.kind].weight);
        nudge(p, -nx * overlap * share, -nz * overlap * share);
        nudge(other, nx * overlap * (1 - share), nz * overlap * (1 - share));
        // Bumping shares out the speed they met at.
        const meet = (p.vx - other.vx) * nx + (p.vz - other.vz) * nz;
        if (meet > 0) {
          p.vx -= nx * meet * share;
          p.vz -= nz * meet * share;
          other.vx += nx * meet * (1 - share);
          other.vz += nz * meet * (1 - share);
        }
        for (const one of [p, other]) {
          keepInside(one);
          one.y = Math.max(one.y, groundAt(one.x, one.z));
        }
      }
    });
  }

  // --- The hand ---

  /** Moves the hand along, and the other one with it. Returns true when the round is over. */
  private reachIn(): boolean {
    const { hand } = this;
    const hands = handsOf(this);
    if (hand && this.now < hand.ends - TINY) return false;
    if (hand && hand.stage !== 'lift') {
      const drops = hand.stage === 'shadow';
      for (const h of hands) {
        h.stage = drops ? 'drop' : 'lift';
        h.ends += drops ? DROP_SECONDS : LIFT_SECONDS;
      }
      if (!drops) this.grab(hands);
      return false;
    }
    if (hand) {
      for (const p of this.players) if (p.status === 'held') p.status = this.isRight(p) ? 'picked' : 'tossed';
      this.hand = this.other = null;
    }
    // With nobody left to pick, because they've been picked or gone home, she's done.
    const done = hand?.n ?? 0;
    if (!this.inside().some((p) => this.isRight(p)) || done >= REACHES) return true;
    if (done > 0 || this.now >= this.startedAt + FIRST_REACH - TINY) {
      const begin = (spot: Spot): Hand => ({ ...spot, n: done + 1, stage: 'shadow', ends: this.now + SHADOW_SECONDS, caught: null, right: false });
      this.hand = begin(this.spots[done]!);
      if (this.eventNow()?.kind === 'hands') this.other = begin(this.otherSpots[done]!);
    }
    return false;
  }

  /**
   * Each hand closes on whoever is nearest its palm, if anyone is near enough. Junk on top of them makes no difference. Two right
   * items picked at the same moment are both first.
   */
  private grab(hands: Hand[]): void {
    const points = this.picked === 0 ? FIRST_POINTS : LATER_POINTS;
    const over = (p: Person) => p.kind === 'button' && this.tricking(p) && p.y - groundAt(p.x, p.z) > OVER_HAND;
    for (const hand of hands) {
      const far = (p: Person) => Math.hypot(p.x - hand.x, p.z - hand.z);
      const [nearest] = this.loose().filter((p) => !over(p)).sort((a, b) => far(a) - far(b));
      if (!nearest || far(nearest) > HAND_REACH) continue;
      this.uncover(nearest);
      // Anyone it's swallowed drops out.
      this.letOut(nearest);
      nearest.trickUntil = Math.min(nearest.trickUntil, this.now);
      nearest.status = 'held';
      nearest.vx = nearest.vy = nearest.vz = 0;
      hand.caught = nearest.id;
      hand.right = this.isRight(nearest);
      if (hand.right) {
        this.score(nearest, points);
        this.picked++;
      } else if (this.now - nearest.shovedAt <= SHOVE_COUNTS + TINY) {
        const by = this.players.find((p) => p.id === nearest.shovedBy);
        if (by) this.score(by, SHOVE_POINTS);
      }
    }
  }

  /**
   * Everyone sees the same thing, except that someone peeking through the glasses is told where the hand goes next.
   * That stays secret from the rest, and so do the clues still to come.
   */
  view(id?: string): State {
    const { hand, event } = this;
    const show = (h: Hand | null): HandView | null => h && {
      n: h.n, x: round(h.x), z: round(h.z), stage: h.stage, left: round(Math.max(0, h.ends - this.now)), caught: h.caught, right: h.right,
    };
    const since = this.now - this.startedAt;
    const warning = this.phase === 'play' && event && since >= event.starts - EVENT_WARNING - TINY && since < event.starts - TINY;
    const on = this.eventNow();
    const viewer = id === undefined ? undefined : this.find(id);
    const next = viewer && this.phase === 'play' ? this.peeked(viewer) : null;
    const over = this.phase === 'scores' || this.phase === 'over';
    return {
      phase: this.phase,
      at: Math.round(this.madeAt),
      round: this.round,
      rounds: this.rounds,
      view: this.viewKind,
      clock: round(Math.max(0, this.phaseEnds - this.now)),
      clues: over ? this.clues : this.given(),
      wanted: over ? this.wanted : null,
      hand: show(hand),
      other: show(this.other),
      event: on ? { kind: on.kind, stage: 'on', left: round(on.ends - since) } : warning ? { kind: event.kind, stage: 'warn', left: round(event.starts - since) } : null,
      reaches: this.phase === 'play' ? REACHES - (hand ? hand.n - 1 : 0) : 0,
      players: this.players.map((p) => ({
        id: p.id,
        kind: p.kind,
        status: p.status,
        ...(Object.fromEntries(BODY_KEYS.map((key) => [key, round(key === 'yaw' ? angleTo(0, p.yaw) : p[key], 1000)])) as unknown as Body),
        wait: round(Math.max(0, p.readyAt - this.now)),
        dizzy: p.dizzyUntil > this.now + TINY,
        shoves: p.shoves,
        hops: p.hops,
        shoved: p.shoved,
        jolted: p.jolted,
        trick: round(Math.max(0, p.trickUntil - this.now)),
        trickWait: round(Math.max(0, p.trickReadyAt - this.now)),
        tricks: p.tricks,
        frozen: p.frozenUntil > this.now + TINY,
        deaf: this.deaf(p),
        pulls: p.pulls,
        holds: p.holds,
        score: p.score,
        gained: p.gained,
        seen: p.seen,
      })),
      zones: this.zones.map((z) => ({ ...z, x: round(z.x), z: round(z.z), left: round(z.left) })),
      junk: this.junk.map((j) => ({ n: j.n, kind: j.kind, x: round(j.x), y: round(j.y), z: round(j.z), yaw: round(j.yaw), on: j.on })),
      next: next && { x: round(next.x), z: round(next.z) },
      winners: this.winners,
    };
  }
}
