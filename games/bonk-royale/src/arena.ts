/**
 * The five maps. The server and every browser build exactly the same one from
 * the same kind and seed, so only those two numbers cross the network.
 *
 * x and z run along the ground and y is up. One unit is about a meter. A yaw of
 * 0 faces +z, and forward is (sin yaw, cos yaw).
 */

import type { DisguiseKind } from './disguise.ts';
import { CROSS_ROAD, foldAt, MAIN_ROAD, placeMountains, planTown, TOWN } from './mountains.ts';
import type { Corner, Plan } from './mountains.ts';
import type { PickupKind } from './shared.ts';
import type { VehicleKind } from './vehicles.ts';

export type MapKind = 'city' | 'island' | 'suburbs' | 'forest' | 'neon';
export const MAP_KINDS: MapKind[] = ['city', 'island', 'suburbs', 'forest', 'neon'];

/** Square maps run from -HALF to HALF both ways. */
export const HALF = 210;
/** The island's walkable edge, from the middle. */
export const SHORE = 200;
/** How far the island's grass reaches from the middle. Sand runs from here to the shore. */
export const INLAND = 162;
const PICKUP_COUNT = 160;
/**
 * And this many SMGs on top of those. Everyone drops in with only a mallet, so it's the most
 * common gun, and there's nearly always some gun a few seconds' walk from where you land.
 */
export const SMG_COUNT = 50;
/** How many ammo boxes there are, with limited ammo (see ammo.ts). */
export const AMMO_COUNT = 45;
/**
 * How many bubble guns there are (see bubble.ts): a bit rarer than the shotgun, which there are
 * about 28 of.
 */
export const BUBBLE_GUN_COUNT = 20;
/** The disguises that fit in on each map (see disguise.ts), and how many there are to find: half of each. */
export const DISGUISES_ON: Record<MapKind, readonly [DisguiseKind, DisguiseKind]> = {
  forest: ['bush', 'tree'], suburbs: ['gnome', 'bush'], city: ['crate', 'trashcan'], island: ['palm', 'crate'], neon: ['palm', 'crate'],
};
export const DISGUISE_COUNT = 28;
/** How many bushes the Forest gets, the share of Suburbs houses with one or two against a wall, and how many trash cans the City gets. */
export const BUSH_COUNT = 130;
const BUSH_SHARE = 0.55;
export const TRASHCAN_COUNT = 110;
/** How many loot boxes there are (see loot.ts), how far apart they keep, and how much open ground each has around it. */
export const LOOT_COUNT = 12;
const LOOT_SPREAD = 55;
const LOOT_ROOM = 2;
/** How many of each vehicle you can drive there are (see vehicles.ts), 16 in all: mostly the small silly ones. Cars are only where there are roads. */
export const VEHICLES_ON: Record<MapKind, Record<VehicleKind, number>> = {
  city: { car: 3, kart: 3, cart: 2, trike: 2, tub: 3, basket: 3 },
  suburbs: { car: 3, kart: 2, cart: 2, trike: 3, tub: 3, basket: 3 },
  forest: { car: 0, kart: 3, cart: 3, trike: 3, tub: 3, basket: 4 },
  island: { car: 0, kart: 3, cart: 3, trike: 3, tub: 4, basket: 3 },
  neon: { car: 4, kart: 3, cart: 2, trike: 2, tub: 2, basket: 3 },
};
/** How far apart they keep, how much room each has round it, and how much clear road in front. */
const VEHICLE_SPREAD = 45;
const VEHICLE_ROOM = 1.6;
const VEHICLE_AHEAD = 14;
/** Pickups keep at least this far apart. */
const PICKUP_SPREAD = 9;
/** Change these to tune the bounce pads: how many each map tries for, and how far apart they keep. */
export const PAD_COUNT = 10;
const PAD_SPREAD = 50;
/** How much open ground a pad needs around it, so nothing hangs over it and nothing's in the way. */
const PAD_ROOM = 7;
/** Step this close to a pad's middle and it throws you up. */
export const PAD_RADIUS = 1.7;

/**
 * Change these to tune the hills on the Island and in the Forest: how many each map gets, how
 * wide they are (the radius, picked at random in this range) and how steep (each one's height is
 * its radius times a share picked in this range). The City and the Suburbs have `RISES` instead, and
 * Neon has the angular mountains in mountains.ts.
 */
export const HILLS: Partial<Record<MapKind, { count: number; radius: [number, number] }>> = {
  island: { count: 9, radius: [26, 50] },
  forest: { count: 16, radius: [26, 58] },
};
export const HILL_STEEP: [number, number] = [0.1, 0.19];
/**
 * Change these to tune the Forest's valleys: how many, how long from end to end, how wide from rim
 * to rim, how deep under the flat ground, and how wide the floor is, each picked at random in its range.
 */
export const VALLEYS: { count: [number, number]; long: [number, number]; wide: [number, number]; deep: [number, number]; floor: [number, number] } = {
  count: [2, 3], long: [92, 148], wide: [51, 70], deep: [5.2, 7.5], floor: [10, 13],
};
/** How steep a valley's sides are at their steepest, and its two ends, which are the easy way out. */
const VALLEY_SIDE = 0.4;
const VALLEY_END = 0.25;
/** The ground is never steeper than this in a valley or on its rim, hills and all: about 23.5 degrees. */
export const VALLEY_STEEPEST = 0.435;
/** How far a valley winds to one side and then the other, and how far it bows, at most. */
const VALLEY_WIND: [number, number] = [6, 11];
const VALLEY_BOW = 8;
/** Valleys keep this far from the middle of the map, and from each other. */
const VALLEY_MIDDLE = 24;
const VALLEY_APART = 8;
/** The hills can reach this high over a valley's floor, its sides and its rim. Any higher, and the valley would cut one in half. */
const VALLEY_HILLS: readonly number[] = [0.5, 1.5, 3.5];
/** Nothing solid stands within this much of the line down the middle of a valley, so there's always a way along it. */
export const VALLEY_LANE = 2.8;
/** Each valley gets this many rocks and logs of its own to hide behind, on top of what's scattered all over. */
const VALLEY_ROCKS = 7;
const VALLEY_LOGS = 4;
/** Two hills' middles stay at least this share of their radii added together apart. */
const HILL_APART = 0.7;
/** Island hills stay this far inside the grass, so the beach stays flat. */
const HILL_BEACH = 8;
/** Forest hills, and the City's and the Suburbs' rises, stay this far inside the map's edge, so the low wall round it stays on flat ground. */
const HILL_EDGE = 12;
/**
 * Change these to tune the gentle rises in the City and the Suburbs: how many each map tries for,
 * how wide they are (the radius) and how high, each picked at random in its range. They're wide and
 * low, so you notice a street climbing or dipping, not a hill.
 */
export const RISES: Partial<Record<MapKind, { count: number; radius: [number, number]; height: [number, number] }>> = {
  city: { count: 8, radius: [60, 110], height: [1.5, 4] },
  suburbs: { count: 8, radius: [60, 110], height: [1.5, 4] },
};
/** The ground is never steeper than this on those maps, even where two rises overlap. */
export const RISE_STEEPEST = 0.06;
/** The first rise is a big one, at least this wide and high, so every map has somewhere to look up at. */
const RISE_FIRST = { radius: 88, height: 2.9 };
/** Two rises' middles stay at least this share of their radii added together apart. */
const RISE_APART = 0.45;
/** Whether a map's ground only rises gently, so buildings go anywhere on it, on foundations. */
export const isGentle = (a: { kind: MapKind }) => RISES[a.kind] !== undefined;
/** Walking downhill follows the ground down, rather than hopping off it, for drops up to this much a step. */
const SLOPE_STEP = 1;
/** How much higher one side of a box's ground can be than the other: no more than this, or half its height. */
const BOX_TILT = 0.8;

export type Look =
  | 'building' | 'house' | 'shed' | 'crate' | 'rock' | 'car' | 'fence' | 'hedge' | 'hut' | 'cabin' | 'log'
  | 'tower' | 'fountain' | 'bench' | 'pyramid' | 'cube' | 'wall';

/**
 * A pitched roof on top of a box's walls. It's a solid wedge from `base` (the wall top) up to
 * the slope: the roof reaches `overhang` past the walls and rises `rise` to a ridge, or a point
 * for a pyramid. Each slope is a plane `ny·y + nx·x + nz·z <= d`, with ny always 1, so the
 * roof's height at (x, z) is the lowest of `d - nx·x - nz·z`.
 */
export interface Roof {
  x0: number; x1: number; z0: number; z1: number;
  base: number;
  top: number;
  slopes: [nx: number, nz: number, d: number][];
}
/**
 * Everything solid is a box standing on the ground. `y` is where it starts (the lowest ground
 * under it, or 0 if left out) and `h` is how high it reaches, from y = 0 like everything else. A
 * roof sits on top.
 *
 * With a `floor`, it stands level on a foundation: the foundation goes from `y` up to `floor` (the
 * highest ground under it), and its walls start there. With a `lean`, its bottom and top lie along
 * the slope instead, rising this much for each unit along x and z, and `y` and `h` are at its middle.
 */
export interface Box {
  x0: number; x1: number; z0: number; z1: number; h: number; y?: number; look: Look; tint: number; roof?: Roof;
  floor?: number;
  lean?: [x: number, z: number];
}

/** How a box stands on a gentle slope: these lie along it, everything else but crates is level on a foundation. */
const LEANS: ReadonlySet<Look> = new Set<Look>(['car', 'fence', 'hedge', 'bench']);
/** Ground that's within this much of level needs no foundation. */
const LEVEL = 0.02;

/** How much higher than at its middle a leaning box is at (x, z). */
export const leanAt = (b: Pick<Box, 'x0' | 'x1' | 'z0' | 'z1' | 'lean'>, x: number, z: number) => (
  b.lean ? b.lean[0] * (x - (b.x0 + b.x1) / 2) + b.lean[1] * (z - (b.z0 + b.z1) / 2) : 0
);

/** The pitched roofs: how high each rises, how far it hangs over the walls, and its shape. */
export const ROOFS: Partial<Record<Look, { rise: number; overhang: number; pyramid: boolean }>> = {
  house: { rise: 2.6, overhang: 0.6, pyramid: false },
  cabin: { rise: 2.2, overhang: 0.7, pyramid: false },
  hut: { rise: 2.6, overhang: 0.9, pyramid: true },
  pyramid: { rise: 2.8, overhang: 0, pyramid: true },
};

/** Builds the roof for a box, if its look has one. The ridge runs along the longer side. */
function roofFor(b: { x0: number; x1: number; z0: number; z1: number; h: number; look: Look }): Roof | undefined {
  const spec = ROOFS[b.look];
  if (!spec) return undefined;
  const { rise, overhang: o } = spec;
  const [x0, x1, z0, z1] = [b.x0 - o, b.x1 + o, b.z0 - o, b.z1 + o];
  const [mx, mz, hx, hz] = [(x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2];
  const top = b.h + rise;
  const slopes: Roof['slopes'] = [];
  const along = hx >= hz ? 'x' : 'z';
  if (spec.pyramid || along === 'x') {
    const s = rise / hz;
    slopes.push([0, s, top + s * mz], [0, -s, top - s * mz]);
  }
  if (spec.pyramid || along === 'z') {
    const s = rise / hx;
    slopes.push([s, 0, top + s * mx], [-s, 0, top - s * mx]);
  }
  return { x0, x1, z0, z1, base: b.h, top, slopes };
}

/** How high a roof is at (x, z), or -Infinity if that's off its edge. */
export function roofAt(r: Roof, x: number, z: number): number {
  if (x <= r.x0 || x >= r.x1 || z <= r.z0 || z >= r.z1) return -Infinity;
  let y = r.top;
  for (const [nx, nz, d] of r.slopes) y = Math.min(y, d - nx * x - nz * z);
  return y;
}
/** `y` is the ground at its foot. */
export interface Tree { x: number; z: number; y: number; size: number; kind: 'pine' | 'round' | 'palm' }
/** Flat ground markings, drawn but not solid. */
export interface Strip { x0: number; x1: number; z0: number; z1: number; look: 'road' | 'sidewalk' | 'lawn' | 'sand' | 'path' }
export interface PickupSpot { x: number; z: number; y: number; kind: PickupKind }
/** A loot box standing on the ground, turned by `yaw`. It isn't solid. */
export interface LootBox { x: number; z: number; y: number; yaw: number }
/** A bounce pad, lying on the ground at `y` (0 if left out). */
export interface Pad { x: number; z: number; y?: number }
/**
 * A round hill: `h` high in the middle, easing smoothly down to nothing `r` from it. With `corners`,
 * it's one of Neon's angular mountains instead, made of flat faces (see mountains.ts).
 */
export interface Hill { x: number; z: number; r: number; h: number; corners?: readonly Corner[] }
/**
 * A long, winding dip with its middle at (x, z), running along the direction (ux, uz). It's `deep`
 * below the flat ground along a flat floor, and rises smoothly to nothing at its rim and at both ends.
 */
export interface Valley {
  x: number; z: number; ux: number; uz: number;
  /** From its middle to either end, and how much of that is the way out. */
  long: number; ends: number;
  /** From the line down its middle to the rim, and to the edge of the floor. */
  wide: number; floor: number;
  deep: number;
  /** How far it winds to one side and then the other, and how far it bows. */
  wind: number; bow: number;
}
/** A garden gnome standing on a lawn, a bush, or a trash can, facing `yaw`. Just for show: nothing bumps into it. */
export interface Ornament { x: number; z: number; yaw: number }
/** A vehicle to drive, standing on the ground facing `yaw` (see vehicles.ts). The parked cars in `boxes` are only cover. */
export interface VehicleSpot { kind: VehicleKind; x: number; z: number; y: number; yaw: number }

export interface Arena {
  kind: MapKind;
  seed: number;
  /** The island is round. The others are square. */
  round: boolean;
  boxes: Box[];
  trees: Tree[];
  strips: Strip[];
  pickups: PickupSpot[];
  loot: LootBox[];
  pads: Pad[];
  /** The Suburbs' garden gnomes. Other maps have none. */
  gnomes: Ornament[];
  /** The Forest's and the Suburbs' bushes, and the City's trash cans, for anyone in disguise to blend in with. */
  bushes: Ornament[];
  trashcans: Ornament[];
  /** Where the vehicles start. */
  vehicles: VehicleSpot[];
  /** The Island's and the Forest's hills, the City's and the Suburbs' gentle rises, or Neon's mountains. */
  hills: Hill[];
  /** The Forest's valleys. Other maps have none, and their ground is never below 0. */
  valleys: Valley[];
  /** No ground anywhere is higher than this. */
  peak: number;
}

export const trunkRadius = (t: Pick<Tree, 'size'>) => 0.4 * t.size;
/** How high a trunk stops bullets and people. */
export const trunkHeight = (t: Pick<Tree, 'kind' | 'size'>) => (t.kind === 'palm' ? 6 : 3) * t.size;
/**
 * How high above its foot a tree's flat top is, where people who come down onto it stand: the
 * top of a leafy tree's big crown ball, a pine's top tier below its point, the middle of a
 * palm's fronds. Matches the trees in world.ts.
 */
export const crownTop = (t: Pick<Tree, 'kind' | 'size'>) => (t.kind === 'pine' ? 6.5 : t.kind === 'palm' ? 6.1 : 6.2) * t.size;
/** How far from the trunk's middle a tree's flat top reaches. Past it, you fall off. */
export const crownRadius = (t: Pick<Tree, 'kind' | 'size'>) => (t.kind === 'pine' ? 1 : t.kind === 'palm' ? 1.5 : 1.6) * t.size;

export function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** What the ground is made of. */
export type Ground = Pick<Arena, 'hills'> & { valleys?: readonly Valley[] };
/** Whether the ground is 0 all over. */
export const isFlat = (a: Ground) => a.hills.length === 0 && !a.valleys?.length;

/** Smoothly from 0 to 1. */
const ease = (t: number) => t * t * (3 - 2 * t);

/** The most `u·(1 - u²)²` gets to, so a valley winds as far as its `wind` says. */
const WIND_MOST = 0.2862;

/**
 * How far (x, z) is to the side of the line that winds down the middle of a valley, below 0 on one
 * side and above 0 on the other. NaN past either end. Only sums and square roots, which come out
 * exactly the same in every browser.
 */
export function asideOf(v: Valley, x: number, z: number): number {
  const [dx, dz] = [x - v.x, z - v.z];
  const u = (dx * v.ux + dz * v.uz) / v.long;
  const k = 1 - u * u;
  if (k <= 0) return NaN;
  const wind = v.wind / WIND_MOST;
  const middle = wind * u * k * k + v.bow * k;
  const turn = (wind * k * (k - 4 * u * u) - 2 * v.bow * u) / v.long;
  return (dz * v.ux - dx * v.uz - middle) / Math.sqrt(1 + turn * turn);
}

/** How far a valley takes the ground down at (x, z): 0 or below. */
function dipAt(v: Valley, x: number, z: number): number {
  const [dx, dz] = [x - v.x, z - v.z];
  const along = Math.abs(dx * v.ux + dz * v.uz);
  if (along >= v.long || Math.abs(dz * v.ux - dx * v.uz) >= (v.wide + Math.abs(v.wind) + Math.abs(v.bow)) * 1.5) return 0;
  const aside = Math.abs(asideOf(v, x, z));
  if (!(aside < v.wide)) return 0;
  return -v.deep * ease(Math.min(1, (v.wide - aside) / (v.wide - v.floor))) * ease(Math.min(1, (v.long - along) / v.ends));
}

/** The lowest the ground can be: 0, or the floor of the deepest valley. */
export function lowestOf(a: Ground): number {
  let low = 0;
  if (a.valleys) for (const v of a.valleys) low = Math.min(low, -v.deep);
  return low;
}

/** How high the ground is at (x, z): 0, except on a hill or a rise, or down in a valley. */
export function groundAt(a: Ground, x: number, z: number): number {
  let y = 0;
  for (const hill of a.hills) {
    const dx = x - hill.x;
    const dz = z - hill.z;
    const near = (dx * dx + dz * dz) / (hill.r * hill.r);
    if (near >= 1) continue;
    if (hill.corners) y += foldAt(hill as Required<Hill>, dx, dz)[0];
    else y += hill.h * (1 - near) * (1 - near);
  }
  if (a.valleys) for (const v of a.valleys) y += dipAt(v, x, z);
  return y;
}

/** How much the ground rises for each unit along x and along z, at (x, z). */
export function slopeAt(a: Ground, x: number, z: number): [number, number] {
  let [sx, sz] = [0, 0];
  for (const hill of a.hills) {
    const dx = x - hill.x;
    const dz = z - hill.z;
    const near = (dx * dx + dz * dz) / (hill.r * hill.r);
    if (near >= 1) continue;
    if (hill.corners) {
      const [, x, z] = foldAt(hill as Required<Hill>, dx, dz);
      [sx, sz] = [sx + x, sz + z];
      continue;
    }
    const k = (-4 * hill.h * (1 - near)) / (hill.r * hill.r);
    sx += k * dx;
    sz += k * dz;
  }
  if (a.valleys) {
    for (const v of a.valleys) {
      sx += (dipAt(v, x + 0.01, z) - dipAt(v, x - 0.01, z)) / 0.02;
      sz += (dipAt(v, x, z + 0.01) - dipAt(v, x, z - 0.01)) / 0.02;
    }
  }
  return [sx, sz];
}

/**
 * How much something lying at (x, y, z) should tip to lie along the ground there: [along x, along
 * z]. That's only in the City and the Suburbs, where the ground is gentle enough, and not up on a roof.
 */
export function tipAt(a: Ground & Pick<Arena, 'kind'>, x: number, y: number, z: number): [number, number] {
  return isGentle(a) && y - groundAt(a, x, z) < 0.3 ? slopeAt(a, x, z) : [0, 0];
}

/** The City's and the Suburbs' gentle rises: a big one, then more wherever the ground stays gentle enough. */
function buildRises(spec: NonNullable<(typeof RISES)[MapKind]>, seed: number): Hill[] {
  const random = seeded(seed ^ 0x5bd1e995);
  const between = (min: number, max: number) => min + random() * (max - min);
  // A rise on its own is at its steepest 1.54 times its height over its radius. This is a touch
  // under the most allowed, as the check below only looks every few units.
  const steepest = RISE_STEEPEST * 0.98;
  const highest = (r: number) => Math.min(spec.height[1], (r * steepest) / 1.5397);
  const rises: Hill[] = [];
  for (let i = 0; i < spec.count * 40 && rises.length < spec.count; i++) {
    const first = rises.length === 0;
    const r = between(first ? RISE_FIRST.radius : spec.radius[0], spec.radius[1]);
    const h = between(first ? RISE_FIRST.height : spec.height[0], highest(r));
    const room = HALF - HILL_EDGE - r;
    const rise: Hill = { x: between(-room, room), z: between(-room, room), r, h };
    if (rises.some((o) => Math.hypot(o.x - rise.x, o.z - rise.z) < (o.r + rise.r) * RISE_APART)) continue;
    const hills = [...rises, rise];
    let gentle = true;
    for (let x = rise.x - r; gentle && x <= rise.x + r; x += 4) {
      for (let z = rise.z - r; gentle && z <= rise.z + r; z += 4) gentle = Math.hypot(...slopeAt({ hills }, x, z)) <= steepest;
    }
    if (gentle) rises.push(rise);
  }
  return rises;
}

/** Where Neon's roads run, from its seed. */
export const neonPlan = (seed: number): Plan => planTown(seeded(seed ^ 0x6c8e9cf5));

/** The hills for a map, from their own random numbers. They and the valleys come first, so everything else can stand on them. */
function buildHills(kind: MapKind, seed: number, valleys: Valley[]): Hill[] {
  if (kind === 'neon') return placeMountains(neonPlan(seed), seeded(seed ^ 0x5bd1e995), HALF - HILL_EDGE);
  const rises = RISES[kind];
  if (rises) return buildRises(rises, seed);
  const spec = HILLS[kind];
  if (!spec) return [];
  const random = seeded(seed ^ 0x5bd1e995);
  const between = (min: number, max: number) => min + random() * (max - min);
  const hills: Hill[] = [];
  // Valleys take up room, so then it has to keep trying longer.
  for (let i = 0; i < spec.count * (valleys.length > 0 ? 400 : 30) && hills.length < spec.count; i++) {
    const r = between(...spec.radius);
    const h = r * between(...HILL_STEEP);
    let hill: Hill;
    if (kind === 'island') {
      const angle = random() * Math.PI * 2;
      const out = Math.sqrt(random()) * (INLAND - HILL_BEACH - r);
      hill = { x: Math.sin(angle) * out, z: Math.cos(angle) * out, r, h };
    } else {
      const room = HALF - HILL_EDGE - r;
      hill = { x: between(-room, room), z: between(-room, room), r, h };
    }
    // Hills can run into each other, but not pile up into one big mountain.
    if (hills.some((o) => Math.hypot(o.x - hill.x, o.z - hill.z) < (o.r + hill.r) * HILL_APART)) continue;
    if (!valleys.every((v) => keepsOut(hill, hills, v))) continue;
    hills.push(hill);
  }
  return hills;
}

/**
 * The Forest's valleys, from their own random numbers. They come before the hills, which keep out of
 * their way, and keep clear of the middle of the map, its edge and each other.
 */
function buildValleys(kind: MapKind, seed: number): Valley[] {
  if (kind !== 'forest') return [];
  const random = seeded(seed ^ 0x6c8e9cf5);
  const between = (min: number, max: number) => min + random() * (max - min);
  const valleys: Valley[] = [];
  const count = VALLEYS.count[0] + Math.floor(random() * (VALLEYS.count[1] - VALLEYS.count[0] + 1));
  const pick = (): Valley => {
    // A random direction, without the sines and cosines that can differ from browser to browser.
    let [ux, uz, size] = [0, 0, 0];
    while (size < 0.1 || size > 1) {
      [ux, uz] = [between(-1, 1), between(-1, 1)];
      size = Math.sqrt(ux * ux + uz * uz);
    }
    const deep = between(...VALLEYS.deep);
    const floor = between(...VALLEYS.floor) / 2;
    // The deeper it is, the longer and wider it has to be to stay gentle. A side is 1.5 times as steep halfway up as it is on average.
    const wide = between(Math.max(VALLEYS.wide[0] / 2, floor + (deep * 1.5) / VALLEY_SIDE), VALLEYS.wide[1] / 2);
    const ends = (deep * 1.5) / VALLEY_END;
    const long = between(Math.max(VALLEYS.long[0] / 2, ends + 12), VALLEYS.long[1] / 2);
    const room = HALF - HILL_EDGE - 20;
    return {
      x: between(-room, room), z: between(-room, room), ux: ux / size, uz: uz / size, long, ends, wide, floor, deep,
      wind: between(...VALLEY_WIND) * (random() < 0.5 ? -1 : 1), bow: between(-VALLEY_BOW, VALLEY_BOW),
    };
  };
  const fits = (v: Valley): boolean => {
    for (const [x, z] of netOver(v)) {
      if (Math.abs(x) > HALF - HILL_EDGE - 1 || Math.abs(z) > HALF - HILL_EDGE - 1) return false;
      if (valleys.some((o) => Math.abs(asideOf(o, x, z)) < o.wide + VALLEY_APART)) return false;
    }
    for (let x = -VALLEY_MIDDLE; x <= VALLEY_MIDDLE; x += 4) {
      for (let z = -VALLEY_MIDDLE; z <= VALLEY_MIDDLE; z += 4) if (x * x + z * z <= VALLEY_MIDDLE * VALLEY_MIDDLE && dipAt(v, x, z) < 0) return false;
    }
    return isGentleValley(v, []);
  };
  for (let i = 0; i < 20000 && valleys.length < count; i++) {
    const v = pick();
    if (fits(v)) valleys.push(v);
  }
  return valleys;
}

/** Points all over a valley: along its middle, halfway up both sides (`k` of 1) and along both rims (`k` of 2). */
function netOver(v: Valley): [x: number, z: number, k: number][] {
  const net: [number, number, number][] = [];
  for (let i = -10; i <= 10; i++) {
    const u = i / 10;
    const k = 1 - u * u;
    for (let side = -2; side <= 2; side++) {
      const along = u * v.long;
      const across = (v.wind / WIND_MOST) * u * k * k + v.bow * k + (side / 2) * v.wide;
      net.push([v.x + v.ux * along - v.uz * across, v.z + v.uz * along + v.ux * across, Math.abs(side)]);
    }
  }
  return net;
}

/** Whether a valley is never too steep and stays on the map, with these hills leaning into it. */
function isGentleValley(v: Valley, hills: Hill[]): boolean {
  const ground = { hills, valleys: [v] };
  const reach = v.long + v.wide;
  for (let x = v.x - reach; x <= v.x + reach; x += 3) {
    for (let z = v.z - reach; z <= v.z + reach; z += 3) {
      if (dipAt(v, x, z) === 0) continue;
      if (Math.abs(x) > HALF - HILL_EDGE || Math.abs(z) > HALF - HILL_EDGE) return false;
      const [sx, sz] = slopeAt(ground, x, z);
      // A touch under the most allowed, as this only looks every few units.
      if (sx * sx + sz * sz > VALLEY_STEEPEST * VALLEY_STEEPEST * 0.97) return false;
    }
  }
  return true;
}

/** Whether a new hill stays out of a valley's way: a foot of it can lean into the valley, but the valley never cuts into it. */
function keepsOut(hill: Hill, hills: Hill[], v: Valley): boolean {
  if (Math.abs(asideOf(v, hill.x, hill.z)) < v.wide + 4) return false;
  const all = [...hills, hill];
  for (const [x, z, k] of netOver(v)) if (groundAt({ hills: all }, x, z) > VALLEY_HILLS[k]!) return false;
  return isGentleValley(v, all);
}

/** The highest the ground gets, found by looking all over the map, with a little to spare. */
function peakOf(a: Ground): number {
  if (a.hills.length === 0) return 0;
  // A mountain's sharp top could be between the places it looks.
  let top = Math.max(0, ...a.hills.map((hill) => (hill.corners ? hill.h : 0)));
  for (let x = -HALF; x <= HALF; x += 2) for (let z = -HALF; z <= HALF; z += 2) top = Math.max(top, groundAt(a, x, z));
  return top + 0.5;
}

/** Whether a point is on the map at all, keeping `margin` from the edge. */
export function isInside(a: Arena, x: number, z: number, margin = 0): boolean {
  if (a.round) return Math.hypot(x, z) <= SHORE - margin;
  return Math.abs(x) <= HALF - 1 - margin && Math.abs(z) <= HALF - 1 - margin;
}

/** True if nothing solid is within `gap` of this rectangle, and it's on the map. */
function isClear(a: Arena, x0: number, x1: number, z0: number, z1: number, gap: number): boolean {
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]] as const) if (!isInside(a, x, z, 1)) return false;
  for (const b of a.boxes) {
    if (x0 < b.x1 + gap && x1 > b.x0 - gap && z0 < b.z1 + gap && z1 > b.z0 - gap) return false;
  }
  for (const t of a.trees) {
    const nx = clamp(t.x, x0, x1);
    const nz = clamp(t.z, z0, z1);
    if (Math.hypot(t.x - nx, t.z - nz) < trunkRadius(t) + gap) return false;
  }
  return true;
}

/** Whether any of this rectangle is in the way along the middle of a valley. */
function inLane(a: Arena, x0: number, x1: number, z0: number, z1: number): boolean {
  return a.valleys.some((v) => {
    const asides = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => asideOf(v, x!, z!));
    return asides.some((n) => Math.abs(n) < VALLEY_LANE) || (asides.some((n) => n < 0) && asides.some((n) => n > 0));
  });
}

/** Whether someone of this size could stand here. */
export function isFree(a: Arena, x: number, z: number, radius: number): boolean {
  return isClear(a, x - radius, x + radius, z - radius, z + radius, 0);
}

export function buildArena(kind: MapKind, seed: number, ammoBoxes = true): Arena {
  const valleys = buildValleys(kind, seed);
  const hills = buildHills(kind, seed, valleys);
  const a: Arena = {
    kind, seed, round: kind === 'island', boxes: [], trees: [], strips: [], pickups: [], loot: [], pads: [], gnomes: [], bushes: [], trashcans: [], vehicles: [], hills, valleys, peak: 0,
  };
  a.peak = peakOf(a);
  /** The lowest and highest ground under a rectangle: its corners and middle, and in the Forest and Neon, where it bends the other way too, all over. */
  const groundUnder = (x0: number, x1: number, z0: number, z1: number): [number, number] => {
    if (valleys.length > 0 || kind === 'neon') {
      let [low, high] = [Infinity, -Infinity];
      for (let i = 0; i <= 4; i++) {
        for (let k = 0; k <= 4; k++) {
          const y = groundAt(a, x0 + ((x1 - x0) * i) / 4, z0 + ((z1 - z0) * k) / 4);
          [low, high] = [Math.min(low, y), Math.max(high, y)];
        }
      }
      return [low, high];
    }
    const heights = [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [(x0 + x1) / 2, (z0 + z1) / 2]].map(([x, z]) => groundAt(a, x!, z!));
    return [Math.min(...heights), Math.max(...heights)];
  };
  /**
   * Stands a box on a gentle slope, `h` tall. It goes wherever it would on flat ground: things that
   * lie along the ground lean with it, buildings and the like are level on a foundation, and crates
   * are so small that they just stand on the lowest ground under them.
   */
  const settle = (b: Box, h: number) => {
    const [mx, mz] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
    if (LEANS.has(b.look)) {
      b.lean = [
        (groundAt(a, b.x1, mz) - groundAt(a, b.x0, mz)) / (b.x1 - b.x0), (groundAt(a, mx, b.z1) - groundAt(a, mx, b.z0)) / (b.z1 - b.z0),
      ];
    }
    // All over under it, as the ground can be highest or lowest anywhere.
    let [low, high] = [Infinity, -Infinity];
    const [nx, nz] = [Math.ceil((b.x1 - b.x0) / 2), Math.ceil((b.z1 - b.z0) / 2)];
    for (let i = 0; i <= nx; i++) {
      for (let k = 0; k <= nz; k++) {
        const [x, z] = [b.x0 + ((b.x1 - b.x0) * i) / nx, b.z0 + ((b.z1 - b.z0) * k) / nz];
        const y = groundAt(a, x, z) - leanAt(b, x, z);
        [low, high] = [Math.min(low, y), Math.max(high, y)];
      }
    }
    b.y = low;
    if (!b.lean && b.look !== 'crate' && high - low > LEVEL) b.floor = high;
    b.h = (b.floor ?? low) + h;
  };
  const random = seeded(seed);
  const between = (min: number, max: number) => min + random() * (max - min);
  const tint = () => Math.floor(random() * 1000);

  /** Adds a box centered on (x, z) if there's room, keeping `gap` from everything else. */
  const box = (x: number, z: number, width: number, depth: number, h: number, look: Look, gap = 0): boolean => {
    // Every box has all of these from the start, even if they're left undefined: looking things up in a list of
    // boxes that aren't all alike is half as fast, and everyone moving about does that all the time.
    const b: Box = {
      x0: x - width / 2, x1: x + width / 2, z0: z - depth / 2, z1: z + depth / 2, h, y: 0, look, tint: tint(), roof: undefined, floor: undefined, lean: undefined,
    };
    if (!isClear(a, b.x0, b.x1, b.z0, b.z1, gap) || inLane(a, b.x0, b.x1, b.z0, b.z1)) return false;
    if (isGentle(a)) settle(b, h);
    else {
      // On a hill it stands on the lowest ground under it, and only where it's not too steep.
      const [low, high] = groundUnder(b.x0, b.x1, b.z0, b.z1);
      if (high - low > Math.min(BOX_TILT, h / 2)) return false;
      b.y = low;
      b.h = low + h;
    }
    b.roof = roofFor(b);
    a.boxes.push(b);
    return true;
  };
  const tree = (x: number, z: number, size: number, kind: Tree['kind'], spacing: number): boolean => {
    const t = { x, z, y: groundAt(a, x, z), size, kind };
    if (!isClear(a, x - trunkRadius(t), x + trunkRadius(t), z - trunkRadius(t), z + trunkRadius(t), 1.2)) return false;
    if (inLane(a, x - trunkRadius(t), x + trunkRadius(t), z - trunkRadius(t), z + trunkRadius(t))) return false;
    if (a.trees.some((o) => Math.hypot(o.x - x, o.z - z) < spacing)) return false;
    a.trees.push(t);
    return true;
  };
  /** A spot anywhere on the map. */
  const anywhere = (margin: number, roll = random) => {
    for (;;) {
      const x = -HALF + roll() * 2 * HALF;
      const z = -HALF + roll() * 2 * HALF;
      if (isInside(a, x, z, margin)) return { x, z };
    }
  };
  const scatter = (count: number, tries: number, place: (x: number, z: number) => boolean, margin = 3) => {
    let placed = 0;
    for (let i = 0; i < tries && placed < count; i++) {
      const { x, z } = anywhere(margin);
      if (place(x, z)) placed++;
    }
  };
  const crate = (x: number, z: number) => box(x, z, 1.5, 1.5, 1.5, 'crate', 1.5);
  const rock = (x: number, z: number) => box(x, z, between(1.6, 4.5), between(1.6, 4.5), between(0.9, 2.8), 'rock', 2.5);

  if (kind === 'city') buildCity(a, random, box, tree, crate);
  else if (kind === 'suburbs') buildSuburbs(a, random, box, tree);
  else if (kind === 'neon') buildNeon(a, random, box, tree, crate, rock);
  else if (kind === 'forest') {
    // A clearing in the middle and four more further out, so there's somewhere open to fight.
    const turn = random() * Math.PI * 2;
    const clearings = [{ x: 0, z: 0, r: 16 }, ...[0, 1, 2, 3].map((i) => {
      const angle = turn + (i / 4) * Math.PI * 2 + between(-0.3, 0.3);
      const out = between(105, 135);
      return { x: Math.round(Math.sin(angle) * out), z: Math.round(Math.cos(angle) * out), r: 12 };
    })];
    const inClearing = (x: number, z: number) => clearings.some((c) => Math.hypot(x - c.x, z - c.z) < c.r);
      // Up to 16 cabins. Hills leave less room, so it keeps trying a while.
    for (let i = 0, built = 0; i < 80 && built < 16; i++) {
      const { x, z } = anywhere(15);
      if (Math.hypot(x, z) > 25 && box(x, z, 8, 6, 4, 'cabin', 6)) built++;
    }
    const log = (x: number, z: number) => (random() < 0.5 ? box(x, z, 6, 0.9, 0.9, 'log', 2.5) : box(x, z, 0.9, 6, 0.9, 'log', 2.5));
    // Something to hide behind in each valley, along the floor and the foot of its sides.
    for (const v of valleys) {
      for (const [count, place] of [[VALLEY_ROCKS, rock], [VALLEY_LOGS, log]] as const) {
        for (let i = 0, placed = 0; i < 400 && placed < count; i++) {
          const along = between(-0.8, 0.8) * v.long;
          const across = between(-1, 1) * (v.floor + 12 + Math.abs(v.wind) + Math.abs(v.bow));
          const [x, z] = [v.x + v.ux * along - v.uz * across, v.z + v.uz * along + v.ux * across];
          if (Math.abs(asideOf(v, x, z)) < v.floor + 12 && place(x, z)) placed++;
        }
      }
    }
    scatter(150, 1600, rock);
    scatter(75, 1200, log);
    scatter(45, 900, crate);
    scatter(1100, 13000, (x, z) => !inClearing(x, z)
      && tree(x, z, between(0.9, 1.5), random() < 0.7 ? 'pine' : 'round', 3.4));
    for (const c of clearings) {
      const r = c.r - 2;
      a.strips.push({ x0: c.x - r, x1: c.x + r, z0: c.z - r, z1: c.z + r, look: 'lawn' });
    }
  } else {
    const angle = random() * Math.PI * 2;
    box(Math.sin(angle) * 150, Math.cos(angle) * 150, 5, 5, 16, 'tower', 4);
    scatter(24, 800, (x, z) => Math.hypot(x, z) < 168 && box(x, z, 6, 6, 3.4, 'hut', 6));
    scatter(105, 1600, rock);
    scatter(60, 1200, crate);
    scatter(300, 8000, (x, z) => Math.hypot(x, z) > 115 && tree(x, z, between(0.9, 1.3), 'palm', 4));
    scatter(150, 4000, (x, z) => Math.hypot(x, z) < 115 && tree(x, z, between(0.9, 1.4), 'round', 4));
  }

  // Pickups go anywhere open, spread out, and stay the same for everyone. The flamethrower is
  // archived: it still works, but nothing hands it out (here, pigeon loot, alien drops or the chest).
  const weights: [PickupKind, number][] = [
    ['shotgun', 3], ['sniper', 2], ['rpg', 2], ['health', 4], ['shield', 3], ['armor', 3],
  ];
  const total = weights.reduce((sum, [, w]) => sum + w, 0);
  for (let i = 0; i < 16000 && a.pickups.length < PICKUP_COUNT; i++) {
    const { x, z } = anywhere(6);
    if (!isFree(a, x, z, 1.5) || a.pickups.some((p) => Math.hypot(p.x - x, p.z - z) < PICKUP_SPREAD)) continue;
    let roll = random() * total;
    const kind = weights.find(([, w]) => (roll -= w) < 0)?.[0] ?? 'health';
    a.pickups.push({ x, z, y: groundAt(a, x, z), kind });
  }

  // Bounce pads come last, so adding them didn't move anything else on the maps. They go in the
  // open, spread out, well away from walls, and never under a tree.
  for (let i = 0; i < 8000 && a.pads.length < PAD_COUNT; i++) {
    const { x, z } = anywhere(20);
    if (!isClear(a, x - 2, x + 2, z - 2, z + 2, PAD_ROOM - 2)) continue;
    if (a.pads.some((p) => Math.hypot(p.x - x, p.z - z) < PAD_SPREAD)) continue;
    if (a.pickups.some((p) => Math.hypot(p.x - x, p.z - z) < PAD_RADIUS + 2.5)) continue;
    // A pad needs ground that's flat enough to lie on. On a gentle slope it tilts with it.
    const [low, high] = groundUnder(x - 2, x + 2, z - 2, z + 2);
    if (!isGentle(a) && high - low > 0.2) continue;
    a.pads.push({ x, z, y: groundAt(a, x, z) });
  }

  // Garden gnomes come after that, for the same reason. They aren't solid, so they move nothing.
  if (kind === 'suburbs') placeGnomes(a, random);

  // And the SMGs come after that, then the bubble guns and the disguises, and the ammo boxes last of all, so a map without them is the same otherwise.
  const more = (kind: PickupKind, count: number, random: () => number) => {
    for (let i = 0, placed = 0; i < 8000 && placed < count; i++) {
      const { x, z } = anywhere(6, random);
      if (!isFree(a, x, z, 1.5) || a.pickups.some((p) => Math.hypot(p.x - x, p.z - z) < PICKUP_SPREAD)) continue;
      if (a.pads.some((p) => Math.hypot(p.x - x, p.z - z) < PAD_RADIUS + 2.5)) continue;
      if (a.loot.some((b) => Math.hypot(b.x - x, b.z - z) < LOOT_ROOM + 1.5)) continue;
      a.pickups.push({ x, z, y: groundAt(a, x, z), kind });
      placed++;
    }
  };
  more('smg', SMG_COUNT, random);
  // Loot boxes have their own random numbers, so they're in the same places with or without ammo boxes.
  placeLoot(a, seeded(seed ^ 0x3c6ef372));
  // And so do the bubble guns.
  more('bubble', BUBBLE_GUN_COUNT, seeded(seed ^ 0x1f83d9ab));
  // And the disguises, half of each kind.
  const wardrobe = seeded(seed ^ 0x2b7e1516);
  for (const kind of DISGUISES_ON[a.kind]) more(kind, DISGUISE_COUNT / 2, wardrobe);
  if (ammoBoxes) more('ammo', AMMO_COUNT, random);
  // Bushes and trash cans aren't solid either, so they go in the gaps, clear of anything to pick up.
  if (kind === 'forest' || kind === 'suburbs') placeBushes(a, seeded(seed ^ 0x6a09e667));
  if (kind === 'city') placeTrashcans(a, seeded(seed ^ 0x510e527f));
  // And the vehicles last, with their own random numbers too, so they move nothing.
  placeVehicles(a, seeded(seed ^ 0x428a2f98));
  return a;
}

/** The bounce pad someone standing here is on, or -1. */
export function padAt(a: Arena, x: number, z: number, y: number): number {
  return a.pads.findIndex((p) => y <= (p.y ?? 0) + 0.3 && Math.hypot(p.x - x, p.z - z) < PAD_RADIUS);
}

/** Puts loot boxes in the open, spread out over the whole map, on ground that's flat enough to stand on. */
function placeLoot(a: Arena, random: () => number) {
  const between = (min: number, max: number) => min + random() * (max - min);
  const near = (list: readonly { x: number; z: number }[], x: number, z: number, gap: number) => list.some((o) => Math.hypot(o.x - x, o.z - z) < gap);
  const put = (x: number, z: number): boolean => {
    if (!isInside(a, x, z, 12) || !isClear(a, x - 1, x + 1, z - 1, z + 1, LOOT_ROOM)) return false;
    if (near(a.loot, x, z, LOOT_SPREAD) || near(a.pickups, x, z, 3) || near(a.pads, x, z, PAD_RADIUS + 4) || near(a.gnomes, x, z, 2)) return false;
    const heights = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([dx, dz]) => groundAt(a, x + dx!, z + dz!));
    if (Math.max(...heights) - Math.min(...heights) > 0.4) return false;
    a.loot.push({ x, z, y: groundAt(a, x, z), yaw: between(0, Math.PI * 2) });
    return true;
  };
  // One down on the floor of each valley first, as a reason to go in.
  for (const v of a.valleys) {
    for (let i = 0; i < 2000; i++) {
      const along = between(-0.6, 0.6) * v.long;
      const across = between(-1, 1) * (v.floor + Math.abs(v.wind) + Math.abs(v.bow));
      const [x, z] = [v.x + v.ux * along - v.uz * across, v.z + v.uz * along + v.ux * across];
      if (Math.abs(asideOf(v, x, z)) < v.floor && put(x, z)) break;
    }
  }
  for (let i = 0; i < 20000 && a.loot.length < LOOT_COUNT; i++) {
    const x = between(-HALF, HALF);
    const z = between(-HALF, HALF);
    put(x, z);
  }
}

/** Whether there's room for a bush or a trash can: nothing solid within `radius`, and clear of pickups, pads, loot boxes and the rest of its kind. */
function hasRoom(a: Arena, x: number, z: number, radius: number, others: readonly { x: number; z: number }[], apart: number): boolean {
  const near = (list: readonly { x: number; z: number }[], gap: number) => list.some((o) => Math.hypot(o.x - x, o.z - z) < gap);
  return isFree(a, x, z, radius) && !near(a.pickups, 2) && !near(a.pads, PAD_RADIUS + 2) && !near(a.loot, 2.5) && !near(a.gnomes, 1.4) && !near(others, apart);
}

/** Bushes: all over the Forest, and up against houses in the Suburbs. */
function placeBushes(a: Arena, random: () => number) {
  const between = (min: number, max: number) => min + random() * (max - min);
  const add = (x: number, z: number, apart: number) => {
    if (hasRoom(a, x, z, 0.8, a.bushes, apart)) a.bushes.push({ x, z, yaw: between(0, Math.PI * 2) });
  };
  if (a.kind === 'forest') {
    for (let i = 0; i < 4000 && a.bushes.length < BUSH_COUNT; i++) add(between(-HALF + 5, HALF - 5), between(-HALF + 5, HALF - 5), 5);
    return;
  }
  for (const house of a.boxes.filter((b) => b.look === 'house')) {
    if (random() >= BUSH_SHARE) continue;
    // Beside the door, on one side of it or both, out the front or the back.
    const back = random() < 0.4;
    const both = random() < 0.4;
    const z = back ? house.z0 - 1.05 : house.z1 + 1.05;
    const side = random() < 0.5 ? -1 : 1;
    for (const s of both ? [side, -side] : [side]) add((house.x0 + house.x1) / 2 + s * between(2, 4), z, 2);
  }
}

/** Trash cans: along the edges of the City's sidewalks and plazas. */
function placeTrashcans(a: Arena, random: () => number) {
  const between = (min: number, max: number) => min + random() * (max - min);
  const blocks = a.strips.filter((s) => s.look === 'sidewalk' || s.look === 'lawn');
  for (let i = 0; i < 4000 && a.trashcans.length < TRASHCAN_COUNT; i++) {
    const s = blocks[Math.floor(random() * blocks.length)]!;
    const [along, edge] = [between(1, 29), random() < 0.5 ? 0.6 : 29.4];
    const [x, z] = random() < 0.5 ? [s.x0 + along, s.z0 + edge] : [s.x0 + edge, s.z0 + along];
    if (hasRoom(a, x, z, 0.45, a.trashcans, 9)) a.trashcans.push({ x, z, yaw: between(0, Math.PI * 2) });
  }
}

/** Vehicles: in the open, spread out over the whole map, facing somewhere they can drive. Cars stand on the roads. */
function placeVehicles(a: Arena, random: () => number) {
  const between = (min: number, max: number) => min + random() * (max - min);
  const near = (list: readonly { x: number; z: number }[], x: number, z: number, gap: number) => list.some((o) => Math.hypot(o.x - x, o.z - z) < gap);
  const roads = a.strips.filter((s) => s.look === 'road');
  // Cars first, as they've got the fewest places to stand.
  const kinds = Object.entries(VEHICLES_ON[a.kind]).flatMap(([kind, count]) => Array<VehicleKind>(count).fill(kind as VehicleKind));
  for (const kind of kinds) {
    // On a crowded map they may have to stand a bit closer together.
    for (let i = 0; i < 6000; i++) {
      const spread = VEHICLE_SPREAD * (i < 3000 ? 1 : 0.6);
      let [x, z, yaw] = [between(-HALF, HALF), between(-HALF, HALF), between(0, Math.PI * 2)];
      if (kind === 'car') {
        const road = roads[Math.floor(random() * roads.length)]!;
        const [mx, mz] = [(road.x0 + road.x1) / 2, (road.z0 + road.z1) / 2];
        const long = road.x1 - road.x0 > road.z1 - road.z0;
        if (long) z = mz + between(-2, 2);
        else x = mx + between(-2, 2);
        yaw = (long ? Math.PI / 2 : 0) + (random() < 0.5 ? Math.PI : 0);
        // Some of Neon's roads stop at the edge of town.
        if (x < road.x0 || x > road.x1 || z < road.z0 || z > road.z1) continue;
      }
      if (!isInside(a, x, z, 14) || near(a.vehicles, x, z, spread) || !isFree(a, x, z, VEHICLE_ROOM + 1)) continue;
      if (near(a.pickups, x, z, 3.5) || near(a.pads, x, z, PAD_RADIUS + 5) || near(a.loot, x, z, 5)) continue;
      if (near(a.gnomes, x, z, 3) || near(a.bushes, x, z, 3) || near(a.trashcans, x, z, 3)) continue;
      const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
      if (Math.abs(groundAt(a, x + sin * 2, z + cos * 2) - groundAt(a, x - sin * 2, z - cos * 2)) > 0.5) continue;
      let clear = true;
      for (let far = 1; clear && far <= VEHICLE_AHEAD; far++) clear = isInside(a, x + sin * far, z + cos * far, 3) && isFree(a, x + sin * far, z + cos * far, VEHICLE_ROOM);
      if (!clear) continue;
      a.vehicles.push({ kind, x, z, y: groundAt(a, x, z), yaw });
      break;
    }
  }
}

type Place = (x: number, z: number, width: number, depth: number, h: number, look: Look, gap?: number) => boolean;
type Plant = (x: number, z: number, size: number, kind: Tree['kind'], spacing: number) => boolean;

function buildCity(a: Arena, random: () => number, box: Place, tree: Plant, crate: (x: number, z: number) => boolean) {
  const between = (min: number, max: number) => min + random() * (max - min);
  // Ten streets each way, 40 apart, with a block in the very middle.
  const lines = [-180, -140, -100, -60, -20, 20, 60, 100, 140, 180];
  const ROAD = 10;
  for (const at of lines) {
    a.strips.push({ x0: -HALF, x1: HALF, z0: at - ROAD / 2, z1: at + ROAD / 2, look: 'road' });
    a.strips.push({ x0: at - ROAD / 2, x1: at + ROAD / 2, z0: -HALF, z1: HALF, look: 'road' });
  }

  // Parked cars first, so buildings never cover the road.
  let cars = 0;
  for (let i = 0; i < 300 && cars < 80; i++) {
    const at = lines[Math.floor(random() * lines.length)]!;
    const along = between(-HALF + 5, HALF - 5);
    if (lines.some((l) => Math.abs(along - l) < 9)) continue;
    const side = (random() < 0.5 ? -1 : 1) * 2.6;
    if (random() < 0.5 ? box(along, at + side, 4.6, 2.2, 1.5, 'car', 2) : box(at + side, along, 2.2, 4.6, 1.5, 'car', 2)) cars++;
  }

  const centers = [-160, -120, -80, -40, 0, 40, 80, 120, 160];
  // One plaza near the middle, and more scattered about.
  const plazas = new Set([`${3 + Math.floor(random() * 3)},${3 + Math.floor(random() * 3)}`]);
  while (plazas.size < 12) plazas.add(`${Math.floor(random() * 9)},${Math.floor(random() * 9)}`);
  centers.forEach((x, i) => centers.forEach((z, j) => {
    a.strips.push({ x0: x - 15, x1: x + 15, z0: z - 15, z1: z + 15, look: plazas.has(`${i},${j}`) ? 'lawn' : 'sidewalk' });
    // Taller toward the middle of town.
    const tall = 1.25 - Math.hypot(x, z) / 340;
    if (plazas.has(`${i},${j}`)) {
      box(x, z, 5, 5, 1, 'fountain');
      for (const [dx, dz] of [[-10, -10], [10, -10], [-10, 10], [10, 10]] as const) tree(x + dx, z + dz, between(1, 1.3), 'round', 3);
      for (let n = 0; n < 12; n++) crate(x + between(-12, 12), z + between(-12, 12));
      for (let n = 0; n < 3; n++) box(x + between(-11, 11), z + between(-11, 11), 3, 0.8, 0.6, 'bench', 1.5);
      return;
    }
    const style = Math.floor(random() * 3);
    if (style === 0) box(x, z, 24, 24, between(14, 30) * tall, 'building');
    else if (style === 1) {
      for (const dx of [-7, 7]) for (const dz of [-7, 7]) box(x + dx, z + dz, 10, 10, between(8, 24) * tall, 'building');
    } else if (random() < 0.5) {
      for (const dx of [-7.5, 7.5]) box(x + dx, z, 9, 26, between(6, 18) * tall, 'building');
    } else {
      for (const dz of [-7.5, 7.5]) box(x, z + dz, 26, 9, between(6, 18) * tall, 'building');
    }
    crate(x + between(-13, 13), z + (random() < 0.5 ? -13.5 : 13.5));
  }));

  // A row of shops around the edge, with gaps to slip between.
  for (const x of centers) {
    for (const side of [-1, 1]) {
      if (random() < 0.75) box(x, side * 197, 24, 12, between(6, 13), 'building');
      if (random() < 0.75) box(side * 197, x, 12, 24, between(6, 13), 'building');
    }
  }
  for (let n = 0; n < 60; n++) crate(between(-HALF + 5, HALF - 5), lines[Math.floor(random() * lines.length)]! + between(-4, 4));
}

/** Where the Suburbs' streets run across the map, along x. */
const STREETS = [-160, -96, -32, 32, 96, 160];
/** The share of Suburbs houses with a garden gnome in the front or back yard. */
const GNOME_SHARE = 0.55;

/** Puts a garden gnome on about half the lawns, in front of a house or out the back, facing the street. */
function placeGnomes(a: Arena, random: () => number) {
  const between = (min: number, max: number) => min + random() * (max - min);
  for (const house of a.boxes.filter((b) => b.look === 'house')) {
    if (random() >= GNOME_SHARE) continue;
    const x = (house.x0 + house.x1) / 2;
    const z = (house.z0 + house.z1) / 2;
    const street = STREETS.reduce((best, s) => (Math.abs(s - z) < Math.abs(best - z) ? s : best));
    const facing = Math.sign(z - street) || 1;
    // The front lawn is the strip between the road and the house; the back yard is behind it.
    const front = random() < 0.6;
    const gx = x + (random() < 0.5 ? -1 : 1) * between(2, 4.2);
    const gz = front ? street + facing * 6.95 : street + facing * between(19.5, 24);
    if (!isFree(a, gx, gz, 0.45) || a.gnomes.some((g) => Math.hypot(g.x - gx, g.z - gz) < 2)) continue;
    a.gnomes.push({ x: gx, z: gz, yaw: (facing > 0 ? Math.PI : 0) + between(-0.5, 0.5) });
  }
}

function buildSuburbs(a: Arena, random: () => number, box: Place, tree: Plant) {
  const between = (min: number, max: number) => min + random() * (max - min);
  const ROAD = 9;
  const streets = STREETS;
  const avenues = [-140, -70, 0, 70, 140];
  for (const z of streets) a.strips.push({ x0: -HALF, x1: HALF, z0: z - ROAD / 2, z1: z + ROAD / 2, look: 'road' });
  for (const x of avenues) a.strips.push({ x0: x - ROAD / 2, x1: x + ROAD / 2, z0: -HALF, z1: HALF, look: 'road' });

  // Four lots between each pair of avenues, and four more past the last one.
  const out = [0, 70, 140].flatMap((avenue) => [12, 27, 42, 57].map((n) => avenue + n));
  const lots = [...out.map((n) => -n).reverse(), ...out];
  for (const street of streets) {
    for (const facing of [-1, 1]) {
      // Houses face the street, with the back yard behind them.
      const z = street + facing * 12.5;
      for (const x of lots) {
        // Cars parked along the curb.
        if (random() < 0.3) box(x + between(-4, 4), street + facing * 2.8, 4.6, 2.2, 1.5, 'car', 1.5);
        if (random() < 0.18) {
          for (let n = 0; n < 3; n++) tree(x + between(-6, 6), z + between(-4, 4), between(1, 1.4), 'round', 3.5);
          continue;
        }
        box(x, z, 10, 10, 4, 'house', 1);
        const back = z + facing * 5;
        if (random() < 0.5) box(x + between(-4, 4), back + facing * between(5, 10), 3, 3, 2.4, 'shed', 1.5);
        // Fences between back yards, low enough to hop over.
        if (random() < 0.7) box(x + 7.5, back + facing * 6, 0.3, 10, 1.25, 'fence', 0.3);
        if (random() < 0.4) box(x + between(-3, 3), street + facing * 6, 4, 1, 1.2, 'hedge', 0.3);
        tree(x + between(-6, 6), back + facing * between(3, 12), between(1, 1.4), 'round', 4);
      }
    }
  }
  a.strips.push({ x0: -HALF, x1: HALF, z0: -HALF, z1: HALF, look: 'lawn' });
  // The lawn goes underneath the roads.
  a.strips.unshift(a.strips.pop()!);
}

/** How far back from the middle of the main road Neon's two rows of buildings start, and how deep they are. The alley between them is 6 wide. */
const ROWS = [{ from: 12, deep: 13 }, { from: 31, deep: 12 }] as const;
/** The alleys between buildings beside each other, and the biggest lot. */
const ALLEY = 4.2;
const LOT = 15;
/** Each of the steps up to a low roof is this much higher than the last, which is as far as people can jump. They're this wide. */
const STEP = 1.45;
const STEP_WIDE = 1.7;
/** Change these to tune how much cover there is out on the open grid. */
export const NEON_COVER = { pyramids: 34, cubes: 46, walls: 46, rocks: 44, crates: 60, cars: 16, palms: 190 };
/** Nowhere out there is further than about this from something to hide behind. */
const NEON_GAP = 13;

function buildNeon(a: Arena, random: () => number, box: Place, tree: Plant, crate: (x: number, z: number) => boolean, rock: (x: number, z: number) => boolean) {
  const between = (min: number, max: number) => min + random() * (max - min);
  const { turned, crossings } = neonPlan(a.seed);
  // It's laid out along the main road (`u`) and across it (`v`), whichever way that runs.
  const at = (u: number, v: number): [number, number] => (turned ? [v, u] : [u, v]);
  const put = (u: number, v: number, long: number, wide: number, h: number, look: Look, gap = 0) => (
    turned ? box(v, u, wide, long, h, look, gap) : box(u, v, long, wide, h, look, gap)
  );
  const strip = (u0: number, u1: number, v0: number, v1: number, look: Strip['look']) => {
    a.strips.push(turned ? { x0: v0, x1: v1, z0: u0, z1: u1, look } : { x0: u0, x1: u1, z0: v0, z1: v1, look });
  };
  strip(-HALF, HALF, -MAIN_ROAD, MAIN_ROAD, 'road');
  for (const c of crossings) {
    const reach = c.through ? HALF : TOWN.wide + 2;
    strip(c.at - CROSS_ROAD, c.at + CROSS_ROAD, -reach, reach, 'road');
  }

  // Parked cars along the curbs of the main road first, so there's always room for them.
  for (let i = 0, cars = 0; i < 300 && cars < 22; i++) {
    const u = between(-HALF + 8, HALF - 8);
    if (crossings.some((c) => Math.abs(c.at - u) < 10)) continue;
    if (put(u, (random() < 0.5 ? -1 : 1) * (MAIN_ROAD - 1.5), 4.6, 2.2, 1.5, 'car', 5)) cars++;
  }

  // The town: blocks between the roads across, each with two rows of buildings on both sides of the main road.
  const edges = [-TOWN.long, ...crossings.flatMap((c) => [c.at - CROSS_ROAD, c.at + CROSS_ROAD]), TOWN.long];
  for (let i = 0; i < edges.length; i += 2) {
    const [u0, u1] = [edges[i]!, edges[i + 1]!];
    for (const side of [-1, 1]) {
      const [near, far] = [side * MAIN_ROAD, side * TOWN.wide];
      strip(u0, u1, Math.min(near, far), Math.max(near, far), 'sidewalk');
      for (const row of ROWS) {
        const room = u1 - u0 - 4;
        const count = Math.max(1, Math.ceil((room + ALLEY) / (LOT + ALLEY)));
        const wide = (room - ALLEY * (count - 1)) / count;
        for (let n = 0; n < count; n++) {
          const u = u0 + 2 + wide / 2 + n * (wide + ALLEY);
          const v = side * (row.from + row.deep / 2);
          if (random() < (row === ROWS[0] ? 0.1 : 0.24)) {
            // An empty lot, with a few things to duck behind.
            put(u + between(-2, 2), v, 2.4, 2.4, between(1.6, 2.2), 'cube', 2);
            for (let k = 0; k < 2; k++) tree(...at(u + between(-wide / 2, wide / 2), v + between(-5, 5)), between(0.9, 1.2), 'palm', 4);
            for (let k = 0; k < 3; k++) crate(...at(u + between(-wide / 2, wide / 2), v + between(-5, 5)));
            continue;
          }
          if (random() < 0.4) {
            // A low one, with steps up to its roof from the alley between the rows.
            const steps = random() < 0.6 ? 2 : 3;
            if (!put(u, v, wide, row.deep, (steps + 1) * STEP, 'building')) continue;
            const wall = side * (row === ROWS[0] ? row.from + row.deep + STEP_WIDE / 2 + 0.01 : row.from - STEP_WIDE / 2 - 0.01);
            const way = random() < 0.5 ? -1 : 1;
            for (let k = 0; k < steps; k++) put(u + way * (k - 1) * (STEP_WIDE + 0.01), wall, STEP_WIDE, STEP_WIDE, (k + 1) * STEP, 'cube');
          } else {
            // Taller toward the middle of town.
            put(u, v, wide, row.deep, between(6.5, 13) * (1.45 - Math.abs(u) / 260), 'building');
          }
        }
      }
    }
  }
  // Something on the sidewalks here and there.
  for (let i = 0; i < 34; i++) crate(...at(between(-TOWN.long, TOWN.long), (random() < 0.5 ? -1 : 1) * between(9.5, 11)));
  for (let i = 0; i < 40; i++) tree(...at(between(-TOWN.long, TOWN.long), (random() < 0.5 ? -1 : 1) * 9.6), between(0.9, 1.2), 'palm', 14);

  // The open grid, all over the rest of the map.
  const inTown = (x: number, z: number) => Math.abs(turned ? x : z) < TOWN.wide + 2 && Math.abs(turned ? z : x) < TOWN.long + 2;
  const roads = a.strips.filter((s) => s.look === 'road');
  const onRoad = (x: number, z: number, room: number) => roads.some((s) => x > s.x0 - room && x < s.x1 + room && z > s.z0 - room && z < s.z1 + room);
  const pyramid = (x: number, z: number) => {
    const wide = between(4.6, 6.4);
    return box(x, z, wide, wide, 0.9, 'pyramid', 2.8);
  };
  const cube = (x: number, z: number) => {
    const wide = between(1.9, 3.4);
    return box(x, z, wide, wide, between(1.5, 3.2), 'cube', 2.8);
  };
  const wall = (x: number, z: number) => {
    const long = between(4.5, 7.5);
    return random() < 0.5 ? box(x, z, long, 0.7, 1.25, 'wall', 2.8) : box(x, z, 0.7, long, 1.25, 'wall', 2.8);
  };
  const car = (x: number, z: number) => (random() < 0.5 ? box(x, z, 4.6, 2.2, 1.5, 'car', 2.8) : box(x, z, 2.2, 4.6, 1.5, 'car', 2.8));
  const palm = (x: number, z: number) => tree(x, z, between(0.9, 1.3), 'palm', 5);
  const scatter = (count: number, room: number, place: (x: number, z: number) => boolean) => {
    for (let i = 0, placed = 0; i < count * 30 && placed < count; i++) {
      const [x, z] = [between(-HALF + 6, HALF - 6), between(-HALF + 6, HALF - 6)];
      if (!inTown(x, z) && !onRoad(x, z, room) && place(x, z)) placed++;
    }
  };
  scatter(NEON_COVER.pyramids, 5, pyramid);
  scatter(NEON_COVER.cubes, 3, cube);
  scatter(NEON_COVER.walls, 4, wall);
  scatter(NEON_COVER.rocks, 3, rock);
  scatter(NEON_COVER.cars, 3, car);
  scatter(NEON_COVER.crates, 2, crate);
  scatter(NEON_COVER.palms, 2, palm);

  // Then the gaps are filled in, so there's never a long run without something to hide behind.
  const hides = (x: number, z: number) => (
    a.boxes.some((b) => Math.hypot(x - clamp(x, b.x0, b.x1), z - clamp(z, b.z0, b.z1)) < NEON_GAP) || a.trees.some((t) => Math.hypot(t.x - x, t.z - z) < NEON_GAP)
  );
  const fillers = [cube, wall, rock, crate, palm];
  for (let x = -HALF + 12; x <= HALF - 12; x += 6) {
    for (let z = -HALF + 12; z <= HALF - 12; z += 6) {
      for (let i = 0; i < 12 && !hides(x, z); i++) {
        const [px, pz] = [x + between(-5, 5), z + between(-5, 5)];
        if (!onRoad(px, pz, 2)) fillers[Math.floor(random() * fillers.length)]!(px, pz);
      }
    }
  }
}

// --- Bumping into things ---

/**
 * The height of the floor: the top of a box if you're above one, otherwise the ground. With
 * `crowns` (people only), a tree's flat top counts too once you're at or above it.
 */
export function floorAt(a: Arena, x: number, z: number, y: number, crowns = false): number {
  let floor = groundAt(a, x, z);
  for (const s of a.boxes) {
    if (s.roof) {
      // A slope is walked up and down, so it lifts you a little further than a ledge does.
      const top = roofAt(s.roof, x, z);
      if (top > floor && y >= top - ROOF_STEP) floor = top;
    }
    if (s.lean) {
      if (x <= s.x0 || x >= s.x1 || z <= s.z0 || z >= s.z1) continue;
      const top = s.h + leanAt(s, x, z);
      if (top > floor && y >= top - 0.3) floor = top;
    } else if (s.h > floor && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && y >= s.h - 0.3) floor = s.h;
  }
  if (crowns) {
    for (const t of a.trees) {
      const top = t.y + crownTop(t);
      if (top > floor && y >= top - 0.3 && Math.hypot(x - t.x, z - t.z) < crownRadius(t)) floor = top;
    }
  }
  return floor;
}

/** How far up a roof's slope one step can lift you. */
const ROOF_STEP = 0.6;

/**
 * If you were standing on a roof and its surface now drops away under (x, z) by no more than a
 * step, the height to follow it down to. Otherwise null.
 */
export function roofBelow(a: Arena, x: number, z: number, y: number): number | null {
  let best: number | null = null;
  for (const s of a.boxes) {
    if (!s.roof) continue;
    const top = roofAt(s.roof, x, z);
    if (top <= y && top >= y - ROOF_STEP && (best === null || top > best)) best = top;
  }
  return best;
}

/**
 * If you were standing on the ground and it now drops away under (x, z) by no more than
 * SLOPE_STEP, with nothing in between, the height to follow it down to. Otherwise null. That's
 * walking down a hill, or into a valley.
 */
export function slopeBelow(a: Arena, x: number, z: number, y: number): number | null {
  if (isFlat(a)) return null;
  const ground = groundAt(a, x, z);
  if (ground >= y || ground < y - SLOPE_STEP || floorAt(a, x, z, y) > ground) return null;
  return ground;
}

/** Moves something out of walls and trees, and back onto the map. Returns true if it got pushed. */
export function pushOut(a: Arena, b: { x: number; y: number; z: number }, radius: number): boolean {
  let pushed = false;
  for (const s of a.boxes) {
    if (b.x < s.x0 - radius || b.x > s.x1 + radius || b.z < s.z0 - radius || b.z > s.z1 + radius) continue;
    const nearX = clamp(b.x, s.x0, s.x1);
    const nearZ = clamp(b.z, s.z0, s.z1);
    if (b.y >= (s.lean ? s.h + leanAt(s, nearX, nearZ) : s.h) - 0.3) continue;
    const dx = b.x - nearX;
    const dz = b.z - nearZ;
    const distance = Math.hypot(dx, dz);
    if (distance >= radius) continue;
    pushed = true;
    if (distance > 0) {
      b.x = nearX + (dx / distance) * radius;
      b.z = nearZ + (dz / distance) * radius;
      continue;
    }
    // Right inside: leave by the closest wall.
    const exits: [number, number, number][] = [
      [b.x - s.x0, -1, 0], [s.x1 - b.x, 1, 0], [b.z - s.z0, 0, -1], [s.z1 - b.z, 0, 1],
    ];
    const [depth, nx, nz] = exits.reduce((p, c) => (c[0] < p[0] ? c : p));
    b.x += nx * (depth + radius);
    b.z += nz * (depth + radius);
  }
  for (const t of a.trees) {
    const dx = b.x - t.x;
    const dz = b.z - t.z;
    const reach = radius + trunkRadius(t);
    if (b.y > t.y + trunkHeight(t) || Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
    const distance = Math.hypot(dx, dz);
    if (distance >= reach || distance === 0) continue;
    pushed = true;
    b.x = t.x + (dx / distance) * reach;
    b.z = t.z + (dz / distance) * reach;
  }
  if (a.round) {
    const far = Math.hypot(b.x, b.z);
    if (far > SHORE) {
      b.x *= SHORE / far;
      b.z *= SHORE / far;
      pushed = true;
    }
  } else {
    const x = clamp(b.x, -HALF + 1, HALF - 1);
    const z = clamp(b.z, -HALF + 1, HALF - 1);
    if (x !== b.x || z !== b.z) pushed = true;
    b.x = x;
    b.z = z;
  }
  return pushed;
}

/** How far a ray goes before it hits a roof's wedge, or `max` if it doesn't. */
function roofHit(r: Roof, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number {
  let from = 0;
  let to = max;
  // Each plane is `n·p <= d`: the sides and floor of the wedge, then the slopes.
  const planes: [number, number, number, number][] = [
    [1, 0, 0, r.x1], [-1, 0, 0, -r.x0], [0, 0, 1, r.z1], [0, 0, -1, -r.z0], [0, -1, 0, -r.base],
    ...r.slopes.map(([nx, nz, d]) => [nx, 1, nz, d] as [number, number, number, number]),
  ];
  for (const [nx, ny, nz, d] of planes) {
    const slow = nx * dx + ny * dy + nz * dz;
    const room = d - (nx * ox + ny * oy + nz * oz);
    if (Math.abs(slow) < 1e-9) {
      if (room < 0) return max;
      continue;
    }
    if (slow > 0) to = Math.min(to, room / slow);
    else from = Math.max(from, room / slow);
  }
  // Starting inside (pressed up against it) shouldn't stop every shot.
  return from <= to && from > 0 ? from : max;
}

/** How far apart a ray checks the ground on a hilly map, before it narrows down where it went in. */
const GROUND_STEP = 0.75;

/**
 * How far a ray goes before it hits the ground, up to `max`. On flat maps that's where it reaches
 * y = 0. With hills or valleys, it steps along the part of the ray low enough to hit the ground,
 * then narrows down where it went in.
 */
function groundHit(a: Arena, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number {
  if (isFlat(a)) return dy < -1e-6 ? Math.min(max, -oy / dy) : max;
  const low = lowestOf(a);
  // Only the part of the ray between the highest hilltop and the lowest valley floor can hit anything.
  let from = 0;
  let to = max;
  if (oy > a.peak) {
    if (dy > -1e-6) return max;
    from = (oy - a.peak) / -dy;
  }
  if (dy < -1e-6) to = Math.min(to, (oy - low) / -dy);
  else if (dy > 1e-6) to = Math.min(to, (a.peak - oy) / dy);
  if (from >= to) return max;
  const above = (t: number) => oy + dy * t - groundAt(a, ox + dx * t, oz + dz * t);
  let was = above(from);
  // Starting right in the ground and heading down, it's stopped at once, as on flat ground.
  if (from === 0 && was < 0 && dy < 0) return 0;
  // Over gentle ground it can't come down on it any faster than this, so it takes as long a step as it's sure of.
  const fall = isGentle(a) ? RISE_STEEPEST * Math.hypot(dx, dz) - dy : Infinity;
  for (let t = from; t < to;) {
    const next = fall <= 0 ? to : Math.min(to, t + Math.max(GROUND_STEP, was / fall));
    const now = above(next);
    if (was >= 0 && now < 0) {
      let [lo, hi] = [t, next];
      for (let i = 0; i < 8; i++) {
        const mid = (lo + hi) / 2;
        if (above(mid) >= 0) lo = mid;
        else hi = mid;
      }
      return lo;
    }
    [t, was] = [next, now];
  }
  // Below the lowest floor is always under the ground.
  return dy < -1e-6 && (oy - low) / -dy <= max && was >= 0 ? (oy - low) / -dy : max;
}

/**
 * How far a ray goes before it hits the ground, a box, or a tree trunk, up to `max`.
 * `d` must be a unit vector. `ground: false` leaves the ground out, for looking across a slope.
 */
export function rayHit(
  a: Arena, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, ground = true,
): number {
  let best = max;
  if (ground) best = groundHit(a, ox, oy, oz, dx, dy, dz, best);
  // Only things near the ray's path can stop it, which skips most of a big map at once.
  const [ex, ez] = [ox + dx * best, oz + dz * best];
  const [minX, maxX, minZ, maxZ] = [Math.min(ox, ex), Math.max(ox, ex), Math.min(oz, ez), Math.max(oz, ez)];
  for (const s of a.boxes) {
    const reach = s.roof ?? s;
    if (reach.x1 < minX || reach.x0 > maxX || reach.z1 < minZ || reach.z0 > maxZ) continue;
    let from = 0;
    let to = best;
    const bottom = s.y ?? 0;
    // A leaning box is an upright one to a ray that's been tipped back by as much.
    const sy = s.lean ? oy - leanAt(s, ox, oz) : oy;
    const sdy = s.lean ? dy - s.lean[0] * dx - s.lean[1] * dz : dy;
    for (const [o, d, min, maxV] of [[ox, dx, s.x0, s.x1], [sy, sdy, bottom, s.h], [oz, dz, s.z0, s.z1]] as const) {
      if (Math.abs(d) < 1e-9) {
        if (o < min || o > maxV) to = -1;
        continue;
      }
      const t0 = (min - o) / d;
      const t1 = (maxV - o) / d;
      from = Math.max(from, Math.min(t0, t1));
      to = Math.min(to, Math.max(t0, t1));
    }
    // Starting inside a box (pressed up against it) shouldn't stop every shot.
    const inside = ox > s.x0 && ox < s.x1 && oz > s.z0 && oz < s.z1 && sy < s.h && (bottom === 0 || sy > bottom);
    if (from <= to && !inside) best = Math.min(best, from);
    if (s.roof) best = Math.min(best, roofHit(s.roof, ox, oy, oz, dx, dy, dz, best));
  }
  const flat = dx * dx + dz * dz;
  if (flat > 1e-9) {
    for (const t of a.trees) {
      const r = trunkRadius(t);
      if (t.x + r < minX || t.x - r > maxX || t.z + r < minZ || t.z - r > maxZ) continue;
      const fx = ox - t.x;
      const fz = oz - t.z;
      const b = 2 * (fx * dx + fz * dz);
      const c = fx * fx + fz * fz - r * r;
      const disc = b * b - 4 * flat * c;
      if (disc < 0 || c < 0) continue;
      const hit = (-b - Math.sqrt(disc)) / (2 * flat);
      if (hit < 0 || hit >= best) continue;
      const y = oy + dy * hit;
      if (y >= t.y - 1 && y <= t.y + trunkHeight(t)) best = hit;
    }
  }
  return Math.max(0, best);
}

/** True if nothing solid stands between two points. */
export function canSee(a: Arena, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): boolean {
  const far = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
  if (far < 1e-6) return true;
  return rayHit(a, x0, y0, z0, (x1 - x0) / far, (y1 - y0) / far, (z1 - z0) / far, far) >= far - 0.05;
}

/** The nearest open spot to (x, z), searching outward. */
export function nearestFree(a: Arena, x: number, z: number, radius: number): { x: number; z: number } {
  for (let ring = 0; ring < 40; ring++) {
    const steps = Math.max(1, ring * 6);
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * Math.PI * 2;
      const px = x + Math.sin(angle) * ring * 1.5;
      const pz = z + Math.cos(angle) * ring * 1.5;
      if (isInside(a, px, pz, 2) && isFree(a, px, pz, radius + 0.3)) return { x: px, z: pz };
    }
  }
  return { x: 0, z: 0 };
}
