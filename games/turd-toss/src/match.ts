import {
  APE_RADIUS, ARENA, BACK_FACTOR, clamp, HEARTS, MAX_HEARTS, POOP_RADIUS, POOP_RANGE, POOP_SPEED,
  speedOf, STORM_START, TICK_MS, TURN_SPEED, walk,
} from './shared.ts';
import type { ApeView, Pickup, Poop, Power, State } from './shared.ts';

// Change these to tune how the game feels. Times are in seconds.
const ROUNDS = 3;
const FIRST_READY = 5;
const READY = 3;
const ROUND_OVER = 3;
const DONE = 6;
/** A round this long ends with everyone left sharing the glory. The storm ends it sooner. */
const MAX_ROUND = 150;
/** The wait for a fresh poop after a throw. */
export const RELOAD = 1.3;
/** A throw bends toward a friend this close to where you're aiming, in radians. */
const AIM_ASSIST = 0.22;
/** Triple Toss throws these angles apart, in radians. */
const FAN = 0.26;
/** After a splat you're safe this long, or this long after a coconut breaks. */
const SAFE_AFTER_HIT = 1;
const SAFE_AFTER_COCONUT = 0.6;
/** Calm circle: full size until STORM_START, then shrinks to STORM_MIN over STORM_SHRINK. */
const STORM_SHRINK = 60;
const STORM_MIN = 7;
/** Outside the calm circle you lose a heart this often, and get a head start of the same. */
const STORM_HURT = 2;
const PICKUP_EVERY = 6;
const MAX_PICKUPS = 3;
const PICKUP_LASTS = 15;
const PICKUP_REACH = APE_RADIUS + 1.4;
const POWER_LASTS: Record<Power, number> = { shield: Infinity, fast: 6, triple: 8, heal: 0 };
/** Stop an ape whose player went quiet. Browsers repeat themselves more often than this. */
const INPUT_TIMEOUT = 1.5;
/** A shot hits anyone this close to its line, but the arc is only for show. */
const HIT_REACH = APE_RADIUS + POOP_RADIUS;

const DT = TICK_MS / 1000;

interface Ape {
  id: string;
  x: number;
  z: number;
  angle: number;
  turn: number;
  walk: number;
  heardAt: number;
  alive: boolean;
  outAt: number;
  hearts: number;
  score: number;
  /** Power to the time it runs out. */
  powers: Map<Power, number>;
  reloadAt: number;
  safeUntil: number;
  stormAt: number;
}

export class Match {
  readonly rounds = ROUNDS;
  finished = false;
  round = 0;
  phase: State['phase'] = 'ready';
  apes: Ape[];
  poops: (Poop & { left: number })[] = [];
  pickups: (Pickup & { until: number })[] = [];
  private random: () => number;
  private now = 0;
  /** When this tick was due, in ms since the game began. Set by the server; tests leave it at 0. */
  madeAt = 0;
  private phaseEnds = 0;
  private roundStart = 0;
  private nextPickup = 0;
  private nextId = 1;

  constructor(playerIds: string[], random: () => number = Math.random) {
    this.random = random;
    this.apes = playerIds.map((id) => ({
      id, x: 0, z: 0, angle: 0, turn: 0, walk: 0, heardAt: 0, alive: true, outAt: 0,
      hearts: HEARTS, score: 0, powers: new Map(), reloadAt: 0, safeUntil: 0, stormAt: 0,
    }));
    this.startRound(FIRST_READY);
  }

  // --- What players do ---

  steer(id: string, turn: number, forward: number): void {
    const a = this.find(id);
    if (!a) return;
    a.turn = clamp(turn, -1, 1);
    a.walk = clamp(forward, -1, 1);
    a.heardAt = this.now;
  }

  /** Turn on the spot. Only bots need this: people turn with `steer`. */
  aim(id: string, angle: number): void {
    const a = this.find(id);
    if (a) a.angle = angle;
  }

  throw(id: string): void {
    const a = this.find(id);
    if (!a || !a.alive || this.phase !== 'play' || this.now < a.reloadAt) return;
    a.reloadAt = this.now + RELOAD;
    const angle = this.assisted(a);
    const angles = a.powers.has('triple') ? [angle - FAN, angle, angle + FAN] : [angle];
    for (const at of angles) {
      this.poops.push({
        id: this.nextId++, x: a.x + Math.cos(at) * APE_RADIUS, z: a.z + Math.sin(at) * APE_RADIUS,
        angle: at, by: id, age: 0, left: POOP_RANGE,
      });
    }
  }

  leave(id: string): void {
    this.apes = this.apes.filter((a) => a.id !== id);
  }

  /** Where a throw goes: bent toward whoever you're nearly aiming at. */
  private assisted(a: Ape): number {
    let best = a.angle;
    let bestOff = AIM_ASSIST;
    for (const other of this.apes) {
      if (other === a || !other.alive) continue;
      const dx = other.x - a.x;
      const dz = other.z - a.z;
      if (Math.hypot(dx, dz) > POOP_RANGE) continue;
      const to = Math.atan2(dz, dx);
      const off = Math.abs(Math.atan2(Math.sin(to - a.angle), Math.cos(to - a.angle)));
      if (off < bestOff) {
        bestOff = off;
        best = to;
      }
    }
    return best;
  }

  // --- One step of time ---

  tick(): void {
    this.now += DT;
    if (this.phase === 'ready' || this.phase === 'play') this.moveEveryone();
    if (this.phase === 'play') {
      this.expire();
      this.spawn();
      this.collect();
      this.movePoops();
      this.storm();
      this.checkRoundOver();
    } else if (this.now >= this.phaseEnds) {
      this.nextPhase();
    }
  }

  private nextPhase(): void {
    if (this.phase === 'ready') {
      this.phase = 'play';
      this.roundStart = this.now;
      this.nextPickup = this.now + 3;
      for (const a of this.apes) a.stormAt = this.now + STORM_HURT;
    } else if (this.phase === 'done') {
      this.finished = true;
    } else if (this.round >= this.rounds || this.apes.length < 2) {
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
    this.poops = [];
    this.pickups = [];
    this.apes.forEach((a, i) => {
      const around = (i / this.apes.length) * Math.PI * 2;
      a.x = Math.cos(around) * ARENA * 0.7;
      a.z = Math.sin(around) * ARENA * 0.7;
      a.angle = around + Math.PI;
      a.turn = a.walk = 0;
      a.alive = true;
      a.outAt = 0;
      a.hearts = HEARTS;
      a.powers = new Map();
      a.reloadAt = 0;
      a.safeUntil = 0;
    });
  }

  /** Seconds into the round. */
  private get elapsed(): number {
    return this.phase === 'play' ? this.now - this.roundStart : 0;
  }

  get safeRadius(): number {
    const t = clamp((this.elapsed - STORM_START) / STORM_SHRINK, 0, 1);
    return ARENA + (STORM_MIN - ARENA) * t;
  }

  private moveEveryone(): void {
    for (const a of this.apes) {
      if (!a.alive) continue;
      if (this.now - a.heardAt > INPUT_TIMEOUT) a.turn = a.walk = 0;
      a.angle += a.turn * TURN_SPEED * DT;
      if (a.walk !== 0) {
        const speed = speedOf([...a.powers.keys()]) * (a.walk > 0 ? a.walk : a.walk * BACK_FACTOR);
        walk(a, a.angle, speed, DT);
      }
    }
    // Nobody can stand inside someone else.
    for (let i = 0; i < this.apes.length; i++) {
      for (let j = i + 1; j < this.apes.length; j++) {
        const a = this.apes[i]!;
        const b = this.apes[j]!;
        if (!a.alive || !b.alive) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const gap = Math.hypot(dx, dz);
        if (gap >= APE_RADIUS * 2) continue;
        const push = (APE_RADIUS * 2 - gap) / 2;
        const [nx, nz] = gap > 0.001 ? [dx / gap, dz / gap] : [1, 0];
        walk(a, Math.atan2(-nz, -nx), push / DT, DT);
        walk(b, Math.atan2(nz, nx), push / DT, DT);
      }
    }
  }

  private expire(): void {
    for (const a of this.apes) {
      for (const [power, until] of a.powers) if (until <= this.now) a.powers.delete(power);
    }
    this.pickups = this.pickups.filter((p) => p.until > this.now);
  }

  private spawn(): void {
    if (this.now < this.nextPickup || this.pickups.length >= MAX_PICKUPS) return;
    this.nextPickup = this.now + PICKUP_EVERY;
    const kinds = Object.keys(POWER_LASTS) as Power[];
    const power = kinds[Math.floor(this.random() * kinds.length)]!;
    const radius = Math.sqrt(this.random()) * this.safeRadius * 0.8;
    const around = this.random() * Math.PI * 2;
    this.pickups.push({
      id: this.nextId++, power, x: Math.cos(around) * radius, z: Math.sin(around) * radius,
      until: this.now + PICKUP_LASTS,
    });
  }

  private collect(): void {
    for (const item of [...this.pickups]) {
      const taker = this.apes.find((a) => a.alive && Math.hypot(a.x - item.x, a.z - item.z) < PICKUP_REACH
        && !(item.power === 'heal' && a.hearts >= MAX_HEARTS));
      if (!taker) continue;
      this.pickups = this.pickups.filter((p) => p !== item);
      if (item.power === 'heal') taker.hearts++;
      else taker.powers.set(item.power, this.now + POWER_LASTS[item.power]);
    }
  }

  private movePoops(): void {
    const kept: typeof this.poops = [];
    for (const poop of this.poops) {
      const step = POOP_SPEED * DT;
      // Look along the step, so a fast poop can't skip through someone.
      let hit: Ape | undefined;
      for (let s = 0.25; s <= 1 && !hit; s += 0.25) {
        const x = poop.x + Math.cos(poop.angle) * step * s;
        const z = poop.z + Math.sin(poop.angle) * step * s;
        hit = this.apes.find((a) => a.alive && a.id !== poop.by && Math.hypot(a.x - x, a.z - z) < HIT_REACH);
      }
      poop.x += Math.cos(poop.angle) * step;
      poop.z += Math.sin(poop.angle) * step;
      poop.age += DT;
      poop.left -= step;
      if (hit) this.splat(hit);
      else if (poop.left > 0 && Math.hypot(poop.x, poop.z) < ARENA + 6) kept.push(poop);
    }
    this.poops = kept;
  }

  private splat(a: Ape): void {
    // A poop that lands on someone who is safe just splats on the floor.
    if (this.now < a.safeUntil) return;
    if (a.powers.has('shield')) {
      a.powers.delete('shield');
      a.safeUntil = this.now + SAFE_AFTER_COCONUT;
      return;
    }
    a.safeUntil = this.now + SAFE_AFTER_HIT;
    this.hurt(a);
  }

  private hurt(a: Ape): void {
    a.hearts--;
    if (a.hearts <= 0) {
      a.alive = false;
      a.outAt = this.now;
      a.turn = a.walk = 0;
    }
  }

  private storm(): void {
    const radius = this.safeRadius;
    for (const a of this.apes) {
      if (!a.alive) continue;
      if (Math.hypot(a.x, a.z) <= radius) {
        a.stormAt = this.now + STORM_HURT;
      } else if (this.now >= a.stormAt) {
        a.stormAt = this.now + STORM_HURT;
        this.hurt(a);
      }
    }
  }

  private checkRoundOver(): void {
    const left = this.apes.filter((a) => a.alive).length;
    if (left > 1 && this.elapsed < MAX_ROUND) return;
    // You score a point for every ape that was out before you. Surviving beats everyone out.
    for (const a of this.apes) {
      const before = (b: Ape) => !b.alive && (a.alive || b.outAt < a.outAt);
      a.score += this.apes.filter((b) => b !== a && before(b)).length;
    }
    this.phase = 'roundOver';
    this.phaseEnds = this.now + ROUND_OVER;
  }

  private find(id: string): Ape | undefined {
    return this.apes.find((a) => a.id === id);
  }

  winnerIds(): string[] {
    const best = Math.max(0, ...this.apes.map((a) => a.score));
    return best === 0 ? [] : this.apes.filter((a) => a.score === best).map((a) => a.id);
  }

  // --- What everyone sees ---

  view(): State {
    const short = (n: number) => Math.round(n * 100) / 100;
    const powers = (a: Ape) => [...a.powers.keys()];
    return {
      phase: this.phase,
      at: Math.round(this.madeAt),
      clock: short(this.phase === 'play' ? this.elapsed : Math.max(0, this.phaseEnds - this.now)),
      round: this.round,
      rounds: this.rounds,
      safeRadius: short(this.safeRadius),
      storm: short(clamp(this.elapsed / STORM_START, 0, 1)),
      apes: this.apes.map((a): ApeView => ({
        id: a.id, x: short(a.x), z: short(a.z), angle: short(a.angle), alive: a.alive,
        hearts: a.hearts, score: a.score, powers: powers(a),
        reload: short(Math.max(0, a.reloadAt - this.now)),
        safe: short(Math.max(0, a.safeUntil - this.now)),
      })),
      poops: this.poops.map((p) => ({
        id: p.id, x: short(p.x), z: short(p.z), angle: short(p.angle), by: p.by, age: short(p.age),
      })),
      pickups: this.pickups.map((p) => ({ id: p.id, power: p.power, x: short(p.x), z: short(p.z) })),
    };
  }
}
