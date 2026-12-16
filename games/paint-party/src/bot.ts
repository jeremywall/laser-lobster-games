import type { Match } from './match.ts';
import { BLANK, COLS, ROWS, TILE } from './shared.ts';

// Bot skill. Times are in seconds.
/** How often a bot looks for somewhere new to paint. */
const THINK_EVERY = 0.3;
/** How many tiles a bot looks at when choosing. Fewer makes it wander more. */
const LOOKS = 10;
/** Chance a bot dashes when it can and its target is far away. */
const DASH_CHANCE = 0.25;
/** "Far away", in units. */
const DASH_FROM = 15;

/** Plays for one computer player. It sees the same floor everyone does. */
export class Bot {
  readonly id: string;
  private random: () => number;
  private nextThink: number;
  private target: number | null = null;

  constructor(id: string, random: () => number = Math.random) {
    this.id = id;
    this.random = random;
    // Not all thinking on the same tick.
    this.nextThink = random() * THINK_EVERY;
  }

  think(match: Match): void {
    const me = match.find(this.id);
    if (!me || match.phase !== 'paint' || match.now < this.nextThink) return;
    this.nextThink = match.now + THINK_EVERY;

    const center = (tile: number) => ({ x: (tile % COLS + 0.5) * TILE, y: (Math.floor(tile / COLS) + 0.5) * TILE });
    // Head somewhere new once the target is ours.
    if (this.target === null || match.floor[this.target] === me.slot) {
      let best: number | null = null;
      let bestScore = Infinity;
      for (let i = 0; i < LOOKS; i++) {
        const tile = Math.floor(this.random() * COLS * ROWS);
        if (match.floor[tile] === me.slot) continue;
        const spot = center(tile);
        // Close is good, and other players' paint is a little better than bare floor.
        const score = Math.hypot(spot.x - me.x, spot.y - me.y) - (match.floor[tile] !== BLANK ? 6 : 0);
        if (score < bestScore) {
          best = tile;
          bestScore = score;
        }
      }
      this.target = best;
    }
    if (this.target === null) return match.steer(this.id, 0, 0);

    const spot = center(this.target);
    const dx = spot.x - me.x;
    const dy = spot.y - me.y;
    const distance = Math.hypot(dx, dy) || 1;
    match.steer(this.id, dx / distance, dy / distance);
    if (distance > DASH_FROM && this.random() < DASH_CHANCE) match.dash(this.id);
  }
}
