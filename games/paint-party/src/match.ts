import {
  BLANK, COLS, DASH_COOLDOWN, DASH_SPEED, DASH_TIME, HEIGHT, move, ROWS, SPEED, TICK_MS,
  tileAt, tilesAlong, WIDTH,
} from './shared.ts';
import type { State } from './shared.ts';

// Change these to tune how the game feels. Times are in seconds.
const READY = 3;
const PAINT = 90;
const DONE = 6;
/** Stop a painter whose player went quiet. Browsers repeat themselves more often than this. */
const INPUT_TIMEOUT = 1.5;

const DT = TICK_MS / 1000;

interface Painter {
  id: string;
  slot: string;
  x: number;
  y: number;
  angle: number;
  dir: [number, number];
  heardAt: number;
  /** Time the current dash ends, and the time the next one may start. */
  dashUntil: number;
  dashFrom: number;
  dashDir: [number, number];
}

export class Match {
  finished = false;
  phase: State['phase'] = 'ready';
  players: Painter[];
  /** One entry per tile: BLANK or a slot digit. */
  floor: string[] = Array.from({ length: COLS * ROWS }, () => BLANK);
  readonly slots: string[];
  /** When this tick was due, in ms since the game began. Set by the server; tests leave it at 0. */
  madeAt = 0;
  now = 0;
  private phaseEnds = READY;

  constructor(playerIds: string[]) {
    this.slots = [...playerIds];
    this.players = playerIds.map((id, i) => {
      // Spread out around a ring, facing out.
      const angle = (i / playerIds.length) * Math.PI * 2 - Math.PI / 2;
      const ring = playerIds.length === 1 ? 0 : 0.3;
      return {
        id, slot: String(i), angle, dir: [0, 0], heardAt: 0,
        x: WIDTH / 2 + Math.cos(angle) * WIDTH * ring,
        y: HEIGHT / 2 + Math.sin(angle) * HEIGHT * ring,
        dashUntil: 0, dashFrom: 0, dashDir: [0, 0],
      };
    });
  }

  // --- What players do ---

  steer(id: string, x: number, y: number): void {
    const p = this.find(id);
    if (!p) return;
    const length = Math.hypot(x, y);
    p.dir = length > 1 ? [x / length, y / length] : [x, y];
    p.heardAt = this.now;
  }

  /** A short burst of speed the way you're going, or the way you face if you're standing still. */
  dash(id: string): void {
    const p = this.find(id);
    if (!p || this.phase !== 'paint' || this.now < p.dashFrom) return;
    const moving = p.dir[0] !== 0 || p.dir[1] !== 0;
    const length = Math.hypot(...p.dir) || 1;
    p.dashDir = moving ? [p.dir[0] / length, p.dir[1] / length] : [Math.cos(p.angle), Math.sin(p.angle)];
    p.dashUntil = this.now + DASH_TIME;
    p.dashFrom = this.now + DASH_COOLDOWN;
  }

  /** Their paint is wiped, so they drop out of the results. */
  leave(id: string): void {
    const p = this.find(id);
    if (!p) return;
    this.players = this.players.filter((other) => other !== p);
    this.floor = this.floor.map((tile) => (tile === p.slot ? BLANK : tile));
  }

  // --- One step of time ---

  tick(): void {
    this.now += DT;
    if (this.phase === 'paint') this.moveAndPaint();
    if (this.now >= this.phaseEnds - 1e-9) this.nextPhase();
  }

  private nextPhase(): void {
    if (this.phase === 'ready') {
      this.phase = 'paint';
      this.phaseEnds = this.now + PAINT;
      // Everyone starts with the tile they stand on.
      for (const p of this.players) this.floor[tileAt(p.x, p.y)] = p.slot;
    } else if (this.phase === 'paint') {
      this.phase = 'done';
      this.phaseEnds = this.now + DONE;
    } else {
      this.finished = true;
    }
  }

  private moveAndPaint(): void {
    for (const p of this.players) {
      if (this.now - p.heardAt > INPUT_TIMEOUT) p.dir = [0, 0];
      const dashing = this.now <= p.dashUntil;
      const [dx, dy] = dashing ? p.dashDir : p.dir;
      const speed = dashing ? DASH_SPEED : SPEED;
      if (dx !== 0 || dy !== 0) p.angle = Math.atan2(dy, dx);
      const fromX = p.x;
      const fromY = p.y;
      move(p, dx * speed, dy * speed, DT);
      for (const tile of tilesAlong(fromX, fromY, p.x, p.y)) this.floor[tile] = p.slot;
    }
  }

  // --- Results ---

  tilesOf(id: string): number {
    const slot = this.find(id)?.slot;
    return slot === undefined ? 0 : this.floor.filter((tile) => tile === slot).length;
  }

  /** Most tiles wins. Ties share the win, and nobody wins with no paint down. */
  winnerIds(): string[] {
    const best = Math.max(0, ...this.players.map((p) => this.tilesOf(p.id)));
    return best === 0 ? [] : this.players.filter((p) => this.tilesOf(p.id) === best).map((p) => p.id);
  }

  view(): State {
    const counts = new Map<string, number>();
    for (const tile of this.floor) counts.set(tile, (counts.get(tile) ?? 0) + 1);
    const short = (n: number) => Math.round(n * 100) / 100;
    return {
      phase: this.phase,
      at: Math.round(this.madeAt),
      clock: short(Math.max(0, this.phaseEnds - this.now)),
      slots: this.slots,
      players: this.players.map((p) => ({
        id: p.id,
        x: short(p.x),
        y: short(p.y),
        angle: short(p.angle),
        dashing: this.now <= p.dashUntil,
        dashIn: short(this.phase === 'paint' ? Math.max(0, p.dashFrom - this.now) : 0),
        tiles: counts.get(p.slot) ?? 0,
      })),
      floor: this.floor.join(''),
    };
  }

  find(id: string): Painter | undefined {
    return this.players.find((p) => p.id === id);
  }
}
