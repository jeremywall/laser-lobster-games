import {
  angleTo, BLOCK, blockOf, buildMaze, distancesFrom, isWall, middleOf, neighbours, walk,
} from './maze.ts';
import type { Maze } from './maze.ts';
import { GLOW_LASTS, GLOW_RECHARGE, KITTEN_LOOKS, MAZE_SIZE, TICK_MS } from './shared.ts';
import type { KittenLook, State } from './shared.ts';

// Change these to tune how the game feels. Times are in seconds.
const READY = 4;
const DONE = 7;
/** After this long, the game ends and whoever is nearest the exit wins. */
const MAX_EXPLORE = 240;
/** After this long, everyone gets a compass pointing at the exit. */
const HINT_AT = 120;
const KITTENS = 9;
/** Kittens don't hide closer to the start than this many blocks of walking. */
const KITTEN_CLEARANCE = 6;
/** Kittens stay at least this many blocks apart, as the crow flies. */
const KITTEN_SPACING = 3.5;
/** Come this close to a hiding kitten, in units, and it pounces. A room is 3 across. */
const POUNCE_REACH = 1.7;
/** How long a pounce freezes you. */
const STARTLE = 1.6;
/** Stop someone whose player went quiet. Browsers repeat themselves more often than this. */
const INPUT_TIMEOUT = 1.5;

const DT = TICK_MS / 1000;

interface Explorer {
  id: string;
  x: number;
  z: number;
  yaw: number;
  forward: number;
  heardAt: number;
  seen: number;
  startledUntil: number;
  /** The kitten that pounced most recently. */
  scare: Kitten | null;
  /** Kittens that have pounced on this player already. Each pounces on everyone once. */
  scaredBy: Set<number>;
  glowUntil: number;
  glowReadyAt: number;
}

export interface Kitten { id: number; x: number; z: number; look: KittenLook }

export class Match {
  readonly maze: Maze;
  readonly seed: number;
  readonly solo: boolean;
  finished = false;
  phase: State['phase'] = 'ready';
  players: Explorer[];
  kittens: Kitten[];
  escaped: string[] = [];
  winners: string[] = [];
  /** When this tick was due, in ms since the game began. Set by the server; tests leave it at 0. */
  madeAt = 0;
  private now = 0;
  private phaseEnds = READY;
  private exploreStart = 0;
  /** Steps to the exit from every floor block. */
  private toExit: Int32Array;

  constructor(playerIds: string[], random: () => number = Math.random) {
    this.seed = Math.floor(random() * 2 ** 31);
    this.maze = buildMaze(this.seed, MAZE_SIZE);
    this.solo = playerIds.length === 1;
    this.toExit = distancesFrom(this.maze, ...this.maze.exit);

    // Everyone starts together in the middle room, facing the ways out of it.
    const [sx, sz] = this.maze.start;
    const ways = neighbours(this.maze, sx, sz).map(([bx, bz]) => Math.atan2(bx - sx, bz - sz));
    this.players = playerIds.map((id, i) => {
      const spread = (i / playerIds.length) * Math.PI * 2;
      const out = playerIds.length > 1 ? 0.7 : 0;
      return {
        id,
        x: middleOf(sx) + Math.sin(spread) * out,
        z: middleOf(sz) + Math.cos(spread) * out,
        yaw: ways[i % ways.length] ?? 0,
        forward: 0, heardAt: 0, seen: 0, startledUntil: 0, scare: null, scaredBy: new Set(),
        glowUntil: 0, glowReadyAt: 0,
      };
    });
    this.kittens = this.hideKittens(random);
  }

  /** Kittens hide in dead ends and round corners, where you can't see them coming. */
  private hideKittens(random: () => number): Kitten[] {
    const { maze } = this;
    const fromStart = distancesFrom(maze, ...maze.start);
    const spots: { bx: number; bz: number; deadEnd: boolean; order: number }[] = [];
    for (let bz = 1; bz < maze.grid; bz += 2) {
      for (let bx = 1; bx < maze.grid; bx += 2) {
        if (fromStart[bz * maze.grid + bx]! < KITTEN_CLEARANCE) continue;
        if (Math.abs(bx - maze.exit[0]) + Math.abs(bz - maze.exit[1]) <= 1) continue;
        const ways = neighbours(maze, bx, bz);
        const straight = ways.length === 2 && (ways[0]![0] === ways[1]![0] || ways[0]![1] === ways[1]![1]);
        if (ways.length === 1 || (ways.length === 2 && !straight)) {
          spots.push({ bx, bz, deadEnd: ways.length === 1, order: random() });
        }
      }
    }
    // Dead ends first: finding a kitten is the reward for going the wrong way.
    spots.sort((a, b) => Number(b.deadEnd) - Number(a.deadEnd) || a.order - b.order);
    const kittens: Kitten[] = [];
    for (const { bx, bz } of spots) {
      if (kittens.length >= KITTENS) break;
      const x = middleOf(bx);
      const z = middleOf(bz);
      if (kittens.some((k) => Math.hypot(k.x - x, k.z - z) < KITTEN_SPACING * BLOCK)) continue;
      kittens.push({ id: kittens.length + 1, x, z, look: KITTEN_LOOKS[Math.floor(random() * KITTEN_LOOKS.length)]! });
    }
    return kittens;
  }

  // --- What players do ---

  steer(id: string, forward: number, yaw: number, n = 0): void {
    const p = this.find(id);
    if (!p) return;
    p.forward = Math.max(-1, Math.min(1, forward));
    p.yaw = angleTo(0, yaw);
    p.heardAt = this.now;
    p.seen = Math.max(p.seen, n);
  }

  glow(id: string): void {
    const p = this.find(id);
    if (!p || this.phase !== 'explore' || this.now < p.glowReadyAt) return;
    p.glowUntil = this.now + GLOW_LASTS;
    p.glowReadyAt = this.now + GLOW_RECHARGE;
  }

  leave(id: string): void {
    this.players = this.players.filter((p) => p.id !== id);
  }

  // --- One step of time ---

  tick(): void {
    this.now += DT;
    if (this.phase === 'explore') {
      this.moveEveryone();
      this.pounce();
      this.checkOver();
    } else if (this.now >= this.phaseEnds) {
      if (this.phase === 'ready') {
        this.phase = 'explore';
        this.exploreStart = this.now;
      } else {
        this.finished = true;
      }
    }
  }

  private moveEveryone(): void {
    for (const p of this.players) {
      if (this.now - p.heardAt > INPUT_TIMEOUT) p.forward = 0;
      if (this.now < p.startledUntil) continue;
      walk(this.maze, p, p.forward, DT);
      if (blockOf(p.x) === this.maze.exit[0] && blockOf(p.z) === this.maze.exit[1]) this.escaped.push(p.id);
    }
  }

  private pounce(): void {
    for (const p of this.players) {
      if (this.now < p.startledUntil) continue;
      const kitten = this.kittens.find((k) => !p.scaredBy.has(k.id) && Math.hypot(k.x - p.x, k.z - p.z) < POUNCE_REACH);
      if (!kitten) continue;
      p.scaredBy.add(kitten.id);
      p.scare = kitten;
      p.startledUntil = this.now + STARTLE;
    }
  }

  private checkOver(): void {
    const elapsed = this.now - this.exploreStart;
    if (this.escaped.length > 0) {
      this.winners = [...this.escaped];
    } else if (elapsed >= MAX_EXPLORE || this.players.length === 0) {
      // Time's up: whoever is fewest steps from the exit wins. Alone, you have to get out.
      const steps = (p: Explorer) => this.stepsToExit(p.x, p.z);
      const best = Math.min(...this.players.map(steps));
      this.winners = this.solo ? [] : this.players.filter((p) => steps(p) === best).map((p) => p.id);
    } else {
      return;
    }
    this.phase = 'done';
    this.phaseEnds = this.now + DONE;
  }

  /** Blocks of walking from (x, z) to the exit. */
  stepsToExit(x: number, z: number): number {
    const steps = this.toExit[blockOf(z) * this.maze.grid + blockOf(x)];
    return steps === undefined || steps < 0 || isWall(this.maze, blockOf(x), blockOf(z)) ? Infinity : steps;
  }

  winnerIds(): string[] {
    return [...this.winners];
  }

  // --- What each player sees ---

  view(playerId: string): State {
    const short = (n: number) => Math.round(n * 100) / 100;
    const me = this.find(playerId);
    const elapsed = this.phase === 'explore' ? this.now - this.exploreStart : 0;
    const startled = me ? this.now < me.startledUntil : false;
    return {
      phase: this.phase,
      at: Math.round(this.madeAt),
      clock: short(this.phase === 'explore' ? elapsed : Math.max(0, this.phaseEnds - this.now)),
      timeLeft: short(this.phase === 'explore' ? MAX_EXPLORE - elapsed : this.phase === 'ready' ? MAX_EXPLORE : 0),
      seed: this.seed,
      hint: this.phase === 'explore' && elapsed >= HINT_AT,
      players: this.players.map((p) => ({
        id: p.id,
        x: short(p.x),
        z: short(p.z),
        yaw: short(p.yaw),
        walking: this.phase === 'explore' && p.forward !== 0 && this.now >= p.startledUntil,
        glow: this.now < p.glowUntil,
        startled: this.now < p.startledUntil,
      })),
      // Kittens still hiding from you are a secret, so they stay on the server.
      kittens: this.kittens.filter((k) => me?.scaredBy.has(k.id)).map(({ id, x, z, look }) => ({ id, x, z, look })),
      scare: startled && me?.scare
        ? { id: me.scare.id, look: me.scare.look, left: short(me.startledUntil - this.now) }
        : null,
      glowIn: me ? short(Math.max(0, me.glowReadyAt - this.now)) : 0,
      seen: me?.seen ?? 0,
      winners: [...this.winners],
      escaped: [...this.escaped],
    };
  }

  find(id: string): Explorer | undefined {
    return this.players.find((p) => p.id === id);
  }
}
