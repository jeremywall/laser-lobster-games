import { angleTo, powerSpots, pushOut, starts } from './park.ts';
import type { Spot } from './park.ts';
import { speedWith, stepWalk } from './physics.ts';
import { TICK_MS } from './shared.ts';
import type { Phase, PowerKind, State, TimeOfDay } from './shared.ts';
import { inShade, landsOn, playerShadow, shadeAt, sunAt } from './sun.ts';
import type { Shape, Sun } from './sun.ts';
import {
  EARLY_PRESS, FIRST_POWER, FIRST_READY_SECONDS, HOP_SECONDS, INPUT_LASTS, MAX_REWIND, OVER_SECONDS, PLAYER_RADIUS,
  POWER_CLEAR, POWER_GAP, POWER_REACH, POWER_SECONDS, READY_SECONDS, ROUND_SECONDS, ROUNDS, SAFE_SECONDS, SCORES_SECONDS,
  SHADE_SECONDS, STOMP_WAIT, STRETCH_GROW, STUCK, STUMBLE_SECONDS, SUN_SECONDS,
} from './tuning.ts';

const DT = TICK_MS / 1000;
/** Ticks add up with tiny errors, so times are compared with a little slack. */
const TINY = 1e-6;
/** How many ticks back a stomp can look. */
const REWIND_TICKS = Math.round(MAX_REWIND / DT);
const KINDS = Object.keys(POWER_SECONDS) as PowerKind[];

/** Someone as they were at one moment, and how their shadow was. */
export interface Seen extends Spot { hidden: boolean; grown: number }

export interface Person {
  id: string;
  x: number;
  z: number;
  yaw: number;
  /** Which of the park's starting spots is theirs in the first round. */
  seat: number;
  move: [number, number];
  moveUntil: number;
  /** When they last pressed stomp and it hasn't happened yet. */
  pressedAt: number;
  /** When the stomp they're in the middle of lands, or null. */
  landsAt: number | null;
  /** How many ticks behind the server their screen was when they pressed. */
  behind: number;
  /** When they can stomp again. */
  readyAt: number;
  stumbleUntil: number;
  safeUntil: number;
  /** Seconds of shade left, and whether it ran out and hasn't come all the way back. */
  shade: number;
  usedUp: boolean;
  /** The power-up they're using, and when it wears off. */
  power: { kind: PowerKind; until: number } | null;
  /** How far a rival's Stretch has grown their shadow, from 0 to 1. */
  grown: number;
  /** Where they were in the last few ticks, newest first, for judging a stomp by what the stomper saw. */
  past: Seen[];
  stomps: number;
  stomped: number;
  score: number;
  gained: number;
  seen: number;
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
  sun: Sun = sunAt(0);
  shade: Shape[] = [];
  /** The power-up waiting to be taken, or null, and then when the next one appears. */
  powerUp: (Spot & { kind: PowerKind }) | null = null;
  nextPowerAt = 0;

  private readonly timeOfDay: TimeOfDay;
  private readonly random: () => number;
  /** The kinds still to come before each has had a turn. */
  private bag: PowerKind[] = [];

  constructor(ids: string[], timeOfDay: TimeOfDay = 'normal', random: () => number = Math.random) {
    this.timeOfDay = timeOfDay;
    this.random = random;
    this.players = ids.map((id, i): Person => ({
      id, x: 0, z: 0, yaw: 0, seat: i % starts.length, move: [0, 0], moveUntil: 0,
      pressedAt: -Infinity, landsAt: null, behind: 0, readyAt: 0, stumbleUntil: 0, safeUntil: 0,
      shade: SHADE_SECONDS, usedUp: false, power: null, grown: 0, past: [], stomps: 0, stomped: 0, score: 0, gained: 0, seen: 0,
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

  /** Asks for a stomp, which starts on the next tick. `shownAt` is the moment (as `at`) their screen was showing. */
  stomp(id: string, shownAt = this.madeAt): void {
    const p = this.find(id);
    if (!p || this.phase !== 'play') return;
    p.pressedAt = this.now;
    p.behind = Math.min(REWIND_TICKS, Math.max(0, Math.round((this.madeAt - shownAt) / TICK_MS)));
  }

  leave(id: string): void {
    if (!this.find(id)) return;
    this.players = this.players.filter((p) => p.id !== id);
    if (this.phase !== 'over' && this.players.length < 2) this.endGame();
  }

  find(id: string): Person | undefined {
    return this.players.find((p) => p.id === id);
  }

  // --- The day ---

  /** How far through the day it is: 0 is sunrise, 0.5 noon and 1 sunset. */
  get day(): number {
    if (this.timeOfDay !== 'normal') return STUCK[this.timeOfDay];
    if (this.phase === 'ready') return 0;
    if (this.phase !== 'play') return 1;
    return Math.min(1, Math.max(0, 1 - (this.phaseEnds - this.now) / ROUND_SECONDS));
  }

  private moveSun(): void {
    this.sun = sunAt(this.day);
    this.shade = shadeAt(this.sun);
  }

  /** Under an umbrella, or in shade that still works for them, so their shadow can't be stomped. */
  isHidden(p: Person): boolean {
    return p.power?.kind === 'umbrella' || (!p.usedUp && inShade(this.shade, p));
  }

  // --- Rounds ---

  private startRound(): void {
    this.round++;
    this.phase = 'ready';
    this.phaseEnds = this.now + (this.round === 1 ? FIRST_READY_SECONDS : READY_SECONDS);
    this.moveSun();
    this.powerUp = null;
    this.nextPowerAt = this.phaseEnds + FIRST_POWER;
    for (const p of this.players) {
      const start = starts[(p.seat + this.round - 1) % starts.length]!;
      Object.assign(p, start, {
        yaw: Math.atan2(-start.x, -start.z), move: [0, 0], moveUntil: 0, pressedAt: -Infinity, landsAt: null,
        readyAt: 0, stumbleUntil: 0, safeUntil: 0, shade: SHADE_SECONDS, usedUp: false,
        power: null, grown: 0, past: [], gained: 0,
      });
    }
  }

  private endRound(): void {
    if (this.round >= ROUNDS) {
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
    this.powerUp = null;
    for (const p of this.players) {
      p.move = [0, 0];
      p.landsAt = null;
      p.stumbleUntil = 0;
      p.safeUntil = 0;
      p.power = null;
      p.grown = 0;
    }
  }

  // --- Every tick ---

  tick(): void {
    this.now += DT;
    if (this.phase === 'play') {
      this.moveSun();
      for (const p of this.players) this.walk(p);
      this.keepApart();
      this.usePowers();
      for (const p of this.players) this.useShade(p);
      this.landStomps();
    }
    if (this.now < this.phaseEnds - TINY) return;
    if (this.phase === 'ready') {
      this.phase = 'play';
      this.phaseEnds = this.now + ROUND_SECONDS;
    } else if (this.phase === 'play') {
      this.endRound();
    } else if (this.phase === 'scores') {
      this.startRound();
    } else {
      this.finished = true;
    }
  }

  private walk(p: Person): void {
    if (p.stumbleUntil > this.now + TINY) return;
    const start = Math.max(p.readyAt, p.stumbleUntil);
    if (p.landsAt === null && start <= this.now + TINY && this.now - p.pressedAt <= EARLY_PRESS + DT + TINY) {
      p.pressedAt = -Infinity;
      p.landsAt = this.now + HOP_SECONDS;
      p.readyAt = this.now + STOMP_WAIT;
    }
    // A stomp goes straight up and down.
    if (p.landsAt !== null) return;
    const [dx, dz] = p.moveUntil > this.now ? p.move : [0, 0];
    stepWalk(p, dx, dz, DT, speedWith(p.power?.kind));
  }

  /** Stops people standing inside each other. */
  private keepApart(): void {
    for (const p of this.players) {
      for (const other of this.players) {
        if (p === other) continue;
        const dx = other.x - p.x;
        const dz = other.z - p.z;
        const far = Math.hypot(dx, dz);
        if (far >= PLAYER_RADIUS * 2) continue;
        const push = (PLAYER_RADIUS * 2 - far) / 2;
        const [nx, nz] = far > 0.01 ? [dx / far, dz / far] : [1, 0];
        other.x += nx * push;
        other.z += nz * push;
        pushOut(other);
      }
    }
  }

  /** Power-ups wear off, get taken and appear, and Stretch grows shadows and lets them shrink back. */
  private usePowers(): void {
    for (const p of this.players) {
      if (p.power && p.power.until <= this.now + TINY) p.power = null;
    }
    const { powerUp } = this;
    if (powerUp) {
      const far = (p: Spot) => Math.hypot(p.x - powerUp.x, p.z - powerUp.z);
      // If two people get there together, it's the nearer one's.
      const taker = this.players.reduce((best, p) => (far(p) < far(best) ? p : best));
      if (far(taker) <= POWER_REACH) {
        taker.power = { kind: powerUp.kind, until: this.now + POWER_SECONDS[powerUp.kind] };
        this.powerUp = null;
        this.nextPowerAt = this.now + POWER_GAP[0] + (POWER_GAP[1] - POWER_GAP[0]) * this.random();
      }
    } else if (this.now >= this.nextPowerAt - TINY) {
      this.powerUp = { kind: this.nextKind(), ...this.powerSpot() };
    }
    for (const p of this.players) {
      const stretched = this.players.some((rival) => rival !== p && rival.power?.kind === 'stretch');
      p.grown = Math.min(1, Math.max(0, p.grown + (stretched ? DT : -DT) / STRETCH_GROW));
    }
  }

  /** All three kinds come up, in a random order, before any comes again. */
  private nextKind(): PowerKind {
    if (this.bag.length === 0) this.bag = [...KINDS];
    return this.bag.splice(Math.floor(this.random() * this.bag.length), 1)[0]!;
  }

  /** A random spot with nobody near, so there's a race for it. If they're all near someone, the furthest. */
  private powerSpot(): Spot {
    const room = (s: Spot) => Math.min(...this.players.map((p) => Math.hypot(p.x - s.x, p.z - s.z)));
    const clear = powerSpots.filter((s) => room(s) >= POWER_CLEAR);
    if (clear.length > 0) return clear[Math.floor(this.random() * clear.length)]!;
    return powerSpots.reduce((best, s) => (room(s) > room(best) ? s : best));
  }

  /** Shade time runs down in the shade and comes back in the sun. Run out, and it must fill right up to work again. */
  private useShade(p: Person): void {
    if (!inShade(this.shade, p)) {
      p.shade = Math.min(SHADE_SECONDS, p.shade + (DT * SHADE_SECONDS) / SUN_SECONDS);
      if (p.shade > SHADE_SECONDS - TINY) p.usedUp = false;
    } else if (!p.usedUp && p.power?.kind !== 'umbrella') {
      // Under an umbrella it isn't the shade that's hiding you.
      p.shade = Math.max(0, p.shade - DT);
      if (p.shade < TINY) {
        p.shade = 0;
        p.usedUp = true;
      }
    }
    p.past.unshift({ x: p.x, z: p.z, hidden: this.isHidden(p), grown: p.grown });
    p.past.length = Math.min(p.past.length, REWIND_TICKS + 1);
  }

  /** Works out every stomp landing now before anybody stumbles, so two people can stomp each other. */
  private landStomps(): void {
    const hits: [Person, Person][] = [];
    for (const p of this.players) {
      if (p.landsAt === null || p.landsAt > this.now + TINY) continue;
      p.landsAt = null;
      p.stomps++;
      for (const rival of this.players) {
        if (rival !== p && this.canHit(p, rival)) hits.push([p, rival]);
      }
    }
    for (const [p, rival] of hits) {
      p.score++;
      p.gained++;
      rival.stumbleUntil = this.now + STUMBLE_SECONDS;
      rival.safeUntil = rival.stumbleUntil + SAFE_SECONDS;
      rival.landsAt = null;
      rival.pressedAt = -Infinity;
    }
    for (const rival of new Set(hits.map(([, r]) => r))) rival.stomped++;
  }

  /** Whether a stomp landing where `p` stands is on this rival's shadow, as `p`'s screen showed it. */
  private canHit(p: Person, rival: Person): boolean {
    if (rival.safeUntil > this.now + TINY) return false;
    const saw = rival.past[Math.min(p.behind, rival.past.length - 1)] ?? { x: rival.x, z: rival.z, hidden: this.isHidden(rival), grown: rival.grown };
    return !saw.hidden && landsOn(playerShadow(saw, this.sun, saw.grown), p);
  }

  /** Everyone sees the same thing. */
  view(): State {
    return {
      phase: this.phase,
      at: Math.round(this.madeAt),
      round: this.round,
      rounds: ROUNDS,
      clock: round(Math.max(0, this.phaseEnds - this.now)),
      day: round(this.day, 100_000),
      players: this.players.map((p) => ({
        id: p.id,
        x: round(p.x),
        z: round(p.z),
        yaw: round(angleTo(0, p.yaw)),
        hop: p.landsAt === null ? 0 : round(Math.sin(Math.PI * Math.min(1, Math.max(0, (p.landsAt - this.now) / HOP_SECONDS)))),
        wait: round(Math.max(0, p.readyAt - this.now)),
        stumbling: p.stumbleUntil > this.now + TINY,
        safe: p.safeUntil > this.now + TINY,
        hidden: this.isHidden(p),
        shade: round(p.shade),
        usedUp: p.usedUp,
        power: p.power && { kind: p.power.kind, left: round(Math.max(0, p.power.until - this.now)) },
        grown: round(p.grown),
        stomps: p.stomps,
        stomped: p.stomped,
        score: p.score,
        gained: p.gained,
        seen: p.seen,
      })),
      powerUp: this.powerUp,
      winners: this.winners,
    };
  }
}
