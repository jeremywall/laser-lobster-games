import type { Tube } from './burrito.ts';
import { bump, isOut, keepIn, onGround, step } from './physics.ts';
import type { Ball } from './physics.ts';
import type { PlayerView } from './shared.ts';
import { clamp } from './shared.ts';
import { GHOST_ROOM, GHOST_SPEED, HOP_SPEED, RADIUS, STEPS, TICK_MS } from './tuning.ts';

/**
 * Moves your own player straight away, before the server has heard about it. The server's answer is
 * always a little old, so it's compared with where we were back then, and any difference is blended in.
 * Holding on, hanging and being held are left to the server.
 */

const KEEP_MS = 1500;
/** How much of a difference is put right with each answer. */
const SHARE = 0.2;
/** Further out than this means something happened that we couldn't know about. */
const BIG_MISS = 5;
const KEYS = ['x', 'y', 'vx', 'vy'] as const;
const LONGEST = TICK_MS / 1000 / STEPS;

/** Whether it's us or the server who says where we are. */
export const isFree = (view: PlayerView, held: boolean) => view.mode === 'ghost' || (view.mode === 'in' && !view.stuck && !view.holds && !held);

export class Self {
  body: Ball;
  private nudged: number;
  private ghost: boolean;
  private past: (Pick<Ball, (typeof KEYS)[number]> & { at: number })[] = [];

  constructor(view: PlayerView) {
    this.body = { x: view.x, y: view.y, vx: view.vx, vy: view.vy, size: RADIUS, give: 1, air: view.air };
    this.nudged = view.nudged;
    this.ghost = view.mode === 'ghost';
  }

  get canHop(): boolean {
    return onGround(this.body);
  }

  hop(): void {
    this.body.vy = -HOP_SPEED;
    this.body.air = 1;
  }

  /** `others` are the balls we can bump into, wherever they're drawn. We only move ourselves. */
  step(push: [number, number], tube: Tube, others: readonly Ball[], dt: number, now: number): void {
    if (this.ghost) this.float(push, tube, dt);
    else {
      for (let left = dt; left > 1e-5; left -= LONGEST) {
        const small = Math.min(LONGEST, left);
        step(this.body, push[0], tube, small);
        for (const other of others) bump(this.body, { ...other });
        keepIn(this.body, tube);
      }
    }
    const { x, y, vx, vy } = this.body;
    this.past.push({ at: now, x, y, vx, vy });
    while (this.past.length > 0 && now - this.past[0]!.at > KEEP_MS) this.past.shift();
  }

  private float([x, y]: [number, number], tube: Tube, dt: number): void {
    const b = this.body;
    const [sin, cos] = [Math.sin(tube.tilt), Math.cos(tube.tilt)];
    const speed = 1 - Math.exp(-8 * dt);
    b.vx += ((x * cos + y * sin) * GHOST_SPEED - b.vx) * speed;
    b.vy += ((y * cos - x * sin) * GHOST_SPEED - b.vy) * speed;
    b.x = clamp(b.x + b.vx * dt, tube.left - GHOST_ROOM[0], tube.right + GHOST_ROOM[0]);
    b.y = clamp(b.y + b.vy * dt, -GHOST_ROOM[1], GHOST_ROOM[1]);
  }

  /** Jumps straight to where the server says. */
  reset(view: PlayerView): void {
    Object.assign(this.body, { x: view.x, y: view.y, vx: view.vx, vy: view.vy, air: view.air });
    this.nudged = view.nudged;
    this.ghost = view.mode === 'ghost';
    this.past = [];
  }

  /** `then` is the moment in our own past that the server's answer is about. */
  correct(view: PlayerView, then: number, tube: Tube): void {
    const i = this.past.findIndex((p) => p.at >= then);
    const was = this.past[i];
    if (!was || i === 0) return;
    if (Math.hypot(view.x - was.x, view.y - was.y) > BIG_MISS || (view.mode === 'ghost') !== this.ghost) {
      this.reset(view);
      return;
    }
    // A nudge is news to us, so take on all of that speed at once.
    const flung = view.nudged !== this.nudged;
    this.nudged = view.nudged;
    const spots = [this.body, ...this.past.slice(i)];
    for (const key of KEYS) {
      const fix = (view[key] - was[key]) * (flung && key.startsWith('v') ? 1 : SHARE);
      for (const spot of spots) spot[key] += fix;
    }
    if (!this.ghost && !isOut(this.body, tube)) keepIn(this.body, tube);
  }
}
