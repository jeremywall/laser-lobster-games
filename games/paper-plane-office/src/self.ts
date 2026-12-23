import { angleTo, brush, stepPlane } from './physics.ts';
import type { Air, Office } from './office.ts';
import type { Body, Fly } from './physics.ts';
import type { PlaneView } from './shared.ts';

/**
 * Flies your own plane straight away, before the server has heard about it. The server's answer is always a little old, so
 * it's compared with where we were back then, and any difference is blended in. Based on Snack Bombers'.
 */

/** Further out than this means something happened that we couldn't know about, like being printed again. */
const BIG_MISS = 5;
const KEEP_MS = 1500;

export const bodyOf = ({ fold, x, y, z, yaw, pitch, speed, vy, wx, wy, wz, stalled, flung, crumple, soggy, heavy }: PlaneView): Body =>
  ({ fold, x, y, z, yaw, pitch, speed, vy, wx, wy, wz, stalled, flung, crumple, soggy, heavy });

export class Self {
  body: Body;
  private past: (Body & { at: number })[] = [];

  constructor(view: PlaneView) {
    this.body = bodyOf(view);
  }

  /** `others` are the other planes where they're drawn, so yours slides off them straight away, and `flips` and `gusts` are the air (see stepPlane). Says how hard you bumped. */
  step(office: Office, fly: Fly, dt: number, now: number, others: Body[] = [], flips = 0, gusts: readonly Air[] = []): number {
    const hard = stepPlane(office, this.body, fly, dt, flips, gusts);
    if (dt > 0) for (const o of others) brush(this.body, o, true);
    this.past.push({ ...this.body, at: now });
    while (this.past.length > 0 && now - this.past[0]!.at > KEEP_MS) this.past.shift();
    return hard;
  }

  /** `then` is the moment in our own past that the server's answer is about. */
  correct(view: PlaneView, then: number): void {
    // Only the server knows when you're crumpled, soaked or clipped.
    Object.assign(this.body, { crumple: view.crumple, soggy: view.soggy, heavy: view.heavy });
    const i = this.past.findIndex((p) => p.at >= then);
    const was = this.past[i];
    if (!was || i === 0) return;
    const missed = Math.hypot(view.x - was.x, view.y - was.y, view.z - was.z);
    const share = missed > BIG_MISS ? 1 : 0.2;
    const keys = ['x', 'y', 'z', 'pitch', 'speed', 'vy', 'wx', 'wy', 'wz'] as const;
    const fix = keys.map((key) => (view[key] - was[key]) * share);
    const turn = angleTo(was.yaw, view.yaw) * share;
    for (const spot of [...this.past.slice(i), Object.assign(this.body, { at: this.past.at(-1)!.at })]) {
      keys.forEach((key, k) => { spot[key] += fix[k]!; });
      spot.yaw += turn;
      if (share === 1) spot.stalled = view.stalled;
    }
  }
}
