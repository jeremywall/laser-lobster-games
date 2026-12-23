import { FRIES, HOT_DOG, ICE_CREAM, PIZZA, SODA, WATERMELON } from './snacks.ts';
import type { SnackKind } from './snacks.ts';

/**
 * The beach: where everything and everybody is. The sea is toward +z, with the pier's far end running along it, and the
 * promenade is at the back. Both sides build it for themselves from this, so none of it is sent.
 */

/** Where gulls can fly: this far either side of the middle, and from the promenade to the open sea. */
export const HALF_X = 66;
export const BACK_Z = -47;
export const FRONT_Z = 64;
/** The sand ends and the sea begins here. */
export const SHORE_Z = 14;

export interface Box { x: number; z: number; halfX: number; halfZ: number; low: number; high: number }

/** The pier: out from the sand, and then a long deck along the sea with the nests on it. */
export const PIER: readonly Box[] = [
  { x: 0, z: 23, halfX: 3, halfZ: 17, low: 2.1, high: 2.6 },
  { x: 0, z: 43.5, halfX: 41, halfZ: 3.5, low: 2.1, high: 2.6 },
];
/** The snack stand, which is solid all the way down. Its counter faces the sea. */
export const STAND: Box = { x: -14, z: -42, halfX: 5, halfZ: 2.6, low: 0, high: 5 };

export interface Umbrella { x: number; z: number }
/** Gulls go over or under the canopy. */
export const CANOPY = { radius: 2.6, low: 3.3, high: 4.4 } as const;

export type Age = 'tot' | 'kid' | 'teen' | 'grown' | 'old';
/** `squirt` is the kid with the water gun, and `guard` is granny. */
export type Stance = 'stand' | 'walk' | 'lie' | 'sit' | 'dig' | 'swim' | 'serve' | 'squirt' | 'guard';
/** How big each age is, next to a grown-up. */
export const SIZES: Readonly<Record<Age, number>> = { tot: 0.52, kid: 0.7, teen: 0.88, grown: 1, old: 0.94 };

export interface Person {
  x: number;
  z: number;
  /** Which way they face: 0 is out to sea. */
  yaw: number;
  age: Age;
  stance: Stance;
  /** Walkers stroll here and back. */
  to?: { x: number; z: number };
}

export interface Spot {
  /** Whose it is: an index into PEOPLE. */
  owner: number;
  /** In their hand, wherever they are (see `handAt`), instead of at x, y, z. */
  held: boolean;
  x: number;
  y: number;
  z: number;
  /** What might turn up here. One that's in the list twice turns up twice as often. */
  kinds: readonly SnackKind[];
}

export interface Towel { x: number; z: number; yaw: number }
export interface Table { x: number; z: number; yaw: number }

/** A place next to something that's been turned: `side` to its left, and `ahead` in front of it. */
const beside = (at: { x: number; z: number; yaw: number }, side: number, ahead: number) => ({
  x: at.x + side * Math.cos(at.yaw) + ahead * Math.sin(at.yaw),
  z: at.z - side * Math.sin(at.yaw) + ahead * Math.cos(at.yaw),
});

export const PEOPLE: Person[] = [];
export const SPOTS: Spot[] = [];
export const UMBRELLAS: Umbrella[] = [];

/** Towels, in two rows: x, z, turn, whose it is, and whether they lie or sit. */
export const TOWELS: readonly Towel[] = ([
  [-53, 2, 0.1, 'grown', 'lie'], [-35, 4, -0.2, 'teen', 'sit'], [-16, 1, 0.15, 'old', 'lie'], [17, 3, -0.1, 'grown', 'sit'], [34, 1, 0.2, 'teen', 'lie'], [53, 3, -0.15, 'grown', 'lie'],
  [-46, -13, 0.2, 'old', 'sit'], [-26, -11, -0.1, 'grown', 'lie'], [8, -13, 0.1, 'kid', 'sit'], [27, -14, -0.2, 'grown', 'lie'], [48, -12, 0.1, 'teen', 'sit'],
] as const).map(([x, z, yaw, age, stance]) => {
  const towel = { x, z, yaw };
  const near = z > -8;
  PEOPLE.push({ ...beside(towel, -0.2, stance === 'lie' ? 0 : -0.7), yaw, age, stance });
  UMBRELLAS.push(beside(towel, -3.1, -1.9));
  SPOTS.push({ owner: PEOPLE.length - 1, held: false, ...beside(towel, 1.5, 1.2), y: 0.35, kinds: near ? [FRIES, FRIES, SODA, HOT_DOG, ICE_CREAM] : [FRIES, HOT_DOG, SODA, WATERMELON] });
  return towel;
});

/** The best picnic, which granny guards: an index into TABLES. It always has the biggest things there are. */
export const BEST_TABLE = 2;
/** Picnic tables, at the back, where the big things are. */
export const TABLES: readonly Table[] = ([
  [-52, -30, 0.1], [-32, -32, -0.1], [8, -31, 0.05], [28, -33, -0.1], [51, -30, 0.12],
] as const).map(([x, z, yaw], i) => {
  const table = { x, z, yaw };
  const sat = PEOPLE.length;
  PEOPLE.push({ ...beside(table, -1.1, -1.55), yaw, age: 'grown', stance: 'sit' }, { ...beside(table, 1.1, 1.55), yaw: yaw + Math.PI, age: (['kid', 'old', 'teen', 'kid', 'old'] as const)[i]!, stance: 'sit' });
  SPOTS.push(
    { owner: sat, held: false, ...beside(table, -1.2, 0.1), y: 1.5, kinds: i === BEST_TABLE ? [PIZZA] : [PIZZA, PIZZA, HOT_DOG, SODA] },
    { owner: sat + 1, held: false, ...beside(table, 1.2, -0.1), y: 1.5, kinds: i === BEST_TABLE ? [WATERMELON] : [WATERMELON, WATERMELON, HOT_DOG, FRIES] },
  );
  return table;
});

const HANDFULS: readonly SnackKind[] = [FRIES, ICE_CREAM, ICE_CREAM, HOT_DOG, SODA];
function someone(person: Person, snack = true): void {
  PEOPLE.push(person);
  if (snack) SPOTS.push({ owner: PEOPLE.length - 1, held: true, x: 0, y: 0, z: 0, kinds: HANDFULS });
}
// Standing about.
someone({ x: -43, z: -4, yaw: 0.6, age: 'grown', stance: 'stand' });
someone({ x: -7, z: -8, yaw: -0.4, age: 'kid', stance: 'stand' });
someone({ x: 25, z: -4, yaw: 0.3, age: 'old', stance: 'stand' });
someone({ x: 40, z: -22, yaw: 2.6, age: 'grown', stance: 'stand' });
someone({ x: -14, z: -22, yaw: -2.4, age: 'teen', stance: 'stand' });
someone({ x: -2, z: -36, yaw: -1.4, age: 'kid', stance: 'stand' });
// Out for a stroll: two by the water, two across the sand and one along the promenade.
someone({ x: -60, z: 11, yaw: 0, age: 'grown', stance: 'walk', to: { x: -34, z: 10.5 } });
someone({ x: 12, z: 10.5, yaw: 0, age: 'old', stance: 'walk', to: { x: 34, z: 11 } });
someone({ x: -40, z: -21, yaw: 0, age: 'kid', stance: 'walk', to: { x: -20, z: -26 } });
someone({ x: 16, z: -22, yaw: 0, age: 'teen', stance: 'walk', to: { x: 34, z: -25 } });
someone({ x: 62, z: -39, yaw: 0, age: 'grown', stance: 'walk', to: { x: 16, z: -41 } });
// In the sea, in a rubber ring, with a snack held up out of the wet.
someone({ x: -30, z: 25, yaw: 2.8, age: 'grown', stance: 'swim' });
someone({ x: 24, z: 26, yaw: -2.7, age: 'kid', stance: 'swim' });
someone({ x: 50, z: 22, yaw: 3, age: 'teen', stance: 'swim' }, false);
someone({ x: -52, z: 21, yaw: 2.9, age: 'kid', stance: 'swim' }, false);

/** Sandcastles, each with somebody digging. */
export const CASTLES: readonly { x: number; z: number }[] = [{ x: -25, z: 8 }, { x: 42, z: 8.5 }, { x: 60, z: -6 }, { x: -60, z: -18 }];
CASTLES.forEach(({ x, z }, i) => someone({ x: x + 2, z: z - 0.4, yaw: -1.4, age: (['kid', 'tot', 'kid', 'tot'] as const)[i]!, stance: 'dig' }, false));

// Whoever runs the stand, and what's on the counter.
PEOPLE.push({ x: STAND.x, z: STAND.z + 1, yaw: 0, age: 'grown', stance: 'serve' });
for (const [side, kinds] of [[-3, [PIZZA, HOT_DOG, FRIES]], [3, [WATERMELON, SODA, ICE_CREAM]]] as const) {
  SPOTS.push({ owner: PEOPLE.length - 1, held: false, x: STAND.x + side, y: 2.1, z: STAND.z + STAND.halfZ + 0.5, kinds });
}

// Whoever fights back. The kid with the water gun covers the way home, and granny sits by the best picnic.
PEOPLE.push({ x: -9, z: 9, yaw: 0, age: 'kid', stance: 'squirt' });
export const KID = PEOPLE.length - 1;
PEOPLE.push({ ...beside(TABLES[BEST_TABLE]!, 3.1, 0), yaw: 0, age: 'old', stance: 'guard' });
export const GRANNY = PEOPLE.length - 1;
/** The dog trots up and down here, between the towels and the tables, and never strays far from it. */
export const DOG_RUNS = { x: 40, z: -18.5, stray: 5 } as const;

/** How high somebody's head is. */
export function headOf({ age, stance }: Person): number {
  return stance === 'lie' ? 0.9 : stance === 'swim' ? 1.4 : (stance === 'sit' || stance === 'dig' ? 1.9 : 2.6) * SIZES[age];
}

const STROLL = 1.7;
/** How long a walker stands at each end, turning round. */
const TURN_ROUND = 1.4;

/** Where somebody is, `time` seconds in. Only walkers go anywhere. */
export function personAt(person: Person, time: number): { x: number; z: number; yaw: number; walking: boolean } {
  const { x, z, yaw, to } = person;
  if (!to) return { x, z, yaw, walking: false };
  const far = Math.hypot(to.x - x, to.z - z);
  const there = far / STROLL;
  const trip = there + TURN_ROUND;
  const t = Math.max(0, time) % (trip * 2);
  const back = t >= trip;
  const gone = Math.min(1, (back ? t - trip : t) / there);
  const share = back ? 1 - gone : gone;
  const out = Math.atan2(to.x - x, to.z - z);
  const turned = Math.max(0, (back ? t - trip : t) - there) / TURN_ROUND;
  return { x: x + (to.x - x) * share, z: z + (to.z - z) * share, yaw: out + (back ? Math.PI : 0) + turned * Math.PI, walking: gone < 1 };
}

/** The snack in somebody's right hand, held out in front of them. */
export function handAt(person: Person, time: number): { x: number; y: number; z: number } {
  const at = personAt(person, time);
  const size = SIZES[person.age];
  // Minus, because it's their right.
  return { ...beside(at, -0.62 * size, 0.75 * size), y: person.stance === 'swim' ? 0.4 + 1.1 * size : 1.85 * size };
}

export function spotAt(spot: Spot, time: number): { x: number; y: number; z: number } {
  return spot.held ? handAt(PEOPLE[spot.owner]!, time) : spot;
}

// --- Nests ---

export const NEST_SLOTS = 8;
export const NEST_HIGH = 5.6;
const NEST_GAP = 10;
/** From the middle of the pier outward, so a few players are near each other. */
const FROM_MIDDLE = [3, 4, 2, 5, 1, 6, 0, 7];

export const nestAt = (slot: number) => ({ x: (slot - (NEST_SLOTS - 1) / 2) * NEST_GAP, y: NEST_HIGH, z: PIER[1]!.z });
/** Which nest somebody has. Everyone moves along one each round, so nobody has the best place all game. */
export const nestFor = (player: number, players: number, round: number) => FROM_MIDDLE[(player + round) % players]!;
