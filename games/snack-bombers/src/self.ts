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
/** The server might still think we're in a nest for this long after we've flapped off it. */
const LEFT_MS = 250;

export const loadOf = (view: Pick<GullView, 'held'>) => (view.held < 0 ? 0 : SNACKS[view.held]!.weight);

export class Self {
  body: Body;
  private past: (Body & { at: number })[] = [];
  /** When we last flapped off a nest, by our own clock. */
  private left = -Infinity;

  constructor(view: GullView) {
    const { x, y, z, yaw, speed, vy, tumble, sway, soak, sticky, tangle, spin, sit } = view;
    this.body = { x, y, z, yaw, speed, vy, tumble, sway, soak, sticky, tangle, spin, sit, load: loadOf(view) };
  }

  /** `others` are the other gulls where they're drawn, so yours slides off them straight away. `sea` is seconds since the big wave's horn. */
  step(fly: Fly, dt: number, now: number, others: Body[] = [], sea = -1): void {
    const sat = this.body.sit;
    stepGull(this.body, fly, dt, sea);
    if (sat >= 0 && this.body.sit < 0) this.left = now;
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
    if (view.sit >= 0 && was.sit < 0 && then - this.left < LEFT_MS) return;
    const load = loadOf(view);
    const missed = Math.hypot(view.x - was.x, view.y - was.y, view.z - was.z);
    // Being bumped only comes from the server, and so does bouncing off somebody, and landing in a nest.
    const landed = (view.sit >= 0) !== (was.sit >= 0);
    const share = missed > BIG_MISS || landed || (view.tumble > 0) !== (was.tumble > 0) || (view.tangle > 0) !== (was.tangle > 0) || Math.abs(view.vy - was.vy) > 12 ? 1 : 0.2;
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
      const since = (spot.at - was.at) / 1000;
      spot.tumble = Math.max(0, view.tumble - since);
      spot.tangle = Math.max(0, view.tangle - since);
      spot.soak = Math.max(0, view.soak - since);
      // This one waits for the tumbling to be over.
      spot.sticky = Math.max(0, view.sticky - Math.max(0, since - view.tumble - view.tangle));
      spot.spin = view.spin;
      // We might have flapped off since then, which we know before the server does.
      if (landed) spot.sit = view.sit;
    }
  }
}
