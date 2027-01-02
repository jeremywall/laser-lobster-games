/**
 * The valleys in the Forest: long, winding and deep, to go with its big hills. arena.ts says how many there
 * are and what they keep clear of; this works out where each one runs and its shape.
 *
 * A valley is a shape in the air: its floor below the ground, and sides that climb from there and never stop.
 * The ground is wherever the land as it was and that shape come lowest, run softly into each other, so a valley
 * that meets a low hill just cuts into it. As with the big hills (hills.ts), every piece is no steeper than BIG_STEEP,
 * and joining pieces that way never makes ground steeper than the steepest of them. What's dug out is then
 * written down as a grid one unit apart.
 *
 * It's the same on the server and in every browser for the same reason too: sines and cosines go through `exact`,
 * and the rest is sums and square roots.
 */
import { BIG_STEEP, bigHeight, exact, highest, lowest, thatMatter } from './hills.ts';
import type { BigShape } from './hills.ts';

interface Kind { deep: [number, number]; long: [number, number]; wide: [number, number]; steep: [number, number] }
/**
 * Change these to tune the valleys. How deep the floor is, how long a valley is along its middle from rim to rim, half
 * how wide its floor is, and how steep its sides are (rise over run). Each Forest has one main one and one
 * other. A third, if there's room, is as small as the others get. Neon has one of its own, which is folded out of flat pieces afterwards (see mountains.ts).
 */
export const VALLEYS: Record<'main' | 'other' | 'third' | 'canyon', Kind> = {
  main: { deep: [11.6, 13.2], long: [128, 172], wide: [5.5, 8.5], steep: [0.54, 0.645] },
  other: { deep: [7.6, 9.3], long: [98, 134], wide: [7.5, 11], steep: [0.45, 0.61] },
  third: { deep: [7.6, 8.4], long: [94, 104], wide: [7.5, 9], steep: [0.52, 0.58] },
  canyon: { deep: [9.5, 11.5], long: [118, 158], wide: [7.5, 10], steep: [0.5, 0.58] },
};
/** How often there's a third, if there's room, which there isn't very often. */
export const THIRD_CHANCE = 0.75;
/** How steep the easy ways up are: both ends, and the gully up each side. About 19 degrees. */
export const EASY_WAY = 0.345;
/** How much the floor goes up and down along it. */
const FLOOR_ROLL = 0.9;
/** How much of a turn a valley winds to either side of the way it runs, and how many bends it has. */
const WIND: [number, number] = [0.42, 0.7];
const BENDS: [number, number] = [0.9, 1.4];
/** How steep the sides of the gullies are, and how wide their floor is from its middle. */
const GULLY_SIDES = 0.5;
const GULLY_WIDE = 3;
/** A shelf is this far down, as a share of how deep the valley is, half this wide, and this long. */
const SHELF_DOWN: [number, number] = [0.42, 0.6];
const SHELF_WIDE: [number, number] = [3, 4.2];
const SHELF_LONG: [number, number] = [22, 38];
const SHELF_CHANCE = 0.75;
/** Bites out of the rim, which make it uneven: how far down their floor is, and how many a valley tries for. */
const BITE_DOWN: [number, number] = [1.8, 4.2];
const BITES: [number, number] = [3, 5];
/** How rounded the foot of its sides is, and how softly pieces run into each other, and the rim into the ground. */
const FOOT = 4;
const BLEND = 2;
const RIM = 4;
/** How far apart the marks along its middle are, and how far up it goes on past its ends, so that it runs out above the ground. */
const STEP = 4;
const PAST = 4;
/** The sides never add up to steeper than this with what runs along them, which leaves a little for the joins. */
const STEEPEST = BIG_STEEP - 0.02;

/** A spot on the middle of a valley's floor, or up one of its ends: how high it is, and how far the floor goes either side. */
export interface Mark { x: number; z: number; y: number; wide: number }
/** A piece of the shape: from one mark to the next, with sides that rise `steep` from the edge of its floor. */
interface Piece {
  from: Mark; ex: number; ez: number; up: number; wider: number; long: number; steep: number; steeper: number;
  /** For telling quickly that it's too far off to matter: it's never lower than `least`, nor within `near` of anywhere, and out from there it climbs a unit in every `slow`. */
  least: number; near: number; slow: number;
}
/** Pieces made from one line, and which of them was the lowest at the last spot looked at, as it's nearly always the lowest at the next one too. */
interface Line { pieces: Piece[]; last: number }

/** A valley before it's dug: its pieces, and the line it follows from rim to rim. */
export interface ValleyPlan {
  path: Mark[];
  deep: number;
  /** Each kind of piece: what's in one list meets without being softened, as they're cut from one long line. */
  lines: Line[];
  x0: number; x1: number; z0: number; z1: number;
  /** What `shapeOver` has worked out so far: for each big square and each small one, by its name, the pieces that matter there. */
  squares: readonly [Map<number, Square>, Map<number, Square>];
}
/** The pieces that matter in a square, and heights that the shape's never under there, or over. */
interface Square { lines: Line[]; low: number; high: number }
/** What's dug out (0 or less) on a grid like a big hill's, and the line along its floor from rim to rim. */
export interface ValleyShape extends BigShape { path: Mark[] }

const sq = (n: number) => n * n;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** The steepest the sides can be beside a floor that climbs `up` for each unit along, and widens by `wider`. */
const sidesBy = (steep: number, up: number, wider: number) => Math.min(steep, Math.sqrt(Math.max(0.04, STEEPEST * STEEPEST - sq(Math.abs(up) + steep * Math.abs(wider)))));

/** Joins marks up into pieces. `steep` says how steep the sides are at each. */
function pieces(marks: readonly Mark[], steep: readonly number[]): Line {
  const longs = marks.slice(1).map((to, i) => Math.sqrt(sq(to.x - marks[i]!.x) + sq(to.z - marks[i]!.z)));
  /** How steep they can be at each mark, for the pieces either side of it. */
  const at = marks.map((m, i) => Math.min(...[i - 1, i].filter((k) => k >= 0 && k < longs.length).map((k) => (
    sidesBy(steep[i]!, (marks[k + 1]!.y - marks[k]!.y) / longs[k]!, (marks[k + 1]!.wide - marks[k]!.wide) / longs[k]!)
  ))));
  return {
    last: 0,
    pieces: longs.map((long, i) => {
      const [from, to] = [marks[i]!, marks[i + 1]!];
      return {
        from, ex: to.x - from.x, ez: to.z - from.z, up: to.y - from.y, wider: to.wide - from.wide, long: long * long, steep: at[i]!, steeper: at[i + 1]! - at[i]!,
        least: Math.min(from.y, to.y), near: long + Math.max(from.wide, to.wide) + FOOT + 0.01, slow: 1 / Math.min(at[i]!, at[i + 1]!),
      };
    }),
  };
}

/** How high the shape is at (x, z). */
export function shapeAt({ lines }: { lines: readonly Line[] }, x: number, z: number): number {
  let y = Infinity;
  for (const line of lines) {
    const count = line.pieces.length;
    const first = line.last;
    // A line that's further over the ones before it than this does nothing.
    const most = y + BLEND + SPARE;
    let low = most;
    for (let i = -1; i < count; i++) {
      const k = i < 0 ? first : i;
      if (i === first) continue;
      const p = line.pieces[k]!;
      const dx = x - p.from.x;
      const dz = z - p.from.z;
      const room = low - p.least;
      if (room <= 0) continue;
      const far = room * p.slow + p.near;
      if (dx * dx + dz * dz > far * far) continue;
      const t = Math.min(1, Math.max(0, (dx * p.ex + dz * p.ez) / p.long));
      const ax = dx - p.ex * t;
      const az = dz - p.ez * t;
      const out = Math.max(0, Math.sqrt(ax * ax + az * az) - p.from.wide - p.wider * t);
      const here = p.from.y + p.up * t + (p.steep + p.steeper * t) * (Math.sqrt(out * out + FOOT * FOOT) - FOOT);
      if (here >= low) continue;
      low = here;
      line.last = k;
    }
    if (low < most) y = y === Infinity ? low : lowest(y, low, BLEND);
  }
  return y;
}

/** How wide the squares are that `shapeOver` and `digValley` work in, and a hair to spare, so that rounding never leaves out a piece that matters. */
const SQUARE = 10;
/** Four of them each way, for the first look. */
const BIG_SQUARE = SQUARE * 4;
const SPARE = 1e-6;

/** How much higher than its floor a side is `out` from the edge of it, for each unit it rises. */
const climb = (out: number) => Math.sqrt(out * out + FOOT * FOOT) - FOOT;

/** Works out which pieces matter anywhere in the square from (x0, z0) to `size` further on. Without the rest, `shapeAt` is just the same there. */
function squareAt(plan: { lines: readonly Line[] }, x0: number, z0: number, size: number): Square {
  const x = x0 + size / 2;
  const z = z0 + size / 2;
  const reach = size * Math.SQRT1_2;
  const lines = plan.lines.map((line) => {
    const near: Piece[] = [];
    /** All over the square, each of those is over its one of `lows`, and the line as a whole is over `least` and under `most`. */
    const lows: number[] = [];
    let [least, most] = [Infinity, Infinity];
    // As in `shapeAt`, starting with the one that was lowest at the last square.
    const first = line.last;
    for (let i = -1; i < line.pieces.length; i++) {
      if (i === first) continue;
      const k = i < 0 ? first : i;
      const p = line.pieces[k]!;
      const dx = x - p.from.x;
      const dz = z - p.from.z;
      const room = most - p.least;
      const past = room * p.slow + p.near + reach;
      if (room <= 0 || dx * dx + dz * dz > past * past) continue;
      const t = Math.min(1, Math.max(0, (dx * p.ex + dz * p.ez) / p.long));
      const ax = dx - p.ex * t;
      const az = dz - p.ez * t;
      const out = Math.sqrt(ax * ax + az * az) - p.from.wide;
      const low = p.least + (p.steep + Math.min(0, p.steeper)) * climb(Math.max(0, out - reach - Math.max(0, p.wider))) - SPARE;
      if (low > most) continue;
      const high = p.from.y + Math.max(0, p.up) + (p.steep + Math.max(0, p.steeper)) * climb(Math.max(0, out + reach - Math.min(0, p.wider))) + SPARE;
      near.push(p);
      lows.push(low);
      least = Math.min(least, low);
      if (high < most) [most, line.last] = [high, k];
    }
    // Upside down, as `thatMatter` is for the highest of things.
    return { line: { last: 0, pieces: near.filter((_, i) => lows[i]! <= most) }, low: -most, high: -least };
  });
  const near = thatMatter(lines, BLEND);
  return {
    lines: near.map(({ line }) => line),
    low: -near.reduce((y, { high }) => Math.max(y, high) + BLEND / 4, -Infinity),
    high: -near.reduce((y, { low }) => Math.max(y, low), -Infinity),
  };
}

/** Whether the shape's over `y` at (x, z): the same as from `shapeAt`, and quicker for a plan that's looked at a lot. */
export function shapeOver(plan: ValleyPlan, x: number, z: number, y: number): boolean {
  let from: { lines: readonly Line[] } = plan;
  // All over a big square is enough to tell for most, as they're a long way off. A small one comes out of the big one it's in.
  for (const [n, size] of [BIG_SQUARE, SQUARE].entries()) {
    const [i, k] = [Math.floor(x / size), Math.floor(z / size)];
    const name = i * 4096 + k;
    let square = plan.squares[n]!.get(name);
    if (!square) plan.squares[n]!.set(name, square = squareAt(from, i * size, k * size, size));
    if (square.low > y) return true;
    if (square.high <= y) return false;
    from = square;
  }
  return shapeAt(from, x, z) > y;
}

/** How far out from the edge of its floor a side this steep gets `up` units up. */
const outAt = (up: number, steep: number) => Math.sqrt(sq(up / steep + FOOT) - FOOT * FOOT);

/** Plans a valley with its middle at (x, z), running toward `way`. Null if the land along its middle line doesn't `fit` one, which is quick to tell. */
export function planValley(random: () => number, kind: keyof typeof VALLEYS, x: number, z: number, way: number, fits: (x: number, z: number, by: number) => boolean): ValleyPlan | null {
  const between = ([min, max]: readonly [number, number]) => min + random() * (max - min);
  const spec = VALLEYS[kind];
  const deep = exact(between(spec.deep));
  const long = between(spec.long);
  const past = PAST / EASY_WAY;
  const [wind, bends, phase] = [between(WIND), between(BENDS), random() * Math.PI * 2];
  const count = Math.ceil((long + past * 2) / STEP);
  const each = (long + past * 2) / count;

  // --- Its middle ---
  /** Something that goes smoothly up and down between 0 and 1 along it, each its own way. */
  const wave = (times: number) => {
    const start = random() * Math.PI * 2;
    return (s: number) => 0.5 + 0.5 * Math.sin(start + (s / long) * times * Math.PI * 2);
  };
  const [rolls, widths, steeps] = [wave(1.7), wave(1.3), wave(1.9)];
  const spots: [number, number][] = [[0, 0]];
  for (let i = 0; i < count; i++) {
    const s = (i + 0.5) * each - past;
    const turn = way + wind * Math.sin(phase + (s / long) * bends * Math.PI * 2);
    const [px, pz] = spots[i]!;
    spots.push([exact(px + Math.sin(turn) * each), exact(pz + Math.cos(turn) * each)]);
  }
  const [mx, mz] = [0, 1].map((k) => (Math.min(...spots.map((p) => p[k]!)) + Math.max(...spots.map((p) => p[k]!))) / 2) as [number, number];
  const markAt = (i: number): Mark => {
    const [px, pz] = spots[i]!;
    const s = i * each - past;
    const up = Math.max(-s, s - long) * EASY_WAY;
    const y = highest(-deep + FLOOR_ROLL * rolls(s), up, 3);
    // It narrows a little as it climbs out.
    const climbed = clamp((y + deep) / deep, 0, 1);
    return { x: exact(x + px - mx), z: exact(z + pz - mz), y: exact(y), wide: exact((spec.wide[0] + (spec.wide[1] - spec.wide[0]) * widths(s)) * (1 - 0.45 * climbed)) };
  };
  // From rim to rim: the rest of it's above the ground. Most don't fit, so it stops at the first mark that doesn't.
  const marks: Mark[] = [];
  for (let i = 0; i <= count; i++) {
    const m = markAt(i);
    if (m.y <= 0 && !fits(m.x, m.z, m.wide - m.y)) return null;
    marks.push(m);
  }
  const path = marks.filter((m) => m.y <= 0);
  const steep = marks.map((_, i) => exact(spec.steep[0] + (spec.steep[1] - spec.steep[0]) * steeps(i * each - past)));
  const lines: Line[] = [pieces(marks, steep)];

  /** Which way is across it at a mark, to one side: as an angle. */
  const across = (i: number, side: number) => {
    const [a, b] = [marks[Math.max(0, i - 1)]!, marks[Math.min(marks.length - 1, i + 1)]!];
    const far = Math.sqrt(sq(b.x - a.x) + sq(b.z - a.z));
    return { x: ((b.z - a.z) / far) * side, z: (-(b.x - a.x) / far) * side };
  };
  const ramp = Math.ceil((deep / EASY_WAY + past) / each);
  /** The marks where its floor is level, more or less. */
  const [first, last] = [ramp, marks.length - 1 - ramp];

  // --- A gully up each side, which is the easy way out there ---
  const taken: { i: number; side: number }[] = [];
  const flip = random() < 0.5 ? 1 : -1;
  for (const side of [flip, -flip]) {
    // One is nearer each end, so they aren't across from each other.
    const share = side === flip ? 0.05 + random() * 0.3 : 0.65 + random() * 0.3;
    const i = Math.round(first + (last - first) * share);
    taken.push({ i, side });
    const [m, out] = [marks[i]!, across(i, side)];
    // Off at a slant, back along the valley from the nearer end, with a bend partway up.
    const slant = (side === flip ? 1 : -1) * side * (0.35 + random() * 0.35);
    const bend = (random() - 0.5) * 0.7;
    let at: Mark = { x: m.x + out.x * (m.wide + 1), z: m.z + out.z * (m.wide + 1), y: m.y + BLEND / 4, wide: GULLY_WIDE };
    const gully = [at];
    const climb = PAST - at.y;
    for (const [part, turn] of [[0.45, slant], [0.55, slant + bend]] as const) {
      const [sin, cos] = [exact(Math.sin(turn)), exact(Math.cos(turn))];
      const run = (climb * part) / EASY_WAY;
      at = { x: exact(at.x + (out.x * cos - out.z * sin) * run), z: exact(at.z + (out.z * cos + out.x * sin) * run), y: exact(at.y + climb * part), wide: GULLY_WIDE };
      gully.push(at);
    }
    gully[0] = { ...gully[0]!, x: exact(gully[0]!.x), z: exact(gully[0]!.z), y: exact(gully[0]!.y) };
    lines.push(pieces(gully, [GULLY_SIDES, GULLY_SIDES, GULLY_SIDES]));
  }

  // --- Shelves partway up, and bites out of the rim ---
  /** Cuts a level step into one side, `down` under the ground, along it from one mark to another. */
  const cut = (side: number, from: number, to: number, down: number, wide: number) => {
    const line: Mark[] = [];
    for (let i = Math.max(1, from); i <= Math.min(marks.length - 2, to); i++) {
      const [m, out] = [marks[i]!, across(i, side)];
      if (-down - m.y < 1) continue;
      const far = m.wide + outAt(-down - m.y, steep[i]!) + wide - 0.5;
      line.push({ x: exact(m.x + out.x * far), z: exact(m.z + out.z * far), y: exact(-down), wide });
    }
    if (line.length > 1) lines.push(pieces(line, line.map(() => 0.58)));
  };
  for (const side of [1, -1]) {
    const gully = taken.find((t) => t.side === side)!.i;
    if (random() < SHELF_CHANCE || side === flip) {
      const [down, wide, half] = [exact(between(SHELF_DOWN) * deep), exact(between(SHELF_WIDE)), between(SHELF_LONG) / each / 2];
      // At the other end of this side from its gully.
      const middle = gully < (first + last) / 2 ? last - random() * 4 : first + random() * 4;
      cut(side, Math.round(middle - half), Math.round(middle + half), down, wide);
    }
  }
  const bites = BITES[0] + Math.floor(random() * (BITES[1] - BITES[0] + 1));
  for (let k = 0; k < bites; k++) {
    const i = Math.round(first + (last - first) * ((k + random()) / bites));
    cut(random() < 0.5 ? 1 : -1, i, i + 1 + Math.floor(random() * 2), exact(between(BITE_DOWN)), exact(2.5 + random() * 2.5));
  }

  const all = lines.flatMap((l) => l.pieces.map((p) => p.from));
  const reach = deep / spec.steep[0] + 22;
  return {
    path, deep, lines, squares: [new Map(), new Map()],
    x0: Math.min(...all.map((m) => m.x)) - reach, x1: Math.max(...all.map((m) => m.x)) + reach,
    z0: Math.min(...all.map((m) => m.z)) - reach, z1: Math.max(...all.map((m) => m.z)) + reach,
  };
}

/** Digs a valley out of the land, which is `land` high: where the middle of its grid is, how far out from there it goes, how deep it is, and its shape. */
export function digValley(plan: ValleyPlan, land: (x: number, z: number) => number): { x: number; z: number; r: number; h: number; valley: ValleyShape } {
  const [x0, z0] = [Math.floor(plan.x0), Math.floor(plan.z0)];
  const [wide, deep] = [Math.ceil(plan.x1) - x0 + 1, Math.ceil(plan.z1) - z0 + 1];
  const all = new Float32Array(wide * deep);
  let [left, right, near, far, lowestYet] = [wide, 0, deep, 0, 0];
  // A square at a time, with only the pieces that matter there.
  for (let k0 = 0; k0 < deep; k0 += SQUARE) for (let i0 = 0; i0 < wide; i0 += SQUARE) {
    const square = squareAt(plan, x0 + i0, z0 + k0, SQUARE);
    // The land's no steeper than one up for one along, so the shape's nowhere near it.
    if (square.low > land(x0 + i0 + SQUARE / 2, z0 + k0 + SQUARE / 2) + SQUARE * Math.SQRT1_2 + RIM) continue;
    for (let k = k0; k < Math.min(deep, k0 + SQUARE); k++) for (let i = i0; i < Math.min(wide, i0 + SQUARE); i++) {
      const shape = shapeAt(square, x0 + i, z0 + k);
      const was = land(x0 + i, z0 + k);
      const now = lowest(was, shape, RIM);
      if (now >= was) {
        // Neither is ever steep enough for them to meet any sooner than this.
        i += Math.max(0, Math.floor((shape - was - RIM) / (BIG_STEEP * 2.2)) - 1);
        continue;
      }
      all[k * wide + i] = now - was;
      lowestYet = Math.min(lowestYet, now);
      [left, right, near, far] = [Math.min(left, i), Math.max(right, i), Math.min(near, k), Math.max(far, k)];
    }
  }
  const [cx, cz] = [Math.round((left + right) / 2), Math.round((near + far) / 2)];
  let reach = 0;
  for (let k = near; k <= far; k++) for (let i = left; i <= right; i++) if (all[k * wide + i]! < 0) reach = Math.max(reach, (i - cx) * (i - cx) + (k - cz) * (k - cz));
  // As with a big hill, it reaches one cell further on its way back to nothing.
  const half = Math.ceil(Math.sqrt(reach)) + 2;
  const size = half * 2 + 1;
  const heights = new Float32Array(size * size);
  for (let k = near; k <= far; k++) for (let i = left; i <= right; i++) heights[(k - cz + half) * size + i - cx + half] = all[k * wide + i]!;
  return { x: x0 + cx, z: z0 + cz, r: half, h: lowestYet, valley: { half, heights, path: plan.path } };
}

/** What `digValley` would dig out of flat ground, for somewhere that only asks how deep it is at a few spots. */
export interface FlatDig {
  /** Where the middle of its grid would be, and how far out from there it'd go. */
  x: number; z: number; half: number;
  /** How high the ground is at (dx, dz) from there, which must be within `half`. */
  height(dx: number, dz: number): number;
}

/** Digs a valley out of flat ground, just as `digValley` would, but only works out where its edge is. The rest waits until it's asked for. */
export function digFlat(plan: ValleyPlan): FlatDig {
  const [x0, z0] = [Math.floor(plan.x0), Math.floor(plan.z0)];
  const [wide, deep] = [Math.ceil(plan.x1) - x0 + 1, Math.ceil(plan.z1) - z0 + 1];
  const squares = new Map<number, Square>();
  const squareOf = (i: number, k: number): Square => {
    const [across, down] = [Math.floor(i / SQUARE), Math.floor(k / SQUARE)];
    const name = across * 4096 + down;
    let square = squares.get(name);
    if (!square) squares.set(name, square = squareAt(plan, x0 + across * SQUARE, z0 + down * SQUARE, SQUARE));
    return square;
  };
  const shapeOn = (i: number, k: number) => shapeAt(squareOf(i, k), x0 + i, z0 + k);
  /** The first that's dug in a row, going one way along it from `i`, or -1 if none is. */
  const edgeOf = (k: number, i: number, way: 1 | -1): number => {
    while (i >= 0 && i < wide) {
      const over = squareOf(i, k).low - RIM;
      const shape = over > 0 ? 0 : shapeOn(i, k);
      if (over <= 0 && lowest(0, shape, RIM) < 0) return i;
      // On to the next square if there's nothing in this one. Otherwise, it's never steep enough to get down there any sooner than this.
      if (over > 0) i = way > 0 ? (Math.floor(i / SQUARE) + 1) * SQUARE : Math.floor(i / SQUARE) * SQUARE - 1;
      else i += way * Math.max(1, Math.floor((shape - RIM) / (BIG_STEEP * 2.2)));
    }
    return -1;
  };
  /** Each row with anything dug, and the first and the last that is. */
  const rows: (readonly [k: number, first: number, last: number])[] = [];
  for (let k = 0; k < deep; k++) {
    const first = edgeOf(k, 0, 1);
    if (first >= 0) rows.push([k, first, edgeOf(k, wide - 1, -1)]);
  }
  const [left, right] = [Math.min(...rows.map(([, first]) => first)), Math.max(...rows.map(([, , last]) => last))];
  const [cx, cz] = [Math.round((left + right) / 2), Math.round((rows[0]![0] + rows.at(-1)![0]) / 2)];
  // The furthest in each row is at one end of it or the other.
  const reach = Math.max(...rows.flatMap(([k, first, last]) => [first, last].map((i) => (i - cx) * (i - cx) + (k - cz) * (k - cz))));
  const half = Math.ceil(Math.sqrt(reach)) + 2;
  const size = half * 2 + 1;
  const heights = new Float32Array(size * size).fill(NaN);
  const [x, z] = [x0 + cx, z0 + cz];
  return {
    x, z, half,
    height(dx, dz) {
      const [i, k] = [Math.floor(dx + half), Math.floor(dz + half)];
      for (const at of [k * size + i, k * size + i + 1, (k + 1) * size + i, (k + 1) * size + i + 1]) {
        if (Number.isNaN(heights[at])) heights[at] = Math.min(0, lowest(0, shapeOn(cx - half + (at % size), cz - half + Math.floor(at / size)), RIM));
      }
      return bigHeight({ half, heights }, dx, dz);
    },
  };
}
