/**
 * The big hills on the Island and in the Forest: tall landmarks with ridges, shoulders, gullies and
 * a flat or craggy top. arena.ts decides where they go; this works out their shape.
 *
 * Each one is made from ridge lines running down from its top. Every piece is no steeper than
 * BIG_STEEP, and joining pieces with a smooth "highest of" or "lowest of" never makes ground steeper
 * than the steepest of them, so the whole hill isn't either. The finished shape is written down as
 * a grid of heights one unit apart, so looking one up is quick however fancy the hill is.
 *
 * The server and every browser have to agree on the ground exactly. Math.sin and Math.cos can come
 * out a hair different from one browser to another, so anything made with them goes through `exact`,
 * and the rest is only adding, multiplying, dividing and square roots, which are the same everywhere.
 */

import type { Fold } from './mountains.ts';

/** Change these to tune the big hills: how high the tallest on a map is, and the others. */
export const BIG_TALLEST: [number, number] = [22.5, 25];
export const BIG_HEIGHT: [number, number] = [16, 18.5];
/** The steepest a big hill gets by itself, as rise over run: just under 34 degrees. Another hill's edge can add a little. */
export const BIG_STEEP = 0.67;
/** How steep its easy way up is on the whole, one ridge on every big hill, and its other ridges. */
const EASY_STEEP: [number, number] = [0.37, 0.41];
const RIDGE_STEEP: [number, number] = [0.4, 0.48];
/** How many ridges run down from the top. */
const RIDGES: [number, number] = [3, 5];
/** The share of ridges (never the easy one) with a shoulder: a nearly level step partway down. */
const SHOULDER_CHANCE = 0.65;
/** How deep a gully is cut, and how many a hill tries for. */
const GULLY_DEEP: [number, number] = [2.2, 3.4];
const GULLIES = 3;
/** The steepest a gully's floor runs down, and the least steep its sides are. */
const GULLY_STEEP = 0.58;
const GULLY_SIDES = 0.32;
/** How much of a hill's top is flat, on one with a flat top: this far across. */
const FLAT_TOP: [number, number] = [16, 23];
/** How rounded crests are, and how softly pieces run into each other and the ground. */
const CREST = 3;
const BLEND = 3;
const FOOT = 3;

/** How wide the squares are that a hill's worked out in. */
const SQUARE = 8;

/** A big hill's shape: `heights` on a grid one unit apart, `half` out from its middle each way, x along each row. Neon's have `folds`, which glow (see mountains.ts). */
export interface BigShape { half: number; heights: Float32Array; folds?: readonly Fold[] }

/** Rounded, so that numbers that came out a hair different end up the same. */
export const exact = (n: number): number => Math.round(n * 1e6) / 1e6;

/** The higher of two, easing from one to the other where they're within `k`. */
export const highest = (a: number, b: number, k: number) => {
  const near = Math.max(0, k - Math.abs(a - b));
  return Math.max(a, b) + (near * near) / (4 * k);
};
export const lowest = (a: number, b: number, k: number) => -highest(-a, -b, k);

/** A hair to spare, so that rounding never leaves out something that matters. */
const SPARE = 1e-6;
/**
 * Which of a list still matter somewhere, when they're joined one after another with `highest`: each is between `low` and `high`
 * there. One that's left out changes nothing at all, as `highest` of two more than `k` apart is just the higher one.
 */
export function thatMatter<T extends { low: number; high: number }>(list: readonly T[], k: number): T[] {
  const kept = [...list];
  for (let j = 0; j < kept.length; j++) {
    const { high } = kept[j]!;
    // What the ones before it come to: at least `least`, and no more than `most`.
    let [least, most] = [-Infinity, -Infinity];
    for (let i = 0; i < j; i++) [least, most] = [Math.max(least, kept[i]!.low), Math.max(most, kept[i]!.high) + k / 4];
    let matters = high > least - k - SPARE;
    if (matters) {
      // Or one after it is so much higher than all of that, with this one or without, that it's the only one that counts.
      let all = Math.max(most, high) + k / 4;
      for (let i = j + 1; i < kept.length && matters; i++) {
        if (kept[i]!.low >= all + k + SPARE) matters = false;
        all = Math.max(all, kept[i]!.high) + k / 4;
      }
    }
    if (!matters) kept.splice(j--, 1);
  }
  return kept;
}

/** A line along the ground from (x, z), `y` high, going (ex, ez) and down `fall`, with ground falling (or rising) `steep` either side. */
interface Line {
  x: number; z: number; y: number; ex: number; ez: number; fall: number; steep: number; round: number;
  /** How long it is, and how much of it is eased at each end, so there's no crease across the hill there. */
  long: number; ease: number;
}
type Mark = { x: number; z: number; y: number };
const line = (from: Mark, to: Mark, steep: number, round: number): Line => {
  const [ex, ez] = [to.x - from.x, to.z - from.z];
  const long = Math.sqrt(ex * ex + ez * ez);
  return { ...from, ex, ez, fall: from.y - to.y, steep, round, long, ease: long > 0 ? Math.min(0.5, 2 / long) : 0 };
};

/** How far along a line (x, z) is, from 0 to 1 between its ends, and beyond either way. */
const along = (l: Line, x: number, z: number) => (l.long > 0 ? ((x - l.x) * l.ex + (z - l.z) * l.ez) / (l.long * l.long) : 0);

/** How high the ground beside a ridge is at (x, z). With `side` -1 it's a gully: how high its walls are. */
function beside(l: Line, x: number, z: number, side: 1 | -1): number {
  const at = along(l, x, z);
  const t = l.long > 0 ? Math.max(0, Math.min(1, lowest(highest(at, 0, l.ease), 1, l.ease))) : 0;
  const [dx, dz] = [x - l.x - l.ex * t, z - l.z - l.ez * t];
  return l.y - l.fall * t - side * l.steep * (Math.sqrt(dx * dx + dz * dz + l.round * l.round) - l.round);
}

/** The lowest and highest the ground `beside` a line gets anywhere within `reach` of (x, z). */
function besideWithin(l: Line, x: number, z: number, side: 1 | -1, reach: number): { l: Line; low: number; high: number } {
  const at = along(l, x, z);
  const t = Math.max(0, Math.min(1, at));
  const [dx, dz] = [x - l.x - l.ex * t, z - l.z - l.ez * t];
  const far = Math.sqrt(dx * dx + dz * dz);
  // Easing its ends moves the spot along it that counts, but by less than a unit.
  const [near, off] = [Math.max(0, far - reach), far + reach + 1];
  const out = (n: number) => l.steep * (Math.sqrt(n * n + l.round * l.round) - l.round);
  const spread = l.long > 0 ? (reach + 1) / l.long : 0;
  const [from, to] = [Math.max(0, Math.min(1, at - spread)), Math.max(0, Math.min(1, at + spread))];
  return { l, low: l.y - l.fall * to - (side > 0 ? out(off) : -out(near)) - SPARE, high: l.y - l.fall * from - (side > 0 ? out(near) : -out(off)) + SPARE };
}

/** How steep the ground beside a line can be, when the line itself falls `fall` over `run`. */
const steepBeside = (fall: number, run: number, least: number) => Math.max(least, Math.sqrt(Math.max(0, BIG_STEEP * BIG_STEEP - (fall * fall) / (run * run))));

/** Makes a big hill, from its own share of the map's random numbers: how far out it reaches, how high it is, and its shape. */
export function bigHill(random: () => number, tallest: boolean): { r: number; h: number; big: BigShape } {
  const between = (min: number, max: number) => min + random() * (max - min);
  const h = exact(between(...(tallest ? BIG_TALLEST : BIG_HEIGHT)));
  const flat = random() < 0.5;
  // A flat top is a peak cut off level.
  const cut = flat ? (between(...FLAT_TOP) / 2) * BIG_STEEP : 0;
  const top = h + cut;
  const middle = { x: 0, z: 0, y: top };
  const ridges = [line(middle, middle, BIG_STEEP, CREST)];
  const count = RIDGES[0] + Math.floor(random() * (RIDGES[1] - RIDGES[0] + 1));
  const turn = random() * Math.PI * 2;
  /** The ways its ridges run, for the gullies to go between. */
  const ways: number[] = [];
  for (let i = 0; i < count; i++) {
    const easy = i === 0;
    let way = turn + ((i + between(-0.2, 0.2)) / count) * Math.PI * 2;
    ways.push(way);
    const steep = between(...(easy ? EASY_STEEP : RIDGE_STEEP));
    const shoulder = !easy && random() < SHOULDER_CHANCE;
    // From a little under the top, down it goes in pieces, bending a little at each: [how far down, how steep].
    const falls: [number, number][] = shoulder
      ? [[between(0.24, 0.4), Math.min(0.58, steep + 0.06)], [0.05, 0.12], [1, steep]]
      : [[between(0.3, 0.5), steep], [1, steep * between(0.88, 1)]];
    let from = { x: 0, z: 0, y: h - BLEND * 0.8 };
    for (const [share, slope] of falls) {
      // The last piece carries on a little into the ground, so its end doesn't show.
      const down = share === 1 ? from.y + FOOT : h * share;
      const run = down / slope;
      const to = { x: exact(from.x + Math.sin(way) * run), z: exact(from.z + Math.cos(way) * run), y: from.y - down };
      ridges.push(line(from, to, steepBeside(down, run, 0.2), CREST));
      from = to;
      way += between(-0.35, 0.35);
    }
  }
  // A craggy top: a few lower knobs round the peak, with dips between them you can duck behind.
  if (!flat) {
    const knobs = 2 + Math.floor(random() * 2);
    const start = random() * Math.PI * 2;
    for (let i = 0; i < knobs; i++) {
      const way = start + ((i + between(-0.2, 0.2)) / knobs) * Math.PI * 2;
      const out = between(8, 11);
      const knob = { x: exact(Math.sin(way) * out), z: exact(Math.cos(way) * out), y: h - between(1.2, 3) };
      ridges.push(line(knob, knob, BIG_STEEP, 1.8));
    }
  }
  const raised = (x: number, z: number, near: readonly Line[] = ridges) => {
    let y = -99;
    for (const l of near) y = highest(y, beside(l, x, z, 1), BLEND);
    return flat ? lowest(y, h, BLEND) : y;
  };

  // Gullies run down between ridges, starting as a notch in the edge of its top, and running out near its foot.
  const gullies: Line[] = [];
  for (let i = 0; i < Math.min(GULLIES, count); i++) {
    const way = (ways[i]! + (ways[i + 1] ?? ways[0]! + Math.PI * 2)) / 2 + between(-0.15, 0.15);
    const [sin, cos] = [exact(Math.sin(way)), exact(Math.cos(way))];
    const deep = between(...GULLY_DEEP);
    const marks = [0.42, 0.68, 0.97].map((share, k) => {
      const out = (h / BIG_STEEP) * share + (flat ? cut / BIG_STEEP : 0);
      const [x, z] = [sin * out, cos * out];
      return { x, z, out, y: Math.max(0, raised(x, z)) - [deep, deep, 0.4][k]! };
    });
    // Its floor is no steeper than a hill's side, less a bit for its own sides.
    for (const k of [1, 2]) marks[k]!.y = Math.max(marks[k]!.y, marks[k - 1]!.y - GULLY_STEEP * (marks[k]!.out - marks[k - 1]!.out));
    // It has to run downhill all the way, or it'd be a hole.
    if (marks.some((m, k) => k > 0 && m.y > marks[k - 1]!.y - 1)) continue;
    for (const k of [0, 1]) {
      const [from, to] = [marks[k]!, marks[k + 1]!];
      gullies.push(line(from, to, steepBeside(from.y - to.y, to.out - from.out, GULLY_SIDES), 2));
    }
  }
  const shaped = (x: number, z: number, near: readonly Line[], dips: readonly Line[]) => {
    let y = raised(x, z, near);
    for (const l of dips) {
      // Uphill of where it starts it climbs as fast as the ground does, so it never cuts into the top.
      const back = Math.max(0, -along(l, x, z) * l.long);
      y = lowest(y, beside(l, x, z, -1) + back * (BIG_STEEP - l.steep), BLEND / 2);
    }
    // Down to flat ground, easing into it.
    return highest(y, 0, FOOT);
  };

  // Written down as a grid, as wide as it turns out to need.
  const reach = Math.ceil(Math.max(...ridges.map((l) => Math.max(Math.hypot(l.x, l.z) + (l.y + FOOT) / l.steep, Math.hypot(l.x + l.ex, l.z + l.ez) + (l.y - l.fall + FOOT) / l.steep)))) + 6;
  const wide = reach * 2 + 1;
  const all = new Float32Array(wide * wide);
  let far = 0;
  let peak = 0;
  // A square at a time, with only the lines that matter there.
  const middleOf = (SQUARE - 1) / 2;
  for (let k0 = 0; k0 < wide; k0 += SQUARE) for (let i0 = 0; i0 < wide; i0 += SQUARE) {
    const [x, z] = [i0 - reach + middleOf, k0 - reach + middleOf];
    const near = thatMatter(ridges.map((l) => besideWithin(l, x, z, 1, middleOf * Math.SQRT2)), BLEND);
    const top = near.reduce((y, l) => Math.max(y, l.high) + BLEND / 4, -Infinity);
    // So far under the ground that easing into it does nothing.
    if (top < -FOOT - SPARE) continue;
    const ground = near.map(({ l }) => l);
    const dips = gullies.filter((l) => besideWithin(l, x, z, -1, middleOf * Math.SQRT2).low < top + BLEND / 2 + SPARE);
    for (let k = k0; k < Math.min(wide, k0 + SQUARE); k++) for (let i = i0; i < Math.min(wide, i0 + SQUARE); i++) {
      const y = shaped(i - reach, k - reach, ground, dips);
      if (y <= 0) continue;
      all[k * wide + i] = y;
      peak = Math.max(peak, y);
      far = Math.max(far, (i - reach) * (i - reach) + (k - reach) * (k - reach));
    }
  }
  // A height reaches one cell further, on its way down to nothing.
  const half = Math.min(reach, Math.ceil(Math.sqrt(far)) + 2);
  const size = half * 2 + 1;
  const heights = new Float32Array(size * size);
  for (let k = 0; k < size; k++) {
    const from = (k + reach - half) * wide + reach - half;
    heights.set(all.subarray(from, from + size), k * size);
  }
  return { r: half, h: peak, big: { half, heights } };
}

/** How high a big hill is at (dx, dz) from its middle, which must be within `half`. */
export function bigHeight({ half, heights }: BigShape, dx: number, dz: number): number {
  const [x, z] = [dx + half, dz + half];
  const [i, k] = [Math.floor(x), Math.floor(z)];
  const [u, v] = [x - i, z - k];
  const size = half * 2 + 1;
  const at = k * size + i;
  const near = heights[at]! + (heights[at + 1]! - heights[at]!) * u;
  const next = heights[at + size]! + (heights[at + size + 1]! - heights[at + size]!) * u;
  return near + (next - near) * v;
}
