import { CUT_HALF, HALF_WIDTH } from './tuning.ts';

/**
 * The racetrack: a closed loop around a center line, and one shortcut that leaves it and joins it
 * again further on. Mowers are measured by how far along the loop they are (`s`) and how far to the
 * right of its middle (`side`). The same track is used in every age.
 */

/** Control points of the center line, going the way everyone drives. The first is the start line. */
const POINTS: [number, number][] = [
  [0, -114], [83, -116], [144, -98], [163, -35], [159, 44], [150, 122], [105, 147], [65, 114],
  [68, 39], [54, -24], [0, -40], [-32, 9], [-42, 83], [-96, 107], [-140, 61], [-112, -9],
  [-150, -70], [-96, -112],
];
/** The shortcut's middle, from the middle of the track to the middle of the track. */
const CUT_POINTS: [number, number][] = [[158, 44], [154, 68], [140, 90], [112, 100], [86, 90], [74, 66], [70, 40]];
const SPACING = 4;
const SMOOTHING = 26;

export interface Place {
  /** Distance along the loop. */
  s: number;
  /** Distance to the right of its middle. Negative is left. */
  side: number;
}

type Points = [number, number][];

function catmull(p0: number, p1: number, p2: number, p3: number, t: number) {
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
}

/** A smooth line through the points, with evenly spaced points of its own. */
function smooth(points: Points, closed: boolean, passes: number) {
  const n = points.length;
  const pick = (i: number) => (closed ? points[(i + n) % n]! : points[Math.max(0, Math.min(n - 1, i))]!);
  const dense: Points = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [pick(i - 1), pick(i), pick(i + 1), pick(i + 2)];
    for (let k = 0; k < 40; k++) dense.push([catmull(a[0], b[0], c[0], d[0], k / 40), catmull(a[1], b[1], c[1], d[1], k / 40)]);
  }
  dense.push(closed ? dense[0]! : points[n - 1]!);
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

const loop = smooth(POINTS, true, SMOOTHING);
const { xs, zs } = loop;
export const POINT_COUNT = xs.length;
let total = 0;
for (let i = 0; i < POINT_COUNT; i++) total += Math.hypot(xs[(i + 1) % POINT_COUNT]! - xs[i]!, zs[(i + 1) % POINT_COUNT]! - zs[i]!);
/** How long one lap is. */
export const LENGTH = total;
export const STEP = LENGTH / POINT_COUNT;

const wrapIndex = (i: number) => ((i % POINT_COUNT) + POINT_COUNT) % POINT_COUNT;
export const wrap = (s: number) => ((s % LENGTH) + LENGTH) % LENGTH;
/** The shortest signed way round from `from` to `to`, along the lap. */
export function gap(from: number, to: number): number {
  const d = wrap(to - from);
  return d > LENGTH / 2 ? d - LENGTH : d;
}

/** A point on the center line, with its direction and the direction to the right. */
export function center(s: number): { x: number; z: number; yaw: number; rx: number; rz: number } {
  const f = wrap(s) / STEP;
  const a = wrapIndex(Math.floor(f));
  const b = wrapIndex(a + 1);
  const t = f - Math.floor(f);
  const dx = xs[b]! - xs[a]!;
  const dz = zs[b]! - zs[a]!;
  const length = Math.hypot(dx, dz);
  // Facing `yaw` means heading (sin, cos), and right of that is (-cos, sin).
  return { x: xs[a]! + dx * t, z: zs[a]! + dz * t, yaw: Math.atan2(dx, dz), rx: -dz / length, rz: dx / length };
}

/** Where a spot beside the center line is. */
export function pointAt(s: number, side: number): { x: number; z: number; yaw: number } {
  const c = center(s);
  return { x: c.x + c.rx * side, z: c.z + c.rz * side, yaw: c.yaw };
}

/** Where something is on the loop. `near` is a guess at its `s`: only the track around there is searched. */
export function locate(x: number, z: number, near?: number): Place {
  let best = Infinity;
  let s = 0;
  let side = 0;
  const around = near === undefined ? POINT_COUNT : 20;
  const first = near === undefined ? 0 : Math.floor(near / STEP) - 10;
  for (let k = 0; k < around; k++) {
    const i = wrapIndex(first + k);
    const j = wrapIndex(i + 1);
    const dx = xs[j]! - xs[i]!;
    const dz = zs[j]! - zs[i]!;
    const square = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - xs[i]!) * dx + (z - zs[i]!) * dz) / square));
    const px = xs[i]! + dx * t;
    const pz = zs[i]! + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d >= best) continue;
    best = d;
    s = wrap((first + k + t) * STEP);
    // Past the end of a piece on the outside of a bend, "how far right" is just how far away.
    side = d * Math.sign((x - px) * -dz + (z - pz) * dx);
  }
  return { s, side };
}

// --- The shortcut ---

const cut = smooth(CUT_POINTS, false, 0);
const CUT_COUNT = cut.xs.length;
const cutAt = [0];
for (let i = 1; i < CUT_COUNT; i++) cutAt.push(cutAt[i - 1]! + Math.hypot(cut.xs[i]! - cut.xs[i - 1]!, cut.zs[i]! - cut.zs[i - 1]!));
export const CUT_LENGTH = cutAt.at(-1)!;

/** A point on the shortcut's middle, `d` along it, moved `side` to the right. */
export function cutPoint(d: number, side = 0): { x: number; z: number; yaw: number } {
  const want = Math.max(0, Math.min(CUT_LENGTH - 1e-6, d));
  let i = 0;
  while (cutAt[i + 1]! < want) i++;
  const dx = cut.xs[i + 1]! - cut.xs[i]!;
  const dz = cut.zs[i + 1]! - cut.zs[i]!;
  const length = Math.hypot(dx, dz);
  const t = (want - cutAt[i]!) / length;
  return { x: cut.xs[i]! + dx * t + (-dz / length) * side, z: cut.zs[i]! + dz * t + (dx / length) * side, yaw: Math.atan2(dx, dz) };
}

/** The shortcut's own piece, clear of the loop: how far along it that starts and ends, and where on the loop that is. */
function mouths() {
  let from = 0;
  while (Math.abs(locate(...xz(cutPoint(from))).side) <= HALF_WIDTH) from += 0.25;
  let to = CUT_LENGTH;
  while (Math.abs(locate(...xz(cutPoint(to))).side) <= HALF_WIDTH) to -= 0.25;
  return { from, to, s0: locate(...xz(cutPoint(from))).s, s1: locate(...xz(cutPoint(to))).s };
}
const xz = (p: { x: number; z: number }): [number, number] => [p.x, p.z];
export const CUT = mouths();
/** Which side of the loop the shortcut is on: 1 is right, -1 left. */
export const CUT_SIDE = Math.sign(locate(...xz(cutPoint((CUT.from + CUT.to) / 2)), (CUT.s0 + CUT.s1) / 2).side);

/** Where something is on the shortcut: how far along it, and how far to the right of its middle. */
export function locateCut(x: number, z: number): { d: number; side: number } {
  let best = Infinity;
  let d = 0;
  let side = 0;
  for (let i = 0; i < CUT_COUNT - 1; i++) {
    const dx = cut.xs[i + 1]! - cut.xs[i]!;
    const dz = cut.zs[i + 1]! - cut.zs[i]!;
    const t = Math.max(0, Math.min(1, ((x - cut.xs[i]!) * dx + (z - cut.zs[i]!) * dz) / (dx * dx + dz * dz)));
    const px = cut.xs[i]! + dx * t;
    const pz = cut.zs[i]! + dz * t;
    const away = Math.hypot(x - px, z - pz);
    if (away >= best) continue;
    best = away;
    d = cutAt[i]! + t * Math.hypot(dx, dz);
    side = away * Math.sign((x - px) * -dz + (z - pz) * dx);
  }
  return { d, side };
}

/** Where on the loop someone in the shortcut counts as being: evenly from one end to the other, so there's never a jump. */
export function cutProgress(d: number): number {
  const share = Math.max(0, Math.min(1, (d - CUT.from) / (CUT.to - CUT.from)));
  return wrap(CUT.s0 + gap(CUT.s0, CUT.s1) * share);
}

/** Whether this is in the shortcut's part of the lawn (the loop's own is checked first). */
export const inCut = (x: number, z: number, margin = 0) => Math.abs(locateCut(x, z).side) <= CUT_HALF - margin;

/** Where to start the race: pairs behind the line, the first row nearest. */
export function gridSpot(slot: number): { x: number; z: number; yaw: number } {
  return pointAt(-6 - Math.floor(slot / 2) * 7, slot % 2 === 0 ? -4 : 4);
}
