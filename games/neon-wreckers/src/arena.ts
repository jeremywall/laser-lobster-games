import { CAR_HEIGHT, CAR_RADIUS, STEP_UP } from './tuning.ts';

/**
 * Sunset Grid: where the ground, ramps, decks and pillars are. Plain numbers, shared by the
 * server, the browser's own-car driving, and the drawing.
 *
 * The middle is a hump with a tunnel through it (along x). A raised loop road runs round it, with
 * two ramps up from the inside (out of the tunnel's ends) and two from the outside (along z).
 * Further out is a big circuit of four raised roads, with a hump and tunnel between each pair.
 * Loose ramps and pillars fill the rest. At the edge the floor curves up into a rim, like a skate
 * ramp: cars fly off the top and fall back in (see physics.ts).
 */

/** The floor is flat out to here, then curves up: gently to STEEP_RADIUS, then round an arc to the rim. */
export const FLAT_RADIUS = 146;
const STEEP_RADIUS = 174.6;
/** How steep it is where the arc starts. */
const APRON_SLOPE = 0.35;
/** How tight the arc is. */
const ARC = 14.3;
export const RIM_RADIUS = 184;

/** A tilted or flat rectangle you can drive on. `l` runs along (ux, uz) from -hl (height y0) to hl (y1). */
export interface Slab {
  x: number;
  z: number;
  ux: number;
  uz: number;
  hl: number;
  hw: number;
  y0: number;
  y1: number;
  /** How thick it is, or Infinity if it's solid down to the floor. */
  thick: number;
  kind: 'ramp' | 'roof';
}

/** A flat raised road that bends round the middle: all the way, or `half` radians either side of `mid`. */
export interface Deck { inner: number; outer: number; y: number; thick: number; mid: number; half: number }

export const LOOP: Deck = { inner: 34.5, outer: 45.5, y: 6, thick: 0.8, mid: 0, half: Math.PI };
/** The big circuit's four raised roads, each with a ramp at both ends. */
const ROAD = { at: 105, half: 0.37, ramp: 21, width: 11 } as const;
/** Quarter turns. Everything in the outer part of the arena is the same four times over. */
const QUARTERS = [0, 1, 2, 3].map((i) => (i * Math.PI) / 2);
export const DECKS: readonly Deck[] = [
  LOOP,
  ...QUARTERS.map((q) => ({ ...LOOP, inner: ROAD.at - ROAD.width / 2, outer: ROAD.at + ROAD.width / 2, mid: q + Math.PI / 4, half: ROAD.half })),
];
export const TUNNEL = { length: 20, width: 10, y: 6, thick: 0.8, run: 15 } as const;

const ramp = (x: number, z: number, ux: number, uz: number, length: number, width: number, height: number): Slab => ({
  x, z, ux, uz, hl: length / 2, hw: width / 2, y0: 0, y1: height, thick: Infinity, kind: 'ramp',
});

/** A hump to jump over, with a tunnel through it. (ux, uz) is the way the tunnel runs. */
function hump(x: number, z: number, ux: number, uz: number): Slab[] {
  const off = (TUNNEL.width + TUNNEL.run) / 2;
  return [
    ramp(x - uz * off, z + ux * off, uz, -ux, TUNNEL.run, TUNNEL.length, TUNNEL.y),
    ramp(x + uz * off, z - ux * off, -uz, ux, TUNNEL.run, TUNNEL.length, TUNNEL.y),
    { x, z, ux, uz, hl: TUNNEL.length / 2, hw: TUNNEL.width / 2, y0: TUNNEL.y, y1: TUNNEL.y, thick: TUNNEL.thick, kind: 'roof' },
  ];
}

/** A place this far from the middle and this many degrees round from +x toward +z. */
function polar(r: number, deg: number): { x: number; z: number } {
  const a = (deg / 180) * Math.PI;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r };
}
/** The same four times over, a quarter turn apart. */
const fourTimes = (r: number, deg: number) => [0, 90, 180, 270].map((q) => polar(r, deg + q));

/** A loose ramp there, pointing round the arena (`way` 1 or -1), or straight out at the rim (0). */
function kicker({ x, z }: { x: number; z: number }, way: number, [length, width, height] = [11, 9, 3.4]): Slab {
  const r = Math.hypot(x, z);
  return way === 0 ? ramp(x, z, x / r, z / r, length!, width!, height!) : ramp(x, z, (-z / r) * way, (x / r) * way, length!, width!, height!);
}

/** The ramp at one end (1 or -1) of a raised road, straight along the way the road is going there. */
function roadRamp(d: Deck, end: number): Slab {
  const a = d.mid + d.half * end;
  const [x, z] = [Math.cos(a) * ROAD.at, Math.sin(a) * ROAD.at];
  const [ux, uz] = [Math.sin(a) * end, -Math.cos(a) * end];
  // Its top end sits just under the road's edge.
  const back = ROAD.ramp / 2 - 0.5;
  return ramp(x - ux * back, z - uz * back, ux, uz, ROAD.ramp, ROAD.width, d.y);
}

export const SLABS: readonly Slab[] = [
  ...hump(0, 0, 1, 0),
  // Up to the loop road from inside, straight out of the tunnel.
  ramp(25.5, 0, 1, 0, 19, 9, LOOP.y),
  ramp(-25.5, 0, -1, 0, 19, 9, LOOP.y),
  // And from outside.
  ramp(0, 55.5, 0, -1, 21, 9, LOOP.y),
  ramp(0, -55.5, 0, 1, 21, 9, LOOP.y),
  // The big circuit: humps you can jump on your way out to the rim, with the circuit going through their tunnels.
  ...QUARTERS.flatMap((q) => hump(Math.cos(q) * ROAD.at, Math.sin(q) * ROAD.at, -Math.sin(q), Math.cos(q))),
  ...DECKS.slice(1).flatMap((d) => [roadRamp(d, 1), roadRamp(d, -1)]),
  // Loose ramps: near the loop road, just outside it the other way round, and round the edge.
  ...fourTimes(56, 45).map((p) => kicker(p, 1)),
  ...fourTimes(79, 65).map((p) => kicker(p, -1)),
  ...fourTimes(132, 26).map((p) => kicker(p, 1)),
  // Big ones that throw you up the bowl.
  ...fourTimes(127, 45).map((p) => kicker(p, 0, [14, 12, 4.2])),
];

export interface Pillar { x: number; z: number; r: number; top: number }

const cover = (r: number, top: number) => (p: { x: number; z: number }): Pillar => ({ ...p, r, top });
const LEGS = 8;
export const PILLARS: readonly Pillar[] = [
  // Cover on the floor.
  ...[[19, 20], [-19, 20], [-19, -20], [19, -20], [57, 16], [-57, 16], [-57, -16], [57, -16]].map(([x, z]) => ({ x: x!, z: z!, r: 1.8, top: 9 })),
  ...[...fourTimes(80, 14), ...fourTimes(77, 31), ...fourTimes(132, 11), ...fourTimes(134, -19), ...fourTimes(122, 59)].map(cover(1.8, 9)),
  // Wide towers.
  ...fourTimes(87, 45).map(cover(3, 13)),
  // The loop road's legs, between the ramps.
  ...Array.from({ length: LEGS }, (_, i) => ({ ...polar(40, ((i + 0.5) / LEGS) * 360), r: 1, top: LOOP.y - LOOP.thick })),
  // And the big circuit's.
  ...[-15, -5, 5, 15].flatMap((off) => fourTimes(ROAD.at, 45 + off)).map(cover(1, LOOP.y - LOOP.thick)),
];

const padsAt = (r: number, deg: number, y = bowlAt(r)) => fourTimes(r, deg).map((p) => ({ ...p, y }));
/** Where weapon pads are. They're spread evenly, so there's always one about 26 units away. */
export const PADS: readonly { x: number; z: number; y: number }[] = [
  // In the tunnel, up on the loop road, past its ends, and by the hump.
  { x: 0, z: 0, y: 0 },
  { ...polar(40, 45), y: LOOP.y },
  { ...polar(40, 225), y: LOOP.y },
  { x: 54, z: 0, y: 0 },
  { x: -54, z: 0, y: 0 },
  { x: 0, z: 27, y: 0 },
  { x: 0, z: -27, y: 0 },
  // The big circuit: in its tunnels and up on its roads.
  ...padsAt(ROAD.at, 0),
  ...padsAt(ROAD.at, 45, LOOP.y),
  // On the flat, inside the circuit and outside it.
  ...padsAt(77, 48),
  ...padsAt(78, 21),
  ...padsAt(136, 14),
  ...padsAt(148, -23),
  // Up the bowl.
  ...padsAt(160, 45),
];

/** Where cars start and come back, facing the middle. Each is 24 to 26 units from its nearest pad, so it's fair. In order, near and far take turns. */
export const SPAWNS: readonly { x: number; z: number; yaw: number }[] = [0, 90, 180, 270].flatMap((q) =>
  [[78, 3], [123, 36], [126, 63], [63, 66]].map(([r, deg]) => {
    const { x, z } = polar(r!, deg! + q);
    return { x, z, yaw: Math.atan2(-x, -z) };
  }));

/** The floor's height this far from the middle. */
export function bowlAt(r: number): number {
  const apron = STEEP_RADIUS - FLAT_RADIUS;
  if (r <= STEEP_RADIUS) return (APRON_SLOPE / (2 * apron)) * Math.max(0, r - FLAT_RADIUS) ** 2;
  const s = arcSine(r);
  return (APRON_SLOPE * apron) / 2 + ARC * (1 / Math.hypot(1, APRON_SLOPE) - Math.sqrt(1 - s * s));
}

/** How steeply the floor climbs this far from the middle. */
export function bowlSlope(r: number): number {
  if (r <= STEEP_RADIUS) return (APRON_SLOPE * Math.max(0, r - FLAT_RADIUS)) / (STEEP_RADIUS - FLAT_RADIUS);
  const s = arcSine(r);
  return s / Math.sqrt(1 - s * s);
}

/** On the arc: the sine of how steep it is. Past the rim it's as steep as the rim. */
const arcSine = (r: number) => APRON_SLOPE / Math.hypot(1, APRON_SLOPE) + (Math.min(r, RIM_RADIUS) - STEEP_RADIUS) / ARC;

/** How high the rim is. */
export const RIM_HEIGHT = bowlAt(RIM_RADIUS);
/** There's nothing past the rim: whatever goes over it falls out of sight. */
const NOTHING = -60;

/** Ramps, decks and pillars by where they are, so looking one up doesn't go through them all. */
const CELL = 16;
const CELLS = Math.ceil((FLAT_RADIUS * 2) / CELL);
const cells = Array.from({ length: CELLS * CELLS }, (_, i) => {
  const x = ((i % CELLS) + 0.5) * CELL - FLAT_RADIUS;
  const z = (Math.floor(i / CELLS) + 0.5) * CELL - FLAT_RADIUS;
  // Half a cell, and room for the biggest thing that asks: a car.
  const reach = CELL / 2 + CAR_RADIUS;
  return {
    slabs: SLABS.filter((s) => {
      const dx = x - s.x;
      const dz = z - s.z;
      const wide = reach * (Math.abs(s.ux) + Math.abs(s.uz));
      return Math.abs(dx * s.ux + dz * s.uz) <= s.hl + wide && Math.abs(dz * s.ux - dx * s.uz) <= s.hw + wide;
    }),
    pillars: PILLARS.filter((p) => Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) <= p.r + reach),
  };
});
const EMPTY: (typeof cells)[number] = { slabs: [], pillars: [] };
/** What could be touching a car here. */
function near(x: number, z: number): (typeof cells)[number] {
  const i = Math.floor((x + FLAT_RADIUS) / CELL);
  const j = Math.floor((z + FLAT_RADIUS) / CELL);
  return (i >= 0 && j >= 0 && i < CELLS && j < CELLS && cells[j * CELLS + i]) || EMPTY;
}

/** Whether a raised road is this way from the middle. `r` is how far (x, z) is. */
const alongDeck = (d: Deck, x: number, z: number, r: number) => d.half >= Math.PI || x * Math.cos(d.mid) + z * Math.sin(d.mid) >= r * Math.cos(d.half);
/** Whether this is over or under a raised road. */
const onDeck = (d: Deck, x: number, z: number, r: number) => r >= d.inner && r <= d.outer && alongDeck(d, x, z, r);

export interface Ground {
  y: number;
  /** How steeply it climbs along x and along z. */
  gx: number;
  gz: number;
}

/** What a car at this height stands on or would land on: the highest surface no more than a step above it. */
export function groundAt(x: number, z: number, y: number): Ground {
  const r = Math.hypot(x, z);
  const out: Ground = { y: bowlAt(r), gx: 0, gz: 0 };
  if (r > FLAT_RADIUS) {
    // Only ever the bowl out here.
    // A hair of slack, as places are rounded on their way to browsers.
    if (r > RIM_RADIUS + 0.05) return { ...out, y: NOTHING };
    const slope = bowlSlope(r);
    out.gx = (x / r) * slope;
    out.gz = (z / r) * slope;
    return out;
  }
  for (const d of DECKS) if (d.y <= y + STEP_UP && onDeck(d, x, z, r)) out.y = d.y;
  for (const s of near(x, z).slabs) {
    const dx = x - s.x;
    const dz = z - s.z;
    const l = dx * s.ux + dz * s.uz;
    const w = dz * s.ux - dx * s.uz;
    if (Math.abs(l) > s.hl || Math.abs(w) > s.hw) continue;
    const slope = (s.y1 - s.y0) / (2 * s.hl);
    const top = s.y0 + slope * (l + s.hl);
    if (top < out.y || top > y + STEP_UP) continue;
    out.y = top;
    out.gx = s.ux * slope;
    out.gz = s.uz * slope;
  }
  return out;
}

/** The lowest underside above this height, such as the tunnel's roof, or Infinity under open sky. */
export function ceilingAt(x: number, z: number, y: number): number {
  const r = Math.hypot(x, z);
  let low = Infinity;
  for (const d of DECKS) if (d.y > y + STEP_UP && onDeck(d, x, z, r)) low = d.y - d.thick;
  for (const s of near(x, z).slabs) {
    if (s.thick === Infinity) continue;
    const dx = x - s.x;
    const dz = z - s.z;
    if (Math.abs(dx * s.ux + dz * s.uz) > s.hl || Math.abs(dz * s.ux - dx * s.uz) > s.hw) continue;
    if (s.y0 > y + STEP_UP) low = Math.min(low, s.y0 - s.thick);
  }
  return low;
}

/** Which way, and how far, something has to move to be out of a wall. The direction is a unit vector. */
export interface Push { nx: number; nz: number; by: number }

/** Every wall a car touches at this height, one at a time through `out`. The bowl has none. */
export function wallsAt(x: number, z: number, y: number, out: (push: Push) => void): void {
  const r = Math.hypot(x, z);
  const radius = CAR_RADIUS;
  const height = CAR_HEIGHT;
  const { slabs, pillars } = near(x, z);
  for (const s of slabs) {
    const dx = x - s.x;
    const dz = z - s.z;
    const l = dx * s.ux + dz * s.uz;
    const w = dz * s.ux - dx * s.uz;
    if (Math.abs(l) > s.hl + radius || Math.abs(w) > s.hw + radius) continue;
    const cl = Math.max(-s.hl, Math.min(s.hl, l));
    const cw = Math.max(-s.hw, Math.min(s.hw, w));
    const top = s.y0 + ((s.y1 - s.y0) * (cl + s.hl)) / (2 * s.hl);
    if (top <= y + STEP_UP || top - s.thick >= y + height) continue;
    let nl = l - cl;
    let nw = w - cw;
    const d = Math.hypot(nl, nw);
    let by = radius - d;
    if (d > 1e-6) {
      if (by <= 0) continue;
      nl /= d;
      nw /= d;
    } else {
      // Inside it. Decks let go (the ground and the ceiling deal with those); solid ramps push you out the nearest side.
      if (s.thick !== Infinity) continue;
      const end = s.hl - l;
      const side = s.hw - Math.abs(w);
      nl = end < side ? 1 : 0;
      nw = end < side ? 0 : Math.sign(w) || 1;
      by = Math.min(end, side) + radius;
    }
    out({ nx: nl * s.ux - nw * s.uz, nz: nl * s.uz + nw * s.ux, by });
  }

  for (const d of DECKS) {
    if (d.y <= y + STEP_UP || d.y - d.thick >= y + height || r <= d.inner - radius || r >= d.outer + radius) continue;
    const inside = r < d.inner;
    if (!inside && r <= d.outer || !alongDeck(d, x, z, r)) continue;
    if (inside) out({ nx: -x / r, nz: -z / r, by: r - (d.inner - radius) });
    else out({ nx: x / r, nz: z / r, by: d.outer + radius - r });
  }

  for (const p of pillars) {
    if (y >= p.top || y + height <= 0) continue;
    const dx = x - p.x;
    const dz = z - p.z;
    const reach = p.r + radius;
    if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
    const d = Math.hypot(dx, dz);
    if (d >= reach) continue;
    if (d < 1e-6) out({ nx: 1, nz: 0, by: reach });
    else out({ nx: dx / d, nz: dz / d, by: reach - d });
  }
}

/** Whether a point is inside the floor, a deck, a ramp or a pillar: lasers stop here, and the camera stays out. Over the rim is open sky. */
export function solidAt(x: number, y: number, z: number): boolean {
  const r = Math.hypot(x, z);
  if (y < bowlAt(r)) return true;
  if (r > FLAT_RADIUS) return false;
  for (const d of DECKS) if (y < d.y && y > d.y - d.thick && onDeck(d, x, z, r)) return true;
  const { slabs, pillars } = near(x, z);
  for (const s of slabs) {
    const dx = x - s.x;
    const dz = z - s.z;
    const l = dx * s.ux + dz * s.uz;
    if (Math.abs(l) > s.hl || Math.abs(dz * s.ux - dx * s.uz) > s.hw) continue;
    const top = s.y0 + ((s.y1 - s.y0) * (l + s.hl)) / (2 * s.hl);
    if (y < top && y > top - s.thick) return true;
  }
  return pillars.some((p) => y < p.top && Math.hypot(x - p.x, z - p.z) < p.r);
}
