import { buildArena } from '../src/arena.ts';
import type { Arena, MapKind } from '../src/arena.ts';

const built = new Map<string, Arena>();

/**
 * A map to look at, built once for the whole test file: building one takes up to a quarter of a second. To
 * swap its lists for a test's own, copy it: `{ ...mapOf('city', 5), boxes: [] }`. Setting one on the shared map
 * throws. To change anything in them, get a whole one from `ownMap`. (They aren't frozen too, as that makes the
 * game's own code slower.) Call it inside a test, not at the top of the file, as counting the tests loads every file.
 */
export function mapOf(kind: MapKind, seed: number): Arena {
  const key = `${kind} ${seed}`;
  let arena = built.get(key);
  if (!arena) built.set(key, arena = Object.freeze(buildArena(kind, seed)));
  return arena;
}

/** Makes something the first time a test asks for it, and keeps it for the rest of the file: `const maps = once(() => …)`. */
export function once<T>(make: () => T): () => T {
  let kept: { it: T } | undefined;
  return () => (kept ??= { it: make() }).it;
}

/**
 * Every map and every quality level, but not every map at every level: for a test that draws whole maps, where
 * that would be 15 of them. The maps with big hills are drawn in the most ways, so most of these are theirs.
 */
export const DRAWN = [
  ['city', 'low'], ['city', 'medium'], ['suburbs', 'high'], ['island', 'low'], ['island', 'high'], ['forest', 'medium'], ['neon', 'low'], ['neon', 'high'],
] as const satisfies readonly (readonly [MapKind, 'low' | 'medium' | 'high'])[];

/** A map to change: the same as a new one from `buildArena`, and hundreds of times quicker once a test's used it. */
export const ownMap = (kind: MapKind, seed: number): Arena => structuredClone(mapOf(kind, seed));
