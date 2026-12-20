/**
 * How a ball flies, bounces and rolls: worked out exactly, bounce by bounce, so the server and
 * every browser get the same answer from the same segment (`Seg`). A segment is a start point, a
 * velocity and a start time; between bounces a flying ball follows a parabola and a rolling one
 * slows steadily, so where it is at any moment is a sum, not a simulation. `nextEvent` finds the
 * next bounce (off the floor or a wall), or where a roll stops, and the segment after it.
 *
 * The server starts a new segment at every bounce and every hit, and sends it; a browser that
 * hasn't heard about a bounce yet works it out itself with `advance`, and gets the same one.
 */
import { BACK, HALF_WIDTH, round3 } from './shared.ts';
import type { Seg, Vec3 } from './shared.ts';

export const BALL_RADIUS = 0.17;
/** Cartoon gravity, units a second². A bit floatier than real. */
export const GRAVITY = 13;
/** How much of its speed into the floor a ball keeps after a bounce, and along it. */
export const FLOOR_BOUNCE = 0.62;
export const FLOOR_GRIP = 0.86;
/** How much of its speed into a wall a ball keeps. */
export const WALL_BOUNCE = 0.6;
/** Bouncing up slower than this, it starts rolling instead. */
export const MIN_HOP = 1.3;
/** How quickly a rolling ball slows, units a second². */
export const ROLL_FRICTION = 2.4;
/** Rolling slower than this, it stops. */
export const MIN_ROLL = 0.08;

/** Where the walls stop the ball's middle. */
const WALL_X = HALF_WIDTH - BALL_RADIUS;
const WALL_Z = BACK - BALL_RADIUS;

const r3 = (v: Vec3): Vec3 => [round3(v[0]), round3(v[1]), round3(v[2])];
/** Segments are rounded, so what the server sends is exactly what it uses. */
export function seg(p: Vec3, v: Vec3, t0: number, mode: Seg['mode']): Seg {
  return { p: r3(p), v: mode === 'rest' ? [0, 0, 0] : r3(v), t0: Math.round(t0 * 10000) / 10000, mode };
}

export const restAt = (x: number, z: number, t: number): Seg => seg([x, BALL_RADIUS, z], [0, 0, 0], t, 'rest');

/** How far a roll at `speed` has gone after `dt` seconds, and when it stops. */
function rollStop(speed: number): number {
  return speed / ROLL_FRICTION;
}

/** Where the ball is at match time `t`, on this segment (before its next event). */
export function posAt(s: Seg, t: number): Vec3 {
  const dt = Math.max(0, t - s.t0);
  const [x, y, z] = s.p;
  const [vx, vy, vz] = s.v;
  if (s.mode === 'air') return [x + vx * dt, y + vy * dt - (GRAVITY / 2) * dt * dt, z + vz * dt];
  if (s.mode === 'roll') {
    const speed = Math.hypot(vx, vz);
    if (speed < 1e-9) return [x, y, z];
    const d = Math.min(dt, rollStop(speed));
    const travel = speed * d - (ROLL_FRICTION / 2) * d * d;
    return [x + (vx / speed) * travel, y, z + (vz / speed) * travel];
  }
  return [x, y, z];
}

/** How fast the ball moves at match time `t`, on this segment. */
export function velAt(s: Seg, t: number): Vec3 {
  const dt = Math.max(0, t - s.t0);
  const [vx, vy, vz] = s.v;
  if (s.mode === 'air') return [vx, vy - GRAVITY * dt, vz];
  if (s.mode === 'roll') {
    const speed = Math.hypot(vx, vz);
    if (speed < 1e-9) return [0, 0, 0];
    const now = Math.max(0, speed - ROLL_FRICTION * dt);
    return [(vx / speed) * now, 0, (vz / speed) * now];
  }
  return [0, 0, 0];
}

/** Seconds until a coordinate at `p` moving at `v` reaches ±`wall`, or Infinity. */
function untilWall(p: number, v: number, wall: number): number {
  if (v > 0) return Math.max(0, (wall - p) / v);
  if (v < 0) return Math.max(0, (-wall - p) / v);
  return Infinity;
}

/** The next bounce or stop on this segment: when, and the segment after it. Null at rest. */
export function nextEvent(s: Seg): { t: number; seg: Seg; kind: 'floor' | 'wall' | 'stop' } | null {
  if (s.mode === 'rest') return null;
  const [x, y, z] = s.p;
  const [vx, vy, vz] = s.v;
  if (s.mode === 'air') {
    const below = Math.max(0, y - BALL_RADIUS);
    const floor = (vy + Math.sqrt(vy * vy + 2 * GRAVITY * below)) / GRAVITY;
    const wx = untilWall(x, vx, WALL_X);
    const wz = untilWall(z, vz, WALL_Z);
    const first = Math.min(floor, wx, wz);
    const t = s.t0 + first;
    const at = posAt(s, t);
    const v = velAt(s, t);
    if (first === floor) {
      const up = -v[1] * FLOOR_BOUNCE;
      at[1] = BALL_RADIUS;
      const grip: Vec3 = [v[0] * FLOOR_GRIP, 0, v[2] * FLOOR_GRIP];
      if (up < MIN_HOP) {
        const speed = Math.hypot(grip[0], grip[2]);
        return { t, kind: 'floor', seg: speed < MIN_ROLL ? seg(at, grip, t, 'rest') : seg(at, grip, t, 'roll') };
      }
      return { t, kind: 'floor', seg: seg(at, [grip[0], up, grip[2]], t, 'air') };
    }
    if (first === wx) {
      at[0] = Math.sign(vx) * WALL_X;
      return { t, kind: 'wall', seg: seg(at, [-v[0] * WALL_BOUNCE, v[1], v[2]], t, 'air') };
    }
    at[2] = Math.sign(vz) * WALL_Z;
    return { t, kind: 'wall', seg: seg(at, [v[0], v[1], -v[2] * WALL_BOUNCE], t, 'air') };
  }
  // Rolling: it stops, or reaches a wall first.
  const speed = Math.hypot(vx, vz);
  const stop = rollStop(speed);
  /** How long a roll takes to go `d` along its way, or Infinity if it stops short. */
  const until = (d: number) => {
    const k = speed * speed - 2 * ROLL_FRICTION * d;
    return k < 0 ? Infinity : (speed - Math.sqrt(k)) / ROLL_FRICTION;
  };
  const dx = vx / (speed || 1);
  const dz = vz / (speed || 1);
  const wx = dx > 0 ? until((WALL_X - x) / dx) : dx < 0 ? until((-WALL_X - x) / dx) : Infinity;
  const wz = dz > 0 ? until((WALL_Z - z) / dz) : dz < 0 ? until((-WALL_Z - z) / dz) : Infinity;
  const first = Math.min(stop, Math.max(0, wx), Math.max(0, wz));
  const t = s.t0 + first;
  const at = posAt(s, t);
  if (first === stop) return { t, kind: 'stop', seg: seg(at, [0, 0, 0], t, 'rest') };
  const v = velAt(s, t);
  if (first === Math.max(0, wx)) {
    at[0] = Math.sign(vx) * WALL_X;
    v[0] = -v[0] * WALL_BOUNCE;
  } else {
    at[2] = Math.sign(vz) * WALL_Z;
    v[2] = -v[2] * WALL_BOUNCE;
  }
  const after = Math.hypot(v[0], v[2]);
  return { t, kind: 'wall', seg: after < MIN_ROLL ? seg(at, v, t, 'rest') : seg(at, v, t, 'roll') };
}

/** The segment the ball is on at match time `t`, starting from `s`: every bounce up to then worked out. */
export function advance(s: Seg, t: number): Seg {
  let now = s;
  for (let i = 0; i < 40; i++) {
    const e = nextEvent(now);
    if (!e || e.t > t) return now;
    now = e.seg;
  }
  return now;
}

/** Where a ball on segment `s` is at match time `t`, bounces and all. */
export function ballAt(s: Seg, t: number): Vec3 {
  return posAt(advance(s, t), t);
}
