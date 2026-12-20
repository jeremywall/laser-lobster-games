/**
 * The racetrack: a closed loop around a center line. Karts are measured by how far along
 * that line they are (`s`) and how far to the right of it (`side`).
 */

/** Half the width of the road. */
export const HALF_WIDTH = 11;
/** Past the road's edge by this much is a wall. Between is grass. */
export const WALL_AT = HALF_WIDTH + 6;

/** Control points of the center line, going the way karts drive. The first is the start line. */
const POINTS: [number, number][] = [
  [0, -120], [110, -120], [185, -75], [195, 10], [140, 60], [65, 45], [25, 100],
  [60, 160], [-30, 190], [-125, 160], [-175, 80], [-150, -20], [-195, -85], [-110, -125],
];
const SPACING = 4;
const SMOOTHING = 60;

export interface Spot {
  /** Distance along the center line. */
  s: number;
  /** Distance to the right of it. Negative is left. */
  side: number;
  /** The center line's direction there. */
  yaw: number;
}

function catmull(p0: number, p1: number, p2: number, p3: number, t: number) {
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
}

function build() {
  const dense: [number, number][] = [];
  const n = POINTS.length;
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [POINTS[(i + n - 1) % n]!, POINTS[i]!, POINTS[(i + 1) % n]!, POINTS[(i + 2) % n]!];
    for (let k = 0; k < 40; k++) {
      const t = k / 40;
      dense.push([catmull(a[0], b[0], c[0], d[0], t), catmull(a[1], b[1], c[1], d[1], t)]);
    }
  }
  // Even out the spacing, so distance along the line is just the point number times SPACING.
  let total = 0;
  const cum = [0];
  for (let i = 0; i < dense.length; i++) {
    const p = dense[i]!;
    const q = dense[(i + 1) % dense.length]!;
    total += Math.hypot(q[0] - p[0], q[1] - p[1]);
    cum.push(total);
  }
  const count = Math.round(total / SPACING);
  const step = total / count;
  const xs: number[] = [];
  const zs: number[] = [];
  let j = 0;
  for (let i = 0; i < count; i++) {
    const want = i * step;
    while (cum[j + 1]! < want) j++;
    const p = dense[j]!;
    const q = dense[(j + 1) % dense.length]!;
    const f = (want - cum[j]!) / (cum[j + 1]! - cum[j]!);
    xs.push(p[0] + (q[0] - p[0]) * f);
    zs.push(p[1] + (q[1] - p[1]) * f);
  }
  // Round off the corners, so every bend is wide enough for the road.
  for (let pass = 0; pass < SMOOTHING; pass++) {
    const x0 = [...xs];
    const z0 = [...zs];
    for (let i = 0; i < count; i++) {
      const a = (i + count - 1) % count;
      const b = (i + 1) % count;
      xs[i] = (x0[a]! + 2 * x0[i]! + x0[b]!) / 4;
      zs[i] = (z0[a]! + 2 * z0[i]! + z0[b]!) / 4;
    }
  }
  let length = 0;
  for (let i = 0; i < count; i++) length += Math.hypot(xs[(i + 1) % count]! - xs[i]!, zs[(i + 1) % count]! - zs[i]!);
  return { xs, zs, count, step: length / count };
}

const built = build();
export const POINT_COUNT = built.count;
/** How long one lap is. */
export const LENGTH = built.count * built.step;
const STEP = built.step;
const xs = built.xs;
const zs = built.zs;

const wrapIndex = (i: number) => ((i % POINT_COUNT) + POINT_COUNT) % POINT_COUNT;
/** The shortest signed way round from `from` to `to`, along the lap. */
export const gap = (from: number, to: number) => {
  const d = (((to - from) % LENGTH) + LENGTH) % LENGTH;
  return d > LENGTH / 2 ? d - LENGTH : d;
};

/** A point on the center line, with its direction and the direction to the right. */
export function center(s: number): { x: number; z: number; yaw: number; rx: number; rz: number } {
  const f = (((s / STEP) % POINT_COUNT) + POINT_COUNT) % POINT_COUNT;
  const i = Math.floor(f);
  const t = f - i;
  const a = wrapIndex(i);
  const b = wrapIndex(i + 1);
  const x = xs[a]! + (xs[b]! - xs[a]!) * t;
  const z = zs[a]! + (zs[b]! - zs[a]!) * t;
  const dx = xs[b]! - xs[a]!;
  const dz = zs[b]! - zs[a]!;
  const length = Math.hypot(dx, dz);
  // Facing `yaw` means heading (sin, cos), and right of that is (-cos, sin).
  return { x, z, yaw: Math.atan2(dx, dz), rx: -dz / length, rz: dx / length };
}

/** Where a spot beside the center line is. */
export function pointAt(s: number, side: number): { x: number; z: number; yaw: number } {
  const c = center(s);
  return { x: c.x + c.rx * side, z: c.z + c.rz * side, yaw: c.yaw };
}

/** Where something is on the track. `near` is a guess at its `s` that speeds the search up. */
export function locate(x: number, z: number, near?: number): Spot {
  let best = Infinity;
  let bestS = 0;
  let bestSide = 0;
  const around = near === undefined ? POINT_COUNT : 16;
  const first = near === undefined ? 0 : Math.floor(near / STEP) - 8;
  for (let k = 0; k < around; k++) {
    const i = wrapIndex(first + k);
    const j = wrapIndex(i + 1);
    const dx = xs[j]! - xs[i]!;
    const dz = zs[j]! - zs[i]!;
    const t = Math.max(0, Math.min(1, ((x - xs[i]!) * dx + (z - zs[i]!) * dz) / (dx * dx + dz * dz)));
    const px = xs[i]! + dx * t;
    const pz = zs[i]! + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d >= best) continue;
    best = d;
    bestS = (((first + k + t) * STEP) % LENGTH + LENGTH) % LENGTH;
    const length = Math.hypot(dx, dz);
    bestSide = ((x - px) * -dz + (z - pz) * dx) / length;
  }
  return { s: bestS, side: bestSide, yaw: center(bestS).yaw };
}

/** Item boxes: rows across the road, spread round the lap. */
export const BOX_ROWS = 6;
export const boxSpots: { x: number; z: number }[] = [];
for (let row = 0; row < BOX_ROWS; row++) {
  for (const side of [-6.5, 0, 6.5]) {
    const p = pointAt(LENGTH * (0.08 + row / BOX_ROWS), side);
    boxSpots.push({ x: p.x, z: p.z });
  }
}

/** Where to start: pairs of karts behind the line, the first row nearest. */
export function gridSpot(slot: number): { x: number; z: number; yaw: number } {
  const row = Math.floor(slot / 2);
  return pointAt(-7 - row * 8, slot % 2 === 0 ? -4 : 4);
}
