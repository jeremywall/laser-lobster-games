/**
 * What the hotel's floors are made of, and the sums for walking round one and shining beams across
 * it. The floors themselves are in floors.ts. The server and the browser both use them.
 *
 * Seen from above, x runs across and z runs up and down (north is +z). Every floor is the same size,
 * with its way in through the south wall and the van on the driveway outside. (The hotel is built
 * into a steep hill, so the second floor has a door to a driveway of its own, round the back, and the
 * attic has another, higher up.)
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

export type RoomId =
  | 'drive'
  // The first floor.
  | 'lobby' | 'lounge' | 'library' | 'hall' | 'games' | 'music' | 'laundry'
  // The second.
  | 'restaurant' | 'kitchen' | 'ballroom' | 'suite' | 'corridor' | 'twin' | 'rose' | 'sky' | 'moon'
  // The third.
  | 'attic' | 'trunks' | 'costumes' | 'glass' | 'roof';
export interface Room { id: RoomId; name: string; x0: number; x1: number; z0: number; z1: number }

export type Kind =
  | 'wall' | 'hedge' | 'van' | 'fireplace' | 'stand' | 'nook'
  // Furniture ghosts hide in.
  | 'desk' | 'clock' | 'luggage' | 'plant' | 'sofa' | 'armchair' | 'cabinet' | 'bookcase' | 'globe'
  | 'pingpong' | 'arcade' | 'toybox' | 'piano' | 'drum' | 'wardrobe' | 'washers' | 'hamper' | 'table'
  | 'dining' | 'cart' | 'stove' | 'counter' | 'fridge' | 'bed' | 'tub' | 'harp' | 'buffet'
  | 'trunk' | 'boxes' | 'horse' | 'rack' | 'planter' | 'chimney' | 'tank' | 'coop';

export interface Solid {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  h: number;
  kind: Kind;
}

export const box = (kind: Kind, x: number, z: number, w: number, d: number, h: number): Solid => ({
  x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h, kind,
});

/** A doorway: its middle, how wide it is, and whether its wall runs across (else up). */
export interface Door { x: number; z: number; wide: number; across: boolean }

/** A wall runs across at some z, or up at some x (`at`), `from` one end `to` the other. */
export interface WallLine { across: boolean; at: number; from: number; to: number }

/** Something that can break. `y` is what it stands on, or what it hangs from. */
export interface Breakable { kind: Fragile; x: number; y: number; z: number }

/** Little stands with something breakable on top. Nothing hides in them. */
export const STAND = 0.95;

/** The lamps, chairs and plants that are put out differently every time: some are ghosts pretending. */
export type PropKind = 'lamp' | 'chair' | 'plant';
export const PROP_KINDS: readonly PropKind[] = ['lamp', 'chair', 'plant'];
const NOOK = 0.9;
/** One of them, by the number of the nook it stands in. */
export interface Prop { nook: number; kind: PropKind }

/** Everything that makes one floor different from another. */
export interface Plan {
  /** Such as "Second floor". */
  name: string;
  rooms: Room[];
  doors: Door[];
  walls: WallLine[];
  hides: Solid[];
  /** Where the stands go. */
  stands: [x: number, z: number][];
  /** Which of the stands hold a lamp. The rest hold vases. */
  lampStands: number[];
  /** What else can break: the chandelier, and what's on the furniture. */
  breakables: Breakable[];
  /** Spots by the walls where a lamp, chair or plant might be, or a ghost pretending to be one. */
  nooks: [x: number, z: number][];
  /** Where ghosts help themselves to food, if there's a kitchen. */
  larder?: { x: number; z: number };
  /** How far the boss roams, on the floor that has one. */
  lair?: Area;
  extras?: Solid[];
}
export interface Area { x0: number; x1: number; z0: number; z1: number }

export const van: Solid = box('van', -5.4, -21, 5, 2.4, 2.4);
/** Where the lunchbox traps wait, beside the van. */
export const trapHomes: { x: number; z: number }[] = [{ x: -1.8, z: -20.1 }, { x: -1.8, z: -21.9 }];
/** Where the crew starts, facing the front door. */
export const starts: { x: number; z: number }[] = [0, 1, 2, 3].map((i) => ({ x: 0.4 + i * 1.5, z: -20.6 }));

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
/** The short way round from one angle to another. */
export const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
export function middle(s: Area): { x: number; z: number } {
  return { x: (s.x0 + s.x1) / 2, z: (s.z0 + s.z1) / 2 };
}

/** A wall's pieces: what's left between its doorways. */
function piecesOf({ across, at, from, to }: WallLine, doors: readonly Door[]): Solid[] {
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

type Spot = { x: number; z: number };
/**
 * How close two beams come to crossing, from 0 (nowhere near) to 1, for a warning crackle. It doesn't
 * count the first bit of the first one, so standing side by side is fine.
 */
export function nearness(a: Spot, a2: Spot, b: Spot, b2: Spot, reach = 0.9): number {
  const [bx, bz] = [b2.x - b.x, b2.z - b.z];
  const long = bx * bx + bz * bz || 1e-9;
  let best = Infinity;
  for (let i = 3; i <= 12; i++) {
    const [x, z] = [a.x + ((a2.x - a.x) * i) / 12, a.z + ((a2.z - a.z) * i) / 12];
    const t = clamp(((x - b.x) * bx + (z - b.z) * bz) / long, 0.2, 1);
    best = Math.min(best, Math.hypot(x - b.x - bx * t, z - b.z - bz * t));
  }
  return clamp(1 - best / reach, 0, 1);
}

/** How far someone is from the side of the van. */
export const vanDistance = (p: { x: number; z: number }) =>
  Math.hypot(p.x - clamp(p.x, van.x0, van.x1), p.z - clamp(p.z, van.z0, van.z1));

/** One floor of the hotel, with its driveway. */
export class Floor {
  readonly name: string;
  readonly rooms: Room[];
  readonly doors: Door[];
  readonly walls: Solid[];
  /** The furniture ghosts hide in. */
  readonly hides: Solid[];
  readonly nooks: Solid[];
  /**
   * Everywhere a ghost can hide: the furniture, and then the nooks, for one pretending. A hiding
   * place is known by its number in this list.
   */
  readonly places: Solid[];
  /** Everything that can break. Each is known by its number in this list. */
  readonly fragiles: Breakable[];
  readonly solids: Solid[];
  readonly larder: { x: number; z: number } | null;
  readonly lair: Area | null;
  /** What stops a beam: only walls and the hedges. Ghosts float above the furniture. */
  private beamStops: Solid[];

  constructor(plan: Plan) {
    this.name = plan.name;
    this.rooms = [...plan.rooms, { id: 'drive', name: 'Driveway', x0: -DRIVE, x1: DRIVE, z0: ROAD, z1: FRONT }];
    this.doors = plan.doors;
    this.walls = plan.walls.flatMap((w) => piecesOf(w, plan.doors));
    this.hides = plan.hides;
    this.nooks = plan.nooks.map(([x, z]) => box('nook', x, z, NOOK, NOOK, 1.6));
    this.places = [...this.hides, ...this.nooks];
    this.larder = plan.larder ?? null;
    this.lair = plan.lair ?? null;
    const stands = plan.stands.map(([x, z]) => box('stand', x, z, 0.8, 0.8, STAND));
    this.fragiles = [
      ...plan.breakables,
      ...stands.map((s, i): Breakable => ({ kind: plan.lampStands.includes(i) ? 'lamp' : 'vase', ...middle(s), y: STAND })),
    ];
    this.solids = [
      ...this.walls,
      ...this.hides,
      ...stands,
      ...(plan.extras ?? []),
      van,
      // Hedges either side of the driveway, all the way to the hotel's corners.
      ...[-1, 1].map((side) => box('hedge', side * (DRIVE + WIDE) / 2, (FRONT + ROAD) / 2 - WALL / 4, WIDE - DRIVE, FRONT - ROAD - WALL / 2, 1.8)),
    ];
    this.beamStops = this.solids.filter((s) => s.kind === 'wall' || s.kind === 'hedge');
  }

  roomAt(x: number, z: number): Room {
    return this.rooms.find((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) ?? this.rooms[this.rooms.length - 1]!;
  }

  /** Moves someone, or a sliding trap, out of anything solid (`props` too) and back inside the grounds. */
  pushOut(b: { x: number; z: number }, radius = RADIUS, props: readonly Prop[] = []): void {
    if (props.length > 0) pushOutOf(props.map((p) => this.nooks[p.nook]!), b, radius);
    pushOutOf(this.solids, b, radius);
  }

  /** A held ghost floats over the furniture, but the beams can't pull it through a wall. */
  pushOutOfWalls(b: { x: number; z: number }, radius = RADIUS): void {
    pushOutOf(this.beamStops, b, radius);
  }

  /** Whether a wall is in the way of a straight line between two spots. */
  wallBetween(ax: number, az: number, bx: number, bz: number): boolean {
    return this.beamStops.some((s) => entersAt(ax, az, bx, bz, s) !== null);
  }

  /**
   * Where a beam that isn't locked on goes. It catches on the furniture you point at (roughly), so
   * two people shining at one sofa meet there; otherwise it runs until a wall stops it. `hide` is the
   * hiding place it catches on, by its number in `places`.
   */
  shine(x: number, z: number, aim: number, props: readonly Prop[] = []): { x: number; z: number; hide: number | null } {
    let best: number | null = null;
    let bestOff = SHINE_ANGLE;
    const test = (i: number) => {
      const s = this.places[i]!;
      const near = { x: clamp(x, s.x0, s.x1), z: clamp(z, s.z0, s.z1) };
      const far = Math.hypot(near.x - x, near.z - z);
      if (far > FLUSH_RANGE) return;
      const mid = middle(s);
      // How far off the furniture's nearest edge the beam points.
      const corners = [[s.x0, s.z0], [s.x1, s.z0], [s.x0, s.z1], [s.x1, s.z1]]
        .map(([cx, cz]) => angleTo(Math.atan2(mid.x - x, mid.z - z), Math.atan2(cx! - x, cz! - z)));
      const off = angleTo(Math.atan2(mid.x - x, mid.z - z), aim);
      // Of two you point at, one in front of the other, it's the one you point closest to the middle of.
      const miss = Math.max(0, Math.min(...corners) - off, off - Math.max(...corners)) + far * 0.004 + Math.abs(off) * 0.1;
      if (miss < bestOff && !this.wallBetween(x, z, mid.x, mid.z)) [best, bestOff] = [i, miss];
    };
    this.hides.forEach((_, i) => test(i));
    for (const p of props) test(this.hides.length + p.nook);
    if (best !== null) return { ...middle(this.places[best]!), hide: best };
    const dx = Math.sin(aim) * BEAM_RANGE;
    const dz = Math.cos(aim) * BEAM_RANGE;
    let t = 1;
    for (const s of this.beamStops) t = Math.min(t, entersAt(x, z, x + dx, z + dz, s) ?? 1);
    if (Math.abs(dx) > 1e-9) t = Math.min(t, (Math.sign(dx) * WIDE - x) / dx);
    if (Math.abs(dz) > 1e-9) t = Math.min(t, ((dz > 0 ? BACK : ROAD) - z) / dz);
    return { x: x + dx * Math.max(0, t), z: z + dz * Math.max(0, t), hide: null };
  }

  /** How far a camera can go from (x, y, z) up and back toward (tx, ty, tz) before something is in its way, from 0 to 1. */
  clearRun(x: number, y0: number, z: number, tx: number, ty: number, tz: number, room = 0.25): number {
    const steps = 32;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const y = y0 + (ty - y0) * t;
      const px = x + (tx - x) * t;
      const pz = z + (tz - z) * t;
      const outside = Math.abs(px) > WIDE - room || pz > BACK - room || pz < ROAD + room;
      const inside = this.solids.some((s) => y < s.h + room && px > s.x0 - room && px < s.x1 + room && pz > s.z0 - room && pz < s.z1 + room);
      if (outside || inside) return (i - 1) / steps;
    }
    return 1;
  }
}
