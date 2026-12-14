import { angleTo, isGrounded, JUMP, stepRide, stepWalk } from './physics.ts';
import type { Body } from './physics.ts';
import type { PlayerView } from './shared.ts';

/**
 * Moves your own lobster straight away, before the server has heard about it.
 * The server's answer is always a little old, so it's compared with where we
 * were back then, and any difference is blended in.
 */

/** Further out than this means something happened that we couldn't know about. */
const BIG_MISS = 3;
const KEEP_MS = 1500;

type Spot = { x: number; y: number; z: number; yaw: number; speed: number };

export class Self {
  body: Body;
  mode: 'walk' | 'ride';
  private past: (Spot & { at: number })[] = [];

  constructor(view: PlayerView, mode: 'walk' | 'ride') {
    const { x, y, z, vy, yaw, speed } = view;
    this.body = { x, y, z, vy, yaw, speed };
    this.mode = mode;
  }

  jump(): boolean {
    if (!isGrounded(this.body)) return false;
    this.body.vy = JUMP;
    return true;
  }

  step(move: [number, number], dt: number, now: number): void {
    if (this.mode === 'walk') stepWalk(this.body, move[0], move[1], dt);
    else stepRide(this.body, move[1], move[0], dt);
    const { x, y, z, yaw, speed } = this.body;
    this.past.push({ at: now, x, y, z, yaw, speed });
    while (this.past.length > 0 && now - this.past[0]!.at > KEEP_MS) this.past.shift();
  }

  /** `then` is the moment in our own past that the server's answer is about. */
  correct(view: PlayerView, then: number): void {
    const i = this.past.findIndex((p) => p.at >= then);
    const was = this.past[i];
    if (!was || i === 0) return;
    const missed = Math.hypot(view.x - was.x, view.z - was.z);
    const share = missed > BIG_MISS ? 1 : 0.2;
    const dy = view.y - was.y;
    const fix = {
      x: (view.x - was.x) * share,
      // Jumps look after themselves, unless we're on a different roof altogether.
      y: Math.abs(dy) > BIG_MISS ? dy : 0,
      z: (view.z - was.z) * share,
      yaw: angleTo(was.yaw, view.yaw) * share,
      speed: (view.speed - was.speed) * share,
    };
    for (const spot of [this.body, ...this.past.slice(i)]) {
      spot.x += fix.x;
      spot.y += fix.y;
      spot.z += fix.z;
      spot.yaw += fix.yaw;
      spot.speed += fix.speed;
    }
  }
}
