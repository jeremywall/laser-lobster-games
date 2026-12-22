import { angleTo } from './house.ts';
import type { Mansion, Openings } from './house.ts';
import { step } from './physics.ts';
import type { Body } from './physics.ts';
import type { PlayerView } from './shared.ts';

/**
 * Moves your own player straight away, before the server has heard about it.
 * The server's answer is always a little old, so it's compared with where we
 * were back then, and any difference is blended in.
 */

/** Further out than this means something happened that we couldn't know about. */
const BIG_MISS = 3;
const KEEP_MS = 1500;

export class Self {
  body: Body;
  private readonly mansion: Mansion;
  private past: (Body & { at: number })[] = [];

  constructor(view: PlayerView, mansion: Mansion) {
    this.mansion = mansion;
    this.body = { x: view.x, z: view.z, yaw: view.yaw };
  }

  step(move: readonly [number, number], dt: number, now: number, speed: number, openings: Openings): void {
    step(this.mansion, this.body, move[0], move[1], dt, speed, openings);
    this.past.push({ at: now, ...this.body });
    while (this.past.length > 0 && now - this.past[0]!.at > KEEP_MS) this.past.shift();
  }

  /** Jumps straight to where the server says, such as at the start of a round. */
  reset(view: PlayerView): void {
    this.body = { x: view.x, z: view.z, yaw: view.yaw };
    this.past = [];
  }

  /** `then` is the moment in our own past that the server's answer is about. Returns false for a big miss. */
  correct(view: PlayerView, then: number): boolean {
    const i = this.past.findIndex((p) => p.at >= then);
    const was = this.past[i];
    if (!was || i === 0) return true;
    const missed = Math.hypot(view.x - was.x, view.z - was.z);
    if (missed > BIG_MISS) return false;
    const share = 0.2;
    const fix = { x: (view.x - was.x) * share, z: (view.z - was.z) * share, yaw: angleTo(was.yaw, view.yaw) * share };
    for (const spot of [this.body, ...this.past.slice(i)]) {
      spot.x += fix.x;
      spot.z += fix.z;
      spot.yaw += fix.yaw;
    }
    return true;
  }
}
