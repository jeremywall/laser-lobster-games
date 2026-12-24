import { Mansion } from './house.ts';
import type { Block, Furniture, FurnitureKind, Gap, Passage, Plan, Plate, Room, RoomId, Spot, WallLine } from './house.ts';
import type { Thing } from './things.ts';
import { CROWD } from './tuning.ts';

/**
 * The four mansions: two small ones for up to CROWD players, and two big ones for more. Each has a vault in the
 * middle of its hall, eight front doors, and at least two of everything you can use, on opposite sides. `both` makes
 * the second of each by turning the first halfway round the middle, so opposite doors are equally good.
 */

export type MansionId = 'creaky' | 'cobweb' | 'batwing' | 'midnight';

const flip = (n: number) => (n === 0 ? 0 : -n);
const turned = ({ x, z }: Spot): Spot => ({ x: flip(x), z: flip(z) });
/** One of something, and the same again on the opposite side of the house. */
const both = <T>(make: (side: 1 | -1, i: number) => T): T[] => [make(1, 0), make(-1, 1)];
const everyDoor = (half: readonly Spot[]): Spot[] => [...half, ...half.map(turned)];

/** A wall's gaps, as [middle, width]. */
type Gaps = readonly (readonly [number, number])[];
const gapsOf = (gaps: Gaps): Gap[] => gaps.map(([along, wide]) => ({ along, wide }));
const upright = (at: number, from: number, to: number, ...gaps: Gaps): WallLine => ({ upright: true, at, from, to, gaps: gapsOf(gaps) });
const across = (at: number, from: number, to: number, ...gaps: Gaps): WallLine => ({ upright: false, at, from, to, gaps: gapsOf(gaps) });
const turnedWall = (w: WallLine): WallLine => ({
  ...w, at: flip(w.at), from: flip(w.to), to: flip(w.from), gaps: w.gaps.map((g) => ({ ...g, along: flip(g.along) })),
});
const bothWalls = (...half: WallLine[]): WallLine[] => [...half, ...half.map(turnedWall)];

const box = (x0: number, z0: number, x1: number, z1: number): Block => ({ x0, z0, x1, z1 });
const room = (id: RoomId, x0: number, z0: number, x1: number, z1: number): Room => ({ id, x0, z0, x1, z1 });
/** Two pieces of furniture in the same box on opposite sides, so neither side has more in the way. */
const pair = (one: FurnitureKind, other: FurnitureKind, x0: number, z0: number, x1: number, z1: number): Furniture[] => [
  { kind: one, x0, z0, x1, z1 }, { kind: other, x0: flip(x1), z0: flip(z1), x1: flip(x0), z1: flip(z0) },
];
const passagePair = (x: number, z: number, isUpright: boolean): Passage[] => both((s) => ({ x: x * s, z: z * s, upright: isUpright }));
const platePair = (x: number, z: number, ...line: Spot[]): Plate[] => [
  { x, z, line: [{ x, z }, ...line] }, { ...turned({ x, z }), line: [{ x, z }, ...line].map(turned) },
];

const HOLE = 0.75;
/** A lever at [x, z], a hole round `hole` and the way out at `out`, twice. */
const trapdoors = (x: number, z: number, room1: RoomId, room2: RoomId, hole: Spot, out: Spot): Thing[] => both((s) => ({
  kind: 'trapdoor', x: x * s, z: z * s, rooms: [s === 1 ? room1 : room2],
  hole: box(hole.x * s - HOLE, hole.z * s - HOLE, hole.x * s + HOLE, hole.z * s + HOLE), out: { x: out.x * s, z: out.z * s },
}));
const chandeliers = (x: number, z: number, room1: RoomId, room2: RoomId, at: Spot): Thing[] => both((s) => ({
  kind: 'chandelier', x: x * s, z: z * s, rooms: [s === 1 ? room1 : room2], at: { x: at.x * s, z: at.z * s },
}));
const bookcases = (x: number, z: number, rooms1: readonly RoomId[], rooms2: readonly RoomId[]): Thing[] => both((s, i) => ({
  kind: 'passage', x: x * s, z: z * s, rooms: s === 1 ? rooms1 : rooms2, passage: i,
}));
const switches = (x: number, z: number, room1: RoomId, room2: RoomId): Thing[] => both((s) => ({
  kind: 'lights', x: x * s, z: z * s, rooms: [s === 1 ? room1 : room2], room: s === 1 ? room1 : room2,
}));

/**
 * Creaky Manor, small: eight rooms round a grand hall, in three rows of three.
 *
 *   library    | dining  | bathroom
 *   music room | hall    | bedroom
 *   greenhouse | kitchen | playroom
 */
const creaky: Plan<'creaky'> = {
  id: 'creaky',
  name: 'Creaky Manor',
  half: { x: 12.5, z: 8.5 },
  rooms: [
    room('library', -12.5, -8.5, -4.2, -2.9), room('dining', -4.2, -8.5, 4.2, -2.9), room('bathroom', 4.2, -8.5, 12.5, -2.9),
    room('music', -12.5, -2.9, -4.2, 2.9), room('hall', -4.2, -2.9, 4.2, 2.9), room('bedroom', 4.2, -2.9, 12.5, 2.9),
    room('greenhouse', -12.5, 2.9, -4.2, 8.5), room('kitchen', -4.2, 2.9, 4.2, 8.5), room('playroom', 4.2, 2.9, 12.5, 8.5),
  ],
  walls: bothWalls(
    upright(-4.2, -8.5, 8.5, [-5, 2.4], [0, 2.6], [6.4, 2.4]),
    across(-2.9, -12.5, 12.5, [-10.2, 2.4], [0, 3], [7.2, 2.4]),
  ),
  passages: passagePair(-5.7, -2.9, false),
  vaultTurned: false,
  furniture: [
    ...pair('bookcase', 'toyShelf', -12.5, -8.1, -11.75, -4.6),
    ...pair('bookcase', 'trainTable', -8.4, -5.6, -6.1, -4.95),
    ...pair('diningTable', 'island', -1.5, -5.9, 1.5, -4.8),
    ...pair('bathtub', 'planter', 9.5, -4.2, 11.9, -3.05),
    ...pair('plant', 'plant', 11.75, -8.5, 12.5, -7.75),
    { kind: 'piano', ...box(-8.9, -0.9, -7.1, 0.7) },
    { kind: 'bed', ...box(7.1, -0.9, 8.9, 1.3) },
    { kind: 'clock', ...box(3.05, -2.75, 3.95, -2.15) },
    { kind: 'counter', ...box(-4.05, 7.75, -2.2, 8.5) },
  ],
  rugs: [
    { x: 0, z: 0, wide: 4.6, deep: 2.9, color: 0x8c2f3f }, { x: 0, z: 0, wide: 4.2, deep: 2.5, color: 0xa83d4d },
    { x: 8, z: 0.2, wide: 4.2, deep: 4.2, color: 0xb8925a, round: true }, { x: 9.6, z: 6.6, wide: 2.2, deep: 2.2, color: 0x3f6f9a, round: true },
    { x: -7.6, z: -6.6, wide: 2.6, deep: 1.3, color: 0x37604f },
  ],
  doors: everyDoor([{ x: -8.6, z: -8.5 }, { x: 0, z: -8.5 }, { x: 8.6, z: -8.5 }, { x: 12.5, z: 0 }]),
  things: [
    // In the hall, either side of the vault. Each sends people to the far side of the house.
    ...trapdoors(-3.4, -2.45, 'hall', 'hall', { x: -2.85, z: 0 }, { x: 10.8, z: -5.9 }),
    ...chandeliers(-5.1, 2.45, 'music', 'bedroom', { x: -5.7, z: 0 }),
    ...bookcases(-5.7, -2.9, ['library', 'music'], ['playroom', 'bedroom']),
    ...switches(5.6, -8.1, 'bathroom', 'greenhouse'),
  ],
  plates: platePair(3.1, -4, { x: 1.25, z: -4 }, { x: 1.25, z: -1.15 }),
};

/**
 * Cobweb Lodge, small: two tall rooms, a ballroom and a greenhouse, wrap round the hall like a pinwheel. The
 * quick way between the dining room and the ballroom is behind a bookcase.
 *
 *   library     | dining  | ballroom
 *   greenhouse  | hall    | ballroom
 *   greenhouse  | kitchen | playroom
 */
const cobweb: Plan<'cobweb'> = {
  id: 'cobweb',
  name: 'Cobweb Lodge',
  half: { x: 12.5, z: 8.5 },
  rooms: [
    room('library', -12.5, -8.5, -4, -2.9), room('dining', -4, -8.5, 4.4, -2.9), room('ballroom', 4.4, -8.5, 12.5, 2.9),
    room('playroom', 4, 2.9, 12.5, 8.5), room('kitchen', -4.4, 2.9, 4, 8.5), room('greenhouse', -12.5, -2.9, -4.4, 8.5),
    room('hall', -4.4, -2.9, 4.4, 2.9),
  ],
  walls: bothWalls(
    across(-2.9, -12.5, 4.4, [-9.8, 2.4], [1.2, 2.8]),
    upright(4.4, -8.5, 2.9, [0.8, 2.6]),
    upright(-4, -8.5, -2.9, [-6.2, 2.4]),
  ),
  passages: passagePair(4.4, -5.7, true),
  vaultTurned: false,
  furniture: [
    ...pair('bookcase', 'toyShelf', -12.5, -8.1, -11.75, -4.6),
    ...pair('sofa', 'trainTable', -8.2, -3.75, -6.4, -3.05),
    ...pair('diningTable', 'island', -1.3, -6.2, 1.7, -5.1),
    ...pair('piano', 'fountain', 8.1, -4.1, 9.9, -2.4),
    ...pair('organ', 'planter', 11.5, -8, 12.5, -5.6),
    { kind: 'clock', ...box(-3.95, -2.75, -3.05, -2.15) },
    { kind: 'counter', ...box(1.9, 7.75, 3.75, 8.5) },
  ],
  rugs: [
    { x: 0, z: 0, wide: 4.6, deep: 2.9, color: 0x2f5f6c }, { x: 0, z: 0, wide: 4.2, deep: 2.5, color: 0x3b7685 },
    { x: 9, z: -3.2, wide: 4.6, deep: 4.6, color: 0x8c2f3f, round: true }, { x: -7.4, z: -4.8, wide: 3, deep: 1.5, color: 0x6c4a86 },
    { x: 8.6, z: 5.6, wide: 2.4, deep: 2.4, color: 0x3f6f9a, round: true },
  ],
  doors: everyDoor([{ x: -8.4, z: -8.5 }, { x: 0.4, z: -8.5 }, { x: 7.2, z: -8.5 }, { x: 12.5, z: -1.2 }]),
  things: [
    // Just inside each tall room, on the way in from the hall.
    ...trapdoors(5, -1.4, 'ballroom', 'greenhouse', { x: 6.5, z: 0.9 }, { x: -10.6, z: -5.4 }),
    ...chandeliers(-5.1, -3.35, 'library', 'playroom', { x: -7, z: -5 }),
    ...bookcases(4.4, -5.7, ['dining', 'ballroom'], ['kitchen', 'greenhouse']),
    ...switches(12, -4.4, 'ballroom', 'greenhouse'),
  ],
  plates: platePair(6.3, -4.2, { x: 6.3, z: -0.25 }, { x: 1.6, z: -0.25 }),
};

/**
 * Batwing Hall, big: four rooms along the top and four along the bottom, with a wide hall between two side rooms.
 *
 *   library | parlor | dining | bathroom
 *   music room   |  hall  |     bedroom
 *   greenhouse | kitchen | games | playroom
 */
const batwing: Plan<'batwing'> = {
  id: 'batwing',
  name: 'Batwing Hall',
  half: { x: 15, z: 10 },
  rooms: [
    room('library', -15, -10, -7.8, -3.3), room('parlor', -7.8, -10, 0, -3.3), room('dining', 0, -10, 7.8, -3.3), room('bathroom', 7.8, -10, 15, -3.3),
    room('music', -15, -3.3, -5.4, 3.3), room('hall', -5.4, -3.3, 5.4, 3.3), room('bedroom', 5.4, -3.3, 15, 3.3),
    room('greenhouse', -15, 3.3, -7.8, 10), room('kitchen', -7.8, 3.3, 0, 10), room('games', 0, 3.3, 7.8, 10), room('playroom', 7.8, 3.3, 15, 10),
  ],
  walls: bothWalls(
    across(-3.3, -15, 15, [-12.3, 2.4], [-2.4, 2.6], [2.2, 2.8], [10.2, 2.4]),
    upright(-7.8, -10, -3.3, [-7.2, 2.4]),
    upright(0, -10, -3.3, [-5.3, 2.4]),
    upright(7.8, -10, -3.3, [-7.6, 2.4]),
    upright(-5.4, -3.3, 3.3, [0.6, 2.6]),
  ),
  passages: passagePair(-6.6, -3.3, false),
  vaultTurned: false,
  furniture: [
    ...pair('bookcase', 'toyShelf', -15, -9.4, -14.25, -5.4),
    ...pair('bookcase', 'trainTable', -12.6, -6.4, -10.3, -5.75),
    ...pair('sofa', 'poolTable', -2.4, -9.1, -0.6, -8.1),
    ...pair('diningTable', 'island', 2.4, -8.4, 5.4, -7.3),
    ...pair('bathtub', 'planter', 12.2, -4.65, 14.6, -3.5),
    ...pair('plant', 'plant', 14.25, -10, 15, -9.25),
    ...pair('armor', 'armor', 4.55, -3.1, 5.2, -2.45),
    { kind: 'piano', ...box(-12.3, -0.8, -10.5, 0.8) },
    { kind: 'bed', ...box(10.5, -1.1, 12.3, 1.1) },
    { kind: 'counter', ...box(-2.2, 9.25, -0.35, 10) },
    { kind: 'clock', ...box(-0.55, -3.15, 0.35, -2.55) },
  ],
  rugs: [
    { x: 0, z: 0, wide: 6.6, deep: 3.4, color: 0x57326e }, { x: 0, z: 0, wide: 6.2, deep: 3, color: 0x6c4186 },
    { x: 11.4, z: 0, wide: 4.4, deep: 4.4, color: 0xb8925a, round: true }, { x: -3.9, z: -5.2, wide: 3.4, deep: 3.4, color: 0x7a3040, round: true },
    { x: 3.9, z: 5.2, wide: 3.4, deep: 3.4, color: 0x2f6550, round: true }, { x: 11.6, z: 7.6, wide: 2.4, deep: 2.4, color: 0x3f6f9a, round: true },
    { x: -11.4, z: -7.4, wide: 2.8, deep: 1.3, color: 0x37604f },
  ],
  doors: everyDoor([{ x: -9.8, z: -10 }, { x: -3.6, z: -10 }, { x: 11.4, z: -10 }, { x: 15, z: 0 }]),
  things: [
    ...trapdoors(-4.6, -2.8, 'hall', 'hall', { x: -3.6, z: 0 }, { x: 12.4, z: -6.4 }),
    ...chandeliers(-8.3, 2.85, 'music', 'bedroom', { x: -8.4, z: -0.3 }),
    ...chandeliers(-7.35, -4.7, 'parlor', 'games', { x: -3.9, z: -5.2 }),
    ...bookcases(-6.6, -3.3, ['parlor', 'music'], ['games', 'bedroom']),
    ...switches(8.5, -9.6, 'bathroom', 'greenhouse'),
  ],
  plates: platePair(5.6, -5.4, { x: 1.35, z: -5.4 }, { x: 1.35, z: -1.15 }),
};

/**
 * Midnight Towers, big: a huge hall with pillars, a tower of three rooms down each side, and the vault turned so
 * its gates face the towers.
 *
 *   observatory | armory  | dining | bathroom
 *   bedroom     |      hall        | music room
 *   greenhouse  | kitchen | games  | playroom
 */
const midnight: Plan<'midnight'> = {
  id: 'midnight',
  name: 'Midnight Towers',
  half: { x: 15, z: 10 },
  rooms: [
    room('observatory', -15, -10, -8.6, -2.8), room('armory', -8.6, -10, 1.4, -4), room('dining', 1.4, -10, 8.6, -4), room('bathroom', 8.6, -10, 15, -4.2),
    room('bedroom', -15, -2.8, -8.6, 4.2), room('hall', -8.6, -4, 8.6, 4), room('music', 8.6, -4.2, 15, 2.8),
    room('greenhouse', -15, 4.2, -8.6, 10), room('kitchen', -8.6, 4, -1.4, 10), room('games', -1.4, 4, 8.6, 10), room('playroom', 8.6, 2.8, 15, 10),
  ],
  walls: bothWalls(
    upright(-8.6, -10, 10, [-7.4, 2.4], [0.9, 2.6], [7, 2.4]),
    across(-4, -8.6, 8.6, [-5.4, 2.8], [4.6, 2.8]),
    upright(1.4, -10, -4),
    across(-2.8, -15, -8.6, [-12.6, 2.4]),
    across(4.2, -15, -8.6, [-11, 2.4]),
  ),
  passages: passagePair(1.4, -7.4, true),
  vaultTurned: true,
  furniture: [
    ...pair('bookcase', 'toyShelf', -15, -9.4, -14.25, -5.4),
    ...pair('telescope', 'plant', -13.6, -9.7, -12.6, -8.95),
    ...pair('sofa', 'poolTable', -2.3, -6.6, -0.5, -5.6),
    ...pair('armor', 'plant', -7.2, -9.9, -6.5, -9.2),
    ...pair('armor', 'armor', 0.5, -9.9, 1.15, -9.2),
    ...pair('diningTable', 'island', 3.4, -9.7, 6.4, -8.6),
    ...pair('bathtub', 'planter', 12.4, -5.5, 14.8, -4.35),
    ...pair('plant', 'plant', 14.25, -10, 15, -9.25),
    ...pair('pillar', 'pillar', -3.25, -3.1, -2.55, -2.4),
    ...pair('pillar', 'pillar', 2.55, -3.1, 3.25, -2.4),
    { kind: 'bed', ...box(-12.6, -1.4, -10.8, 0.8) },
    { kind: 'piano', ...box(10.8, -0.8, 12.6, 0.8) },
    { kind: 'clock', ...box(-0.45, -3.85, 0.45, -3.25) },
  ],
  rugs: [
    { x: 0, z: 0, wide: 13, deep: 2.6, color: 0x7a2d3c }, { x: 0, z: 0, wide: 12.6, deep: 2.2, color: 0x93394a },
    { x: -11.7, z: 0, wide: 4.4, deep: 4.4, color: 0x4a6ca8, round: true }, { x: 11.7, z: 0, wide: 4.4, deep: 4.4, color: 0xb8925a, round: true },
    { x: -12, z: -5.9, wide: 3.2, deep: 3.2, color: 0x3a3f80, round: true }, { x: 12, z: 5.9, wide: 3.2, deep: 3.2, color: 0x3f6f9a, round: true },
  ],
  doors: everyDoor([{ x: -10.6, z: -10 }, { x: -3.6, z: -10 }, { x: 11.8, z: -10 }, { x: 15, z: -0.6 }]),
  things: [
    // Just inside the hall, on the way in from the armory and the games room.
    ...trapdoors(-7.9, -3.4, 'hall', 'hall', { x: -5.4, z: -1.9 }, { x: 10, z: 4.4 }),
    ...chandeliers(-7.7, 3.55, 'hall', 'hall', { x: -4.6, z: 1.2 }),
    ...chandeliers(-9.3, -3.25, 'observatory', 'playroom', { x: -12, z: -5.9 }),
    ...bookcases(1.4, -7.4, ['armory', 'dining'], ['games', 'kitchen']),
    ...switches(-7.9, -5, 'armory', 'games'),
  ],
  plates: platePair(5, -6.8, { x: 5, z: -1.4 }, { x: 1.15, z: -1.4 }),
};

export const mansions: { readonly [K in MansionId]: Mansion<K> } = {
  creaky: new Mansion(creaky), cobweb: new Mansion(cobweb), batwing: new Mansion(batwing), midnight: new Mansion(midnight),
};
export const SMALL: readonly MansionId[] = ['creaky', 'cobweb'];
export const BIG: readonly MansionId[] = ['batwing', 'midnight'];
export const MANSION_IDS: readonly MansionId[] = [...SMALL, ...BIG];
export const isMansionId = (id: unknown): id is MansionId => MANSION_IDS.includes(id as MansionId);

/** The mansion for a game: a random one of the right size for this many players. */
export function pickMansion(players: number, random: () => number): Mansion<MansionId> {
  const ids = players > CROWD ? BIG : SMALL;
  return mansions[ids[Math.floor(random() * ids.length)]!];
}
