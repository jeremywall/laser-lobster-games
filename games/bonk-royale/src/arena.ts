/**
 * The four maps. The server and every browser build exactly the same one from
 * the same kind and seed, so only those two numbers cross the network.
 *
 * x and z run along the ground and y is up. One unit is about a metre. A yaw of
 * 0 faces +z, and forward is (sin yaw, cos yaw).
 */

import type { PickupKind } from './shared.ts';

export type MapKind = 'city' | 'island' | 'suburbs' | 'forest';
export const MAP_KINDS: MapKind[] = ['city', 'island', 'suburbs', 'forest'];

/** Square maps run from -HALF to HALF both ways. */
export const HALF = 210;
/** The island's walkable edge, from the middle. */
export const SHORE = 200;
/** How far the island's grass reaches from the middle. Sand runs from here to the shore. */
export const INLAND = 162;
const PICKUP_COUNT = 160;
/** Change these to tune the bounce pads: how many each map tries for, and how far apart they keep. */
export const PAD_COUNT = 10;
const PAD_SPREAD = 50;
/** How much open ground a pad needs around it, so nothing hangs over it and nothing's in the way. */
const PAD_ROOM = 7;
/** Step this close to a pad's middle and it throws you up. */
export const PAD_RADIUS = 1.7;

export type Look =
  | 'building' | 'house' | 'shed' | 'crate' | 'rock' | 'car' | 'fence' | 'hedge' | 'hut' | 'cabin' | 'log'
  | 'tower' | 'fountain' | 'bench';

/**
 * A pitched roof on top of a box's walls. It's a solid wedge from `base` (the wall top) up to
 * the slope: the roof reaches `overhang` past the walls and rises `rise` to a ridge, or a point
 * for a pyramid. Each slope is a plane `ny·y + nx·x + nz·z <= d`, with ny always 1, so the
 * roof's height at (x, z) is the lowest of `d - nx·x - nz·z`.
 */
export interface Roof {
  x0: number; x1: number; z0: number; z1: number;
  base: number;
  top: number;
  slopes: [nx: number, nz: number, d: number][];
}
/** Everything solid is a box standing on the ground. `h` is the walls' height, and a roof sits on top. */
export interface Box { x0: number; x1: number; z0: number; z1: number; h: number; look: Look; tint: number; roof?: Roof }

/** The pitched roofs: how high each rises, how far it hangs over the walls, and its shape. */
export const ROOFS: Partial<Record<Look, { rise: number; overhang: number; pyramid: boolean }>> = {
  house: { rise: 2.6, overhang: 0.6, pyramid: false },
  cabin: { rise: 2.2, overhang: 0.7, pyramid: false },
  hut: { rise: 2.6, overhang: 0.9, pyramid: true },
};

/** Builds the roof for a box, if its look has one. The ridge runs along the longer side. */
function roofFor(b: { x0: number; x1: number; z0: number; z1: number; h: number; look: Look }): Roof | undefined {
  const spec = ROOFS[b.look];
  if (!spec) return undefined;
  const { rise, overhang: o } = spec;
  const [x0, x1, z0, z1] = [b.x0 - o, b.x1 + o, b.z0 - o, b.z1 + o];
  const [mx, mz, hx, hz] = [(x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2];
  const top = b.h + rise;
  const slopes: Roof['slopes'] = [];
  const along = hx >= hz ? 'x' : 'z';
  if (spec.pyramid || along === 'x') {
    const s = rise / hz;
    slopes.push([0, s, top + s * mz], [0, -s, top - s * mz]);
  }
  if (spec.pyramid || along === 'z') {
    const s = rise / hx;
    slopes.push([s, 0, top + s * mx], [-s, 0, top - s * mx]);
  }
  return { x0, x1, z0, z1, base: b.h, top, slopes };
}

/** How high a roof is at (x, z), or -1 if that's off its edge. */
export function roofAt(r: Roof, x: number, z: number): number {
  if (x <= r.x0 || x >= r.x1 || z <= r.z0 || z >= r.z1) return -1;
  let y = r.top;
  for (const [nx, nz, d] of r.slopes) y = Math.min(y, d - nx * x - nz * z);
  return y;
}
export interface Tree { x: number; z: number; size: number; kind: 'pine' | 'round' | 'palm' }
/** Flat ground markings, drawn but not solid. */
export interface Strip { x0: number; x1: number; z0: number; z1: number; look: 'road' | 'sidewalk' | 'lawn' | 'sand' | 'path' }
export interface PickupSpot { x: number; z: number; kind: PickupKind }
/** A bounce pad, flat on the ground. */
export interface Pad { x: number; z: number }
/** A garden gnome standing on a lawn, facing `yaw`. Just for show: nothing bumps into it. */
export interface Ornament { x: number; z: number; yaw: number }

export interface Arena {
  kind: MapKind;
  seed: number;
  /** The island is round. The others are square. */
  round: boolean;
  boxes: Box[];
  trees: Tree[];
  strips: Strip[];
  pickups: PickupSpot[];
  pads: Pad[];
  /** The Suburbs' garden gnomes. Other maps have none. */
  gnomes: Ornament[];
}

export const trunkRadius = (t: Tree) => 0.4 * t.size;
/** How high a trunk stops bullets and people. */
export const trunkHeight = (t: Tree) => (t.kind === 'palm' ? 6 : 3) * t.size;

export function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Whether a point is on the map at all, keeping `margin` from the edge. */
export function isInside(a: Arena, x: number, z: number, margin = 0): boolean {
  if (a.round) return Math.hypot(x, z) <= SHORE - margin;
  return Math.abs(x) <= HALF - 1 - margin && Math.abs(z) <= HALF - 1 - margin;
}

/** True if nothing solid is within `gap` of this rectangle, and it's on the map. */
function isClear(a: Arena, x0: number, x1: number, z0: number, z1: number, gap: number): boolean {
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]] as const) if (!isInside(a, x, z, 1)) return false;
  for (const b of a.boxes) {
    if (x0 < b.x1 + gap && x1 > b.x0 - gap && z0 < b.z1 + gap && z1 > b.z0 - gap) return false;
  }
  for (const t of a.trees) {
    const nx = clamp(t.x, x0, x1);
    const nz = clamp(t.z, z0, z1);
    if (Math.hypot(t.x - nx, t.z - nz) < trunkRadius(t) + gap) return false;
  }
  return true;
}

/** Whether someone of this size could stand here. */
export function isFree(a: Arena, x: number, z: number, radius: number): boolean {
  return isClear(a, x - radius, x + radius, z - radius, z + radius, 0);
}

export function buildArena(kind: MapKind, seed: number): Arena {
  const a: Arena = { kind, seed, round: kind === 'island', boxes: [], trees: [], strips: [], pickups: [], pads: [], gnomes: [] };
  const random = seeded(seed);
  const between = (min: number, max: number) => min + random() * (max - min);
  const tint = () => Math.floor(random() * 1000);

  /** Adds a box centred on (x, z) if there's room, keeping `gap` from everything else. */
  const box = (x: number, z: number, width: number, depth: number, h: number, look: Look, gap = 0): boolean => {
    const b: Box = { x0: x - width / 2, x1: x + width / 2, z0: z - depth / 2, z1: z + depth / 2, h, look, tint: tint() };
    if (!isClear(a, b.x0, b.x1, b.z0, b.z1, gap)) return false;
    const roof = roofFor(b);
    if (roof) b.roof = roof;
    a.boxes.push(b);
    return true;
  };
  const tree = (x: number, z: number, size: number, kind: Tree['kind'], spacing: number): boolean => {
    const t = { x, z, size, kind };
    if (!isClear(a, x - trunkRadius(t), x + trunkRadius(t), z - trunkRadius(t), z + trunkRadius(t), 1.2)) return false;
    if (a.trees.some((o) => Math.hypot(o.x - x, o.z - z) < spacing)) return false;
    a.trees.push(t);
    return true;
  };
  /** A spot anywhere on the map. */
  const anywhere = (margin: number) => {
    for (;;) {
      const x = between(-HALF, HALF);
      const z = between(-HALF, HALF);
      if (isInside(a, x, z, margin)) return { x, z };
    }
  };
  const scatter = (count: number, tries: number, place: (x: number, z: number) => boolean, margin = 3) => {
    let placed = 0;
    for (let i = 0; i < tries && placed < count; i++) {
      const { x, z } = anywhere(margin);
      if (place(x, z)) placed++;
    }
  };
  const crate = (x: number, z: number) => box(x, z, 1.5, 1.5, 1.5, 'crate', 1.5);
  const rock = (x: number, z: number) => box(x, z, between(1.6, 4.5), between(1.6, 4.5), between(0.9, 2.8), 'rock', 2.5);

  if (kind === 'city') buildCity(a, random, box, tree, crate);
  else if (kind === 'suburbs') buildSuburbs(a, random, box, tree);
  else if (kind === 'forest') {
    // A clearing in the middle and four more further out, so there's somewhere open to fight.
    const turn = random() * Math.PI * 2;
    const clearings = [{ x: 0, z: 0, r: 16 }, ...[0, 1, 2, 3].map((i) => {
      const angle = turn + (i / 4) * Math.PI * 2 + between(-0.3, 0.3);
      const out = between(105, 135);
      return { x: Math.round(Math.sin(angle) * out), z: Math.round(Math.cos(angle) * out), r: 12 };
    })];
    const inClearing = (x: number, z: number) => clearings.some((c) => Math.hypot(x - c.x, z - c.z) < c.r);
    for (let i = 0; i < 16; i++) {
      const { x, z } = anywhere(15);
      if (Math.hypot(x, z) > 25) box(x, z, 8, 6, 4, 'cabin', 6);
    }
    scatter(150, 1600, rock);
    scatter(75, 1200, (x, z) => (random() < 0.5 ? box(x, z, 6, 0.9, 0.9, 'log', 2.5) : box(x, z, 0.9, 6, 0.9, 'log', 2.5)));
    scatter(45, 900, crate);
    scatter(1100, 13000, (x, z) => !inClearing(x, z)
      && tree(x, z, between(0.9, 1.5), random() < 0.7 ? 'pine' : 'round', 3.4));
    for (const c of clearings) {
      const r = c.r - 2;
      a.strips.push({ x0: c.x - r, x1: c.x + r, z0: c.z - r, z1: c.z + r, look: 'lawn' });
    }
  } else {
    const angle = random() * Math.PI * 2;
    box(Math.sin(angle) * 150, Math.cos(angle) * 150, 5, 5, 16, 'tower', 4);
    scatter(24, 800, (x, z) => Math.hypot(x, z) < 168 && box(x, z, 6, 6, 3.4, 'hut', 6));
    scatter(105, 1600, rock);
    scatter(60, 1200, crate);
    scatter(300, 8000, (x, z) => Math.hypot(x, z) > 115 && tree(x, z, between(0.9, 1.3), 'palm', 4));
    scatter(150, 4000, (x, z) => Math.hypot(x, z) < 115 && tree(x, z, between(0.9, 1.4), 'round', 4));
  }

  // Pickups go anywhere open, spread out, and stay the same for everyone.
  const weights: [PickupKind, number][] = [
    ['shotgun', 3], ['sniper', 2], ['rpg', 2], ['flame', 2], ['health', 4], ['shield', 3], ['armor', 3],
  ];
  const total = weights.reduce((sum, [, w]) => sum + w, 0);
  for (let i = 0; i < 16000 && a.pickups.length < PICKUP_COUNT; i++) {
    const { x, z } = anywhere(6);
    if (!isFree(a, x, z, 1.5) || a.pickups.some((p) => Math.hypot(p.x - x, p.z - z) < 9)) continue;
    let roll = random() * total;
    const kind = weights.find(([, w]) => (roll -= w) < 0)?.[0] ?? 'health';
    a.pickups.push({ x, z, kind });
  }

  // Bounce pads come last, so adding them didn't move anything else on the maps. They go in the
  // open, spread out, well away from walls, and never under a tree.
  for (let i = 0; i < 8000 && a.pads.length < PAD_COUNT; i++) {
    const { x, z } = anywhere(20);
    if (!isClear(a, x - 2, x + 2, z - 2, z + 2, PAD_ROOM - 2)) continue;
    if (a.pads.some((p) => Math.hypot(p.x - x, p.z - z) < PAD_SPREAD)) continue;
    if (a.pickups.some((p) => Math.hypot(p.x - x, p.z - z) < PAD_RADIUS + 2.5)) continue;
    a.pads.push({ x, z });
  }

  // Garden gnomes come after that, for the same reason. They aren't solid, so they move nothing.
  if (kind === 'suburbs') placeGnomes(a, random);
  return a;
}

/** The bounce pad someone standing here is on, or -1. */
export function padAt(a: Arena, x: number, z: number, y: number): number {
  if (y > 0.3) return -1;
  return a.pads.findIndex((p) => Math.hypot(p.x - x, p.z - z) < PAD_RADIUS);
}

type Place = (x: number, z: number, width: number, depth: number, h: number, look: Look, gap?: number) => boolean;
type Plant = (x: number, z: number, size: number, kind: Tree['kind'], spacing: number) => boolean;

function buildCity(a: Arena, random: () => number, box: Place, tree: Plant, crate: (x: number, z: number) => boolean) {
  const between = (min: number, max: number) => min + random() * (max - min);
  // Ten streets each way, 40 apart, with a block in the very middle.
  const lines = [-180, -140, -100, -60, -20, 20, 60, 100, 140, 180];
  const ROAD = 10;
  for (const at of lines) {
    a.strips.push({ x0: -HALF, x1: HALF, z0: at - ROAD / 2, z1: at + ROAD / 2, look: 'road' });
    a.strips.push({ x0: at - ROAD / 2, x1: at + ROAD / 2, z0: -HALF, z1: HALF, look: 'road' });
  }

  // Parked cars first, so buildings never cover the road.
  let cars = 0;
  for (let i = 0; i < 300 && cars < 80; i++) {
    const at = lines[Math.floor(random() * lines.length)]!;
    const along = between(-HALF + 5, HALF - 5);
    if (lines.some((l) => Math.abs(along - l) < 9)) continue;
    const side = (random() < 0.5 ? -1 : 1) * 2.6;
    if (random() < 0.5 ? box(along, at + side, 4.6, 2.2, 1.5, 'car', 2) : box(at + side, along, 2.2, 4.6, 1.5, 'car', 2)) cars++;
  }

  const centres = [-160, -120, -80, -40, 0, 40, 80, 120, 160];
  // One plaza near the middle, and more scattered about.
  const plazas = new Set([`${3 + Math.floor(random() * 3)},${3 + Math.floor(random() * 3)}`]);
  while (plazas.size < 12) plazas.add(`${Math.floor(random() * 9)},${Math.floor(random() * 9)}`);
  centres.forEach((x, i) => centres.forEach((z, j) => {
    a.strips.push({ x0: x - 15, x1: x + 15, z0: z - 15, z1: z + 15, look: plazas.has(`${i},${j}`) ? 'lawn' : 'sidewalk' });
    // Taller toward the middle of town.
    const tall = 1.25 - Math.hypot(x, z) / 340;
    if (plazas.has(`${i},${j}`)) {
      box(x, z, 5, 5, 1, 'fountain');
      for (const [dx, dz] of [[-10, -10], [10, -10], [-10, 10], [10, 10]] as const) tree(x + dx, z + dz, between(1, 1.3), 'round', 3);
      for (let n = 0; n < 12; n++) crate(x + between(-12, 12), z + between(-12, 12));
      for (let n = 0; n < 3; n++) box(x + between(-11, 11), z + between(-11, 11), 3, 0.8, 0.6, 'bench', 1.5);
      return;
    }
    const style = Math.floor(random() * 3);
    if (style === 0) box(x, z, 24, 24, between(14, 30) * tall, 'building');
    else if (style === 1) {
      for (const dx of [-7, 7]) for (const dz of [-7, 7]) box(x + dx, z + dz, 10, 10, between(8, 24) * tall, 'building');
    } else if (random() < 0.5) {
      for (const dx of [-7.5, 7.5]) box(x + dx, z, 9, 26, between(6, 18) * tall, 'building');
    } else {
      for (const dz of [-7.5, 7.5]) box(x, z + dz, 26, 9, between(6, 18) * tall, 'building');
    }
    crate(x + between(-13, 13), z + (random() < 0.5 ? -13.5 : 13.5));
  }));

  // A row of shops around the edge, with gaps to slip between.
  for (const x of centres) {
    for (const side of [-1, 1]) {
      if (random() < 0.75) box(x, side * 197, 24, 12, between(6, 13), 'building');
      if (random() < 0.75) box(side * 197, x, 12, 24, between(6, 13), 'building');
    }
  }
  for (let n = 0; n < 60; n++) crate(between(-HALF + 5, HALF - 5), lines[Math.floor(random() * lines.length)]! + between(-4, 4));
}

/** Where the Suburbs' streets run across the map, along x. */
const STREETS = [-160, -96, -32, 32, 96, 160];
/** The share of Suburbs houses with a garden gnome in the front or back yard. */
const GNOME_SHARE = 0.55;

/** Puts a garden gnome on about half the lawns, in front of a house or out the back, facing the street. */
function placeGnomes(a: Arena, random: () => number) {
  const between = (min: number, max: number) => min + random() * (max - min);
  for (const house of a.boxes.filter((b) => b.look === 'house')) {
    if (random() >= GNOME_SHARE) continue;
    const x = (house.x0 + house.x1) / 2;
    const z = (house.z0 + house.z1) / 2;
    const street = STREETS.reduce((best, s) => (Math.abs(s - z) < Math.abs(best - z) ? s : best));
    const facing = Math.sign(z - street) || 1;
    // The front lawn is the strip between the road and the house; the back yard is behind it.
    const front = random() < 0.6;
    const gx = x + (random() < 0.5 ? -1 : 1) * between(2, 4.2);
    const gz = front ? street + facing * 6.95 : street + facing * between(19.5, 24);
    if (!isFree(a, gx, gz, 0.45) || a.gnomes.some((g) => Math.hypot(g.x - gx, g.z - gz) < 2)) continue;
    a.gnomes.push({ x: gx, z: gz, yaw: (facing > 0 ? Math.PI : 0) + between(-0.5, 0.5) });
  }
}

function buildSuburbs(a: Arena, random: () => number, box: Place, tree: Plant) {
  const between = (min: number, max: number) => min + random() * (max - min);
  const ROAD = 9;
  const streets = STREETS;
  const avenues = [-140, -70, 0, 70, 140];
  for (const z of streets) a.strips.push({ x0: -HALF, x1: HALF, z0: z - ROAD / 2, z1: z + ROAD / 2, look: 'road' });
  for (const x of avenues) a.strips.push({ x0: x - ROAD / 2, x1: x + ROAD / 2, z0: -HALF, z1: HALF, look: 'road' });

  // Four lots between each pair of avenues, and four more past the last one.
  const out = [0, 70, 140].flatMap((avenue) => [12, 27, 42, 57].map((n) => avenue + n));
  const lots = [...out.map((n) => -n).reverse(), ...out];
  for (const street of streets) {
    for (const facing of [-1, 1]) {
      // Houses face the street, with the back yard behind them.
      const z = street + facing * 12.5;
      for (const x of lots) {
        // Cars parked along the kerb.
        if (random() < 0.3) box(x + between(-4, 4), street + facing * 2.8, 4.6, 2.2, 1.5, 'car', 1.5);
        if (random() < 0.18) {
          for (let n = 0; n < 3; n++) tree(x + between(-6, 6), z + between(-4, 4), between(1, 1.4), 'round', 3.5);
          continue;
        }
        box(x, z, 10, 10, 4, 'house', 1);
        const back = z + facing * 5;
        if (random() < 0.5) box(x + between(-4, 4), back + facing * between(5, 10), 3, 3, 2.4, 'shed', 1.5);
        // Fences between back yards, low enough to hop over.
        if (random() < 0.7) box(x + 7.5, back + facing * 6, 0.3, 10, 1.25, 'fence', 0.3);
        if (random() < 0.4) box(x + between(-3, 3), street + facing * 6, 4, 1, 1.2, 'hedge', 0.3);
        tree(x + between(-6, 6), back + facing * between(3, 12), between(1, 1.4), 'round', 4);
      }
    }
  }
  a.strips.push({ x0: -HALF, x1: HALF, z0: -HALF, z1: HALF, look: 'lawn' });
  // The lawn goes underneath the roads.
  a.strips.unshift(a.strips.pop()!);
}

// --- Bumping into things ---

/** The height of the floor: the top of a box if you're above one, otherwise the ground. */
export function floorAt(a: Arena, x: number, z: number, y: number): number {
  let floor = 0;
  for (const s of a.boxes) {
    if (s.roof) {
      // A slope is walked up and down, so it lifts you a little further than a ledge does.
      const top = roofAt(s.roof, x, z);
      if (top > floor && y >= top - ROOF_STEP) floor = top;
    }
    if (s.h > floor && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && y >= s.h - 0.3) floor = s.h;
  }
  return floor;
}

/** How far up a roof's slope one step can lift you. */
const ROOF_STEP = 0.6;

/**
 * If you were standing on a roof and its surface now drops away under (x, z) by no more than a
 * step, the height to follow it down to. Otherwise -1.
 */
export function roofBelow(a: Arena, x: number, z: number, y: number): number {
  let best = -1;
  for (const s of a.boxes) {
    if (!s.roof) continue;
    const top = roofAt(s.roof, x, z);
    if (top >= 0 && top <= y && top >= y - ROOF_STEP && top > best) best = top;
  }
  return best;
}

/** Moves something out of walls and trees, and back onto the map. Returns true if it got pushed. */
export function pushOut(a: Arena, b: { x: number; y: number; z: number }, radius: number): boolean {
  let pushed = false;
  for (const s of a.boxes) {
    if (b.y >= s.h - 0.3 || b.x < s.x0 - radius || b.x > s.x1 + radius || b.z < s.z0 - radius || b.z > s.z1 + radius) continue;
    const nearX = clamp(b.x, s.x0, s.x1);
    const nearZ = clamp(b.z, s.z0, s.z1);
    const dx = b.x - nearX;
    const dz = b.z - nearZ;
    const distance = Math.hypot(dx, dz);
    if (distance >= radius) continue;
    pushed = true;
    if (distance > 0) {
      b.x = nearX + (dx / distance) * radius;
      b.z = nearZ + (dz / distance) * radius;
      continue;
    }
    // Right inside: leave by the closest wall.
    const exits: [number, number, number][] = [
      [b.x - s.x0, -1, 0], [s.x1 - b.x, 1, 0], [b.z - s.z0, 0, -1], [s.z1 - b.z, 0, 1],
    ];
    const [depth, nx, nz] = exits.reduce((p, c) => (c[0] < p[0] ? c : p));
    b.x += nx * (depth + radius);
    b.z += nz * (depth + radius);
  }
  for (const t of a.trees) {
    const dx = b.x - t.x;
    const dz = b.z - t.z;
    const reach = radius + trunkRadius(t);
    if (b.y > trunkHeight(t) || Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
    const distance = Math.hypot(dx, dz);
    if (distance >= reach || distance === 0) continue;
    pushed = true;
    b.x = t.x + (dx / distance) * reach;
    b.z = t.z + (dz / distance) * reach;
  }
  if (a.round) {
    const far = Math.hypot(b.x, b.z);
    if (far > SHORE) {
      b.x *= SHORE / far;
      b.z *= SHORE / far;
      pushed = true;
    }
  } else {
    const x = clamp(b.x, -HALF + 1, HALF - 1);
    const z = clamp(b.z, -HALF + 1, HALF - 1);
    if (x !== b.x || z !== b.z) pushed = true;
    b.x = x;
    b.z = z;
  }
  return pushed;
}

/** How far a ray goes before it hits a roof's wedge, or `max` if it doesn't. */
function roofHit(r: Roof, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number {
  let from = 0;
  let to = max;
  // Each plane is `n·p <= d`: the sides and floor of the wedge, then the slopes.
  const planes: [number, number, number, number][] = [
    [1, 0, 0, r.x1], [-1, 0, 0, -r.x0], [0, 0, 1, r.z1], [0, 0, -1, -r.z0], [0, -1, 0, -r.base],
    ...r.slopes.map(([nx, nz, d]) => [nx, 1, nz, d] as [number, number, number, number]),
  ];
  for (const [nx, ny, nz, d] of planes) {
    const slow = nx * dx + ny * dy + nz * dz;
    const room = d - (nx * ox + ny * oy + nz * oz);
    if (Math.abs(slow) < 1e-9) {
      if (room < 0) return max;
      continue;
    }
    if (slow > 0) to = Math.min(to, room / slow);
    else from = Math.max(from, room / slow);
  }
  // Starting inside (pressed up against it) shouldn't stop every shot.
  return from <= to && from > 0 ? from : max;
}

/**
 * How far a ray goes before it hits the ground, a box, or a tree trunk, up to `max`.
 * `d` must be a unit vector.
 */
export function rayHit(a: Arena, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number {
  let best = max;
  if (dy < -1e-6) best = Math.min(best, -oy / dy);
  // Only things near the ray's path can stop it, which skips most of a big map at once.
  const [ex, ez] = [ox + dx * best, oz + dz * best];
  const [minX, maxX, minZ, maxZ] = [Math.min(ox, ex), Math.max(ox, ex), Math.min(oz, ez), Math.max(oz, ez)];
  for (const s of a.boxes) {
    const reach = s.roof ?? s;
    if (reach.x1 < minX || reach.x0 > maxX || reach.z1 < minZ || reach.z0 > maxZ) continue;
    let from = 0;
    let to = best;
    for (const [o, d, min, maxV] of [[ox, dx, s.x0, s.x1], [oy, dy, 0, s.h], [oz, dz, s.z0, s.z1]] as const) {
      if (Math.abs(d) < 1e-9) {
        if (o < min || o > maxV) to = -1;
        continue;
      }
      const t0 = (min - o) / d;
      const t1 = (maxV - o) / d;
      from = Math.max(from, Math.min(t0, t1));
      to = Math.min(to, Math.max(t0, t1));
    }
    // Starting inside a box (pressed up against it) shouldn't stop every shot.
    const inside = ox > s.x0 && ox < s.x1 && oz > s.z0 && oz < s.z1 && oy < s.h;
    if (from <= to && !inside) best = Math.min(best, from);
    if (s.roof) best = Math.min(best, roofHit(s.roof, ox, oy, oz, dx, dy, dz, best));
  }
  const flat = dx * dx + dz * dz;
  if (flat > 1e-9) {
    for (const t of a.trees) {
      const r = trunkRadius(t);
      if (t.x + r < minX || t.x - r > maxX || t.z + r < minZ || t.z - r > maxZ) continue;
      const fx = ox - t.x;
      const fz = oz - t.z;
      const b = 2 * (fx * dx + fz * dz);
      const c = fx * fx + fz * fz - r * r;
      const disc = b * b - 4 * flat * c;
      if (disc < 0 || c < 0) continue;
      const hit = (-b - Math.sqrt(disc)) / (2 * flat);
      if (hit < 0 || hit >= best) continue;
      const y = oy + dy * hit;
      if (y >= 0 && y <= trunkHeight(t)) best = hit;
    }
  }
  return Math.max(0, best);
}

/** True if nothing solid stands between two points. */
export function canSee(a: Arena, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): boolean {
  const far = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
  if (far < 1e-6) return true;
  return rayHit(a, x0, y0, z0, (x1 - x0) / far, (y1 - y0) / far, (z1 - z0) / far, far) >= far - 0.05;
}

/** The nearest open spot to (x, z), searching outward. */
export function nearestFree(a: Arena, x: number, z: number, radius: number): { x: number; z: number } {
  for (let ring = 0; ring < 40; ring++) {
    const steps = Math.max(1, ring * 6);
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * Math.PI * 2;
      const px = x + Math.sin(angle) * ring * 1.5;
      const pz = z + Math.cos(angle) * ring * 1.5;
      if (isInside(a, px, pz, 2) && isFree(a, px, pz, radius + 0.3)) return { x: px, z: pz };
    }
  }
  return { x: 0, z: 0 };
}
