import { angleTo, brush, stepGull } from './physics.ts';
import type { Body, Fly } from './physics.ts';
import type { GullView } from './shared.ts';
import { SNACKS } from './snacks.ts';

/**
 * Flies your own gull straight away, before the server has heard about it. The server's answer is always a little old, so
 * it's compared with where we were back then, and any difference is blended in. Based on Lawn Time Ago's.
 */

/** Further out than this means something happened that we couldn't know about, like bouncing off somebody. */
const BIG_MISS = 5;
const KEEP_MS = 1500;

export const loadOf = (view: Pick<GullView, 'held'>) => (view.held < 0 ? 0 : SNACKS[view.held]!.weight);

export class Self {
  body: Body;
  private past: (Body & { at: number })[] = [];

  constructor(view: GullView) {
    const { x, y, z, yaw, speed, vy, tumble, sway } = view;
    this.body = { x, y, z, yaw, speed, vy, tumble, sway, load: loadOf(view) };
  }

  /** `others` are the other gulls where they're drawn, so yours slides off them straight away. */
  step(fly: Fly, dt: number, now: number, others: Body[] = []): void {
    stepGull(this.body, fly, dt);
    // The server does this once a tick, so do the same amount over the same time.
    if (dt > 0) for (const o of others) brush(this.body, o, true);
    this.past.push({ ...this.body, at: now });
    while (this.past.length > 0 && now - this.past[0]!.at > KEEP_MS) this.past.shift();
  }

  /** `then` is the moment in our own past that the server's answer is about. */
  correct(view: GullView, then: number): void {
    const i = this.past.findIndex((p) => p.at >= then);
    const was = this.past[i];
    if (!was || i === 0) return;
    const load = loadOf(view);
    const missed = Math.hypot(view.x - was.x, view.y - was.y, view.z - was.z);
    // Being bumped only comes from the server, and so does bouncing off somebody.
    const share = missed > BIG_MISS || (view.tumble > 0) !== (was.tumble > 0) || Math.abs(view.vy - was.vy) > 12 ? 1 : 0.2;
    const fix = {
      x: (view.x - was.x) * share, y: (view.y - was.y) * share, z: (view.z - was.z) * share, yaw: angleTo(was.yaw, view.yaw) * share,
      speed: (view.speed - was.speed) * share, vy: (view.vy - was.vy) * share, sway: angleTo(was.sway, view.sway) * share,
    };
    for (const spot of [...this.past.slice(i), Object.assign(this.body, { at: this.past.at(-1)!.at })]) {
      spot.x += fix.x;
      spot.y += fix.y;
      spot.z += fix.z;
      spot.yaw += fix.yaw;
      spot.speed += fix.speed;
      spot.vy += fix.vy;
      spot.sway += fix.sway;
      spot.load = load;
      spot.tumble = Math.max(0, view.tumble - (spot.at - was.at) / 1000);
    }
  }
}
