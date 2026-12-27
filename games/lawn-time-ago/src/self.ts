import { takes } from './boxes.ts';
import type { Ground } from './history.ts';
import { angleTo, collide, stepMower } from './physics.ts';
import type { Body, Drive } from './physics.ts';
import type { MowerView } from './shared.ts';
import type { Track } from './track.ts';
import { BOX_BOOST } from './tuning.ts';

/**
 * Drives your own mower straight away, before the server has heard about it.
 * The server's answer is always a little old, so it's compared with where we
 * were back then, and any difference is blended in.
 */

/** Further out than this means something happened that we couldn't know about, like a bump. */
const BIG_MISS = 4;
const KEEP_MS = 1500;
/** Boosts that differ by less than this are the same boost. */
const BOOST_SLACK = 0.3;
/** A box we took, that the server never said was gone, is back after this long. */
const GUESS_MS = 1000;

export class Self {
  body: Body;
  /** Roughly how far round the track we are. */
  s: number;
  private track: Track;
  private past: (Body & { at: number })[] = [];
  /** Where we were before the last step. */
  private from: { x: number; z: number };
  /** The boost boxes we've driven into here, and when. */
  private opened = new Map<number, number>();

  constructor(view: MowerView, track: Track, s = track.locate(view.x, view.z).s) {
    const { x, z, yaw, speed, kx, kz, drift, charge, boost, rocket, hover, hurt, how, bag } = view;
    this.body = { x, z, yaw, speed, kx, kz, drift, charge, boost, rocket, hover, hurt, how, bag };
    this.from = { x, z };
    this.track = track;
    this.s = s;
  }

  /**
   * `others` are the other mowers where they're drawn, so yours bumps off them straight away
   * instead of driving into them and being pushed out later. Returns how hard the hardest bump
   * was (closing speed), or -1 if there wasn't one.
   */
  step(drive: Drive, ground: Ground, dt: number, now: number, others: Body[] = []): number {
    this.from = { x: this.body.x, z: this.body.z };
    this.s = stepMower(this.body, drive, ground, dt, this.s);
    let hit = -1;
    for (const o of others) hit = Math.max(hit, collide(this.body, o, true));
    this.past.push({ ...this.body, at: now });
    while (this.past.length > 0 && now - this.past[0]!.at > KEEP_MS) this.past.shift();
    return hit;
  }

  /**
   * Takes any boost box the last step drove into, without waiting for the server. Only the server knows
   * what's inside, but the least it can be is the smallest boost, so that starts straight away and the
   * rest comes with its answer. `there` is a 1 for each box the server says is there. Returns whether we took one.
   */
  open(boxes: readonly { x: number; z: number }[], there: string, now: number): boolean {
    if (this.body.hurt > 0) return false;
    let took = false;
    boxes.forEach((box, i) => {
      if (there[i] !== '1' || this.took(i, now) || !takes(box, this.from, this.body)) return;
      this.opened.set(i, now);
      took = true;
    });
    if (took) {
      this.body.boost = Math.max(this.body.boost, BOX_BOOST.putt);
      this.past.at(-1)!.boost = this.body.boost;
    }
    return took;
  }

  /** Whether we've just taken this box, and the server might not have said so yet. */
  took(box: number, now: number): boolean {
    return now - (this.opened.get(box) ?? -Infinity) < GUESS_MS;
  }

  /** `then` is the moment in our own past that the server's answer is about. */
  correct(view: MowerView, then: number): void {
    const i = this.past.findIndex((p) => p.at >= then);
    const was = this.past[i];
    if (!was || i === 0) return;
    // A boost one of us had back then and the other didn't, such as a strip that was only just missed, or whatever was in a box.
    const boost = view.boost - was.boost;
    if (Math.abs(boost) > BOOST_SLACK) this.body.boost = Math.max(0, this.body.boost + boost);
    // Being hit, floating, being a rocket and the bag only ever come from the server, so what it says goes, less the time since.
    const hear = (b: Body, at: number) => {
      const since = (at - was.at) / 1000;
      b.hurt = Math.max(0, view.hurt - since);
      b.hover = Math.max(0, view.hover - since);
      b.rocket = Math.max(0, view.rocket - since);
      b.how = view.how;
      b.bag = view.bag;
    };
    hear(this.body, this.past.at(-1)!.at);
    for (const p of this.past.slice(i)) hear(p, p.at);
    const missed = Math.hypot(view.x - was.x, view.z - was.z);
    const share = missed > BIG_MISS ? 1 : 0.2;
    const fix = {
      x: (view.x - was.x) * share, z: (view.z - was.z) * share, yaw: angleTo(was.yaw, view.yaw) * share,
      speed: (view.speed - was.speed) * share, kx: (view.kx - was.kx) * share, kz: (view.kz - was.kz) * share,
    };
    for (const spot of [this.body, ...this.past.slice(i)]) {
      spot.x += fix.x;
      spot.z += fix.z;
      spot.yaw += fix.yaw;
      spot.speed += fix.speed;
      spot.kx += fix.kx;
      spot.kz += fix.kz;
      if (Math.abs(boost) > BOOST_SLACK && spot !== this.body) spot.boost = Math.max(0, spot.boost + boost);
    }
    // Put somewhere else altogether, such as back on the track: find our place again.
    if (share === 1) this.s = this.track.locate(this.body.x, this.body.z).s;
  }
}
