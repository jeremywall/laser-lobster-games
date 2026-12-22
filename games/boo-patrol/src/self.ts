import { angleTo } from './hotel.ts';
import { speedOf, stepWalk } from './physics.ts';
import type { Body, Ground } from './physics.ts';
import type { PlayerView } from './shared.ts';
import type { Level } from './upgrades.ts';

/**
 * Moves your own player straight away, before the server has heard about it.
 * The server's answer is always a little old, so it's compared with where we
 * were back then, and any difference is blended in. (Copied from Statue Sneak.)
 */

/** Further out than this means something happened that we couldn't know about, like a new try at the floor. */
const BIG_MISS = 3;
const KEEP_MS = 1500;

type Spot = { x: number; z: number; yaw: number };

export class Self {
  body: Body;
  private past: (Spot & { at: number })[] = [];

  constructor(view: PlayerView) {
    this.body = { x: view.x, z: view.z, yaw: view.yaw };
  }

  /** `aim` is where the beam points, or null while it's off. */
  step(ground: Ground, move: [number, number], dt: number, now: number, carrying: boolean, aim: number | null, shoes: Level): void {
    stepWalk(ground, this.body, move[0], move[1], dt, speedOf(carrying, aim !== null, shoes), aim);
    const { x, z, yaw } = this.body;
    this.past.push({ at: now, x, z, yaw });
    while (this.past.length > 0 && now - this.past[0]!.at > KEEP_MS) this.past.shift();
  }

  /** Jumps straight to where the server says. */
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
