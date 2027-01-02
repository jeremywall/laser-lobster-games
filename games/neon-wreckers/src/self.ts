import { angleTo, clamp, collide, stepCar } from './physics.ts';
import type { Body, Drive } from './physics.ts';
import type { CarView } from './shared.ts';
import { GENTLE, STEP_S } from './tuning.ts';

/**
 * Drives your own car straight away, before the server has heard about it. The server's answer
 * is always a little old, so it's driven on from there with everything you've done since, and any
 * difference from where you are is blended in.
 */

/** Small differences are mostly timing, so they're eased in by this much at a time. */
const EASE = 0.2;
/** Further out, or faster, than this means something happened that we couldn't know about, like a ram. */
const BIG_MISS = 4;
const BIG_KICK = 9;
const KEEP_MS = 1200;

interface Past { at: number; dt: number; drive: Drive; others: readonly Body[] }

const copy = (v: Body): Body => ({
  x: v.x, y: v.y, z: v.z, vx: v.vx, vy: v.vy, vz: v.vz, yaw: v.yaw, roll: v.roll, spin: v.spin, roof: v.roof, air: v.air,
  turbo: v.turbo, boosting: v.boosting, drifting: v.drifting, slip: v.slip, pullX: v.pullX, pullZ: v.pullZ,
});

export class Self {
  body: Body;
  private past: Past[] = [];

  constructor(view: CarView) {
    this.body = copy(view);
  }

  /**
   * Drives on by one frame. `others` are the other cars where they're drawn, so yours bumps off
   * them straight away. Returns how hard the hardest bump was, or 0.
   */
  step(drive: Drive, dt: number, now: number, others: readonly Body[]): number {
    this.past.push({ at: now, dt, drive, others });
    while (this.past.length > 0 && now - this.past[0]!.at > KEEP_MS) this.past.shift();
    return run(this.body, drive, dt, others);
  }

  /** `then` is the moment in our own past that the server's answer is about. Returns how far off we were. */
  correct(view: CarView, then: number): number {
    const there = copy(view);
    for (const p of this.past) {
      // The frame `then` falls inside counts for the part after it.
      const dt = Math.min(p.dt, (p.at - then) / 1000);
      if (dt > 0) run(there, p.drive, dt, p.others);
    }
    const b = this.body;
    // Only the server knows about these.
    b.pullX = there.pullX;
    b.pullZ = there.pullZ;
    b.slip = there.slip;
    const miss = Math.hypot(there.x - b.x, there.y - b.y, there.z - b.z);
    const kick = Math.hypot(there.vx - b.vx, there.vz - b.vz);
    if (miss > BIG_MISS || kick > BIG_KICK || (there.roof > 0) !== (b.roof > 0) || Math.abs(there.spin - b.spin) > 1) {
      this.body = there;
      return miss;
    }
    const mix = (key: 'x' | 'y' | 'z' | 'vx' | 'vy' | 'vz') => { b[key] += (there[key] - b[key]) * EASE; };
    mix('x');
    mix('z');
    mix('vx');
    mix('vz');
    // Up and down only when both agree about being off the ground, or a car would sink or hover.
    if ((there.air > 0) === (b.air > 0)) {
      mix('y');
      mix('vy');
    }
    b.yaw += angleTo(b.yaw, there.yaw) * EASE;
    b.turbo = clamp(b.turbo + (there.turbo - b.turbo) * EASE, 0, 100);
    return miss;
  }
}

function run(b: Body, drive: Drive, dt: number, others: readonly Body[]): number {
  let hit = 0;
  // Small steps, however slow the frames are, so it drives like the server does.
  for (let left = dt; left > 1e-6; left -= STEP_S) {
    stepCar(b, drive, Math.min(left, STEP_S));
    for (const o of others) {
      const crash = collide(b, o, true);
      if (crash && crash.closing > GENTLE) hit = Math.max(hit, crash.closing);
    }
  }
  return hit;
}
