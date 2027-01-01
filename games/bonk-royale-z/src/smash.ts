/**
 * What rockets destroy: trees, and the smaller things on the map.
 *
 * The server works out what a blast breaks (`blastThings`) and sends what's gone as short ids (`packIds`), never a new map.
 * `ruin` takes those out of an arena, on the server and in every browser, so from then on nothing there bumps into them, hides
 * behind them, stands on them or sees them. It's all plain math, so the tests can run it. rubble.ts draws things breaking.
 */
import { canSee, crownTop, trunkRadius } from './arena.ts';
import type { Arena, Box, Look, Tree, Wreck } from './arena.ts';
import { BUSH, TRASHCAN } from './disguise.ts';
import { runFoot, withinOf } from './lean.ts';

// Change these to tune it.
/** How many rockets each kind of solid thing takes. Whatever isn't here never breaks: rocks, fountains, parked cars, the lighthouse, and every building, house, hut and cabin. */
export const ROCKETS: Partial<Record<Look, number>> = { crate: 1, fence: 1, hedge: 1, bench: 1, shed: 1, log: 1 };
/** A tree this big or bigger takes two: the first leaves it scorched and leaning. Trees come from 0.9 to 1.5. */
export const BIG_TREE = 1.2;
/** How far a tree leans after its first, in units across for each unit up. */
export const TREE_LEAN = 0.13;
/** How big a lawn gnome is to a blast. */
const GNOME = { radius: 0.35, height: 0.95 };

/** Everything on a map that a rocket could ever be asked about, in one long list: its number in it is its id. */
export type ThingKind = 'box' | 'tree' | 'bush' | 'trashcan' | 'gnome';
export interface Thing { id: number; kind: ThingKind; /** Its place among its own kind. */ index: number }

/** The boxes and trees the map was built with, whatever's happened to them since. */
export const builtOf = (a: Arena): { boxes: Box[]; trees: Tree[] } => a.wreck ?? a;

/** Where each kind's ids start, in order, and how many there are in all. */
function startsOf(a: Arena): { starts: [ThingKind, number][]; total: number } {
  const { boxes, trees } = builtOf(a);
  let total = 0;
  const starts = ([['box', boxes.length], ['tree', trees.length], ['bush', a.bushes.length], ['trashcan', a.trashcans.length], ['gnome', a.gnomes.length]] as const)
    .map(([kind, count]): [ThingKind, number] => {
      total += count;
      return [kind, total - count];
    });
  return { starts, total };
}
export const thingCount = (a: Arena): number => startsOf(a).total;
export const idOf = (a: Arena, kind: ThingKind, index: number): number => startsOf(a).starts.find(([k]) => k === kind)![1] + index;
export function thingOf(a: Arena, id: number): Thing {
  const [kind, start] = startsOf(a).starts.findLast(([, from]) => id >= from)!;
  return { id, kind, index: id - start };
}

/** The middle of something, seen from above, whether it's still there or not. */
export function middleOf(a: Arena, id: number): { x: number; z: number } {
  const { kind, index } = thingOf(a, id);
  const { boxes, trees } = builtOf(a);
  if (kind !== 'box') return { tree: trees, bush: a.bushes, trashcan: a.trashcans, gnome: a.gnomes }[kind][index]!;
  const b = boxes[index]!;
  return { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 };
}

/** How many rockets something takes, or 0 if it never breaks. */
export function rocketsFor(a: Arena, { kind, index }: Thing): number {
  const { boxes, trees } = builtOf(a);
  if (kind === 'box') return ROCKETS[boxes[index]!.look] ?? 0;
  return kind === 'tree' && trees[index]!.size >= BIG_TREE ? 2 : 1;
}

export const isGone = (a: Arena, id: number): boolean => a.wreck?.gone.has(id) ?? false;
/** Whether the lawn gnome that stood at this one of the map's spots has been blown up. */
export const isGnomeGone = (a: Arena, index: number): boolean => !!a.wreck && isGone(a, idOf(a, 'gnome', index));

/** A tree that's had one of its two rockets: its id, and which way it leans, in 64ths of the way round. */
export type Singed = readonly [id: number, way: number];
const WAYS = 64;
/** Which way that is, as a yaw. */
export const yawOf = (way: number): number => (way / WAYS) * Math.PI * 2;
const wayOf = (yaw: number): number => ((Math.round((yaw / (Math.PI * 2)) * WAYS) % WAYS) + WAYS) % WAYS;

/**
 * Leaves an arena with just these things gone and these trees leaning. `boxes` and `trees` are then only what's still standing, so
 * everything that asks about the map goes by that. It starts from the map as it was built each time, so it doesn't matter what it was before.
 */
export function ruin(a: Arena, gone: readonly number[], singed: readonly Singed[]): void {
  const { boxes, trees } = builtOf(a);
  const from = boxes.length;
  const wreck: Wreck = { boxes, trees, gone: new Set(gone), leans: new Map(singed.map(([id, way]) => [id - from, [Math.sin(yawOf(way)) * TREE_LEAN, Math.cos(yawOf(way)) * TREE_LEAN] as const])) };
  a.wreck = wreck;
  a.boxes = boxes.filter((_, i) => !wreck.gone.has(i));
  a.trees = trees.flatMap((t, i) => (wreck.gone.has(from + i) ? [] : [leaningTree(t, wreck.leans.get(i))]));
}
const leaningTree = (t: Tree, lean: Tree['lean']): Tree => (lean ? { ...t, lean } : t);
/** One of the map's trees as it stands now: leaning, if it's had a rocket. */
export const treeNow = (a: Arena, index: number): Tree | undefined => {
  const tree = builtOf(a).trees[index];
  return tree && leaningTree(tree, a.wreck?.leans.get(index));
};

// --- What a blast breaks ---

type Spot = [number, number, number];
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
/** Spots on something are at least this far up it, or the ground round its foot would be in the way. */
const UP = 0.25;

/** The nearest spot on a box to (x, y, z), and its middle. */
function spotsOnBox(b: Box, x: number, y: number, z: number): Spot[] {
  if (b.lean) {
    const l = b.lean;
    const on = (u: number, v: number, w: number): Spot => [0, 1, 2].map((k) => [l.x, l.y, l.z][k]! + l.ax[k]! * u + l.up[k]! * v + l.az[k]! * w) as Spot;
    const [u, v, w] = withinOf(l, [l.ax, l.up, l.az], x, y, z);
    return [on(clamp(u, -l.wide, l.wide), clamp(v, Math.min(UP, l.tall / 2), l.tall), clamp(w, -l.deep, l.deep)), on(0, l.tall / 2, 0)];
  }
  const at = (px: number, py: number | null, pz: number): Spot => {
    const foot = b.run ? runFoot(b, b.run, px, pz) : b.y ?? 0;
    const top = b.run ? foot + b.run.tall : b.h;
    return [px, py === null ? (foot + top) / 2 : clamp(py, Math.min(foot + UP, (foot + top) / 2), top), pz];
  };
  return [at(clamp(x, b.x0, b.x1), y, clamp(z, b.z0, b.z1)), at((b.x0 + b.x1) / 2, null, (b.z0 + b.z1) / 2)];
}
/** The same for something round, standing upright. */
function spotsOnRound(at: { x: number; z: number }, foot: number, radius: number, tall: number, x: number, y: number, z: number): Spot[] {
  const away = Math.hypot(x - at.x, z - at.z);
  const out = away > radius ? radius / away : 1;
  return [[at.x + (x - at.x) * out, clamp(y, foot + UP, foot + tall), at.z + (z - at.z) * out], [at.x, foot + tall / 2, at.z]];
}
const near = (s: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number, reach: number) => x > s.x0 - reach && x < s.x1 + reach && z > s.z0 - reach && z < s.z1 + reach;

/** What one blast does: what it destroys, and which trees it leaves leaning. */
export interface Broken { gone: number[]; singed: Singed[] }

/**
 * What a rocket going off at (x, y, z) breaks: everything within `reach` of it, unless something solid's in the way, just as for people.
 * `from` is where the blast is looked at from, a little back from the wall it hit. `heightAt` is how high the ground is.
 */
export function blastThings(a: Arena, { x, y, z }: { x: number; y: number; z: number }, from: Spot, reach: number, heightAt: (x: number, z: number) => number): Broken {
  const { boxes, trees } = builtOf(a);
  const broken: Broken = { gone: [], singed: [] };
  // Only what's close can be broken, or be in the way.
  const wide = reach + 2;
  const close: Arena = {
    ...a, boxes: a.boxes.filter((b) => near(b.lean ?? b.roof ?? b, x, z, wide)), trees: a.trees.filter((t) => Math.abs(t.x - x) < wide && Math.abs(t.z - z) < wide),
  };
  /** Whether the blast gets to any of these spots, with `it` itself not counted as in the way. */
  const gets = (spots: Spot[], it?: Box | Tree): boolean => {
    const rest = { ...close, boxes: close.boxes.filter((b) => b !== it), trees: close.trees.filter((t) => t !== it) };
    return spots.some(([px, py, pz]) => Math.hypot(px - x, py - y, pz - z) <= reach && canSee(rest, ...from, px, py, pz));
  };
  const { starts } = startsOf(a);
  const start = (kind: ThingKind) => starts.find(([k]) => k === kind)![1];
  boxes.forEach((b, i) => {
    if (!ROCKETS[b.look] || !near(b.lean ?? b, x, z, reach) || isGone(a, i)) return;
    if (gets(spotsOnBox(b, x, y, z), b)) broken.gone.push(i);
  });
  trees.forEach((t, i) => {
    const id = start('tree') + i;
    if (Math.abs(t.x - x) > reach + 1 || Math.abs(t.z - z) > reach + 1 || isGone(a, id)) return;
    const standing = close.trees.find((o) => o.x === t.x && o.z === t.z);
    if (!gets(spotsOnRound(t, t.y, trunkRadius(t), crownTop(t), x, y, z), standing)) return;
    if (t.size < BIG_TREE || a.wreck?.leans.has(i)) return void broken.gone.push(id);
    // Away from the blast.
    broken.singed.push([id, wayOf(Math.hypot(t.x - x, t.z - z) > 0.01 ? Math.atan2(t.x - x, t.z - z) : 0)]);
  });
  for (const [kind, list, { radius, height }] of [['bush', a.bushes, BUSH], ['trashcan', a.trashcans, TRASHCAN], ['gnome', a.gnomes, GNOME]] as const) {
    list.forEach((o, i) => {
      if (Math.abs(o.x - x) > reach + 1 || Math.abs(o.z - z) > reach + 1 || isGone(a, start(kind) + i)) return;
      if (gets(spotsOnRound(o, heightAt(o.x, o.z), radius, height, x, y, z))) broken.gone.push(start(kind) + i);
    });
  }
  return broken;
}

// --- Sending it ---

const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const VALUES = new Map([...CHARS].map((c, i) => [c, i]));
/** A number under 4096 as two letters, and one of the letters of a text back as a number under 64. */
export const two = (n: number) => CHARS[n >> 6]! + CHARS[n & 63]!;
export const one = (n: number): string => CHARS[n]!;
export const valueAt = (text: string, i: number) => VALUES.get(text[i]!) ?? 0;

/**
 * A set of ids as a short text. A few are two letters each. Once there are more, it's a yes or no for every id there is, six to a
 * letter after a dot: so however much is destroyed, it's never more than about 270 letters.
 */
export function packIds(ids: readonly number[]): string {
  const list = ids.map(two).join('');
  const bits: number[] = [];
  for (const id of ids) {
    const at = Math.floor(id / 6);
    while (bits.length <= at) bits.push(0);
    bits[at] = bits[at]! | (1 << (id % 6));
  }
  return bits.length + 1 < list.length ? `.${bits.map((n) => CHARS[n]).join('')}` : list;
}
export function unpackIds(text: string): number[] {
  if (text[0] !== '.') return Array.from({ length: text.length >> 1 }, (_, i) => valueAt(text, i * 2) * 64 + valueAt(text, i * 2 + 1));
  return [...text.slice(1)].flatMap((_, i) => [0, 1, 2, 3, 4, 5].filter((k) => valueAt(text, i + 1) & (1 << k)).map((k) => i * 6 + k));
}
/** Leaning trees as text: three letters each, the id and then the way. */
export const packSinged = (singed: readonly Singed[]): string => singed.map(([id, way]) => two(id) + CHARS[way]!).join('');
export const unpackSinged = (text: string): Singed[] => (
  Array.from({ length: Math.floor(text.length / 3) }, (_, i) => [valueAt(text, i * 3) * 64 + valueAt(text, i * 3 + 1), valueAt(text, i * 3 + 2)] as const)
);
