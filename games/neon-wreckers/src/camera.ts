import { bowlAt, bowlSlope, ceilingAt, RIM_RADIUS, solidAt } from './arena.ts';
import { angleTo, clamp, flatSpeed, tipOf } from './physics.ts';
import type { Body } from './physics.ts';

/** Follows your car from behind. Plain numbers, so the tests can run it. */

const BACK = 9.5;
const UP = 4.1;
/** The closest it comes in when there's a wall behind. It goes up as it does, to look over the car instead of into it. */
const CLOSE = 3.6;
const LIFT = 2.4;
/** It looks at a point this far ahead of the car. */
const AHEAD = 8;
/** It never goes further out than this, so it can't go through the rim. */
const OUTER = RIM_RADIUS - 3;
/** On the way up the steep part it goes this much higher, to look down on the car and the rim rather than up at the sky. */
const CLIMB_LIFT = 5;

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
  /** How steep the bowl is under the car, eased. */
  private steep = 0;
  private started = false;

  /** Jumps straight to the car, such as when it comes back somewhere else. */
  reset(): void {
    this.started = false;
  }

  follow(c: Body, dt: number): void {
    const tip = tipOf(c);
    // Behind where it's going rather than where it points, so a drift shows the car's side.
    const [vx, vz] = flatSpeed(c);
    const speed = Math.hypot(vx, vz);
    const ahead = vx * Math.sin(c.yaw) + vz * Math.cos(c.yaw);
    const going = speed > 8 && ahead > 0 && tip.sin < 0.5 ? c.yaw + clamp(angleTo(c.yaw, Math.atan2(vx, vz)), -0.5, 0.5) * 0.6 : c.yaw;
    const first = !this.started;
    if (first) {
      this.yaw = going;
      this.height = c.y;
      this.back = BACK;
      this.steep = tip.sin;
      this.started = true;
    }
    const ease = (rate: number) => 1 - Math.exp(-dt * rate);
    this.yaw += angleTo(this.yaw, going) * ease(6);
    this.steep += (tip.sin - this.steep) * ease(6);
    const steep = this.steep;
    // It keeps up better over the rim, where cars go up and down fast.
    this.height += (c.y - this.height) * ease(9 + steep * 20);
    const sx = Math.sin(this.yaw);
    const sz = Math.cos(this.yaw);
    /** How much it's looking out of the arena, and into it. */
    const out = Math.max(0, sx * tip.rx + sz * tip.rz) * steep;
    const into = Math.max(0, -sx * tip.rx - sz * tip.rz) * steep;

    /** Where it would be this far back. Where the rim's in the way it goes up instead. */
    const far = BACK + Math.min(1, speed / 46) * 2.5;
    const place = (back: number): { x: number; y: number; z: number } => {
      let x = c.x - sx * back;
      let z = c.z - sz * back;
      const r = Math.hypot(x, z);
      if (r > OUTER) {
        x *= OUTER / r;
        z *= OUTER / r;
      }
      const lost = Math.max(0, back - Math.hypot(x - c.x, z - c.z));
      return { x, y: this.height + heightAt(back, far) + CLIMB_LIFT * out + lost * 0.9, z };
    };

    // Come in closer rather than go through a wall, a pillar or a raised road.
    let clear = far;
    for (let d = CLOSE; d <= far; d += 0.75) {
      const { x, y, z } = place(d);
      const low = floorAt(x, z);
      if (!solidAt(x, Math.min(Math.max(y, low), ceilingAt(x, z, c.y) - 0.5), z)) continue;
      clear = Math.max(CLOSE, d - 0.75);
      break;
    }
    // In at once, and back out gently.
    this.back = clear < this.back ? clear : this.back + (clear - this.back) * ease(3);
    const at = place(this.back);
    this.x = at.x;
    this.z = at.z;
    const roof = ceilingAt(this.x, this.z, c.y) - 0.5;
    const low = floorAt(this.x, this.z);
    const y = Math.min(Math.max(low, at.y), roof);
    this.y = first || y < this.y && roof < this.y ? y : Math.max(Math.min(low, roof), this.y + (y - this.y) * ease(12 + steep * 20));
    // Over the rim it looks closer to the car, a little down and toward the middle, to keep both it and the arena in view.
    const on = AHEAD - steep * 4 - out * 2 - into * 0.5;
    const inward = steep * 0.5;
    this.lookX = c.x + sx * on - tip.rx * inward;
    this.lookY = this.height + 1.3 - steep * 2.5;
    this.lookZ = c.z + sz * on - tip.rz * inward;
  }
}

/** The lowest it goes: clear of the floor, and of the side of the bowl. */
function floorAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  return bowlAt(r) + 1.2 * Math.hypot(1, bowlSlope(r));
}
