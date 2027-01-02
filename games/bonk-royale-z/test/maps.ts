import { buildArena } from '../src/arena.ts';
import type { Arena, MapKind } from '../src/arena.ts';

const built = new Map<string, Arena>();

/** Makes everything in it throw if it's changed. Lists of numbers can't be frozen, and nothing writes to them. */
function freeze<T>(thing: T): T {
  if (typeof thing !== 'object' || thing === null || ArrayBuffer.isView(thing) || Object.isFrozen(thing)) return thing;
  Object.freeze(thing);
  for (const part of thing instanceof Map || thing instanceof Set ? thing.values() : Object.values(thing)) freeze(part);
  return thing;
}

/**
 * A map to look at, built once for the whole test file: building one takes up to a quarter of a second. It's
 * frozen, so a test that changes its map throws and needs its own from `buildArena`. Call it inside a test,
 * not at the top of the file, as counting the tests loads every file.
 */
export function mapOf(kind: MapKind, seed: number): Arena {
  const key = `${kind} ${seed}`;
  let arena = built.get(key);
  if (!arena) built.set(key, arena = freeze(buildArena(kind, seed)));
  return arena;
}

/** Makes something the first time a test asks for it, and keeps it for the rest of the file: `const maps = once(() => …)`. */
export function once<T>(make: () => T): () => T {
  let kept: { it: T } | undefined;
  return () => (kept ??= { it: make() }).it;
}
