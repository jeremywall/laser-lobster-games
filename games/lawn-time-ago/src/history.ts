import { center, CUT, cutPoint, gap, pointAt } from './track.ts';
import {
  HALF_WIDTH, POND_RADIUS, POND_SIDE, STRIP_HALF, STRIP_LENGTH, WALL_THICK,
} from './tuning.ts';

/**
 * The three ages, the spots that can be mowed, and what the track is like after each choice.
 *
 * A spot can only be changed in the age it appears in. From the next age on it's whatever it
 * became, and that never changes back. Everyone shares one history.
 */

export const AGES = [
  { name: 'Dinosaurs', when: 'the age of dinosaurs', icon: '🦕' },
  { name: 'Castles', when: 'the age of castles', icon: '🏰' },
  { name: 'Today', when: 'today', icon: '🏡' },
] as const;
export const LAST_AGE = AGES.length - 1;

export type Kind = 'sapling' | 'flowers' | 'hedge';

/** What each kind of spot becomes, for the icon over it and the words during the storm. */
export const KINDS: Record<Kind, { icon: string; mowed: { icon: string; text: string }; left: { icon: string; text: string } }> = {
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
};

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
  // On the inside of the bend, out past the edge so there's no way round behind it.
  { kind: 'hedge', age: 0, name: 'the fern hedge', s: 652, side: -7, long: 1.1, wide: 8.5 },
  { kind: 'flowers', age: 1, name: 'the roses', s: 748, side: 5, long: 4, wide: 3 },
  { kind: 'hedge', age: 1, name: 'the castle hedge', s: 890, side: 7, long: 1.1, wide: 8.5 },
  { kind: 'flowers', age: 1, name: 'the tulips', s: 1140, side: -5, long: 4, wide: 3 },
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
  ground = { age, open: true, walls: [], strips: [], key };
  SPOTS.forEach((spot, i) => {
    if (past[i] !== 'o') return;
    if (spot.kind === 'sapling') ground!.open = false;
    else if (spot.kind === 'hedge') ground!.walls.push({ ...SPOT_AT[i]!, long: WALL_THICK, wide: spot.wide, spot: i });
    else {
      const wide = STRIP_HALF[Math.min(age - spot.age, STRIP_HALF.length) - 1]!;
      ground!.strips.push({ ...SPOT_AT[i]!, long: STRIP_LENGTH, wide, spot: i });
    }
  });
  made.set(key, ground);
  return ground;
}

/** The spots that can be mowed right now. */
export const youngSpots = (age: number, history: History): number[] => SPOTS.flatMap((spot, i) => (spot.age === age && !history[i] ? [i] : []));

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

/** One line of "what changed", for the storm at the end of an age. */
export interface Change { spot: number; icon: string; by: string | null; text: string }

/** What this age's spots will be in the next, and older boost strips that got wider. */
export function changes(age: number, history: History): Change[] {
  const list: Change[] = [];
  SPOTS.forEach((spot, i) => {
    const kind = KINDS[spot.kind];
    if (spot.age === age) {
      const by = history[i] ?? null;
      list.push({ spot: i, by, ...(by ? kind.mowed : kind.left) });
    } else if (spot.age < age && spot.kind === 'flowers' && !history[i]) {
      list.push({ spot: i, by: null, icon: '⚡', text: 'the boost strip got wider' });
    }
  });
  return list;
}

/** The side of the track with the most room at `s`: the middle, unless a wall or the pond is near. */
export function clearLane(ground: Ground, s: number, ahead = 45): number {
  for (const wall of ground.walls) {
    const spot = SPOTS[wall.spot]!;
    const away = gap(s, spot.s);
    if (away < -4 || away > ahead) continue;
    // The gap beside a wall, from its inner end to the far edge.
    return spot.side < 0 ? (spot.side + spot.wide + HALF_WIDTH) / 2 : (spot.side - spot.wide - HALF_WIDTH) / 2;
  }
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
