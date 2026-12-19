import { HOLES } from './holes.ts';
import { eruptionStarts } from './obstacles.ts';
import type { Hole } from './holes.ts';
import { bonkBalls, floorAt, loopProgress, newBall, STEP, stepBall, surfaceAt } from './physics.ts';
import type { Ball } from './physics.ts';
import {
  ALL_IN_SECONDS, BALL_RADIUS, DONE_SECONDS, FIRST_IN_BONUS, FLYOVER_SECONDS, MAX_SPEED, MAX_STROKES, PICKED_UP_SCORE,
  PLAY_SECONDS, POWER_KINDS, SCORES_SECONDS, SHORT_PLAY_SECONDS, TICK_MS, TIME_UP_PENALTY, clamp,
} from './shared.ts';
import type { Awards, EventKind, GameEvent, Phase, PowerKind, State } from './shared.ts';

// Change these to tune the game. Times are in seconds.
/** A ball in the water, lava or void sinks this long before it's put back. */
export const SPLASH_SECONDS = 1.2;
/** A shot still rolling after this long is stopped where it is, so nobody waits forever. */
export const MAX_ROLL = 15;
/** Teeing off, balls sit this far apart across the tee. */
export const TEE_GAP = 0.8;
/** A box comes back this long after someone takes it. */
export const BOX_BACK = 8;
/** Rolling this close over a box takes it. */
export const BOX_REACH = 0.8;
/** Coming to rest this close to the cup without dropping gets an "ooh". */
export const OOH_REACH = 1.2;
/** A bonk this hard or more counts for the award. */
export const BONK_COUNTS = 2;
/** Events are kept this long, so every browser hears them. */
const EVENT_KEEP = 1.5;

const DT = TICK_MS / 1000;
const round = (n: number) => Math.round(n * 100) / 100;

/** The beta's test options, read from `ctx.testOptions`. */
export interface TestPicks {
  /** The hole to start at, from 0. */
  start: number;
  /** Just that one hole. */
  one: boolean;
  /** Seconds on the hole timer. */
  timer: number;
  /** Every box gives this. */
  power: PowerKind | null;
}

export function testPicks(options: Readonly<Record<string, string>>): TestPicks {
  const start = Number(options.start);
  const power = options.power as PowerKind;
  return {
    start: Number.isInteger(start) && start >= 1 && start <= HOLES.length ? start - 1 : 0,
    one: options.holes === 'one',
    timer: options.timer === 'short' ? SHORT_PLAY_SECONDS : PLAY_SECONDS,
    power: POWER_KINDS.includes(power) ? power : null,
  };
}

export const NORMAL: TestPicks = { start: 0, one: false, timer: PLAY_SECONDS, power: null };

export interface Golfer {
  id: string;
  ball: Ball;
  strokes: number;
  /** Where the last shot started, for putting the ball back after a splash. */
  from: { x: number; y: number; z: number };
  done: 'in' | 'picked' | null;
  held: PowerKind | null;
  aim: number;
  charging: boolean;
  /** A shot is under way: putted and not yet at rest. */
  rolling: boolean;
  rolledFor: number;
  cards: number[];
  aces: number;
  bonks: number;
  wet: number;
  seen: number;
}

export class Match {
  phase: Phase = 'flyover';
  golfers: Golfer[];
  /** This round's holes, as indexes into HOLES. */
  order: number[];
  /** Which of `order` is being played. */
  number = 0;
  now = 0;
  /** When this tick was due, in ms since the round began. Set by the server; tests leave it at 0. */
  madeAt = 0;
  finished = false;
  firstIn: string | null = null;
  /** When each box comes back. Anything up to now means it's there. */
  boxesBack: number[] = [];
  events: (GameEvent & { at: number })[] = [];
  awards: Awards | null = null;
  private holeStart = 0;
  private phaseEnds = FLYOVER_SECONDS;
  private allInAt: number | null = null;
  private nextEvent = 1;
  private random: () => number;
  private picks: TestPicks;

  constructor(ids: string[], random: () => number = Math.random, picks: TestPicks = NORMAL) {
    this.random = random;
    this.picks = picks;
    this.order = picks.one ? [picks.start] : HOLES.map((_, i) => i).slice(picks.start);
    this.golfers = ids.map((id) => ({
      id, ball: newBall(0, 0, 0), strokes: 0, from: { x: 0, y: 0, z: 0 }, done: null, held: null, aim: 0,
      charging: false, rolling: false, rolledFor: 0, cards: [], aces: 0, bonks: 0, wet: 0, seen: 0,
    }));
    this.startHole();
  }

  get holeIndex(): number {
    return this.order[this.number]!;
  }

  get hole(): Hole {
    return HOLES[this.holeIndex]!;
  }

  /** The hole's clock, which every moving obstacle runs on. */
  get t(): number {
    return this.now - this.holeStart;
  }

  /** Where each player tees off: spread across the tee, so nobody starts on top of each other. */
  teeSpot(i: number, count: number): { x: number; y: number; z: number } {
    const { tee } = this.hole;
    const across = (i - (count - 1) / 2) * TEE_GAP;
    const x = tee.x + Math.cos(tee.yaw) * across;
    const z = tee.z - Math.sin(tee.yaw) * across;
    return { x, y: floorAt(this.hole, x, z, 0) ?? 0, z };
  }

  private startHole(): void {
    this.holeStart = this.now;
    this.firstIn = null;
    this.allInAt = null;
    this.boxesBack = this.hole.boxes.map(() => 0);
    this.golfers.forEach((g, i) => {
      const spot = this.teeSpot(i, this.golfers.length);
      g.ball = newBall(spot.x, spot.y, spot.z);
      g.from = spot;
      g.strokes = 0;
      g.done = null;
      g.held = null;
      g.rolling = false;
      g.charging = false;
      g.aim = this.hole.tee.yaw;
    });
  }

  // --- What players can do ---

  find(id: string): Golfer | undefined {
    return this.golfers.find((g) => g.id === id);
  }

  canShoot(g: Golfer): boolean {
    const b = g.ball;
    return this.phase === 'play' && !g.done && b.mode === 'roll' && b.still && !b.air;
  }

  /** A putt along `yaw`, with `power` from 0 to 1. */
  shoot(id: string, yaw: number, power: number, n = 0): boolean {
    const g = this.find(id);
    if (!g || !Number.isFinite(yaw) || !Number.isFinite(power)) return false;
    g.seen = Math.max(g.seen, n);
    g.charging = false;
    if (!this.canShoot(g)) return false;
    const speed = clamp(power, 0, 1) * MAX_SPEED;
    if (speed < 0.3) return false;
    const b = g.ball;
    g.strokes++;
    g.from = { x: b.x, y: b.y, z: b.z };
    g.aim = yaw;
    g.rolling = true;
    g.rolledFor = 0;
    b.power = g.held;
    g.held = null;
    b.r = b.power === 'big' ? BALL_RADIUS * 2 : BALL_RADIUS;
    b.bounced = false;
    b.still = false;
    const [sx, sz] = surfaceAt(this.hole, b.x, b.z);
    b.vx = sx + Math.sin(yaw) * speed;
    b.vz = sz + Math.cos(yaw) * speed;
    this.emit('putt', g.id, b.x, b.z);
    return true;
  }

  /** Where someone's aiming, so their person can face it. */
  setAim(id: string, aim: number, charging: boolean, n = 0): void {
    const g = this.find(id);
    if (!g || !Number.isFinite(aim)) return;
    g.seen = Math.max(g.seen, n);
    g.aim = Math.atan2(Math.sin(aim), Math.cos(aim));
    g.charging = charging && this.canShoot(g);
  }

  leave(id: string): void {
    this.golfers = this.golfers.filter((g) => g.id !== id);
  }

  winnerIds(): string[] {
    if (this.golfers.length === 0) return [];
    const best = Math.min(...this.golfers.map((g) => total(g)));
    return this.golfers.filter((g) => total(g) === best).map((g) => g.id);
  }

  private emit(kind: EventKind, who: string, x: number, z: number, more: Partial<GameEvent> = {}): void {
    this.events.push({ n: this.nextEvent++, kind, who, x: round(x), z: round(z), at: this.now, ...more });
  }

  // --- Every tick ---

  tick(): void {
    const t = this.t;
    this.now += DT;
    this.events = this.events.filter((e) => this.now - e.at < EVENT_KEEP);
    if (this.phase === 'play') this.play(t);

    if (this.phase === 'play' && this.allInAt === null && this.golfers.every((g) => g.done)) this.allInAt = this.now;
    const allIn = this.allInAt !== null && this.now - this.allInAt >= ALL_IN_SECONDS - 1e-6;
    if (this.now < this.phaseEnds - 1e-6 && !(this.phase === 'play' && allIn)) return;
    if (this.phase === 'flyover') {
      this.phase = 'play';
      this.phaseEnds = this.now + this.picks.timer;
    } else if (this.phase === 'play') {
      this.endHole();
      this.phase = 'scores';
      this.phaseEnds = this.now + SCORES_SECONDS;
    } else if (this.phase === 'scores') {
      if (this.number + 1 < this.order.length) {
        this.number++;
        this.phase = 'flyover';
        this.phaseEnds = this.now + FLYOVER_SECONDS;
        this.startHole();
      } else {
        this.phase = 'done';
        this.phaseEnds = this.now + DONE_SECONDS;
        this.awards = awardsFor(this.golfers);
      }
    } else {
      this.finished = true;
    }
  }

  private play(t: number): void {
    const hole = this.hole;
    const balls = this.golfers.map((g) => g.ball);
    const steps = Math.round(DT / STEP);
    for (let s = 0; s < steps; s++) {
      const at = t + s * STEP;
      this.golfers.forEach((g) => {
        const before = g.ball.mode;
        stepBall(g.ball, hole, at, STEP, (kind, x, z) => this.emit(kind, g.id, x, z));
        if (g.ball.mode === 'in' && before !== 'in' && !g.done) this.holed(g);
      });
      bonkBalls(balls, hole, (a, b, hard) => {
        const hitter = this.golfers[a]!;
        const other = this.golfers[b]!;
        if (hard >= BONK_COUNTS) hitter.bonks++;
        this.emit('bonk', hitter.id, hitter.ball.x, hitter.ball.z, { other: other.id });
      });
    }
    for (const g of this.golfers) this.afterStep(g);
    if (eruptionStarts(hole.cup, t, t + DT)) this.emit('erupt', '', hole.cup.x, hole.cup.z);
  }

  private holed(g: Golfer): void {
    g.done = 'in';
    g.rolling = false;
    g.ball.power = null;
    if (g.strokes === 1) {
      g.aces++;
      this.emit('ace', g.id, g.ball.x, g.ball.z);
    }
    if (!this.firstIn) {
      this.firstIn = g.id;
      this.emit('first', g.id, g.ball.x, g.ball.z);
    }
  }

  private afterStep(g: Golfer): void {
    const b = g.ball;
    if (g.done) return;
    if (b.mode === 'splash') {
      b.timer += DT;
      if (b.timer < SPLASH_SECONDS) return;
      // Back where the last shot started, plus a stroke.
      g.wet++;
      g.strokes++;
      Object.assign(b, newBall(g.from.x, g.from.y, g.from.z));
      g.rolling = false;
      if (g.strokes >= MAX_STROKES) this.pickUp(g);
      return;
    }
    if (g.rolling) {
      g.rolledFor += DT;
      if (b.mode === 'roll' && !b.still && g.rolledFor > MAX_ROLL) {
        [b.vx, b.vz] = surfaceAt(this.hole, b.x, b.z);
        if (!b.air) b.still = true;
      }
      if (b.mode === 'roll' && b.still && !b.air) {
        g.rolling = false;
        b.power = null;
        b.r = BALL_RADIUS;
        const { cup } = this.hole;
        if (Math.hypot(b.x - cup.x, b.z - cup.z) < OOH_REACH) this.emit('ooh', g.id, b.x, b.z);
        if (g.strokes >= MAX_STROKES) this.pickUp(g);
      }
    }
    // Boxes: roll over one to get a power-up for your next shot.
    if (b.mode === 'roll' && !b.air && !g.held) {
      this.hole.boxes.forEach(([x, z], i) => {
        if (g.held || this.boxesBack[i]! > this.now || Math.hypot(b.x - x, b.z - z) > BOX_REACH + b.r) return;
        this.boxesBack[i] = this.now + BOX_BACK;
        g.held = this.picks.power ?? POWER_KINDS[Math.floor(this.random() * POWER_KINDS.length)]!;
        this.emit('box', g.id, x, z, { power: g.held });
      });
    }
  }

  private pickUp(g: Golfer): void {
    g.done = 'picked';
    g.ball.mode = 'in';
    g.ball.vx = g.ball.vz = g.ball.vy = 0;
    this.emit('picked', g.id, g.ball.x, g.ball.z);
  }

  /** Each player's score for the hole that just ended. */
  private endHole(): void {
    for (const g of this.golfers) g.cards.push(holeScore(g.done, g.strokes, this.firstIn === g.id));
  }

  view(): State {
    const t = this.t;
    return {
      phase: this.phase,
      at: Math.round(this.madeAt),
      t: Math.round(t * 1000) / 1000,
      clock: round(Math.max(0, this.phaseEnds - this.now)),
      hole: this.holeIndex,
      number: this.number + 1,
      count: this.order.length,
      order: this.order,
      firstIn: this.firstIn,
      balls: this.golfers.map((g) => {
        const b = g.ball;
        return {
          id: g.id,
          x: round(b.x),
          y: round(b.y),
          z: round(b.z),
          vx: round(b.vx),
          vz: round(b.vz),
          r: b.r,
          mode: b.mode,
          still: this.canShoot(g),
          loop: b.loopRun ? round(loopProgress(b.loopRun)) : 0,
          strokes: g.strokes,
          done: g.done,
          held: g.held,
          active: b.power,
          aim: round(g.aim),
          charging: g.charging,
          cards: g.cards,
          total: total(g),
          aces: g.aces,
          bonks: g.bonks,
          wet: g.wet,
          seen: g.seen,
        };
      }),
      boxes: this.boxesBack.map((back) => back <= this.now),
      events: this.events.map(({ at: _, ...e }) => e),
      awards: this.awards,
      winners: this.phase === 'done' ? this.winnerIds() : [],
    };
  }
}

/** A hole's score: strokes (less the first-in bonus), 10 if picked up, or strokes plus 2 if the timer ran out. */
export function holeScore(done: Golfer['done'], strokes: number, firstIn: boolean): number {
  if (done === 'in') return Math.max(0, strokes - (firstIn ? FIRST_IN_BONUS : 0));
  if (done === 'picked') return PICKED_UP_SCORE;
  return Math.min(PICKED_UP_SCORE, strokes + TIME_UP_PENALTY);
}

export const total = (g: { cards: number[] }) => g.cards.reduce((sum, n) => sum + n, 0);

/** Everyone with the most of something, if anyone has any. */
function most(golfers: Golfer[], count: (g: Golfer) => number): string[] {
  const best = Math.max(0, ...golfers.map(count));
  return best > 0 ? golfers.filter((g) => count(g) === best).map((g) => g.id) : [];
}

export function awardsFor(golfers: Golfer[]): Awards {
  const fewest = golfers.length ? Math.min(...golfers.map(total)) : 0;
  return {
    fewest: golfers.filter((g) => total(g) === fewest).map((g) => g.id),
    aces: most(golfers, (g) => g.aces),
    bonks: most(golfers, (g) => g.bonks),
    wettest: most(golfers, (g) => g.wet),
  };
}
