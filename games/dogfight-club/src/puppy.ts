import type { DrawnPlane } from '@lobster/dogfight/client';
import { TRICK } from '@lobster/dogfight/flight';

/** What one puppy's doing, and its plane's flaps. It's all only for show. */

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const short = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** It barks for this long when it gets somebody. */
const BARKS = 1.1;
/** It watches the nearest plane within this, and otherwise looks about. */
const WATCHES = 110;

export class Puppy {
  /** So they don't all move together. */
  readonly phase: number;
  /** How far the plane's turning right, and pulling up, about -1 to 1. */
  turn = 0;
  pull = 0;
  /** How its head's turned: left, up, and leaning right. */
  look = 0;
  up = 0;
  lean = 0;
  /** How far its mouth's open, and how big its "Woof!" is, 0 to 1. */
  bark = 0;
  woof = 0;
  /** Which exhaust puffed last. */
  left = false;
  private score: number | null = null;
  private barkedAt = -Infinity;
  private pitch = 0;
  private glance = 0;
  private glanceIn = 0;

  constructor(phase: number) {
    this.phase = phase;
  }

  step({ id, plane: p }: DrawnPlane, everyone: readonly DrawnPlane[], dt: number, time: number): void {
    if (p.score > (this.score ?? p.score)) this.barkedAt = time;
    this.score = p.score;
    const t = (time - this.barkedAt) / BARKS;
    // Two woofs.
    this.bark = t < 1 ? Math.abs(Math.sin(t * Math.PI * 2)) : 0;
    this.woof = t < 1 ? Math.min(1, t * 8, (1 - t) * 6) : 0;

    const climbing = dt > 0 ? short(p.pitch - this.pitch) / dt : 0;
    this.pitch = p.pitch;
    const rolling = p.trick === TRICK.left ? -1 : p.trick === TRICK.right ? 1 : 0;
    this.turn += (clamp(rolling || p.turn, -1, 1) - this.turn) * ease(10, dt);
    this.pull += (clamp(p.trick === TRICK.loop ? 1 : climbing * 0.7, -1, 1) - this.pull) * ease(8, dt);

    // --- Looking round ---
    this.glanceIn -= dt;
    if (this.glanceIn <= 0) {
      this.glanceIn = 0.8 + Math.random() * 2.2;
      this.glance = Math.random() < 0.35 ? 0 : (Math.random() - 0.5) * 2;
    }
    let [yaw, up, nearest] = [this.glance, 0, WATCHES];
    for (const { id: other, plane: o } of everyone) {
      const far = Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z);
      if (other === id || o.out > 0 || far >= nearest || far < 1) continue;
      nearest = far;
      yaw = clamp(short(Math.atan2(o.x - p.x, o.z - p.z) - p.yaw), -1.15, 1.15);
      up = clamp(Math.asin((o.y - p.y) / far) - p.pitch, -0.3, 0.45);
    }
    // Into the turn, and up to bark.
    this.look += (clamp(yaw - this.turn * 0.35, -1.25, 1.25) * (1 - this.bark * 0.5) - this.look) * ease(6, dt);
    this.up += (up + this.bark * 0.4 - this.up) * ease(14, dt);
    this.lean += (this.turn * 0.38 - this.lean) * ease(7, dt);
  }
}
