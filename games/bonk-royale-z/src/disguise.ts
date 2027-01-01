import { groundAt, restAt, trunkFoot, trunkHeight, trunkRadius, upAt } from './arena.ts';
import type { Arena } from './arena.ts';
import { UPRIGHT } from './lean.ts';
import type { Footing, Up } from './lean.ts';

/**
 * Disguises: a pickup that turns you into something from the map, that looks just like the real
 * ones there. You carry one at a time, and keep it. Stand still and press T (d-pad ↓, or the Hide
 * button on a touch screen), and to everyone else you're just another bush. Moving, jumping,
 * shooting, swinging, using something or getting hit ends it, and it's ready again DISGUISE_AGAIN
 * later.
 *
 * `Match` runs it on the server. What it sends about someone hiding doesn't say who or where they
 * are: they vanish from the list of players, and the thing they turned into is one more thing to
 * draw, with no name on it (see `props` in shared.ts). world.ts draws it with the same shapes and
 * colors as the real ones.
 */

export type DisguiseKind = 'bush' | 'tree' | 'gnome' | 'crate' | 'trashcan' | 'palm';
/** A kind's place in here is how states name it, so add new ones at the end. */
export const DISGUISES: DisguiseKind[] = ['bush', 'tree', 'gnome', 'crate', 'trashcan', 'palm'];
export const isDisguise = (kind: string): kind is DisguiseKind => (DISGUISES as string[]).includes(kind);

// Change these to tune disguises. Which there are on each map, and how many, are DISGUISES_ON and DISGUISE_COUNT in arena.ts.
/** After a disguise ends, how long until you can use it again, in seconds. */
export const DISGUISE_AGAIN = 3;
/** Bots, aliens and the like only notice someone in disguise from this close (or if a bot saw them change). */
export const DISGUISE_NOTICE = 6;
/** How far you have to be nudged before it ends, in units: enough that standing on a slope doesn't. */
export const DISGUISE_NUDGE = 0.05;
/** The puff as someone turns into something, or back, is heard this far away. */
export const DISGUISE_EARSHOT = 20;
/** How big a tree you turn into. Real ones come in all sizes (see buildArena). */
export const TREE_SIZE = 1.2;
export const PALM_SIZE = 1.1;
/** How big a crate is, each way, as on the maps. */
export const CRATE_SIZE = 1.5;
/** How big these are to a shot: the size they're drawn. */
export const BUSH = { radius: 0.85, height: 1.15 };
export const TRASHCAN = { radius: 0.42, height: 1.15 };
const GNOME = { radius: 0.35, height: 0.95 };

/** Something someone has turned into, standing on the map. `id` doesn't say who it is. `up` is which way is up for it, if it leans (see lean.ts). */
export interface Prop { id: number; kind: DisguiseKind; x: number; y: number; z: number; yaw: number; up?: Up }

/**
 * What it's called, an icon for it, and where your camera sits while you're one: how far up it looks
 * from, and how far back and up from there. Up over the top of a tree, so the others round it aren't in the way.
 */
export const DISGUISE_LOOKS: Record<DisguiseKind, { icon: string; name: string; a: string; look: number; back: number; up: number }> = {
  bush: { icon: '🌿', name: 'Bush', a: 'a bush', look: 0.8, back: 4.6, up: 1.5 },
  tree: { icon: '🌲', name: 'Tree', a: 'a tree', look: 6, back: 8.5, up: 4.5 },
  gnome: { icon: '🧙', name: 'Gnome', a: 'a garden gnome', look: 0.7, back: 3.6, up: 1.2 },
  crate: { icon: '📦', name: 'Crate', a: 'a crate', look: 0.9, back: 4.8, up: 1.7 },
  trashcan: { icon: '🗑️', name: 'Trash can', a: 'a trash can', look: 0.8, back: 4.2, up: 1.4 },
  palm: { icon: '🌴', name: 'Palm', a: 'a palm tree', look: 4.2, back: 9, up: 3.6 },
};

/** One bit of a prop that shots can hit: a cylinder, or a square block this far from its middle to each side. */
export interface Bit { up: number; height: number; radius: number; square?: boolean }

const PINE = { kind: 'pine', size: TREE_SIZE } as const;
const PALM = { kind: 'palm', size: PALM_SIZE } as const;
const scaled = (size: number, bits: Bit[]): Bit[] => bits.map((b) => ({ up: b.up * size, height: b.height * size, radius: b.radius * size }));
const BITS: Record<DisguiseKind, Bit[]> = {
  bush: [{ up: 0, ...BUSH }],
  // The trunk, as solid as a real one's, then its four tiers of needles, each narrower than the one below.
  tree: [
    { up: 0, height: trunkHeight(PINE), radius: trunkRadius(PINE) },
    ...scaled(TREE_SIZE, [
      { up: 1.8, height: 1.4, radius: 2 }, { up: 3.2, height: 1.4, radius: 1.6 }, { up: 4.6, height: 1.4, radius: 1.15 }, { up: 6, height: 1.6, radius: 0.55 },
    ]),
  ],
  gnome: [{ up: 0, ...GNOME }],
  crate: [{ up: 0, height: CRATE_SIZE, radius: CRATE_SIZE / 2, square: true }],
  trashcan: [{ up: 0, ...TRASHCAN }],
  palm: [{ up: 0, height: trunkHeight(PALM), radius: trunkRadius(PALM) }, ...scaled(PALM_SIZE, [{ up: 5.2, height: 1.1, radius: 2.2 }])],
};
/** Everything a shot can hit of something, so it matches what's drawn. */
export const bitsOf = (kind: DisguiseKind): readonly Bit[] => BITS[kind];

/** How wide the foot of each thing that leans with a slope is. Trees stay upright, and gnomes only stand on flat lawns. */
const FOOT: Partial<Record<DisguiseKind, readonly [wide: number, footing: Footing]>> = {
  // A bush's leaves go a bit into the ground already.
  bush: [1, { round: true, roots: 0.1 }], crate: [CRATE_SIZE, {}], trashcan: [0.64, { round: true }],
};

/** Which way a real tree standing here is turned. */
export const treeTurn = (x: number, z: number) => (x * 13 + z * 7) % Math.PI;

/**
 * Someone standing here as this. It stands as the real ones do: on a slope crates, bushes and trash cans
 * lean to lie along it, and a tree goes down to the lowest ground under it, so nothing floats. Crates are square
 * to the map, and trees turned as trees there are. Anything else is turned the way they were facing.
 */
export function propFor(arena: Arena, id: number, kind: DisguiseKind, at: { x: number; y: number; z: number; yaw: number }): Prop {
  const { x, z } = at;
  const foot = FOOT[kind];
  const yaw = kind === 'crate' ? 0 : kind === 'tree' || kind === 'palm' ? treeTurn(x, z) : at.yaw;
  const stands = { id, kind, x, y: at.y, z, yaw };
  // Up on a roof or a rock, it stands on that.
  const ground = groundAt(arena, x, z);
  if (at.y - ground >= 0.1) return foot ? leaning(stands, upAt(arena, x, z, at.y)) : stands;
  if (!foot) return { ...stands, y: kind === 'gnome' ? ground : trunkFoot(arena, x, z, trunkRadius(kind === 'tree' ? PINE : PALM)) };
  const { y, up } = restAt(arena, x, z, foot[0], foot[0], foot[1]);
  return leaning({ ...stands, y }, up);
}
const leaning = (prop: Prop, up: Up): Prop => (up === UPRIGHT ? prop : { ...prop, up });

/** Something someone turned into, as states send it: [id, index into DISGUISES, x, y, z, yaw], and if it leans, the x and z of its way up. */
export type PropView = [id: number, kind: number, x: number, y: number, z: number, yaw: number, upX?: number, upZ?: number];
export const propOf = ([id, kind, x, y, z, yaw, a, c]: PropView): Prop => (
  leaning({ id, kind: DISGUISES[kind] ?? 'bush', x, y, z, yaw }, a === undefined || c === undefined ? UPRIGHT : [a, Math.sqrt(1 - a * a - c * c), c])
);

// Bots.
/** Wandering about with nothing better to do, the chance a bot stops and hides each time it picks somewhere new to go... */
export const BOT_HIDE_CHANCE = 0.3;
/** ...and the chance each time it thinks (four times a second) when it's badly hurt, with nobody in sight. */
export const BOT_HIDE_HURT = 0.12;
/** How long it hides for, in seconds, and how close someone has to come before it jumps out at them. */
export const BOT_HIDE_SECONDS: [number, number] = [8, 20];
export const BOT_POUNCE = 9;
/** A bot sees someone change if they're within this much either side of the way it's facing, in radians (or it was already after them). */
export const BOT_SAW = 1.2;
