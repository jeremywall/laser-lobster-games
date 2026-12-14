import type { Match } from './match.ts';
import { HEIGHT, SWEEP_GAP, TICK_MS, WIDTH } from './shared.ts';
import type { Laser, PlayerView, State } from './shared.ts';

/**
 * A computer player. It sees only what a person would, notices lasers a moment
 * late, and misses some completely, so it's beatable.
 */

// Every bot gets its own mix within these ranges. Times are in seconds.
const SLOWEST_REACTION = 0.75;
const QUICKEST_REACTION = 0.4;
/** The chance of not noticing a laser. */
const MOST_CARELESS = 0.2;
const LEAST_CARELESS = 0.07;
const THINK_EVERY = 0.15;
/** Ghosts wait this much longer than they have to, so one kid doesn't face a firing squad. */
const GHOST_PATIENCE = 5;

const DIRECTIONS: [number, number][] = [
  [0, 0],
  ...Array.from({ length: 8 }, (_, i): [number, number] => {
    const angle = (i / 8) * Math.PI * 2;
    return [Math.cos(angle), Math.sin(angle)];
  }),
];

/** How bad it would be to stand at (x, y). Zero is safe. */
function danger(laser: Laser, x: number, y: number): number {
  if (laser.kind === 'line') {
    const distance = Math.abs(
      (x - laser.x) * Math.sin(laser.angle) - (y - laser.y) * Math.cos(laser.angle),
    );
    return Math.max(0, 8 - distance);
  }
  const [across, along] = laser.axis === 'x' ? [x, y] : [y, x];
  const ahead = (across - laser.at) * laser.dir;
  if (ahead < -5) return 0; // It has already gone past.
  return Math.max(0, Math.abs(along - laser.gap) - SWEEP_GAP / 2) * (ahead < 40 ? 0.5 : 0.15);
}

export class Bot {
  readonly id: string;
  private random: () => number;
  private reaction: number;
  private careless: number;
  private now = 0;
  private nextThought = 0;
  private fireAt = 0;
  private dir: [number, number] = [0, 0];
  /** When each laser gets noticed. Infinity means never. */
  private noticed = new Map<number, number>();

  constructor(id: string, random: () => number = Math.random) {
    this.id = id;
    this.random = random;
    const skill = random();
    this.reaction = SLOWEST_REACTION + (QUICKEST_REACTION - SLOWEST_REACTION) * skill;
    this.careless = MOST_CARELESS + (LEAST_CARELESS - MOST_CARELESS) * skill;
  }

  /** Call once per tick. */
  think(match: Match): void {
    this.now += TICK_MS / 1000;
    if (this.now < this.nextThought) return;
    this.nextThought = this.now + THINK_EVERY;
    const state = match.view();
    const self = state.players.find((p) => p.id === this.id);
    if (!self) return;
    if (state.phase !== 'dodge') {
      this.noticed.clear();
      this.dir = [0, 0];
    } else if (self.alive) {
      this.fireAt = this.now + 1 + this.random() * GHOST_PATIENCE;
      this.dir = this.dodge(state, self);
    } else {
      this.dir = this.haunt(match, state, self);
    }
    match.steer(this.id, ...this.dir);
  }

  private dodge(state: State, self: PlayerView): [number, number] {
    for (const { id } of state.lasers) {
      if (this.noticed.has(id)) continue;
      this.noticed.set(id, this.random() < this.careless ? Infinity : this.now + this.reaction);
    }
    const lasers = state.lasers.filter((l) => this.now >= this.noticed.get(l.id)!);
    const cost = (dir: [number, number]) => {
      const x = self.x + dir[0] * 9;
      const y = self.y + dir[1] * 9;
      // Prefer the middle, power-ups, and not changing direction all the time.
      let total = Math.hypot(x - WIDTH / 2, y - HEIGHT / 2) * 0.01;
      if (dir[0] !== this.dir[0] || dir[1] !== this.dir[1]) total += 0.1;
      const nearest = Math.min(...state.pickups.map((p) => Math.hypot(x - p.x, y - p.y)));
      if (nearest < 45) total += nearest * 0.03;
      for (const laser of lasers) {
        total += danger(laser, x, y) + 0.3 * danger(laser, self.x + dir[0] * 4, self.y + dir[1] * 4);
      }
      if (x < 4 || x > WIDTH - 4 || y < 4 || y > HEIGHT - 4) total += 1;
      return total;
    };
    const costs = DIRECTIONS.map(cost);
    return DIRECTIONS[costs.indexOf(Math.min(...costs))]!;
  }

  /** Drift toward someone who's still in, and take a shot now and then. */
  private haunt(match: Match, state: State, self: PlayerView): [number, number] {
    const targets = state.players.filter((p) => p.alive);
    const target = targets[Math.floor(this.random() * targets.length)];
    if (self.fireIn > 0 || this.now < this.fireAt || !target) {
      return this.random() < 0.15 ? DIRECTIONS[Math.floor(this.random() * 9)]! : this.dir;
    }
    this.fireAt = this.now + self.fireIn + 5 + this.random() * GHOST_PATIENCE;
    const angle = Math.atan2(target.y - self.y, target.x - self.x) + (this.random() - 0.5) * 0.4;
    match.aim(this.id, angle);
    match.fire(this.id);
    return [Math.cos(angle) * 0.3, Math.sin(angle) * 0.3];
  }
}
