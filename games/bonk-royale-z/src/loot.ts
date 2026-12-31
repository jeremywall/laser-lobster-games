/**
 * Loot boxes: a few glowing crates at random open places on every map (see buildArena in
 * arena.ts). Stand next to one and hold Use for a moment (see use.ts), and it bursts open and
 * throws out a few random things. Each opens once a game. The server opens them, in match.ts.
 */
import type { Arena } from './arena.ts';
import type { PickupKind } from './shared.ts';
import type { Usable } from './use.ts';

// Change these to tune loot boxes. How many there are is LOOT_COUNT in arena.ts.
/** How long you hold Use to open one, in seconds. */
export const LOOT_OPEN_SECONDS = 1;
/** How close to its middle you must stand. */
export const LOOT_OPEN_REACH = 2.4;
/** How many things pop out. */
export const LOOT_THINGS = 3;
/** With limited ammo one of them is always a big ammo box, which gives each gun this many times what an ordinary one does. */
export const LOOT_AMMO = 2;
/** What else can pop out, and how likely each is next to the others. No two things from one box are the same. */
export const LOOT_WEIGHTS: readonly (readonly [PickupKind, number])[] = [
  ['smg', 2], ['shotgun', 3], ['sniper', 2], ['rpg', 2], ['bubble', 2], ['health', 3], ['shield', 3], ['armor', 3],
];
/** They're thrown out sideways this fast, and up this fast, from this high. */
export const LOOT_TOSS = 3.2;
export const LOOT_POP = 6;
export const LOOT_FROM = 0.8;
/** Nobody can grab them for this long, so everyone sees what popped out. */
export const LOOT_WAIT = 0.6;

/** What pops out of a box. */
export function lootInside(limited: boolean, random: () => number): PickupKind[] {
  const things: PickupKind[] = limited ? ['bigammo'] : [];
  while (things.length < LOOT_THINGS) {
    const left = LOOT_WEIGHTS.filter(([kind]) => !things.includes(kind));
    let roll = random() * left.reduce((sum, [, weight]) => sum + weight, 0);
    things.push((left.find(([, weight]) => (roll -= weight) < 0) ?? left.at(-1)!)[0]);
  }
  return things;
}

/** The boxes nobody has opened yet, as things to use. */
export function lootToUse(arena: Pick<Arena, 'loot'>, opened: { includes(id: number): boolean }): Usable[] {
  return arena.loot.flatMap((box, id) => (opened.includes(id) ? []
    : [{ kind: 'loot' as const, id, x: box.x, y: box.y, z: box.z, reach: LOOT_OPEN_REACH, seconds: LOOT_OPEN_SECONDS }]));
}
