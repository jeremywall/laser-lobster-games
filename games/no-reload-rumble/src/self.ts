import type { Arena } from './arena.ts';
import { isGrounded, JUMP, stepWalk } from './physics.ts';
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

type Spot = { x: number; y: number; z: number; at: number };

export class Self {
  body: Body;
  gliding: boolean;
  private arena: Arena;
  private past: Spot[] = [];

  constructor(arena: Arena, view: PlayerView) {
    const { x, y, z, vy } = view;
    this.arena = arena;
    this.body = { x, y, z, vy };
    this.gliding = view.gliding;
  }

  jump(): boolean {
    if (this.gliding || !isGrounded(this.arena, this.body)) return false;
    this.body.vy = JUMP;
    return true;
  }

  step(move: [number, number], dt: number, now: number): void {
    if (stepWalk(this.arena, this.body, move[0], move[1], dt, this.gliding)) this.gliding = false;
    const { x, y, z } = this.body;
    this.past.push({ at: now, x, y, z });
    while (this.past.length > 0 && now - this.past[0]!.at > KEEP_MS) this.past.shift();
  }

  /** `then` is the moment in our own past that the server's answer is about. */
  correct(view: PlayerView, then: number): void {
    if (!view.gliding) this.gliding = false;
    const i = this.past.findIndex((p) => p.at >= then);
    const was = this.past[i];
    if (!was || i === 0) return;
    const missed = Math.hypot(view.x - was.x, view.z - was.z);
    const share = missed > BIG_MISS ? 1 : 0.2;
    const dy = view.y - was.y;
    const fix = {
      x: (view.x - was.x) * share,
      // Jumps look after themselves, unless we're somewhere else altogether, or still floating down.
      y: Math.abs(dy) > BIG_MISS || view.gliding ? dy * share : 0,
      z: (view.z - was.z) * share,
    };
    for (const spot of [this.body, ...this.past.slice(i)]) {
      spot.x += fix.x;
      spot.y += fix.y;
      spot.z += fix.z;
    }
  }
}
