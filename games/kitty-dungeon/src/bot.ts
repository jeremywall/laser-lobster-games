import { angleTo, blockOf, isWall, middleOf, neighbours } from './maze.ts';
import type { Match } from './match.ts';
import { TICK_MS, TURN_SPEED } from './shared.ts';

/**
 * A computer player. It explores like a person: it remembers where it's been, turns back at
 * dead ends, and only heads for the exit once it can see its light down a corridor, or once
 * the hint shows which way it is. It doesn't know where the kittens are.
 */

// Every bot gets its own mix within these ranges.
const SLOWEST = 0.6;
const FASTEST = 0.85;
/** The chance of stopping to look around at a fork, and for how long. */
const PAUSE_CHANCE = 0.35;
const PAUSE_MIN = 0.3;
const PAUSE_MAX = 1.2;
/** How many blocks down a straight corridor a bot notices the exit's light. */
const SEES_EXIT = 6;
/** Once the hint is up, how often a bot takes the turn that points nearest the exit. */
const FOLLOWS_HINT = 0.6;

const DT = TICK_MS / 1000;
type Spot = [number, number];

export class Bot {
  readonly id: string;
  private random: () => number;
  private speed: number;
  private now = 0;
  private waitUntil = 0;
  private visited = new Set<string>();
  /** The way back, for when we hit a dead end. */
  private trail: Spot[] = [];
  private target: Spot | null = null;
  private yaw: number | null = null;

  constructor(id: string, random: () => number = Math.random) {
    this.id = id;
    this.random = random;
    this.speed = SLOWEST + (FASTEST - SLOWEST) * random();
  }

  /** Call once per tick. */
  think(match: Match): void {
    this.now += DT;
    const self = match.find(this.id);
    if (!self) return;
    this.yaw ??= self.yaw;
    if (match.phase !== 'explore' || this.now < this.waitUntil) {
      match.steer(this.id, 0, this.yaw);
      return;
    }
    const here: Spot = [blockOf(self.x), blockOf(self.z)];
    this.target ??= here;
    if (Math.hypot(middleOf(this.target[0]) - self.x, middleOf(this.target[1]) - self.z) < 0.35) {
      this.target = this.choose(match, this.target);
    }
    const wanted = Math.atan2(middleOf(this.target[0]) - self.x, middleOf(this.target[1]) - self.z);
    const off = angleTo(this.yaw, wanted);
    this.yaw += Math.max(-TURN_SPEED * DT, Math.min(TURN_SPEED * DT, off));
    match.steer(this.id, Math.abs(off) < 0.5 ? this.speed : 0, this.yaw);
  }

  private choose(match: Match, here: Spot): Spot {
    const { maze } = match;
    const key = (s: Spot) => `${s[0]},${s[1]}`;
    this.visited.add(key(here));
    const ways = neighbours(maze, ...here);
    const toExit = this.exitInSight(match, here);
    if (toExit) return toExit;

    const fresh = ways.filter((s) => !this.visited.has(key(s)));
    if (fresh.length === 0) return this.trail.pop() ?? ways[Math.floor(this.random() * ways.length)] ?? here;

    if (ways.length > 2) {
      if (this.random() < PAUSE_CHANCE) this.waitUntil = this.now + PAUSE_MIN + this.random() * (PAUSE_MAX - PAUSE_MIN);
      if (this.random() < 0.25) match.glow(this.id);
    }
    this.trail.push(here);
    const [ex, ez] = maze.exit;
    if (match.view(this.id).hint && this.random() < FOLLOWS_HINT) {
      return fresh.sort((a, b) => Math.hypot(a[0] - ex, a[1] - ez) - Math.hypot(b[0] - ex, b[1] - ez))[0]!;
    }
    return fresh[Math.floor(this.random() * fresh.length)]!;
  }

  /** The next step toward the exit, if it's glowing straight down a corridor from here. */
  private exitInSight(match: Match, here: Spot): Spot | null {
    const { maze } = match;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      for (let i = 1; i <= SEES_EXIT; i++) {
        const x = here[0] + dx * i;
        const z = here[1] + dz * i;
        if (isWall(maze, x, z)) break;
        if (x === maze.exit[0] && z === maze.exit[1]) return [here[0] + dx, here[1] + dz];
      }
    }
    return null;
  }
}
