import type { Player } from '@lobster/game-sdk';
import { aimThrow, chargeOf } from './aim.ts';
import { advance, BALL_RADIUS, posAt, restAt, seg, velAt } from './ball.ts';
import { DODGE_COOLDOWN, DODGE_SECONDS, forwardYaw, keepIn, speedFor, stepMove, turnToward } from './physics.ts';
import type { Mover } from './physics.ts';
import {
  BACK, BALL_COUNT, BENCH_X, BODY_RADIUS, DONE_SECONDS, HALF_WIDTH, heightOf, heldBall, HIT_RADIUS, LINE_MARGIN, otherTeam,
  PLAY_SECONDS, READY_SECONDS, round2, round3, ROUND_END_SECONDS, ROUNDS_TO_WIN, RUSH_CLEAR, RUSH_OFF, RUSH_PUSH_SECONDS,
  RUSH_SECONDS, RUSH_WALL, SHOULDER, sideOf, STALL_GRACE, STALL_WARN,
  SUDDEN_DEPTH, SUDDEN_MAX, SUDDEN_SECONDS, TICK_S,
} from './shared.ts';
import type {
  Act, Award, BallView, EventKind, GameEvent, LineRule, PlayerView, RosterEntry, State, Stats, Team, Vec3,
} from './shared.ts';
import { makeTeams } from './teams.ts';

/** How long each act lasts, in seconds (charging and catching end otherwise). */
export const ACT_SECONDS: Partial<Record<Act, number>> = { throw: 0.3, caught: 0.35, dodge: DODGE_SECONDS };
/** A ball arriving this soon after a catch press is caught; holding a ball halves it. */
export const CATCH_WINDOW = 0.35;
/** A catch that misses its window can't be tried again for this long: you're open. */
export const CATCH_COOLDOWN = 0.5;
/** For lag: a press that reaches the server this soon after the ball hit still catches it. */
export const CATCH_GRACE = 0.08;
/** A held ball blocks a throw this close to it (centre to centre, beyond the two balls touching). */
export const DEFLECT_REACH = 0.02;
/** A live ball passing within this of someone (from its edge to theirs), without hitting them, is a dodge. */
export const NEAR_MISS = 0.5;
/** Balls are picked up by walking over them: this close, and this low. */
export const PICKUP_RANGE = 0.65;
export const PICKUP_HEIGHT = 0.8;
/** A thrown ball can't hit its thrower for this long after it leaves the hand. */
export const OWN_BALL_SECONDS = 0.25;
/** After a stall drop, the dropper can't pick up again for this long. */
export const STALL_NO_GRAB = 1;
/** Holding throw longer than this lets go by itself (in case the let-go message was lost). */
export const MAX_HOLD = 3;
/** Ball collisions are checked this many times a tick, so fast balls can't skip past anyone. */
const SUBSTEPS = 6;

export interface MatchOptions {
  teamSize: number;
  /** Best of 5 (3 to win), or a single round (1). */
  roundsToWin?: number;
  playSeconds?: number;
  /** A test option: bots never throw. */
  botsThrow?: boolean;
  /** A test option: every player starts each round holding a ball. */
  startHolding?: boolean;
  /** A test option: false turns the opening rush off, so the centre line puts people out from the start. */
  rush?: boolean;
  /** The host's center line rule: `wall` (the default) or `out` (see LineRule). */
  line?: LineRule;
}

interface Body extends PlayerView, Mover {
  move: [number, number];
  aim: number | null;
  /** Match time of the last catch press, and when the next may be tried. */
  catchAt: number;
  catchReady: number;
  dodgeLeft: number;
  /** Match time throw went down. */
  chargeAt: number;
  /** Can't pick up a ball until this match time. */
  noGrab: number;
}

interface Ball extends BallView {
  /** Who it has passed close to while live, for dodges. */
  near: Set<string>;
  /** Stuck on someone it hit, until this time, waiting for a late catch press. */
  stuckUntil: number;
  stuckAt: Vec3;
  /** The velocity it hit with, to bounce off if it isn't caught. */
  stuckV: Vec3;
}

const blankStats = (): Stats => ({ hits: 0, catches: 0, dodges: 0, lastStanding: 0 });

export class Match {
  phase: State['phase'] = 'ready';
  /** When the state was due (see State.at); the server sets it before each tick. */
  madeAt = 0;
  time = 0;
  clock = READY_SECONDS;
  sudden = false;
  suddenT = 0;
  backLimit = BACK;
  round = 1;
  wins: [number, number] = [0, 0];
  readonly roundsToWin: number;
  readonly playSeconds: number;
  readonly roster: RosterEntry[];
  readonly bodies: Body[];
  balls: Ball[] = [];
  /** Who went out, in order, per team: a catch brings back the first. */
  outQueue: [string[], string[]] = [[], []];
  stall: [number, number] = [0, 0];
  private stallWarned: [boolean, boolean] = [false, false];
  /** Knock-outs this round, by the team that made them, to settle a sudden death nobody wins. */
  private roundOuts: [number, number] = [0, 0];
  events: GameEvent[] = [];
  private eventCount = 0;
  readonly stats = new Map<string, Stats>();
  awards: Award[] = [];
  roundWinner: Team | null = null;
  winner: Team | null = null;
  finished = false;
  readonly botsThrow: boolean;
  private startHolding: boolean;
  readonly rushOn: boolean;
  /** The center line rule: on `wall` the line is a wall all match, and never puts anyone out. */
  readonly line: LineRule;
  /** Seconds into the opening rush, or -1 when there isn't one (see RUSH_SECONDS). */
  rushT = -1;
  /** The balls that began the rush on the centre line and haven't been taken or rolled off it. */
  private rushBalls = new Set<number>();
  /** Seconds into the push-back after the rush, or -1. */
  pushT = -1;
  /** How close to the centre line players may go, or 0 when the line is live (see State.wall). */
  wall = 0;
  private random: () => number;

  constructor(players: readonly Player[], options: MatchOptions, random: () => number = Math.random) {
    this.random = random;
    this.roundsToWin = options.roundsToWin ?? ROUNDS_TO_WIN;
    this.playSeconds = options.playSeconds ?? PLAY_SECONDS;
    this.botsThrow = options.botsThrow ?? true;
    this.startHolding = options.startHolding ?? false;
    this.rushOn = options.rush ?? true;
    this.line = options.line ?? 'wall';
    this.roster = makeTeams(players, options.teamSize);
    this.bodies = this.roster.map((r) => ({
      id: r.id, team: r.team, x: 0, z: 0, vx: 0, vz: 0, yaw: forwardYaw(r.team), act: 'none', actT: 0, ducking: false,
      dodgeDir: 1, dodgeCd: 0, catchCd: 0, out: false, ball: null, owner: r.bot ? null : r.id,
      move: [0, 0], aim: null, catchAt: -Infinity, catchReady: 0, dodgeLeft: 0, chargeAt: 0, noGrab: 0,
    }));
    for (const r of this.roster) this.stats.set(r.id, blankStats());
    this.lineUp();
  }

  // --- Looking things up ---

  body(id: string | null | undefined): Body | undefined {
    return id ? this.bodies.find((b) => b.id === id) : undefined;
  }

  /** The player this person steers. */
  controlled(playerId: string): Body | undefined {
    return this.bodies.find((b) => b.owner === playerId);
  }

  ball(id: number | null | undefined): Ball | undefined {
    return id === null || id === undefined ? undefined : this.balls.find((b) => b.id === id);
  }

  get active(): boolean {
    return this.phase === 'play';
  }

  /** Players still in, on a team. */
  inCount(team: Team): number {
    return this.bodies.filter((b) => b.team === team && !b.out).length;
  }

  private event(kind: EventKind, extra: Partial<Omit<GameEvent, 'n' | 'kind' | 'time'>> = {}) {
    this.events.push({ n: ++this.eventCount, kind, time: round2(this.time), ...extra });
    if (this.events.length > 16) this.events.splice(0, this.events.length - 16);
  }

  // --- What people (and bots) do ---

  /** Where they want to go, in court units: [x, z], each -1 to 1, and where they aim (a yaw), or null. */
  input(id: string, mx: number, mz: number, aim: number | null = null): void {
    const b = this.body(id);
    if (!b) return;
    const clamp = (v: number) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
    b.move = [clamp(mx), clamp(mz)];
    b.aim = aim !== null && Number.isFinite(aim) ? aim : null;
  }

  private canAct(b: Body | undefined): b is Body {
    return !!b && this.active && !b.out;
  }

  /** Throw went down: start winding up, if holding a ball. */
  throwStart(id: string): void {
    const b = this.body(id);
    if (!this.canAct(b) || b.ball === null || b.act === 'charge' || b.act === 'dodge') return;
    this.setAct(b, 'charge');
    b.chargeAt = this.time;
  }

  /** Throw was let go after `hold` seconds (timed in the browser, or by a bot). */
  throwRelease(id: string, hold: number, aim: number | null = null, error = 0): void {
    const b = this.body(id);
    if (!this.canAct(b) || b.act !== 'charge' || b.ball === null || !Number.isFinite(hold)) return;
    // Never more than the server has seen, give or take a little lag.
    const held = Math.max(0, Math.min(hold, this.time - b.chargeAt + 0.25));
    this.throwBall(b, chargeOf(held), aim !== null && Number.isFinite(aim) ? aim : null, error);
  }

  private throwBall(b: Body, charge: number, aim: number | null, error: number) {
    const ball = this.ball(b.ball);
    if (!ball) return;
    const shot = aimThrow(b, aim, charge, this.bodies, error);
    b.yaw = shot.yaw;
    b.ball = null;
    ball.holder = null;
    ball.seg = seg(shot.from, shot.v, this.time, 'air');
    ball.live = true;
    ball.thrower = b.id;
    ball.team = b.team;
    ball.fast = charge >= 0.99;
    ball.thrownAt = this.time;
    ball.near = new Set();
    this.stall[b.team] = 0;
    this.stallWarned[b.team] = false;
    this.setAct(b, 'throw');
    this.event('throw', { who: b.id, fast: ball.fast, team: b.team });
  }

  /** Catch: hands out for CATCH_WINDOW (half that holding a ball). */
  catchPress(id: string): void {
    const b = this.body(id);
    if (!this.canAct(b) || this.time < b.catchReady || b.act === 'dodge') return;
    b.catchAt = this.time;
    b.catchReady = this.time + this.windowOf(b) + CATCH_COOLDOWN;
    // A ball already stuck on them, within the grace: caught after all.
    const stuck = this.balls.find((s) => s.stuck === b.id);
    if (stuck) {
      this.caught(b, stuck);
      return;
    }
    this.setAct(b, 'catch');
  }

  /** A quick dive sideways, along x: -1 or 1. */
  dodge(id: string, dir: number): void {
    const b = this.body(id);
    if (!this.canAct(b) || b.dodgeCd > 0 || b.act === 'dodge') return;
    this.setAct(b, 'dodge');
    b.dodgeDir = dir < 0 ? -1 : 1;
    b.dodgeLeft = DODGE_SECONDS;
    b.dodgeCd = DODGE_SECONDS + DODGE_COOLDOWN;
    b.ducking = false;
  }

  duck(id: string, on: boolean): void {
    const b = this.body(id);
    if (!b) return;
    b.ducking = on && !b.out;
  }

  /** Someone left: a bot plays their player from now on. */
  leave(playerId: string): void {
    for (const b of this.bodies) {
      if (b.owner === playerId) {
        b.owner = null;
        b.move = [0, 0];
        b.aim = null;
        b.ducking = false;
      }
    }
  }

  // --- The rules ---

  private setAct(b: Body, act: Act) {
    b.act = act;
    b.actT = 0;
  }

  windowOf(b: Body): number {
    return b.ball !== null ? CATCH_WINDOW / 2 : CATCH_WINDOW;
  }

  /** The catch window is open: pressed within the window, or pressed within the grace after the ball arrived. */
  private catching(b: Body): boolean {
    return this.time - b.catchAt <= this.windowOf(b) + 1e-6;
  }

  /** Puts a player out: to the bench, dropping any ball. */
  private putOut(b: Body, kind: 'hit' | 'line' | 'catch', by?: Body) {
    if (b.out) return;
    this.drop(b);
    for (const s of this.balls) if (s.stuck === b.id) this.unstick(s);
    b.out = true;
    b.ducking = false;
    b.move = [0, 0];
    this.setAct(b, 'none');
    this.outQueue[b.team].push(b.id);
    this.roundOuts[otherTeam(b.team)]++;
    this.seatOnBench();
    if (kind === 'line') this.event('line', { who: b.id, team: b.team });
    if (kind === 'hit' && by) this.stats.get(by.id)!.hits++;
    if (this.active) this.checkRoundOver(b.team);
  }

  /** The teammate who went out first comes back in, at their back wall. */
  private bringBack(team: Team): Body | undefined {
    const id = this.outQueue[team].shift();
    const b = this.body(id);
    if (!b) return undefined;
    b.out = false;
    const side = sideOf(team);
    b.x = (this.random() - 0.5) * 4;
    b.z = side * (this.backLimit - 0.6);
    b.vx = b.vz = 0;
    b.yaw = forwardYaw(team);
    b.catchReady = 0;
    b.dodgeCd = 0;
    this.setAct(b, 'none');
    this.seatOnBench();
    this.event('back', { who: b.id, team });
    return b;
  }

  /** Out players sit on their team's bench in the order they went out. */
  private seatOnBench() {
    for (const team of [0, 1] as const) {
      this.outQueue[team].forEach((id, i) => {
        const b = this.body(id);
        if (!b) return;
        b.x = BENCH_X;
        b.z = sideOf(team) * (1.6 + i * 1.1);
        b.vx = b.vz = 0;
        b.yaw = -Math.PI / 2;
      });
    }
  }

  /** Drops whatever ball they hold at their feet. */
  private drop(b: Body) {
    const ball = this.ball(b.ball);
    b.ball = null;
    if (b.act === 'charge') this.setAct(b, 'none');
    if (!ball) return;
    ball.holder = null;
    ball.live = false;
    const x = Math.max(-HALF_WIDTH + 0.3, Math.min(HALF_WIDTH - 0.3, b.x + Math.sin(b.yaw) * 0.4));
    const z = b.z + Math.cos(b.yaw) * 0.4;
    ball.seg = seg([x, 0.9, z], [Math.sin(b.yaw) * 0.6, 0, Math.cos(b.yaw) * 0.6], this.time, 'air');
  }

  private pickUp(b: Body, ball: Ball) {
    ball.holder = b.id;
    ball.live = false;
    ball.stuck = null;
    ball.seg = restAt(b.x, b.z, this.time);
    b.ball = ball.id;
  }

  /** A live ball stops being live: anyone it passed close to dodged it. */
  private kill(ball: Ball, hitId: string | null) {
    if (!ball.live) return;
    ball.live = false;
    let near = false;
    for (const id of ball.near) {
      if (id === hitId) continue;
      const s = this.stats.get(id);
      if (s) s.dodges++;
      near = true;
    }
    if (near && !hitId) this.event('near', { who: [...ball.near][0], by: ball.thrower ?? undefined });
    ball.near.clear();
  }

  /** The ball bounces off someone or something at `at`, dead. */
  private bounceOff(ball: Ball, at: Vec3, v: Vec3, from: { x: number; z: number }) {
    const away = Math.atan2(at[0] - from.x, at[2] - from.z);
    const speed = Math.min(4, Math.hypot(v[0], v[2]) * 0.25 + 1);
    ball.seg = seg(at, [Math.sin(away) * speed, 2.6, Math.cos(away) * speed], this.time, 'air');
  }

  private caught(b: Body, ball: Ball) {
    const thrower = this.body(ball.thrower);
    this.kill(ball, b.id);
    ball.stuck = null;
    // Already holding one: that one drops.
    if (b.ball !== null) this.drop(b);
    this.pickUp(b, ball);
    this.setAct(b, 'caught');
    b.catchReady = this.time;
    this.stats.get(b.id)!.catches++;
    this.event('catch', { who: b.id, by: thrower?.id, team: b.team, at: [round2(b.x), 1.1, round2(b.z)] });
    const back = this.bringBack(b.team);
    if (back) this.event('teammate', { who: back.id, by: b.id, team: b.team });
    if (thrower && !thrower.out) this.putOut(thrower, 'catch');
  }

  private unstick(ball: Ball) {
    const who = this.body(ball.stuck);
    ball.stuck = null;
    this.bounceOff(ball, ball.stuckAt, ball.stuckV, who ?? { x: ball.stuckAt[0], z: ball.stuckAt[2] - 0.1 });
  }

  /** The ball has touched a player at `at`, moving at `v`. */
  private touch(ball: Ball, b: Body, at: Vec3, v: Vec3) {
    if (!ball.live || ball.team === b.team) {
      this.kill(ball, null);
      this.bounceOff(ball, at, v, b);
      return;
    }
    if (this.catching(b)) {
      this.caught(b, ball);
      return;
    }
    if (at[1] > heightOf(b) * SHOULDER) {
      this.kill(ball, b.id);
      this.bounceOff(ball, at, v, b);
      this.event('high', { who: b.id, by: ball.thrower ?? undefined, at: [round2(at[0]), round2(at[1]), round2(at[2])] });
      return;
    }
    // Stuck on them for a moment, in case their catch press is still on its way.
    ball.stuck = b.id;
    ball.stuckUntil = this.time + CATCH_GRACE;
    ball.stuckAt = at;
    ball.stuckV = v;
    ball.seg = seg(at, [0, 0, 0], this.time, 'rest');
  }

  /** A ball stuck on someone, and no catch came in time: they're out. */
  private hit(ball: Ball) {
    const b = this.body(ball.stuck);
    const thrower = this.body(ball.thrower);
    this.kill(ball, b?.id ?? null);
    const at = ball.stuckAt;
    this.unstick(ball);
    if (!b || b.out) return;
    this.event('hit', {
      who: b.id, by: thrower?.id, team: b.team, fast: ball.fast, at: [round2(at[0]), round2(at[1]), round2(at[2])],
    });
    this.putOut(b, 'hit', thrower);
  }

  /** A thrown ball touching a held ball: it's blocked, and the held ball is knocked away. */
  private deflect(ball: Ball, b: Body, at: Vec3, v: Vec3) {
    const held = this.ball(b.ball);
    this.kill(ball, b.id);
    this.bounceOff(ball, at, v, b);
    if (held) {
      b.ball = null;
      if (b.act === 'charge') this.setAct(b, 'none');
      held.holder = null;
      held.live = false;
      const hp = this.heldPos(b);
      const away = Math.atan2(v[0], v[2]) + (this.random() - 0.5) * 1.2;
      held.seg = seg(hp, [Math.sin(away) * 3.5, 3, Math.cos(away) * 3.5], this.time, 'air');
    }
    this.event('deflect', { who: b.id, by: ball.thrower ?? undefined, at: [round2(at[0]), round2(at[1]), round2(at[2])] });
  }

  /**
   * Where a held ball is, for blocking: in the right hand, low at the side, or cocked back behind
   * the head while charging. It matches where browsers draw it.
   */
  heldPos(b: Body): Vec3 {
    return heldBall(b);
  }

  private checkRoundOver(lost: Team) {
    if (this.sudden) {
      this.endRound(otherTeam(lost));
      return;
    }
    if (this.inCount(lost) === 0) this.endRound(otherTeam(lost));
  }

  private endRound(team: Team) {
    if (this.phase !== 'play') return;
    this.phase = 'roundEnd';
    this.clock = ROUND_END_SECONDS;
    this.roundWinner = team;
    this.wins[team]++;
    const standing = this.bodies.filter((b) => b.team === team && !b.out);
    if (standing.length === 1) {
      this.stats.get(standing[0]!.id)!.lastStanding++;
      this.event('comeback', { who: standing[0]!.id, team });
    }
    this.event('round', { team });
    this.endRushQuietly();
    // Balls in the air can't put anyone out any more.
    for (const ball of this.balls) {
      if (ball.stuck !== null) this.unstick(ball);
      ball.live = false;
      ball.near.clear();
    }
    for (const b of this.bodies) {
      b.move = [0, 0];
      b.ducking = false;
      if (b.act === 'charge' || b.act === 'catch') this.setAct(b, 'none');
    }
  }

  // --- Phases ---

  /** Teams line up at their back walls, and the balls go out on the centre line. */
  private lineUp() {
    this.outQueue = [[], []];
    for (const team of [0, 1] as const) {
      const mine = this.bodies.filter((b) => b.team === team);
      mine.forEach((b, i) => {
        b.out = false;
        b.x = (i - (mine.length - 1) / 2) * 1.8;
        b.z = sideOf(team) * (BACK - 1);
        b.vx = b.vz = 0;
        b.yaw = forwardYaw(team);
        b.ball = null;
        b.ducking = false;
        b.dodgeCd = b.dodgeLeft = 0;
        b.catchReady = 0;
        b.catchAt = -Infinity;
        b.noGrab = 0;
        this.setAct(b, 'none');
      });
    }
    const count = this.startHolding ? Math.max(BALL_COUNT, this.bodies.length) : BALL_COUNT;
    this.balls = Array.from({ length: count }, (_, i) => {
      const x = (i - (BALL_COUNT - 1) / 2) * 2;
      return {
        id: i + 1, holder: null, seg: restAt(Math.max(-5, Math.min(5, x)), 0, this.time), live: false, thrower: null, team: null,
        fast: false, stuck: null, thrownAt: 0, near: new Set<string>(), stuckUntil: 0, stuckAt: [0, 0, 0] as Vec3, stuckV: [0, 0, 0] as Vec3,
      };
    });
    if (this.startHolding) {
      this.bodies.forEach((b, i) => this.pickUp(b, this.balls[i]!));
      // Balls beyond one each wait on the centre line.
      this.balls.slice(this.bodies.length).forEach((ball, i) => { ball.seg = restAt((i - 1) * 2, 0, this.time); });
    }
    this.stall = [0, 0];
    this.stallWarned = [false, false];
    this.roundOuts = [0, 0];
    this.sudden = false;
    this.suddenT = 0;
    this.backLimit = BACK;
    this.roundWinner = null;
    this.endRushQuietly();
  }

  // --- The opening rush ---

  get rush(): boolean {
    return this.rushT >= 0;
  }

  /** Play begins: the centre line is a wall until the balls on it are taken. */
  private startRush() {
    this.endRushQuietly();
    // On the Wall rule the line is a wall all along: there's no rush.
    if (!this.rushOn || this.line === 'wall') return;
    this.rushBalls = new Set(this.balls.filter((b) => b.holder === null && Math.abs(posAt(b.seg, this.time)[2]) <= RUSH_OFF).map((b) => b.id));
    if (this.rushBalls.size === 0) return;
    this.rushT = 0;
    this.wall = RUSH_WALL;
  }

  /** How close to the line players may go when no rush is on: RUSH_WALL on the Wall rule, else nothing stops them. */
  private get restWall(): number {
    return this.line === 'wall' ? RUSH_WALL : 0;
  }

  private endRushQuietly() {
    this.rushT = -1;
    this.pushT = -1;
    this.wall = this.restWall;
    this.rushBalls.clear();
  }

  /**
   * The rush runs until every ball that began it on the line is taken or has rolled off, or
   * RUSH_SECONDS. Then the wall eases back to RUSH_CLEAR over RUSH_PUSH_SECONDS, nudging anyone
   * near the line back with it, and only then is the line live.
   */
  private stepRush(dt: number) {
    if (this.rushT >= 0) {
      this.rushT += dt;
      for (const id of this.rushBalls) {
        const ball = this.ball(id);
        if (!ball || ball.holder !== null || Math.abs(posAt(ball.seg, this.time)[2]) > RUSH_OFF) this.rushBalls.delete(id);
      }
      if (this.rushBalls.size === 0 || this.rushT >= RUSH_SECONDS - 1e-6) {
        this.rushT = -1;
        this.pushT = 0;
        this.event('lineLive');
      }
    } else if (this.pushT >= 0) {
      this.pushT += dt;
    }
    if (this.rushT >= 0) this.wall = RUSH_WALL;
    else if (this.pushT >= 0) {
      // A last tick held at RUSH_CLEAR, then the line is live.
      if (this.pushT > RUSH_PUSH_SECONDS + 1e-6) {
        this.pushT = -1;
        this.wall = 0;
      } else this.wall = RUSH_WALL + (RUSH_CLEAR - RUSH_WALL) * (this.pushT / RUSH_PUSH_SECONDS);
    } else this.wall = this.restWall;
  }

  private timeUp() {
    const red = this.inCount(0);
    const blue = this.inCount(1);
    this.event('timeUp');
    if (red !== blue) {
      this.endRound(red > blue ? 0 : 1);
      return;
    }
    this.sudden = true;
    this.suddenT = 0;
    this.event('sudden');
  }

  private finishMatch() {
    this.phase = 'done';
    this.clock = DONE_SECONDS;
    this.winner = this.wins[0] >= this.wins[1] ? 0 : 1;
    this.awards = this.makeAwards();
  }

  makeAwards(): Award[] {
    const awards: Award[] = [];
    const best = (pick: (s: Stats) => number) => {
      let who: string | null = null;
      let top = 0;
      for (const r of this.roster) {
        const v = pick(this.stats.get(r.id)!);
        if (v > top) {
          top = v;
          who = r.id;
        }
      }
      return who ? { who, value: top } : null;
    };
    const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
    const cannon = best((s) => s.hits);
    if (cannon) awards.push({ title: 'Cannon', who: cannon.who, detail: plural(cannon.value, 'knock-out', 'knock-outs') });
    const catches = best((s) => s.catches);
    if (catches) awards.push({ title: 'Butterfingers-proof', who: catches.who, detail: plural(catches.value, 'catch', 'catches') });
    const dodges = best((s) => s.dodges);
    if (dodges) awards.push({ title: 'Matrix', who: dodges.who, detail: plural(dodges.value, 'dodge', 'dodges') });
    const last = best((s) => s.lastStanding);
    if (last) awards.push({ title: 'Comeback Kid', who: last.who, detail: `last one standing ${plural(last.value, 'time', 'times')}` });
    return awards;
  }

  /** People on the winning team. */
  winnerIds(): string[] {
    return this.roster.filter((r) => r.team === this.winner && !r.bot).map((r) => r.id);
  }

  // --- Each tick ---

  tick(): void {
    if (this.finished) return;
    const dt = TICK_S;
    this.time = Math.round((this.time + dt) * 1000) / 1000;
    if (this.phase === 'ready') {
      this.clock -= dt;
      if (this.clock <= 1e-6) {
        this.phase = 'play';
        this.clock = this.playSeconds;
        this.event('start');
        this.startRush();
      }
      return;
    }
    if (this.phase === 'roundEnd' || this.phase === 'done') {
      this.clock -= dt;
      for (const b of this.bodies) this.moveBody(b, dt);
      this.moveBalls(dt);
      if (this.clock <= 1e-6) {
        if (this.phase === 'done') this.finished = true;
        else if (this.wins[0] >= this.roundsToWin || this.wins[1] >= this.roundsToWin) this.finishMatch();
        else {
          this.round++;
          this.phase = 'ready';
          this.clock = READY_SECONDS;
          this.lineUp();
        }
      }
      return;
    }

    // Playing.
    if (this.sudden) {
      this.suddenT += dt;
      this.clock = this.suddenT;
      this.backLimit = BACK - (BACK - SUDDEN_DEPTH) * Math.min(1, this.suddenT / SUDDEN_SECONDS);
    } else {
      this.clock = Math.max(0, this.clock - dt);
    }
    this.stepRush(dt);
    for (const b of this.bodies) this.moveBody(b, dt);
    this.separate();
    // Touching the center line, or over it (unless it's a wall: the Wall rule, or the opening rush).
    if (this.line === 'out' && this.wall === 0) {
      for (const b of this.bodies) {
        if (!b.out && b.z * sideOf(b.team) < LINE_MARGIN) this.putOut(b, 'line');
      }
    }
    if (this.phase !== 'play') return;
    this.moveBalls(dt);
    if (this.phase !== 'play') return;
    this.checkStalling(dt);
    if (!this.sudden && this.clock <= 0) this.timeUp();
    else if (this.sudden && this.suddenT >= SUDDEN_MAX) {
      // Nobody went out at all: the team with more knock-outs this round, else a coin toss.
      const [r, b] = this.roundOuts;
      this.endRound(r !== b ? (r > b ? 0 : 1) : this.random() < 0.5 ? 0 : 1);
    }
  }

  private checkStalling(dt: number) {
    for (const team of [0, 1] as const) {
      const holders = this.bodies.filter((b) => b.team === team && !b.out && b.ball !== null);
      if (holders.length === 0) {
        this.stall[team] = 0;
        this.stallWarned[team] = false;
        continue;
      }
      this.stall[team] += dt;
      if (this.stall[team] >= STALL_WARN && !this.stallWarned[team]) {
        this.stallWarned[team] = true;
        this.event('stallWarn', { team });
      }
      if (this.stall[team] >= STALL_WARN + STALL_GRACE) {
        for (const b of holders) {
          this.drop(b);
          b.noGrab = this.time + STALL_NO_GRAB;
        }
        this.stall[team] = 0;
        this.stallWarned[team] = false;
        this.event('stall', { team });
      }
    }
  }

  private moveBody(b: Body, dt: number) {
    b.dodgeCd = Math.max(0, b.dodgeCd - dt);
    b.dodgeLeft = Math.max(0, b.dodgeLeft - dt);
    b.catchCd = Math.max(0, b.catchReady - this.time);
    b.actT = round2(b.actT + dt);
    if (b.act === 'catch' && !this.catching(b)) this.setAct(b, 'fumble');
    else if (b.act === 'fumble' && this.time >= b.catchReady) this.setAct(b, 'none');
    else if (b.act === 'charge') {
      if (b.ball === null) this.setAct(b, 'none');
      else if (b.actT > MAX_HOLD) this.throwBall(b, 1, b.aim, 0);
    } else {
      const lasts = ACT_SECONDS[b.act];
      if (lasts !== undefined && b.actT >= lasts) this.setAct(b, 'none');
    }
    if (b.out) return;
    const frozen = this.phase !== 'play';
    const move: [number, number] = frozen ? [0, 0] : b.move;
    stepMove(b, move, speedFor(b.act, b.ducking), dt, this.backLimit, { left: frozen ? 0 : b.dodgeLeft, dir: b.dodgeDir }, this.wall);
    // Facing: where they aim while they hold a ball, else where they run, else across at the other team.
    if (b.act === 'dodge') return;
    let face = forwardYaw(b.team);
    if (b.ball !== null && b.aim !== null) face = b.aim;
    else if (Math.hypot(b.vx, b.vz) > 1) face = Math.atan2(b.vx, b.vz);
    turnToward(b, face, dt);
  }

  /** Players shove each other apart rather than stand inside one another. */
  private separate() {
    const in_ = this.bodies.filter((b) => !b.out);
    for (let i = 0; i < in_.length; i++) {
      for (let j = i + 1; j < in_.length; j++) {
        const a = in_[i]!;
        const b = in_[j]!;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        const gap = BODY_RADIUS * 2 - d;
        if (gap <= 0) continue;
        const [nx, nz] = d > 1e-6 ? [dx / d, dz / d] : [1, 0];
        a.x -= (nx * gap) / 2;
        a.z -= (nz * gap) / 2;
        b.x += (nx * gap) / 2;
        b.z += (nz * gap) / 2;
      }
    }
    for (const b of in_) keepIn(b, this.backLimit, this.wall);
  }

  private moveBalls(dt: number) {
    const start = this.time - dt;
    for (const ball of this.balls) {
      if (ball.holder !== null) continue;
      if (ball.stuck !== null) {
        if (this.time >= ball.stuckUntil - 1e-6) this.hit(ball);
        continue;
      }
      for (let k = 1; k <= SUBSTEPS; k++) {
        const t = start + (dt * k) / SUBSTEPS;
        const next = advance(ball.seg, t);
        if (next !== ball.seg) {
          ball.seg = next;
          this.kill(ball, null);
        }
        if (ball.seg.mode === 'rest' && !ball.live) break;
        const at = posAt(ball.seg, t);
        if (this.collide(ball, at, t)) break;
      }
      this.sweepIn(ball);
      if (this.active && !ball.live && ball.holder === null && ball.stuck === null) this.grab(ball);
    }
  }

  /** Checks a ball at `at` against everyone on court. True if it hit someone (its flight has changed). */
  private collide(ball: Ball, at: Vec3, t: number): boolean {
    if (!ball.live) return false;
    const v = velAt(ball.seg, t);
    for (const b of this.bodies) {
      if (b.out) continue;
      if (b.id === ball.thrower && t - ball.thrownAt < OWN_BALL_SECONDS) continue;
      const h = heightOf(b);
      // A held ball blocks it.
      if (b.ball !== null && ball.team !== b.team) {
        const hp = this.heldPos(b);
        if (Math.hypot(at[0] - hp[0], at[1] - hp[1], at[2] - hp[2]) <= BALL_RADIUS * 2 + DEFLECT_REACH) {
          this.deflect(ball, b, at, v);
          return true;
        }
      }
      // The body: a capsule up their middle.
      const top = h - HIT_RADIUS;
      const y = Math.max(HIT_RADIUS * 0.5, Math.min(top, at[1]));
      const d = Math.hypot(at[0] - b.x, at[1] - y, at[2] - b.z);
      if (d <= HIT_RADIUS + BALL_RADIUS) {
        this.touch(ball, b, at, v);
        return true;
      }
      if (ball.team !== b.team && d - HIT_RADIUS - BALL_RADIUS <= NEAR_MISS) ball.near.add(b.id);
    }
    return false;
  }

  /** In sudden death the closing walls sweep resting balls in with them. */
  private sweepIn(ball: Ball) {
    if (!this.sudden || ball.holder !== null || ball.live) return;
    const p = posAt(ball.seg, this.time);
    const limit = this.backLimit - 0.3;
    if (Math.abs(p[2]) > limit && ball.seg.mode !== 'air') ball.seg = restAt(p[0], Math.sign(p[2]) * limit, this.time);
  }

  /** Someone walking over a dead ball picks it up. */
  private grab(ball: Ball) {
    const at = posAt(ball.seg, this.time);
    if (at[1] > PICKUP_HEIGHT) return;
    let best: Body | undefined;
    let bestD = PICKUP_RANGE;
    for (const b of this.bodies) {
      if (b.out || b.ball !== null || this.time < b.noGrab) continue;
      const d = Math.hypot(b.x - at[0], b.z - at[2]);
      if (d <= bestD) {
        bestD = d;
        best = b;
      }
    }
    if (best) this.pickUp(best, ball);
  }

  // --- What browsers see ---

  view(playerId: string): State {
    const r2 = round2;
    return {
      phase: this.phase,
      at: this.madeAt,
      time: this.time,
      clock: r2(Math.max(0, this.clock)),
      sudden: this.sudden,
      backLimit: r2(this.backLimit),
      line: this.line,
      rush: this.rush,
      wall: round3(this.wall),
      round: this.round,
      wins: [...this.wins],
      roundsToWin: this.roundsToWin,
      roster: this.roster,
      players: this.bodies.map((b) => ({
        id: b.id, team: b.team, x: r2(b.x), z: r2(b.z), vx: r2(b.vx), vz: r2(b.vz), yaw: r2(b.yaw), act: b.act, actT: b.actT,
        ducking: b.ducking, dodgeDir: b.dodgeDir, dodgeCd: r2(b.dodgeCd), catchCd: r2(b.catchCd), out: b.out, ball: b.ball, owner: b.owner,
      })),
      balls: this.balls.map((b) => ({
        id: b.id, holder: b.holder, seg: b.seg, live: b.live, thrower: b.thrower, team: b.team, fast: b.fast, stuck: b.stuck,
        thrownAt: b.thrownAt,
      })),
      stall: [r2(this.stall[0]), r2(this.stall[1])],
      events: this.events,
      you: this.controlled(playerId)?.id ?? null,
      stats: this.phase === 'done' ? Object.fromEntries(this.stats) : null,
      awards: this.awards,
      roundWinner: this.roundWinner,
      winner: this.winner,
    };
  }
}
