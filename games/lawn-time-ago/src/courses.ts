import { Track } from './track.ts';
import type { Spotted } from './track.ts';
import { POND_RADIUS, POND_SIDE } from './tuning.ts';

/** The tracks there are to race on, and what's on each: the spots that can be mowed, the ponds and the pick-ups. */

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

export interface Pond extends Spotted { s: number; side: number; r: number }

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
  /** The ponds: `side` is 1 if it's on the right of the track, and -1 on the left. */
  ponds: readonly Pond[];
  /** Rows of pick-ups across the track, clear of every spot and what it becomes. */
  pickups: readonly (Spotted & { s: number; side: number })[];
}

/** How far to the right of the middle each pick-up in a row is. */
const PICKUP_SIDES = [-8, 0, 8];

function lay(number: number, name: string, track: Track, spots: readonly HistorySpot[], ponds: readonly { s: number; side: 1 | -1 }[], rows: readonly number[]): Course {
  const find = (kind: Kind) => spots.findIndex((p) => p.kind === kind);
  return {
    number, name, track, spots,
    spotAt: spots.map((p) => (p.kind === 'sapling' ? track.cutPoint(track.cut.from + p.s, p.side) : track.pointAt(p.s, p.side))),
    sapling: find('sapling'), nest: find('nest'), weed: find('weed'),
    ponds: ponds.map((pond) => ({ ...track.pointAt(pond.s, pond.side * POND_SIDE), ...pond, r: POND_RADIUS })),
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
  // Mostly right-hand bends. A pond and then the shortcut near the start, a hairpin and a long
  // straight in the middle, and two more hairpins, back to back, near the end.
  lay(0, 'Maple Loop', new Track(
    [
      [0, -114], [83, -116], [144, -98], [163, -35], [159, 44], [152, 130], [106, 162], [62, 124],
      [68, 39], [54, -24], [0, -40], [-32, 9], [-38, 84], [-22, 156], [34, 202], [110, 212],
      [166, 244], [150, 296], [80, 308], [-40, 308], [-146, 306], [-206, 272], [-208, 206], [-160, 166],
      [-108, 132], [-94, 64], [-94, -4], [-106, -52], [-138, -60], [-160, -20], [-172, 44], [-206, 72],
      [-240, 28], [-240, -52], [-212, -104], [-150, -118], [-80, -114],
    ],
    [[158, 44], [154, 68], [140, 90], [112, 100], [86, 90], [74, 66], [70, 40]],
  ), [
    { ...sapling, age: 0, name: 'the sapling', s: 16, side: 2.8 },
    { ...flowers, age: 0, name: 'the daisies', s: 225, side: -5 },
    { ...nest, age: 0, name: 'the dinosaur nest', s: 1385, side: 5 },
    { ...hedge, age: 0, name: 'the fern hedge', s: 685, side: -7 },
    { ...weed, age: 0, name: 'the mystery weed', s: 2235, side: -8 },
    { ...flowers, age: 1, name: 'the roses', s: 800, side: 5 },
    { ...hedge, age: 1, name: 'the castle hedge', s: 1155, side: 7 },
    { ...flowers, age: 1, name: 'the tulips', s: 1720, side: -5 },
    // On the long way round, for whoever doesn't take the shortcut.
    { ...flowers, age: 2, name: 'the bluebonnets', s: 440, side: -5 },
    { ...hedge, age: 2, name: 'the cactus hedge', s: 2110, side: 7 },
    { ...flowers, age: 3, name: 'the petunias', s: 82, side: 5 },
    { ...hedge, age: 3, name: 'the privet hedge', s: 1560, side: 7 },
  ], [{ s: 150, side: -1 }, { s: 1945, side: 1 }], [40, 285, 600, 900, 1060, 1290, 1480, 1830, 2045, 2340]),

  // Shaped like an M standing on a long straight, and driven the other way round: mostly left-hand
  // bends. An S-bend early on, a pond after the dip in the M, the shortcut over halfway round, the
  // weed on the right, and another pond on the way into the last bend.
  lay(1, 'Willow Bend', new Track(
    [
      [-40, 328], [70, 328], [170, 318], [224, 274], [214, 206], [152, 174], [104, 138], [106, 84],
      [168, 58], [222, 18], [226, -54], [172, -106], [106, -120], [52, -100], [14, -52], [-30, -50],
      [-66, -104], [-126, -116], [-166, -64], [-152, -4], [-158, 60], [-150, 122], [-104, 154], [-62, 118],
      [-68, 44], [-32, 4], [20, 10], [42, 62], [42, 134], [6, 196], [-60, 212], [-130, 200],
      [-186, 228], [-192, 292], [-140, 326],
    ],
    [[-153, 40], [-150, 62], [-137, 80], [-112, 88], [-88, 78], [-74, 56], [-68, 34]],
  ), [
    { ...sapling, age: 0, name: 'the acorn sprout', s: 16, side: -2.8 },
    { ...flowers, age: 0, name: 'the buttercups', s: 100, side: 5 },
    { ...hedge, age: 0, name: 'the palm hedge', s: 255, side: -7 },
    { ...nest, age: 0, name: 'the giant nest', s: 715, side: -5 },
    { ...weed, age: 0, name: 'the odd little weed', s: 1845, side: 8 },
    { ...hedge, age: 1, name: 'the holly hedge', s: 1200, side: -7 },
    { ...flowers, age: 1, name: 'the lilies', s: 590, side: -5 },
    { ...hedge, age: 1, name: 'the royal hedge', s: 1680, side: 7 },
    { ...hedge, age: 2, name: 'the prickly pear hedge', s: 1030, side: 7 },
    // On the long way round.
    { ...flowers, age: 2, name: 'the poppies', s: 1480, side: 5 },
    { ...flowers, age: 3, name: 'the marigolds', s: 945, side: -5 },
    { ...hedge, age: 3, name: 'the lilac hedge', s: 2160, side: -7 },
  ], [{ s: 1110, side: 1 }, { s: 2080, side: 1 }], [45, 190, 440, 650, 850, 1070, 1275, 1620, 1910, 2240]),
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
