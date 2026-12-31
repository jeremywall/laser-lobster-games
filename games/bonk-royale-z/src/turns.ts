/**
 * Turns and spots as plain numbers, for working out how people move without a graphics engine (recorded.ts), and for
 * turning motion capture recordings into clips (mocap/convert.ts).
 */

export type Vec3 = [number, number, number];
/** A turn, as a quaternion: x, y, z, w. */
export type Quat = [number, number, number, number];

export const times = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
/** The turn that undoes this one. */
export const undo = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]];
export function turned(q: Quat, v: Vec3): Vec3 {
  // v + 2w(q × v) + 2q × (q × v)
  const [x, y, z, w] = q;
  const tx = 2 * (y * v[2] - z * v[1]);
  const ty = 2 * (z * v[0] - x * v[2]);
  const tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
}

/** Turned about x (tipping forward), y (round) or z (over to the side). */
export const aboutX = (a: number): Quat => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)];
export const aboutY = (a: number): Quat => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
export const aboutZ = (a: number): Quat => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];

/** A turn from three numbers: the line it's about, as long as the angle. Unlike a quaternion's, these mix by plain averaging. */
export function fromLine(x: number, y: number, z: number): Quat {
  const angle = Math.hypot(x, y, z);
  const s = angle < 1e-9 ? 0.5 : Math.sin(angle / 2) / angle;
  return [x * s, y * s, z * s, Math.cos(angle / 2)];
}
export function toLine(q: Quat): Vec3 {
  const flip = q[3] < 0 ? -1 : 1;
  const s = Math.hypot(q[0], q[1], q[2]);
  const k = s < 1e-9 ? 2 : (2 * Math.atan2(s, q[3] * flip)) / s;
  return [q[0] * flip * k, q[1] * flip * k, q[2] * flip * k];
}

/** The turn whose x, y and z axes are these (each a length of 1, square to the others). */
export function fromAxes(x: Vec3, y: Vec3, z: Vec3): Quat {
  const trace = x[0] + y[1] + z[2];
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;
    return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4];
  }
  if (x[0] > y[1] && x[0] > z[2]) {
    const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2;
    return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s];
  }
  if (y[1] > z[2]) {
    const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2;
    return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s];
  }
  const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2;
  return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
}

export const plus = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scaled = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const long = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
/** The same way, with a length of 1. */
export const unit = (a: Vec3): Vec3 => scaled(a, 1 / Math.max(1e-9, long(a)));
/** `a` with whatever of it goes along `line` (a length of 1) taken out, and a length of 1. */
export const squareTo = (a: Vec3, line: Vec3): Vec3 => unit(minus(a, scaled(line, dot(a, line))));

/** `t` of the way from one turn to another, the short way round. */
export function between(a: Quat, b: Quat, t: number): Quat {
  const flip = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -t : t;
  const q = a.map((v, i) => v * (1 - t) + b[i]! * flip) as Quat;
  const size = Math.hypot(...q);
  return q.map((v) => v / size) as Quat;
}
/** The same for a whole list of numbers, with a turn (as fromLine takes it) starting at each of `turns`. */
export function nearing(a: readonly number[], b: readonly number[], t: number, turns: readonly number[]): number[] {
  const out = a.map((v, i) => v + (b[i]! - v) * t);
  for (const i of turns) out.splice(i, 3, ...toLine(between(fromLine(a[i]!, a[i + 1]!, a[i + 2]!), fromLine(b[i]!, b[i + 1]!, b[i + 2]!), t)));
  return out;
}
