import {
  clamp, FIRE_COOLDOWN, HEIGHT, LASER_WIDTH, move, POWERS, radiusOf, speedOf, SWEEP_GAP,
  SWEEP_SPEED, TICK_MS, WIDTH,
} from './shared.ts';
import type { Laser, Pickup, Power, State } from './shared.ts';

// Change these to tune how the game feels. Times are in seconds.
const ROUNDS = 3;
const FIRST_READY = 5;
const READY = 3;
const ROUND_OVER = 3;
const DONE = 6;
/** A round this long ends with everyone left sharing the glory. */
const MAX_ROUND = 90;
/** How long lines warn you: at the start, and once it's as hard as it gets. */
const LONGEST_WARNING = 1.7;
const SHORTEST_WARNING = 0.75;
const GHOST_WARNING = 1.5;
const LINE_ON = 0.45;
const SWEEP_WARNING = 1.6;
const FIRST_SWEEP = 10;
/** Seconds between lasers at the start, and once it's as hard as it gets. */
const SLOWEST = 2.2;
const FASTEST = 0.4;
const HARDEST_AT = 45;
const PICKUP_EVERY = 4;
const MAX_PICKUPS = 3;
const PICKUP_LASTS = 12;
const POWER_LASTS: Record<Power, number> = { shield: Infinity, turbo: 6, claw: 8, tiny: 8 };
/** How long you're safe after a shield breaks. */
const SAFE_AFTER_SHIELD = 1;
const KNOCK_SPEED = 95;
/** Too soon to be knocked again. */
const isKnocked = (p: Lobster) => Math.hypot(...p.knock) > KNOCK_SPEED / 3;
/** Touching the edge of a laser doesn't count, so close calls feel fair. */
const FORGIVENESS = 0.8;
/** Stop a lobster whose player went quiet. Browsers repeat themselves more often than this. */
const INPUT_TIMEOUT = 1.5;

const DT = TICK_MS / 1000;

interface Lobster {
  id: string;
  x: number;
  y: number;
  angle: number;
  dir: [number, number];
  heardAt: number;
  knock: [number, number];
  alive: boolean;
  outAt: number;
  score: number;
  /** Power to the time it runs out. */
  powers: Map<Power, number>;
  safeUntil: number;
  fireAt: number;
}

export class Match {
  readonly rounds: number;
  finished = false;
  round = 0;
  phase: State['phase'] = 'ready';
  players: Lobster[];
  lasers: Laser[] = [];
  pickups: (Pickup & { until: number })[] = [];
  private random: () => number;
  private now = 0;
  /** When this tick was due, in ms since the round began. Set by the server; tests leave it at 0. */
  madeAt = 0;
  private phaseEnds = 0;
  private roundStart = 0;
  private nextLaser = 0;
  private nextPickup = 0;
  private nextId = 1;
  private solo: boolean;

  constructor(playerIds: string[], random: () => number = Math.random) {
    this.random = random;
    this.solo = playerIds.length === 1;
    this.rounds = this.solo ? 1 : ROUNDS;
    this.players = playerIds.map((id) => ({
      id, x: 0, y: 0, angle: 0, dir: [0, 0], heardAt: 0, knock: [0, 0],
      alive: true, outAt: 0, score: 0, powers: new Map(), safeUntil: 0, fireAt: 0,
    }));
    this.startRound(FIRST_READY);
  }

  // --- What players do ---

  steer(id: string, x: number, y: number): void {
    const p = this.find(id);
    if (!p) return;
    const length = Math.hypot(x, y);
    p.dir = length > 1 ? [x / length, y / length] : [x, y];
    p.heardAt = this.now;
  }

  /** Turn on the spot. Only bots need this: people aim by swimming. */
  aim(id: string, angle: number): void {
    const p = this.find(id);
    if (p) p.angle = angle;
  }

  fire(id: string): void {
    const p = this.find(id);
    if (!p || p.alive || this.phase !== 'dodge' || this.now < p.fireAt) return;
    p.fireAt = this.now + FIRE_COOLDOWN;
    this.addLine(p.x, p.y, p.angle, GHOST_WARNING, id);
  }

  leave(id: string): void {
    this.players = this.players.filter((p) => p.id !== id);
  }

  // --- One step of time ---

  tick(): void {
    this.now += DT;
    if (this.phase === 'ready' || this.phase === 'dodge') this.moveEveryone();
    if (this.phase === 'dodge') {
      this.moveLasers();
      this.spawn();
      this.collect();
      this.bump();
      this.zap();
      this.checkRoundOver();
    } else if (this.now >= this.phaseEnds) {
      this.nextPhase();
    }
  }

  private nextPhase(): void {
    if (this.phase === 'ready') {
      this.phase = 'dodge';
      this.roundStart = this.now;
      this.nextLaser = this.now + 0.5;
      this.nextPickup = this.now + 2.5;
    } else if (this.phase === 'done') {
      this.finished = true;
    } else if (this.round >= this.rounds || (!this.solo && this.players.length < 2)) {
      this.phase = 'done';
      this.phaseEnds = this.now + DONE;
    } else {
      this.startRound(READY);
    }
  }

  private startRound(ready: number): void {
    this.round++;
    this.phase = 'ready';
    this.phaseEnds = this.now + ready;
    this.lasers = [];
    this.pickups = [];
    this.players.forEach((p, i) => {
      const angle = (i / this.players.length) * Math.PI * 2 - Math.PI / 2;
      p.x = WIDTH / 2 + Math.cos(angle) * 33;
      p.y = HEIGHT / 2 + Math.sin(angle) * 26;
      p.angle = angle;
      p.knock = [0, 0];
      p.alive = true;
      // Everyone gets one free mistake, so nobody is out in the first few seconds.
      p.powers = new Map([['shield', Infinity]]);
      p.safeUntil = 0;
      p.fireAt = 0;
    });
  }

  private moveEveryone(): void {
    for (const p of this.players) {
      for (const [power, until] of p.powers) if (until <= this.now) p.powers.delete(power);
      if (this.now - p.heardAt > INPUT_TIMEOUT) p.dir = [0, 0];
      const [dx, dy] = p.dir;
      if (dx || dy) p.angle = Math.atan2(dy, dx);
      const powers = [...p.powers.keys()];
      const speed = speedOf(powers);
      move(p, dx * speed + p.knock[0], dy * speed + p.knock[1], DT, radiusOf(powers));
      const fade = Math.exp(-5 * DT);
      p.knock = [p.knock[0] * fade, p.knock[1] * fade];
    }
  }

  // --- Lasers ---

  private addLine(x: number, y: number, angle: number, left: number, by: string | null): void {
    this.lasers.push({ id: this.nextId++, kind: 'line', warning: true, left, x, y, angle, by });
  }

  private addSweep(): void {
    const axis = this.random() < 0.5 ? 'x' : 'y';
    const dir = this.random() < 0.5 ? 1 : -1;
    const along = axis === 'x' ? HEIGHT : WIDTH;
    this.lasers.push({
      id: this.nextId++,
      kind: 'sweep',
      warning: true,
      left: SWEEP_WARNING,
      axis,
      dir,
      at: dir === 1 ? 0 : axis === 'x' ? WIDTH : HEIGHT,
      gap: SWEEP_GAP + 2 + this.random() * (along - 2 * SWEEP_GAP - 4),
    });
  }

  private spawn(): void {
    const elapsed = this.now - this.roundStart;
    const hardness = clamp(elapsed / HARDEST_AT, 0, 1);
    if (this.now >= this.nextLaser) {
      this.nextLaser = this.now + SLOWEST + (FASTEST - SLOWEST) * hardness;
      const sweeping = this.lasers.some((l) => l.kind === 'sweep');
      if (elapsed > FIRST_SWEEP && !sweeping && this.random() < 0.3) {
        this.addSweep();
      } else {
        // Half of them aim at somebody, so standing still never works for long.
        const alive = this.players.filter((p) => p.alive);
        const target = this.random() < 0.5 ? alive[Math.floor(this.random() * alive.length)] : undefined;
        this.addLine(
          target?.x ?? this.random() * WIDTH,
          target?.y ?? this.random() * HEIGHT,
          this.random() * Math.PI,
          LONGEST_WARNING + (SHORTEST_WARNING - LONGEST_WARNING) * hardness,
          null,
        );
      }
    }
    this.pickups = this.pickups.filter((p) => p.until > this.now);
    if (this.now >= this.nextPickup) {
      this.nextPickup = this.now + PICKUP_EVERY;
      if (this.pickups.length < MAX_PICKUPS) {
        const powers = Object.keys(POWERS) as Power[];
        this.pickups.push({
          id: this.nextId++,
          power: powers[Math.floor(this.random() * powers.length)]!,
          x: 10 + this.random() * (WIDTH - 20),
          y: 10 + this.random() * (HEIGHT - 20),
          until: this.now + PICKUP_LASTS,
        });
      }
    }
  }

  private moveLasers(): void {
    this.lasers = this.lasers.filter((laser) => {
      laser.left -= DT;
      if (laser.kind === 'sweep' && !laser.warning) laser.at += laser.dir * SWEEP_SPEED * DT;
      if (laser.left > 0) return true;
      if (!laser.warning) return false;
      laser.warning = false;
      laser.left = laser.kind === 'line'
        ? LINE_ON
        : (laser.axis === 'x' ? WIDTH : HEIGHT) / SWEEP_SPEED;
      return true;
    });
  }

  private hits(laser: Laser, p: Lobster): boolean {
    if (laser.warning) return false;
    const radius = radiusOf([...p.powers.keys()]);
    const reach = radius + LASER_WIDTH / 2 - FORGIVENESS;
    if (laser.kind === 'line') {
      const { x, y, angle } = laser;
      return Math.abs((p.x - x) * Math.sin(angle) - (p.y - y) * Math.cos(angle)) < reach;
    }
    const [across, along] = laser.axis === 'x' ? [p.x, p.y] : [p.y, p.x];
    return Math.abs(across - laser.at) < reach
      && Math.abs(along - laser.gap) > SWEEP_GAP - radius + FORGIVENESS;
  }

  private zap(): void {
    for (const p of this.players) {
      if (!p.alive || this.now < p.safeUntil) continue;
      if (!this.lasers.some((laser) => this.hits(laser, p))) continue;
      if (p.powers.delete('shield')) {
        p.safeUntil = this.now + SAFE_AFTER_SHIELD;
        continue;
      }
      p.alive = false;
      p.outAt = this.now;
      p.powers.clear();
      p.fireAt = this.now + 1;
    }
  }

  // --- Power-ups ---

  private collect(): void {
    this.pickups = this.pickups.filter((item) => {
      const finder = this.players.find(
        (p) => p.alive && Math.hypot(p.x - item.x, p.y - item.y) < radiusOf([...p.powers.keys()]) + 4,
      );
      finder?.powers.set(item.power, this.now + POWER_LASTS[item.power]);
      return !finder;
    });
  }

  private bump(): void {
    for (const a of this.players) {
      if (!a.alive || !a.powers.has('claw')) continue;
      for (const b of this.players) {
        if (a === b || !b.alive || isKnocked(b)) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distance = Math.hypot(dx, dy);
        const reach = radiusOf([...a.powers.keys()]) + radiusOf([...b.powers.keys()]) + 2;
        if (distance >= reach) continue;
        // Exactly on top of each other? Knock them the way the claw points.
        const [ux, uy] = distance > 0.01
          ? [dx / distance, dy / distance]
          : [Math.cos(a.angle), Math.sin(a.angle)];
        b.knock = [ux * KNOCK_SPEED, uy * KNOCK_SPEED];
      }
    }
  }

  // --- Scoring ---

  private checkRoundOver(): void {
    const alive = this.players.filter((p) => p.alive);
    const timeUp = this.now - this.roundStart >= MAX_ROUND;
    if (alive.length > (this.solo ? 0 : 1) && !timeUp) return;
    const lasted = (p: Lobster) => (p.alive ? Infinity : p.outAt);
    for (const p of this.players) {
      p.score += this.solo
        ? Math.floor(Math.min(lasted(p), this.now) - this.roundStart)
        : this.players.filter((other) => lasted(other) < lasted(p)).length;
    }
    this.lasers = [];
    this.pickups = [];
    this.phase = 'roundOver';
    this.phaseEnds = this.now + ROUND_OVER;
  }

  winnerIds(): string[] {
    const best = Math.max(0, ...this.players.map((p) => p.score));
    return best === 0 ? [] : this.players.filter((p) => p.score === best).map((p) => p.id);
  }

  // --- What everyone sees ---

  view(): State {
    const short = (n: number) => Math.round(n * 100) / 100;
    return {
      phase: this.phase,
      at: Math.round(this.madeAt),
      clock: short(this.phase === 'dodge'
        ? this.now - this.roundStart
        : Math.max(0, this.phaseEnds - this.now)),
      round: this.round,
      rounds: this.rounds,
      players: this.players.map((p) => ({
        id: p.id,
        x: short(p.x),
        y: short(p.y),
        angle: short(p.angle),
        alive: p.alive,
        score: p.score,
        powers: [...p.powers.keys()],
        knocked: isKnocked(p),
        fireIn: short(Math.max(0, p.fireAt - this.now)),
      })),
      lasers: this.lasers.map((laser) => ({
        ...laser,
        left: short(laser.left),
        ...(laser.kind === 'sweep'
          ? { at: short(laser.at), gap: short(laser.gap) }
          : { x: short(laser.x), y: short(laser.y), angle: short(laser.angle) }),
      })),
      pickups: this.pickups.map(({ id, power, x, y }) => ({ id, power, x: short(x), y: short(y) })),
    };
  }

  private find(id: string): Lobster | undefined {
    return this.players.find((p) => p.id === id);
  }
}
