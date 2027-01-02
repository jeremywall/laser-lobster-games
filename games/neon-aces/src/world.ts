import type { Obstacle, World } from '@lobster/dogfight/world';

/** The city, and everything to fly round. The server uses this too, so there's no drawing in it. */

/** A tower: how far its walls are from its middle, and how high it is. */
export interface Tower { x: number; z: number; r: number; high: number }

const tower = (x: number, z: number, r: number, high: number): Tower => ({ x, z, r, high });

export const TOWERS: readonly Tower[] = [
  // The middle of town, with the tallest.
  tower(0, 0, 15, 132),
  tower(62, 24, 11, 92), tower(22, 70, 12, 108), tower(-48, 52, 11, 84), tower(-70, -12, 12, 112), tower(-24, -66, 11, 90), tower(44, -50, 12, 104),
  tower(122, -22, 11, 66), tower(98, 92, 12, 74), tower(-20, 134, 11, 62), tower(-116, 66, 12, 72), tower(-88, -92, 11, 68), tower(24, -130, 12, 76),
  // Three small districts round it. Nothing here is as high as where planes start.
  tower(232, 110, 12, 62), tower(286, 88, 10, 48), tower(258, 160, 11, 54), tower(312, 146, 12, 64),
  tower(-226, 168, 12, 64), tower(-280, 142, 10, 46), tower(-250, 222, 11, 56), tower(-196, 220, 10, 40),
  tower(-20, -272, 12, 64), tower(34, -296, 10, 50), tower(-60, -318, 11, 56), tower(4, -344, 12, 60),
  // By themselves, or in pairs.
  tower(214, -128, 13, 66), tower(250, -168, 10, 44), tower(-228, -70, 13, 64), tower(-262, -112, 10, 42), tower(70, 236, 13, 62), tower(112, 268, 10, 46),
  tower(-330, -10, 11, 58), tower(345, -60, 11, 56), tower(-130, 330, 11, 54), tower(230, 320, 12, 60), tower(190, -330, 12, 62), tower(-240, -290, 12, 58),
  tower(430, 110, 11, 52), tower(-420, 170, 11, 50), tower(-90, -440, 11, 50), tower(40, 430, 11, 54), tower(-430, -160, 10, 46), tower(390, -240, 10, 48),
];

/** What a tower is to fly into: a post with a round top. */
const post = ({ x, z, r, high }: Tower): Obstacle => ({ a: [x, -6, z], b: [x, high - r, z], r });

type Shape = readonly (readonly [across: number, y: number])[];

/** Beams along a line of corners, in a flat shape that's turned to face `turn`. */
function gate(x: number, z: number, turn: number, r: number, corners: Shape): Obstacle[] {
  const at = ([across, y]: Shape[number]) => [x + Math.cos(turn) * across, y, z - Math.sin(turn) * across] as const;
  return corners.slice(1).map((to, i) => ({ a: at(corners[i]!), b: at(to), r }));
}

/** Two beams that lean together, like a big letter A with no bar. */
const TENT: Shape = [[-44, -4], [0, 80], [44, -4]];
const SQUARE: Shape = [[-34, -4], [-34, 54], [34, 54], [34, -4]];
/** This one floats, with the middle of it this high. */
const DIAMOND_HIGH = 112;
const DIAMOND: Shape = [[-44, DIAMOND_HIGH], [0, DIAMOND_HIGH + 44], [44, DIAMOND_HIGH], [0, DIAMOND_HIGH - 44], [-44, DIAMOND_HIGH]];

/** A gateway to fly through: where its middle is, which way through it is (0 is toward +z), and its beams. */
export interface Gate { x: number; y: number; z: number; turn: number; beams: readonly Obstacle[] }

const gateway = (x: number, z: number, turn: number, shape: Shape): Gate => ({
  x, z, turn, y: shape === DIAMOND ? DIAMOND_HIGH : 24, beams: gate(x, z, turn, shape === DIAMOND ? 4.5 : 5.5, shape),
});

export const GATES: readonly Gate[] = [
  gateway(178, 22, 1.35, TENT), gateway(-150, -190, 0.75, TENT), gateway(-60, 240, 2.6, TENT),
  gateway(120, -210, 2.5, SQUARE), gateway(-180, 40, 1.7, SQUARE),
  gateway(150, 190, 0.7, DIAMOND), gateway(-130, -30, 1.9, DIAMOND),
];

export const world: World = {
  radius: 560,
  ceiling: 190,
  // The grid's flat. The mountains are past where anybody can go.
  groundAt: () => 0,
  obstacles: [...TOWERS.map(post), ...GATES.flatMap((g) => g.beams)],
  start: { out: 400, high: 78 },
};
