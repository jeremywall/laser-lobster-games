/**
 * Your side of a shot: the power meter, and a little help lining up a hit.
 *
 * - **The meter** fills steadily while held and stays full (`meterAt`): hold longer to hit
 *   harder. It can be held before your ball is ready: during the cooldown, and while it's still
 *   rolling.
 * - **What you saw is what you shoot:** letting go shoots with the power drawn on the last frame
 *   (`draw`), not a fresh reading after it.
 * - **Letting go early** keeps the shot waiting (`waiting`) and it goes the moment your ball is
 *   ready (`fire`). Pressing again starts a new charge instead; `cancel` drops it.
 * - **Aim assist:** when your guide line just misses another ball, or only grazes it, the shot is
 *   nudged a little towards a cleaner hit (`assistAim`). A full hit or a clear miss isn't touched.
 */
import { BALL_RADIUS } from './physics.ts';
import { clamp, dirOf, meterAt } from './shared.ts';

/** A line passing up to this far outside touching another ball is helped towards it... */
export const ASSIST_MISS = 0.3;
/** ...and one only grazing it, this far inside touching. */
export const ASSIST_GRAZE = 0.4;
/** At most this much nearer the middle of the ball (right at touching), less further either side. */
export const ASSIST_PULL = 0.2;
/** Only balls this close along the aim are helped with. */
export const ASSIST_REACH = 14;

export class Meter {
  /** When it was pressed (seconds); null when it isn't held. */
  private from: number | null = null;
  /** The power last drawn on screen while held. */
  private drawn: number | null = null;
  /** Let go before the ball was ready: the power waiting to go once it is. */
  waiting: number | null = null;

  get held(): boolean {
    return this.from !== null;
  }

  /** Pressed at `now` (seconds), whenever your ball is on the table in play: ready or not. A waiting shot is dropped for the new charge. */
  press(now: number): void {
    if (this.from !== null) return;
    this.from = now;
    this.drawn = null;
    this.waiting = null;
  }

  /** Nothing to shoot: cancelled, the round's over, or your ball's down. Drops a waiting shot too. */
  cancel(): void {
    this.from = null;
    this.drawn = null;
    this.waiting = null;
  }

  /** The power it shows at `now`, or null when it isn't held. */
  power(now: number): number | null {
    return this.from === null ? null : meterAt(Math.max(0, now - this.from));
  }

  /** The power to draw this frame, at `now`: held, else a waiting shot's, else null. Remembered for `release`. */
  draw(now: number): number | null {
    this.drawn = this.power(now);
    return this.drawn ?? this.waiting;
  }

  /**
   * Let go at `now`: the power last drawn (or, if none was drawn since pressing, at `now`). If the
   * ball is `ready` that's returned to shoot with; else it waits (`waiting`) and null is returned.
   */
  release(now: number, ready: boolean): number | null {
    if (this.from === null) return null;
    const power = this.drawn ?? this.power(now)!;
    this.from = null;
    this.drawn = null;
    if (ready) return power;
    this.waiting = power;
    return null;
  }

  /** Each frame: a waiting shot's power, once the ball's `ready` (then it's gone), else null. */
  fire(ready: boolean): number | null {
    if (this.waiting === null || !ready || this.from !== null) return null;
    const power = this.waiting;
    this.waiting = null;
    return power;
  }
}

/**
 * The aim from `from` along `yaw`, nudged towards a cleaner hit on the first of `balls` the line
 * passes near (within `ASSIST_REACH`). How far its middle is from the line (`off`) is pulled in
 * by up to `ASSIST_PULL`, most at just touching, none at `ASSIST_MISS` outside or `ASSIST_GRAZE`
 * inside it. Never turns the aim past the ball's middle, and never makes a fuller hit thinner.
 */
export function assistAim(from: { x: number; z: number }, yaw: number, balls: readonly { x: number; z: number }[]): number {
  const [dx, dz] = dirOf(yaw);
  const touch = BALL_RADIUS * 2;
  let best: { along: number; off: number; side: number } | null = null;
  for (const b of balls) {
    const fx = b.x - from.x;
    const fz = b.z - from.z;
    const along = fx * dx + fz * dz;
    if (along <= touch || along > ASSIST_REACH) continue;
    // Which side of the line, and how far.
    const cross = dx * fz - dz * fx;
    const off = Math.abs(cross);
    if (off >= touch + ASSIST_MISS || off <= touch - ASSIST_GRAZE) continue;
    if (!best || along < best.along) best = { along, off, side: Math.sign(cross) };
  }
  if (!best) return yaw;
  const { along, off, side } = best;
  const pull = off >= touch
    ? ASSIST_PULL * (1 - (off - touch) / ASSIST_MISS)
    : ASSIST_PULL * (1 - (touch - off) / ASSIST_GRAZE);
  const wanted = clamp(off - pull, 0, off);
  // Turn so the ball's middle is `wanted` from the line, not `off`, about the same distance along.
  const turn = Math.asin(clamp(wanted / Math.hypot(along, off), -1, 1)) - Math.asin(clamp(off / Math.hypot(along, off), -1, 1));
  return yaw - side * turn;
}
