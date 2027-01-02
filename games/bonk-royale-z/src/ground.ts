/**
 * The one rule for everything that touches the ground, on every map: how each kind of thing stands on it. Whatever's
 * put on the ground goes through here, so a new map, or hills where there were none, need nothing more.
 *
 * To add a kind of thing, name it in `GroundItem` and say in `STANDS` how it stands. What's solid is then stood by
 * `box` in arena.ts, and the rest by `standAt` there (or `standOn` in drape.ts for a model). test/ground.test.ts
 * goes through every kind on every map, and fails for one that isn't here.
 */
import type { Look, Strip } from './arena.ts';

/**
 * - `leans` with the slope, its whole foot on the ground: small things. See lean.ts.
 * - stands `level`, on a foundation that goes down into the ground all the way round: buildings, and a fountain, as its water's level.
 * - goes `along` the ground, following it from one end to the other, with its posts upright: long, thin things.
 * - lies `draped` over the ground as it's drawn, everywhere just clear of it: marks, circles and glows.
 * - stands `upright` with its foot down to the lowest ground round it: trees and poles.
 */
export type Way = 'leans' | 'level' | 'along' | 'draped' | 'upright';

/** Every kind of thing that touches the ground. People, animals and creatures walk on it instead, as it's drawn (`bumpUnder` in client.ts). */
export type GroundItem =
  | Look | Strip['look']
  | 'paint' | 'edge' | 'tree' | 'bush' | 'trashcan' | 'gnome' | 'grass' | 'pickup' | 'loot' | 'pad' | 'vehicle'
  | 'mushroom' | 'chest' | 'marker' | 'glow' | 'scorch' | 'stump' | 'rubble' | 'egg';

export interface Stand {
  way: Way;
  /** How wide and deep its foot is, for what's always the same size, and whether it's round. */
  foot?: readonly [wide: number, deep: number];
  round?: boolean;
  /** How far into the ground it goes anyway. */
  roots?: number;
  /** For what's solid, how much higher one side of its ground can be than the other. If it doesn't say, it's `BOX_TILT` in arena.ts, or half its height. */
  tilt?: number;
}

export const STANDS: Record<GroundItem, Stand> = {
  // What's solid (`Box`), whose foot is as big as it is.
  building: { way: 'level', tilt: 2.5 },
  house: { way: 'level', tilt: 1.5 },
  shed: { way: 'level' },
  hut: { way: 'level' },
  cabin: { way: 'level' },
  tower: { way: 'level' },
  fountain: { way: 'level', tilt: 0.8 },
  crate: { way: 'leans' },
  rock: { way: 'leans' },
  log: { way: 'leans' },
  car: { way: 'leans' },
  bench: { way: 'leans' },
  cube: { way: 'leans' },
  wall: { way: 'leans' },
  pyramid: { way: 'level', tilt: 0.4 },
  fence: { way: 'along', tilt: 3 },
  hedge: { way: 'along', tilt: 1.2 },
  // What lies on the ground. Roads and lawns are the ground, a hair higher (`RAISE` in arena.ts), and paint is on the road.
  road: { way: 'draped' },
  sidewalk: { way: 'draped' },
  lawn: { way: 'draped' },
  sand: { way: 'draped' },
  path: { way: 'draped' },
  paint: { way: 'draped' },
  // The low wall round a square map.
  edge: { way: 'along' },
  // A tree's foot is its trunk's, and every blade of grass has its own spot.
  tree: { way: 'upright' },
  grass: { way: 'upright' },
  // A bush's leaves go a bit into the ground already.
  bush: { way: 'leans', foot: [1, 1], round: true, roots: 0.1 },
  trashcan: { way: 'leans', foot: [0.64, 0.64], round: true },
  gnome: { way: 'leans', foot: [0.56, 0.56], round: true },
  // The ring under something to pick up, which itself floats.
  pickup: { way: 'leans', foot: [1.5, 1.5], round: true },
  loot: { way: 'leans', foot: [1.4, 1.06] },
  pad: { way: 'leans', foot: [4.1, 4.1], round: true },
  // On its own wheels (`Rig` in bodywork.ts).
  vehicle: { way: 'leans' },
  // As wide as its stem (mushrooms.ts).
  mushroom: { way: 'leans', round: true },
  // It never stops turning a little from side to side, so its foot is as wide as it is from corner to corner.
  chest: { way: 'leans', foot: [1.9, 1.9], round: true },
  // Where a cannonball, a tentacle or an egg will hit, and the fireflies' light.
  marker: { way: 'draped' },
  glow: { way: 'draped' },
  // The burnt mark a rocket leaves (scorch.ts).
  scorch: { way: 'draped' },
  // What's left of a tree rockets have brought down (rubble.ts), in just the spot the tree was.
  stump: { way: 'upright' },
  // Bits of a badly damaged building, round its foot (cracks.ts).
  rubble: { way: 'leans', foot: [0.5, 0.35] },
  // Round underneath, and never still.
  egg: { way: 'upright' },
};
