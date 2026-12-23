import { ceilingAt, endOf, floorAt, isOpen, planBites, tiltAt, wholeTube } from './burrito.ts';
import type { Plan, Tube } from './burrito.ts';
import { bump, isOut, keepIn, onGround, step, tether } from './physics.ts';
import type { Ball } from './physics.ts';
import { clamp, FILLINGS, FOODS } from './shared.ts';
import type { FillingKind, Food, Phase, PlayerView, Side, State } from './shared.ts';
import {
  ALL_READY_SECONDS, ARM_LENGTH, CLIMB_SPEED, CLIMB_WAIT, DONE_SECONDS, EARLY_PRESS, FILLING_COUNT, FILLING_SIZE, FILLING_WEIGHT,
  FIRST_NUDGE_WAIT, GHOST_ROOM, GHOST_SPEED, GRAB_REACH, GRIP_BACK_SECONDS, GRIP_SECONDS, HALF_HEIGHT, HALF_LENGTH, HANG_NUDGE_SECONDS,
  HANG_SECONDS, HAUNT_POINTS, HAUNT_SECONDS, HOP_SPEED, LAST_POINTS, LOOSE_SECONDS, MIN_GRIP, NUDGE_PAIR_SECONDS, NUDGE_REACH, NUDGE_SPEED,
  NUDGE_WAIT, OUTLAST_POINTS, PICK_SECONDS, QUIET_SECONDS, RADIUS, READY_SECONDS, RESCUE_REACH, ROUND_CHOICES, SCORES_SECONDS,
  SHAKEN_SECONDS, STEPS, TICK_MS, TORTILLA_REACH, WIGGLE_SECONDS, WIGGLES,
} from './tuning.ts';

/** The rules, with no clock or network of their own, so the tests can drive them. */

export interface Person extends Ball {
  id: string;
  food: Food;
  ready: boolean;
  face: Side;
  mode: PlayerView['mode'];
  /** What they're pushing: right and down the screen, never longer than 1. */
  push: [number, number];
  /** Holding the grab button. */
  grab: boolean;
  /** They've pressed it since the last tick, so they grab whoever's in front of them too. */
  grabbed: boolean;
  /** They lost their grip, so they must let go of the button before grabbing again. */
  slipped: boolean;
  grip: number;
  stuck: boolean;
  holds: Person | null;
  /** Can't grab until then. */
  looseUntil: number;
  /** Can't be grabbed until then. */
  shakenUntil: number;
  /** When they last changed direction, while held. */
  wiggles: number[];
  hopAsked: number;
  /** Which end they're hanging from, when they drop, and when they can climb. */
  hangSide: Side;
  dropAt: number;
  climbAt: number;
  nudgeAt: number;
  /** When each ghost last nudged them. */
  nudges: Map<string, number>;
  heardAt: number;
  seen: number;
  nudged: number;
  slips: number;
  hops: number;
  pulls: number;
  shakes: number;
  score: number;
  outlasted: number;
  last: number;
  haunted: number;
}

export interface Filling extends Ball { n: number; kind: FillingKind }

export interface MatchOptions { rounds?: number; random?: () => number }

const round2 = (n: number) => Math.round(n * 100) / 100;
const LEVEL = 0.001;

export class Match {
  phase: Phase = 'pick';
  round = 1;
  readonly rounds: number;
  finished = false;
  /** When this tick was due, in ms since the game began. */
  madeAt = 0;
  /** Seconds since the game began. */
  now = 0;
  /** Seconds left in this phase, or since "go" during play. */
  clock = PICK_SECONDS;
  players: Person[];
  filling: Filling[] = [];
  tube: Tube = wholeTube();
  plan: Plan;
  /** Which end the mouth is at. */
  mouth: Side = -1;
  /** Bites so far this round. */
  bites = 0;
  /** Players eaten so far this round, even if they've left since. */
  private eaten = 0;
  private random: () => number;

  constructor(ids: string[], { rounds = ROUND_CHOICES[0], random = Math.random }: MatchOptions = {}) {
    this.rounds = rounds;
    this.random = random;
    this.plan = planBites(-1);
    const foods = this.shuffle([...FOODS]);
    this.players = ids.map((id, i) => ({
      id, food: foods[i % foods.length]!, score: 0, nudged: 0, slips: 0, hops: 0, pulls: 0, shakes: 0, seen: 0, heardAt: 0,
      push: [0, 0] as [number, number], grab: false, ...this.fresh(),
    }));
    this.setUp();
  }

  find(id: string): Person | undefined {
    return this.players.find((p) => p.id === id);
  }

  get living(): Person[] {
    return this.players.filter((p) => p.mode !== 'ghost');
  }

  // --- What players ask for ---

  steer(id: string, x: number, y: number, grab: boolean, n: number): void {
    const p = this.find(id);
    if (!p) return;
    const long = Math.max(1, Math.hypot(x, y));
    p.push = [x / long, y / long];
    if (grab && !p.grab) p.grabbed = true;
    if (!grab) p.slipped = false;
    p.grab = grab;
    p.seen = n;
    p.heardAt = this.now;
    this.wiggle(p);
  }

  hop(id: string): void {
    const p = this.find(id);
    if (p) p.hopAsked = this.now;
  }

  pick(id: string, food: Food): void {
    const p = this.find(id);
    if (p && this.phase === 'pick') p.food = food;
  }

  setReady(id: string): void {
    const p = this.find(id);
    if (p && this.phase === 'pick') p.ready = true;
  }

  /** A ghost nudges whoever's closest, away from itself. With nobody in reach it does nothing, and can try again. */
  nudge(id: string): void {
    const ghost = this.find(id);
    if (this.phase !== 'play' || ghost?.mode !== 'ghost' || this.now < ghost.nudgeAt) return;
    const far = (p: Person) => Math.hypot(p.x - ghost.x, p.y - ghost.y);
    const target = this.living.filter((p) => far(p) <= NUDGE_REACH).sort((a, b) => far(a) - far(b))[0];
    if (!target) return;
    ghost.nudgeAt = this.now + NUDGE_WAIT;
    const away: Side = Math.abs(target.x - ghost.x) > 0.5 ? (target.x > ghost.x ? 1 : -1) : ghost.face;
    ghost.face = away;
    const helped = [...target.nudges].some(([other, at]) => other !== id && this.now - at <= NUDGE_PAIR_SECONDS);
    target.nudges.set(id, this.now);
    target.nudged += 1;
    if (target.mode === 'hang') {
      target.climbAt = Math.max(target.climbAt, this.now + HANG_NUDGE_SECONDS);
      return;
    }
    // One ghost can't shift someone who's holding on. Two together can.
    if (target.stuck || target.holds) {
      if (!helped) return;
      this.letGo(target);
      target.slips += 1;
      target.slipped = target.grab;
      target.looseUntil = this.now + LOOSE_SECONDS;
    }
    target.vx += away * NUDGE_SPEED[0];
    target.vy -= NUDGE_SPEED[1];
  }

  leave(id: string): void {
    const p = this.find(id);
    if (!p) return;
    this.release(p);
    this.players = this.players.filter((other) => other !== p);
    if (this.players.length < 2) {
      if (this.players.length === 0) this.finished = true;
      else if (this.phase !== 'done') this.show('done', DONE_SECONDS);
      return;
    }
    if (this.phase === 'play') this.checkOver([]);
  }

  /** The most points wins, and a tie is a shared win. */
  winnerIds(): string[] {
    if (this.players.length === 1) return [this.players[0]!.id];
    const best = Math.max(0, ...this.players.map((p) => p.score));
    return best > 0 ? this.players.filter((p) => p.score === best).map((p) => p.id) : [];
  }

  // --- Time passing ---

  tick(): void {
    const dt = TICK_MS / 1000;
    this.now += dt;
    if (this.phase === 'play') this.clock += dt;
    else this.clock = Math.max(0, this.clock - dt);
    for (const p of this.players) {
      if (this.now - p.heardAt > QUIET_SECONDS) {
        p.push = [0, 0];
        p.grab = false;
      }
    }

    if (this.phase === 'pick') {
      if (this.players.every((p) => p.ready)) this.clock = Math.min(this.clock, ALL_READY_SECONDS);
      if (this.clock <= LEVEL) this.show('ready', READY_SECONDS);
    } else if (this.phase === 'ready' && this.clock <= LEVEL) {
      this.show('play', 0);
    } else if (this.phase === 'scores' && this.clock <= LEVEL) {
      this.round += 1;
      this.setUp();
    } else if (this.phase === 'done' && this.clock <= LEVEL) {
      this.finished = true;
    }
    if (this.phase === 'pick' || this.finished) return;

    // Once the round's over, the burrito settles level.
    this.tube.tilt = this.phase === 'play' ? tiltAt(this.plan, this.clock) : this.tube.tilt * 0.85;
    // The mouth goes round halfway through the turn.
    if (this.phase === 'play' && this.clock >= (this.plan.turnAt + this.plan.turnEnds) / 2) this.mouth = this.plan.first === 1 ? -1 : 1;
    this.hold(dt);
    this.move(dt);
    if (this.phase === 'play') this.eat();
  }

  private show(phase: Phase, clock: number): void {
    this.phase = phase;
    this.clock = clock;
  }

  /** A whole new burrito, with everyone in it. */
  private setUp(): void {
    this.show('pick', PICK_SECONDS);
    this.tube = wholeTube();
    this.plan = planBites(this.random() < 0.5 ? -1 : 1);
    this.mouth = this.plan.first;
    this.bites = 0;
    this.eaten = 0;
    const spots = this.shuffle(this.players.map((_, i) => i));
    const gap = Math.min(9, ((HALF_LENGTH - 4) * 2) / this.players.length);
    this.players.forEach((p, i) => {
      const x = (spots[i]! - (this.players.length - 1) / 2) * gap;
      Object.assign(p, this.fresh(), { x, y: floorAt(x) - RADIUS, face: x > 0 ? -1 : 1 });
    });
    this.filling = Array.from({ length: FILLING_COUNT }, (_, n) => {
      const size = FILLING_SIZE[0] + this.random() * (FILLING_SIZE[1] - FILLING_SIZE[0]);
      const x = ((n + 0.2 + this.random() * 0.6) / FILLING_COUNT - 0.5) * (HALF_LENGTH - 3) * 2;
      return { n, kind: FILLINGS[n % FILLINGS.length]!, x, y: floorAt(x) - size, vx: 0, vy: 0, size, give: 1 / FILLING_WEIGHT, air: 0 };
    });
  }

  private fresh() {
    return {
      ready: false, x: 0, y: 0, vx: 0, vy: 0, size: RADIUS, give: 1, air: 0, face: 1 as Side, mode: 'in' as PlayerView['mode'], grabbed: false,
      slipped: false, grip: 1, stuck: false, holds: null, looseUntil: 0, shakenUntil: 0, wiggles: [], hopAsked: -Infinity, hangSide: 1 as Side,
      dropAt: 0, climbAt: 0, nudgeAt: 0, nudges: new Map<string, number>(), outlasted: 0, last: 0, haunted: 0,
    };
  }

  private shuffle<T>(list: T[]): T[] {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [list[i], list[j]] = [list[j]!, list[i]!];
    }
    return list;
  }

  // --- Holding on ---

  private letGo(p: Person): void {
    p.stuck = false;
    p.holds = null;
  }

  /** Lets go of everyone, and makes everyone let go of them. */
  private release(p: Person): void {
    this.letGo(p);
    for (const other of this.players) if (other.holds === p) other.holds = null;
  }

  isHeld(p: Person): boolean {
    return this.players.some((other) => other.holds === p);
  }

  /** Counts quick turns left and right, which shake off anyone holding you. */
  private wiggle(p: Person): void {
    const way = Math.abs(p.push[0]) > 0.35 ? Math.sign(p.push[0]) : 0;
    if (p.mode !== 'in' || way === 0) return;
    const turned = way !== p.face;
    p.face = way as Side;
    if (!this.isHeld(p)) {
      p.wiggles = [];
      return;
    }
    if (!turned) return;
    p.wiggles = [...p.wiggles.filter((at) => this.now - at <= WIGGLE_SECONDS), this.now];
    if (p.wiggles.length < WIGGLES) return;
    for (const other of this.players) if (other.holds === p) other.holds = null;
    p.wiggles = [];
    p.shakes += 1;
    p.shakenUntil = this.now + SHAKEN_SECONDS;
  }

  /** The nearest part of the tortilla to them is within arm's reach. */
  private canReachTortilla(p: Person): boolean {
    const reach = RADIUS + TORTILLA_REACH;
    if (floorAt(p.x) - p.y <= reach || p.y - ceilingAt(p.x) <= reach) return true;
    return ([-1, 1] as const).some((side) => !isOpen(this.tube, side) && Math.abs(endOf(this.tube, side) - p.x) <= reach);
  }

  /** Whoever's closest and in front of them, or right above or below. */
  private inFront(p: Person): Person | null {
    const far = (o: Person) => Math.hypot(o.x - p.x, o.y - p.y);
    return this.players
      .filter((o) => o !== p && o.mode === 'in' && this.now >= o.shakenUntil && far(o) <= RADIUS * 2 + GRAB_REACH && (o.x - p.x) * p.face > -RADIUS / 2)
      .sort((a, b) => far(a) - far(b))[0] ?? null;
  }

  private hold(dt: number): void {
    for (const p of this.players) {
      if (p.mode !== 'in') {
        p.grabbed = false;
        continue;
      }
      const holding = p.stuck || p.holds !== null;
      if (!p.grab) this.letGo(p);
      else if (!p.slipped && this.now >= p.looseUntil && (holding || p.grip >= MIN_GRIP)) {
        // Pressing the button grabs someone too. Someone hanging comes first, and is pulled in.
        const hanging = p.grabbed && this.players.find((o) => o.mode === 'hang' && Math.hypot(o.x - p.x, o.y - p.y) <= RESCUE_REACH);
        if (hanging) {
          this.climb(hanging);
          hanging.pulls += 1;
        } else if (p.grabbed) p.holds = this.inFront(p);
        if (!p.stuck && this.canReachTortilla(p)) p.stuck = true;
      }
      p.grabbed = false;
      if (p.stuck || p.holds) {
        p.grip = Math.max(0, p.grip - dt / GRIP_SECONDS);
        if (p.grip === 0) {
          this.letGo(p);
          p.slipped = true;
          p.slips += 1;
        }
      } else {
        p.grip = Math.min(1, p.grip + dt / GRIP_BACK_SECONDS);
      }
      if (p.stuck) [p.vx, p.vy] = [0, 0];
      p.give = p.stuck ? 0 : 1;
    }
  }

  // --- Moving about ---

  private move(dt: number): void {
    const people = this.players.filter((p) => p.mode === 'in');
    for (const p of people) {
      if (this.now - p.hopAsked > EARLY_PRESS || p.stuck || !onGround(p)) continue;
      p.hopAsked = -Infinity;
      p.vy = -HOP_SPEED;
      p.air = 1;
      p.hops += 1;
    }
    for (const p of this.players) {
      if (p.mode === 'ghost') this.float(p, dt);
      else if (p.mode === 'hang' && this.now - p.hopAsked <= Math.max(EARLY_PRESS, CLIMB_WAIT) && this.now >= p.climbAt) this.climb(p);
    }

    const balls: Ball[] = [...people, ...this.filling];
    for (let i = 0; i < STEPS; i++) {
      for (const p of people) if (!p.stuck) step(p, p.push[0], this.tube, dt / STEPS);
      for (const f of this.filling) step(f, null, this.tube, dt / STEPS);
      balls.forEach((a, n) => { for (const b of balls.slice(n + 1)) bump(a, b); });
      for (const p of people) if (p.holds) tether(p, p.holds, RADIUS * 2 + ARM_LENGTH);
      for (const b of balls) if (b.give > 0) keepIn(b, this.tube);
    }
    for (const p of people) if (isOut(p, this.tube)) this.fallOut(p);
    // Filling that's dropped out of an open end is gone.
    this.filling = this.filling.filter((f) => f.y < HALF_HEIGHT * 4);
  }

  /** Ghosts go straight where they're pushed on the screen, however far the burrito's tipped. */
  private float(p: Person, dt: number): void {
    const [sin, cos] = [Math.sin(this.tube.tilt), Math.cos(this.tube.tilt)];
    const [x, y] = p.push;
    const speed = 1 - Math.exp(-8 * dt);
    p.vx += ((x * cos + y * sin) * GHOST_SPEED - p.vx) * speed;
    p.vy += ((y * cos - x * sin) * GHOST_SPEED - p.vy) * speed;
    p.x = clamp(p.x + p.vx * dt, this.tube.left - GHOST_ROOM[0], this.tube.right + GHOST_ROOM[0]);
    p.y = clamp(p.y + p.vy * dt, -GHOST_ROOM[1], GHOST_ROOM[1]);
    if (Math.abs(x) > 0.2) p.face = x > 0 ? 1 : -1;
  }

  /** Over the edge, holding on by the fingertips. */
  private fallOut(p: Person): void {
    this.release(p);
    const side: Side = p.x > (this.tube.left + this.tube.right) / 2 ? 1 : -1;
    const edge = endOf(this.tube, side);
    Object.assign(p, {
      mode: 'hang', hangSide: side, face: side === 1 ? -1 : 1, x: edge + side * RADIUS * 0.8, y: floorAt(edge) + RADIUS * 1.5, vx: 0, vy: 0,
      hopAsked: -Infinity, dropAt: this.now + HANG_SECONDS, climbAt: this.now + CLIMB_WAIT, wiggles: [],
    });
  }

  private climb(p: Person): void {
    const { hangSide: side } = p;
    const x = endOf(this.tube, side) - side * RADIUS * 0.6;
    Object.assign(p, { mode: 'in', x, y: floorAt(x) - RADIUS - 2, vx: -side * CLIMB_SPEED[0], vy: -CLIMB_SPEED[1], air: 1, hopAsked: -Infinity });
  }

  // --- Being eaten ---

  private eat(): void {
    const gone = new Set(this.players.filter((p) => p.mode === 'hang' && this.now >= p.dropAt));
    const bite = this.plan.bites[this.bites];
    if (bite && this.clock >= bite.at - LEVEL) {
      this.bites += 1;
      for (const p of this.living) {
        const taken = p.mode === 'hang' ? p.hangSide === bite.side : bite.side === -1 ? p.x < bite.to : p.x > bite.from;
        // After the last bite there's nothing left to hang from.
        if (taken || bite.last) gone.add(p);
      }
      this.filling = this.filling.filter((f) => f.x < bite.from || f.x > bite.to);
      if (bite.side === -1) Object.assign(this.tube, { left: bite.to, leftOpen: true });
      else Object.assign(this.tube, { right: bite.from, rightOpen: true });
    }
    if (gone.size > 0) this.checkOver([...gone]);
  }

  /** `gone` were all eaten at the same moment. Then, if that leaves one or none, the round is over. */
  private checkOver(gone: Person[]): void {
    const before = this.eaten;
    for (const p of gone) {
      this.release(p);
      this.award(p, 'outlasted', before * OUTLAST_POINTS);
      for (const [id, at] of p.nudges) {
        const ghost = this.now - at <= HAUNT_SECONDS + LEVEL ? this.find(id) : undefined;
        if (ghost) this.award(ghost, 'haunted', HAUNT_POINTS);
      }
      Object.assign(p, { mode: 'ghost', give: 1, vx: 0, vy: -6, nudgeAt: this.now + FIRST_NUDGE_WAIT, stuck: false, holds: null });
    }
    this.eaten += gone.length;
    const left = this.living;
    if (left.length > 1) return;
    for (const p of left) this.award(p, 'outlasted', this.eaten * OUTLAST_POINTS);
    // Nobody left: whoever went together at the end shares being last.
    for (const p of left.length > 0 ? left : gone) this.award(p, 'last', LAST_POINTS);
    if (this.round >= this.rounds) this.show('done', DONE_SECONDS);
    else this.show('scores', SCORES_SECONDS);
  }

  private award(p: Person, why: 'outlasted' | 'last' | 'haunted', points: number): void {
    p[why] += points;
    p.score += points;
  }

  // --- What everyone sees ---

  view(): State {
    const { tube, plan } = this;
    const playing = this.phase === 'play';
    const next = plan.bites[this.bites];
    const bite = playing && next && this.clock >= next.warnAt ? next : null;
    const turning = playing && this.clock >= plan.turnAt && this.clock < plan.turnEnds ? (this.clock - plan.turnAt) / (plan.turnEnds - plan.turnAt) : null;
    return {
      phase: this.phase, at: this.madeAt, clock: round2(this.clock), round: this.round, rounds: this.rounds,
      left: round2(tube.left), right: round2(tube.right), leftOpen: tube.leftOpen, rightOpen: tube.rightOpen, tilt: Math.round(tube.tilt * 1e4) / 1e4,
      mouth: this.mouth, turning: turning === null ? null : round2(turning), bites: this.bites,
      bite: bite && { side: bite.side, from: round2(bite.from), to: round2(bite.to), left: round2(Math.max(0, bite.at - this.clock)), last: bite.last },
      players: this.players.map((p) => ({
        id: p.id, food: p.food, ready: p.ready, x: round2(p.x), y: round2(p.y), vx: round2(p.vx), vy: round2(p.vy), face: p.face, air: round2(Math.min(1, p.air)),
        mode: p.mode, grip: round2(p.grip), stuck: p.stuck, holds: p.holds?.id ?? null, hang: p.mode === 'hang' ? round2(Math.max(0, p.dropAt - this.now)) : 0,
        nudgeIn: p.mode === 'ghost' ? round2(Math.max(0, p.nudgeAt - this.now)) : 0, nudged: p.nudged, slips: p.slips, hops: p.hops, pulls: p.pulls,
        shakes: p.shakes, score: p.score, outlasted: p.outlasted, last: p.last, haunted: p.haunted, seen: p.seen,
      })),
      filling: this.filling.map((f) => [f.n, f.kind, round2(f.x), round2(f.y), round2(f.size)]),
    };
  }
}
