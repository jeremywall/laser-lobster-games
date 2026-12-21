/**
 * The museum: three connected halls, where everything in them stands, and the flashlight's beam.
 * The server and the browser both use it, so they agree on what's lit and what's hidden.
 *
 * Seen from above, x runs across and z runs up and down (north is +z). The art gallery is the
 * whole south half, the dinosaur hall is north-west and the Egyptian room north-east. Each hall
 * has doorways to the other two, so there's always another way round.
 */

/** The museum's outside walls are at x = ±HALL_X and z = ±HALL_Z. */
export const HALL_X = 32;
export const HALL_Z = 27;
export const WALL_HEIGHT = 7;
export const RADIUS = 0.6;

/** How far the flashlight reaches, and half the beam's width, in radians. */
export const BEAM_RANGE = 18;
export const BEAM_ANGLE = 0.42;
/** A statue counts as lit if any of it is in the beam, not just its middle. */
const BODY = 0.45;

export type Kind =
  | 'stand' | 'wall' | 'pillar' | 'case'
  /** The art gallery's free-standing walls of paintings. */
  | 'panel'
  /** The dinosaur hall's skeletons on their rocks, and its planters. */
  | 'bones' | 'fern'
  /** The Egyptian room's things. */
  | 'column' | 'coffin' | 'obelisk' | 'pyramid';

export interface Solid {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  h: number;
  kind: Kind;
}

const box = (x: number, z: number, w: number, d: number, h: number, kind: Kind): Solid => ({
  x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h, kind,
});

export const STAND = 0.8;
export const STAND_HEIGHT = 1.1;
/** How thick the walls between the halls are, and how wide their doorways. */
export const WALL = 1;
export const DOOR = 5;

/** The doorways: the middle of each, and whether it's in the wall that runs across or the one that runs up. */
export const doors: { x: number; z: number; across: boolean }[] = [
  ...[-24, -8, 8, 24].map((x) => ({ x, z: 0, across: true })),
  ...[7, 20].map((z) => ({ x: 0, z, across: false })),
];

/** The walls between the halls: the pieces left over between the doorways. */
function innerWalls(): Solid[] {
  const pieces = (from: number, to: number, gaps: number[]) => {
    const edges = [from, ...gaps.flatMap((g) => [g - DOOR / 2, g + DOOR / 2]), to];
    return Array.from({ length: edges.length / 2 }, (_, i) => [edges[i * 2]!, edges[i * 2 + 1]!] as const);
  };
  const across = doors.filter((d) => d.across).map((d) => d.x);
  const up = doors.filter((d) => !d.across).map((d) => d.z);
  return [
    ...pieces(-HALL_X, HALL_X, across).map(([a, b]) => box((a + b) / 2, 0, b - a, WALL, WALL_HEIGHT, 'wall')),
    ...pieces(WALL / 2, HALL_Z, up).map(([a, b]) => box(0, (a + b) / 2, WALL, b - a, WALL_HEIGHT, 'wall')),
  ];
}

export interface Spot { x: number; z: number; yaw: number }

export interface Room {
  id: 'gallery' | 'dinosaurs' | 'egypt';
  /** As in "The treasure is in the dinosaur hall". */
  name: string;
  /** The treasure's stand, when this is the round's hall. */
  stand: { x: number; z: number };
  /**
   * Where the statues' pedestals go when the treasure is here, one per player. All are the same
   * walk from the treasure, going round everything in the way (see `walkDistance` in paths.ts).
   */
  pedestals: Spot[];
}

const facing = (stand: { x: number; z: number }, spots: [number, number][]): Spot[] =>
  spots.map(([x, z]) => ({ x, z, yaw: Math.atan2(stand.x - x, stand.z - z) }));

function room(id: Room['id'], name: string, x: number, z: number, spots: [number, number][]): Room {
  const stand = { x, z };
  return { id, name, stand, pedestals: facing(stand, spots) };
}

export const rooms: Room[] = [
  room('gallery', 'art gallery', 0, -13.5, [
    [-14, 2.5], [19, -25], [-19, -25], [14, 2.5], [-21.5, -8.5], [21.5, -8.5], [-2.5, 5.5], [6.5, 7],
  ]),
  room('dinosaurs', 'dinosaur hall', -16, 13.5, [
    [-3, -4], [2.5, 24], [-29.5, -2.5], [5, 9], [-15.5, -2.5], [-22.5, -6.5], [4.5, 16.5], [-9.5, -7],
  ]),
  room('egypt', 'Egyptian room', 16, 13.5, [
    [17, -3], [-4.5, 21], [-2.5, 2.5], [30, -2.5], [4.5, -5], [23.5, -6.5], [11, -7], [-5.5, 8.5],
  ]),
];

/** Which hall a spot is in. */
export function roomAt(x: number, z: number): Room {
  return rooms[z < 0 ? 0 : x < 0 ? 1 : 2]!;
}

export const solids: Solid[] = [
  ...rooms.map((r) => box(r.stand.x, r.stand.z, STAND * 2, STAND * 2, STAND_HEIGHT, 'stand')),
  ...innerWalls(),

  // The art gallery: four small cases near the stand, pillars, walls of paintings, and long cases by the ends.
  ...[[-5.5, -19], [5.5, -19], [-5.5, -8], [5.5, -8]].map(([x, z]) => box(x!, z!, 2, 2, 2.4, 'case')),
  ...[[-11, -13.5], [11, -13.5], [0, -22.5], [0, -4.5]].map(([x, z]) => box(x!, z!, 1.8, 1.8, WALL_HEIGHT, 'pillar')),
  ...[[-16.5, -7.5], [16.5, -7.5], [-16.5, -19.5], [16.5, -19.5]].map(([x, z]) => box(x!, z!, 6, 0.8, 3.2, 'panel')),
  ...[-22.5, 22.5].map((x) => box(x, -13.5, 0.8, 6, 3.2, 'panel')),
  ...[-28, 28].map((x) => box(x, -20.5, 1.8, 4.4, 2.4, 'case')),
  ...[-28, 28].map((x) => box(x, -8, 1.8, 1.8, WALL_HEIGHT, 'pillar')),

  // The dinosaur hall: two skeletons on rocks, planters of ferns, and cases of fossils.
  box(-16, 20.5, 9, 3, 2.4, 'bones'),
  box(-25, 11, 3, 6, 2.4, 'bones'),
  ...[[-10, 8.5], [-19.5, 6.5], [-8.5, 17], [-25, 18.5]].map(([x, z]) => box(x!, z!, 2, 2, 2.4, 'fern')),
  box(-5, 12.5, 1.8, 4.4, 2.4, 'case'),
  box(-28, 24, 3, 1.8, 2.4, 'case'),
  box(-6, 24, 3.6, 1.8, 2.4, 'case'),

  // The Egyptian room: a small pyramid, columns, an obelisk, and coffins standing on end.
  box(16, 21, 5, 5, 3.6, 'pyramid'),
  box(10, 8.5, 1.6, 1.6, 6, 'obelisk'),
  ...[[9, 17], [24, 8], [24, 18]].map(([x, z]) => box(x!, z!, 1.8, 1.8, WALL_HEIGHT, 'column')),
  ...[[5, 12.5], [28, 13]].map(([x, z]) => box(x!, z!, 1.4, 3, 2.8, 'coffin')),
  ...[[18.5, 6.5], [7, 24], [26.5, 24]].map(([x, z]) => box(x!, z!, 3, 1.4, 2.8, 'coffin')),
];

export const PEDESTAL_SIZE = 1.2;

/** The guard starts just south of the round's treasure, facing north. */
export const guardStart = (r: Room): Spot => ({ x: r.stand.x, z: r.stand.z - 2.6, yaw: 0 });

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
/** The short way round from one angle to another. */
export const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Moves someone out of anything solid and back inside the walls. */
export function pushOut(b: { x: number; z: number }, radius = RADIUS): void {
  for (const s of solids) {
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
  b.x = clamp(b.x, -HALL_X + radius, HALL_X - radius);
  b.z = clamp(b.z, -HALL_Z + radius, HALL_Z - radius);
}

/** Whether the straight line between two spots passes through something that blocks light (not the low stand). */
export function blocked(ax: number, az: number, bx: number, bz: number): boolean {
  return solids.some((s) => s.kind !== 'stand' && crosses(ax, az, bx, bz, s));
}

/** Whether a line crosses a box. */
export const crosses = (ax: number, az: number, bx: number, bz: number, s: Solid) => entersAt(ax, az, bx, bz, s) !== null;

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

/** How far light from (x, z) gets toward `angle` before something solid or an outside wall stops it, up to BEAM_RANGE. */
export function lightReach(x: number, z: number, angle: number): number {
  const dx = Math.sin(angle) * BEAM_RANGE;
  const dz = Math.cos(angle) * BEAM_RANGE;
  let t = 1;
  for (const s of solids) {
    if (s.kind !== 'stand') t = Math.min(t, entersAt(x, z, x + dx, z + dz, s) ?? 1);
  }
  if (Math.abs(dx) > 1e-9) t = Math.min(t, (Math.sign(dx) * HALL_X - x) / dx);
  if (Math.abs(dz) > 1e-9) t = Math.min(t, (Math.sign(dz) * HALL_Z - z) / dz);
  return Math.max(0, t) * BEAM_RANGE;
}

/**
 * How close the flashlight's beam is to a spot, from 0 (nowhere near) to 1 (in it), for the
 * music. It counts how far round the light would have to turn, and how far off the guard is. A
 * spot behind something solid is only ever a little tense.
 */
export function tension(light: { x: number; z: number; aim: number }, x: number, z: number): number {
  if (inBeam(light, x, z)) return 1;
  const far = Math.hypot(x - light.x, z - light.z);
  const off = Math.abs(angleTo(light.aim, Math.atan2(x - light.x, z - light.z))) - BEAM_ANGLE;
  const turn = 1 - clamp(off / 1.4, 0, 1);
  const near = 1 - clamp((far - BEAM_RANGE * 0.6) / (BEAM_RANGE * 0.7), 0, 1);
  return 0.9 * turn * near * (blocked(light.x, light.z, x, z) ? 0.35 : 1);
}

/**
 * Whether a spot is lit by a flashlight at (x, z) pointing along `aim`: near enough, inside the
 * cone (or partly inside it), and with nothing solid in between.
 */
export function inBeam(light: { x: number; z: number; aim: number }, x: number, z: number): boolean {
  const dx = x - light.x;
  const dz = z - light.z;
  const far = Math.hypot(dx, dz);
  if (far > BEAM_RANGE + BODY) return false;
  if (far < BODY) return true;
  const off = Math.abs(angleTo(light.aim, Math.atan2(dx, dz)));
  if (off > BEAM_ANGLE + Math.asin(Math.min(1, BODY / far))) return false;
  return !blocked(light.x, light.z, x, z);
}

/** How far a camera can go from (x, z) toward (tx, tz) before it hits a wall or pillar, from 0 to 1. */
export function clearRun(x: number, z: number, tx: number, tz: number, y: number, room = 0.3): number {
  const steps = 24;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const px = x + (tx - x) * t;
    const pz = z + (tz - z) * t;
    const outside = Math.abs(px) > HALL_X - room || Math.abs(pz) > HALL_Z - room;
    const inside = solids.some((s) => y < s.h + room && px > s.x0 - room && px < s.x1 + room && pz > s.z0 - room && pz < s.z1 + room);
    if (outside || inside) return (i - 1) / steps;
  }
  return 1;
}
