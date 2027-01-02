/**
 * The fine detail on the big hills and in the valleys: roots, stones and mossy clumps in the Forest, and weathered rock and
 * tufts of grass on the Island. A picture of how high it all is really pushes the ground in and out on the
 * graphics card (displacement mapping), so a hill is rough up close and against the sky.
 *
 * It's only for looks. Where people walk and what stops a shot is the real ground (hills.ts), which this
 * is never further than `BUMP` from. This is the part that's plain math, so the tests can run it without a
 * browser: the pictures, where they show, how fine the ground is drawn, and `Bumps`, which works out what
 * the graphics card does, for standing things on it. hillside.ts draws it.
 */
import { groundAt, HALF, trunkRadius } from './arena.ts';
import type { Arena } from './arena.ts';
import { bigHeight } from './hills.ts';
import { step } from './materials.ts';
import { driftPicture, picturesOf, toScreen } from './surfaces.ts';
import type { Sheet, Spot, SurfacePictures, SurfaceRecipe } from './surfaces.ts';

/** Change these to tune it: the furthest the ground is ever pushed up or down, in units. */
export const BUMP = 0.2;
/** How wide one picture is on the ground, in units, and how many pixels across it is at High and at Medium. */
export const BUMP_WIDE = 14;
export const BUMP_PIXELS = { full: 1024, light: 512 } as const;
/** A big hill has none where it's lower than the first of these, and all of it from the second. A valley's the same the other way up: by how far down it is. */
const FOOT = [1, 3.5] as const;
/** How much room things standing on a hill have round them with no detail, and how far it takes to come back. */
const CLEAR = { box: 0.6, strip: 0.5, pad: 3, pickup: 1.1, loot: 1.6, vehicle: 2.4, tree: 0.15, bush: 0.9 };
const EASE = 1.6;
/** Every so often it's laid from another part of the picture, so you never see the same stones in a row: how far apart that is, and how many parts. */
export const PATCH_WIDE = 149;
export const PATCHES = 3;
/** How suddenly one part melts into the next. */
export const PATCH_EASE = [0.38, 0.62] as const;

// --- The pictures ---

export type HillKind = 'forest' | 'island';
/**
 * Like the other surfaces' recipes, but `glass` is how much of a spot is bare stone or root, which has the
 * color it says. The rest is ground cover, whose color is what the ground's own is multiplied by, up to `COVER`.
 */
type HillRecipe = Pick<SurfaceRecipe, 'paint' | 'deep'>;
/** High enough that ground cover comes out about as bright in the picture as stone does, so there's no pale line round a stone where the two blur together. */
export const COVER = 5;
type Color = readonly [red: number, green: number, blue: number];

const TAU = Math.PI * 2;
/** The slopes in its picture are the ones it really has. */
const deep = (BUMP * 2) / BUMP_WIDE;
const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Paints a spot as ground cover that multiplies the ground's own color by this, `light` times. */
const cover = (s: Spot, [red, green, blue]: Color, light = 1) => {
  s.glass = 0;
  [s.red, s.green, s.blue] = [toScreen(clamp((red * light) / COVER)), toScreen(clamp((green * light) / COVER)), toScreen(clamp((blue * light) / COVER))];
};
const bare = (s: Spot, [red, green, blue]: Color, light = 1) => {
  s.glass = 1;
  [s.red, s.green, s.blue] = [red * light, green * light, blue * light];
};

/** Lays stones: a few rounded lumps each, `least` to `most` across in units, sunk into the ground. */
function stones(sheet: Sheet, count: number, least: number, most: number, up: number, color: Color): void {
  for (let i = 0; i < count; i++) {
    const [u, v] = [sheet.random(), sheet.random()];
    const long = (least + (most - least) * sheet.random() ** 2.2) / 2 / BUMP_WIDE;
    const turn = sheet.random() * Math.PI;
    // Small ones don't stand up as far.
    const high = Math.min(up, 0.09 + (long * 2 * BUMP_WIDE) * 0.55);
    const tone = 0.82 + 0.34 * sheet.random();
    const warm = 0.05 * (sheet.random() - 0.5);
    for (let k = 0; k < 3; k++) {
      const [dx, dy] = [(sheet.random() - 0.5) * long, (sheet.random() - 0.5) * long];
      const lump = k === 0 ? 1 : 0.72 + 0.2 * sheet.random();
      sheet.oval(u + dx, v + dy, long * lump, long * lump * (0.62 + 0.3 * sheet.random()), turn + (sheet.random() - 0.5) * 0.9, (s, a, b) => {
        // Steep at the sides and flatter on top.
        const dome = Math.min(1, 1.12 * (1 - (a * a + b * b) ** 1.6) ** 0.6);
        const y = 0.42 + high * dome * lump;
        if (y < s.high) return;
        s.high = y;
        bare(s, [color[0] * (1 + warm), color[1], color[2] * (1 - warm)], tone * (0.74 + 0.28 * dome));
      });
    }
  }
}

/** Heaps up soft clumps of moss or grass, `least` to `most` across in units. */
function clumps(sheet: Sheet, count: number, least: number, most: number, up: number, colors: readonly Color[]): void {
  for (let i = 0; i < count; i++) {
    const long = (least + (most - least) * sheet.random() ** 1.5) / 2 / BUMP_WIDE;
    const high = up * (0.5 + 0.5 * sheet.random());
    const color = colors[Math.floor(sheet.random() * colors.length)]!;
    const tone = 0.88 + 0.24 * sheet.random();
    sheet.oval(sheet.random(), sheet.random(), long, long * (0.7 + 0.3 * sheet.random()), sheet.random() * Math.PI, (s, a, b) => {
      const dome = (1 - a * a - b * b) ** 0.7;
      const y = 0.36 + high * dome;
      if (y < s.high) return;
      s.high = y;
      cover(s, color, tone * (0.66 + 0.42 * dome));
    });
  }
}

const HILL_RECIPES: Record<HillKind, HillRecipe> = {
  /** Mossy hummocks and bare earth, with roots winding through and stones half buried in it. */
  forest: {
    deep,
    paint(sheet) {
      sheet.fill((s, _u, _v, n) => {
        const clod = 0.45 * n.soft(24, 24, 3) + 0.35 * n.soft(56, 56, 4) + 0.2 * n.soft(150, 150, 5);
        s.high = 0.46 + 0.26 * (n.soft(6, 6, 6) - 0.5) + 0.26 * (clod - 0.5);
        cover(s, [1.22, 1.02, 0.95], 0.7 + 0.55 * clod);
      });
      clumps(sheet, 520, 0.35, 1.5, 0.27, [[0.82, 1.2, 0.62], [0.9, 1.16, 0.6], [0.72, 1.06, 0.66]]);
      stones(sheet, 70, 0.22, 1.35, 0.55, [0.45, 0.44, 0.4]);
      // Roots, thick to thin, some with a branch.
      const root = (u: number, v: number, from: number, wide: number, long: number, branches: boolean) => {
        const stride = 0.05;
        let [bend, turn] = [0, 0];
        for (let at = 0; at < long; at += stride) {
          const left = 1 - at / long;
          const r = wide * (0.3 + 0.7 * left);
          bend = bend * 0.94 + (sheet.random() - 0.5) * 0.08;
          // It wanders, but keeps on the way it set off, so it never ties itself in a knot.
          turn += bend - turn * 0.04;
          const way = from + turn;
          u += (Math.cos(way) * stride) / BUMP_WIDE;
          v += (Math.sin(way) * stride) / BUMP_WIDE;
          // It dips in and out of the ground as it goes, and into it at both ends.
          const out = Math.min(1, at / 0.5, (long - at) / 0.8) * (0.75 + 0.25 * Math.sin(at * 2.1 + long * 5));
          const tone = 0.9 + 0.16 * Math.sin(at * 9);
          sheet.oval(u, v, (r * 1.4) / BUMP_WIDE, r / BUMP_WIDE, way, (s, a, b) => {
            const dome = Math.sqrt(Math.max(0, 1 - a * a * 0.5 - b * b));
            const y = 0.4 + out * Math.min(0.5, r * 2.6) * dome;
            if (y < s.high) return;
            s.high = y;
            bare(s, [0.37, 0.285, 0.2], tone * (0.62 + 0.42 * dome));
          });
          if (branches && at > long * 0.3 && at < long * 0.3 + stride * 1.5) root(u, v, way + (sheet.random() < 0.5 ? 0.7 : -0.7), r * 0.65, long * 0.5, false);
        }
      };
      for (let i = 0; i < 15; i++) root(sheet.random(), sheet.random(), sheet.random() * TAU, 0.1 + 0.1 * sheet.random(), 3 + 4 * sheet.random(), i % 2 === 0);
      weather(sheet, 0.1);
    },
  },
  /** Slabs of cracked, weathered rock breaking out of clumps of grass, and loose stones. */
  island: {
    deep,
    paint(sheet) {
      sheet.fill((s, _u, _v, n) => {
        const rocky = step(0.54, 0.6, 0.6 * n.soft(4, 4, 1) + 0.28 * n.soft(11, 11, 2) + 0.12 * n.soft(40, 40, 3));
        const [slab, chip] = [n.cells(8, 1), n.cells(23, 2)];
        const crack = Math.max(step(0.86, 0.97, slab), 0.55 * step(0.86, 0.97, chip));
        const rock = 0.62 + 0.42 * (n.soft(9, 9, 5) - 0.5) + 0.13 * (n.soft(26, 26, 6) - 0.5) - 0.3 * crack;
        const grass = 0.42 + 0.22 * (n.soft(6, 6, 8) - 0.5) + 0.1 * (n.soft(60, 60, 9) - 0.5);
        s.high = mix(grass, rock, rocky);
        if (rocky > 0.5) {
          const lichen = step(0.6, 0.72, n.soft(19, 19, 10)) * 0.5;
          bare(s, [mix(0.63, 0.6, lichen), mix(0.575, 0.6, lichen), mix(0.48, 0.38, lichen)], (0.8 + 0.36 * n.soft(14, 90, 11)) * (1 - 0.42 * crack));
        } else cover(s, [1.06, 1, 0.9], (0.7 + 0.34 * n.soft(60, 60, 9)) * (1 - 0.35 * step(0.1, 0.5, rocky)));
      });
      clumps(sheet, 1500, 0.25, 0.95, 0.26, [[1, 1.1, 0.8], [1.12, 1.1, 0.72], [0.9, 1.06, 0.84]]);
      stones(sheet, 90, 0.18, 0.9, 0.42, [0.64, 0.59, 0.5]);
      weather(sheet, 0.08);
    },
  },
};

/** Roughens bare stone and root, and keeps every height to what it can be. */
function weather(sheet: Sheet, by: number): void {
  sheet.fill((s, _u, _v, n) => {
    const grain = 0.6 * n.soft(70, 70, 20) + 0.4 * n.soft(170, 170, 21) - 0.5;
    s.high = clamp(s.high + s.glass * by * grain);
    const light = 1 + 0.5 * grain * s.glass;
    s.red *= light;
    s.green *= light;
    s.blue *= light;
  });
}

/**
 * A hill's pictures. `tint` is its color and its creases, like other surfaces'. `relief` is which way it leans
 * (across, up: 128 is flat), how much of it is bare stone, and how high it is, which is what moves the ground:
 * 0 is `BUMP` down and 255 is `BUMP` up.
 */
export function hillPictures(kind: HillKind, size: number): SurfacePictures {
  const pictures = picturesOf(HILL_RECIPES[kind], size);
  const { relief, height } = pictures;
  for (let i = 0; i < height.length; i++) {
    relief[i * 4 + 2] = relief[i * 4 + 3]!;
    relief[i * 4 + 3] = Math.round(255 * height[i]!);
  }
  return pictures;
}

/** How much graphics memory they take, in bytes, with the smaller copies of them. */
export const hillBytes = (cladding: 'full' | 'light'): number => Math.round(BUMP_PIXELS[cladding] ** 2 * 4 * 2 * (4 / 3));

// --- Where it shows ---

/** There's a spot of the map worked out for every whole unit, this many each way. */
export const ACROSS = HALF * 2 + 1;
/** Rougher than this, out of 1, counts as having any. A little under it is nothing, so ground beside a clear spot is exactly flat. */
export const LEAST = 0.05;

/** How rough each spot of the map is, from 0 to 1: all of it on the big hills and in the valleys, easing off to none at their feet and rims, and round everything standing on them. */
export function roughness(arena: Arena): Float32Array {
  const rough = new Float32Array(ACROSS * ACROSS);
  /** Every spot within `reach` of a rectangle, with how far it is from it. */
  const round = (x0: number, x1: number, z0: number, z1: number, reach: number, then: (i: number, away: number) => void) => {
    const from = (n: number) => Math.max(0, Math.ceil(n - reach + HALF)), to = (n: number) => Math.min(ACROSS - 1, Math.floor(n + reach + HALF));
    for (let k = from(z0); k <= to(z1); k++) {
      const dz = Math.max(z0 - (k - HALF), k - HALF - z1, 0);
      for (let i = from(x0); i <= to(x1); i++) {
        const dx = Math.max(x0 - (i - HALF), i - HALF - x1, 0);
        then(k * ACROSS + i, Math.sqrt(dx * dx + dz * dz));
      }
    }
  };
  for (const { x, z, r, big, valley } of arena.hills) {
    const shape = big ?? valley;
    if (!shape) continue;
    round(x, x, z, z, r, (i, away) => {
      if (away >= r) return;
      const y = bigHeight(shape, (i % ACROSS) - HALF - x, Math.floor(i / ACROSS) - HALF - z);
      rough[i] = Math.max(rough[i]!, step(...FOOT, Math.abs(y)));
    });
  }
  // Between two spots it's what's between them, so it's nothing for a whole square further out than it has to be.
  const keep = (x0: number, x1: number, z0: number, z1: number, clear: number) => {
    const none = clear + Math.SQRT2;
    round(x0, x1, z0, z1, none + EASE, (i, away) => { if (rough[i]! > 0) rough[i] = Math.min(rough[i]!, step(none, none + EASE, away)); });
  };
  for (const b of arena.boxes) keep(b.x0, b.x1, b.z0, b.z1, CLEAR.box);
  for (const s of arena.strips) keep(s.x0, s.x1, s.z0, s.z1, CLEAR.strip);
  const spots = [
    [arena.pads, CLEAR.pad], [arena.pickups, CLEAR.pickup], [arena.loot, CLEAR.loot], [arena.vehicles, CLEAR.vehicle], [arena.bushes, CLEAR.bush],
  ] as const;
  for (const [list, clear] of spots) for (const { x, z } of list) keep(x, x, z, z, clear);
  for (const t of arena.trees) keep(t.x, t.x, t.z, t.z, trunkRadius(t) + CLEAR.tree);
  return rough;
}

/** The value at (x, z), between the spots of a map-wide list like `roughness`'s. */
function between(list: Float32Array, x: number, z: number): number {
  const [u, v] = [clamp(x + HALF, 0, ACROSS - 1), clamp(z + HALF, 0, ACROSS - 1)];
  const [i, k] = [Math.min(ACROSS - 2, Math.floor(u)), Math.min(ACROSS - 2, Math.floor(v))];
  const at = k * ACROSS + i;
  return mix(mix(list[at]!, list[at + 1]!, u - i), mix(list[at + ACROSS]!, list[at + ACROSS + 1]!, u - i), v - k);
}

// --- How fine the ground is drawn ---

/**
 * The ground's drawn in square tiles. A tile's level says how fine: at 0 its corners are 2 units apart, as at
 * Low, and each level above that halves it. Only tiles with some detail on them are ever above 0.
 */
export const TILE = 10;
export const FINEST = 4;
/** Everything's counted in steps of the finest level, so where two tiles meet they agree exactly. */
export const STEPS = 2 ** FINEST / 2;
/**
 * How close each level comes in, from 1 up, at each amount of detail. High has `fine`, down to an eighth of a
 * unit. Medium has `rough`: half a unit at its finest, and closer in.
 */
export type Fineness = 'fine' | 'rough';
export const REACH: Record<Fineness, readonly [number, number, number, number]> = { fine: [105, 52, 24, 9], rough: [46, 20, 0, 0] };
/** Over the last part of its reach each level melts into the one below, from the first of these shares of it to the second. */
export const MELT = [0.7, 0.95] as const;
/** The bumps themselves sink away over this much of the furthest level's reach. */
export const SINK = [0.5, 0.95] as const;
/** From higher than this over the ground, everything counts as further away. */
const HIGH_UP = 4;
/** How much further that is, for someone `y` up at (x, z). */
export const highUp = (arena: Pick<Arena, 'hills'>, x: number, y: number, z: number): number => Math.max(0, y - groundAt(arena, x, z) - HIGH_UP);

/** How far a level has melted into the one below, this far off. */
export function melted(fineness: Fineness, level: number, away: number): number {
  const reach = REACH[fineness][level - 1]!;
  return reach <= 0 ? 1 : clamp((away - reach * MELT[0]) / (reach * (MELT[1] - MELT[0])));
}
/** The level to draw a tile at whose nearest corner is this far off. */
export function levelFor(fineness: Fineness, away: number): number {
  let level = 0;
  while (level < FINEST && away < REACH[fineness][level]!) level++;
  return level;
}
/** How much of the bumps' height is left, this far off. */
export const sunk = (fineness: Fineness, away: number): number => 1 - step(REACH[fineness][0] * SINK[0], REACH[fineness][0] * SINK[1], away);

// --- The same sums as the graphics card's ---

/** How many pixels across the copy of the height picture is that this looks heights up in: about 0.1 units each. */
const SMALL = 128;
const DRIFT = 128;
let drift: Uint8Array | null = null;
/** The blotches that pick which part of the picture goes where. The same as facing.ts's. */
const driftOf = () => (drift ??= driftPicture(DRIFT));
/** Which bit of a picture each patch starts from. */
export const PATCH_SHIFT = [0.381966, 0.754878] as const;

/** A value from one channel of a picture that repeats, between its pixels, the way a graphics card does it. */
function look(picture: ArrayLike<number>, size: number, each: number, channel: number, u: number, v: number): number {
  const [x, y] = [u * size - 0.5, v * size - 0.5];
  const [i, k] = [Math.floor(x), Math.floor(y)];
  const at = (a: number, b: number) => picture[((((b % size) + size) % size) * size + (((a % size) + size) % size)) * each + channel]!;
  return mix(mix(at(i, k), at(i + 1, k), x - i), mix(at(i, k + 1), at(i + 1, k + 1), x - i), y - k);
}

const small = new Map<HillKind, Float32Array>();
/** The height picture at `SMALL` across: each spot the average of what it covers. */
function smallHeights(kind: HillKind): Float32Array {
  let out = small.get(kind);
  if (out) return out;
  const size = BUMP_PIXELS.light;
  const { height } = hillPictures(kind, size);
  const each = size / SMALL;
  small.set(kind, out = new Float32Array(SMALL * SMALL));
  for (let i = 0; i < size * size; i++) out[Math.floor(Math.floor(i / size) / each) * SMALL + Math.floor((i % size) / each)]! += height[i]! / (each * each);
  return out;
}

/** How far the ground's pushed up or down anywhere on a map with big hills. */
export class Bumps {
  readonly rough: Float32Array;
  private kind: HillKind;
  constructor(arena: Arena) {
    this.kind = arena.kind === 'forest' ? 'forest' : 'island';
    this.rough = roughness(arena);
  }

  /** The most it could be pushed at (x, z), up or down. */
  most(x: number, z: number): number {
    return BUMP * clamp((between(this.rough, x, z) - LEAST) / (1 - LEAST));
  }

  /** How far it's pushed at (x, z) up close: up, or down if it's less than 0. */
  at(x: number, z: number): number {
    const most = this.most(x, z);
    if (most <= 0) return 0;
    const part = (look(driftOf(), DRIFT, 4, 0, x / PATCH_WIDE, z / PATCH_WIDE) / 255) * PATCHES;
    const k = Math.floor(part);
    const heights = smallHeights(this.kind);
    const high = (n: number) => look(heights, SMALL, 1, 0, x / BUMP_WIDE + n * PATCH_SHIFT[0], -z / BUMP_WIDE + n * PATCH_SHIFT[1]);
    return most * (mix(high(k), high(k + 1), step(...PATCH_EASE, part - k)) * 2 - 1);
  }

  /** Whether any of a tile has some, for the one whose first corner is this many units from the map's. */
  tileIsRough(x: number, z: number): boolean {
    for (let k = z; k <= z + TILE; k++) for (let i = x; i <= x + TILE; i++) if (this.rough[k * ACROSS + i]! > LEAST) return true;
    return false;
  }
}
