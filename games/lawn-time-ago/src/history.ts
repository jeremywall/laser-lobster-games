import { center, CUT, cutPoint, gap, pointAt } from './track.ts';
import {
  HALF_WIDTH, POND_RADIUS, POND_SIDE, STRIP_HALF, STRIP_LENGTH, WALL_THICK,
} from './tuning.ts';

/**
 * The five ages, the spots that can be mowed, and what the track is like after each choice.
 *
 * A spot can only be changed in the age it appears in. From the next age on it's whatever it
 * became, and that never changes back. Everyone shares one history.
 */

export const AGES = [
  { name: 'Dinosaurs', when: 'the age of dinosaurs', icon: '🦕' },
  { name: 'Castles', when: 'the age of castles', icon: '🏰' },
  { name: 'Wild West', when: 'the Wild West', icon: '🤠' },
  { name: 'Today', when: 'today', icon: '🏡' },
  { name: 'Far Future', when: 'the far future', icon: '🚀' },
] as const;
export const LAST_AGE = AGES.length - 1;

export type Kind = 'sapling' | 'flowers' | 'hedge' | 'nest' | 'weed';

interface Outcome { icon: string; text: string }

/** What each kind of spot becomes, for the icon over it and the words during the storm. */
export const KINDS: Record<Kind, { icon: string; mowed: Outcome; left: Outcome }> = {
  sapling: {
    icon: '🌱',
    mowed: { icon: '✂️', text: 'the shortcut stays open' },
    left: { icon: '🌳', text: 'a giant tree blocks the shortcut' },
  },
  flowers: {
    icon: '🌼',
    mowed: { icon: '✂️', text: 'it’s plain grass now' },
    left: { icon: '⚡', text: 'they’re a boost strip now' },
  },
  hedge: {
    icon: '🌿',
    mowed: { icon: '✂️', text: 'there’s a gap to drive through' },
    left: { icon: '🧱', text: 'it’s a great big wall now' },
  },
  nest: {
    icon: '🥚',
    mowed: { icon: '✂️', text: 'nothing will wander out of it' },
    left: { icon: '🦕', text: 'there’s a herd crossing the track' },
  },
  weed: {
    icon: '☘️',
    mowed: { icon: '✂️', text: 'that’s the end of it' },
    left: { icon: '👾', text: 'it’s bigger, and it’s looking at you' },
  },
};

/** What wanders out of the nest, one, two, three and four ages later. */
export const WANDERERS: readonly (Outcome & { name: string })[] = [
  { name: 'the herd', ...KINDS.nest.left },
  { name: 'the dragon', icon: '🐉', text: 'the herd hatched a dragon' },
  { name: 'the chicken farm', icon: '🐔', text: 'the dragon’s great-grandchildren run a chicken farm' },
  { name: 'the chicken farm', icon: '🐔', text: 'the chicken farm has space helmets now' },
];
/** The weed, one, two, three and four ages later. */
export const WEEDS: readonly Outcome[] = [
  KINDS.weed.left,
  { icon: '👾', text: 'it’s as big as a barn' },
  { icon: '👾', text: 'it’s bigger than a house' },
  { icon: '👑', text: 'it’s in charge now: watch out for its vines' },
];

export interface HistorySpot {
  kind: Kind;
  /** The age it appears in, and the only one it can be mowed in. */
  age: number;
  /** As in "Dave mowed the sapling". */
  name: string;
  /** How far round the track it is. A sapling is that far into the shortcut instead. */
  s: number;
  /** The middle of it, this far to the right of the middle of the track (or of the shortcut). */
  side: number;
  /** Half its size along the track, and across it. */
  long: number;
  wide: number;
}

/** Every spot. The state lists who mowed each, in this order. */
export const SPOTS: readonly HistorySpot[] = [
  { kind: 'sapling', age: 0, name: 'the sapling', s: 16, side: 2.8, long: 0.9, wide: 0.9 },
  { kind: 'flowers', age: 0, name: 'the daisies', s: 225, side: -5, long: 4, wide: 3 },
  { kind: 'nest', age: 0, name: 'the dinosaur nest', s: 545, side: 5, long: 1.3, wide: 1.3 },
  // On the inside of the bend, out past the edge so there's no way round behind it.
  { kind: 'hedge', age: 0, name: 'the fern hedge', s: 652, side: -7, long: 1.1, wide: 8.5 },
  { kind: 'weed', age: 0, name: 'the mystery weed', s: 965, side: -8, long: 0.9, wide: 0.9 },
  { kind: 'flowers', age: 1, name: 'the roses', s: 748, side: 5, long: 4, wide: 3 },
  { kind: 'hedge', age: 1, name: 'the castle hedge', s: 890, side: 7, long: 1.1, wide: 8.5 },
  { kind: 'flowers', age: 1, name: 'the tulips', s: 1140, side: -5, long: 4, wide: 3 },
  // On the long way round, for whoever doesn't take the shortcut.
  { kind: 'flowers', age: 2, name: 'the bluebonnets', s: 450, side: -5, long: 4, wide: 3 },
  { kind: 'hedge', age: 2, name: 'the cactus hedge', s: 1070, side: 7, long: 1.1, wide: 8.5 },
  { kind: 'flowers', age: 3, name: 'the petunias', s: 82, side: 5, long: 4, wide: 3 },
  { kind: 'hedge', age: 3, name: 'the privet hedge', s: 820, side: 7, long: 1.1, wide: 8.5 },
];

export interface Spotted { x: number; z: number; yaw: number }

/** Where each spot is. */
export const SPOT_AT: readonly Spotted[] = SPOTS.map((p) => (p.kind === 'sapling' ? cutPoint(CUT.from + p.s, p.side) : pointAt(p.s, p.side)));

/** A rectangle on the ground: `long` is half its length along `yaw`, and `wide` half its width. */
export interface Slab extends Spotted { long: number; wide: number; spot: number }

export const POND = { ...pointAt(150, -POND_SIDE), s: 150, r: POND_RADIUS };

/** The track as it is in one age, for one history. */
export interface Ground {
  age: number;
  /** Whether the shortcut can be driven through. */
  open: boolean;
  walls: Slab[];
  strips: Slab[];
  /** How many ages ago the nest was left alone, or 0 if nothing came of it. See wild.ts for what it does. */
  nest: number;
  /** The same for the mystery weed. */
  weed: number;
  /** Different for every different track. */
  key: string;
}

/** Who mowed each spot, by their id, or null. */
export type History = readonly (string | null)[];

export const noHistory = (): (string | null)[] => SPOTS.map(() => null);

const made = new Map<string, Ground>();

/** Works out the track in this age from what was mowed in the ages before it. */
export function groundFor(age: number, history: History): Ground {
  const past = SPOTS.map((spot, i) => (spot.age >= age ? '-' : history[i] ? 'x' : 'o')).join('');
  const key = `${age}${past}`;
  let ground = made.get(key);
  if (ground) return ground;
  ground = { age, open: true, walls: [], strips: [], nest: 0, weed: 0, key };
  SPOTS.forEach((spot, i) => {
    if (past[i] !== 'o') return;
    const old = age - spot.age;
    if (spot.kind === 'sapling') ground!.open = false;
    else if (spot.kind === 'nest' || spot.kind === 'weed') ground![spot.kind] = old;
    else if (spot.kind === 'hedge') ground!.walls.push({ ...SPOT_AT[i]!, long: WALL_THICK, wide: spot.wide, spot: i });
    else ground!.strips.push({ ...SPOT_AT[i]!, long: STRIP_LENGTH, wide: STRIP_HALF[Math.min(old, STRIP_HALF.length) - 1]!, spot: i });
  });
  made.set(key, ground);
  return ground;
}

/** The spots that can be mowed right now. */
export const youngSpots = (age: number, history: History): number[] => SPOTS.flatMap((spot, i) => (spot.age === age && !history[i] ? [i] : []));

/** What a spot is in this age, as an icon, or null if there's nothing there. */
export function iconFor(i: number, age: number, history: History): string | null {
  const spot = SPOTS[i]!;
  if (history[i] || spot.age > age) return null;
  if (spot.age === age) return KINDS[spot.kind].icon;
  const old = age - spot.age - 1;
  return (spot.kind === 'nest' ? WANDERERS[old]! : spot.kind === 'weed' ? WEEDS[old]! : KINDS[spot.kind].left).icon;
}

/** Turns a place on the map into how far along and across a slab it is, from its middle. */
export function onSlab(slab: Spotted, x: number, z: number): { along: number; across: number } {
  const dx = x - slab.x;
  const dz = z - slab.z;
  const fx = Math.sin(slab.yaw);
  const fz = Math.cos(slab.yaw);
  return { along: dx * fx + dz * fz, across: dx * -fz + dz * fx };
}

/** How far a point is from a slab: 0 inside it. */
export function fromSlab(slab: Slab | (Spotted & { long: number; wide: number }), x: number, z: number): number {
  const { along, across } = onSlab(slab, x, z);
  return Math.hypot(Math.max(0, Math.abs(along) - slab.long), Math.max(0, Math.abs(across) - slab.wide));
}

/** How far a point is from a spot, 0 when on it. */
export const fromSpot = (i: number, x: number, z: number): number => fromSlab({ ...SPOT_AT[i]!, long: SPOTS[i]!.long, wide: SPOTS[i]!.wide }, x, z);

export const inPond = (x: number, z: number, margin = 0): boolean => Math.hypot(x - POND.x, z - POND.z) < POND.r - margin;

/** One line of "what changed", for the storm at the end of an age. `spot` is null for all the old boost strips at once. */
export interface Change { spot: number | null; icon: string; by: string | null; text: string }

/** What this age's spots will be in the next, and what's become of the older ones that are still growing. */
export function changes(age: number, history: History): Change[] {
  const list: Change[] = [];
  const older: Change[] = [];
  let wider = false;
  SPOTS.forEach((spot, i) => {
    const kind = KINDS[spot.kind];
    const old = age - spot.age;
    if (old === 0) {
      const by = history[i] ?? null;
      list.push({ spot: i, by, ...(by ? kind.mowed : kind.left) });
    } else if (old > 0 && !history[i]) {
      if (spot.kind === 'flowers') wider ||= old < STRIP_HALF.length;
      if (spot.kind === 'nest') older.push({ spot: i, by: null, icon: WANDERERS[old]!.icon, text: WANDERERS[old]!.text });
      if (spot.kind === 'weed') older.push({ spot: i, by: null, ...WEEDS[old]! });
    }
  });
  if (wider) older.push({ spot: null, by: null, icon: '⚡', text: 'the old boost strips got wider' });
  return [...list, ...older];
}

/** The side of the track with the most room at `s`: the middle, unless a wall, the vines or the pond is near. */
export function clearLane(ground: Ground, s: number, ahead = 45): number {
  let nearest = Infinity;
  let lane: number | null = null;
  for (const wall of ground.walls) {
    const spot = SPOTS[wall.spot]!;
    const away = gap(s, spot.s);
    if (away < -4 || away > ahead || away > nearest) continue;
    nearest = away;
    // The gap beside a wall, from its inner end to the far edge.
    lane = spot.side < 0 ? (spot.side + spot.wide + HALF_WIDTH) / 2 : (spot.side - spot.wide - HALF_WIDTH) / 2;
  }
  if (lane !== null) return lane;
  // The weed's vines come in from the left.
  const weed = ground.weed < 4 ? Infinity : gap(s, SPOTS.find((p) => p.kind === 'weed')!.s);
  if (weed > -12 && weed < ahead) return 7;
  const pond = gap(s, POND.s);
  return pond > -12 && pond < ahead ? 5 : 0;
}

/** Somewhere safe to put someone back on the track: at `s`, or a little behind it, never in front. */
export function safeSpot(ground: Ground, history: History, s: number): { s: number; x: number; z: number; yaw: number } {
  for (let back = 0; back <= 40; back += 4) {
    for (const side of [clearLane(ground, s - back, 0), 0, 6, -6]) {
      const at = pointAt(s - back, side);
      const clear = !inPond(at.x, at.z, -3)
        && ground.walls.every((w) => fromSlab(w, at.x, at.z) > 8)
        && youngSpots(ground.age, history).every((i) => fromSpot(i, at.x, at.z) > 4);
      if (clear) return { s: s - back, ...at };
    }
  }
  return { s, ...center(s) };
}
