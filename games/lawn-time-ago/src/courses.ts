import { Track } from './track.ts';
import type { Spotted } from './track.ts';
import { POND_RADIUS, POND_SIDE } from './tuning.ts';

/** The tracks there are to race on, and what's on each: the spots that can be mowed, the pond and the pick-ups. */

export type Kind = 'sapling' | 'flowers' | 'hedge' | 'nest' | 'weed';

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

export interface Course {
  /** Its place in COURSES, which is what's sent to browsers. */
  number: number;
  name: string;
  track: Track;
  /** Every spot. The state lists who mowed each, in this order. */
  spots: readonly HistorySpot[];
  /** Where each spot is on the map. */
  spotAt: readonly Spotted[];
  /** Which of the spots are the one sapling, the nest and the weed. */
  sapling: number;
  nest: number;
  weed: number;
  /** The pond: `side` is 1 if it's on the right of the track, and -1 on the left. */
  pond: Spotted & { s: number; side: number; r: number };
  /** Rows of pick-ups across the track, clear of every spot and what it becomes. */
  pickups: readonly (Spotted & { s: number; side: number })[];
}

/** How far to the right of the middle each pick-up in a row is. */
const PICKUP_SIDES = [-8, 0, 8];

function lay(number: number, name: string, track: Track, spots: readonly HistorySpot[], pond: { s: number; side: 1 | -1 }, rows: readonly number[]): Course {
  const find = (kind: Kind) => spots.findIndex((p) => p.kind === kind);
  return {
    number, name, track, spots,
    spotAt: spots.map((p) => (p.kind === 'sapling' ? track.cutPoint(track.cut.from + p.s, p.side) : track.pointAt(p.s, p.side))),
    sapling: find('sapling'), nest: find('nest'), weed: find('weed'),
    pond: { ...track.pointAt(pond.s, pond.side * POND_SIDE), ...pond, r: POND_RADIUS },
    pickups: rows.flatMap((s) => PICKUP_SIDES.map((side) => ({ s, side, ...track.pointAt(s, side) }))),
  };
}

// How big each kind of spot is.
const sapling = { kind: 'sapling', long: 0.9, wide: 0.9 } as const;
const flowers = { kind: 'flowers', long: 4, wide: 3 } as const;
const nest = { kind: 'nest', long: 1.3, wide: 1.3 } as const;
const weed = { kind: 'weed', long: 0.9, wide: 0.9 } as const;
// On the inside of a bend, out past the edge so there's no way round behind it.
const hedge = { kind: 'hedge', long: 1.1, wide: 8.5 } as const;

export const COURSES: readonly Course[] = [
  // Mostly right-hand bends, with the pond and then the shortcut near the start.
  lay(0, 'Maple Loop', new Track(
    [
      [0, -114], [83, -116], [144, -98], [163, -35], [159, 44], [150, 122], [105, 147], [65, 114],
      [68, 39], [54, -24], [0, -40], [-32, 9], [-42, 83], [-96, 107], [-140, 61], [-112, -9],
      [-150, -70], [-96, -112],
    ],
    [[158, 44], [154, 68], [140, 90], [112, 100], [86, 90], [74, 66], [70, 40]],
  ), [
    { ...sapling, age: 0, name: 'the sapling', s: 16, side: 2.8 },
    { ...flowers, age: 0, name: 'the daisies', s: 225, side: -5 },
    { ...nest, age: 0, name: 'the dinosaur nest', s: 545, side: 5 },
    { ...hedge, age: 0, name: 'the fern hedge', s: 652, side: -7 },
    { ...weed, age: 0, name: 'the mystery weed', s: 965, side: -8 },
    { ...flowers, age: 1, name: 'the roses', s: 748, side: 5 },
    { ...hedge, age: 1, name: 'the castle hedge', s: 890, side: 7 },
    { ...flowers, age: 1, name: 'the tulips', s: 1140, side: -5 },
    // On the long way round, for whoever doesn't take the shortcut.
    { ...flowers, age: 2, name: 'the bluebonnets', s: 450, side: -5 },
    { ...hedge, age: 2, name: 'the cactus hedge', s: 1070, side: 7 },
    { ...flowers, age: 3, name: 'the petunias', s: 82, side: 5 },
    { ...hedge, age: 3, name: 'the privet hedge', s: 820, side: 7 },
  ], { s: 150, side: -1 }, [45, 285, 595, 930, 1105]),

  // Shaped like an M and driven the other way round: mostly left-hand bends, with the pond in the
  // dip, the shortcut over halfway round, and the weed on the right.
  lay(1, 'Willow Bend', new Track(
    [
      [150, 30], [152, -40], [122, -100], [60, -108], [16, -66], [-28, -62], [-66, -104], [-126, -112],
      [-160, -62], [-150, -4], [-156, 60], [-146, 112], [-104, 134], [-66, 106], [-68, 44], [-32, 4],
      [20, 14], [40, 62], [66, 116], [124, 122], [152, 84],
    ],
    [[-153, 40], [-150, 62], [-137, 80], [-112, 88], [-88, 78], [-74, 56], [-68, 34]],
  ), [
    { ...sapling, age: 0, name: 'the acorn sprout', s: 16, side: -2.8 },
    { ...flowers, age: 0, name: 'the buttercups', s: 75, side: 5 },
    { ...hedge, age: 0, name: 'the palm hedge', s: 140, side: -7 },
    { ...nest, age: 0, name: 'the giant nest', s: 540, side: -5 },
    { ...weed, age: 0, name: 'the odd little weed', s: 970, side: 8 },
    { ...hedge, age: 1, name: 'the holly hedge', s: 425, side: -7 },
    { ...flowers, age: 1, name: 'the lilies', s: 810, side: -5 },
    { ...hedge, age: 1, name: 'the royal hedge', s: 880, side: 7 },
    { ...hedge, age: 2, name: 'the prickly pear hedge', s: 290, side: 7 },
    // On the long way round.
    { ...flowers, age: 2, name: 'the poppies', s: 700, side: 5 },
    { ...flowers, age: 3, name: 'the marigolds', s: 215, side: -5 },
    { ...hedge, age: 3, name: 'the lilac hedge', s: 1060, side: -7 },
  ], { s: 355, side: 1 }, [35, 250, 485, 845, 1110]),
];

/**
 * Which track each race of a game is on, picked at random. With more than one race, they're never
 * all on the same one. `only` is the test option that forces one.
 */
export function pickCourses(races: number, random: () => number = Math.random, only: number | null = null): number[] {
  const roll = (n: number) => Math.min(n - 1, Math.floor(random() * n));
  const picks = Array.from({ length: races }, () => only ?? roll(COURSES.length));
  if (only === null && races > 1 && picks.every((n) => n === picks[0])) {
    // Move one of them, any one, to another track.
    const others = COURSES.map((c) => c.number).filter((n) => n !== picks[0]);
    picks[roll(races)] = others[roll(others.length)]!;
  }
  return picks;
}
