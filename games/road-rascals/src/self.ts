import { angleTo, collide, stepKart } from './physics.ts';
import type { Body, Effects } from './physics.ts';
import type { KartView } from './shared.ts';

/**
 * Drives your own kart straight away, before the server has heard about it.
 * The server's answer is always a little old, so it's compared with where we
 * were back then, and any difference is blended in.
 */

/** Further out than this means something happened that we couldn't know about, like a bump. */
const BIG_MISS = 4;
const KEEP_MS = 1500;

type Spot = { x: number; z: number; yaw: number; speed: number; kx: number; kz: number };

export class Self {
  body: Body;
  fx: Effects;
  /** Where on the track we are, to speed up finding it. */
  near: number | undefined;
  private past: (Spot & { at: number })[] = [];

  constructor(view: KartView) {
    const { x, z, yaw, speed, kx, kz } = view;
    this.body = { x, z, yaw, speed, kx, kz };
    this.fx = { boost: view.boost, slip: view.slip };
  }

  /**
   * `others` are the other karts where they're drawn, so your kart bumps off them straight away
   * instead of driving into them and being pushed out later. Returns how hard the hardest bump
   * was (closing speed), or -1 if there wasn't one.
   */
  step(drive: [number, number], dt: number, now: number, others: Body[] = []): number {
    const spot = stepKart(this.body, drive[1], drive[0], this.fx, dt, this.near);
    this.near = spot.s;
    this.fx.boost = Math.max(0, this.fx.boost - dt);
    this.fx.slip = Math.max(0, this.fx.slip - dt);
    let hit = -1;
    for (const o of others) hit = Math.max(hit, collide(this.body, o, true));
    const { x, z, yaw, speed } = this.body;
    this.past.push({ at: now, x, z, yaw, speed, kx: this.body.kx ?? 0, kz: this.body.kz ?? 0 });
    while (this.past.length > 0 && now - this.past[0]!.at > KEEP_MS) this.past.shift();
    return hit;
  }

  /** `then` is the moment in our own past that the server's answer is about. */
  correct(view: KartView, then: number): void {
    // Boosts and spins come from the server, which knows about boxes and bananas.
    if (Math.abs(view.boost - this.fx.boost) > 0.3) this.fx.boost = view.boost;
    if (Math.abs(view.slip - this.fx.slip) > 0.3) this.fx.slip = view.slip;
    const i = this.past.findIndex((p) => p.at >= then);
    const was = this.past[i];
    if (!was || i === 0) return;
    const missed = Math.hypot(view.x - was.x, view.z - was.z);
    const share = missed > BIG_MISS ? 1 : 0.2;
    const fix = {
      x: (view.x - was.x) * share,
      z: (view.z - was.z) * share,
      yaw: angleTo(was.yaw, view.yaw) * share,
      speed: (view.speed - was.speed) * share,
      kx: (view.kx - was.kx) * share,
      kz: (view.kz - was.kz) * share,
    };
    this.body.kx = (this.body.kx ?? 0) + fix.kx;
    this.body.kz = (this.body.kz ?? 0) + fix.kz;
    for (const spot of [this.body, ...this.past.slice(i)]) {
      spot.x += fix.x;
      spot.z += fix.z;
      spot.yaw += fix.yaw;
      spot.speed += fix.speed;
    }
    for (const spot of this.past.slice(i)) {
      spot.kx += fix.kx;
      spot.kz += fix.kz;
    }
    this.near = undefined;
  }
}
