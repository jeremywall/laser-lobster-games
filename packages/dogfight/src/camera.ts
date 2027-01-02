import { angleTo, clamp, share, TRICK } from './flight.ts';
import type { Plane } from './flight.ts';
import { CLIMB, SPEED } from './tuning.ts';
import { onGround, touching } from './world.ts';
import type { World } from './world.ts';

/**
 * Follows your plane from behind. It never rolls over with the plane, so nobody feels sick: in a
 * loop it waits behind where the loop began and watches you go round. Plain numbers, so the tests
 * can run it.
 */

const BACK = 13;
const UP = 4.2;
/** It looks at a point this far ahead of the plane. */
const AHEAD = 22;
/** Boosting lets the plane get this much further ahead. */
const STRETCH = 3.5;
/** In a loop it's this much further back, and looks this far toward the plane. */
const LOOP_BACK = 9;
const LOOP_LOOK = 0.6;
/** Once you're taken down it goes slowly round what's left of your plane, in radians a second, a bit further back, with it low on the screen to leave room for the words. */
const WATCH = { round: 0.22, back: 6, over: 2.5 } as const;
/** How much of the plane's climb it follows, and how much of its lean. */
const TILT = 0.75;
const LEAN = 0.13;
/** How close it gets to the ground and obstacles. */
const SIZE = 1.5;

export class Chase {
  x = 0;
  y = 0;
  z = 0;
  lookX = 0;
  lookY = 0;
  lookZ = 0;
  /** How far it's leaning to the right. */
  lean = 0;
  private world: World;
  private yaw = 0;
  private pitch = 0;
  private back = BACK;
  /** What it follows: the plane, or where its loop began. */
  private on = { x: 0, y: 0, z: 0 };
  /** 1 in a loop and 0 out of one, eased. */
  private loop = 0;
  /** 1 once it's watching, and 0 while you fly, eased. */
  private watch = 0;
  private started = false;

  constructor(world: World) {
    this.world = world;
  }

  /** Jumps straight to the plane, such as when it's somewhere else. */
  reset(): void {
    this.started = false;
  }

  /** `out` is when you've been taken down, and it's what's left that it follows. */
  follow(p: Plane, dt: number, out = false): void {
    const looping = p.trick === TRICK.loop;
    if (!this.started) {
      this.started = true;
      this.yaw = p.yaw;
      this.pitch = p.pitch;
      this.back = BACK;
      this.lean = 0;
      this.loop = 0;
      this.watch = 0;
      this.on = { x: p.x, y: p.y, z: p.z };
    }
    // A skim that turns a plane round a lot is followed more slowly than steering is.
    const swing = angleTo(this.yaw, p.yaw);
    this.yaw = angleTo(0, this.yaw + (out ? WATCH.round * dt : clamp(swing * share(7, dt), -2.6 * dt, 2.6 * dt)));
    this.watch += ((out ? 1 : 0) - this.watch) * share(3, dt);
    this.pitch += (clamp(p.pitch, -CLIMB.most, CLIMB.most) - this.pitch) * share(5, dt);
    this.lean += (clamp(p.bank, -1.2, 1.2) * LEAN - this.lean) * share(4, dt);
    this.loop += ((looping ? 1 : 0) - this.loop) * share(looping ? 6 : 3, dt);
    // In a loop it stays put, and drifts on toward where the plane will come out. Out of one it catches up.
    const catchUp = looping ? share(0.5, dt) : 1 - this.loop * (1 - share(9, dt));
    for (const k of ['x', 'y', 'z'] as const) this.on[k] += (p[k] - this.on[k]) * catchUp;

    const fast = clamp((p.speed - SPEED.cruise) / (SPEED.boost - SPEED.cruise), -0.6, 1);
    this.back += (BACK + fast * STRETCH + (looping ? LOOP_BACK : out ? WATCH.back : 0) - this.back) * share(looping ? 5 : 3, dt);
    const tilt = this.pitch * TILT;
    const [sx, sz] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    let x = this.on.x - sx * Math.cos(tilt) * this.back;
    let y = this.on.y - Math.sin(tilt) * this.back + UP;
    let z = this.on.z - sz * Math.cos(tilt) * this.back;
    // Out of anything solid. Twice, for where an obstacle meets the ground.
    for (let i = 0; i < 2; i++) {
      for (const o of this.world.obstacles) {
        const t = touching(o, x, y, z, SIZE);
        if (t) [x, y, z] = [x + t.nx * t.deep, y + t.ny * t.deep, z + t.nz * t.deep];
      }
      const t = onGround(this.world, x, y, z, SIZE);
      if (t) y = this.world.groundAt(x, z) + SIZE;
    }
    [this.x, this.y, this.z] = [x, y, z];

    const look = Math.max(this.loop * LOOP_LOOK, this.watch);
    const ahead = (from: number, way: number, plane: number) => (from + way * AHEAD) * (1 - look) + plane * look;
    this.lookX = ahead(this.on.x, sx * Math.cos(this.pitch), p.x);
    this.lookY = ahead(this.on.y, Math.sin(this.pitch), p.y) + 0.6 + this.watch * WATCH.over;
    this.lookZ = ahead(this.on.z, sz * Math.cos(this.pitch), p.z);
  }
}
