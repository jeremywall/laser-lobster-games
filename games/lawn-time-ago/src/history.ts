import type { Course, Kind } from './courses.ts';
import type { Spotted } from './track.ts';
import { HALF_WIDTH, STRIP_HALF, STRIP_LENGTH, WALL_THICK } from './tuning.ts';

/**
 * The five ages, what each kind of spot becomes, and what a track is like after each choice.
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

/** `text` is for the storm. `tale` finishes "Dave mowed the sapling" or "Nobody mowed the sapling" in the history book at the end. */
interface Outcome { icon: string; text: string; tale: string }

/** What each kind of spot becomes, for the icon over it and the words during the storm. `trouble` is for one that everybody regrets leaving. */
export const KINDS: Record<Kind, { icon: string; trouble?: true; mowed: Outcome; left: Outcome }> = {
  sapling: {
    icon: '🌱',
    mowed: { icon: '✂️', text: 'the shortcut stays open', tale: ' and saved the shortcut' },
    left: { icon: '🌳', text: 'a giant tree blocks the shortcut', tale: ', so a giant tree blocked the shortcut' },
  },
  flowers: {
    icon: '🌼',
    mowed: { icon: '✂️', text: 'it’s plain grass now', tale: ', so there was no boost strip' },
    left: { icon: '⚡', text: 'they’re a boost strip now', tale: ', so everyone got a boost strip' },
  },
  hedge: {
    icon: '🌿',
    mowed: { icon: '✂️', text: 'there’s a gap to drive through', tale: ' and left a gap for everyone' },
    left: { icon: '🧱', text: 'it’s a great big wall now', tale: ', so it grew into a great big wall' },
  },
  nest: {
    icon: '🥚',
    trouble: true,
    mowed: { icon: '✂️', text: 'no dinosaurs on the track', tale: ', so nothing ever hatched' },
    left: { icon: '🦕', text: 'a herd of dinosaurs is on the track!', tale: ', so we got a herd of dinosaurs' },
  },
  weed: {
    icon: '☘️',
    mowed: { icon: '✂️', text: 'that’s the end of it', tale: ' before it got any ideas' },
    left: { icon: '👾', text: 'it’s bigger, and it’s looking at you', tale: ', so now it’s in charge' },
  },
};

/** What wanders out of the nest, one, two, three and four ages later. Each `tale` is everything that's come of it by then. */
export const WANDERERS: readonly Outcome[] = [
  KINDS.nest.left,
  { icon: '🐉', text: 'now there’s a dragon on the track!', tale: ', so we got a herd of dinosaurs and a dragon' },
  { icon: '🐔', text: 'now it’s a chicken farm on wheels!', tale: ', so we got a herd of dinosaurs, a dragon and a chicken farm' },
  { icon: '🐔', text: 'the chickens are back, in space helmets!', tale: ', so we got a herd of dinosaurs, a dragon and chickens in space helmets' },
];
/** The weed, one, two, three and four ages later. */
export const WEEDS: readonly Outcome[] = [
  { ...KINDS.weed.left, tale: ', so it got bigger' },
  { icon: '👾', text: 'it’s as big as a barn, and still growing', tale: ', so it got as big as a barn' },
  { icon: '👾', text: 'it’s bigger than a house, and still growing', tale: ', so it got bigger than a house' },
  { icon: '👑', text: 'it’s in charge now: watch out for its vines!', tale: KINDS.weed.left.tale },
];

/** What came of a spot nobody mowed, by this age: only the nest and the weed go on changing. */
export function becameOf(kind: Kind, from: number, age: number): Outcome {
  const later = kind === 'nest' ? WANDERERS : kind === 'weed' ? WEEDS : [];
  return later[age - from - 1] ?? KINDS[kind].left;
}

/** A rectangle on the ground: `long` is half its length along `yaw`, and `wide` half its width. */
export interface Slab extends Spotted { long: number; wide: number; spot: number }

/** The track as it is in one age, for one history. */
export interface Ground {
  course: Course;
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

export const noHistory = (course: Course): (string | null)[] => course.spots.map(() => null);

const made = new Map<string, Ground>();

/** Works out the track in this age from what was mowed in the ages before it. */
export function groundFor(course: Course, age: number, history: History): Ground {
  const past = course.spots.map((spot, i) => (spot.age >= age ? '-' : history[i] ? 'x' : 'o')).join('');
  const key = `${course.number}${age}${past}`;
  let ground = made.get(key);
  if (ground) return ground;
  ground = { course, age, open: true, walls: [], strips: [], nest: 0, weed: 0, key };
  course.spots.forEach((spot, i) => {
    if (past[i] !== 'o') return;
    const old = age - spot.age;
    if (spot.kind === 'sapling') ground!.open = false;
    else if (spot.kind === 'nest' || spot.kind === 'weed') ground![spot.kind] = old;
    else if (spot.kind === 'hedge') ground!.walls.push({ ...course.spotAt[i]!, long: WALL_THICK, wide: spot.wide, spot: i });
    else ground!.strips.push({ ...course.spotAt[i]!, long: STRIP_LENGTH, wide: STRIP_HALF[Math.min(old, STRIP_HALF.length) - 1]!, spot: i });
  });
  made.set(key, ground);
  return ground;
}

/** The spots that can be mowed right now. */
export function youngSpots(course: Course, age: number, history: History): number[] {
  const young: number[] = [];
  course.spots.forEach((spot, i) => { if (spot.age === age && !history[i]) young.push(i); });
  return young;
}

/** What a spot is in this age, as an icon, or null if there's nothing there. */
export function iconFor(course: Course, i: number, age: number, history: History): string | null {
  const spot = course.spots[i]!;
  if (history[i] || spot.age > age) return null;
  if (spot.age === age) return KINDS[spot.kind].icon;
  return becameOf(spot.kind, spot.age, age).icon;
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
export const fromSpot = (course: Course, i: number, x: number, z: number): number => fromSlab({ ...course.spotAt[i]!, long: course.spots[i]!.long, wide: course.spots[i]!.wide }, x, z);

export const inPond = ({ ponds }: Course, x: number, z: number, margin = 0): boolean => ponds.some((pond) => Math.hypot(x - pond.x, z - pond.z) < pond.r - margin);

/** One line of "what changed", for the storm at the end of an age. `spot` is null for all the old boost strips at once. `trouble` lines stand out. */
export interface Change { spot: number | null; icon: string; by: string | null; text: string; trouble: boolean }

/** What this age's spots will be in the next, and what's become of the older ones that are still growing. Old trouble comes first, or nobody would know where it's from. */
export function changes(course: Course, age: number, history: History): Change[] {
  const list: Change[] = [];
  const trouble: Change[] = [];
  const older: Change[] = [];
  let wider = false;
  course.spots.forEach((spot, i) => {
    const kind = KINDS[spot.kind];
    const old = age - spot.age;
    if (old === 0) {
      const by = history[i] ?? null;
      const { icon, text } = by ? kind.mowed : kind.left;
      list.push({ spot: i, by, icon, text, trouble: !by && !!kind.trouble });
    } else if (old > 0 && !history[i]) {
      if (spot.kind === 'flowers') wider ||= old < STRIP_HALF.length;
      if (spot.kind === 'nest' || spot.kind === 'weed') {
        const { icon, text } = becameOf(spot.kind, spot.age, age + 1);
        (kind.trouble ? trouble : older).push({ spot: i, by: null, icon, text, trouble: !!kind.trouble });
      }
    }
  });
  if (wider) older.push({ spot: null, by: null, icon: '⚡', text: 'the old boost strips got wider', trouble: false });
  return [...trouble, ...list, ...older];
}

/** The side of the track with the most room at `s`: the middle, unless a wall, the vines or a pond is near. */
export function clearLane(ground: Ground, s: number, ahead = 45): number {
  const { spots, track, ponds, weed } = ground.course;
  let nearest = Infinity;
  let lane: number | null = null;
  for (const wall of ground.walls) {
    const spot = spots[wall.spot]!;
    const away = track.gap(s, spot.s);
    if (away < -4 || away > ahead || away > nearest) continue;
    nearest = away;
    // The gap beside a wall, from its inner end to the far edge.
    lane = spot.side < 0 ? (spot.side + spot.wide + HALF_WIDTH) / 2 : (spot.side - spot.wide - HALF_WIDTH) / 2;
  }
  if (lane !== null) return lane;
  // The weed's vines come in from its side.
  const vines = ground.weed < 4 ? Infinity : track.gap(s, spots[weed]!.s);
  if (vines > -12 && vines < ahead) return -Math.sign(spots[weed]!.side) * 7;
  const pond = ponds.find((p) => track.gap(s, p.s) > -12 && track.gap(s, p.s) < ahead);
  return pond ? -pond.side * 5 : 0;
}

/** Somewhere safe to put someone back on the track: at `s`, or a little behind it, never in front. */
export function safeSpot(ground: Ground, history: History, s: number): Spotted & { s: number } {
  const { course } = ground;
  for (let back = 0; back <= 40; back += 4) {
    for (const side of [clearLane(ground, s - back, 0), 0, 6, -6]) {
      const at = course.track.pointAt(s - back, side);
      const clear = !inPond(course, at.x, at.z, -3)
        && ground.walls.every((w) => fromSlab(w, at.x, at.z) > 8)
        && youngSpots(course, ground.age, history).every((i) => fromSpot(course, i, at.x, at.z) > 4);
      if (clear) return { s: s - back, ...at };
    }
  }
  return { s, ...course.track.pointAt(s, 0) };
}
