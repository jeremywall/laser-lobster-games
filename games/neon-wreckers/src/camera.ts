import { bowlAt, ceilingAt, solidAt, WALL_RADIUS } from './arena.ts';
import { angleTo, clamp } from './physics.ts';
import type { Body } from './physics.ts';

/** Follows your car from behind. Plain numbers, so the tests can run it. */

const BACK = 9.5;
const UP = 4.1;
/** The closest it comes in when there's a wall behind. It goes up as it does, to look over the car instead of into it. */
const CLOSE = 3.6;
const LIFT = 2.4;
/** It looks at a point this far ahead of the car. */
const AHEAD = 8;

/** How far above the car's wheels it is, this far back. */
const heightAt = (back: number, far: number) => 1.6 + ((UP - 1.6) * back) / far + LIFT * (1 - back / far);

export class Chase {
  x = 0;
  y = 0;
  z = 0;
  lookX = 0;
  lookY = 0;
  lookZ = 0;
  private yaw = 0;
  private back = BACK;
  private height = 0;
  private started = false;

  /** Jumps straight to the car, such as when it comes back somewhere else. */
  reset(): void {
    this.started = false;
  }

  follow(c: Body, dt: number): void {
    // Behind where it's going rather than where it points, so a drift shows the car's side.
    const speed = Math.hypot(c.vx, c.vz);
    const ahead = c.vx * Math.sin(c.yaw) + c.vz * Math.cos(c.yaw);
    const going = speed > 8 && ahead > 0 ? c.yaw + clamp(angleTo(c.yaw, Math.atan2(c.vx, c.vz)), -0.5, 0.5) * 0.6 : c.yaw;
    const first = !this.started;
    if (first) {
      this.yaw = going;
      this.height = c.y;
      this.back = BACK;
      this.started = true;
    }
    this.yaw += angleTo(this.yaw, going) * (1 - Math.exp(-dt * 6));
    this.height += (c.y - this.height) * (1 - Math.exp(-dt * 9));
    const sx = Math.sin(this.yaw);
    const sz = Math.cos(this.yaw);

    // Come in closer rather than go through a wall, a pillar or the loop road.
    const far = BACK + Math.min(1, speed / 46) * 2.5;
    let clear = far;
    for (let d = CLOSE; d <= far; d += 0.75) {
      const x = c.x - sx * d;
      const z = c.z - sz * d;
      const y = this.height + heightAt(d, far);
      if (Math.hypot(x, z) < WALL_RADIUS - 0.5 && !solidAt(x, Math.min(y, ceilingAt(x, z, c.y) - 0.5), z)) continue;
      clear = Math.max(CLOSE, d - 0.75);
      break;
    }
    // In at once, and back out gently.
    this.back = clear < this.back ? clear : this.back + (clear - this.back) * (1 - Math.exp(-dt * 3));
    this.x = c.x - sx * this.back;
    this.z = c.z - sz * this.back;
    const roof = ceilingAt(this.x, this.z, c.y) - 0.5;
    const want = Math.max(bowlAt(Math.hypot(this.x, this.z)) + 1.2, this.height + heightAt(this.back, far));
    const y = Math.min(want, roof);
    this.y = first || y < this.y && roof < this.y ? y : this.y + (y - this.y) * (1 - Math.exp(-dt * 12));
    this.lookX = c.x + sx * AHEAD;
    this.lookY = this.height + 1.3;
    this.lookZ = c.z + sz * AHEAD;
  }
}
