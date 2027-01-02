import { angleTo, lasts, TRICK } from './flight.ts';
import type { PlaneView, State } from './shared.ts';
import { TICK_MS } from './tuning.ts';

/** Other planes are drawn this far in the past, so there's always a next spot to glide to. */
export const DELAY_MS = TICK_MS * 2;
/** On a slow or bumpy connection the delay grows, up to this. */
export const MAX_DELAY_MS = 350;
/** Further than this between two states means it's somewhere else now, so don't glide. */
const JUMP = 30;

/** Recent states, spaced by when the server made them rather than by when they arrived. */
export class Playback {
  private history: State[] = [];
  /** Our clock minus the server's, worked out from the earliest arrivals. */
  private offset = 0;
  /** How late states have lately been, beyond the usual. */
  private jitter = 0;
  private delay = DELAY_MS;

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

  /** The server's time now, if its states took no time to get here. */
  clock(now: number): number {
    return now - this.offset;
  }

  /** Call once a frame. Returns the two states to draw between, how far along, and the server's time for what that shows. */
  at(now: number, dt: number): { a: State; b: State; t: number; when: number } | null {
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
    // A little past the newest state is fine: planes carry on the way they were going.
    const t = a === b ? 1 : Math.min(1.5, Math.max(0, (when - a.at) / (b.at - a.at)));
    return { a, b, t, when: a === b ? b.at : a.at + (b.at - a.at) * t };
  }
}

/** A plane part way between two states. */
export function between(a: PlaneView | undefined, b: PlaneView, t: number): PlaneView {
  if (!a || a.out > 0 !== b.out > 0 || Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > JUMP) return b;
  const mix = (p: number, q: number) => p + (q - p) * t;
  const turn = (p: number, q: number) => p + angleTo(p, q) * t;
  const both = { ...b, x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), yaw: turn(a.yaw, b.yaw), pitch: turn(a.pitch, b.pitch), bank: turn(a.bank, b.bank), speed: mix(a.speed, b.speed) };
  const gone = TICK_MS / 1000;
  // One that began between the two starts part way through, and one that finished is drawn to its end.
  if (b.trick !== TRICK.none) return { ...both, age: Math.min(lasts(b.trick), Math.max(0, b.age - (1 - t) * gone)) };
  if (a.trick !== TRICK.none && b.touch === 0 && a.age + t * gone < lasts(a.trick)) return { ...both, trick: a.trick, age: a.age + t * gone };
  return both;
}
