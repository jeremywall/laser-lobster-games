/**
 * The hotel's ground floor: its walls, its furniture, the driveway with the van, and the sums for
 * walking round it and shining beams across it. The server and the browser both use it.
 *
 * Seen from above, x runs across and z runs up and down (north is +z). The front door is in the
 * south wall, with the van outside. The lobby is inside it, with the lounge to the west and the
 * library to the east. A hallway runs right across, and north of it are the game room, the music
 * room and the laundry. Every room has at least two ways in.
 */
import { BEAM_RANGE, FLUSH_RANGE, SHINE_ANGLE } from './tuning.ts';
import type { Fragile } from './tuning.ts';

/** The hotel is x = ±WIDE, from FRONT (the front wall) to BACK. The driveway goes south to ROAD. */
export const WIDE = 22;
export const BACK = 16;
export const FRONT = -16;
export const ROAD = -27;
export const WALL = 0.6;
export const WALL_HEIGHT = 4;
export const DOOR_HEIGHT = 3;
export const RADIUS = 0.5;
/** The driveway is this wide either side of the front door, between the hedges. */
export const DRIVE = 9;

export type RoomId = 'drive' | 'lobby' | 'lounge' | 'library' | 'hall' | 'games' | 'music' | 'laundry';
export interface Room { id: RoomId; name: string; x0: number; x1: number; z0: number; z1: number }

export const rooms: Room[] = [
  { id: 'lobby', name: 'Lobby', x0: -8, x1: 8, z0: FRONT, z1: -3 },
  { id: 'lounge', name: 'Lounge', x0: -WIDE, x1: -8, z0: FRONT, z1: -3 },
  { id: 'library', name: 'Library', x0: 8, x1: WIDE, z0: FRONT, z1: -3 },
  { id: 'hall', name: 'Hallway', x0: -WIDE, x1: WIDE, z0: -3, z1: 2 },
  { id: 'games', name: 'Game room', x0: -WIDE, x1: -8, z0: 2, z1: BACK },
  { id: 'music', name: 'Music room', x0: -8, x1: 8, z0: 2, z1: BACK },
  { id: 'laundry', name: 'Laundry', x0: 8, x1: WIDE, z0: 2, z1: BACK },
  { id: 'drive', name: 'Driveway', x0: -DRIVE, x1: DRIVE, z0: ROAD, z1: FRONT },
];

export function roomAt(x: number, z: number): Room {
  return rooms.find((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) ?? rooms[rooms.length - 1]!;
}

export type Kind =
  | 'wall' | 'hedge' | 'van' | 'fireplace' | 'stand'
  // Furniture ghosts hide in.
  | 'desk' | 'clock' | 'luggage' | 'plant' | 'sofa' | 'armchair' | 'cabinet' | 'bookcase' | 'globe'
  | 'pingpong' | 'arcade' | 'toybox' | 'piano' | 'drum' | 'wardrobe' | 'washers' | 'hamper' | 'table';

export interface Solid {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  h: number;
  kind: Kind;
}

const box = (kind: Kind, x: number, z: number, w: number, d: number, h: number): Solid => ({
  x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h, kind,
});

/** A doorway: its middle, how wide it is, and whether its wall runs across (else up). */
export interface Door { x: number; z: number; wide: number; across: boolean }
export const doors: Door[] = [
  { x: 0, z: FRONT, wide: 5, across: true },
  // Off the south side of the hallway.
  { x: -16, z: -3, wide: 4, across: true }, { x: 0, z: -3, wide: 6, across: true }, { x: 16, z: -3, wide: 4, across: true },
  // Off the north side.
  { x: -17, z: 2, wide: 4, across: true }, { x: 0, z: 2, wide: 4.5, across: true }, { x: 17, z: 2, wide: 4, across: true },
  // Between the rooms.
  { x: -8, z: -9.5, wide: 4, across: false }, { x: 8, z: -9.5, wide: 4, across: false },
  { x: -8, z: 10.5, wide: 4, across: false }, { x: 8, z: 10.5, wide: 4, across: false },
];

/** A wall's pieces: what's left between its doorways. `at` is where it is on the other axis. */
function wall(across: boolean, at: number, from: number, to: number): Solid[] {
  const gaps = doors
    .filter((d) => d.across === across && (across ? d.z : d.x) === at)
    .map((d) => [across ? d.x : d.z, d.wide / 2] as const)
    .filter(([mid]) => mid > from && mid < to)
    .sort((a, b) => a[0] - b[0]);
  const edges = [from, ...gaps.flatMap(([mid, half]) => [mid - half, mid + half]), to];
  return Array.from({ length: edges.length / 2 }, (_, i) => {
    const [a, b] = [edges[i * 2]!, edges[i * 2 + 1]!];
    return across
      ? box('wall', (a + b) / 2, at, b - a, WALL, WALL_HEIGHT)
      : box('wall', at, (a + b) / 2, WALL, b - a, WALL_HEIGHT);
  });
}

export const walls: Solid[] = [
  ...[FRONT, -3, 2].flatMap((z) => wall(true, z, -WIDE, WIDE)),
  ...[-8, 8].flatMap((x) => [...wall(false, x, FRONT, -3), ...wall(false, x, 2, BACK)]),
];

/** The furniture ghosts hide in. A hiding place is known by its number in this list. */
export const hides: Solid[] = [
  // Lobby
  box('desk', 6, -5.3, 3.4, 1.2, 1.15),
  box('clock', -7.1, -3.9, 1.2, 1.2, 2.8),
  box('luggage', -6.4, -14.9, 2.6, 1.6, 1.6),
  box('plant', 6.9, -14.9, 1.6, 1.6, 1.9),
  // Lounge
  box('sofa', -15, -8.5, 3.6, 1.4, 1.1),
  box('armchair', -18, -12.8, 1.5, 1.5, 1.2),
  box('cabinet', -10.6, -15.1, 2.8, 1.2, 2.2),
  // Library
  box('bookcase', 13, -12.2, 5, 1, 2.6),
  box('bookcase', 18.7, -8, 1, 4.6, 2.6),
  box('desk', 12.4, -6.6, 2.4, 1.2, 1.1),
  box('globe', 21.1, -14.8, 1.8, 1.8, 1.7),
  // Hallway
  box('cabinet', -8, 1.1, 2.6, 1.2, 1.2),
  box('plant', 8, -2.1, 1.2, 1.2, 1.7),
  box('wardrobe', -21.4, -0.5, 1.2, 2, 2.5),
  // Game room
  box('pingpong', -15, 9.6, 4, 2.2, 1),
  box('arcade', -21.3, 12.4, 1.4, 2.2, 2.2),
  box('toybox', -9.5, 3, 2.4, 1.4, 1),
  // Music room
  box('piano', 0, 12, 3, 2.2, 1.6),
  box('drum', -6.7, 3.3, 2, 2, 1.5),
  box('wardrobe', 6.5, 15.4, 2.4, 1.2, 2.5),
  // Laundry
  box('washers', 18, 15.3, 5, 1.4, 1.3),
  box('hamper', 9.3, 3.3, 2, 2, 1.4),
  box('table', 14.5, 8.8, 3.2, 1.5, 1),
  box('cabinet', 21.3, 7, 1.4, 3, 2.3),
];

/** Little stands with something breakable on top. Nothing hides in them. */
const STAND = 0.95;
const stands: Solid[] = [
  [3.8, -15.1], [-11.9, -4], [9.2, -4.2], [-12, 1.3], [11.5, 1.3], [4.2, 3], [12.6, 3],
].map(([x, z]) => box('stand', x!, z!, 0.8, 0.8, STAND));

/**
 * Everything that can break. `y` is what it stands on, or what it hangs from. Each is known by its number in this
 * list.
 */
export const fragiles: { kind: Fragile; x: number; y: number; z: number }[] = [
  { kind: 'chandelier', x: 0, y: 5, z: -9.5 },
  // On the stands, in the same order.
  ...stands.map((s, i) => ({ kind: i === 1 ? 'lamp' as const : 'vase' as const, ...middle(s), y: STAND })),
  // On the furniture.
  { kind: 'lamp', x: 7.3, y: 1.15, z: -5.3 },
  { kind: 'lamp', x: 13.3, y: 1.1, z: -6.6 },
  { kind: 'lamp', x: 1.1, y: 1.6, z: 12.6 },
  { kind: 'plates', x: -8.7, y: 1.2, z: 1.1 },
  { kind: 'plates', x: -16.2, y: 0.84, z: 9.1 },
  { kind: 'plates', x: 15.7, y: 1, z: 8.8 },
  { kind: 'plates', x: 16.4, y: 1.3, z: 15.3 },
];

export const van: Solid = box('van', -5.4, -21, 5, 2.4, 2.4);
/** Where the lunchbox traps wait, beside the van. */
export const trapHomes: { x: number; z: number }[] = [{ x: -1.8, z: -20.1 }, { x: -1.8, z: -21.9 }];
/** Where the crew starts, facing the front door. */
export const starts: { x: number; z: number }[] = [0, 1, 2, 3].map((i) => ({ x: 0.4 + i * 1.5, z: -20.6 }));

export const solids: Solid[] = [
  ...walls,
  ...hides,
  ...stands,
  box('fireplace', -21.4, -9, 1.2, 3.2, WALL_HEIGHT),
  van,
  // Hedges either side of the driveway, all the way to the hotel's corners.
  ...[-1, 1].map((side) => box('hedge', side * (DRIVE + WIDE) / 2, (FRONT + ROAD) / 2 - WALL / 4, WIDE - DRIVE, FRONT - ROAD - WALL / 2, 1.8)),
];
/** What stops a beam: only walls and the hedges. Ghosts float above the furniture. */
const beamStops = solids.filter((s) => s.kind === 'wall' || s.kind === 'hedge');

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
/** The short way round from one angle to another. */
export const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
export function middle(s: Solid): { x: number; z: number } {
  return { x: (s.x0 + s.x1) / 2, z: (s.z0 + s.z1) / 2 };
}

function pushOutOf(list: readonly Solid[], b: { x: number; z: number }, radius: number): void {
  for (const s of list) {
    const nearX = clamp(b.x, s.x0, s.x1);
    const nearZ = clamp(b.z, s.z0, s.z1);
    const dx = b.x - nearX;
    const dz = b.z - nearZ;
    const distance = Math.hypot(dx, dz);
    if (distance >= radius) continue;
    if (distance > 0) {
      b.x = nearX + (dx / distance) * radius;
      b.z = nearZ + (dz / distance) * radius;
      continue;
    }
    // Right inside: leave by the closest side.
    const exits: [number, number, number][] = [
      [b.x - s.x0, -1, 0], [s.x1 - b.x, 1, 0], [b.z - s.z0, 0, -1], [s.z1 - b.z, 0, 1],
    ];
    const [depth, nx, nz] = exits.reduce((a, c) => (c[0] < a[0] ? c : a));
    b.x += nx * (depth + radius);
    b.z += nz * (depth + radius);
  }
  b.x = clamp(b.x, -WIDE + radius, WIDE - radius);
  b.z = clamp(b.z, ROAD + radius, BACK - radius);
}

/** Moves someone, or a sliding trap, out of anything solid and back inside the grounds. */
export const pushOut = (b: { x: number; z: number }, radius = RADIUS) => pushOutOf(solids, b, radius);
/** A held ghost floats over the furniture, but the beams can't pull it through a wall. */
export const pushOutOfWalls = (b: { x: number; z: number }, radius = RADIUS) => pushOutOf(beamStops, b, radius);

/** How far along a line it enters a box, from 0 to 1, or null if it misses. It clips the line to the box one axis at a time. */
function entersAt(ax: number, az: number, bx: number, bz: number, s: Solid): number | null {
  let t0 = 0;
  let t1 = 1;
  for (const [from, change, low, high] of [[ax, bx - ax, s.x0, s.x1], [az, bz - az, s.z0, s.z1]] as const) {
    if (Math.abs(change) < 1e-9) {
      if (from <= low || from >= high) return null;
      continue;
    }
    let a = (low - from) / change;
    let b = (high - from) / change;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 >= t1) return null;
  }
  return t0;
}

/** Whether a wall is in the way of a straight line between two spots. */
export const wallBetween = (ax: number, az: number, bx: number, bz: number) =>
  beamStops.some((s) => entersAt(ax, az, bx, bz, s) !== null);

/**
 * Where a beam that isn't locked on goes. It catches on the furniture you point at (roughly), so
 * two people shining at one sofa meet there; otherwise it runs until a wall stops it.
 */
export function shine(x: number, z: number, aim: number): { x: number; z: number; hide: number | null } {
  let best: number | null = null;
  let bestOff = SHINE_ANGLE;
  hides.forEach((s, i) => {
    const near = { x: clamp(x, s.x0, s.x1), z: clamp(z, s.z0, s.z1) };
    const far = Math.hypot(near.x - x, near.z - z);
    if (far > FLUSH_RANGE) return;
    const mid = middle(s);
    // How far off the furniture's nearest edge the beam points.
    const corners = [[s.x0, s.z0], [s.x1, s.z0], [s.x0, s.z1], [s.x1, s.z1]]
      .map(([cx, cz]) => angleTo(Math.atan2(mid.x - x, mid.z - z), Math.atan2(cx! - x, cz! - z)));
    const off = angleTo(Math.atan2(mid.x - x, mid.z - z), aim);
    const miss = Math.max(0, Math.min(...corners) - off, off - Math.max(...corners)) + far * 0.004;
    if (miss < bestOff && !wallBetween(x, z, mid.x, mid.z)) [best, bestOff] = [i, miss];
  });
  if (best !== null) return { ...middle(hides[best]!), hide: best };
  const dx = Math.sin(aim) * BEAM_RANGE;
  const dz = Math.cos(aim) * BEAM_RANGE;
  let t = 1;
  for (const s of beamStops) t = Math.min(t, entersAt(x, z, x + dx, z + dz, s) ?? 1);
  if (Math.abs(dx) > 1e-9) t = Math.min(t, (Math.sign(dx) * WIDE - x) / dx);
  if (Math.abs(dz) > 1e-9) t = Math.min(t, ((dz > 0 ? BACK : ROAD) - z) / dz);
  return { x: x + dx * Math.max(0, t), z: z + dz * Math.max(0, t), hide: null };
}

/** Where two lines cross, or null. Touching right at an end doesn't count. */
export function crossing(
  a: { x: number; z: number }, a2: { x: number; z: number }, b: { x: number; z: number }, b2: { x: number; z: number },
): { x: number; z: number } | null {
  const ax = a2.x - a.x;
  const az = a2.z - a.z;
  const bx = b2.x - b.x;
  const bz = b2.z - b.z;
  const d = ax * bz - az * bx;
  if (Math.abs(d) < 1e-9) return null;
  const t = ((b.x - a.x) * bz - (b.z - a.z) * bx) / d;
  const u = ((b.x - a.x) * az - (b.z - a.z) * ax) / d;
  if (t < 0.02 || t > 0.98 || u < 0.02 || u > 0.98) return null;
  return { x: a.x + ax * t, z: a.z + az * t };
}

/** How far someone is from the side of the van. */
export const vanDistance = (p: { x: number; z: number }) =>
  Math.hypot(p.x - clamp(p.x, van.x0, van.x1), p.z - clamp(p.z, van.z0, van.z1));

/** How far a camera can go from (x, y, z) up and back toward (tx, ty, tz) before something is in its way, from 0 to 1. */
export function clearRun(x: number, y0: number, z: number, tx: number, ty: number, tz: number, room = 0.25): number {
  const steps = 32;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const y = y0 + (ty - y0) * t;
    const px = x + (tx - x) * t;
    const pz = z + (tz - z) * t;
    const outside = Math.abs(px) > WIDE - room || pz > BACK - room || pz < ROAD + room;
    const inside = solids.some((s) => y < s.h + room && px > s.x0 - room && px < s.x1 + room && pz > s.z0 - room && pz < s.z1 + room);
    if (outside || inside) return (i - 1) / steps;
  }
  return 1;
}
