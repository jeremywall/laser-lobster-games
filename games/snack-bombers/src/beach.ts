import { clamp } from './math.ts';
import { FRIES, HOT_DOG, ICE_CREAM, PIZZA, SODA, WATERMELON } from './snacks.ts';
import type { SnackKind } from './snacks.ts';
import { drained, reaches, SHORE_Z, surfaceAt, WASH_Z } from './wave.ts';

export { SHORE_Z };

/**
 * The beach: where everything and everybody is. The sea is toward +z, with the pier's far end running along it, and the
 * promenade is at the back. Both sides build it for themselves from this, so none of it is sent.
 */

/** Where gulls can fly: this far either side of the middle, and from the promenade to the open sea. */
export const HALF_X = 66;
export const BACK_Z = -47;
export const FRONT_Z = 64;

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
/** `squirt` is the kid with the water gun, `guard` is granny, and `kite` is flying one. */
export type Stance = 'stand' | 'walk' | 'lie' | 'sit' | 'dig' | 'swim' | 'serve' | 'squirt' | 'guard' | 'kite';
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
  /** How busy the beach has to be before they turn up, 0 (the first round) to 1 (the last). */
  comes?: number;
  /** Where they end up bobbing about in a rubber ring if the big wave comes. Nobody else gets wet. */
  sea?: { x: number; z: number };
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

/** Towels, in two rows: x, z, turn, whose it is, whether they lie or sit, and how busy it is before they come. */
export const TOWELS: readonly Towel[] = ([
  [-53, 2, 0.1, 'grown', 'lie', 0], [-35, 4, -0.2, 'teen', 'sit', 0.5], [-16, 1, 0.15, 'old', 'lie', 0], [17, 3, -0.1, 'grown', 'sit', 0], [34, 1, 0.2, 'teen', 'lie', 0.25], [53, 3, -0.15, 'grown', 'lie', 0],
  [-46, -13, 0.2, 'old', 'sit', 0], [-26, -11, -0.1, 'grown', 'lie', 0], [8, -13, 0.1, 'kid', 'sit', 0], [27, -14, -0.2, 'grown', 'lie', 0.5], [48, -12, 0.1, 'teen', 'sit', 0],
] as const).map(([x, z, yaw, age, stance, comes]) => {
  const towel = { x, z, yaw };
  const near = z > -8;
  PEOPLE.push({ ...beside(towel, -0.2, stance === 'lie' ? 0 : -0.7), yaw, age, stance, comes });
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
someone({ x: 40, z: -22, yaw: 2.6, age: 'grown', stance: 'stand', comes: 0.25 });
someone({ x: -14, z: -22, yaw: -2.4, age: 'teen', stance: 'stand' });
someone({ x: -2, z: -36, yaw: -1.4, age: 'kid', stance: 'stand' });
// Out for a stroll: two by the water, two across the sand and one along the promenade.
someone({ x: -60, z: 11, yaw: 0, age: 'grown', stance: 'walk', to: { x: -34, z: 10.5 } });
someone({ x: 12, z: 10.5, yaw: 0, age: 'old', stance: 'walk', to: { x: 34, z: 11 }, comes: 0.25 });
someone({ x: -40, z: -21, yaw: 0, age: 'kid', stance: 'walk', to: { x: -20, z: -26 } });
someone({ x: 16, z: -22, yaw: 0, age: 'teen', stance: 'walk', to: { x: 34, z: -25 }, comes: 0.5 });
someone({ x: 62, z: -39, yaw: 0, age: 'grown', stance: 'walk', to: { x: 16, z: -41 } });
// In the sea, in a rubber ring, with a snack held up out of the wet.
someone({ x: -30, z: 25, yaw: 2.8, age: 'grown', stance: 'swim' });
someone({ x: 24, z: 26, yaw: -2.7, age: 'kid', stance: 'swim' });
someone({ x: 50, z: 22, yaw: 3, age: 'teen', stance: 'swim', comes: 0.5 }, false);
someone({ x: -52, z: 21, yaw: 2.9, age: 'kid', stance: 'swim' }, false);

// And whoever turns up later on. Each round's beach is busier than the last, with 3 rounds or 5.
someone({ x: 3, z: -21, yaw: -0.7, age: 'grown', stance: 'stand', comes: 0.25 });
someone({ x: -14, z: 23, yaw: 2.8, age: 'kid', stance: 'swim', comes: 0.25 });
someone({ x: -50, z: -22, yaw: 0.4, age: 'teen', stance: 'stand', comes: 0.5 });
someone({ x: 20, z: -9, yaw: 0.8, age: 'kid', stance: 'stand', comes: 0.5 });
someone({ x: 38, z: 11.4, yaw: 0, age: 'grown', stance: 'walk', to: { x: 62, z: 10.8 }, comes: 0.5 });
someone({ x: -42, z: 30, yaw: 2.6, age: 'teen', stance: 'swim', comes: 0.5 }, false);
someone({ x: 57, z: -24, yaw: -2.2, age: 'teen', stance: 'stand', comes: 0.75 });
someone({ x: -36, z: -17, yaw: 0.2, age: 'grown', stance: 'stand', comes: 0.75 });
someone({ x: -61, z: 4, yaw: 0.9, age: 'old', stance: 'stand', comes: 0.75 });
someone({ x: 38, z: 30, yaw: -2.8, age: 'grown', stance: 'swim', comes: 0.75 });
someone({ x: 9, z: 5, yaw: 0.5, age: 'teen', stance: 'stand', comes: 0.75 });
someone({ x: -21, z: -5, yaw: -0.5, age: 'kid', stance: 'stand', comes: 1 });
someone({ x: 40, z: -7, yaw: 0.3, age: 'grown', stance: 'stand', comes: 1 });
someone({ x: -62, z: -41, yaw: 0, age: 'old', stance: 'walk', to: { x: -42, z: -40 }, comes: 1 });
someone({ x: 13, z: 32, yaw: 3, age: 'old', stance: 'swim', comes: 1 });
someone({ x: -21, z: 33, yaw: 3.1, age: 'grown', stance: 'swim', comes: 1 }, false);

/** Sandcastles, each with somebody digging. */
export const CASTLES: readonly { x: number; z: number }[] = [{ x: -25, z: 8 }, { x: 42, z: 8.5 }, { x: 60, z: -6 }, { x: -60, z: -18 }];
CASTLES.forEach(({ x, z }, i) => someone({ x: x + 2, z: z - 0.4, yaw: -1.4, age: (['kid', 'tot', 'kid', 'tot'] as const)[i]!, stance: 'dig', comes: [0, 0.25, 0, 0.5][i]! }, false));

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

/** Kites: who's flying each one, and how far off it is from them, with the breeze coming in off the sea. */
export const KITES: readonly { who: number; x: number; y: number; z: number }[] = ([
  [-21, 11.5, 0, 'kid', -9, 16, -13], [33, -9, 0, 'grown', 9, 17, -11], [-57, -8, 0.5, 'teen', 11, 16, -9], [13, -19.5, 0.75, 'old', -10, 18, -9],
] as const).map(([px, pz, comes, age, x, y, z]) => {
  PEOPLE.push({ x: px, z: pz, yaw: Math.atan2(x, z), age, stance: 'kite', comes });
  return { who: PEOPLE.length - 1, x, y, z };
});

/** Whether somebody's turned up yet. `crowd` is how busy it is, 0 to 1. */
export const isHere = (person: Person, crowd: number) => (person.comes ?? 0) <= crowd + 1e-6;

// Everyone the big wave reaches has a place out at sea to end up, clear of each other, the pier and whoever's already swimming.
{
  const taken = PEOPLE.filter((p) => p.stance === 'swim').map(({ x, z }) => ({ x, z }));
  PEOPLE.forEach((p, i) => {
    if (p.stance === 'swim' || p.z <= WASH_Z || (p.to?.z ?? p.z) <= WASH_Z) return;
    const start = p.to ? (p.x + p.to.x) / 2 : p.x;
    for (let n = 0; !p.sea; n++) {
      const x = start + (n % 2 ? 1 : -1) * Math.ceil(n / 2);
      for (const z of [[20, 28, 24, 32, 36], [32, 24, 36, 20, 28]][i % 2]!) {
        if (Math.abs(x) < 8 || Math.abs(x) > 60 || taken.some((o) => Math.hypot(o.x - x, o.z - z) < 4.5)) continue;
        taken.push(p.sea = { x, z });
        break;
      }
    }
  });
}

/** How high somebody's head is, above whatever they're on. `afloat` is once the wave's got them. */
export function headOf({ age, stance }: Person, afloat = false): number {
  return stance === 'swim' || afloat ? 1.4 : stance === 'lie' ? 0.9 : (stance === 'sit' || stance === 'dig' ? 1.9 : 2.6) * SIZES[age];
}

const STROLL = 1.7;
/** How long a walker stands at each end, turning round. */
const TURN_ROUND = 1.4;

export interface Standing { x: number; y: number; z: number; yaw: number; walking: boolean; /** 0 on the sand, to 1 in a rubber ring. */ afloat: number }

/** Where somebody is on the sand, `time` seconds in. Only walkers go anywhere. */
function onSand(person: Person, time: number): { x: number; z: number; yaw: number; walking: boolean } {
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

const between = (a: number, b: number, t: number) => a + (b - a) * t;

/** Where somebody is, `time` seconds in. `wave` is when the big wave's horn went, or -1: it carries people out to sea. */
export function personAt(person: Person, time: number, wave = -1): Standing {
  const sea = wave < 0 ? -1 : time - wave;
  const hit = reaches(person.z);
  if (!person.sea || sea <= hit) return { ...onSand(person, time), y: person.stance === 'swim' ? surfaceAt(person.z, sea) * clamp((sea - hit) * 2.5, 0, 1) : 0, afloat: person.stance === 'swim' ? 1 : 0 };
  const from = onSand(person, wave + hit);
  const out = drained(sea);
  const z = between(from.z, person.sea.z, out);
  // Turned right round on the way, and looking back at the beach by the end.
  return { x: between(from.x, person.sea.x, out), y: surfaceAt(z, sea) * Math.min(1, (sea - hit) * 2.5), z, yaw: from.yaw + (Math.PI * 3 - from.yaw + Math.sin(person.x) * 0.5) * out, walking: false, afloat: Math.min(1, (sea - hit) * 2.5) };
}

/** Whether the wave's got somebody. */
export const isAfloat = (person: Person, time: number, wave: number) => !!person.sea && wave >= 0 && time - wave > reaches(person.z);

/** The snack in somebody's right hand, held out in front of them. */
export function handAt(person: Person, time: number, wave = -1): { x: number; y: number; z: number } {
  const at = personAt(person, time, wave);
  const size = SIZES[person.age];
  // Minus, because it's their right.
  return { ...beside(at, -0.62 * size, 0.75 * size), y: at.y + between(1.85 * size, 0.4 + 1.1 * size, at.afloat) };
}

export function spotAt(spot: Spot, time: number, wave = -1): { x: number; y: number; z: number } {
  const owner = PEOPLE[spot.owner]!;
  if (spot.held) return handAt(owner, time, wave);
  const sea = wave < 0 ? -1 : time - wave;
  if (!owner.sea || sea <= reaches(spot.z)) return spot;
  // It floats along next to them.
  const out = drained(sea);
  const z = between(spot.z, owner.sea.z + 0.4, out);
  return { x: between(spot.x, owner.sea.x + 1.9, out), y: spot.y + surfaceAt(z, sea), z };
}

// --- Kites ---

/** How far the middle of a string hangs down. */
const SAG = 1.1;
/** How many straight bits a string is made of. */
export const STRING_BITS = 8;

/** A kite's string, from whoever's flying it to the kite. It swings about in the breeze. */
export function stringOf(kite: (typeof KITES)[number], time: number, wave = -1): { x: number; y: number; z: number }[] {
  const person = PEOPLE[kite.who]!;
  const at = personAt(person, time, wave);
  const low = at.y + between(1.7 * SIZES[person.age], 1.1, at.afloat);
  const sway = time * 0.55 + kite.who;
  const to = { x: at.x + kite.x + Math.sin(sway) * 2.6, y: at.y + kite.y + Math.sin(sway * 1.7) * 1.1, z: at.z + kite.z + Math.cos(sway * 0.8) * 1.6 };
  return Array.from({ length: STRING_BITS + 1 }, (_, i) => {
    const s = i / STRING_BITS;
    return { x: between(at.x, to.x, s), y: between(low, to.y, s) - SAG * 4 * s * (1 - s), z: between(at.z, to.z, s) };
  });
}

/** How far somewhere is from the nearest bit of a string. */
export function fromString(line: readonly { x: number; y: number; z: number }[], at: { x: number; y: number; z: number }): number {
  let least = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1]!, line[i]!];
    const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
    const s = clamp(((at.x - a.x) * dx + (at.y - a.y) * dy + (at.z - a.z) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
    least = Math.min(least, Math.hypot(a.x + dx * s - at.x, a.y + dy * s - at.y, a.z + dz * s - at.z));
  }
  return least;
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

/** With two flocks there are only two nests, and they swap places each round. */
const FLOCK_SLOTS = [2, 5];
export const flockNest = (flock: number, round: number) => FLOCK_SLOTS[(flock + round) % 2]!;
/** Where a gull sits on its nest: in the middle of its own, or round the edge of one it shares. `y` is the nest's. */
export function perchAt(slot: number, place: number, of: number): { x: number; y: number; z: number } {
  const nest = nestAt(slot);
  if (of <= 1) return nest;
  const a = ((place + 0.5) / of) * Math.PI * 2;
  return { x: nest.x + Math.sin(a) * 1.9, y: nest.y, z: nest.z + Math.cos(a) * 1.9 };
}
