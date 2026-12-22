import { DOOR_REACH, PLAYER_RADIUS } from './tuning.ts';

/**
 * The haunted house: eight rooms round a grand hall, joined by doorways, with a front door in every outside
 * room and a locked vault in the middle of the hall. The middle of the hall is [0, 0], x goes right and z comes toward the camera. Turn the house halfway
 * round and its walls and doors are the same, so opposite doors are equally good. What you can use in it
 * (levers, ropes, switches and floor plates) is in things.ts.
 */

export interface Spot { x: number; z: number }
/** Something solid, as a box on the ground. */
export interface Block { x0: number; z0: number; x1: number; z1: number }

/** Half the inside of the house. */
export const HALF_X = 12.5;
export const HALF_Z = 8.5;
export const WALL_THICK = 0.3;
/** Where the walls between rooms run: at x = ±WALL_X and z = ±WALL_Z. */
export const WALL_X = 4.2;
export const WALL_Z = 2.9;

export const angleTo = (from: number, to: number) => {
  const turn = (to - from) % (Math.PI * 2);
  return turn > Math.PI ? turn - Math.PI * 2 : turn < -Math.PI ? turn + Math.PI * 2 : turn;
};
export const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

// --- Walls and doorways ---

/** A gap in a wall: `along` is the middle of it on the wall's own line. */
interface Gap { along: number; wide: number }

function wallPieces(vertical: boolean, at: number, half: number, gaps: readonly Gap[]): Block[] {
  const pieces: Block[] = [];
  let from = -half;
  const add = (to: number) => {
    const [near, far] = [at - WALL_THICK / 2, at + WALL_THICK / 2];
    pieces.push(vertical ? { x0: near, x1: far, z0: from, z1: to } : { x0: from, x1: to, z0: near, z1: far });
  };
  for (const gap of gaps) {
    add(gap.along - gap.wide / 2);
    from = gap.along + gap.wide / 2;
  }
  add(half);
  return pieces;
}

const UPRIGHT: readonly [number, readonly Gap[]][] = [
  [-WALL_X, [{ along: -5, wide: 2.4 }, { along: 0, wide: 2.6 }, { along: 6.4, wide: 2.4 }]],
  [WALL_X, [{ along: -6.4, wide: 2.4 }, { along: 0, wide: 2.6 }, { along: 5, wide: 2.4 }]],
];
/** The gaps the bookcases fill, in the walls between the library and music room, and the bedroom and playroom. */
const PASSAGE_WIDE = 1.6;
const PASSAGES: readonly Spot[] = [{ x: -5.7, z: -WALL_Z }, { x: 5.7, z: WALL_Z }];
const passageGaps = (z: number): Gap[] => PASSAGES.filter((p) => p.z === z).map((p) => ({ along: p.x, wide: PASSAGE_WIDE }));

const ACROSS: readonly [number, readonly Gap[]][] = [
  [-WALL_Z, [{ along: -10.2, wide: 2.4 }, { along: 0, wide: 3 }, { along: 7.2, wide: 2.4 }]],
  [WALL_Z, [{ along: -7.2, wide: 2.4 }, { along: 0, wide: 3 }, { along: 10.2, wide: 2.4 }]],
];

/** The walls between the rooms. The outside ones are just the edge of the house. */
export const walls: readonly Block[] = [
  ...UPRIGHT.flatMap(([at, gaps]) => wallPieces(true, at, HALF_Z, gaps)),
  ...ACROSS.flatMap(([at, gaps]) => wallPieces(false, at, HALF_X, [...gaps, ...passageGaps(at)].sort((a, b) => a.along - b.along))),
];
/** The middle of every doorway between two rooms, not counting the secret passages. */
export const doorways: readonly Spot[] = [
  ...UPRIGHT.flatMap(([x, gaps]) => gaps.map((g) => ({ x, z: g.along }))),
  ...ACROSS.flatMap(([z, gaps]) => gaps.map((g) => ({ x: g.along, z }))),
];

// --- The vault, and what opens and shuts ---

/** The outside of the vault. */
export const VAULT: Block = { x0: -1.6, x1: 1.6, z0: -1.15, z1: 1.15 };
const VAULT_THICK = 0.2;
const GATE_HALF = 0.9;
export const vaultWalls: readonly Block[] = [
  { x0: VAULT.x0, x1: VAULT.x0 + VAULT_THICK, z0: VAULT.z0, z1: VAULT.z1 },
  { x0: VAULT.x1 - VAULT_THICK, x1: VAULT.x1, z0: VAULT.z0, z1: VAULT.z1 },
  ...[VAULT.z0, VAULT.z1 - VAULT_THICK].flatMap((z0) => [
    { x0: VAULT.x0, x1: -GATE_HALF, z0, z1: z0 + VAULT_THICK },
    { x0: GATE_HALF, x1: VAULT.x1, z0, z1: z0 + VAULT_THICK },
  ]),
];
/** The vault's two gates, on the sides nearest the floor plates' rooms. They open together. */
export const gates: readonly Block[] = [VAULT.z0, VAULT.z1 - VAULT_THICK].map((z0) => ({ x0: -GATE_HALF, x1: GATE_HALF, z0, z1: z0 + VAULT_THICK }));
/** The bookcases that fill the secret passages while they're shut. */
export const bookcases: readonly Block[] = PASSAGES.map(({ x, z }) => ({
  x0: x - PASSAGE_WIDE / 2, x1: x + PASSAGE_WIDE / 2, z0: z - 0.35, z1: z + 0.35,
}));

/** What's open just now: the vault, and each secret passage. */
export interface Openings { vault: boolean; passages: readonly boolean[] }
export const ALL_SHUT: Openings = { vault: false, passages: [false, false] };

export const inside = (at: Spot, b: Block) => at.x >= b.x0 && at.x <= b.x1 && at.z >= b.z0 && at.z <= b.z1;

/** What's in the way of someone here because it's shut. The gates never stop anyone who's inside the vault, so they can walk out. */
function shutFor(at: Spot, openings: Openings): Block[] {
  const shut = bookcases.filter((_, i) => !openings.passages[i]);
  return openings.vault || inside(at, VAULT) ? shut : [...shut, ...gates];
}

// --- Rooms and furniture ---

export type RoomId = 'library' | 'dining' | 'bathroom' | 'music' | 'hall' | 'bedroom' | 'greenhouse' | 'kitchen' | 'playroom';
export interface Room extends Block { id: RoomId }

const COLUMNS = [-HALF_X, -WALL_X, WALL_X, HALF_X] as const;
const ROWS = [-HALF_Z, -WALL_Z, WALL_Z, HALF_Z] as const;
const ROOMS: readonly (readonly RoomId[])[] = [
  ['library', 'dining', 'bathroom'],
  ['music', 'hall', 'bedroom'],
  ['greenhouse', 'kitchen', 'playroom'],
];
export const rooms: readonly Room[] = ROOMS.flatMap((row, r) => row.map((id, c) => ({
  id, x0: COLUMNS[c]!, x1: COLUMNS[c + 1]!, z0: ROWS[r]!, z1: ROWS[r + 1]!,
})));

/** Which room a spot is in. */
export const roomAt = (at: Spot): RoomId => (rooms.find((r) => inside(at, r)) ?? rooms[4]!).id;

export type FurnitureKind =
  | 'bookcase' | 'diningTable' | 'bathtub' | 'plant' | 'piano' | 'bed' | 'clock' | 'planter' | 'island' | 'counter'
  | 'toyShelf' | 'trainTable';
export interface Furniture extends Block { kind: FurnitureKind }

export const furniture: readonly Furniture[] = [
  { kind: 'bookcase', x0: -12.5, x1: -11.75, z0: -8.1, z1: -4.6 },
  { kind: 'bookcase', x0: -8.4, x1: -6.1, z0: -5.6, z1: -4.95 },
  { kind: 'diningTable', x0: -1.5, x1: 1.5, z0: -5.9, z1: -4.8 },
  { kind: 'bathtub', x0: 9.5, x1: 11.9, z0: -4.2, z1: -3.05 },
  { kind: 'plant', x0: 11.75, x1: 12.5, z0: -8.5, z1: -7.75 },
  { kind: 'piano', x0: -8.9, x1: -7.1, z0: -0.9, z1: 0.7 },
  { kind: 'clock', x0: 3.05, x1: 3.95, z0: -2.75, z1: -2.15 },
  { kind: 'bed', x0: 7.1, x1: 8.9, z0: -0.9, z1: 1.3 },
  { kind: 'planter', x0: -11.9, x1: -9.5, z0: 3.05, z1: 4.2 },
  { kind: 'plant', x0: -12.5, x1: -11.75, z0: 7.75, z1: 8.5 },
  { kind: 'island', x0: -1.5, x1: 1.5, z0: 4.8, z1: 5.9 },
  { kind: 'counter', x0: -4.05, x1: -2.2, z0: 7.75, z1: 8.5 },
  { kind: 'trainTable', x0: 6.1, x1: 8.4, z0: 4.95, z1: 5.6 },
  { kind: 'toyShelf', x0: 11.75, x1: 12.5, z0: 4.6, z1: 8.1 },
];

/** Everything that's always solid. */
export const blocks: readonly Block[] = [...walls, ...vaultWalls, ...furniture];

// --- Front doors ---

export interface Door extends Spot {
  /** Which way is in: from the door into the room. */
  yaw: number;
  /** Where the door itself is, in the outside wall. The spot is the middle of the mat inside it. */
  wall: Spot;
}

const MAT_IN = 1.15;
const frontDoor = (x: number, z: number): Door => {
  const side = Math.abs(x) === HALF_X;
  const [inX, inZ] = side ? [-Math.sign(x), 0] : [0, -Math.sign(z)];
  return { x: x + inX * MAT_IN, z: z + inZ * MAT_IN, yaw: Math.atan2(inX, inZ), wall: { x, z } };
};
/** Clockwise from the top left. */
export const doors: readonly Door[] = [
  frontDoor(-8.6, -HALF_Z), frontDoor(0, -HALF_Z), frontDoor(8.6, -HALF_Z), frontDoor(HALF_X, 0),
  frontDoor(8.6, HALF_Z), frontDoor(0, HALF_Z), frontDoor(-8.6, HALF_Z), frontDoor(-HALF_X, 0),
];
/** Which doors are used with this many players, spread out round the house. */
const SEATS: Record<number, readonly number[]> = {
  1: [7], 2: [7, 3], 3: [0, 2, 5], 4: [0, 2, 4, 6], 5: [0, 2, 4, 6, 1], 6: [0, 2, 4, 6, 1, 5],
  7: [0, 2, 4, 6, 1, 5, 3], 8: [0, 1, 2, 3, 4, 5, 6, 7],
};
/** The door of each player, by number in `doors`. */
export const doorsFor = (players: number): readonly number[] => SEATS[clamp(players, 1, doors.length)]!;

export const isHome = (at: Spot, door: Spot) => Math.hypot(at.x - door.x, at.z - door.z) <= DOOR_REACH;

// --- Bumping into things ---

/** How far a spot is from a box, or 0 inside it. */
export const awayFrom = (at: Spot, b: Block) =>
  Math.hypot(at.x - clamp(at.x, b.x0, b.x1), at.z - clamp(at.z, b.z0, b.z1));

/** Moves a circle out of any walls and furniture it's in, and out of anything that's shut. */
export function pushOut(at: Spot, openings: Openings, radius = PLAYER_RADIUS): void {
  const solid = [...blocks, ...shutFor(at, openings)];
  // Twice, for corners where being pushed out of one thing puts you in another.
  for (let i = 0; i < 2; i++) {
    for (const b of solid) {
      const dx = at.x - clamp(at.x, b.x0, b.x1);
      const dz = at.z - clamp(at.z, b.z0, b.z1);
      const far = Math.hypot(dx, dz);
      if (far >= radius) continue;
      if (far > 1e-9) {
        at.x += (dx / far) * (radius - far);
        at.z += (dz / far) * (radius - far);
        continue;
      }
      // Right inside: out of the nearest side.
      const outs = [b.x0 - radius - at.x, b.x1 + radius - at.x, b.z0 - radius - at.z, b.z1 + radius - at.z];
      const least = outs.reduce((best, o) => (Math.abs(o) < Math.abs(best) ? o : best));
      if (outs.indexOf(least) < 2) at.x += least;
      else at.z += least;
    }
    at.x = clamp(at.x, radius - HALF_X, HALF_X - radius);
    at.z = clamp(at.z, radius - HALF_Z, HALF_Z - radius);
  }
}

/** Slides a circle this far, stopping at walls and furniture. Short steps, so it can't skip through a wall. */
export function slide(at: Spot, dx: number, dz: number, openings: Openings, radius = PLAYER_RADIUS): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2));
  for (let i = 0; i < steps; i++) {
    at.x += dx / steps;
    at.z += dz / steps;
    pushOut(at, openings, radius);
  }
}

// --- How far it is to walk ---

/** Squares of the floor, for measuring walks. */
const CELL = 0.5;
const WIDE = Math.round((HALF_X * 2) / CELL) - 1;
const DEEP = Math.round((HALF_Z * 2) / CELL) - 1;
const cellAt = (i: number): Spot => ({ x: ((i % WIDE) + 1) * CELL - HALF_X, z: (Math.floor(i / WIDE) + 1) * CELL - HALF_Z });
const cellOf = ({ x, z }: Spot) =>
  clamp(Math.round((x + HALF_X) / CELL) - 1, 0, WIDE - 1) + clamp(Math.round((z + HALF_Z) / CELL) - 1, 0, DEEP - 1) * WIDE;
/** Which squares can be walked on, for each mix of what's open. */
const floors = new Map<string, boolean[]>();
function floorWith({ vault, passages }: Openings): boolean[] {
  const key = [vault, ...passages].join();
  let open = floors.get(key);
  if (!open) {
    const solid = [...blocks, ...(vault ? [] : gates), ...bookcases.filter((_, i) => !passages[i])];
    open = Array.from({ length: WIDE * DEEP }, (_, i) => solid.every((b) => awayFrom(cellAt(i), b) >= PLAYER_RADIUS - 0.05));
    floors.set(key, open);
  }
  return open;
}
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** How far it is to walk from one spot to everywhere else, with these things open. */
export interface Walks {
  /** Infinity where nobody can go. */
  to(at: Spot): number;
  /** The squares to walk through on the way there, first to last, or none if there's no way. */
  path(at: Spot): Spot[];
}

export function walksFrom(from: Spot, openings: Openings = ALL_SHUT): Walks {
  const open = floorWith(openings);
  const far = new Array<number>(WIDE * DEEP).fill(Infinity);
  const cameFrom = new Int32Array(WIDE * DEEP).fill(-1);
  const start = cellOf(from);
  far[start] = 0;
  let edge = [start];
  while (edge.length > 0) {
    const next = new Set<number>();
    for (const i of edge) {
      const c = i % WIDE;
      const r = Math.floor(i / WIDE);
      for (const [dc, dr] of STEPS) {
        if (c + dc < 0 || c + dc >= WIDE || r + dr < 0 || r + dr >= DEEP) continue;
        const j = i + dc + dr * WIDE;
        // No cutting corners.
        if (!open[j] || (dc && dr && !(open[i + dc] && open[i + dr * WIDE]))) continue;
        const walk = far[i]! + Math.hypot(dc, dr) * CELL;
        if (walk >= far[j]! - 1e-9) continue;
        far[j] = walk;
        cameFrom[j] = i;
        next.add(j);
      }
    }
    edge = [...next];
  }
  /** The square a spot is in, or the best one beside it if that's right up against something. */
  const nearest = (at: Spot): number => {
    const i = cellOf(at);
    if (far[i]! < Infinity) return i;
    const beside = STEPS.map(([dc, dr]) => cellOf({ x: cellAt(i).x + dc * CELL, z: cellAt(i).z + dr * CELL }));
    return beside.reduce((best, j) => (far[j]! < far[best]! ? j : best), i);
  };
  return {
    to: (at) => far[nearest(at)]!,
    path(at) {
      const way: Spot[] = [];
      const end = nearest(at);
      if (far[end] === Infinity) return way;
      for (let i = end; i !== start && i >= 0; i = cameFrom[i]!) way.unshift(cellAt(i));
      return way;
    },
  };
}

const doorWalks = new Map<number, Walks>();
/** How far it is to walk from front door number `door` to a spot, with everything shut. */
export function walkFrom(door: number, to: Spot): number {
  let walks = doorWalks.get(door);
  if (!walks) doorWalks.set(door, (walks = walksFrom(doors[door]!)));
  return walks.to(to);
}

/** Whether there's this much clear floor round a spot, with everything shut. */
export const isClear = (at: Spot, room: number) =>
  Math.abs(at.x) <= HALF_X - room && Math.abs(at.z) <= HALF_Z - room
  && [...blocks, ...gates, ...bookcases].every((b) => awayFrom(at, b) >= room);

/** Every spot treasure can start at: a grid of the clear floor outside the vault, away from the front doors. */
export function treasureSpots(fromDoor: number): Spot[] {
  const spots: Spot[] = [];
  for (let x = -Math.floor(HALF_X); x <= HALF_X; x++) {
    for (let z = -Math.floor(HALF_Z); z <= HALF_Z; z++) {
      const at = { x, z };
      if (isClear(at, 0.7) && !inside(at, VAULT) && doors.every((d) => Math.hypot(d.x - x, d.z - z) >= fromDoor)) spots.push(at);
    }
  }
  return spots;
}
