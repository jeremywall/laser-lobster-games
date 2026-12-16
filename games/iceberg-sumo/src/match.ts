import { CENTER, clamp, RADIUS, TICK_MS } from './shared.ts';
import type { State } from './shared.ts';

// Change these to tune how the game feels. Times are in seconds, distances in sea units.
/** Win this many rounds to win the game... */
const TO_WIN = 3;
/** ...or have the most after this many. */
const MAX_ROUNDS = 5;
const FIRST_READY = 4;
const READY = 3;
const ROUND_OVER = 3;
const DONE = 6;
/** A round this long ends with nobody winning it. */
const MAX_ROUND = 90;
/** Playing alone is practice: one round this long. */
const SOLO_ROUND = 45;

/** The iceberg's radius at the start and at its smallest. */
export const BERG_START = 40;
export const BERG_MIN = 12;
/** It starts shrinking this long into a round, by this much a second. */
const SHRINK_AFTER = 6;
const SHRINK_SPEED = 0.55;

/** How hard you push yourself along, and how fast that slows down. Low drag is what makes it slippery. */
const ACCEL = 40;
const DRAG = 1.6;
/** While charging you can only shuffle. */
const CHARGING_ACCEL = 0.35;
/** Seconds to fill a shove. */
export const CHARGE_TIME = 1;
/** How fast a shove sends you, with the lightest tap and when full. */
const SHOVE_MIN = 22;
const SHOVE_MAX = 58;
/** How long a shove counts as a shove, and the wait before charging again. */
const SHOVE_LASTS = 0.35;
const SHOVE_COOLDOWN = 0.5;
/** Bumps keep this much of their speed. */
const BOUNCE = 0.9;
/** Someone charging plants their feet: this many times harder to move. */
const BRACED = 2;
/** Bumps faster than this get a thud. */
const LOUD_BUMP = 10;
/** Stop a lobster whose player went quiet. Browsers repeat themselves more often than this. */
const INPUT_TIMEOUT = 1.5;

const DT = TICK_MS / 1000;

export interface Lobster {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  dir: [number, number];
  heardAt: number;
  alive: boolean;
  score: number;
  /** When they started charging, or null. */
  chargeFrom: number | null;
  shoveUntil: number;
  canChargeAt: number;
}

export class Match {
  readonly rounds: number;
  readonly toWin: number;
  finished = false;
  round = 0;
  phase: State['phase'] = 'ready';
  players: Lobster[];
  berg = BERG_START;
  roundWinner: string | null = null;
  bumps = 0;
  /** When this tick was due, in ms since the game began. Set by the server; tests leave it at 0. */
  madeAt = 0;
  now = 0;
  private phaseEnds = 0;
  private roundStart = 0;
  private solo: boolean;

  constructor(playerIds: string[]) {
    this.solo = playerIds.length === 1;
    this.rounds = this.solo ? 1 : MAX_ROUNDS;
    this.toWin = this.solo ? 1 : TO_WIN;
    this.players = playerIds.map((id) => ({
      id, x: CENTER, y: CENTER, vx: 0, vy: 0, angle: 0, dir: [0, 0], heardAt: 0,
      alive: true, score: 0, chargeFrom: null, shoveUntil: 0, canChargeAt: 0,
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
    if (length > 0.01) p.angle = Math.atan2(y, x);
  }

  /** Start filling a shove. */
  charge(id: string): void {
    const p = this.find(id);
    if (!p || !p.alive || this.phase !== 'sumo' || p.chargeFrom !== null || this.now < p.canChargeAt) return;
    p.chargeFrom = this.now;
  }

  /** Let go: lunge the way you face, harder the longer you charged. */
  shove(id: string): void {
    const p = this.find(id);
    if (!p || p.chargeFrom === null) return;
    const power = SHOVE_MIN + (SHOVE_MAX - SHOVE_MIN) * this.chargeOf(p);
    p.chargeFrom = null;
    if (!p.alive || this.phase !== 'sumo') return;
    p.vx += Math.cos(p.angle) * power;
    p.vy += Math.sin(p.angle) * power;
    p.shoveUntil = this.now + SHOVE_LASTS;
    p.canChargeAt = this.now + SHOVE_COOLDOWN;
  }

  leave(id: string): void {
    this.players = this.players.filter((p) => p.id !== id);
  }

  chargeOf(p: Lobster): number {
    return p.chargeFrom === null ? -1 : clamp((this.now - p.chargeFrom) / CHARGE_TIME, 0, 1);
  }

  // --- One step of time ---

  tick(): void {
    this.now += DT;
    if (this.phase === 'sumo') {
      this.shrink();
      this.slide();
      this.bump();
      this.fall();
      this.checkRoundOver();
    } else if (this.now >= this.phaseEnds) {
      this.nextPhase();
    }
  }

  private nextPhase(): void {
    if (this.phase === 'ready') {
      this.phase = 'sumo';
      this.roundStart = this.now;
    } else if (this.phase === 'done') {
      this.finished = true;
    } else if (
      this.round >= this.rounds
      || this.players.some((p) => p.score >= this.toWin)
      || (!this.solo && this.players.length < 2)
    ) {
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
    this.berg = BERG_START;
    this.roundWinner = null;
    const count = this.players.length;
    this.players.forEach((p, i) => {
      // Everyone starts round a ring, facing the middle. The ring turns each round.
      const angle = ((i + this.round * 0.5) / count) * Math.PI * 2 - Math.PI / 2;
      const ring = count === 1 ? 0 : BERG_START * 0.55;
      p.x = CENTER + Math.cos(angle) * ring;
      p.y = CENTER + Math.sin(angle) * ring;
      p.angle = count === 1 ? -Math.PI / 2 : angle + Math.PI;
      p.vx = 0;
      p.vy = 0;
      p.alive = true;
      p.chargeFrom = null;
      p.shoveUntil = 0;
      p.canChargeAt = 0;
    });
  }

  private shrink(): void {
    const melting = this.now - this.roundStart - SHRINK_AFTER;
    this.berg = Math.max(BERG_MIN, BERG_START - Math.max(0, melting) * SHRINK_SPEED);
  }

  private slide(): void {
    const fade = Math.exp(-DRAG * DT);
    for (const p of this.players) {
      if (!p.alive) continue;
      if (this.now - p.heardAt > INPUT_TIMEOUT) p.dir = [0, 0];
      const push = ACCEL * (p.chargeFrom === null ? 1 : CHARGING_ACCEL);
      p.vx = (p.vx + p.dir[0] * push * DT) * fade;
      p.vy = (p.vy + p.dir[1] * push * DT) * fade;
      p.x += p.vx * DT;
      p.y += p.vy * DT;
    }
  }

  /** Lobsters bounce off each other like pucks. Charging ones are heavier. */
  private bump(): void {
    const alive = this.players.filter((p) => p.alive);
    for (let i = 0; i < alive.length; i++) {
      for (let j = i + 1; j < alive.length; j++) {
        const a = alive[i]!;
        const b = alive[j]!;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let distance = Math.hypot(dx, dy);
        if (distance >= RADIUS * 2) continue;
        if (distance < 0.01) {
          // Exactly on top of each other: push apart the way the first one faces.
          dx = Math.cos(a.angle);
          dy = Math.sin(a.angle);
          distance = 1;
        }
        const nx = dx / distance;
        const ny = dy / distance;
        const massA = a.chargeFrom === null ? 1 : BRACED;
        const massB = b.chargeFrom === null ? 1 : BRACED;
        // Move them apart, the lighter one further.
        const overlap = RADIUS * 2 - distance;
        const share = massB / (massA + massB);
        a.x -= nx * overlap * share;
        a.y -= ny * overlap * share;
        b.x += nx * overlap * (1 - share);
        b.y += ny * overlap * (1 - share);
        const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (closing <= 0) continue;
        const impulse = ((1 + BOUNCE) * closing) / (1 / massA + 1 / massB);
        a.vx -= (impulse / massA) * nx;
        a.vy -= (impulse / massA) * ny;
        b.vx += (impulse / massB) * nx;
        b.vy += (impulse / massB) * ny;
        if (closing > LOUD_BUMP) this.bumps++;
      }
    }
  }

  /** Anyone whose middle is past the edge of the ice falls in. */
  private fall(): void {
    for (const p of this.players) {
      if (!p.alive || Math.hypot(p.x - CENTER, p.y - CENTER) <= this.berg) continue;
      p.alive = false;
      p.chargeFrom = null;
      p.vx = 0;
      p.vy = 0;
    }
  }

  // --- Scoring ---

  private checkRoundOver(): void {
    const alive = this.players.filter((p) => p.alive);
    const elapsed = this.now - this.roundStart;
    const timeUp = elapsed >= (this.solo ? SOLO_ROUND : MAX_ROUND);
    if (alive.length > (this.solo ? 0 : 1) && !timeUp) return;
    // Last one standing wins. Everyone falling at once, or time running out, wins nobody anything.
    const winner = alive.length === 1 && (!timeUp || this.solo) ? alive[0]! : null;
    if (winner) winner.score++;
    this.roundWinner = winner?.id ?? null;
    for (const p of this.players) p.chargeFrom = null;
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
      clock: short(this.phase === 'sumo'
        ? this.now - this.roundStart
        : Math.max(0, this.phaseEnds - this.now)),
      round: this.round,
      rounds: this.rounds,
      toWin: this.toWin,
      berg: short(this.berg),
      players: this.players.map((p) => ({
        id: p.id,
        x: short(p.x),
        y: short(p.y),
        angle: short(p.angle),
        alive: p.alive,
        score: p.score,
        charge: short(this.chargeOf(p)),
        shoving: p.alive && this.now < p.shoveUntil,
      })),
      roundWinner: this.roundWinner,
      bumps: this.bumps,
    };
  }

  find(id: string): Lobster | undefined {
    return this.players.find((p) => p.id === id);
  }
}
