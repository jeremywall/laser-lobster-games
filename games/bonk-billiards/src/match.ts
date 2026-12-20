import {
  BALL_RADIUS, MAGNET_SECONDS, newBall, onFelt, pockets, speedOf, step, STEP, SUDDEN_SCALE, TABLE_H, TABLE_W,
} from './physics.ts';
import type { Ball, Pocket } from './physics.ts';
import {
  clamp, COOLDOWN, CREDIT_SECONDS, DONE_SECONDS, dirOf, GHOST_SECONDS, HOLD_SHOT_MOST, MAX_SPEED, PLAY_SECONDS,
  POWER_KINDS, READY_MARGIN, READY_SECONDS, READY_SPEED_MARGIN, RESPAWN_SECONDS, SHOOT_SPEED, SHORT_PLAY_SECONDS,
  SUDDEN_SECONDS, TICK_MS, TRICK_CUSHIONS,
} from './shared.ts';
import type { Awards, EventKind, GameEvent, Phase, PowerKind, PowerView, State } from './shared.ts';

// Change these to tune the game. Times are in seconds.
/** The balls start in a ring this wide round the middle of the table. */
export const RACK_RADIUS = 2.4;
/** A power-up appears this often, while there are fewer than `MOST_POWERS` on the felt. */
export const POWER_EVERY = 10;
export const MOST_POWERS = 2;
/** The first power-up appears this long into play. */
export const FIRST_POWER = 6;
/** Rolling this near a power-up (middle to middle) picks it up. */
export const POWER_REACH = 0.8;
/** Respawns keep at least this far from other balls (middle to middle), where they can. */
export const RESPAWN_CLEAR = 1.6;
/** A hit this hard or more, in units a second, is a clack (for sounds and chalk dust). */
export const CLACK_SPEED = 0.4;
/** Events are kept this long, so every browser hears them. */
const EVENT_KEEP = 1.5;

const DT = TICK_MS / 1000;
const round = (n: number) => Math.round(n * 100) / 100;

/** The beta's test options, read from `ctx.testOptions`. */
export interface TestPicks {
  /** Seconds of play. */
  length: number;
  /** No power-ups at all. */
  noPowers: boolean;
  /** Every power-up is this one. */
  power: PowerKind | null;
  /** Sudden Pockets from the start. */
  sudden: boolean;
}

export const NORMAL: TestPicks = { length: PLAY_SECONDS, noPowers: false, power: null, sudden: false };

export function testPicks(options: Readonly<Record<string, string>>): TestPicks {
  const power = options.power as PowerKind;
  return {
    length: options.length === 'short' ? SHORT_PLAY_SECONDS : PLAY_SECONDS,
    noPowers: options.power === 'off',
    power: POWER_KINDS.includes(power) ? power : null,
    sudden: options.sudden === 'on',
  };
}

export interface Shooter {
  id: string;
  ball: Ball;
  points: number;
  knockIns: number;
  pocketed: number;
  ownGoals: number;
  trickShots: number;
  /** When they may shoot next, in match seconds. */
  readyAt: number;
  shots: number;
  shotAt: number;
  held: PowerKind | null;
  active: PowerKind | null;
  /** Who's responsible for this ball's last hit, and when: credit for knocking it in. */
  by: { id: string; at: number } | null;
  /** Cushions this ball's chain has gone off since that hit, for trick shots. */
  cushions: number;
  /** When it was pocketed, while it's down. */
  downAt: number | null;
  ghostUntil: number;
  aim: number;
  charging: boolean;
  seen: number;
  /** A shot that came just before the ball was ready, taken the moment it is (see `nearlyReady`). */
  waiting: { yaw: number; power: number; at: number } | null;
}

export class Match {
  phase: Phase = 'ready';
  shooters: Shooter[];
  /** Match seconds since the round began. */
  now = 0;
  /** When this tick was due, in ms since the round began. Set by the server; tests leave it at 0. */
  madeAt = 0;
  finished = false;
  sudden = false;
  powers: PowerView[] = [];
  events: (GameEvent & { at: number })[] = [];
  awards: Awards | null = null;
  readonly playEnds: number;
  private phaseEnds = READY_SECONDS;
  private nextPower = READY_SECONDS + FIRST_POWER;
  private powerCount = 0;
  private nextEvent = 1;
  private random: () => number;
  private picks: TestPicks;

  constructor(ids: string[], random: () => number = Math.random, picks: TestPicks = NORMAL) {
    this.random = random;
    this.picks = picks;
    this.playEnds = READY_SECONDS + picks.length;
    this.sudden = picks.sudden;
    this.shooters = ids.map((id, i) => {
      // A loose ring round the middle, each a little off the perfect spot.
      const a = (i / Math.max(1, ids.length)) * Math.PI * 2 + (random() - 0.5) * 0.2;
      const r = ids.length === 1 ? 0 : RACK_RADIUS + (random() - 0.5) * 0.3;
      return {
        id, ball: newBall(Math.cos(a) * r, Math.sin(a) * r), points: 0, knockIns: 0, pocketed: 0, ownGoals: 0,
        trickShots: 0, readyAt: READY_SECONDS, shots: 0, shotAt: -99, held: null, active: null, by: null, cushions: 0,
        downAt: null, ghostUntil: 0, aim: Math.atan2(-Math.sin(a), -Math.cos(a)), charging: false, seen: 0,
        waiting: null,
      };
    });
  }

  get scale(): number {
    return this.sudden ? SUDDEN_SCALE : 1;
  }

  find(id: string): Shooter | undefined {
    return this.shooters.find((s) => s.id === id);
  }

  /** Whether they may shoot now: in play, on the table, the cooldown over and nearly stopped. */
  canShoot(s: Shooter): boolean {
    return this.phase === 'play' && s.ball.live && this.now >= s.readyAt - 1e-9 && speedOf(s.ball) < SHOOT_SPEED;
  }

  /**
   * Nearly able to shoot: in play, on the table, the cooldown within `READY_MARGIN` of over and
   * slower than `READY_SPEED_MARGIN` × `SHOOT_SPEED`. A shot arriving then is held, not dropped.
   */
  nearlyReady(s: Shooter): boolean {
    return this.phase === 'play' && s.ball.live && this.now >= s.readyAt - READY_MARGIN - 1e-9
      && speedOf(s.ball) < SHOOT_SPEED * READY_SPEED_MARGIN;
  }

  /**
   * A shot along `yaw`, with `power` from 0 to 1. Taken now if the ball's ready; held and taken
   * the moment it is if it's nearly ready (`nearlyReady`); else refused, and the player told (a
   * `missed` event). True if it was taken or is being held.
   */
  shoot(id: string, yaw: number, power: number, n = 0): boolean {
    const s = this.find(id);
    if (!s || !Number.isFinite(yaw) || !Number.isFinite(power)) return false;
    s.seen = Math.max(s.seen, n);
    s.charging = false;
    if (clamp(power, 0, 1) * MAX_SPEED < 0.3) return false;
    if (this.canShoot(s)) {
      s.waiting = null;
      this.fire(s, yaw, power);
      return true;
    }
    if (this.nearlyReady(s)) {
      s.waiting = { yaw, power, at: this.now };
      return true;
    }
    if (this.phase === 'play' && s.ball.live) this.emit('missed', s.id, s.ball.x, s.ball.z);
    return false;
  }

  /** Takes a held shot once the ball's ready; drops it if it's waited too long or can't happen. */
  private takeWaiting(s: Shooter): void {
    const w = s.waiting;
    if (!w) return;
    if (this.canShoot(s)) {
      s.waiting = null;
      this.fire(s, w.yaw, w.power);
    } else if (this.phase !== 'play' || !s.ball.live || this.now - w.at > HOLD_SHOT_MOST + 1e-9) {
      s.waiting = null;
      if (this.phase === 'play' && s.ball.live) this.emit('missed', s.id, s.ball.x, s.ball.z);
    }
  }

  private fire(s: Shooter, yaw: number, power: number): void {
    const speed = clamp(power, 0, 1) * MAX_SPEED;
    const b = s.ball;
    const [dx, dz] = dirOf(yaw);
    b.vx = dx * speed;
    b.vz = dz * speed;
    s.aim = Math.atan2(dz, dx);
    s.readyAt = this.now + COOLDOWN;
    s.shots++;
    s.shotAt = this.now;
    s.by = { id: s.id, at: this.now };
    s.cushions = 0;
    s.active = s.held;
    s.held = null;
    b.heavy = s.active === 'heavy';
    b.bouncy = s.active === 'bouncy';
    b.magnet = s.active === 'magnet';
    this.emit('shot', s.id, b.x, b.z, { hard: round(speed) });
  }

  /** Where someone's aiming, so others can see their guide. */
  setAim(id: string, aim: number, charging: boolean, n = 0): void {
    const s = this.find(id);
    if (!s || !Number.isFinite(aim)) return;
    s.seen = Math.max(s.seen, n);
    s.aim = Math.atan2(Math.sin(aim), Math.cos(aim));
    s.charging = charging && this.phase === 'play' && s.ball.live;
  }

  leave(id: string): void {
    this.shooters = this.shooters.filter((s) => s.id !== id);
  }

  winnerIds(): string[] {
    return winnersOf(this.shooters);
  }

  private emit(kind: EventKind, who: string, x: number, z: number, more: Partial<GameEvent> = {}): void {
    this.events.push({ n: this.nextEvent++, kind, who, x: round(x), z: round(z), at: this.now, ...more });
  }

  /** The credit on a ball now: who last hit it within `CREDIT_SECONDS`, or null. */
  creditOf(s: Shooter): string | null {
    return s.by && this.now - s.by.at <= CREDIT_SECONDS + 1e-9 ? s.by.id : null;
  }

  // --- Every tick ---

  tick(): void {
    this.now += DT;
    this.events = this.events.filter((e) => this.now - e.at < EVENT_KEEP);
    if (this.phase === 'play') this.play();
    if (this.now < this.phaseEnds - 1e-6) return;
    if (this.phase === 'ready') {
      this.phase = 'play';
      this.phaseEnds = this.playEnds;
      this.emit('break', '', 0, 0);
    } else if (this.phase === 'play') {
      this.phase = 'done';
      this.phaseEnds = this.now + DONE_SECONDS;
      this.awards = awardsFor(this.shooters);
      for (const s of this.shooters) {
        s.charging = false;
        s.waiting = null;
      }
    } else {
      this.finished = true;
    }
  }

  private play(): void {
    const steps = Math.round(DT / STEP);
    const start = this.now - DT;
    for (let k = 0; k < steps; k++) {
      // Each step at its own moment, so credit times are exact.
      const at = start + (k + 1) * STEP;
      this.physics(at);
    }
    for (const s of this.shooters) this.afterStep(s);
    // Shots held for a ball that was nearly ready go the moment it is.
    for (const s of this.shooters) this.takeWaiting(s);
    if (!this.sudden && this.now >= this.playEnds - SUDDEN_SECONDS - 1e-6) {
      this.sudden = true;
      this.emit('sudden', '', 0, 0);
    }
    this.spawnPowers();
  }

  private physics(at: number): void {
    const balls = this.shooters.map((s) => s.ball);
    for (const s of this.shooters) {
      s.ball.ghost = at < s.ghostUntil;
      s.ball.magnet = s.active === 'magnet' && at - s.shotAt < MAGNET_SECONDS;
    }
    const saved = this.now;
    this.now = at;
    step(balls, STEP, this.scale, {
      hit: (i, j, hard) => {
        const striker = this.shooters[i]!;
        const struck = this.shooters[j]!;
        // The credit goes down the chain: whoever's responsible for the striker, else its owner.
        const credit = this.creditOf(striker);
        struck.by = { id: credit ?? striker.id, at };
        struck.cushions = credit ? striker.cushions : 0;
        if (hard >= CLACK_SPEED) {
          const x = (striker.ball.x + struck.ball.x) / 2;
          const z = (striker.ball.z + struck.ball.z) / 2;
          this.emit('clack', striker.id, x, z, { other: struck.id, hard: round(hard) });
        }
      },
      cushion: (i, hard) => {
        const s = this.shooters[i]!;
        s.cushions++;
        if (hard >= CLACK_SPEED) this.emit('cushion', s.id, s.ball.x, s.ball.z, { hard: round(hard) });
      },
      rattle: (i, p) => this.emit('rattle', this.shooters[i]!.id, p.x, p.z),
      pocket: (i, p) => this.pocketed(this.shooters[i]!, p),
    });
    this.now = saved;
  }

  /** A ball dropped: −1 for it, and +1 for whoever knocked it in, or an own goal. */
  private pocketed(s: Shooter, p: Pocket): void {
    s.downAt = this.now;
    s.pocketed++;
    s.points--;
    s.active = null;
    s.charging = false;
    s.waiting = null;
    Object.assign(s.ball, { heavy: false, bouncy: false, magnet: false });
    this.emit('pocket', s.id, p.x, p.z);
    const credit = this.creditOf(s);
    const scorer = credit && credit !== s.id ? this.find(credit) : undefined;
    if (scorer) {
      scorer.points++;
      scorer.knockIns++;
      const trick = s.cushions >= TRICK_CUSHIONS;
      if (trick) scorer.trickShots++;
      this.emit('knock', scorer.id, p.x, p.z, { other: s.id, trick });
    } else if (!credit || credit === s.id) {
      s.ownGoals++;
      this.emit('own', s.id, p.x, p.z);
    }
    s.by = null;
  }

  private afterStep(s: Shooter): void {
    const b = s.ball;
    if (!b.live) {
      if (s.downAt !== null && this.now >= s.downAt + RESPAWN_SECONDS - 1e-6) this.respawn(s);
      return;
    }
    // A power-up lasts the shot, until the ball's nearly stopped.
    if (s.active && this.now - s.shotAt > 0.2 && speedOf(b) < SHOOT_SPEED) {
      s.active = null;
      b.heavy = b.bouncy = b.magnet = false;
    }
    if (!s.held && !b.ghost) {
      const i = this.powers.findIndex((p) => Math.hypot(p.x - b.x, p.z - b.z) <= POWER_REACH);
      if (i >= 0) {
        const p = this.powers[i]!;
        this.powers.splice(i, 1);
        s.held = p.kind;
        this.emit('power', s.id, p.x, p.z, { power: p.kind });
      }
    }
  }

  private respawn(s: Shooter): void {
    const spot = this.respawnSpot(s.id);
    Object.assign(s.ball, { x: spot.x, z: spot.z, vx: 0, vz: 0, live: true, ghost: true });
    s.downAt = null;
    s.ghostUntil = this.now + GHOST_SECONDS;
    // It can shoot once it's solid again.
    s.readyAt = Math.max(s.readyAt, this.now + GHOST_SECONDS);
    s.by = null;
    s.cushions = 0;
    s.aim = 0;
    this.emit('respawn', s.id, spot.x, spot.z);
  }

  /**
   * A free spot at the "head string" end of the table (the quarter at -x), as far from other balls
   * and the pockets as it can find, with a little chance in it.
   */
  respawnSpot(except: string): { x: number; z: number } {
    const others = this.shooters.filter((o) => o.id !== except && o.ball.live).map((o) => o.ball);
    let best = { x: -TABLE_W * 0.35, z: 0, score: -Infinity };
    for (let x = -TABLE_W / 2 + 1.2; x <= -TABLE_W / 4 + 1e-9; x += 0.5) {
      for (let z = -TABLE_H / 2 + 1.2; z <= TABLE_H / 2 - 1.2 + 1e-9; z += 0.5) {
        if (pockets(SUDDEN_SCALE).some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 1.2)) continue;
        const near = Math.min(6, ...others.map((o) => Math.hypot(o.x - x, o.z - z)));
        // Far enough is far enough: then nearer the head spot, with a little chance.
        const score = Math.min(near, RESPAWN_CLEAR * 2) - Math.hypot(x + TABLE_W * 0.3, z) * 0.15 + this.random() * 0.4;
        if (score > best.score) best = { x, z, score };
      }
    }
    return { x: best.x, z: best.z };
  }

  private spawnPowers(): void {
    if (this.picks.noPowers || this.now < this.nextPower) return;
    this.nextPower = this.now + POWER_EVERY;
    if (this.powers.length >= MOST_POWERS) return;
    const balls = this.shooters.filter((s) => s.ball.live).map((s) => s.ball);
    for (let tries = 0; tries < 20; tries++) {
      const x = (this.random() - 0.5) * (TABLE_W - 5);
      const z = (this.random() - 0.5) * (TABLE_H - 3);
      if (!onFelt(x, z, 1)) continue;
      if (balls.some((b) => Math.hypot(b.x - x, b.z - z) < BALL_RADIUS * 4)) continue;
      if (this.powers.some((p) => Math.hypot(p.x - x, p.z - z) < 3)) continue;
      const kind = this.picks.power ?? POWER_KINDS[Math.floor(this.random() * POWER_KINDS.length)]!;
      this.powers.push({ n: ++this.powerCount, kind, x: round(x), z: round(z) });
      return;
    }
  }

  view(): State {
    return {
      phase: this.phase,
      at: Math.round(this.madeAt),
      t: Math.round(this.now * 1000) / 1000,
      clock: round(Math.max(0, this.phaseEnds - this.now)),
      sudden: this.sudden,
      balls: this.shooters.map((s) => {
        const b = s.ball;
        return {
          id: s.id,
          x: round(b.x),
          z: round(b.z),
          vx: round(b.vx),
          vz: round(b.vz),
          live: b.live,
          ghost: b.live && this.now < s.ghostUntil,
          readyAt: Math.round(s.readyAt * 1000) / 1000,
          ready: this.canShoot(s),
          down: s.downAt === null ? -1 : round(this.now - s.downAt),
          shots: s.shots,
          shotAt: Math.round(s.shotAt * 1000) / 1000,
          points: s.points,
          knockIns: s.knockIns,
          pocketed: s.pocketed,
          ownGoals: s.ownGoals,
          trickShots: s.trickShots,
          held: s.held,
          active: s.active,
          aim: round(s.aim),
          charging: s.charging,
          seen: s.seen,
        };
      }),
      powers: this.powers,
      events: this.events.map(({ at: _, ...e }) => e),
      awards: this.awards,
      winners: this.phase === 'done' ? this.winnerIds() : [],
    };
  }
}

type Scores = Pick<Shooter, 'id' | 'points' | 'pocketed' | 'knockIns' | 'trickShots' | 'ownGoals'>;

/** Most points wins; a tie goes to whoever was pocketed least; still tied, they share it. */
export function winnersOf(shooters: readonly Scores[]): string[] {
  if (shooters.length === 0) return [];
  const best = Math.max(...shooters.map((s) => s.points));
  const top = shooters.filter((s) => s.points === best);
  const fewest = Math.min(...top.map((s) => s.pocketed));
  return top.filter((s) => s.pocketed === fewest).map((s) => s.id);
}

/** Everyone with the most of something, if anyone has any. */
function most(shooters: readonly Scores[], count: (s: Scores) => number): string[] {
  const best = Math.max(0, ...shooters.map(count));
  return best > 0 ? shooters.filter((s) => count(s) === best).map((s) => s.id) : [];
}

export function awardsFor(shooters: readonly Scores[]): Awards {
  const fewest = shooters.length ? Math.min(...shooters.map((s) => s.pocketed)) : 0;
  return {
    sharpshooter: most(shooters, (s) => s.knockIns),
    survivor: shooters.length > 1 ? shooters.filter((s) => s.pocketed === fewest).map((s) => s.id) : [],
    trickShot: most(shooters, (s) => s.trickShots),
    ownGoal: most(shooters, (s) => s.ownGoals),
  };
}
