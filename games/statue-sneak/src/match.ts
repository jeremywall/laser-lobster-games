import { guardStart, inBeam, pushOut, RADIUS, rooms } from './hall.ts';
import type { Room, Spot } from './hall.ts';
import { speedOf, stepWalk } from './physics.ts';
import {
  CATCH_POINTS, GRAB_REACH, HOME_REACH, LOOKS, ROUND_SECONDS, SAFE_POINTS, SHOVE_COOLDOWN, SHOVE_REACH, STEAL_POINTS,
  TICK_MS,
} from './shared.ts';
import type { Ending, Look, Phase, Role, State } from './shared.ts';

// Change these to tune the game. Times are in seconds. The round's length is ROUND_SECONDS in shared.ts.
/** Everyone stands still while the round's guard is announced. */
const READY_SECONDS = 4;
/** Longer before the first round, so there's time to pick a statue. */
export const FIRST_READY_SECONDS = 9;
/** The scores between rounds. */
const SCORES_SECONDS = 7;
/** The winner, at the end. */
const OVER_SECONDS = 9;
/** A statue just sent home can't be caught again for this long. */
const SAFE_SECONDS = 1.5;
/** Walking less than this in one tick doesn't count as moving. */
const STILL = 0.02;
/** A statue that has just stopped wobbles this long, and the beam can still catch it. */
export const WOBBLE_SECONDS = 0.3;
/** How fast a shove sends a statue sliding, in meters a second, and how quickly it slows. About 2.2 m in all. */
const SHOVE_SPEED = 11;
const SLIDE_DRAG = 5;
/** How many rounds a game has with the "Your role" test option: one in each hall. */
export const TEST_ROUNDS = rooms.length;
/** Keep still if a player's browser goes quiet. */
const INPUT_LASTS = 1.5;

const DT = TICK_MS / 1000;

export interface Person {
  id: string;
  x: number;
  z: number;
  yaw: number;
  /** Which of the round's pedestals is theirs: the same number all game, but it moves with the treasure. */
  pedestal: number;
  /** Which statue they've picked to be. It changes nothing but how they're drawn. */
  look: Look;
  move: [number, number];
  moveUntil: number;
  /** Where the camera looks. Only the guard's matters: it points the flashlight. */
  aim: number;
  /** How far they walked or were shoved this tick (being bumped doesn't count). */
  walked: number;
  /** When they last moved, for the wobble after stopping. */
  movedAt: number;
  /** Sliding from a shove, in meters a second. */
  slide: [number, number];
  /** When they can shove again. */
  shoveReadyAt: number;
  shoved: number;
  /** A computer player: never the guard, unless the host's test option is "Always a statue". */
  bot: boolean;
  safeUntil: number;
  caught: number;
  seen: number;
}

const round = (n: number) => Math.round(n * 100) / 100;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function shuffle<T>(list: T[], random: () => number): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

export class Match {
  phase: Phase = 'ready';
  players: Person[];
  /** The people who guard, in turn: each once, or round and round with the test option. */
  order: string[];
  /** Everyone who has had (or is having) their turn as the guard. */
  guarded = new Set<string>();
  guard = '';
  /** The guard's flashlight. It comes on at the start of each round. */
  light = true;
  round = 0;
  /** The halls the treasure visits, in turn, and the one it's in this round. */
  tour: Room[];
  room: Room;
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

  /** The "Your role" test option, and the host it's about. */
  private readonly role: Role;
  private readonly hostId: string;

  /**
   * `bots` are the computer players among `ids`. They're statues every round and never guard,
   * unless `test` makes the host always a statue.
   */
  constructor(
    ids: string[], random: () => number = Math.random, bots: Iterable<string> = [],
    test: { role: Role; hostId: string } = { role: 'normal', hostId: '' },
  ) {
    this.role = test.role;
    this.hostId = test.hostId;
    const isBot = new Set(bots);
    this.players = ids.map((id, i): Person => ({
      id, x: 0, z: 0, yaw: 0, pedestal: i % rooms[0]!.pedestals.length,
      look: LOOKS[i % LOOKS.length]!.id, move: [0, 0], moveUntil: 0, aim: 0,
      walked: 0, movedAt: -Infinity, slide: [0, 0], shoveReadyAt: 0, shoved: 0, bot: isBot.has(id),
      safeUntil: 0, caught: 0, seen: 0,
    }));
    for (const id of ids) this.scores.set(id, 0);
    // A random order, so the first guard isn't always the host. Only people guard.
    this.order = ids.filter((id) => !isBot.has(id));
    shuffle(this.order, random);
    this.tour = shuffle([...rooms], random);
    this.room = this.tour[0]!;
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

  /** Shoves the nearest other statue in reach away from you. Statues only, once per SHOVE_COOLDOWN. */
  shove(id: string): boolean {
    const p = this.find(id);
    if (!p || this.phase !== 'play' || this.isGuard(p) || p.shoveReadyAt > this.now) return false;
    const target = this.shoveTarget(p);
    if (!target) return false;
    const dx = target.x - p.x;
    const dz = target.z - p.z;
    const far = Math.hypot(dx, dz);
    const [nx, nz] = far > 0.01 ? [dx / far, dz / far] : [Math.sin(p.yaw), Math.cos(p.yaw)];
    target.slide = [nx * SHOVE_SPEED, nz * SHOVE_SPEED];
    target.shoved++;
    p.shoveReadyAt = this.now + SHOVE_COOLDOWN;
    return true;
  }

  /** The nearest other statue close enough to shove. */
  shoveTarget(p: Person): Person | undefined {
    let best: Person | undefined;
    let bestFar = SHOVE_REACH;
    for (const o of this.players) {
      if (o === p || this.isGuard(o)) continue;
      const far = Math.hypot(o.x - p.x, o.z - p.z);
      if (far <= bestFar) [best, bestFar] = [o, far];
    }
    return best;
  }

  /** Switches the flashlight off or on. The guard only. */
  switchLight(id: string): void {
    if (this.phase !== 'play' || id !== this.guard) return;
    this.light = !this.light;
  }

  /** Changes which statue someone is. The browser offers it between rounds. */
  setLook(id: string, look: Look): void {
    const p = this.find(id);
    if (p) p.look = look;
  }

  /** Where someone's pedestal is this round. */
  homeOf(p: Person): Spot {
    return this.room.pedestals[p.pedestal]!;
  }

  /** Moving, or wobbling just after stopping, so the beam would catch them. */
  isMoving(p: Person): boolean {
    return p.walked > STILL || this.now - p.movedAt < WOBBLE_SECONDS - 1e-6;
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
    if (this.role !== 'normal') return TEST_ROUNDS;
    return this.round + this.order.filter((id) => !this.guarded.has(id)).length;
  }

  isGuard(p: Person): boolean {
    return p.id === this.guard;
  }

  find(id: string): Person | undefined {
    return this.players.find((p) => p.id === id);
  }

  // --- Rounds ---

  /** Who guards the next round, or undefined when the game is over. */
  private nextGuard(): string | undefined {
    if (this.role === 'normal') return this.order.find((id) => !this.guarded.has(id));
    if (this.round >= TEST_ROUNDS) return undefined;
    if (this.role === 'guard' && this.find(this.hostId)) return this.hostId;
    const bot = this.role === 'statue' ? this.players.find((p) => p.bot) : undefined;
    if (bot) return bot.id;
    // The other people take turns, also if a host who always guards has left.
    const next = this.order.find((id) => id !== this.hostId);
    if (next !== undefined) this.order = [...this.order.filter((id) => id !== next), next];
    return next;
  }

  private startRound(): void {
    const next = this.nextGuard();
    if (next === undefined) {
      this.endGame();
      return;
    }
    this.guarded.add(next);
    this.guard = next;
    this.round++;
    this.phase = 'ready';
    this.phaseEnds = this.now + (this.round === 1 ? FIRST_READY_SECONDS : READY_SECONDS);
    this.room = this.tour[(this.round - 1) % this.tour.length]!;
    this.treasure = { ...this.room.stand, home: true, carrier: null };
    this.gained = new Map();
    this.catches = 0;
    this.ending = null;
    this.thief = null;
    this.light = true;
    for (const p of this.players) {
      Object.assign(p, this.isGuard(p) ? guardStart(this.room) : this.homeOf(p));
      p.aim = p.yaw;
      p.move = [0, 0];
      p.safeUntil = 0;
      p.walked = 0;
      p.movedAt = -Infinity;
      p.slide = [0, 0];
      p.shoveReadyAt = 0;
    }
  }

  private endRound(ending: Ending): void {
    this.ending = ending;
    if (ending === 'safe') this.score(this.guard, SAFE_POINTS);
    this.phase = 'scores';
    this.phaseEnds = this.now + SCORES_SECONDS;
    for (const p of this.players) {
      p.move = [0, 0];
      p.slide = [0, 0];
    }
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
    // Sliding from a shove counts as moving: that's the point of shoving someone into the light.
    const [vx, vz] = p.slide;
    if (vx || vz) {
      p.x += vx * DT;
      p.z += vz * DT;
      pushOut(p);
      const slow = Math.exp(-SLIDE_DRAG * DT);
      p.slide = Math.hypot(vx, vz) * slow < 0.3 ? [0, 0] : [vx * slow, vz * slow];
    }
    p.walked = Math.hypot(p.x - x, p.z - z);
    if (p.walked > STILL) p.movedAt = this.now;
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

  /**
   * Any statue moving (or still wobbling) in the light goes home, and drops the treasure where it
   * was. With the flashlight off, nobody is caught.
   */
  private catchMovers(): void {
    const guard = this.find(this.guard);
    if (!guard || !this.light) return;
    const light = { x: guard.x, z: guard.z, aim: guard.aim };
    for (const p of this.players) {
      if (p === guard || !this.isMoving(p) || p.safeUntil > this.now || !inBeam(light, p.x, p.z)) continue;
      if (this.treasure.carrier === p.id) this.drop(p);
      Object.assign(p, this.homeOf(p));
      p.move = [0, 0];
      p.slide = [0, 0];
      p.walked = 0;
      p.movedAt = -Infinity;
      p.safeUntil = this.now + SAFE_SECONDS;
      p.caught++;
      this.catches++;
      this.score(guard.id, CATCH_POINTS);
    }
  }

  private checkHome(): void {
    const carrier = this.treasure.carrier === null ? undefined : this.find(this.treasure.carrier);
    if (!carrier) return;
    const home = this.homeOf(carrier);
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
      room: this.room.id,
      clock: round(Math.max(0, this.phaseEnds - this.now)),
      guard: this.guard,
      light: this.light,
      players: this.players.map((p) => ({
        id: p.id,
        x: round(p.x),
        z: round(p.z),
        yaw: round(wrap(this.isGuard(p) ? p.aim : p.yaw)),
        guard: this.isGuard(p),
        carrying: this.treasure.carrier === p.id,
        safe: p.safeUntil > this.now,
        moving: this.isMoving(p),
        shoved: p.shoved,
        cooldown: round(Math.max(0, p.shoveReadyAt - this.now)),
        bot: p.bot,
        caught: p.caught,
        pedestal: p.pedestal,
        look: p.look,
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
