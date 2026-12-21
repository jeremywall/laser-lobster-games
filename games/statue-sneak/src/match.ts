import { clamp, guardStart, inBeam, pedestals, pushOut, RADIUS } from './hall.ts';
import { speedOf, stepWalk } from './physics.ts';
import {
  CATCH_POINTS, GRAB_REACH, HOME_REACH, ROUND_SECONDS, SAFE_POINTS, STEAL_POINTS, TICK_MS,
} from './shared.ts';
import type { Ending, Phase, State } from './shared.ts';

// Change these to tune the game. Times are in seconds. The round's length is ROUND_SECONDS in shared.ts.
/** Everyone stands still while the round's guard is announced. */
const READY_SECONDS = 4;
/** The scores between rounds. */
const SCORES_SECONDS = 7;
/** The winner, at the end. */
const OVER_SECONDS = 9;
/** A statue just sent home can't be caught again for this long. */
const SAFE_SECONDS = 1.5;
/** Walking less than this in one tick doesn't count as moving. */
const STILL = 0.02;
/** Keep still if a player's browser goes quiet. */
const INPUT_LASTS = 1.5;

const DT = TICK_MS / 1000;

export interface Person {
  id: string;
  x: number;
  z: number;
  yaw: number;
  /** Which pedestal is theirs, for the whole game. */
  pedestal: number;
  move: [number, number];
  moveUntil: number;
  /** Where the camera looks. Only the guard's matters: it points the flashlight. */
  aim: number;
  /** How far they walked themselves this tick (being pushed doesn't count). */
  walked: number;
  safeUntil: number;
  caught: number;
  seen: number;
}

const round = (n: number) => Math.round(n * 100) / 100;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Match {
  phase: Phase = 'ready';
  players: Person[];
  /** Who guards, in turn. Each player once. */
  order: string[];
  /** Everyone who has had (or is having) their turn as the guard. */
  guarded = new Set<string>();
  guard = '';
  round = 0;
  treasure = { x: 0, z: 0, home: true, carrier: null as string | null };
  scores = new Map<string, number>();
  gained = new Map<string, number>();
  catches = 0;
  ending: Ending | null = null;
  thief: string | null = null;
  winners: string[] = [];
  now = 0;
  /** When this tick was due, in ms since the game began. Set by the server; tests leave it at 0. */
  madeAt = 0;
  finished = false;
  phaseEnds = 0;

  constructor(ids: string[], random: () => number = Math.random) {
    this.players = ids.map((id, i): Person => ({
      id, x: 0, z: 0, yaw: 0, pedestal: i % pedestals.length, move: [0, 0], moveUntil: 0, aim: 0,
      walked: 0, safeUntil: 0, caught: 0, seen: 0,
    }));
    for (const id of ids) this.scores.set(id, 0);
    // A random order, so the first guard isn't always the host.
    this.order = [...ids];
    for (let i = this.order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [this.order[i], this.order[j]] = [this.order[j]!, this.order[i]!];
    }
    this.startRound();
  }

  // --- What players can do ---

  steer(id: string, x: number, z: number, aim: number, n: number): void {
    const p = this.find(id);
    if (!p) return;
    p.seen = n;
    const shrink = Math.max(1, Math.hypot(x, z));
    p.move = [x / shrink, z / shrink];
    p.moveUntil = this.now + INPUT_LASTS;
    if (Number.isFinite(aim)) p.aim = wrap(aim);
  }

  /** Picks up the treasure if it's in reach, or puts it down if you're carrying it. Statues only. */
  grab(id: string): void {
    const p = this.find(id);
    if (!p || this.phase !== 'play' || id === this.guard) return;
    const t = this.treasure;
    if (t.carrier === id) {
      this.drop(p);
      return;
    }
    if (t.carrier !== null || Math.hypot(t.x - p.x, t.z - p.z) > GRAB_REACH) return;
    t.carrier = id;
    t.home = false;
  }

  leave(id: string): void {
    const p = this.find(id);
    if (!p) return;
    if (this.treasure.carrier === id) this.drop(p);
    this.players = this.players.filter((o) => o !== p);
    this.order = this.order.filter((o) => o !== id);
    if (this.phase === 'over') return;
    if (this.players.length < 2) {
      this.endGame();
      return;
    }
    if (id === this.guard && (this.phase === 'ready' || this.phase === 'play')) this.endRound('guardLeft');
  }

  /** How many rounds the game will have: those played so far, and one for each player still to guard. */
  rounds(): number {
    return this.round + this.order.filter((id) => !this.guarded.has(id)).length;
  }

  isGuard(p: Person): boolean {
    return p.id === this.guard;
  }

  find(id: string): Person | undefined {
    return this.players.find((p) => p.id === id);
  }

  // --- Rounds ---

  private startRound(): void {
    const next = this.order.find((id) => !this.guarded.has(id));
    if (next === undefined) {
      this.endGame();
      return;
    }
    this.guarded.add(next);
    this.guard = next;
    this.round++;
    this.phase = 'ready';
    this.phaseEnds = this.now + READY_SECONDS;
    this.treasure = { x: 0, z: 0, home: true, carrier: null };
    this.gained = new Map();
    this.catches = 0;
    this.ending = null;
    this.thief = null;
    for (const p of this.players) {
      Object.assign(p, this.isGuard(p) ? guardStart : pedestals[p.pedestal]);
      p.aim = p.yaw;
      p.move = [0, 0];
      p.safeUntil = 0;
      p.walked = 0;
    }
  }

  private endRound(ending: Ending): void {
    this.ending = ending;
    if (ending === 'safe') this.score(this.guard, SAFE_POINTS);
    this.phase = 'scores';
    this.phaseEnds = this.now + SCORES_SECONDS;
    for (const p of this.players) p.move = [0, 0];
  }

  private endGame(): void {
    this.phase = 'over';
    this.phaseEnds = this.now + OVER_SECONDS;
    this.treasure.carrier = null;
    const best = Math.max(...this.players.map((p) => this.scores.get(p.id) ?? 0));
    this.winners = this.players.filter((p) => (this.scores.get(p.id) ?? 0) === best).map((p) => p.id);
  }

  private score(id: string, points: number): void {
    this.scores.set(id, (this.scores.get(id) ?? 0) + points);
    this.gained.set(id, (this.gained.get(id) ?? 0) + points);
  }

  // --- Every tick ---

  tick(): void {
    this.now += DT;
    if (this.phase === 'play') {
      for (const p of this.players) this.walk(p);
      this.keepApart();
      this.carry();
      this.catchMovers();
      this.checkHome();
    }
    if (this.now < this.phaseEnds - 1e-6) return;
    if (this.phase === 'ready') {
      this.phase = 'play';
      this.phaseEnds = this.now + ROUND_SECONDS;
    } else if (this.phase === 'play') {
      this.endRound('safe');
    } else if (this.phase === 'scores') {
      this.startRound();
    } else {
      this.finished = true;
    }
  }

  private walk(p: Person): void {
    const guard = this.isGuard(p);
    if (guard) p.yaw = p.aim;
    const [dx, dz] = p.moveUntil > this.now ? p.move : [0, 0];
    const { x, z } = p;
    stepWalk(p, dx, dz, DT, speedOf(this.treasure.carrier === p.id), !guard);
    p.walked = Math.hypot(p.x - x, p.z - z);
  }

  /** Stops people standing inside each other. */
  private keepApart(): void {
    for (const p of this.players) {
      for (const other of this.players) {
        if (p === other) continue;
        const dx = other.x - p.x;
        const dz = other.z - p.z;
        const far = Math.hypot(dx, dz);
        if (far >= RADIUS * 2) continue;
        const push = (RADIUS * 2 - far) / 2;
        const [nx, nz] = far > 0.01 ? [dx / far, dz / far] : [1, 0];
        other.x += nx * push;
        other.z += nz * push;
        pushOut(other);
      }
    }
  }

  private carry(): void {
    const carrier = this.treasure.carrier === null ? undefined : this.find(this.treasure.carrier);
    if (!carrier) return;
    this.treasure.x = carrier.x;
    this.treasure.z = carrier.z;
  }

  /** Any statue that walked while in the light goes home, and drops the treasure where it was. */
  private catchMovers(): void {
    const guard = this.find(this.guard);
    if (!guard) return;
    const light = { x: guard.x, z: guard.z, aim: guard.aim };
    for (const p of this.players) {
      if (p === guard || p.walked <= STILL || p.safeUntil > this.now || !inBeam(light, p.x, p.z)) continue;
      if (this.treasure.carrier === p.id) this.drop(p);
      Object.assign(p, pedestals[p.pedestal]);
      p.move = [0, 0];
      p.walked = 0;
      p.safeUntil = this.now + SAFE_SECONDS;
      p.caught++;
      this.catches++;
      this.score(guard.id, CATCH_POINTS);
    }
  }

  private checkHome(): void {
    const carrier = this.treasure.carrier === null ? undefined : this.find(this.treasure.carrier);
    if (!carrier) return;
    const home = pedestals[carrier.pedestal]!;
    if (Math.hypot(carrier.x - home.x, carrier.z - home.z) > HOME_REACH) return;
    this.thief = carrier.id;
    this.treasure.carrier = null;
    this.treasure.x = home.x;
    this.treasure.z = home.z;
    this.score(carrier.id, STEAL_POINTS);
    this.endRound('stolen');
  }

  private drop(p: Person): void {
    this.treasure.carrier = null;
    this.treasure.x = p.x;
    this.treasure.z = p.z;
  }

  /** Everyone sees the same thing: the dark is in how the guard's browser draws it. */
  view(): State {
    return {
      phase: this.phase,
      at: Math.round(this.madeAt),
      round: this.round,
      rounds: this.rounds(),
      clock: round(Math.max(0, this.phaseEnds - this.now)),
      guard: this.guard,
      players: this.players.map((p) => ({
        id: p.id,
        x: round(p.x),
        z: round(p.z),
        yaw: round(wrap(this.isGuard(p) ? p.aim : p.yaw)),
        guard: this.isGuard(p),
        carrying: this.treasure.carrier === p.id,
        safe: p.safeUntil > this.now,
        caught: p.caught,
        pedestal: p.pedestal,
        seen: p.seen,
      })),
      treasure: { ...this.treasure, x: round(this.treasure.x), z: round(this.treasure.z) },
      scores: Object.fromEntries(this.scores),
      gained: Object.fromEntries(this.gained),
      catches: this.catches,
      ending: this.ending,
      thief: this.thief,
      winners: this.winners,
    };
  }
}
