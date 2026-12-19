import type { Player } from '@lobster/game-sdk';
import { speedFor, stepMove, turnToward } from './physics.ts';
import type { Mover } from './physics.ts';
import { makeChance, timing } from './shot.ts';
import {
  BALL_RADIUS, beyondArc, CENTRE, distToHoop, DONE_SECONDS, flightAt, HALF_LENGTH, HALF_WIDTH, HOOP, inBounds,
  LINEUP_Z, LOBSTER_RADIUS, MAX_HOLD, OVERTIME_LINEUP_SECONDS, OVERTIME_SECONDS, PLAY_SECONDS, READY_SECONDS,
  RIM_RADIUS, RIM_Y, SHOT_CLOCK, TICK_S, TOP_OF_KEY,
} from './shared.ts';
import type {
  Act, Award, BallView, EventKind, Flight, GameEvent, LobsterView, RosterEntry, State, Stats, Team,
} from './shared.ts';
import { makeTeams } from './teams.ts';

/** How long each move takes, in seconds. */
export const ACT_SECONDS: Record<Exclude<Act, 'none' | 'windup'>, number> = {
  shoot: 0.4, dunk: 0.6, pass: 0.3, steal: 0.3, spin: 0.5, jump: 0.7,
};
/** How high a jump goes at the top, and a dunk. */
export const JUMP_HEIGHT = 1.0;
export const DUNK_HEIGHT = 1.6;
/** A shot pressed this close to the hoop, while moving toward it at DUNK_SPEED or more, is a dunk. */
export const DUNK_RANGE = 2.6;
export const DUNK_SPEED = 1.2;

/** Three makes in a row sets you on fire, for this long or until the other team scores. */
export const FIRE_MAKES = 3;
export const FIRE_SECONDS = 20;

/** A steal swipe reaches this far, and works this often (more often on someone winding up a shot). */
export const STEAL_RANGE = 1.4;
export const STEAL_CHANCE = 0.25;
export const STEAL_WINDUP_CHANCE = 0.5;
export const STEAL_COOLDOWN = 0.9;
export const SPIN_COOLDOWN = 1.6;
export const JUMP_COOLDOWN = 0.2;
/** A pass flying by within this of a defender (low enough to reach) is picked off. */
export const INTERCEPT_REACH = 0.55;
/** ...but only once it's this far from the passer, so a defender in your face can't just take it. */
export const INTERCEPT_CLEAR = 1.4;
/** A shot can be blocked for this long after it's let go (a dunk, all the way), by a defender this close in the air. */
export const BLOCK_WINDOW = 0.3;
export const BLOCK_REACH = 1.0;
/** How high a defender's feet must be off the floor to block, and how far their claws reach above them. */
export const BLOCK_HEIGHT = 0.45;
export const CLAW_REACH = 2.3;
/** Lobsters pick up a loose ball this close, if it's low enough to reach. */
export const PICKUP_RANGE = 0.8;
/** After a score, the ball is dead this long, then waits at the top of the key. */
export const INBOUND_DELAY = 1.3;
/** A ball waiting for a team is handed to its nearest lobster after this long. */
export const RESERVE_GIVE = 3;
/** A pass and its catch within this long of a made shot is an assist. */
export const ASSIST_SECONDS = 5;
/** After losing the ball, a lobster can't grab it back for this long. */
export const FUMBLE_SECONDS = 0.5;

export interface MatchOptions {
  teamSize: number;
  playSeconds?: number;
  /** A test option: who is on fire the whole game, to check how it looks. */
  onFire?: string | null;
  /** A test option: every shot goes in, or none. */
  shots?: 'normal' | 'make' | 'miss';
}

interface Lobster extends LobsterView, Mover {
  team: Team;
  move: [number, number];
  sprintHeld: boolean;
  stealCd: number;
  spinCd: number;
  jumpCd: number;
  /** Can't pick up the ball until this match time. */
  noGrab: number;
  /** Makes in a row. */
  streak: number;
  /** Who passed it to them and when, for assists. */
  passFrom: string | null;
  passAt: number;
  /** Where a dunk takes off from and lands at. */
  dunkFrom: [number, number];
  dunkTo: [number, number];
}

interface Shot {
  by: string;
  team: Team;
  points: number;
  make: boolean;
  dunk: boolean;
  quality: number;
  perfect: boolean;
  assist: string | null;
}

const blankStats = (): Stats => ({ points: 0, assists: 0, steals: 0, blocks: 0, bestDunk: -1 });
const round2 = (n: number) => Math.round(n * 100) / 100;

export class Match {
  phase: State['phase'] = 'ready';
  /** When the state was due (see State.at); the server sets it before each tick. */
  madeAt = 0;
  time = 0;
  clock = READY_SECONDS;
  /** The game clock has run out, waiting on a shot already in the air. */
  expired = false;
  /** Overtime ran out still tied: next basket wins. */
  sudden = false;
  lineup = false;
  private lineupLeft = 0;
  shotClock = SHOT_CLOCK;
  offense: Team = 0;
  cleared = false;
  score: [number, number] = [0, 0];
  readonly roster: RosterEntry[];
  readonly lobsters: Lobster[];
  ball: BallView = { holder: null, flight: null, x: CENTRE.x, z: CENTRE.z, restAt: 0, reserved: null };
  /** Nobody can pick it up: it's just gone in, or we're lining up. */
  dead = true;
  /** Who touched it last, for out of bounds. */
  lastTouch: Team | null = null;
  /** The defender who knocked it loose, credited with a steal if their team gets it. */
  private knockedBy: string | null = null;
  private shot: Shot | null = null;
  /** Who threw the pass in the air, for the assist. */
  private passer: string | null = null;
  private inbound: { team: Team; at: number } | null = null;
  private reservedAt = 0;
  events: GameEvent[] = [];
  private eventCount = 0;
  readonly stats = new Map<string, Stats>();
  awards: Award[] = [];
  winner: Team | null = null;
  finished = false;
  readonly playSeconds: number;
  private shots: 'normal' | 'make' | 'miss';
  private keepOnFire: string | null;
  private random: () => number;

  constructor(players: readonly Player[], options: MatchOptions, random: () => number = Math.random) {
    this.random = random;
    this.playSeconds = options.playSeconds ?? PLAY_SECONDS;
    this.shots = options.shots ?? 'normal';
    this.keepOnFire = options.onFire ?? null;
    this.roster = makeTeams(players, options.teamSize);
    this.lobsters = this.roster.map((r) => ({
      id: r.id, team: r.team, x: 0, z: 0, y: 0, vx: 0, vz: 0, yaw: 0, act: 'none', actT: 0, dunk: false,
      fire: r.id === options.onFire ? FIRE_SECONDS : 0, sprint: 1, sprintRest: 0, owner: r.bot ? null : r.id,
      move: [0, 0], sprintHeld: false, stealCd: 0, spinCd: 0, jumpCd: 0, noGrab: 0, streak: 0,
      passFrom: null, passAt: -Infinity, dunkFrom: [0, 0], dunkTo: [0, 0],
    }));
    for (const r of this.roster) this.stats.set(r.id, blankStats());
    this.lineUp();
  }

  // --- Looking things up ---

  lobster(id: string | null | undefined): Lobster | undefined {
    return id ? this.lobsters.find((l) => l.id === id) : undefined;
  }

  /** The lobster this person steers. */
  controlled(playerId: string): Lobster | undefined {
    return this.lobsters.find((l) => l.owner === playerId);
  }

  get holder(): Lobster | undefined {
    return this.lobster(this.ball.holder);
  }

  get active(): boolean {
    return (this.phase === 'play' || this.phase === 'overtime') && !this.lineup;
  }

  /** Where the ball is right now, as [x, y, z]. */
  ballAt(): [number, number, number] {
    const h = this.holder;
    if (h) return [h.x + Math.sin(h.yaw) * 0.45, 1 + h.y, h.z + Math.cos(h.yaw) * 0.45];
    const f = this.ball.flight;
    if (f) return flightAt(f, this.time, this.flightEnd(f));
    return [this.ball.x, BALL_RADIUS, this.ball.z];
  }

  /** Where a flight ends: a pass ends at whoever it's to, wherever they've gone. */
  private flightEnd(f: Flight): [number, number, number] {
    const t = f.target ? this.lobster(f.target) : undefined;
    return t ? [t.x, 1 + t.y, t.z] : f.to;
  }

  private event(kind: EventKind, extra: Partial<Omit<GameEvent, 'n' | 'kind' | 'time'>> = {}) {
    this.events.push({ n: ++this.eventCount, kind, time: round2(this.time), ...extra });
    if (this.events.length > 12) this.events.splice(0, this.events.length - 12);
  }

  // --- What people (and bots) do ---

  /** Where they want to go, in court units: [x, z], each -1 to 1. */
  input(id: string, mx: number, mz: number, sprint: boolean): void {
    const l = this.lobster(id);
    if (!l) return;
    const clamp = (v: number) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
    l.move = [clamp(mx), clamp(mz)];
    l.sprintHeld = sprint;
  }

  /** Shoot (with the ball) or jump (without). */
  primary(id: string): void {
    const l = this.lobster(id);
    if (!l || !this.active || this.expired) return;
    if (this.ball.holder === l.id) {
      if (l.act === 'windup' || l.act === 'dunk' || l.act === 'shoot') return;
      if (!this.cleared) {
        this.event('clear', { who: l.id });
        return;
      }
      const toHoop = [HOOP.x - l.x, HOOP.z - l.z] as const;
      const dist = Math.hypot(...toHoop);
      const closing = dist > 0 ? (l.vx * toHoop[0] + l.vz * toHoop[1]) / dist : 0;
      this.setAct(l, 'windup');
      l.dunk = dist <= DUNK_RANGE && closing >= DUNK_SPEED;
      return;
    }
    if (l.y > 0 || l.act === 'jump' || l.act === 'dunk' || l.jumpCd > 0) return;
    this.setAct(l, 'jump');
    this.event('jump', { who: l.id });
  }

  /** Shoot was let go after `hold` seconds (timed in the browser, or by a bot). */
  release(id: string, hold: number): void {
    const l = this.lobster(id);
    if (!l || l.act !== 'windup' || this.ball.holder !== l.id || !Number.isFinite(hold)) return;
    this.shoot(l, Math.max(0, Math.min(MAX_HOLD, hold)));
  }

  /** Pass (with the ball) or steal (without). */
  secondary(id: string): void {
    const l = this.lobster(id);
    if (!l || !this.active) return;
    if (this.ball.holder === l.id) {
      if (l.act === 'windup' || l.act === 'dunk' || l.act === 'shoot' || this.expired) return;
      const target = this.passTarget(l);
      if (target) this.pass(l, target);
      return;
    }
    if (l.stealCd > 0 || l.act === 'dunk') return;
    this.setAct(l, 'steal');
    l.stealCd = STEAL_COOLDOWN;
    const h = this.holder;
    if (!h || h.team === l.team || h.act === 'spin' || Math.hypot(h.x - l.x, h.z - l.z) > STEAL_RANGE) {
      this.event('swipe', { who: l.id });
      return;
    }
    const chance = h.act === 'windup' ? STEAL_WINDUP_CHANCE : STEAL_CHANCE;
    if (this.random() >= chance) {
      this.event('swipe', { who: l.id });
      return;
    }
    // Knocked loose, away from the swipe.
    const away = Math.atan2(h.x - l.x, h.z - l.z) + (this.random() - 0.5) * 1.2;
    const reach = 1.6 + this.random() * 1.2;
    this.loose([h.x, 1, h.z], [h.x + Math.sin(away) * reach, h.z + Math.cos(away) * reach], 0.5, 0.6);
    this.lastTouch = l.team;
    this.knockedBy = l.id;
    h.noGrab = this.time + FUMBLE_SECONDS;
    if (h.act === 'windup') this.setAct(h, 'none');
    this.event('steal', { who: l.id, team: l.team });
  }

  /** A pass to one teammate in particular (bots pick who). */
  secondaryTo(id: string, targetId: string): void {
    const l = this.lobster(id);
    const t = this.lobster(targetId);
    if (!l || !t || t === l || t.team !== l.team || !this.active || this.expired || this.ball.holder !== l.id) return;
    if (l.act === 'windup' || l.act === 'dunk' || l.act === 'shoot') return;
    this.pass(l, t);
  }

  spin(id: string): void {
    const l = this.lobster(id);
    if (!l || !this.active || this.ball.holder !== l.id || l.spinCd > 0) return;
    if (l.act === 'windup' || l.act === 'dunk' || l.act === 'shoot') return;
    this.setAct(l, 'spin');
    l.spinCd = SPIN_COOLDOWN;
    this.event('spin', { who: l.id });
  }

  /** On defence, a person takes over the bot teammate nearest the ball, and a bot takes their lobster. */
  switchTo(playerId: string): void {
    const me = this.controlled(playerId);
    if (!me || !this.active || me.team === this.offense) return;
    const [bx, , bz] = this.ballAt();
    const next = this.lobsters
      .filter((l) => l.team === me.team && l.owner === null && l !== me)
      .sort((a, b) => Math.hypot(a.x - bx, a.z - bz) - Math.hypot(b.x - bx, b.z - bz))[0];
    if (!next) return;
    next.owner = playerId;
    me.owner = null;
    next.move = me.move;
    next.sprintHeld = me.sprintHeld;
    me.move = [0, 0];
    me.sprintHeld = false;
  }

  /** Someone left: a bot plays their lobster from now on. */
  leave(playerId: string): void {
    for (const l of this.lobsters) {
      if (l.owner === playerId) {
        l.owner = null;
        l.move = [0, 0];
        l.sprintHeld = false;
      }
    }
  }

  // --- The rules ---

  private setAct(l: Lobster, act: Act) {
    l.act = act;
    l.actT = 0;
    if (act !== 'windup') l.dunk = false;
  }

  /** The teammate a pass goes to: the one you're facing, or else the nearest. */
  passTarget(l: Lobster): Lobster | undefined {
    const mates = this.lobsters.filter((m) => m.team === l.team && m !== l);
    let best: Lobster | undefined;
    let bestScore = -Infinity;
    for (const m of mates) {
      const d = Math.hypot(m.x - l.x, m.z - l.z);
      const facing = d > 0 ? (Math.sin(l.yaw) * (m.x - l.x) + Math.cos(l.yaw) * (m.z - l.z)) / d : 1;
      const score = facing > 0.5 ? 10 + facing * 4 - d * 0.1 : -d;
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
    return best;
  }

  pass(from: Lobster, to: Lobster): void {
    const d = Math.hypot(to.x - from.x, to.z - from.z);
    this.ball.holder = null;
    this.ball.flight = {
      kind: 'pass', from: this.handsOf(from), to: [to.x, 1, to.z], start: this.time,
      lasts: round2(0.15 + d / 20), peak: round2(0.25 + d * 0.04), target: to.id,
    };
    this.passer = from.id;
    this.lastTouch = from.team;
    this.setAct(from, 'pass');
    this.event('pass', { who: from.id });
  }

  private handsOf(l: Lobster): [number, number, number] {
    return [round2(l.x + Math.sin(l.yaw) * 0.45), round2(1 + l.y), round2(l.z + Math.cos(l.yaw) * 0.45)];
  }

  private nearestDefender(l: Lobster): number {
    let best = Infinity;
    for (const o of this.lobsters) if (o.team !== l.team) best = Math.min(best, Math.hypot(o.x - l.x, o.z - l.z));
    return best;
  }

  private shoot(l: Lobster, hold: number) {
    const dist = distToHoop(l.x, l.z);
    const dunk = l.dunk;
    const { quality, perfect } = timing(hold, dunk);
    let make = this.random() < makeChance({ hold, distance: dist, defender: this.nearestDefender(l), dunk, onFire: l.fire > 0 });
    if (this.shots === 'make') make = true;
    if (this.shots === 'miss') make = false;
    const assist = l.passFrom && this.time - l.passAt <= ASSIST_SECONDS ? l.passFrom : null;
    this.shot = { by: l.id, team: l.team, points: !dunk && beyondArc(l.x, l.z) ? 3 : 2, make, dunk, quality, perfect, assist };
    this.ball.holder = null;
    this.shotClock = SHOT_CLOCK;
    this.lastTouch = l.team;
    const rim: [number, number, number] = [HOOP.x, RIM_Y + 0.15, HOOP.z];
    let to = rim;
    if (!make) {
      // Off the rim, on the near side, a little to the left or right.
      const back = Math.atan2(l.x - HOOP.x, l.z - HOOP.z) + (this.random() - 0.5) * 1.6;
      to = [round2(HOOP.x + Math.sin(back) * RIM_RADIUS * 1.2), RIM_Y + 0.12, round2(HOOP.z + Math.cos(back) * RIM_RADIUS * 1.2)];
    }
    if (dunk) {
      this.setAct(l, 'dunk');
      const out = Math.atan2(l.x - HOOP.x, l.z - HOOP.z);
      l.dunkFrom = [l.x, l.z];
      l.dunkTo = [HOOP.x + Math.sin(out) * 0.6, HOOP.z + Math.cos(out) * 0.6];
      this.ball.flight = {
        kind: 'shot', from: this.handsOf(l), to, start: this.time + 0.2, lasts: 0.15, peak: 0.1, make, dunk: true,
      };
      // A dunk's ball rises with the lobster first: start the flight from up at the rim.
      this.ball.flight.from = [round2(l.dunkTo[0]), RIM_Y + 0.5, round2(l.dunkTo[1])];
    } else {
      this.setAct(l, 'shoot');
      this.ball.flight = {
        kind: 'shot', from: [round2(l.x + Math.sin(l.yaw) * 0.3), 2.1, round2(l.z + Math.cos(l.yaw) * 0.3)], to,
        start: this.time, lasts: round2(0.55 + dist * 0.06), peak: round2(0.9 + dist * 0.2), make,
      };
    }
  }

  /** The ball flies loose to (x, z) on the floor, for anyone to grab. */
  private loose(from: [number, number, number], to: [number, number], lasts: number, peak: number) {
    this.ball.holder = null;
    this.ball.reserved = null;
    this.ball.flight = {
      kind: 'loose', from: [round2(from[0]), round2(from[1]), round2(from[2])],
      to: [round2(to[0]), BALL_RADIUS, round2(to[1])], start: this.time, lasts, peak,
    };
  }

  /** The ball waits on the floor at (x, z) for `team` to take it. */
  private reserve(team: Team, x: number, z: number) {
    this.ball.holder = null;
    this.ball.flight = null;
    this.ball.x = round2(x);
    this.ball.z = round2(z);
    this.ball.restAt = this.time;
    this.ball.reserved = team;
    this.reservedAt = this.time;
    this.dead = false;
    this.knockedBy = null;
    if (team !== this.offense) this.cleared = false;
    this.offense = team;
    this.shotClock = SHOT_CLOCK;
  }

  private pickUp(l: Lobster) {
    const changed = l.team !== this.offense;
    const knocker = this.lobster(this.knockedBy);
    if (knocker && knocker.team === l.team) this.stats.get(knocker.id)!.steals++;
    this.knockedBy = null;
    this.ball.holder = l.id;
    this.ball.flight = null;
    this.ball.reserved = null;
    this.lastTouch = l.team;
    l.passFrom = null;
    if (changed) {
      this.offense = l.team;
      this.cleared = false;
      this.shotClock = SHOT_CLOCK;
    }
    this.event('catch', { who: l.id });
  }

  private canReach(l: Lobster, x: number, y: number, z: number, range: number) {
    return l.act !== 'dunk' && this.time >= l.noGrab && Math.hypot(l.x - x, l.z - z) <= range && y <= l.y + CLAW_REACH;
  }

  private scored(shot: Shot) {
    const shooter = this.lobster(shot.by)!;
    this.score[shot.team] += shot.points;
    const st = this.stats.get(shot.by)!;
    st.points += shot.points;
    if (shot.dunk) st.bestDunk = Math.max(st.bestDunk, shot.quality);
    if (shot.assist) this.stats.get(shot.assist)!.assists++;
    const kind: EventKind = shot.dunk ? 'dunk' : shot.perfect || shot.quality > 0.6 ? 'swish' : 'make';
    this.event(kind, { who: shot.by, team: shot.team, points: shot.points });
    // Scoring puts out the other team's fire.
    for (const o of this.lobsters) {
      if (o.team !== shot.team && o.fire > 0 && o.id !== this.keepOnFire) {
        o.fire = 0;
        this.event('fireOut', { who: o.id });
      }
    }
    shooter.streak++;
    if (shooter.streak >= FIRE_MAKES && shooter.fire <= 0) {
      shooter.fire = FIRE_SECONDS;
      shooter.streak = 0;
      this.event('fire', { who: shooter.id, team: shooter.team });
    }
    // The ball drops through the net, then the other team takes it at the top of the key.
    this.ball.flight = {
      kind: 'drop', from: [HOOP.x, RIM_Y, HOOP.z], to: [HOOP.x, BALL_RADIUS, HOOP.z + 0.3], start: this.time, lasts: 0.5, peak: 0,
    };
    this.dead = true;
    const other: Team = shot.team === 0 ? 1 : 0;
    this.inbound = { team: other, at: this.time + INBOUND_DELAY };
    if (this.sudden) this.end();
  }

  private missed(shot: Shot, from: [number, number, number]) {
    const shooter = this.lobster(shot.by);
    if (shooter) shooter.streak = 0;
    this.event(shot.dunk ? 'dunkMiss' : 'clank', { who: shot.by, team: shot.team });
    // The rebound comes off toward the court, further for longer shots.
    const side = Math.atan2(from[0] - HOOP.x, from[2] - HOOP.z) + (this.random() - 0.5) * 2.2;
    const far = 1.5 + this.random() * (shot.points === 3 ? 3.5 : 2.5);
    let x = HOOP.x + Math.sin(side) * far;
    let z = HOOP.z + Math.cos(side) * far;
    x = Math.max(-HALF_WIDTH + 0.6, Math.min(HALF_WIDTH - 0.6, x));
    z = Math.max(0.6, Math.min(HALF_LENGTH - 1, z));
    this.loose(from, [x, z], 0.8, 1.1);
  }

  private blocked(shot: Shot, by: Lobster, at: [number, number, number]) {
    const shooter = this.lobster(shot.by);
    if (shooter) shooter.streak = 0;
    this.stats.get(by.id)!.blocks++;
    const away = Math.atan2(at[0] - by.x, at[2] - by.z) + (this.random() - 0.5) * 1.4;
    const far = 2.5 + this.random() * 2;
    this.loose(at, [at[0] + Math.sin(away) * far, at[2] + Math.cos(away) * far], 0.8, 1.2);
    this.lastTouch = by.team;
    this.knockedBy = by.id;
    this.shot = null;
    this.event('block', { who: by.id, team: by.team });
  }

  private outOfBounds() {
    const team: Team = this.lastTouch === null ? this.offense : this.lastTouch === 0 ? 1 : 0;
    const x = Math.max(-HALF_WIDTH + 0.6, Math.min(HALF_WIDTH - 0.6, this.ball.x));
    const z = Math.max(0.6, Math.min(HALF_LENGTH - 0.6, this.ball.z));
    this.event('out', { team });
    this.reserve(team, x, z);
  }

  // --- Phases ---

  /** Teams face each other across the middle of half court. */
  private lineUp() {
    for (const team of [0, 1] as const) {
      const mine = this.lobsters.filter((l) => l.team === team);
      mine.forEach((l, i) => {
        const side = team === 0 ? -1 : 1;
        l.x = side * (1.2 + i * 1.5);
        l.z = LINEUP_Z;
        l.yaw = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        l.vx = l.vz = l.y = 0;
        this.setAct(l, 'none');
      });
    }
    this.ball = { holder: null, flight: null, x: CENTRE.x, z: CENTRE.z, restAt: this.time, reserved: null };
    this.dead = true;
    this.inbound = null;
    this.shot = null;
  }

  private tipOff() {
    this.dead = false;
    this.lastTouch = null;
    this.shotClock = SHOT_CLOCK;
    this.loose([CENTRE.x, 1.2, CENTRE.z], [CENTRE.x, CENTRE.z], 1.3, 3.2);
    this.event('tipoff');
  }

  /** Regulation or overtime ran out. */
  private timeUp() {
    if (this.score[0] !== this.score[1]) {
      this.end();
    } else if (this.phase === 'play') {
      this.phase = 'overtime';
      this.clock = OVERTIME_SECONDS;
      this.expired = false;
      this.lineup = true;
      this.lineupLeft = OVERTIME_LINEUP_SECONDS;
      this.lineUp();
      this.event('overtime');
    } else {
      this.sudden = true;
      this.expired = false;
      this.clock = -1;
    }
  }

  private end() {
    this.phase = 'done';
    this.clock = DONE_SECONDS;
    this.winner = this.score[0] > this.score[1] ? 0 : 1;
    this.awards = this.makeAwards();
    for (const l of this.lobsters) {
      l.move = [0, 0];
      l.vx = l.vz = 0;
      if (l.act === 'windup') this.setAct(l, 'none');
    }
  }

  makeAwards(): Award[] {
    const awards: Award[] = [];
    const best = (pick: (s: Stats) => number, min: number) => {
      let who: string | null = null;
      let top = min;
      for (const r of this.roster) {
        const v = pick(this.stats.get(r.id)!);
        if (v > top) {
          top = v;
          who = r.id;
        }
      }
      return who ? { who, value: top } : null;
    };
    const scorer = best((s) => s.points, 0);
    if (scorer) awards.push({ title: 'Top scorer', who: scorer.who, detail: `${scorer.value} points` });
    const assists = best((s) => s.assists, 0);
    if (assists) awards.push({ title: 'Most assists', who: assists.who, detail: `${assists.value} assist${assists.value === 1 ? '' : 's'}` });
    const steals = best((s) => s.steals, 0);
    if (steals) awards.push({ title: 'Most steals', who: steals.who, detail: `${steals.value} steal${steals.value === 1 ? '' : 's'}` });
    const dunk = best((s) => s.bestDunk, -0.5);
    if (dunk) awards.push({ title: 'Best dunk', who: dunk.who, detail: dunk.value > 0.9 ? 'perfect timing' : `${Math.round(dunk.value * 100)}% timing` });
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
    this.time = round2(this.time + dt);
    if (this.phase === 'ready') {
      this.clock -= dt;
      if (this.clock <= 1e-6) {
        this.phase = 'play';
        this.clock = this.playSeconds;
        this.tipOff();
      }
      return;
    }
    if (this.phase === 'done') {
      this.clock -= dt;
      for (const l of this.lobsters) this.moveLobster(l, dt);
      this.moveBall(dt);
      if (this.clock <= 1e-6) this.finished = true;
      return;
    }
    if (this.lineup) {
      this.lineupLeft -= dt;
      if (this.lineupLeft <= 1e-6) {
        this.lineup = false;
        this.tipOff();
      }
      return;
    }
    for (const l of this.lobsters) this.moveLobster(l, dt);
    this.separate();
    this.moveBall(dt);
    // A basket in sudden death ends it.
    if ((this.phase as State['phase']) === 'done') return;

    // The shot clock runs while the offense has the ball (or is passing it).
    if (!this.expired && (this.ball.holder || this.ball.flight?.kind === 'pass')) {
      this.shotClock -= dt;
      if (this.shotClock <= 0) {
        this.event('shotClock', { team: this.offense });
        const h = this.holder;
        if (h?.act === 'windup') this.setAct(h, 'none');
        this.reserve(this.offense === 0 ? 1 : 0, TOP_OF_KEY.x, TOP_OF_KEY.z);
      }
    }
    if (!this.sudden) {
      this.clock = Math.max(0, this.clock - dt);
      if (this.clock <= 0 && !this.expired) {
        this.expired = true;
        this.event('buzzer');
        const h = this.holder;
        if (h?.act === 'windup') this.setAct(h, 'none');
      }
      // A shot already in the air when the buzzer goes still counts.
      const kind = this.ball.flight?.kind;
      if (this.expired && kind !== 'shot' && kind !== 'drop') this.timeUp();
    }
  }

  private moveLobster(l: Lobster, dt: number) {
    l.stealCd = Math.max(0, l.stealCd - dt);
    l.spinCd = Math.max(0, l.spinCd - dt);
    l.jumpCd = Math.max(0, l.jumpCd - dt);
    if (l.id === this.keepOnFire) {
      l.fire = FIRE_SECONDS;
    } else if (l.fire > 0) {
      l.fire = Math.max(0, l.fire - dt);
      if (l.fire === 0) this.event('fireOut', { who: l.id });
    }
    l.actT = round2(l.actT + dt);
    if (l.act === 'windup') {
      // Nobody let go (a lost message?): it goes up by itself, late.
      if (l.actT > MAX_HOLD + 0.6) this.shoot(l, MAX_HOLD);
      else turnToward(l, Math.atan2(HOOP.x - l.x, HOOP.z - l.z), dt);
    } else if (l.act !== 'none' && l.actT >= ACT_SECONDS[l.act]) {
      if (l.act === 'jump') l.jumpCd = JUMP_COOLDOWN;
      this.setAct(l, 'none');
    }
    if (l.act === 'dunk') {
      // Up to the rim and back down beside it.
      const u = Math.min(1, l.actT / ACT_SECONDS.dunk);
      const go = Math.min(1, u * 2);
      l.x = l.dunkFrom[0] + (l.dunkTo[0] - l.dunkFrom[0]) * go;
      l.z = l.dunkFrom[1] + (l.dunkTo[1] - l.dunkFrom[1]) * go;
      l.y = DUNK_HEIGHT * Math.sin(Math.PI * u);
      l.vx = l.vz = 0;
      l.yaw = Math.atan2(HOOP.x - l.x, HOOP.z - l.z);
      return;
    }
    l.y = l.act === 'jump' ? JUMP_HEIGHT * 4 * (l.actT / ACT_SECONDS.jump) * (1 - l.actT / ACT_SECONDS.jump) : 0;
    const frozen = this.phase === 'done' || this.lineup || this.phase === 'ready';
    const holding = this.ball.holder === l.id;
    stepMove(l, frozen ? [0, 0] : l.move, l.sprintHeld && !frozen, speedFor(holding, l.act), dt);
  }

  /** Lobsters shove each other apart rather than stand inside one another. */
  private separate() {
    const ls = this.lobsters;
    for (let i = 0; i < ls.length; i++) {
      for (let j = i + 1; j < ls.length; j++) {
        const a = ls[i]!;
        const b = ls[j]!;
        if (a.act === 'dunk' || b.act === 'dunk') continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        const gap = LOBSTER_RADIUS * 2 - d;
        if (gap <= 0) continue;
        const [nx, nz] = d > 1e-6 ? [dx / d, dz / d] : [1, 0];
        a.x -= (nx * gap) / 2;
        a.z -= (nz * gap) / 2;
        b.x += (nx * gap) / 2;
        b.z += (nz * gap) / 2;
      }
    }
  }

  private moveBall(_dt: number) {
    const ball = this.ball;
    const h = this.holder;
    if (h) {
      if (h.team === this.offense && beyondArc(h.x, h.z)) this.cleared = true;
      return;
    }
    if (this.inbound && this.time >= this.inbound.at) {
      const { team } = this.inbound;
      this.inbound = null;
      this.reserve(team, TOP_OF_KEY.x, TOP_OF_KEY.z);
      return;
    }
    const f = ball.flight;
    if (f) {
      if (this.time < f.start) return;
      const at = flightAt(f, this.time, this.flightEnd(f));
      const done = this.time >= f.start + f.lasts - 1e-6;
      if (f.kind === 'pass') {
        const target = this.lobster(f.target);
        // Only out in the lane: not right at the passer's claws, nor the catcher's.
        const u = (this.time - f.start) / f.lasts;
        const clear = Math.hypot(at[0] - f.from[0], at[2] - f.from[2]) > INTERCEPT_CLEAR;
        for (const o of this.lobsters) {
          if (!target || o.team === target.team || u < 0.15 || u > 0.85 || !clear) continue;
          if (this.canReach(o, at[0], at[1], at[2], INTERCEPT_REACH)) {
            this.knockedBy = o.id;
            this.pickUp(o);
            this.event('steal', { who: o.id, team: o.team });
            return;
          }
        }
        if (done && target) {
          this.pickUp(target);
          target.passFrom = this.passer;
          target.passAt = this.time;
        }
        return;
      }
      if (f.kind === 'shot' && this.shot) {
        const blockable = f.dunk || this.time - f.start <= BLOCK_WINDOW;
        if (blockable) {
          for (const o of this.lobsters) {
            if (o.team === this.shot.team || o.y < BLOCK_HEIGHT) continue;
            if (Math.hypot(o.x - at[0], o.z - at[2]) <= BLOCK_REACH && at[1] <= o.y + CLAW_REACH) {
              this.blocked(this.shot, o, at);
              return;
            }
          }
        }
        if (done) {
          const shot = this.shot;
          this.shot = null;
          if (shot.make) this.scored(shot);
          else this.missed(shot, f.to);
        }
        return;
      }
      if (f.kind === 'loose') {
        // Grab it on the way down, once it's low enough.
        if (!this.dead && this.time - f.start >= f.lasts * 0.45) {
          const grabber = this.nearestCanReach(at, PICKUP_RANGE + 0.2);
          if (grabber) {
            this.pickUp(grabber);
            return;
          }
        }
        if (done) {
          ball.flight = null;
          ball.x = f.to[0];
          ball.z = f.to[2];
          ball.restAt = this.time;
          if (!inBounds(ball.x, ball.z)) this.outOfBounds();
        }
        return;
      }
      if (f.kind === 'drop' && done) {
        ball.flight = null;
        ball.x = f.to[0];
        ball.z = f.to[2];
        ball.restAt = this.time;
      }
      return;
    }
    if (this.dead) return;
    // On the floor.
    const at: [number, number, number] = [ball.x, BALL_RADIUS, ball.z];
    const grabber = this.nearestCanReach(at, PICKUP_RANGE, ball.reserved);
    if (grabber) {
      this.pickUp(grabber);
      return;
    }
    if (ball.reserved !== null && this.time - this.reservedAt >= RESERVE_GIVE) {
      const team = ball.reserved;
      const nearest = this.lobsters
        .filter((l) => l.team === team && l.act !== 'dunk')
        .sort((a, b) => Math.hypot(a.x - ball.x, a.z - ball.z) - Math.hypot(b.x - ball.x, b.z - ball.z))[0];
      if (nearest) this.pickUp(nearest);
    }
  }

  private nearestCanReach(at: [number, number, number], range: number, team: Team | null = null): Lobster | undefined {
    let best: Lobster | undefined;
    let bestD = Infinity;
    for (const l of this.lobsters) {
      if (team !== null && l.team !== team) continue;
      if (!this.canReach(l, at[0], at[1], at[2], range)) continue;
      const d = Math.hypot(l.x - at[0], l.z - at[2]);
      if (d < bestD) {
        bestD = d;
        best = l;
      }
    }
    return best;
  }

  // --- What browsers see ---

  view(playerId: string): State {
    const r2 = round2;
    return {
      phase: this.phase,
      at: this.madeAt,
      time: this.time,
      clock: this.sudden ? -1 : r2(Math.max(0, this.clock)),
      lineup: this.lineup,
      shotClock: r2(Math.max(0, this.shotClock)),
      offense: this.offense,
      cleared: this.cleared,
      score: [...this.score],
      roster: this.roster,
      lobsters: this.lobsters.map((l) => ({
        id: l.id, x: r2(l.x), z: r2(l.z), y: r2(l.y), vx: r2(l.vx), vz: r2(l.vz), yaw: r2(l.yaw),
        act: l.act, actT: l.actT, dunk: l.dunk, fire: r2(l.fire), sprint: r2(l.sprint), owner: l.owner,
      })),
      ball: { ...this.ball },
      events: this.events,
      you: this.controlled(playerId)?.id ?? null,
      stats: this.phase === 'done' ? Object.fromEntries(this.stats) : null,
      awards: this.awards,
      winner: this.winner,
    };
  }
}
