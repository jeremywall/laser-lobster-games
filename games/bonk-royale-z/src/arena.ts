/**
 * The five maps. The server and every browser build exactly the same one from
 * the same kind and seed, so only those two numbers cross the network.
 *
 * x and z run along the ground and y is up. One unit is about a meter. A yaw of
 * 0 faces +z, and forward is (sin yaw, cos yaw).
 */

import type { DisguiseKind } from './disguise.ts';
import { bigHeight, bigHill, exact } from './hills.ts';
import type { BigShape } from './hills.ts';
import { STANDS } from './ground.ts';
import type { GroundItem } from './ground.ts';
import { footOn, leanBox, leanHit, leanOut, leanTop, MESH, NOWHERE, restOn, runFoot, runHit, runOn, upOf, UPRIGHT } from './lean.ts';
import type { Footing, Lean, Rest, Run, Up } from './lean.ts';
import { buildNeon, LOW_COUNT, neonLand, neonStrip, TALL_COUNT } from './neon.ts';
import type { NeonStrip } from './neon.ts';
import type { PickupKind } from './shared.ts';
import { anyNear, Nearby } from './nearby.ts';
import { digValley, planValley, shapeAt, shapeOver, THIRD_CHANCE } from './valleys.ts';
import type { ValleyPlan, ValleyShape } from './valleys.ts';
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
  forest: ['bush', 'tree'], suburbs: ['gnome', 'bush'], city: ['crate', 'trashcan'], island: ['palm', 'crate'], neon: ['crate', 'palm'],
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
  neon: { car: 3, kart: 3, cart: 2, trike: 2, tub: 3, basket: 3 },
};
/** How far apart they keep, how much room each has round it, and how much clear road in front. */
const VEHICLE_SPREAD = 45;
const VEHICLE_ROOM = 1.6;
const VEHICLE_AHEAD = 14;
/** One side of a vehicle's ground can be this much higher than the other, 2 out from its middle each way. */
const VEHICLE_BANK = 1.2;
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
 * Change these to tune the hills on the Island and in the Forest: how many each map gets, how many
 * of those are big ones (see hills.ts), how wide the others are (the radius, picked at random in this
 * range) and how steep (each one's height is its radius times a share picked in this range). The
 * City and the Suburbs have rises instead (`RISES`), and Neon has folded mountains, which neon.ts puts down by its own rules.
 */
export const HILLS: Partial<Record<MapKind, { count: number; big: number; radius: [number, number] }>> = {
  island: { count: 9, big: 3, radius: [26, 50] },
  forest: { count: 16, big: 5, radius: [26, 58] },
  neon: { count: 1 + TALL_COUNT + LOW_COUNT, big: 1 + TALL_COUNT, radius: [30, 45] },
};
export const HILL_STEEP: [number, number] = [0.1, 0.19];
/** Two hills' middles stay at least this share of their radii added together apart. */
const HILL_APART = 0.7;
/** Big hills stay further apart than that, so each stands on its own... */
const BIG_APART = 0.8;
/** ...and clear of this much of the middle of the Forest, where its clearing is. */
const BIG_CLEARING = 16;
/** Island hills stay this far inside the grass, so the beach stays flat. */
const HILL_BEACH = 8;
/** Forest hills and valleys stay this far inside the map's edge, so the low wall round it stays on flat ground. */
const HILL_EDGE = 12;
/** Valleys' rims stay this far from the very middle of the Forest, so its clearing is on flat ground... */
const VALLEY_CLEARING = 26;
/** ...and the other hills keep their middles at least this share of their radius from anywhere that's dug out. */
const VALLEY_APART = 0.72;
/** What's put on each valley's floor first, to fight behind, on top of whatever else ends up there: from the first of these to the second. */
const VALLEY_ROCKS = [3, 5] as const;
const VALLEY_LOGS = [2, 3] as const;
const VALLEY_TREES = [6, 10] as const;
/** And what's worth going down there for: each valley has one of the first and one of the second. */
const VALLEY_PICKUPS: readonly (readonly PickupKind[])[] = [['sniper', 'rpg', 'shotgun'], ['armor', 'shield']];
/**
 * Change these to tune the rises in the City and the Suburbs: wide and low, so you notice a street climbing or
 * dipping, not a hill. How many each map tries for, how wide they are (the radius), how high, and how steep the ground
 * ever gets (rise over run), even where two of them overlap.
 */
export const RISES: Partial<Record<MapKind, { count: number; radius: [number, number]; high: [number, number] }>> = {
  city: { count: 8, radius: [60, 110], high: [1.5, 4] },
  suburbs: { count: 8, radius: [60, 110], high: [1.5, 4] },
};
export const RISE_STEEP = 0.06;
/** The first is at least this wide and this high, and some street climbs at least this much on it. */
const MAIN_RISE = { radius: 80, high: 2.8, climb: 2 };
/** Two rises' middles stay at least this share of their radii added together apart, and they stay this far inside the map's edge, so the wall round it is on flat ground. */
const RISE_APART = 0.45;
const RISE_EDGE = 12;
/** How much of a hill's steepness something driving feels on a rise. They're there to look at: a street drives just about as if it was flat (see vehicles.ts). */
export const RISE_FELT = 0.25;
/** Walking downhill follows the ground down, rather than hopping off it, for drops up to this much a step. */
const SLOPE_STEP = 1;
/** How much higher one side of a box's ground can be than the other: no more than this, or half its height. */
const BOX_TILT = 0.8;
/**
 * A building stands level on a foundation, on the highest ground within this far of its walls, so
 * neither they nor its doorsteps are buried.
 */
export const FLOOR_ROUND = 0.75;
/** Its foundation goes this far down into the ground, all the way round. That's more than the ground's ever drawn below where it is round one, so no gap shows. */
export const FOOT_DEEP = 0.3;
/** How far apart the ground's looked at under one, and how far clear of the highest it stands, for what's between. */
const FLOOR_STEP = 0.25;
const FLOOR_CLEAR = 0.02;
/** Trees, bushes and pickups stay off ground steeper than this (rise over run). Only big hills have any. */
const TREE_STEEP = 0.5;
const PICKUP_STEEP = 0.45;
/** A bounce pad's ground can be this much higher at one corner than another: hardly at all on a hill, and as much as it ever is on a rise, where it leans. */
const PAD_TILT = 0.2;
const PAD_TILT_RISE = 0.4;
/** The Forest's outer clearings go where the ground's this close to level, if there's room. */
const CLEARING_TILT = 3;

export type Look =
  | 'building' | 'house' | 'shed' | 'crate' | 'rock' | 'car' | 'fence' | 'hedge' | 'hut' | 'cabin' | 'log'
  | 'tower' | 'fountain' | 'bench' | 'cube' | 'pyramid' | 'wall';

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
 * Everything solid is a box standing on the ground. `y` is where its walls start (the lowest
 * ground under it, or 0 if left out, as on flat maps) and `h` is how high they reach, from y = 0
 * like everything else. A roof sits on top. How each look stands on a slope is in ground.ts:
 *
 * - A building has a foundation too, just as solid: its walls start above the highest ground round it, and
 *   `foot` is as low as the foundation goes.
 * - A crate or a rock leans to lie along it, and `lean` is the solid box it really is (see lean.ts). `y` is then
 *   the middle of its foot, `h` is that plus how tall it is, and the rest is where it would be standing level,
 *   which is what keeps other things clear of it.
 * - A fence or a hedge follows it, and `run` is how high its foot is along it. `y` is the lowest of that, and `h` as high as any of its top gets.
 */
export interface Box { x0: number; x1: number; z0: number; z1: number; h: number; y?: number; foot?: number; look: Look; tint: number; roof?: Roof; lean?: Lean; run?: Run }

/** The pitched roofs: how high each rises, how far it hangs over the walls, and its shape. */
export const ROOFS: Partial<Record<Look, { rise: number; overhang: number; pyramid: boolean }>> = {
  house: { rise: 2.6, overhang: 0.6, pyramid: false },
  cabin: { rise: 2.2, overhang: 0.7, pyramid: false },
  hut: { rise: 2.6, overhang: 0.9, pyramid: true },
  // All roof, but for a low edge round its foot. Any steeper and a step up it would be too high.
  pyramid: { rise: 2.2, overhang: 0, pyramid: true },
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

/** How high a roof is at (x, z), or `NOWHERE` if that's off its edge. */
export function roofAt(r: Roof, x: number, z: number): number {
  if (x <= r.x0 || x >= r.x1 || z <= r.z0 || z >= r.z1) return NOWHERE;
  let y = r.top;
  for (const [nx, nz, d] of r.slopes) y = Math.min(y, d - nx * x - nz * z);
  return y;
}
/** `y` is the ground at its foot. */
export interface Tree {
  x: number; z: number; y: number; size: number; kind: 'pine' | 'round' | 'palm';
  /** How far a rocket's left it leaning, if one has: across for each unit up, along x and z (see smash.ts). Its trunk still stops things as if it was upright. */
  lean?: readonly [number, number];
}
/** Flat ground markings, drawn but not solid. */
export interface Strip { x0: number; x1: number; z0: number; z1: number; look: 'road' | 'sidewalk' | 'lawn' | 'sand' | 'path' }
export interface PickupSpot { x: number; z: number; y: number; kind: PickupKind }
/** A loot box standing on the ground, turned by `yaw`. It isn't solid. */
export interface LootBox { x: number; z: number; y: number; yaw: number }
/** A bounce pad, lying along the ground, which is at `y` in its middle (0 if left out). */
export interface Pad { x: number; z: number; y?: number }
/**
 * A hill: `h` high, and down to nothing by `r` from its middle. A plain one is round, easing smoothly
 * down from the middle. A big one has a shape of its own, and its top is at or near its middle.
 */
export interface Hill {
  x: number; z: number; r: number; h: number; big?: BigShape;
  /** It's a valley instead (see valleys.ts): `h` is how low its floor gets, which is less than 0, and this is what's dug out. */
  valley?: ValleyShape;
}
/** A garden gnome standing on a lawn, a bush, or a trash can, facing `yaw`. Just for show: nothing bumps into it. */
export interface Ornament { x: number; z: number; yaw: number }
/** A vehicle to drive, standing on the ground facing `yaw` (see vehicles.ts). The parked cars in `boxes` are only cover. */
export interface VehicleSpot { kind: VehicleKind; x: number; z: number; y: number; yaw: number }

/** What's happened to a map: everything solid it was built with, what's been destroyed (ids, see smash.ts), and how far each tree that's had one rocket leans, by its place in `trees`. */
export interface Wreck { boxes: Box[]; trees: Tree[]; gone: ReadonlySet<number>; leans: ReadonlyMap<number, readonly [number, number]> }

export interface Arena {
  kind: MapKind;
  seed: number;
  /** The island is round. The others are square. */
  round: boolean;
  /** Everything solid that's still standing. Once a rocket's destroyed something, `wreck` has everything there was. */
  boxes: Box[];
  trees: Tree[];
  wreck?: Wreck;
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
  /** The Island's and the Forest's hills, the City's and the Suburbs' rises, Neon's mountains, and the Forest's valleys or Neon's canyon, which come last. */
  hills: Hill[];
  /** Where Neon's town is. */
  strip?: NeonStrip;
  /** No ground anywhere is higher than this. */
  peak: number;
  /** And none is lower than this. It's 0 but in the Forest and on Neon, which have somewhere lower. */
  deepest: number;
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

/** How high the ground is at (x, z): 0, except on a hill, and less than that in a valley. */
export function groundAt(a: Pick<Arena, 'hills'>, x: number, z: number): number {
  return heightOf(hillsNear(a.hills, x, z), x, z);
}

function heightOf(hills: readonly Hill[], x: number, z: number): number {
  let y = 0;
  for (const hill of hills) y += heightOn(hill, x, z);
  return y;
}

/** How high one hill is at (x, z), or how low a valley. */
function heightOn(hill: Hill, x: number, z: number): number {
  const dx = x - hill.x;
  const dz = z - hill.z;
  const near = (dx * dx + dz * dz) / (hill.r * hill.r);
  if (near >= 1) return 0;
  const shape = hill.big ?? hill.valley;
  return shape ? bigHeight(shape, dx, dz) : hill.h * (1 - near) * (1 - near);
}

/** How wide the squares hills are sorted into are. */
const HILL_SQUARE = 10;
/** Each map's hills, sorted into squares when it's built. */
const sorted = new WeakMap<readonly Hill[], Nearby<Hill>>();
/** The ones that were asked about last, as it's nearly always the same ones again. */
let lastHills: readonly Hill[] = [];
let lastNear: Nearby<Hill> | undefined;

/** Gets a map's hills ready to look up quickly. They can't change after this. */
function sortHills(hills: readonly Hill[]): void {
  const near = new Nearby<Hill>(HALF, HILL_SQUARE);
  for (const hill of hills) near.addRound(hill, hill.x, hill.z, hill.r);
  sorted.set(hills, near);
  [lastHills, lastNear] = [hills, near];
}

/** The hills that could reach (x, z), in the same order, so their heights add up to just the same. That's all of them off the map, or on one that's been copied. */
function hillsNear(hills: readonly Hill[], x: number, z: number): readonly Hill[] {
  return squaresOf(hills)?.at(x, z) ?? hills;
}
function squaresOf(hills: readonly Hill[]): Nearby<Hill> | undefined {
  if (lastHills !== hills) {
    lastHills = hills;
    lastNear = sorted.get(hills);
  }
  return lastNear;
}

/** Whether no hill could reach anywhere within `far` of (x, z), so it's all at 0. It's quick to tell, and can say no when it is. */
const isLevel = (hills: readonly Hill[], x: number, z: number, far: number): boolean => squaresOf(hills)?.none(x - far, x + far, z - far, z + far) ?? false;

/** How much a valley's been dug out at (x, z): how far below the land round it the ground is, or 0 if it isn't in one. */
export function dugAt(a: Pick<Arena, 'hills'>, x: number, z: number): number {
  let y = 0;
  for (const hill of a.hills) {
    if (!hill.valley) continue;
    const [dx, dz] = [x - hill.x, z - hill.z];
    if (dx * dx + dz * dz < hill.r * hill.r) y -= bigHeight(hill.valley, dx, dz);
  }
  return y;
}

/** Which way is up at (x, z), and how steep: how much the ground rises for each unit along x and along z. */
export function slopeAt(a: Pick<Arena, 'hills'>, x: number, z: number, reach = 1): [number, number] {
  if (a.hills.length === 0) return [0, 0];
  return [
    (groundAt(a, x + reach, z) - groundAt(a, x - reach, z)) / (2 * reach),
    (groundAt(a, x, z + reach) - groundAt(a, x, z - reach)) / (2 * reach),
  ];
}

/** How steep the ground is at (x, z), as rise over run. */
export const steepAt = (a: Pick<Arena, 'hills'>, x: number, z: number): number => Math.hypot(...slopeAt(a, x, z));

/** How something this wide and deep lies on the ground at (x, z) (see lean.ts). On flat ground it just stands there. */
export const restAt = (a: Pick<Arena, 'hills'>, x: number, z: number, wide: number, deep: number, footing?: Footing): Rest => (
  a.hills.length === 0 || isLevel(a.hills, x, z, wide + deep + MESH * 2) ? { y: 0, up: UPRIGHT } : restOn((px, pz) => groundAt(a, px, pz), x, z, wide, deep, footing)
);
/** How something that isn't solid stands at (x, z) (see ground.ts), turned by `yaw`. `wide` is for what comes in several sizes: for a tree, its trunk's radius. */
export function standAt(a: Pick<Arena, 'hills'>, item: GroundItem, x: number, z: number, yaw = 0, wide = 0): Rest {
  const { way, foot = [wide, wide], round, roots } = STANDS[item];
  if (way === 'leans') return restAt(a, x, z, foot[0], foot[1], { yaw: round ? 0 : yaw, round, roots });
  return { y: way === 'upright' ? trunkFoot(a, x, z, wide) : groundAt(a, x, z), up: UPRIGHT };
}
/** How low the foot of a tree's trunk goes at (x, z). It stays upright. */
export const trunkFoot = (a: Pick<Arena, 'hills'>, x: number, z: number, radius: number): number => (
  a.hills.length === 0 ? 0 : footOn((px, pz) => groundAt(a, px, pz), x, z, radius * 1.2)
);

/**
 * How high each marking is drawn over the plain ground, so it shows. On a map with hills the plain ground is a mesh
 * they lie on, and otherwise it's a big flat sheet `BARE` below 0, which is as far apart.
 */
export const RAISE: Record<Strip['look'], number> = { lawn: 0.005, sand: 0.01, path: 0.01, road: 0.02, sidewalk: 0.04 };
const BARE = 0.02;
/** Where two roads cross, the one along z is this much higher, so they don't flicker through each other. */
const CROSSING = 0.004;
export const raiseOf = (a: Pick<Arena, 'hills'>, s: Strip): number => (
  RAISE[s.look] + (s.look === 'road' && s.z1 - s.z0 > s.x1 - s.x0 ? CROSSING : 0) + (a.hills.length > 0 ? BARE : 0)
);
/** The same for the plain ground, `away` from the middle: an Island's sand is a bit lower than its grass. */
const raiseOfBare = (a: Pick<Arena, 'hills' | 'round'>, away: number): number => ((a.round ? away < INLAND : a.hills.length > 0) ? 0 : -BARE);

/** How far over the real ground its surface is drawn at (x, z): a road, a sidewalk, a lawn or whatever's there. Things are drawn standing on that. */
export function raiseAt(a: Pick<Arena, 'hills' | 'round' | 'strips'>, x: number, z: number): number {
  let most = raiseOfBare(a, Math.sqrt(x * x + z * z));
  for (const s of a.strips) if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1) most = Math.max(most, raiseOf(a, s));
  return most;
}

/** The least and the most of that anywhere under a rectangle. Something across a curb stands on the lower side, so there's no gap under it. */
export function raiseUnder(a: Pick<Arena, 'hills' | 'round' | 'strips'>, x0: number, x1: number, z0: number, z1: number): [least: number, most: number] {
  const on = a.strips.filter((s) => s.x0 < x1 && s.x1 > x0 && s.z0 < z1 && s.z1 > z0);
  // It only changes at the edge of a marking, so once in each piece those cut it into is enough.
  const cuts = (from: number, to: number, edges: number[]) => [from, ...edges.filter((n) => n > from && n < to).sort((p, q) => p - q), to];
  const [xs, zs] = [cuts(x0, x1, on.flatMap((s) => [s.x0, s.x1])), cuts(z0, z1, on.flatMap((s) => [s.z0, s.z1]))];
  let [least, most] = [Infinity, -Infinity];
  if (a.round) {
    const [nx, nz] = [clamp(0, x0, x1), clamp(0, z0, z1)];
    const [fx, fz] = [Math.max(-x0, x1), Math.max(-z0, z1)];
    [least, most] = [raiseOfBare(a, Math.sqrt(fx * fx + fz * fz)), raiseOfBare(a, Math.sqrt(nx * nx + nz * nz))];
    if (on.length === 0) return [least, most];
  }
  for (let i = 1; i < xs.length; i++) for (let k = 1; k < zs.length; k++) {
    const up = raiseAt({ ...a, strips: on }, (xs[i - 1]! + xs[i]!) / 2, (zs[k - 1]! + zs[k]!) / 2);
    least = Math.min(least, up);
    most = Math.max(most, up);
  }
  return [least, most];
}

/**
 * The hills for a map, from their own random numbers. They come first, so everything else can stand
 * on them: the big ones, then the rest in what's left.
 */
function buildHills(kind: MapKind, seed: number): Hill[] {
  const spec = HILLS[kind];
  if (kind === 'neon') return neonLand(seeded(seed ^ 0x5bd1e995), HALF, neonStrip(seeded(seed ^ 0x6c62272e)));
  if (!spec) return buildRises(kind, seed);
  const random = seeded(seed ^ 0x5bd1e995);
  const between = (min: number, max: number) => min + random() * (max - min);
  const bigs = Array.from({ length: spec.big }, (_, i) => bigHill(random, i === 0));
  const digs = kind === 'forest' ? seeded(seed ^ 0x19a4c116) : null;
  /** Puts one down somewhere it doesn't pile up on the others, if there's room. */
  const place = (hills: Hill[], hill: Hill, dug: readonly Dug[] = []) => {
    const { r } = hill;
    if (kind === 'island') {
      const angle = random() * Math.PI * 2;
      const out = Math.sqrt(random()) * (INLAND - HILL_BEACH - r);
      [hill.x, hill.z] = [exact(Math.sin(angle) * out), exact(Math.cos(angle) * out)];
    } else {
      const room = HALF - HILL_EDGE - r;
      [hill.x, hill.z] = [exact(between(-room, room)), exact(between(-room, room))];
      if (hill.big && Math.hypot(hill.x, hill.z) < r * 0.8 + BIG_CLEARING) return;
    }
    // Hills can run into each other, but not pile up into one big mountain.
    if (hills.some((o) => Math.hypot(o.x - hill.x, o.z - hill.z) < (o.r + r) * (o.big && hill.big ? BIG_APART : HILL_APART))) return;
    // And only the foot of one is ever in a valley's way.
    if (dug.some(([x, z]) => (x - hill.x) * (x - hill.x) + (z - hill.z) * (z - hill.z) < r * r * VALLEY_APART * VALLEY_APART)) return;
    hills.push(hill);
  };
  // Now and then the first few leave no room for the rest, so it starts again.
  let best: Hill[] = [];
  let valleys: ValleyPlan[] = [];
  for (let round = 0; round < 60 && best.length < spec.count; round++) {
    const hills: Hill[] = [];
    for (let i = 0; i < spec.big * 20 && hills.length < spec.big; i++) place(hills, { x: 0, z: 0, ...bigs[hills.length]! });
    if (hills.length < spec.big) continue;
    const plans = digs ? planValleys(hills, digs) : [];
    if (!plans) continue;
    const dug = plans.flatMap((plan) => plan.rim);
    for (let i = 0; i < spec.count * 30 && hills.length < spec.count; i++) {
      const r = exact(between(...spec.radius));
      const hill: Hill = { x: 0, z: 0, r, h: exact(r * between(...HILL_STEEP)) };
      place(hills, hill, dug);
    }
    if (hills.length > best.length) [best, valleys] = [hills, plans.map(({ plan }) => plan)];
  }
  const land = [...best];
  sortHills(land);
  for (const plan of valleys) best.push(digValley(plan, (x, z) => heightOf(hillsNear(land, x, z), x, z)));
  return best;
}

/** A spot on the outline of what a valley digs out, or inside it. */
type Dug = readonly [x: number, z: number];

/**
 * Where a Forest's valleys run, and spots all over what each digs out: the main one, then one or two others. They go clear of its middle, its
 * edge, its big hills and each other, though one can run right along a big hill's foot. Null if the big hills left no room for them.
 */
function planValleys(bigs: readonly Hill[], random: () => number): { plan: ValleyPlan; rim: Dug[] }[] | null {
  const plans: { plan: ValleyPlan; rim: Dug[] }[] = [];
  const edge = HALF - HILL_EDGE;
  /** Whether its middle can go here, with `by` of it either side. Most don't fit, and this finds nearly all of those quickly. */
  const fits = (x: number, z: number, by: number) => Math.abs(x) < edge - by && Math.abs(z) < edge - by && x * x + z * z > (VALLEY_CLEARING + by) * (VALLEY_CLEARING + by)
    && bigs.every((o) => heightOn(o, x, z) < 0.5 && (by < 12 || (heightOn(o, x + by, z) < 4 && heightOn(o, x - by, z) < 4 && heightOn(o, x, z + by) < 4 && heightOn(o, x, z - by) < 4)))
    && plans.every(({ plan }) => shapeOver(plan, x, z, 8 + by * 0.5));
  const dig = (kind: 'main' | 'other' | 'third', tries: number): boolean => {
    for (let i = 0; i < tries; i++) {
      const room = edge - 30;
      const plan = planValley(random, kind, exact((random() * 2 - 1) * room), exact((random() * 2 - 1) * room), random() * Math.PI * 2, fits);
      if (!plan) continue;
      const rim: Dug[] = [];
      let clear = true;
      // A rough look first: that's enough to tell for most of the ones that don't fit.
      for (const step of [VALLEY_LOOK * 4, VALLEY_LOOK]) for (let x = Math.floor(plan.x0); clear && x <= plan.x1; x += step) for (let z = Math.floor(plan.z0); clear && z <= plan.z1; z += step) {
        // Whether it can go here at all. Another valley's rim is at least a path's width from this one's.
        const open = Math.abs(x) < edge - VALLEY_LOOK && Math.abs(z) < edge - VALLEY_LOOK && x * x + z * z > VALLEY_CLEARING * VALLEY_CLEARING && plans.every((o) => shapeOver(o.plan, x, z, 8));
        const high = bigs.reduce((y, o) => Math.max(y, heightOn(o, x, z)), 0);
        if (step > VALLEY_LOOK && open && high <= 0.5) continue;
        const shape = shapeAt(plan, x, z);
        // No big hill's higher than this, so it's well clear, and it's a while before it isn't.
        if (shape > 30) {
          z += Math.floor((shape - 30) / step) * step;
          continue;
        }
        // A big hill's side has to be well under it, or it'd cut into it.
        clear = (high <= 0.5 || shape >= high + 4) && (shape > 4 || open);
        if (step === VALLEY_LOOK && shape <= 4) rim.push([x, z]);
      }
      if (!clear) continue;
      plans.push({ plan, rim });
      return true;
    }
    return false;
  };
  if (!dig('main', 400) || !dig('other', 400)) return null;
  if (random() < THIRD_CHANCE) dig('third', 1500);
  return plans;
}
/** How far apart a valley's looked at, for whether it fits. */
const VALLEY_LOOK = 4;

/** How steep a hill with nothing but a height and a radius is at its steepest, for a height the same as its radius. */
const PLAIN_STEEP = 8 / (3 * Math.sqrt(3));
/** How far apart two overlapping rises' ground is looked at, and how much gentler than `RISE_STEEP` it has to be there, for what's between. */
const RISE_STEP = 4;
const RISE_SPARE = 0.98;

/**
 * The City's and the Suburbs' rises, from their own random numbers. Every browser has to agree on which fit, so
 * that's worked out with nothing but sums and square roots (see hills.ts).
 */
function buildRises(kind: MapKind, seed: number): Hill[] {
  const spec = RISES[kind];
  if (!spec) return [];
  const random = seeded(seed ^ 0x5bd1e995);
  const between = (min: number, max: number) => min + random() * (max - min);
  const most = RISE_STEEP * RISE_SPARE;
  const rises: Hill[] = [];
  /** Whether it's gentle enough all over this one, on top of the ones there are. */
  const gentle = (rise: Hill) => {
    const over = rises.filter((o) => (o.x - rise.x) ** 2 + (o.z - rise.z) ** 2 < (o.r + rise.r) ** 2);
    if (over.length === 0) return true;
    over.push(rise);
    for (let x = rise.x - rise.r; x <= rise.x + rise.r; x += RISE_STEP) for (let z = rise.z - rise.r; z <= rise.z + rise.r; z += RISE_STEP) {
      let [alongX, alongZ] = [0, 0];
      for (const o of over) {
        const [dx, dz, size] = [x - o.x, z - o.z, o.r * o.r];
        const left = 1 - (dx * dx + dz * dz) / size;
        if (left <= 0) continue;
        const pull = (4 * o.h * left) / size;
        alongX -= pull * dx;
        alongZ -= pull * dz;
      }
      if (alongX * alongX + alongZ * alongZ > most * most) return false;
    }
    return true;
  };
  for (let i = 0; i < spec.count * 30 && rises.length < spec.count; i++) {
    const main = rises.length === 0;
    const r = exact(between(main ? MAIN_RISE.radius : spec.radius[0], spec.radius[1]));
    const h = exact(between(main ? MAIN_RISE.high : spec.high[0], Math.min(spec.high[1], (most * r) / PLAIN_STEEP)));
    const room = HALF - RISE_EDGE - r;
    const rise: Hill = { x: exact(between(-room, room)), z: exact(between(-room, room)), r, h };
    if (main) {
      // Somewhere a street goes near enough its top.
      const near = Math.min(...streetsOf(kind).map(({ alongX, at }) => Math.abs(at - (alongX ? rise.z : rise.x))));
      if (h * (1 - (near * near) / (r * r)) ** 2 < MAIN_RISE.climb) continue;
    }
    if (rises.some((o) => (o.x - rise.x) ** 2 + (o.z - rise.z) ** 2 < (RISE_APART * (o.r + r)) ** 2)) continue;
    if (gentle(rise)) rises.push(rise);
  }
  return rises;
}

/** The highest the ground gets, found by looking all over the map, with a little to spare. */
function peakOf(a: Pick<Arena, 'hills'>): number {
  if (a.hills.length === 0) return 0;
  let top = 0;
  for (let x = -HALF; x <= HALF; x += 2) for (let z = -HALF; z <= HALF; z += 2) top = Math.max(top, groundAt(a, x, z));
  return top + 0.5;
}

/** And the lowest. */
function deepestOf(a: Pick<Arena, 'hills'>): number {
  const floors = a.hills.filter((hill) => hill.valley).map((hill) => hill.h);
  return floors.length === 0 ? 0 : Math.min(...floors) - 0.5;
}

/** Whether a point is on the map at all, keeping `margin` from the edge. */
export function isInside(a: Arena, x: number, z: number, margin = 0): boolean {
  if (a.round) return Math.hypot(x, z) <= SHORE - margin;
  return Math.abs(x) <= HALF - 1 - margin && Math.abs(z) <= HALF - 1 - margin;
}

/** Whether all of this rectangle is on the map, and not right at its edge. */
const allInside = (a: Arena, x0: number, x1: number, z0: number, z1: number): boolean => (
  isInside(a, x0, z0, 1) && isInside(a, x1, z0, 1) && isInside(a, x0, z1, 1) && isInside(a, x1, z1, 1)
);
/** Whether a box is within `gap` of this rectangle. */
const boxIn = (b: Box, x0: number, x1: number, z0: number, z1: number, gap: number): boolean => x0 < b.x1 + gap && x1 > b.x0 - gap && z0 < b.z1 + gap && z1 > b.z0 - gap;
/** And a tree's trunk. */
function treeIn(t: Tree, x0: number, x1: number, z0: number, z1: number, gap: number): boolean {
  const [dx, dz, reach] = [t.x - clamp(t.x, x0, x1), t.z - clamp(t.z, z0, z1), trunkRadius(t) + gap];
  // Most are too far off one way or the other, which is quicker to tell.
  return Math.abs(dx) < reach && Math.abs(dz) < reach && Math.hypot(dx, dz) < reach;
}

/** Whether someone of this size could stand here. */
export function isFree(a: Arena, x: number, z: number, radius: number): boolean {
  const [x0, x1, z0, z1] = [x - radius, x + radius, z - radius, z + radius];
  if (!allInside(a, x0, x1, z0, z1)) return false;
  for (const b of a.boxes) if (boxIn(b, x0, x1, z0, z1, 0)) return false;
  for (const t of a.trees) if (treeIn(t, x0, x1, z0, z1, 0)) return false;
  return true;
}

/** How wide the squares solid things are sorted into are. */
const SOLID_SQUARE = 8;
/** A map that's being built, with everything solid on it so far sorted into squares, as it's looked through tens of thousands of times. */
class Site {
  readonly a: Arena;
  private readonly boxes = new Nearby<Box>(HALF, SOLID_SQUARE);
  private readonly trees = new Nearby<Tree>(HALF, SOLID_SQUARE);
  constructor(a: Arena) {
    this.a = a;
  }

  addBox(b: Box): void {
    this.a.boxes.push(b);
    this.boxes.add(b, b.x0, b.x1, b.z0, b.z1);
  }

  addTree(t: Tree): void {
    this.a.trees.push(t);
    const r = trunkRadius(t);
    this.trees.add(t, t.x - r, t.x + r, t.z - r, t.z + r);
  }

  /** True if nothing solid is within `gap` of this rectangle, and it's on the map. */
  isClear(x0: number, x1: number, z0: number, z1: number, gap: number): boolean {
    return allInside(this.a, x0, x1, z0, z1)
      && !this.boxes.some(x0 - gap, x1 + gap, z0 - gap, z1 + gap, (b) => boxIn(b, x0, x1, z0, z1, gap))
      && !this.trees.some(x0 - gap, x1 + gap, z0 - gap, z1 + gap, (t) => treeIn(t, x0, x1, z0, z1, gap));
  }

  /** The same as `isFree` for the map as it is so far. */
  isFree(x: number, z: number, radius: number): boolean {
    return this.isClear(x - radius, x + radius, z - radius, z + radius, 0);
  }

  /** Whether a box is less than `gap` from (x, z). */
  boxNear(x: number, z: number, gap: number): boolean {
    return this.boxes.some(x - gap, x + gap, z - gap, z + gap, (b) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)) < gap);
  }

  /** Whether the middle of a tree is. */
  treeNear(x: number, z: number, gap: number): boolean {
    return this.trees.some(x - gap, x + gap, z - gap, z + gap, (t) => Math.hypot(t.x - x, t.z - z) < gap);
  }
}

/** Builds a map. `land` is other hills than its own, for the tests. */
export function buildArena(kind: MapKind, seed: number, ammoBoxes = true, land?: Hill[]): Arena {
  const hills = land ?? buildHills(kind, seed);
  sortHills(hills);
  const a: Arena = {
    kind, seed, round: kind === 'island', boxes: [], trees: [], strips: [], pickups: [], loot: [], pads: [], gnomes: [], bushes: [], trashcans: [], vehicles: [], hills, peak: 0, deepest: 0,
  };
  if (kind === 'neon') a.strip = neonStrip(seeded(seed ^ 0x6c62272e));
  const site = new Site(a);
  a.peak = peakOf(a);
  a.deepest = deepestOf(a);
  /** The lowest and highest ground under a rectangle: its corners and middle. */
  const groundUnder = (x0: number, x1: number, z0: number, z1: number): [number, number] => {
    if (isLevel(hills, (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0 + z1 - z0) / 2)) return [0, 0];
    const heights = [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [(x0 + x1) / 2, (z0 + z1) / 2]].map(([x, z]) => groundAt(a, x!, z!));
    return [Math.min(...heights), Math.max(...heights)];
  };
  /** The same for a building, but all of it and FLOOR_ROUND past its walls. */
  const groundRound = (x0: number, x1: number, z0: number, z1: number): [number, number] => {
    const [left, near, wide, deep] = [x0 - FLOOR_ROUND, z0 - FLOOR_ROUND, x1 - x0 + FLOOR_ROUND * 2, z1 - z0 + FLOOR_ROUND * 2];
    const under = hills.filter((o) => (o.x - clamp(o.x, left, left + wide)) ** 2 + (o.z - clamp(o.z, near, near + deep)) ** 2 < (o.r + 0.01) ** 2);
    if (under.length === 0) return [0, 0];
    // The steepest it could be, if they're all plain hills. Then it can skip ahead to where the ground could next be lower or higher than any so far.
    const steepest = under.reduce((sum, o) => sum + (o.big || o.valley ? Infinity : (o.h / o.r) * PLAIN_STEEP), 0) + 1e-6;
    const [nx, nz] = [Math.ceil(wide / FLOOR_STEP), Math.ceil(deep / FLOOR_STEP)];
    const at = (i: number, k: number) => heightOf(under, left + wide * (i / nx), near + deep * (k / nz));
    const corners = [at(0, 0), at(nx, 0), at(0, nz), at(nx, nz)];
    let [low, high] = [Math.min(...corners), Math.max(...corners)];
    for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) {
      const y = at(i, k);
      low = Math.min(low, y);
      high = Math.max(high, y);
      k += Math.max(0, Math.ceil(Math.min(y - low, high - y) / (steepest * (deep / nz))) - 1);
    }
    return [low, high];
  };
  const random = seeded(seed);
  const between = (min: number, max: number) => min + random() * (max - min);
  const tint = () => Math.floor(random() * 1000);

  /** Adds a box centered on (x, z) if there's room, keeping `gap` from everything else. */
  const box = (x: number, z: number, width: number, depth: number, h: number, look: Look, gap = 0): boolean => {
    // Every box has the same fields in the same order, used or not: they're looked at thousands of times a tick, and that keeps it quick.
    const b: Box = { x0: x - width / 2, x1: x + width / 2, z0: z - depth / 2, z1: z + depth / 2, h, look, tint: tint(), y: 0, foot: undefined, roof: undefined, lean: undefined, run: undefined };
    if (!site.isClear(b.x0, b.x1, b.z0, b.z1, gap)) return false;
    // On a hill, only where it's not too steep.
    const { way, tilt = Math.min(BOX_TILT, h / 2) } = STANDS[look];
    const [low, high] = groundUnder(b.x0, b.x1, b.z0, b.z1);
    if (high - low > tilt) return false;
    b.y = low;
    b.h = low + h;
    if (hills.length > 0) {
      if (way === 'level') {
        const [foot, floor] = groundRound(b.x0, b.x1, b.z0, b.z1);
        if (floor > foot) [b.y, b.foot] = [floor + FLOOR_CLEAR, foot - FOOT_DEEP];
      } else if (way === 'leans') {
        const rest = restAt(a, x, z, width, depth);
        b.y = rest.y;
        if (rest.up !== UPRIGHT) b.lean = leanBox(x, z, rest, width, depth, h);
      } else if (way === 'along') {
        const run = runOn((px, pz) => groundAt(a, px, pz), b, h);
        if (run) [b.y, b.run] = [Math.min(...run.feet), run];
      }
      b.h = (b.run ? Math.max(...b.run.feet) : b.y) + h;
    }
    const roof = roofFor(b);
    if (roof) b.roof = roof;
    site.addBox(b);
    return true;
  };
  const tree = (x: number, z: number, size: number, kind: Tree['kind'], spacing: number): boolean => {
    const r = trunkRadius({ size });
    if (!site.isClear(x - r, x + r, z - r, z + r, 1.2) || site.treeNear(x, z, spacing) || steepAt(a, x, z) > TREE_STEEP) return false;
    site.addTree({ x, z, y: groundAt(a, x, z), size, kind });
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
  const log = (x: number, z: number) => (random() < 0.5 ? box(x, z, 6, 0.9, 0.9, 'log', 2.5) : box(x, z, 0.9, 6, 0.9, 'log', 2.5));
  /** The random numbers for what's put in valleys. */
  const down = seeded(seed ^ 0x748f82ee);

  if (kind === 'city') buildCity(a, random, box, tree, crate);
  else if (kind === 'suburbs') buildSuburbs(a, random, box, tree);
  else if (kind === 'neon') buildNeon(a, HALF, { random, down, box, tree, boxNear: (x, z, gap) => site.boxNear(x, z, gap), ground: (x, z) => groundAt(a, x, z), floorSpot: (hill) => floorSpot(hill.valley!, down) });
  else if (kind === 'forest') {
    // A clearing in the middle and four more further out, so there's somewhere open to fight.
    const turn = random() * Math.PI * 2;
    const clearings = [{ x: 0, z: 0, r: 16 }, ...[0, 1, 2, 3].map((i) => {
      // On level enough ground if there's any that way, so it isn't up the side of a big hill.
      let spot = { x: 0, z: 0, r: 12 };
      for (let tries = 0; tries < 24; tries++) {
        const angle = turn + (i / 4) * Math.PI * 2 + between(-0.3, 0.3);
        const out = between(105, 135);
        spot = { x: Math.round(Math.sin(angle) * out), z: Math.round(Math.cos(angle) * out), r: 12 };
        const [low, high] = groundUnder(spot.x - 10, spot.x + 10, spot.z - 10, spot.z + 10);
        if (high - low < CLEARING_TILT) break;
      }
      return spot;
    })];
    const inClearing = (x: number, z: number) => clearings.some((c) => Math.hypot(x - c.x, z - c.z) < c.r);
    for (const { valley } of hills) {
      if (!valley) continue;
      const some = ([least, most]: readonly [number, number]) => least + Math.floor(down() * (most - least + 1));
      const furnish = (count: number, place: (x: number, z: number) => boolean) => {
        for (let i = 0, placed = 0; i < count * 30 && placed < count; i++) if (place(...floorSpot(valley, down))) placed++;
      };
      furnish(some(VALLEY_ROCKS), rock);
      furnish(some(VALLEY_LOGS), log);
      furnish(some(VALLEY_TREES), (x, z) => tree(x, z, 0.9 + down() * 0.6, down() < 0.7 ? 'pine' : 'round', 5));
    }
      // Up to 16 cabins. Hills leave less room, so it keeps trying a while.
    for (let i = 0, built = 0; i < 80 && built < 16; i++) {
      const { x, z } = anywhere(15);
      if (Math.hypot(x, z) > 25 && box(x, z, 8, 6, 4, 'cabin', 6)) built++;
    }
    scatter(150 - a.boxes.filter((b) => b.look === 'rock').length, 1600, rock);
    scatter(75 - a.boxes.filter((b) => b.look === 'log').length, 1200, log);
    scatter(45, 900, crate);
    scatter(1100 - a.trees.length, 13000, (x, z) => !inClearing(x, z)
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
  // Each valley gets a couple first, so there's a reason to go down there.
  for (const { valley } of hills) {
    if (!valley) continue;
    for (const kinds of VALLEY_PICKUPS) for (let i = 0; i < 300; i++) {
      const [x, z] = floorSpot(valley, down);
      if (!site.isFree(x, z, 1.5) || anyNear(a.pickups, x, z, PICKUP_SPREAD) || steepAt(a, x, z) > PICKUP_STEEP) continue;
      a.pickups.push({ x, z, y: groundAt(a, x, z), kind: kinds[Math.floor(down() * kinds.length)]! });
      break;
    }
  }
  for (let i = 0; i < 16000 && a.pickups.length < PICKUP_COUNT; i++) {
    const { x, z } = anywhere(6);
    if (!site.isFree(x, z, 1.5) || anyNear(a.pickups, x, z, PICKUP_SPREAD)) continue;
    if (steepAt(a, x, z) > PICKUP_STEEP) continue;
    let roll = random() * total;
    const kind = weights.find(([, w]) => (roll -= w) < 0)?.[0] ?? 'health';
    a.pickups.push({ x, z, y: groundAt(a, x, z), kind });
  }

  // Bounce pads come last, so adding them didn't move anything else on the maps. They go in the
  // open, spread out, well away from walls, and never under a tree.
  for (let i = 0; i < 8000 && a.pads.length < PAD_COUNT; i++) {
    const { x, z } = anywhere(20);
    if (!site.isClear(x - 2, x + 2, z - 2, z + 2, PAD_ROOM - 2)) continue;
    if (anyNear(a.pads, x, z, PAD_SPREAD)) continue;
    if (anyNear(a.pickups, x, z, PAD_RADIUS + 2.5)) continue;
    // A pad's ground has to be level enough.
    const [low, high] = groundUnder(x - 2, x + 2, z - 2, z + 2);
    if (high - low > (RISES[kind] ? PAD_TILT_RISE : PAD_TILT)) continue;
    a.pads.push({ x, z, y: groundAt(a, x, z) });
  }

  // Garden gnomes come after that, for the same reason. They aren't solid, so they move nothing.
  if (kind === 'suburbs') placeGnomes(site, random);

  // And the SMGs come after that, then the bubble guns and the disguises, and the ammo boxes last of all, so a map without them is the same otherwise.
  const more = (kind: PickupKind, count: number, random: () => number) => {
    for (let i = 0, placed = 0; i < 8000 && placed < count; i++) {
      const { x, z } = anywhere(6, random);
      if (!site.isFree(x, z, 1.5) || anyNear(a.pickups, x, z, PICKUP_SPREAD)) continue;
      if (anyNear(a.pads, x, z, PAD_RADIUS + 2.5)) continue;
      if (anyNear(a.loot, x, z, LOOT_ROOM + 1.5) || steepAt(a, x, z) > PICKUP_STEEP) continue;
      a.pickups.push({ x, z, y: groundAt(a, x, z), kind });
      placed++;
    }
  };
  more('smg', SMG_COUNT, random);
  // Loot boxes have their own random numbers, so they're in the same places with or without ammo boxes.
  placeLoot(site, seeded(seed ^ 0x3c6ef372));
  // And so do the bubble guns.
  more('bubble', BUBBLE_GUN_COUNT, seeded(seed ^ 0x1f83d9ab));
  // And the disguises, half of each kind.
  const wardrobe = seeded(seed ^ 0x2b7e1516);
  for (const kind of DISGUISES_ON[a.kind]) more(kind, DISGUISE_COUNT / 2, wardrobe);
  if (ammoBoxes) more('ammo', AMMO_COUNT, random);
  // Bushes and trash cans aren't solid either, so they go in the gaps, clear of anything to pick up.
  if (kind === 'forest' || kind === 'suburbs') placeBushes(site, seeded(seed ^ 0x6a09e667));
  if (kind === 'city') placeTrashcans(site, seeded(seed ^ 0x510e527f));
  // And the vehicles last, with their own random numbers too, so they move nothing.
  placeVehicles(site, seeded(seed ^ 0x428a2f98));
  return a;
}

/** Somewhere on a valley's floor. */
function floorSpot({ path }: ValleyShape, random: () => number): [x: number, z: number] {
  const low = Math.min(...path.map((m) => m.y));
  const floor = path.filter((m) => m.y < low * 0.8);
  const { x, z, wide } = floor[Math.floor(random() * floor.length)]!;
  return [x + (random() * 2 - 1) * wide, z + (random() * 2 - 1) * wide];
}

/** The bounce pad someone standing here is on, or -1. */
export function padAt(a: Arena, x: number, z: number, y: number): number {
  return a.pads.findIndex((p) => y <= (p.y ?? 0) + 0.3 && Math.hypot(p.x - x, p.z - z) < PAD_RADIUS);
}

/** Puts loot boxes in the open, spread out over the whole map, on ground that's flat enough to stand on. */
function placeLoot(site: Site, random: () => number) {
  const { a } = site;
  const between = (min: number, max: number) => min + random() * (max - min);
  for (let i = 0; i < 20000 && a.loot.length < LOOT_COUNT; i++) {
    const x = between(-HALF, HALF);
    const z = between(-HALF, HALF);
    // Level ground is patchy with hills about, so there the first four go one to each quarter of the map. Rises are level enough anywhere.
    if (HILLS[a.kind] && a.loot.length < 4 && i < 8000 && (x > 0 ? 1 : 0) + (z > 0 ? 2 : 0) !== a.loot.length) continue;
    if (!isInside(a, x, z, 12) || !site.isClear(x - 1, x + 1, z - 1, z + 1, LOOT_ROOM)) continue;
    if (anyNear(a.loot, x, z, LOOT_SPREAD) || anyNear(a.pickups, x, z, 3) || anyNear(a.pads, x, z, PAD_RADIUS + 4) || anyNear(a.gnomes, x, z, 2)) continue;
    const heights = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([dx, dz]) => groundAt(a, x + dx!, z + dz!));
    if (Math.max(...heights) - Math.min(...heights) > 0.4) continue;
    a.loot.push({ x, z, y: groundAt(a, x, z), yaw: between(0, Math.PI * 2) });
  }
}

/** Whether there's room for a bush or a trash can: nothing solid within `radius`, and clear of pickups, pads, loot boxes and the rest of its kind. */
function hasRoom(site: Site, x: number, z: number, radius: number, others: readonly { x: number; z: number }[], apart: number): boolean {
  const { a } = site;
  const near = (list: readonly { x: number; z: number }[], gap: number) => anyNear(list, x, z, gap);
  return site.isFree(x, z, radius) && steepAt(a, x, z) <= TREE_STEEP && !near(a.pickups, 2) && !near(a.pads, PAD_RADIUS + 2) && !near(a.loot, 2.5) && !near(a.gnomes, 1.4) && !near(others, apart);
}

/** Bushes: all over the Forest, and up against houses in the Suburbs. */
function placeBushes(site: Site, random: () => number) {
  const { a } = site;
  const between = (min: number, max: number) => min + random() * (max - min);
  const add = (x: number, z: number, apart: number) => {
    if (hasRoom(site, x, z, 0.8, a.bushes, apart)) a.bushes.push({ x, z, yaw: between(0, Math.PI * 2) });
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
function placeTrashcans(site: Site, random: () => number) {
  const { a } = site;
  const between = (min: number, max: number) => min + random() * (max - min);
  const blocks = a.strips.filter((s) => s.look === 'sidewalk' || s.look === 'lawn');
  for (let i = 0; i < 4000 && a.trashcans.length < TRASHCAN_COUNT; i++) {
    const s = blocks[Math.floor(random() * blocks.length)]!;
    const [along, edge] = [between(1, 29), random() < 0.5 ? 0.6 : 29.4];
    const [x, z] = random() < 0.5 ? [s.x0 + along, s.z0 + edge] : [s.x0 + edge, s.z0 + along];
    if (hasRoom(site, x, z, 0.45, a.trashcans, 9)) a.trashcans.push({ x, z, yaw: between(0, Math.PI * 2) });
  }
}

/** Vehicles: in the open, spread out over the whole map, facing somewhere they can drive. Cars stand on the roads. */
function placeVehicles(site: Site, random: () => number) {
  const { a } = site;
  const between = (min: number, max: number) => min + random() * (max - min);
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
        // Neon's side streets don't go all the way across.
        const off = long ? x < road.x0 || x > road.x1 : z < road.z0 || z > road.z1;
        yaw = (long ? Math.PI / 2 : 0) + (random() < 0.5 ? Math.PI : 0);
        if (off) continue;
      }
      if (!isInside(a, x, z, 14) || anyNear(a.vehicles, x, z, spread) || !site.isFree(x, z, VEHICLE_ROOM + 1)) continue;
      if (anyNear(a.pickups, x, z, 3.5) || anyNear(a.pads, x, z, PAD_RADIUS + 5) || anyNear(a.loot, x, z, 5)) continue;
      if (anyNear(a.gnomes, x, z, 3) || anyNear(a.bushes, x, z, 3) || anyNear(a.trashcans, x, z, 3)) continue;
      const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
      if (Math.abs(groundAt(a, x + sin * 2, z + cos * 2) - groundAt(a, x - sin * 2, z - cos * 2)) > 0.5) continue;
      if (Math.abs(groundAt(a, x + cos * 2, z - sin * 2) - groundAt(a, x - cos * 2, z + sin * 2)) > VEHICLE_BANK) continue;
      let clear = true;
      for (let far = 1; clear && far <= VEHICLE_AHEAD; far++) clear = isInside(a, x + sin * far, z + cos * far, 3) && site.isFree(x + sin * far, z + cos * far, VEHICLE_ROOM);
      if (!clear) continue;
      a.vehicles.push({ kind, x, z, y: groundAt(a, x, z), yaw });
      break;
    }
  }
}

type Place = (x: number, z: number, width: number, depth: number, h: number, look: Look, gap?: number) => boolean;
type Plant = (x: number, z: number, size: number, kind: Tree['kind'], spacing: number) => boolean;

/** Where the City's streets run, both ways. */
const CITY_STREETS = [-180, -140, -100, -60, -20, 20, 60, 100, 140, 180];
function buildCity(a: Arena, random: () => number, box: Place, tree: Plant, crate: (x: number, z: number) => boolean) {
  const between = (min: number, max: number) => min + random() * (max - min);
  // Ten streets each way, 40 apart, with a block in the very middle.
  const lines = CITY_STREETS;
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
/** And its avenues, along z. */
const AVENUES = [-140, -70, 0, 70, 140];
/** Every street on a map, and where it is across the way it runs. */
const streetsOf = (kind: MapKind): { alongX: boolean; at: number }[] => {
  const [alongX, alongZ] = kind === 'city' ? [CITY_STREETS, CITY_STREETS] : kind === 'suburbs' ? [STREETS, AVENUES] : [[], []];
  return [...alongX.map((at) => ({ alongX: true, at })), ...alongZ.map((at) => ({ alongX: false, at }))];
};
/** The share of Suburbs houses with a garden gnome in the front or back yard. */
const GNOME_SHARE = 0.55;

/** Puts a garden gnome on about half the lawns, in front of a house or out the back, facing the street. */
function placeGnomes(site: Site, random: () => number) {
  const { a } = site;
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
    if (!site.isFree(gx, gz, 0.45) || anyNear(a.gnomes, gx, gz, 2)) continue;
    a.gnomes.push({ x: gx, z: gz, yaw: (facing > 0 ? Math.PI : 0) + between(-0.5, 0.5) });
  }
}

function buildSuburbs(a: Arena, random: () => number, box: Place, tree: Plant) {
  const between = (min: number, max: number) => min + random() * (max - min);
  const ROAD = 9;
  const streets = STREETS;
  const avenues = AVENUES;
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

// --- Bumping into things ---

/** You step up onto a ledge this high by yourself. No leaning top rises more than this in a step (MOST_STEP in physics.ts). */
const LEDGE = 0.3;

/** How high the top of something that's level, or that follows the ground, is at (x, z), or at the nearest place along it. */
const flatTop = (s: Box, x: number, z: number): number => (s.run ? runFoot(s, s.run, x, z) + s.run.tall : s.h);

/**
 * The height of the floor: the top of a box if you're above one, otherwise the ground. With
 * `crowns` (people only), a tree's flat top counts too once you're at or above it.
 */
export function floorAt(a: Arena, x: number, z: number, y: number, crowns = false): number {
  let floor = groundAt(a, x, z);
  for (const s of a.boxes) {
    if (s.lean) {
      if (x < s.lean.x0 || x > s.lean.x1 || z < s.lean.z0 || z > s.lean.z1) continue;
      const top = leanTop(s.lean, x, z);
      if (top > floor && y >= top - LEDGE) floor = top;
      continue;
    }
    if (s.roof) {
      // A slope is walked up and down, so it lifts you a little further than a ledge does.
      const top = roofAt(s.roof, x, z);
      if (top > floor && y >= top - ROOF_STEP) floor = top;
    }
    if (s.h > floor && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) {
      const top = flatTop(s, x, z);
      if (top > floor && y >= top - LEDGE) floor = top;
    }
  }
  if (crowns) {
    for (const t of a.trees) {
      const top = t.y + crownTop(t);
      if (top <= floor || y < top - 0.3) continue;
      const [sx, sz] = t.lean ? [t.x + t.lean[0] * crownTop(t), t.z + t.lean[1] * crownTop(t)] : [t.x, t.z];
      if (Math.hypot(x - sx, z - sz) < crownRadius(t)) floor = top;
    }
  }
  return floor;
}

/** How far up a roof's slope one step can lift you. */
const ROOF_STEP = 0.6;

/** Which way is up for something lying on whatever is under (x, z) at height `y`: the ground, a roof or a leaning top, or the top of something level. */
export function upAt(a: Arena, x: number, z: number, y: number): Up {
  for (const s of a.boxes) {
    if (s.lean && Math.abs(leanTop(s.lean, x, z) - y) < LEDGE) return s.lean.up;
    if (s.roof && Math.abs(roofAt(s.roof, x, z) - y) < LEDGE) {
      const [nx, nz] = s.roof.slopes.reduce((low, c) => (c[2] - c[0] * x - c[1] * z < low[2] - low[0] * x - low[1] * z ? c : low));
      return upOf(-nx, -nz);
    }
    if (s.run && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && Math.abs(flatTop(s, x, z) - y) < LEDGE) {
      const [dx, dz] = s.run.alongX ? [0.3, 0] : [0, 0.3];
      const rise = (flatTop(s, x + dx, z + dz) - flatTop(s, x - dx, z - dz)) / 0.6;
      return s.run.alongX ? upOf(rise, 0) : upOf(0, rise);
    }
  }
  return y - groundAt(a, x, z) < LEDGE ? upOf(...slopeAt(a, x, z)) : UPRIGHT;
}

/**
 * If you were standing on a roof or a leaning top and its surface now drops away under (x, z) by no more than a
 * step, the height to follow it down to. Otherwise `NOWHERE`.
 */
export function roofBelow(a: Arena, x: number, z: number, y: number): number {
  let best = NOWHERE;
  for (const s of a.boxes) {
    if (!s.roof && !s.lean && !s.run) continue;
    const top = s.lean ? leanTop(s.lean, x, z) : s.roof ? roofAt(s.roof, x, z) : x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 ? flatTop(s, x, z) : NOWHERE;
    if (top <= y && top >= y - ROOF_STEP && top > best) best = top;
  }
  return best;
}

/**
 * If you were standing on the ground and it now drops away under (x, z) by no more than
 * SLOPE_STEP, with nothing in between, the height to follow it down to. Otherwise `NOWHERE`. That's
 * walking down a hill.
 */
export function slopeBelow(a: Arena, x: number, z: number, y: number): number {
  if (a.hills.length === 0) return NOWHERE;
  const ground = groundAt(a, x, z);
  if (ground >= y || ground < y - SLOPE_STEP || floorAt(a, x, z, y) > ground) return NOWHERE;
  return ground;
}

/** Anything that gets pushed out of something leaning is taken to be about as tall as a person. */
const BESIDE = 1.8;

/** Moves something out of walls and trees, and back onto the map. Returns true if it got pushed. */
export function pushOut(a: Arena, b: { x: number; y: number; z: number }, radius: number): boolean {
  let pushed = false;
  for (const s of a.boxes) {
    if (s.lean) {
      const l = s.lean;
      if (b.y >= l.top - LEDGE || b.x < l.x0 - radius || b.x > l.x1 + radius || b.z < l.z0 - radius || b.z > l.z1 + radius) continue;
      // Level with its top where it's nearest, you're up on it, or about to be.
      if (b.y >= leanTop(l, b.x, b.z, true) - LEDGE) continue;
      const out = leanOut(l, b.x, b.y, b.z, radius, BESIDE);
      if (!out) continue;
      [b.x, b.z] = out;
      pushed = true;
      continue;
    }
    if (b.y >= s.h - 0.3 || b.x < s.x0 - radius || b.x > s.x1 + radius || b.z < s.z0 - radius || b.z > s.z1 + radius) continue;
    const nearX = clamp(b.x, s.x0, s.x1);
    const nearZ = clamp(b.z, s.z0, s.z1);
    const dx = b.x - nearX;
    const dz = b.z - nearZ;
    const distance = Math.hypot(dx, dz);
    if (distance >= radius || (s.run && b.y >= flatTop(s, nearX, nearZ) - 0.3)) continue;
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

/** How far apart a ray close to the ground checks it on a hilly map, before it narrows down where it went in. */
const GROUND_STEP = 0.75;
/** No ground is steeper than this (rise over run), so a ray well above it can safely skip ahead. */
const GROUND_STEEPEST = 1;
/** The hills under the ray being looked at, and where along it each one starts and ends. Kept, so looking makes no garbage. */
const under: Hill[] = [];
const starts: number[] = [];
const ends: number[] = [];

/**
 * How far a ray goes before it hits the ground, up to `max`. On flat maps that's where it reaches
 * y = 0. With hills, it steps along the parts of the ray that are over a hill and low enough to hit
 * it, taking longer steps the higher above it is, then narrows down where it went in.
 */
function groundHit(a: Arena, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number {
  /** Where it would reach y = 0, which is as low as the ground gets but in a valley. */
  const zero = dy < -1e-6 ? -oy / dy : max;
  const bottom = Math.min(max, zero);
  if (a.hills.length === 0) return bottom;
  // Only the part of the ray below the highest hilltop can hit one.
  let from = 0;
  let to = max;
  if (oy > a.peak) {
    if (dy > -1e-6) return max;
    from = (oy - a.peak) / -dy;
  }
  if (dy < -1e-6) to = Math.min(to, (oy - a.deepest) / -dy);
  else if (dy > 1e-6) to = Math.min(to, (a.peak - oy) / dy);
  if (from >= to) return max;
  // Only hills it passes over matter.
  const flat = dx * dx + dz * dz;
  under.length = starts.length = ends.length = 0;
  for (const hill of a.hills) {
    const [fx, fz] = [ox - hill.x, oz - hill.z];
    const c = fx * fx + fz * fz - hill.r * hill.r;
    let [start, end] = [0, Infinity];
    if (flat > 1e-12) {
      const b = fx * dx + fz * dz;
      const disc = b * b - flat * c;
      if (disc <= 0) continue;
      const root = Math.sqrt(disc);
      [start, end] = [(-b - root) / flat, (-b + root) / flat];
    } else if (c >= 0) continue;
    if (end <= from || start >= to) continue;
    under.push(hill);
    starts.push(start);
    ends.push(end);
  }
  const above = (t: number) => oy + dy * t - heightOf(under, ox + dx * t, oz + dz * t);
  let was = above(from);
  // Starting right in the ground and heading down, it's stopped at once, as on flat ground.
  if (from === 0 && was < 0 && dy < 0) return 0;
  /** The most it can lose on the ground for each unit it goes. */
  const closing = Math.sqrt(flat) * GROUND_STEEPEST - dy;
  for (let t = from; t < to;) {
    let over = false;
    let next = Infinity;
    for (let i = 0; i < under.length && !over; i++) {
      if (ends[i]! <= t) continue;
      if (starts[i]! <= t) over = true;
      else next = Math.min(next, starts[i]!);
    }
    if (!over) {
      // On to the next hill, over ground that's flat.
      if (next >= to || (zero >= t && zero <= next)) return bottom;
      [t, was] = [next, Math.max(0, oy + dy * next)];
      continue;
    }
    // Climbing faster than any slope, it's clear of the ground for good.
    if (was >= 0 && closing <= 0) return max;
    next = Math.min(to, t + Math.max(GROUND_STEP, was / closing));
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
  // Below y = 0 is always under the ground, on a map with no valleys.
  return was >= 0 && a.deepest === 0 ? bottom : max;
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
    const reach = s.lean ?? s.roof ?? s;
    if (reach.x1 < minX || reach.x0 > maxX || reach.z1 < minZ || reach.z0 > maxZ) continue;
    if (s.lean) {
      best = Math.min(best, leanHit(s.lean, ox, oy, oz, dx, dy, dz, best));
      continue;
    }
    if (s.run) {
      best = Math.min(best, runHit(s, s.run, ox, oy, oz, dx, dy, dz, best));
      continue;
    }
    let from = 0;
    let to = best;
    const bottom = s.foot ?? s.y ?? 0;
    for (const [o, d, min, maxV] of [[ox, dx, s.x0, s.x1], [oy, dy, bottom, s.h], [oz, dz, s.z0, s.z1]] as const) {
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
    const inside = ox > s.x0 && ox < s.x1 && oz > s.z0 && oz < s.z1 && oy < s.h && (bottom === 0 || oy > bottom);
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
