/**
 * The Neon map's layout: where its mountains and its canyon go, the strip (the little town along one wide road), and the
 * cover spread over the open grid. It's all worked out from the seed, the same on the server and in every browser, so
 * anything a place depends on is sums and square roots, or goes through `exact` (see hills.ts). How it looks is in neonlook.ts.
 *
 * Everything in the town is laid out `u` along the road and `v` across it from its middle. Half the maps have the road along
 * x, and half along z.
 */
import type { Arena, Hill, Look, Strip, Tree } from './arena.ts';
import { exact } from './hills.ts';
import { foldDug, LOW, LOW_STEEP, mountain, TALL, TALL_STEEP, TALLEST } from './mountains.ts';
import { digFlat, planValley, shapeAt } from './valleys.ts';

/** Where the town is: which way its road goes, where the side streets cross it, and how far out from the middle it reaches along it. */
export interface NeonStrip { alongX: boolean; crossings: readonly number[]; reach: number }

// Change these to tune the strip, in units.
/** Half how wide the main road and a side street are. */
export const MAIN_HALF = 7;
const SIDE_HALF = 5;
/** How far out from the middle of the main road the shops' fronts are, all in line, and the back of the town. */
export const FRONTS = 10;
const BACK = 44;
/** About how far apart the side streets are, and how far the town goes on past the last of them. */
const APART = 62;
const PAST = 34;
/** How deep the buildings along the main road are and the ones behind them, and how wide the alley between is. */
const FRONT_DEEP = 14;
const BACK_DEEP = 12;
const ALLEY = 5;
/** How wide a building is, the alleys between them, and how high they are: a low one, with steps up to its roof, and the rest. */
const WIDE = [12, 19] as const;
const GAP = [3.2, 4.4] as const;
export const LOW_ROOF = 5.2;
const HIGH = [7.5, 16] as const;
const LOW_SHARE = 0.4;
/** The blocks up to a low roof: each is a jump up from the last. */
const STEP_UP = 1.3;

// And the land.
/** How many of each there are: as well as the one over the town. */
export const TALL_COUNT = 3;
export const LOW_COUNT = 6;
/** The land's kept clear in squares this wide, and nothing but flat ground is this close to the map's edge. */
const CELL = 4;
const EDGE = 12;
/** Anywhere on open ground further than this from cover gets some. */
const LONELY = 10;
/** How far from straight the ground under a low wall can be. */
const CREASE = 0.05;

const range = (from: number, to: number, by: number) => Array.from({ length: Math.ceil((to - from) / by) }, (_, i) => from + i * by);

/** Where the town goes: from the seed alone, as the land has to keep off it. */
export function neonStrip(random: () => number): NeonStrip {
  const alongX = random() < 0.5;
  // Even numbers, so the road's edges meet the ground's own squares.
  const jog = () => Math.round((random() * 2 - 1) * 4) * 2;
  const crossings = [-APART + jog(), jog(), APART + jog()];
  return { alongX, crossings, reach: Math.max(-crossings[0]!, crossings[2]!) + SIDE_HALF + PAST };
}

/** The mountains and the canyon, on a map that reaches `half` from its middle. The canyon comes last. */
export function neonLand(random: () => number, half: number, strip: NeonStrip): Hill[] {
  const between = ([min, max]: readonly [number, number]) => min + random() * (max - min);
  const across = (half * 2) / CELL;
  let best: Hill[] = [];
  for (let round = 0; round < 40; round++) {
    /** The squares that are taken: by the town, by the road, and by what's been put down so far. */
    const taken = new Uint8Array(across * across);
    const mark = (x0: number, x1: number, z0: number, z1: number) => {
      const cell = (n: number) => Math.min(across - 1, Math.max(0, Math.floor((n + half) / CELL)));
      for (let k = cell(z0); k <= cell(z1); k++) for (let i = cell(x0); i <= cell(x1); i++) taken[k * across + i] = 1;
    };
    for (const [u, v] of [[strip.reach + 6, BACK + 4], [half, MAIN_HALF + 7]] as const) mark(...(strip.alongX ? [-u, u, -v, v] as const : [-v, v, -u, u] as const));
    const hills: Hill[] = [];
    /** Puts a shape down with its middle here, if all of it has room. */
    const place = (x: number, z: number, hill: Omit<Hill, 'x' | 'z'>): boolean => {
      const { half: reach, heights } = (hill.big ?? hill.valley)!;
      const size = reach * 2 + 1;
      const cells: number[] = [];
      for (let k = 0; k < size; k += 2) for (let i = 0; i < size; i += 2) {
        if (heights[k * size + i] === 0) continue;
        const [px, pz] = [x - reach + i, z - reach + k];
        if (Math.abs(px) > half - EDGE || Math.abs(pz) > half - EDGE) return false;
        const at = Math.floor((pz + half) / CELL) * across + Math.floor((px + half) / CELL);
        if (taken[at]) return false;
        if (cells.at(-1) !== at) cells.push(at);
      }
      for (const at of cells) for (const dk of [-1, 0, 1]) for (const di of [-1, 0, 1]) taken[at + dk * across + di] = 1;
      hills.push({ x, z, ...hill });
      return true;
    };
    const even = (n: number) => Math.round(n / 2) * 2;
    /** Tries somewhere for it, `tries` times. */
    const settle = (hill: Omit<Hill, 'x' | 'z'>, tries: number, spot: () => readonly [number, number]): boolean => {
      for (let i = 0; i < tries; i++) {
        const [x, z] = spot();
        if (place(even(x), even(z), hill)) return true;
      }
      return false;
    };
    const anywhere = (r: number) => () => [(random() * 2 - 1) * (half - EDGE - r * 0.6), (random() * 2 - 1) * (half - EDGE - r * 0.6)] as const;

    // The tallest stands right over the town, on one side of it or the other.
    const side = random() < 0.5 ? 1 : -1;
    const main = mountain(random, 'tall', exact(between(TALLEST)), TALL_STEEP);
    let near = BACK + main.r * 0.6;
    if (!settle(main, 60, () => {
      const [u, v] = [(random() * 2 - 1) * 46, side * near++];
      return strip.alongX ? [u, v] : [v, u];
    })) continue;
    for (let i = 0; i < TALL_COUNT; i++) {
      const hill = mountain(random, 'tall', exact(between(TALL)), TALL_STEEP);
      settle(hill, 250, anywhere(hill.r));
    }
    if (hills.length < TALL_COUNT) continue;
    // The canyon, wherever there's room for all of it. It's planned on flat ground, as the mountains keep off it.
    const free = (x: number, z: number) => Math.abs(x) < half - EDGE && Math.abs(z) < half - EDGE && !taken[Math.floor((z + half) / CELL) * across + Math.floor((x + half) / CELL)];
    const fits = (x: number, z: number, by: number) => [[0, 0], [by, 0], [-by, 0], [0, by], [0, -by]].every(([dx, dz]) => free(x + dx!, z + dz!));
    let canyon: Hill | null = null;
    for (let i = 0; i < 700 && !canyon; i++) {
      const [x, z] = anywhere(40)();
      const plan = planValley(random, 'canyon', exact(x), exact(z), random() * Math.PI * 2, fits);
      // A rough look at all of it first, as digging one takes a while and most don't fit.
      if (!plan || range(Math.ceil(plan.x0), plan.x1, 9).some((px) => range(Math.ceil(plan.z0), plan.z1, 9).some((pz) => !free(px, pz) && shapeAt(plan, px, pz) < -0.5))) continue;
      const dug = digFlat(plan);
      const folded = foldDug(dug, random, TALL_STEEP);
      let deepest = 0;
      for (const y of folded.heights) deepest = Math.min(deepest, y);
      const { half: r, heights } = folded;
      if (!place(dug.x, dug.z, { r, h: deepest, valley: { half: r, heights, path: plan.path } })) continue;
      canyon = { ...hills.pop()!, valley: { half: r, heights, folds: folded.folds(), path: plan.path } };
    }
    if (!canyon) continue;
    for (let i = 0; i < LOW_COUNT; i++) {
      const hill = mountain(random, 'low', exact(between(LOW)), between(LOW_STEEP));
      settle(hill, 120, anywhere(hill.r));
    }
    hills.push(canyon);
    if (hills.length > best.length) best = hills;
    if (hills.length >= TALL_COUNT + LOW_COUNT + 1) break;
  }
  return best;
}

interface Builder {
  random: () => number;
  /** The random numbers for what's put in the canyon. */
  down: () => number;
  box(x: number, z: number, width: number, depth: number, h: number, look: Look, gap?: number): boolean;
  tree(x: number, z: number, size: number, kind: Tree['kind'], spacing: number): boolean;
  /** Whether there's a box less than `gap` from (x, z). */
  boxNear(x: number, z: number, gap: number): boolean;
  /** How high the ground is. */
  ground(x: number, z: number): number;
  /** Somewhere on a valley's floor. */
  floorSpot(hill: Hill): readonly [number, number];
}

/** Builds the strip, and puts cover all over the rest. */
export function buildNeon(a: Arena, half: number, { random, down, box, tree, boxNear, ground, floorSpot }: Builder): void {
  const strip = a.strip!;
  const { alongX, crossings, reach } = strip;
  const between = (min: number, max: number, roll = random) => min + roll() * (max - min);
  /** The same in the town's own directions: `long` along the road and `deep` across it. */
  const put = (u: number, v: number, long: number, deep: number, h: number, look: Look, gap = 0) => (alongX ? box(u, v, long, deep, h, look, gap) : box(v, u, deep, long, h, look, gap));
  const lay = (u0: number, u1: number, v0: number, v1: number, look: Strip['look']) => a.strips.push(alongX ? { x0: u0, x1: u1, z0: v0, z1: v1, look } : { x0: v0, x1: v1, z0: u0, z1: u1, look });
  const palm = (u: number, v: number, size: number) => (alongX ? tree(u, v, size, 'palm', 5) : tree(v, u, size, 'palm', 5));

  // --- The strip ---
  lay(-half, half, -MAIN_HALF, MAIN_HALF, 'road');
  for (const at of crossings) for (const s of [-1, 1]) lay(at - SIDE_HALF, at + SIDE_HALF, s < 0 ? -BACK : MAIN_HALF, s < 0 ? -MAIN_HALF : BACK, 'road');
  const ends = [-reach, ...crossings.flatMap((at) => [at - SIDE_HALF, at + SIDE_HALF]), reach];
  for (let i = 0; i < ends.length; i += 2) for (const s of [-1, 1]) {
    const [from, to] = [ends[i]!, ends[i + 1]!];
    lay(from, to, s < 0 ? -BACK : MAIN_HALF, s < 0 ? -MAIN_HALF : BACK, 'sidewalk');
    /** A row of buildings along the block, `near` from the road, with alleys between them. */
    const row = (near: number, deep: number, full: number, each: (u: number, wide: number, low: boolean) => void) => {
      for (let u = from + 2; to - 2 - u >= WIDE[0];) {
        const room = to - 2 - u;
        // What's left over goes on the last one, if it isn't too much.
        const wide = room < WIDE[1] + 2 ? Math.min(room, WIDE[1] + 2) : Math.max(WIDE[0], Math.min(between(...WIDE), room - WIDE[0] - GAP[1]));
        const low = random() < LOW_SHARE;
        if (random() < full) {
          put(u + wide / 2, s * (near + deep / 2), wide, deep, low ? LOW_ROOF : between(...HIGH), 'building');
          each(u, wide, low);
        }
        const gap = between(...GAP);
        // A palm on the sidewalk in front of most alleys.
        if (near === FRONTS && u + wide + gap < to - 2 && random() < 0.8) palm(u + wide + gap / 2, s * (MAIN_HALF + 1.4), between(0.95, 1.2));
        u += wide + gap;
      }
    };
    row(FRONTS, FRONT_DEEP, 0.96, (u, wide, low) => {
      if (!low) return;
      // Blocks like stairs in the alley behind, up to its roof, from one end or the other.
      const way = random() < 0.5 ? 1 : -1;
      const start = way > 0 ? u + 1.5 : u + wide - 1.5;
      for (let n = 0; n < 3; n++) put(start + way * n * 2, s * (FRONTS + FRONT_DEEP + 1.05), 2, 2, STEP_UP * (n + 1), 'cube');
    });
    row(FRONTS + FRONT_DEEP + ALLEY, BACK_DEEP, 0.72, () => {});
    for (let n = 0; n < 5; n++) put(between(from + 2, to - 2), s * between(FRONTS + FRONT_DEEP + 1, BACK - 1), 1.5, 1.5, 1.5, 'crate', 0.9);
    if (random() < 0.8) put(between(from + 4, to - 4), s * (MAIN_HALF + 1), 3, 0.8, 0.6, 'bench', 1);
  }
  // Parked cars: along both curbs of the main road, all the way, and down the side streets.
  const clearOfStreets = (u: number) => crossings.every((at) => Math.abs(u - at) > SIDE_HALF + 4);
  for (let u = -half + 8; u < half - 8; u += between(13, 26)) for (const s of [-1, 1]) {
    const at = u + between(-4, 4);
    if (random() < 0.72 && clearOfStreets(at)) put(at, s * (MAIN_HALF - 1.5), 4.6, 2.2, 1.5, 'car', 2);
  }
  for (const at of crossings) for (const s of [-1, 1]) if (random() < 0.7) put(at + (random() < 0.5 ? -1 : 1) * (SIDE_HALF - 1.4), s * between(15, 38), 2.2, 4.6, 1.5, 'car', 1.5);

  // --- The canyon's floor ---
  const rock = (x: number, z: number, roll = random) => box(x, z, between(1.8, 4.5, roll), between(1.8, 4.5, roll), between(1.1, 2.8, roll), 'rock', 2.5);
  const cube = (x: number, z: number, roll = random) => {
    const wide = between(1.9, 3.1, roll);
    return box(x, z, wide, wide, wide * 0.9, 'cube', 2.5);
  };
  for (const hill of a.hills) {
    if (!hill.valley) continue;
    for (const [count, place] of [[5, rock], [4, cube], [7, (x: number, z: number) => tree(x, z, between(0.9, 1.25, down), 'palm', 6)]] as const) {
      for (let i = 0, placed = 0; i < count * 40 && placed < count; i++) if (place(...floorSpot(hill), down)) placed++;
    }
  }

  // --- The open grid ---
  /** Whether it's out of town and off the road. */
  const open = (x: number, z: number) => {
    const [u, v] = alongX ? [x, z] : [z, x];
    return Math.abs(v) > MAIN_HALF + 2 && (Math.abs(u) > reach + 2 || Math.abs(v) > BACK + 2);
  };
  const pyramid = (x: number, z: number) => {
    const wide = between(4.1, 5.4);
    return box(x, z, wide, wide, 0.35, 'pyramid', 3);
  };
  const wall = (x: number, z: number) => {
    const long = between(4.5, 7.5);
    const [dx, dz] = random() < 0.5 ? [long / 2, 0] : [0, long / 2];
    // One's too long to lie across a crease.
    const [from, to] = [ground(x - dx, z - dz), ground(x + dx, z + dz)];
    if ([0.25, 0.5, 0.75].some((t) => Math.abs(ground(x + dx * (t * 2 - 1), z + dz * (t * 2 - 1)) - from - (to - from) * t) > CREASE)) return false;
    return dx ? box(x, z, long, 0.7, 1.3, 'wall', 2.5) : box(x, z, 0.7, long, 1.3, 'wall', 2.5);
  };
  const crate = (x: number, z: number) => box(x, z, 1.5, 1.5, 1.5, 'crate', 1.5);
  const scatter = (count: number, tries: number, place: (x: number, z: number) => boolean) => {
    for (let i = 0, placed = 0; i < tries && placed < count; i++) {
      const [x, z] = [between(-half + 4, half - 4), between(-half + 4, half - 4)];
      if (open(x, z) && place(x, z)) placed++;
    }
  };
  scatter(46, 1500, pyramid);
  scatter(52, 1500, cube);
  scatter(50, 1500, wall);
  scatter(55, 1200, rock);
  scatter(60, 1200, crate);
  scatter(190, 5000, (x, z) => tree(x, z, between(0.9, 1.35), 'palm', 5));
  // Then wherever there's still a long way to run with nothing to hide behind. A low crate of its own is enough.
  const lonely = (x: number, z: number) => !boxNear(x, z, LONELY);
  for (const x of range(-half + 8, half - 2, 9)) for (const z of range(-half + 8, half - 2, 9)) {
    if (!lonely(x, z) || !open(x, z)) continue;
    const kinds = [cube, wall, pyramid, rock, crate];
    for (let i = 0; i < 24; i++) if (kinds[Math.floor(random() * kinds.length)]!(x + between(-3.5, 3.5), z + between(-3.5, 3.5))) break;
  }
  // On the road that's another parked car.
  for (const u of range(-half + 8, half - 7, 9)) {
    if (Math.abs(u) < reach || !(alongX ? lonely(u, 0) : lonely(0, u))) continue;
    put(u, (random() < 0.5 ? -1 : 1) * (MAIN_HALF - 1.5), 4.6, 2.2, 1.5, 'car', 1);
  }
}
