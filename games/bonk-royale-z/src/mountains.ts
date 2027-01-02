/**
 * Neon's folded land: mountains like creased paper, and a winding canyon between them. neon.ts decides where they go;
 * this works out their shape.
 *
 * A mountain is a handful of flat triangles round its top. Its ways down take turns: a ridge, then a gully, then a ridge. One
 * ridge runs out further than the rest, which is the gentle way up. Once it's folded, it's stretched or squeezed until its
 * steepest triangle is as steep as it should be, so none ever is steeper. The canyon is dug the way the Forest's valleys
 * are (valleys.ts), and then folded: its heights are only kept at scattered spots, with flat triangles between them.
 *
 * Both are written down as a grid of heights one unit apart, like a big hill (hills.ts), and for the same reason come out
 * the same on the server and in every browser: sines and cosines go through `exact`, and the rest is sums and square roots.
 */
import { exact } from './hills.ts';
import type { BigShape } from './hills.ts';
import type { FlatDig } from './valleys.ts';

/** A crease, or the line along a mountain's foot: from one end to the other, from the middle of the shape. They glow. */
export type Fold = readonly [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];
type Spot = readonly [x: number, y: number, z: number];
type Triangle = readonly [Spot, Spot, Spot];

// Change these to tune the mountains.
/** The steepest a tall one's sides get (rise over run), as on the other maps' big hills, and a low one's. */
export const TALL_STEEP = 0.66;
export const LOW_STEEP: readonly [number, number] = [0.42, 0.58];
/** How high they are: the one over the town, the other tall ones, and the low ones. */
export const TALLEST: readonly [number, number] = [23, 25];
export const TALL: readonly [number, number] = [16, 19.5];
export const LOW: readonly [number, number] = [6.5, 11.5];
/** How many ways down each has, half of them ridges. */
const WAYS: Record<'tall' | 'low', readonly number[]> = { tall: [8, 10], low: [6, 8] };
/** How steep each way down is before it's stretched: the gentle one, the other ridges, and the gullies between them. */
const WAY_STEEP = { gentle: [0.42, 0.45], ridge: [0.48, 0.55], gully: [0.56, 0.63] } as const;
/** Partway down, how far out a ridge stands and a gully's cut in, as a share of how high the mountain is. */
const CREASED: readonly [number, number] = [0.03, 0.065];
/** How far across its top is, from the middle, and how much lower its corners are than the middle, as shares of how high it is. */
const TOP = { wide: [0.16, 0.3], dips: [0.03, 0.09] } as const;
/** How many ways of folding each are tried. */
const TRIES = 10;
/** How far apart the canyon's corners are, and how far each is moved off the grid they'd be on. */
const CORNERS = 7;
const SCATTER = 1.9;
/** Two triangles that bend less than this where they meet have no line there. It's how much the slope changes. */
const BEND = 0.16;

/** How much a flat triangle rises for each unit along x and along z. */
function slopeOf([a, b, c]: Triangle): [number, number] {
  const [ux, uy, uz, vx, vy, vz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const size = ux * vz - uz * vx;
  return [(uy * vz - uz * vy) / size, (ux * vy - uy * vx) / size];
}
const steepOf = (t: Triangle): number => {
  const [x, z] = slopeOf(t);
  return Math.sqrt(x * x + z * z);
};

/** Writes flat triangles down as a grid of heights. */
function gridOf(triangles: readonly Triangle[], half: number): Float32Array {
  const size = half * 2 + 1;
  const heights = new Float32Array(size * size);
  for (const t of triangles) {
    const [a, b, c] = t;
    const [sx, sz] = slopeOf(t);
    const area = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]);
    const inside = (p: Spot, q: Spot, x: number, z: number) => ((q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - p[0])) * area >= -1e-7;
    const reach = (k: 0 | 2) => [Math.ceil(Math.min(a[k], b[k], c[k]) - 1e-7), Math.floor(Math.max(a[k], b[k], c[k]) + 1e-7)] as const;
    const [[x0, x1], [z0, z1]] = [reach(0), reach(2)];
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      if (!inside(a, b, x, z) || !inside(b, c, x, z) || !inside(c, a, x, z)) continue;
      const y = a[1] + (x - a[0]) * sx + (z - a[2]) * sz;
      heights[(z + half) * size + x + half] = Math.abs(y) < 1e-6 ? 0 : y;
    }
  }
  return heights;
}

/** Every line between two triangles that bend where they meet, or with flat ground past it. */
function foldsOf(triangles: readonly Triangle[], least: number): Fold[] {
  const edges = new Map<string, { from: Spot; to: Spot; slopes: [number, number][] }>();
  const name = (p: Spot) => `${p[0]},${p[2]}`;
  for (const t of triangles) for (let i = 0; i < 3; i++) {
    const [p, q] = [t[i]!, t[(i + 1) % 3]!];
    const [from, to] = name(p) < name(q) ? [p, q] : [q, p];
    const key = `${name(from)} ${name(to)}`;
    const edge = edges.get(key);
    if (edge) edge.slopes.push(slopeOf(t));
    else edges.set(key, { from, to, slopes: [slopeOf(t)] });
  }
  return [...edges.values()].flatMap(({ from, to, slopes: [a, b = [0, 0]] }) => (
    Math.sqrt((a![0] - b[0]) * (a![0] - b[0]) + (a![1] - b[1]) * (a![1] - b[1])) < least ? [] : [[...from, ...to] as const]
  ));
}

/** Folds a mountain `h` high, from its own share of the map's random numbers. `steep` is its steepest. */
export function mountain(random: () => number, size: 'tall' | 'low', h: number, steep: number): { r: number; h: number; big: BigShape } {
  const between = ([min, max]: readonly [number, number]) => min + random() * (max - min);
  const ways = WAYS[size][Math.floor(random() * WAYS[size].length)]!;
  const fold = () => {
    const start = random() * Math.PI * 2;
    /** For each way down: the corner of the top, one partway, and the foot. */
    const down = Array.from({ length: ways }, (_, i) => {
      const way = start + ((i + between([-0.2, 0.2])) / ways) * Math.PI * 2;
      const [sin, cos] = [exact(Math.sin(way)), exact(Math.cos(way))];
      const ridge = i % 2 === 0;
      const foot = h / between(i === 0 ? WAY_STEEP.gentle : ridge ? WAY_STEEP.ridge : WAY_STEEP.gully);
      const top = { out: h * between(TOP.wide), y: h * (1 - between(TOP.dips)) };
      const share = between([0.42, 0.58]);
      // The gentle way goes straight down, so it's gentle all the way.
      const crease = i === 0 ? 0 : h * between(CREASED) * (ridge ? 1 : -1);
      const middle = { out: top.out + (foot - top.out) * share, y: top.y * (1 - share) + crease };
      return [top, middle, { out: foot, y: 0 }].map(({ out, y }): Spot => [sin * out, y, cos * out]);
    });
    const rough: Triangle[] = [];
    for (let i = 0; i < ways; i++) {
      const [here, next] = [down[i]!, down[(i + 1) % ways]!];
      rough.push([[0, h, 0], here[0]!, next[0]!]);
      for (const k of [0, 1]) {
        // Each four-cornered piece is folded from the gully's upper corner to the ridge's lower one.
        if (i % 2 === 0) rough.push([here[k]!, here[k + 1]!, next[k]!], [next[k]!, here[k + 1]!, next[k + 1]!]);
        else rough.push([here[k]!, here[k + 1]!, next[k + 1]!], [here[k]!, next[k + 1]!, next[k]!]);
      }
    }
    return { down, rough, wider: Math.max(...rough.map(steepOf)) / steep };
  };
  // Folded a few times over, and the one that needs stretching least is used: it's as steep as can be nearly all round.
  const { down, rough, wider } = Array.from({ length: TRIES }, fold).reduce((a, b) => (b.wider < a.wider ? b : a));
  const fitted = ([x, y, z]: Spot): Spot => [exact(x * wider), exact(y), exact(z * wider)];
  const triangles = rough.map((t) => t.map(fitted) as unknown as Triangle);
  const far = Math.max(...down.map(([, , foot]) => Math.sqrt(foot![0] * foot![0] + foot![2] * foot![2]))) * wider;
  const half = Math.ceil(far) + 2;
  return { r: half, h, big: { half, heights: gridOf(triangles, half), folds: foldsOf(triangles, 0) } };
}

/** Folds something that's been dug (see `digFlat` in valleys.ts) out of flat triangles, none steeper than `steep`. Its folds are only worked out once they're asked for. */
export function foldDug({ half: was, height }: Pick<FlatDig, 'half' | 'height'>, random: () => number, steep: number): { half: number; heights: Float32Array; folds: () => Fold[] } {
  const count = Math.ceil((was + CORNERS) / CORNERS);
  const half = count * CORNERS + 2;
  const corner = Array.from({ length: count * 2 + 1 }, (_, k) => Array.from({ length: count * 2 + 1 }, (__, i): Spot => {
    const [dx, dz] = [(random() * 2 - 1) * SCATTER, (random() * 2 - 1) * SCATTER];
    const [x, z] = [exact((i - count) * CORNERS + dx), exact((k - count) * CORNERS + dz)];
    const inside = Math.abs(x) < was && Math.abs(z) < was;
    const y = inside ? height(x, z) : 0;
    return [x, y > -0.35 ? 0 : exact(y), z];
  }));
  let triangles: Triangle[] = [];
  for (let k = 0; k < count * 2; k++) for (let i = 0; i < count * 2; i++) {
    const [a, b, c, d] = [corner[k]![i]!, corner[k]![i + 1]!, corner[k + 1]![i]!, corner[k + 1]![i + 1]!];
    if (a[1] === 0 && b[1] === 0 && c[1] === 0 && d[1] === 0) continue;
    triangles.push(...((i + k) % 2 ? [[a, c, b], [b, c, d]] : [[a, c, d], [a, d, b]]) as Triangle[]);
  }
  // Between far corners it can come out a little steeper than what was dug, and then all of it's made shallower.
  const share = Math.min(1, steep / Math.max(...triangles.map(steepOf)));
  if (share < 1) triangles = triangles.map((t) => t.map(([x, y, z]) => [x, exact(y * share), z]) as unknown as Triangle);
  return { half, heights: gridOf(triangles, half), folds: () => foldsOf(triangles, BEND) };
}
