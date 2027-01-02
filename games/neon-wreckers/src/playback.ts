import { angleTo } from './physics.ts';
import type { CarView, State } from './shared.ts';
import { TICK_MS } from './tuning.ts';

/** Other cars are drawn this far in the past, so there's always a next spot to glide to. */
export const DELAY_MS = TICK_MS * 2;
/** On a slow or bumpy connection the delay grows, up to this. */
export const MAX_DELAY_MS = 350;
/** Further than this between two states means it came back somewhere else, so don't glide. */
const JUMP = 15;

/** Recent states, spaced by when the server made them rather than by when they arrived. */
export class Playback {
  private history: State[] = [];
  /** Our clock minus the server's, worked out from the earliest arrivals. */
  private offset = 0;
  /** How late states have lately been, beyond the usual. */
  private jitter = 0;
  delay = DELAY_MS;

  push(state: State, now: number): void {
    // A state can only arrive late, never early, so trust the earliest ones, and drift slowly
    // toward later ones in case the two clocks run at different speeds.
    const seen = now - state.at;
    const newest = this.history.at(-1);
    this.jitter = Math.max(Math.max(0, seen - this.offset) * 1.5, this.jitter * 0.97);
    if (newest?.at === state.at) {
      this.history[this.history.length - 1] = state;
      return;
    }
    if (!newest || state.at < newest.at || Math.abs(seen - this.offset) > 1000) {
      this.history = [];
      this.offset = seen;
      this.jitter = 0;
    } else {
      this.offset += (seen - this.offset) * (seen < this.offset ? 0.3 : 0.01);
    }
    this.history.push(state);
    if (this.history.length > 60) this.history.shift();
  }

  /** When a state would have arrived here without any bumps in the connection. */
  arrival(state: State): number {
    return state.at + this.offset;
  }

  /** Call once a frame. Returns the two states to draw between, and how far along. */
  at(now: number, dt: number): { a: State; b: State; t: number } | null {
    // It grows quickly and shrinks slowly, so the glide itself never speeds up or slows down much.
    const want = Math.min(MAX_DELAY_MS, DELAY_MS + this.jitter);
    this.delay += Math.max(-30 * dt, Math.min(150 * dt, want - this.delay));
    const when = now - this.offset - this.delay;
    while (this.history.length > 2 && this.history[1]!.at < when) this.history.shift();
    if (this.history.length === 0) return null;
    let i = this.history.findIndex((s) => s.at >= when);
    if (i === -1) i = this.history.length - 1;
    const b = this.history[i]!;
    const a = this.history[Math.max(0, i - 1)]!;
    // A little past the newest state is fine: cars carry on the way they were going.
    const t = a === b ? 1 : Math.min(1.5, Math.max(0, (when - a.at) / (b.at - a.at)));
    return { a, b, t };
  }
}

/** A car part way between two states. Everything that isn't a place or a speed is from the later one. */
export function between(a: CarView | undefined, b: CarView, t: number): CarView {
  if (!a || (a.wrecked > 0) !== (b.wrecked > 0) || Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > JUMP) return b;
  const mix = (p: number, q: number) => p + (q - p) * t;
  return {
    ...b, x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), vx: mix(a.vx, b.vx), vy: mix(a.vy, b.vy), vz: mix(a.vz, b.vz),
    yaw: a.yaw + angleTo(a.yaw, b.yaw) * t, roll: a.roll + angleTo(a.roll, b.roll) * t,
  };
}
