import type { Obstacle, World } from '@lobster/dogfight/world';

/** The islands, and everything to fly round. The server uses this too, so there's no drawing in it. */

type Spot = readonly [x: number, y: number, z: number];

export interface Hill {
  /** From the middle of the island. */
  x: number;
  z: number;
  /** How far its foot is from its top, and how high it is. */
  wide: number;
  high: number;
}

export interface Island {
  x: number;
  z: number;
  /** How far out the beach goes. */
  wide: number;
  hills: readonly Hill[];
}

/** The sea's at 0, and a beach goes up to this. */
export const BEACH = 3;

export const ISLANDS: readonly Island[] = [
  { x: 20, z: 15, wide: 92, hills: [{ x: -12, z: 5, wide: 66, high: 58 }, { x: 34, z: -22, wide: 40, high: 24 }] },
  { x: -215, z: 110, wide: 78, hills: [{ x: 4, z: -6, wide: 58, high: 46 }, { x: -28, z: 26, wide: 36, high: 19 }] },
  { x: 190, z: 200, wide: 84, hills: [{ x: -18, z: 18, wide: 54, high: 36 }, { x: 26, z: -26, wide: 46, high: 42 }] },
  { x: 225, z: -120, wide: 66, hills: [{ x: 0, z: 0, wide: 50, high: 34 }] },
  { x: -70, z: -235, wide: 86, hills: [{ x: 18, z: 12, wide: 58, high: 50 }, { x: -34, z: -14, wide: 42, high: 28 }] },
  { x: -60, z: 265, wide: 58, hills: [{ x: 6, z: 4, wide: 44, high: 26 }] },
  { x: -300, z: -120, wide: 60, hills: [{ x: 0, z: 6, wide: 46, high: 36 }] },
  { x: 110, z: -360, wide: 54, hills: [{ x: 4, z: 0, wide: 42, high: 30 }] },
  { x: 375, z: 60, wide: 50, hills: [{ x: 0, z: 0, wide: 38, high: 22 }] },
  { x: -330, z: 290, wide: 64, hills: [{ x: 0, z: 0, wide: 48, high: 38 }] },
];

/** A gentle bump: flat on top and at its foot. */
const bump = (far: number, wide: number, high: number): number => (far >= wide ? 0 : high * (1 - (far / wide) ** 2) ** 2);

export function groundAt(x: number, z: number): number {
  for (const i of ISLANDS) {
    const [dx, dz] = [x - i.x, z - i.z];
    const far = Math.hypot(dx, dz);
    // They're all clear of each other.
    if (far >= i.wide) continue;
    let y = Math.min(BEACH, (i.wide - far) * 0.35);
    for (const h of i.hills) y += bump(Math.hypot(dx - h.x, dz - h.z), h.wide, h.high);
    return y;
  }
  return 0;
}

/** Rock arches to fly through: two legs that curve in, and a top. */
function arch(x: number, z: number, turn: number, wide: number, high: number, r: number): Obstacle[] {
  const at = (across: number, y: number): Spot => [x + Math.cos(turn) * across, y, z + Math.sin(turn) * across];
  const bends = [at(-wide, -4), at(-wide * 0.9, high * 0.62), at(-wide * 0.52, high), at(wide * 0.52, high), at(wide * 0.9, high * 0.62), at(wide, -4)];
  return bends.slice(1).map((b, i) => ({ a: bends[i]!, b, r: i === 2 ? r * 0.95 : r }));
}
/** Each arch is this many obstacles, from one foot to the other. */
export const ARCH_PARTS = 5;

export const ARCHES: readonly Obstacle[] = [
  ...arch(-120, 60, 0.5, 34, 46, 9),
  ...arch(105, 95, 2.2, 36, 50, 10),
  ...arch(75, -165, 1.2, 32, 42, 9),
  ...arch(-190, -60, -0.9, 36, 52, 10),
  ...arch(60, 300, 0.1, 34, 44, 9),
];

const stack = (x: number, z: number, high: number, r: number): Obstacle => ({ a: [x, -4, z], b: [x, high - r, z], r });
export const STACKS: readonly Obstacle[] = [
  stack(-30, 140, 52, 9), stack(-10, 160, 34, 7), stack(140, -40, 60, 10), stack(-150, -160, 44, 9), stack(-168, -142, 30, 7),
  stack(300, 130, 56, 10), stack(-270, 20, 48, 8), stack(220, -260, 64, 11), stack(240, -244, 38, 8), stack(-180, 330, 50, 9),
];

/** Hot-air balloons. They stay where they are. */
const balloon = (x: number, y: number, z: number): Obstacle => ({ a: [x, y, z], b: [x, y, z], r: 13 });
export const BALLOONS: readonly Obstacle[] = [
  balloon(-90, 105, -90), balloon(130, 120, 30), balloon(-140, 95, 200), balloon(40, 135, 210), balloon(285, 100, -30), balloon(10, 90, -310),
];
/** The basket hangs this far under the middle of its balloon. */
export const BASKET = { down: 19, r: 2.6 } as const;
const baskets: Obstacle[] = BALLOONS.map(({ a: [x, y, z] }) => ({ a: [x, y - BASKET.down, z], b: [x, y - 12, z], r: BASKET.r }));

/** A lighthouse on a hilltop. `y` is the ground it's on. */
export const LIGHTHOUSE = { x: -54, y: groundAt(-54, 269), z: 269, tower: 25, r: 5.2 } as const;
const lighthouse: Obstacle = { a: [LIGHTHOUSE.x, LIGHTHOUSE.y, LIGHTHOUSE.z], b: [LIGHTHOUSE.x, LIGHTHOUSE.y + LIGHTHOUSE.tower + 4, LIGHTHOUSE.z], r: LIGHTHOUSE.r };

/** A giant fire hydrant, on the big island in the middle. `turn` is which way its spouts point. */
export const HYDRANT = { x: 57, y: groundAt(57, -10) - 2, z: -10, turn: 0.6, high: 21, r: 8.6, spout: { y: 14, out: 9.5, r: 4 } } as const;
const { spout } = HYDRANT;
const spoutEnd = (turn: number): Spot => [HYDRANT.x + Math.cos(turn) * spout.out, HYDRANT.y + spout.y, HYDRANT.z + Math.sin(turn) * spout.out];
const hydrant: Obstacle[] = [
  { a: [HYDRANT.x, HYDRANT.y, HYDRANT.z], b: [HYDRANT.x, HYDRANT.y + HYDRANT.high, HYDRANT.z], r: HYDRANT.r },
  { a: spoutEnd(HYDRANT.turn), b: spoutEnd(HYDRANT.turn + Math.PI), r: spout.r },
];

/**
 * Palm trees, a few to a beach, each leaning out over the water. Only the trunks are solid, up to where the leaves
 * begin. Leaves are soft.
 */
export const PALM_R = 1.5;
export const PALMS: readonly Obstacle[] = ISLANDS.flatMap((i, n) =>
  [0, 0.34, 2.1, 3.7, 4.05].slice(0, i.wide > 70 ? 5 : 3).map((turn, k): Obstacle => {
    const a = turn + n * 1.3;
    const out = i.wide - 8 - (k % 2) * 5;
    const high = 11.5 + ((n * 3 + k * 5) % 4) * 1.2;
    const [x, z] = [i.x + Math.cos(a) * out, i.z + Math.sin(a) * out];
    return { a: [x, groundAt(x, z), z], b: [x + Math.cos(a) * 3, groundAt(x, z) + high, z + Math.sin(a) * 3], r: PALM_R };
  }));

/** Big puffy clouds low enough to hide in: nothing in them is solid, and nothing solid is in them. */
export const HIDEOUTS: readonly (readonly [x: number, y: number, z: number, size: number, turn: number])[] = [
  [-50, 92, 115, 3, 0.3], [150, 88, -130, 3.2, 1.4], [-215, 96, 20, 3, 2.2], [215, 92, 60, 3.2, 0.8], [-20, 84, -150, 3, 2.9], [-250, 92, 210, 3.2, 1.9], [120, 86, 250, 3, 0.1], [300, 86, -230, 3.2, 1.1],
];

export const world: World = {
  radius: 560,
  ceiling: 190,
  groundAt,
  obstacles: [...ARCHES, ...STACKS, ...BALLOONS, ...baskets, lighthouse, ...hydrant, ...PALMS],
  start: { out: 400, high: 78 },
};
