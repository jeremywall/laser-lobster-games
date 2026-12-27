import { CUT_HALF, HALF_WIDTH, QUEUE_ROW, QUEUE_SIDES, RELEASE_SPEED } from './tuning.ts';

/**
 * A racetrack: a closed loop around a center line, and one shortcut that leaves it and joins it
 * again further on. Mowers are measured by how far along the loop they are (`s`) and how far to the
 * right of its middle (`side`). A track is the same shape in every age. The ones there are, with
 * what's on them, are in courses.ts.
 */

const SPACING = 4;
const SMOOTHING = 26;

export interface Place {
  /** Distance along the loop. */
  s: number;
  /** Distance to the right of its middle. Negative is left. */
  side: number;
}

export interface Spotted { x: number; z: number; yaw: number }

export type Points = readonly (readonly [number, number])[];

function catmull(p0: number, p1: number, p2: number, p3: number, t: number) {
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
}

/** A smooth line through the points, with evenly spaced points of its own. */
function smooth(points: Points, closed: boolean, passes: number) {
  const n = points.length;
  const pick = (i: number) => (closed ? points[(i + n) % n]! : points[Math.max(0, Math.min(n - 1, i))]!);
  const dense: [number, number][] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [pick(i - 1), pick(i), pick(i + 1), pick(i + 2)];
    for (let k = 0; k < 40; k++) dense.push([catmull(a[0], b[0], c[0], d[0], k / 40), catmull(a[1], b[1], c[1], d[1], k / 40)]);
  }
  dense.push(closed ? dense[0]! : [...points[n - 1]!]);
  const cum = [0];
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1]! + Math.hypot(dense[i]![0] - dense[i - 1]![0], dense[i]![1] - dense[i - 1]![1]));
  const count = Math.round(cum.at(-1)! / SPACING);
  const xs: number[] = [];
  const zs: number[] = [];
  for (let i = 0, j = 0; i < (closed ? count : count + 1); i++) {
    const want = Math.min((i * cum.at(-1)!) / count, cum.at(-1)! - 1e-6);
    while (cum[j + 1]! < want) j++;
    const f = (want - cum[j]!) / (cum[j + 1]! - cum[j]!);
    xs.push(dense[j]![0] + (dense[j + 1]![0] - dense[j]![0]) * f);
    zs.push(dense[j]![1] + (dense[j + 1]![1] - dense[j]![1]) * f);
  }
  // Round off the corners, so every bend is wide enough for the lawn.
  for (let pass = 0; pass < passes; pass++) {
    const x0 = [...xs];
    const z0 = [...zs];
    for (let i = 0; i < count; i++) {
      const a = (i + count - 1) % count;
      const b = (i + 1) % count;
      xs[i] = (x0[a]! + 2 * x0[i]! + x0[b]!) / 4;
      zs[i] = (z0[a]! + 2 * z0[i]! + z0[b]!) / 4;
    }
  }
  return { xs, zs };
}

export class Track {
  /** How long one lap is, and the points its center line is made of: how many, and how far apart. */
  readonly length: number;
  readonly points: number;
  readonly step: number;
  /** How long the whole of the shortcut's middle is, from the middle of the loop to the middle of the loop. */
  readonly cutLength: number;
  /** The shortcut's own piece, clear of the loop: how far along it that starts and ends, and where on the loop that is. */
  readonly cut: { readonly from: number; readonly to: number; readonly s0: number; readonly s1: number };
  private readonly xs: number[];
  private readonly zs: number[];
  /** Which way each piece of the center line goes, and the direction to its right. */
  private readonly ways: readonly { yaw: number; rx: number; rz: number }[];
  private readonly cutXs: number[];
  private readonly cutZs: number[];
  private readonly cutAt = [0];

  /** `loop` is control points of the center line, going the way everyone drives, from the start line. `cut` is the shortcut's middle. */
  constructor(loop: Points, cut: Points) {
    ({ xs: this.xs, zs: this.zs } = smooth(loop, true, SMOOTHING));
    const { xs, zs } = this;
    this.points = xs.length;
    let total = 0;
    for (let i = 0; i < this.points; i++) total += Math.hypot(xs[(i + 1) % this.points]! - xs[i]!, zs[(i + 1) % this.points]! - zs[i]!);
    this.length = total;
    this.step = total / this.points;
    this.ways = xs.map((x, i) => {
      const dx = xs[(i + 1) % this.points]! - x;
      const dz = zs[(i + 1) % this.points]! - zs[i]!;
      const length = Math.hypot(dx, dz);
      // Facing `yaw` means heading (sin, cos), and right of that is (-cos, sin).
      return { yaw: Math.atan2(dx, dz), rx: -dz / length, rz: dx / length };
    });

    ({ xs: this.cutXs, zs: this.cutZs } = smooth(cut, false, 0));
    for (let i = 1; i < this.cutXs.length; i++) this.cutAt.push(this.cutAt[i - 1]! + Math.hypot(this.cutXs[i]! - this.cutXs[i - 1]!, this.cutZs[i]! - this.cutZs[i - 1]!));
    this.cutLength = this.cutAt.at(-1)!;
    const onLoop = (d: number) => {
      const at = this.cutPoint(d);
      return this.locate(at.x, at.z);
    };
    let from = 0;
    while (Math.abs(onLoop(from).side) <= HALF_WIDTH) from += 0.25;
    let to = this.cutLength;
    while (Math.abs(onLoop(to).side) <= HALF_WIDTH) to -= 0.25;
    this.cut = { from, to, s0: onLoop(from).s, s1: onLoop(to).s };
  }

  // Both of these are called thousands of times a second, almost always with something already in range.
  private index(i: number): number {
    if (i >= 0 && i < this.points) return i;
    return ((i % this.points) + this.points) % this.points;
  }

  wrap(s: number): number {
    if (s >= 0 && s < this.length) return s;
    return ((s % this.length) + this.length) % this.length;
  }

  /** The shortest signed way round from `from` to `to`, along the lap. */
  gap(from: number, to: number): number {
    const d = this.wrap(to - from);
    return d > this.length / 2 ? d - this.length : d;
  }

  /** A point on the center line, with its direction and the direction to the right. */
  center(s: number): Spotted & { rx: number; rz: number } {
    const { xs, zs } = this;
    const f = this.wrap(s) / this.step;
    const a = this.index(Math.floor(f));
    const b = this.index(a + 1);
    const t = f - Math.floor(f);
    const { yaw, rx, rz } = this.ways[a]!;
    return { x: xs[a]! + (xs[b]! - xs[a]!) * t, z: zs[a]! + (zs[b]! - zs[a]!) * t, yaw, rx, rz };
  }

  /** Where a spot beside the center line is. */
  pointAt(s: number, side: number): Spotted {
    const c = this.center(s);
    return { x: c.x + c.rx * side, z: c.z + c.rz * side, yaw: c.yaw };
  }

  /** Where something is on the loop. `near` is a guess at its `s`: only the track around there is searched. */
  locate(x: number, z: number, near?: number): Place {
    const { xs, zs } = this;
    let best = Infinity;
    let s = 0;
    let side = 0;
    const around = near === undefined ? this.points : 20;
    const first = near === undefined ? 0 : Math.floor(near / this.step) - 10;
    for (let k = 0; k < around; k++) {
      const i = this.index(first + k);
      const j = this.index(i + 1);
      const dx = xs[j]! - xs[i]!;
      const dz = zs[j]! - zs[i]!;
      const square = dx * dx + dz * dz;
      const t = Math.max(0, Math.min(1, ((x - xs[i]!) * dx + (z - zs[i]!) * dz) / square));
      const px = xs[i]! + dx * t;
      const pz = zs[i]! + dz * t;
      const d = (x - px) ** 2 + (z - pz) ** 2;
      if (d >= best) continue;
      best = d;
      s = this.wrap((first + k + t) * this.step);
      // Past the end of a piece on the outside of a bend, "how far right" is just how far away.
      side = Math.sqrt(d) * Math.sign((x - px) * -dz + (z - pz) * dx);
    }
    return { s, side };
  }

  /** Whether any of the loop's center line is within `reach` of a place. Quick, for trying lots of places. */
  passes(x: number, z: number, reach: number): boolean {
    const { xs, zs } = this;
    // Only look closely round the points that could have it: every spot is within half a stride of one.
    const stride = 8;
    const spare = (stride / 2 + 1) * this.step;
    for (let i = 0; i < this.points; i += stride) {
      if (Math.hypot(x - xs[i]!, z - zs[i]!) > reach + spare) continue;
      if (Math.abs(this.locate(x, z, i * this.step).side) <= reach) return true;
    }
    return false;
  }

  // --- The shortcut ---

  /** A point on the shortcut's middle, `d` along it, moved `side` to the right. */
  cutPoint(d: number, side = 0): Spotted {
    const { cutXs, cutZs, cutAt } = this;
    const want = Math.max(0, Math.min(this.cutLength - 1e-6, d));
    let i = 0;
    while (cutAt[i + 1]! < want) i++;
    const dx = cutXs[i + 1]! - cutXs[i]!;
    const dz = cutZs[i + 1]! - cutZs[i]!;
    const length = Math.hypot(dx, dz);
    const t = (want - cutAt[i]!) / length;
    return { x: cutXs[i]! + dx * t + (-dz / length) * side, z: cutZs[i]! + dz * t + (dx / length) * side, yaw: Math.atan2(dx, dz) };
  }

  /** Where something is on the shortcut: how far along it, and how far to the right of its middle. */
  locateCut(x: number, z: number): { d: number; side: number } {
    const { cutXs, cutZs, cutAt } = this;
    let best = Infinity;
    let d = 0;
    let side = 0;
    for (let i = 0; i < cutXs.length - 1; i++) {
      const dx = cutXs[i + 1]! - cutXs[i]!;
      const dz = cutZs[i + 1]! - cutZs[i]!;
      const t = Math.max(0, Math.min(1, ((x - cutXs[i]!) * dx + (z - cutZs[i]!) * dz) / (dx * dx + dz * dz)));
      const px = cutXs[i]! + dx * t;
      const pz = cutZs[i]! + dz * t;
      const away = Math.hypot(x - px, z - pz);
      if (away >= best) continue;
      best = away;
      d = cutAt[i]! + t * Math.hypot(dx, dz);
      side = away * Math.sign((x - px) * -dz + (z - pz) * dx);
    }
    return { d, side };
  }

  /** Where on the loop someone in the shortcut counts as being: evenly from one end to the other, so there's never a jump. */
  cutProgress(d: number): number {
    const { from, to, s0, s1 } = this.cut;
    const share = Math.max(0, Math.min(1, (d - from) / (to - from)));
    return this.wrap(s0 + this.gap(s0, s1) * share);
  }

  /** Whether this is in the shortcut's part of the lawn (the loop's own is checked first). */
  inCut(x: number, z: number, margin = 0): boolean {
    return Math.abs(this.locateCut(x, z).side) <= CUT_HALF - margin;
  }

  /** Where to start the race: pairs behind the line, the first row nearest. */
  gridSpot(slot: number): Spotted {
    return this.pointAt(-6 - Math.floor(slot / 2) * 7, slot % 2 === 0 ? -4 : 4);
  }

  /**
   * Where someone waits after a storm, `hold` seconds before they set off: in pairs, the first on the
   * start line. `slot` is their place in the line, of `count`. The ones further back roll up in time to
   * cross it at RELEASE_SPEED just as their wait is over, so waiting further back costs nothing.
   */
  queueSpot(slot: number, count: number, hold: number): Spotted & { ahead: number; speed: number } {
    const pair = Math.floor(slot / 2);
    const row = pair * QUEUE_ROW;
    const side = count === 1 ? 0 : QUEUE_SIDES[pair % 2]! * (slot % 2 === 0 ? -1 : 1);
    // From a standstill to that speed, evenly, takes this long.
    const takes = (2 * row) / RELEASE_SPEED;
    const rolled = Math.max(0, takes - hold);
    const speed = hold <= 0 ? RELEASE_SPEED : takes > 0 ? (RELEASE_SPEED * rolled) / takes : 0;
    // Below zero is behind the line.
    const ahead = hold <= 0 ? 0 : (speed * rolled) / 2 - row;
    return { ...this.pointAt(ahead, side), ahead, speed };
  }
}
