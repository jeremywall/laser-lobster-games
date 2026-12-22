import { deal } from './deal.ts';
import type { ItemKind, Trait } from './items.ts';
import { fits } from './items.ts';
import { BODY_KEYS, hop, keepInside, nudge, onGround, step } from './physics.ts';
import type { Body } from './physics.ts';
import { angleTo, groundAt, HAND_SPOTS, STARTS } from './purse.ts';
import type { Spot } from './purse.ts';
import { TICK_MS } from './shared.ts';
import type { HandStage, Phase, State, Status, ViewKind } from './shared.ts';
import {
  CLUE_TIMES, DIZZY_SECONDS, DROP_SECONDS, EARLY_PRESS, FIRST_POINTS, FIRST_REACH, FIRST_READY_SECONDS, HAND_APART, HAND_REACH, HAND_WANDER,
  INPUT_LASTS, ITEM_HEIGHT, ITEM_RADIUS, ITEM_STATS, LATER_POINTS, LIFT_SECONDS, MAX_REWIND, OVER_SECONDS, REACHES, READY_SECONDS, ROUND_CHOICES,
  SCORES_SECONDS, SHADOW_SECONDS, SHOVE_ARC, SHOVE_COUNTS, SHOVE_LIFT, SHOVE_POINTS, SHOVE_REACH, SHOVE_SPEED, SHOVE_WAIT, STAY_POINTS,
} from './tuning.ts';

const DT = TICK_MS / 1000;
/** Ticks add up with tiny errors, so times are compared with a little slack. */
const TINY = 1e-6;
/** How many ticks back a shove can look. */
const REWIND_TICKS = Math.round(MAX_REWIND / DT);
const REACH_SECONDS = SHADOW_SECONDS + DROP_SECONDS + LIFT_SECONDS;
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
  /** How many ticks behind the server their screen was when they pressed shove. */
  behind: number;
  /** When they can shove again. */
  readyAt: number;
  dizzyUntil: number;
  /** Who last shoved them, and when. */
  shovedBy: string | null;
  shovedAt: number;
  /** Where they were in the last few ticks, newest first, for judging a shove by what the shover saw. */
  past: { x: number; y: number; z: number }[];
  shoves: number;
  hops: number;
  shoved: number;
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

export interface MatchOptions {
  rounds?: number;
  view?: ViewKind;
  random?: () => number;
}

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
  /** Where the hand comes down this round, in order. */
  spots: Spot[] = [];
  /** How many right items have been picked this round. */
  picked = 0;

  readonly rounds: number;
  private readonly viewKind: ViewKind;
  private readonly random: () => number;

  constructor(ids: string[], { rounds = ROUND_CHOICES[0], view = 'above', random = Math.random }: MatchOptions = {}) {
    this.rounds = rounds;
    this.viewKind = view;
    this.random = random;
    this.players = ids.map((id, i): Person => ({
      id, seat: i, kind: 'mint', fitted: 0, status: 'in', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, gone: 0,
      move: [0, 0], moveUntil: 0, hopPressed: -Infinity, shovePressed: -Infinity, behind: 0, readyAt: 0, dizzyUntil: 0,
      shovedBy: null, shovedAt: -Infinity, past: [], shoves: 0, hops: 0, shoved: 0, score: 0, gained: 0, seen: 0,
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
    p.behind = Math.min(REWIND_TICKS, Math.max(0, Math.round((this.madeAt - shownAt) / TICK_MS)));
  }

  leave(id: string): void {
    if (!this.find(id)) return;
    this.players = this.players.filter((p) => p.id !== id);
    // The hand carries on, empty.
    if (this.hand?.caught === id) this.hand.caught = null;
    if (this.phase !== 'over' && this.players.length < 2) this.endGame();
  }

  find(id: string): Person | undefined {
    return this.players.find((p) => p.id === id);
  }

  isRight(p: Person): boolean {
    return fits(p.kind, this.clues);
  }

  // --- Rounds ---

  private startRound(): void {
    this.round++;
    this.phase = 'ready';
    this.phaseEnds = this.now + (this.round === 1 ? FIRST_READY_SECONDS : READY_SECONDS);
    this.hand = null;
    this.picked = 0;
    const seats = this.players.map((p) => ({ id: p.id, fitted: p.fitted, kind: this.round === 1 ? null : p.kind }));
    const { kinds, wanted, clues } = deal(seats, this.rounds - this.round + 1, this.random);
    this.wanted = wanted;
    this.clues = clues;
    this.spots = this.planReaches();
    for (const p of this.players) {
      const start = STARTS[(p.seat + this.round - 1) % STARTS.length]!;
      Object.assign(p, start, {
        kind: kinds.get(p.id)!, status: 'in', y: groundAt(start.x, start.z), vx: 0, vy: 0, vz: 0, yaw: Math.atan2(-start.x, -start.z), gone: 0,
        move: [0, 0], moveUntil: 0, hopPressed: -Infinity, shovePressed: -Infinity, readyAt: 0, dizzyUntil: 0,
        shovedBy: null, shovedAt: -Infinity, past: [], gained: 0,
      });
      if (this.isRight(p)) p.fitted++;
    }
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
      const [turn, off] = [this.random() * Math.PI * 2, this.random() * HAND_WANDER];
      plan.push({ x: spot.x + Math.cos(turn) * off, z: spot.z + Math.sin(turn) * off });
      last = spot;
    }
    return plan;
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
    this.hand = null;
    for (const p of this.players) {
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
      for (const p of this.inside()) this.walk(p);
      this.keepApart();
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

  private inside(): Person[] {
    return this.players.filter((p) => p.status === 'in');
  }

  private pressed(at: number): boolean {
    return this.now - at <= EARLY_PRESS + DT + TINY;
  }

  private walk(p: Person): void {
    const dizzy = p.dizzyUntil > this.now + TINY;
    if (!dizzy && this.pressed(p.hopPressed) && onGround(p)) {
      p.hopPressed = -Infinity;
      p.hops++;
      hop(p, p.kind);
    }
    const [dx, dz] = p.moveUntil > this.now ? p.move : [0, 0];
    step(p, dx, dz, DT, p.kind, dizzy);
  }

  /** Works out everyone's shoves before anybody goes flying, so two people can shove each other. */
  private useShoves(): void {
    const hits: { by: Person; rival: Person; nx: number; nz: number }[] = [];
    for (const p of this.inside()) {
      if (!this.pressed(p.shovePressed) || p.readyAt > this.now + TINY || p.dizzyUntil > this.now + TINY) continue;
      p.shovePressed = -Infinity;
      p.readyAt = this.now + SHOVE_WAIT;
      p.shoves++;
      for (const rival of this.inside()) {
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
    for (const { by, rival, nx, nz } of hits) {
      const speed = SHOVE_SPEED / ITEM_STATS[rival.kind].weight;
      rival.vx = nx * speed;
      rival.vz = nz * speed;
      rival.vy = SHOVE_LIFT;
      rival.dizzyUntil = this.now + DIZZY_SECONDS;
      rival.shovedBy = by.id;
      rival.shovedAt = this.now;
      rival.shoved++;
    }
  }

  /** Stops items standing inside each other. Heavy ones give way less, and you can hop over someone. */
  private keepApart(): void {
    const people = this.inside();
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

  /** Moves the hand along. Returns true when the round is over. */
  private reachIn(): boolean {
    const { hand } = this;
    if (hand && this.now < hand.ends - TINY) return false;
    if (hand?.stage === 'shadow') {
      hand.stage = 'drop';
      hand.ends += DROP_SECONDS;
      return false;
    }
    if (hand?.stage === 'drop') {
      hand.stage = 'lift';
      hand.ends += LIFT_SECONDS;
      this.grab(hand);
      return false;
    }
    if (hand) {
      const caught = this.players.find((p) => p.status === 'held');
      if (caught) caught.status = hand.right ? 'picked' : 'tossed';
      this.hand = null;
    }
    // With nobody left to pick, because they've been picked or gone home, she's done.
    const done = hand?.n ?? 0;
    if (!this.inside().some((p) => this.isRight(p)) || done >= REACHES) return true;
    if (done > 0 || this.now >= this.startedAt + FIRST_REACH - TINY) {
      this.hand = { ...this.spots[done]!, n: done + 1, stage: 'shadow', ends: this.now + SHADOW_SECONDS, caught: null, right: false };
    }
    return false;
  }

  /** The hand closes on whoever is nearest its palm, if anyone is near enough. */
  private grab(hand: Hand): void {
    const far = (p: Person) => Math.hypot(p.x - hand.x, p.z - hand.z);
    const [nearest] = this.inside().sort((a, b) => far(a) - far(b));
    if (!nearest || far(nearest) > HAND_REACH) return;
    nearest.status = 'held';
    nearest.vx = nearest.vy = nearest.vz = 0;
    hand.caught = nearest.id;
    hand.right = this.isRight(nearest);
    if (hand.right) {
      this.score(nearest, this.picked === 0 ? FIRST_POINTS : LATER_POINTS);
      this.picked++;
    } else if (this.now - nearest.shovedAt <= SHOVE_COUNTS + TINY) {
      const by = this.players.find((p) => p.id === nearest.shovedBy);
      if (by) this.score(by, SHOVE_POINTS);
    }
  }

  /** Everyone sees the same thing. The clues still to come stay secret, and so does where the hand goes next. */
  view(): State {
    const { hand } = this;
    const played = this.now - this.startedAt;
    const over = this.phase === 'scores' || this.phase === 'over';
    return {
      phase: this.phase,
      at: Math.round(this.madeAt),
      round: this.round,
      rounds: this.rounds,
      view: this.viewKind,
      clock: round(Math.max(0, this.phaseEnds - this.now)),
      clues: over ? this.clues : this.phase === 'play' ? this.clues.filter((_, i) => played >= CLUE_TIMES[i]! - TINY) : [],
      wanted: over ? this.wanted : null,
      hand: hand && {
        n: hand.n, x: round(hand.x), z: round(hand.z), stage: hand.stage, left: round(Math.max(0, hand.ends - this.now)), caught: hand.caught, right: hand.right,
      },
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
        score: p.score,
        gained: p.gained,
        seen: p.seen,
      })),
      winners: this.winners,
    };
  }
}
