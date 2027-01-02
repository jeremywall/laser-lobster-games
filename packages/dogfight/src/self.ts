import { angleTo, drift, fly, lasts, TRICK } from './flight.ts';
import type { Plane, Stick } from './flight.ts';
import type { PlaneView } from './shared.ts';
import { BOOST_MAX } from './tuning.ts';
import type { World } from './world.ts';

/**
 * Flies your own plane straight away, before the server has heard about it. The server's answer is
 * always a little old, so it's flown on from there with everything you've done since, and any
 * difference from where you are is blended in.
 */

/** Small differences are mostly timing, so they're eased in by this much at a time. */
const EASE = 0.2;
/** Further out than this means something happened that we couldn't know about. */
const BIG_MISS = 12;
/** A trick that one of us has just begun, or nearly finished, is only a matter of timing. */
const TRICK_SLACK = 0.25;
const KEEP_MS = 1200;

interface Past { at: number; dt: number; stick: Readonly<Stick> }

const copy = (v: Plane): Plane => ({
  x: v.x, y: v.y, z: v.z, yaw: v.yaw, pitch: v.pitch, bank: v.bank, turn: v.turn, speed: v.speed, boost: v.boost, boosting: v.boosting,
  trick: v.trick, age: v.age, rest: v.rest, touch: v.touch, bumps: v.bumps, hit: v.hit,
});

/** Whether a plane is well into a trick, so it can't just be early or late for it. */
const deep = (p: Plane): boolean => p.trick !== TRICK.none && p.age > TRICK_SLACK && p.age < lasts(p.trick) - TRICK_SLACK;

export class Self {
  body: Plane;
  /** Taken down, and floating. */
  out: boolean;
  private past: Past[] = [];
  private world: World;

  constructor(view: PlaneView, world: World) {
    this.body = copy(view);
    this.out = view.out > 0;
    this.world = world;
  }

  /** Flies on by one frame. */
  step(stick: Readonly<Stick>, dt: number, now: number): void {
    this.past.push({ at: now, dt, stick });
    while (this.past.length > 0 && now - this.past[0]!.at > KEEP_MS) this.past.shift();
    this.move(this.body, stick, dt);
  }

  private move(p: Plane, stick: Readonly<Stick>, dt: number): void {
    if (this.out) drift(p, dt, this.world);
    else fly(p, stick, dt, this.world);
  }

  /** `then` is the moment in our own past that the server's answer is about. */
  correct(view: PlaneView, then: number): void {
    const there = copy(view);
    const changed = this.out !== view.out > 0;
    this.out = view.out > 0;
    for (const p of this.past) {
      // The frame `then` falls inside counts for the part after it.
      const dt = Math.min(p.dt, (p.at - then) / 1000);
      if (dt > 0) this.move(there, p.stick, dt);
    }
    const b = this.body;
    const miss = Math.hypot(there.x - b.x, there.y - b.y, there.z - b.z);
    const same = there.trick === b.trick;
    if (changed || miss > BIG_MISS || (!same && (deep(there) || deep(b)))) {
      this.body = there;
      return;
    }
    for (const key of ['x', 'y', 'z', 'turn', 'speed'] as const) b[key] += (there[key] - b[key]) * EASE;
    b.boost = Math.min(BOOST_MAX, Math.max(0, b.boost + (there.boost - b.boost) * EASE));
    // Which way is level is only the same thing when both are in the same trick.
    if (!same) return;
    for (const key of ['yaw', 'pitch', 'bank'] as const) b[key] += angleTo(b[key], there[key]) * EASE;
    if (b.trick !== TRICK.none) b.age += (there.age - b.age) * EASE;
    b.rest += (there.rest - b.rest) * EASE;
  }
}
