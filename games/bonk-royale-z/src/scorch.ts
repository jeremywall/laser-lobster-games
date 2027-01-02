/**
 * The burnt marks rockets leave behind: which surface each is on, and how it lies along it.
 *
 * It's only for looks. (What rockets destroy is in smash.ts: its marks go with it.) The server picks the surface
 * (`scorchOn`) and sends where the rocket went off and a number for what it marked, and every browser works out the same
 * mark from those and the map (`layScorch`). It's all plain math, so the tests can run it. scorches.ts draws them.
 */
import { groundAt, INLAND, raiseAt, raiseUnder, SHORE, slopeAt, trunkHeight, trunkRadius } from './arena.ts';
import type { Arena, Box, Look, Strip, Tree } from './arena.ts';
import { treeTurn } from './disguise.ts';
import { axesOf, runFoot, upOf, UPRIGHT, withinOf } from './lean.ts';
import type { Up } from './lean.ts';
import { builtOf, isGone, treeNow } from './smash.ts';

// Change these to tune the marks, in units.
/** A rocket that goes off further than this from everything solid leaves no mark. */
export const SCORCH_NEAR = 0.95;
/** How many marks the server remembers: as many as High draws. Lower levels draw the newest of them (see `SCORCHES_AT` in scorches.ts). */
export const SCORCH_MOST = 60;
/** How far a mark reaches from its middle: on the ground, on walls and other flat things, and round a tree's trunk. */
export const SCORCH_SIZE = { ground: 2.1, flat: 1.6, trunk: 1.1 } as const;

/** Where a rocket went off and what it marked (see `sideOf`), as it's sent: [id, x, y, z, what]. Newer marks have higher ids. */
export type Scorch = readonly [id: number, x: number, y: number, z: number, what: number];
/** What flies off something when a rocket hits it. */
export type Bits = 'dirt' | 'sand' | 'turf' | 'stone' | 'wood' | 'leaves' | 'metal';

export type Vec = readonly [number, number, number];
/** One side of a flat piece: what's on it has x, y and z times these, added up, no more than the last. The first three are 1 long. */
export type Edge = readonly [x: number, y: number, z: number, most: number];
/** A flat face, which way is out of it, and the pieces of it there are, each with straight edges. With `height`, it follows that instead of being quite flat. */
export interface Flat { way: 'flat'; at: Vec; out: Vec; pieces: Edge[][]; height?: (x: number, z: number) => number }
/** Something round and long: where its middle starts and which way it goes, how far along it marks can be, and how thick it is there. `bend` is how far its middle moves for each unit along it. */
interface Tube { way: 'tube'; at: Vec; along: Up; from: number; to: number; thick(at: number): number; bend: Vec }
/** A boulder: how far it reaches along each of its own sides if it was smooth, and the share of that it really does any way out from its middle. */
interface Ball { way: 'ball'; at: Vec; axes: readonly [Up, Up, Up]; size: Vec; reach(way: Vec): number }
type Shape = Flat | Tube | Ball | { way: 'ground' };

/** One side of something, or the ground. */
export interface Side {
  /** How far off it a spot is, or Infinity if that's not in front of it. */
  gap(x: number, y: number, z: number): number;
  shape: Shape;
  bits: readonly Bits[];
  /** How far what's drawn there stands out past it: window frames, a cabin's round logs. The mark's drawn over all of that (see scorches.ts). */
  stands: number;
  size: number;
}

/** How the ground's drawn, which isn't quite where it is. */
export interface Land {
  /** How far the ground is drawn above where it really is, up close (see `World.lies`). */
  lies(x: number, z: number): number;
  /** How a rock is drawn. */
  rockOf(box: Box): RockLook;
}
/** Which way a rock's turned, and how far out its surface is any way from its middle, next to a smooth one's. Both are only for looks, so the map doesn't say. */
export interface RockLook { turn: number; reach(way: Vec): number }
const SMOOTH: RockLook = { turn: 0, reach: () => 0.95 };
const PLAIN: Land = { lies: () => 0, rockOf: () => SMOOTH };

/** Rockets stop right on a surface, or a hair past it. Further behind one than this, a spot isn't in front of it. */
const BEHIND = 0.3;
/** How far a mark is over the ground as it's drawn. */
const LIFT = 0.03;
/** How far stones and roots on rough ground can still stand out of one. */
const ROUGH = 0.15;
/** The Island's sand is drawn this far out, and there's water past it. */
const SAND_ENDS = SHORE + 3.4;

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: Vec): Vec => {
  const long = Math.hypot(...v) || 1;
  return [v[0] / long, v[1] / long, v[2] / long];
};
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const edge = (x: number, y: number, z: number, most: number): Edge => {
  const long = Math.hypot(x, y, z);
  return [x / long, y / long, z / long, most / long];
};
/** How far past an edge a spot is, or less than 0 if it's within it. */
export const past = (e: Edge, x: number, y: number, z: number) => e[0] * x + e[1] * y + e[2] * z - e[3];

/** What's hit, for each kind of solid thing, and how far what's drawn on it stands out. */
const MADE_OF: Record<Look, { bits: readonly Bits[]; stands: number; roof?: { bits: readonly Bits[]; stands: number } }> = {
  building: { bits: ['stone'], stands: 0.3 },
  house: { bits: ['wood', 'stone'], stands: 0.25, roof: { bits: ['stone', 'wood'], stands: 0.15 } },
  shed: { bits: ['wood'], stands: 0.2 },
  crate: { bits: ['wood'], stands: 0.06 },
  rock: { bits: ['stone'], stands: 0.12 },
  car: { bits: ['metal'], stands: 0.25 },
  fence: { bits: ['wood'], stands: 0.08 },
  hedge: { bits: ['leaves'], stands: 0.25 },
  hut: { bits: ['wood'], stands: 0.25, roof: { bits: ['wood'], stands: 0.45 } },
  cabin: { bits: ['wood'], stands: 0.32, roof: { bits: ['wood'], stands: 0.15 } },
  log: { bits: ['wood'], stands: 0.14 },
  tower: { bits: ['stone'], stands: 0.3 },
  fountain: { bits: ['stone'], stands: 0.15 },
  bench: { bits: ['wood'], stands: 0.08 },
  cube: { bits: ['metal', 'stone'], stands: 0.08 },
  pyramid: { bits: ['stone'], stands: 0.08, roof: { bits: ['stone', 'metal'], stands: 0.08 } },
  wall: { bits: ['stone'], stands: 0.1 },
};
const GROUND_BITS: Record<Strip['look'], readonly Bits[]> = { road: ['stone'], sidewalk: ['stone'], lawn: ['dirt', 'turf'], sand: ['sand'], path: ['dirt', 'stone'] };

// --- The sides of things ---

/** How far in front of a flat face a spot is, or how far past its edges if that's more. */
function gapTo({ at, out, pieces }: Flat, x: number, y: number, z: number): number {
  const off = (x - at[0]) * out[0] + (y - at[1]) * out[1] + (z - at[2]) * out[2];
  if (off < -BEHIND) return Infinity;
  let least = Infinity;
  for (const piece of pieces) least = Math.min(least, Math.max(...piece.map((e) => past(e, x, y, z))));
  return Math.max(Math.abs(off), least);
}

/** Something's own sides: where the middle of its foot is, and which way each of them points. */
interface Frame { at: Vec; axes: readonly [Up, Up, Up] }
const PLAIN_AXES = axesOf(UPRIGHT);
const spotIn = ({ at, axes: [a, b, c] }: Frame, u: number, v: number, w: number): Vec => [
  at[0] + a[0] * u + b[0] * v + c[0] * w, at[1] + a[1] * u + b[1] * v + c[1] * w, at[2] + a[2] * u + b[2] * v + c[2] * w,
];
type Block = readonly [u0: number, u1: number, v0: number, v1: number, w0: number, w1: number];

/** One face of a block: across `axis` (0, 1 or 2), on its far side or its near one. */
function faceOf(frame: Frame, block: Block, axis: number, far: boolean): Flat {
  const middle = [0, 1, 2].map((k) => (block[k * 2]! + block[k * 2 + 1]!) / 2) as [number, number, number];
  middle[axis] = block[axis * 2 + (far ? 1 : 0)]!;
  const way = frame.axes[axis]!;
  const edges: Edge[] = [];
  for (const k of [0, 1, 2]) {
    if (k === axis) continue;
    for (const s of [0, 1]) {
      const spot = [...middle] as [number, number, number];
      spot[k] = block[k * 2 + s]!;
      const out = frame.axes[k]!.map((n) => (s ? n : -n)) as unknown as Vec;
      edges.push([...out, dot(out, spotIn(frame, ...spot))]);
    }
  }
  return { way: 'flat', at: spotIn(frame, ...middle), out: far ? way : [-way[0], -way[1], -way[2]], pieces: [edges] };
}
/** All of a block's faces but the one it stands on: its four sides, then its top. */
const facesOf = (frame: Frame, block: Block, top = true): Flat[] => [
  ...([[0, false], [0, true], [2, false], [2, true]] as const).map(([axis, far]) => faceOf(frame, block, axis, far)),
  ...(top ? [faceOf(frame, block, 1, true)] : []),
];

/** The faces of a pitched roof: each slope, then the walls' peaks under its ends. */
function roofFaces(r: NonNullable<Box['roof']>): Flat[] {
  const square: Edge[] = [[1, 0, 0, r.x1], [-1, 0, 0, -r.x0], [0, 0, 1, r.z1], [0, 0, -1, -r.z0]];
  const [mx, mz] = [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];
  const faces = r.slopes.map(([nx, nz, d]): Flat => ({
    way: 'flat', at: [mx, d - nx * mx - nz * mz, mz], out: unit([nx, 1, nz]),
    // As far as where the next slope is lower.
    pieces: [[...square, ...r.slopes.filter(([ox, oz]) => ox !== nx || oz !== nz).map(([ox, oz, o]) => edge(ox - nx, 0, oz - nz, o - d))]],
  }));
  if (r.slopes.length > 2) return faces;
  const under: Edge[] = [[0, -1, 0, -r.base], ...r.slopes.map(([nx, nz, d]) => edge(nx, 1, nz, d))];
  const alongX = r.slopes.every(([nx]) => nx === 0);
  for (const s of [-1, 1]) {
    const at: Vec = alongX ? [s < 0 ? r.x0 : r.x1, r.base, mz] : [mx, r.base, s < 0 ? r.z0 : r.z1];
    faces.push({ way: 'flat', at, out: alongX ? [s, 0, 0] : [0, 0, s], pieces: [under] });
  }
  return faces;
}

/** The sides of something long that follows the ground, in steps, `from` over its foot: its four sides, then its top. */
function runFaces(b: Box, run: NonNullable<Box['run']>, from: number): { shape: Flat; gap?: Side['gap'] }[] {
  const n = run.feet.length - 1;
  const [start, long] = run.alongX ? [b.x0, b.x1 - b.x0] : [b.z0, b.z1 - b.z0];
  const along = (s: number, most: number): Edge => (run.alongX ? [s, 0, 0, most] : [0, 0, s, most]);
  const steps = run.feet.slice(0, n).map((foot, i): Edge[] => {
    const at = start + (long * i) / n;
    const rise = ((run.feet[i + 1]! - foot) * n) / long;
    const over = (up: number, s: number) => edge(run.alongX ? -rise * s : 0, s, run.alongX ? 0 : -rise * s, (foot - rise * at + up) * s);
    return [along(1, at + long / n), along(-1, -at), over(run.tall, 1), over(from, -1)];
  });
  const [mx, mz] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
  const square: Edge[] = [[1, 0, 0, b.x1], [-1, 0, 0, -b.x0], [0, 0, 1, b.z1], [0, 0, -1, -b.z0]];
  const sides = ([[-1, 0], [1, 0], [0, -1], [0, 1]] as const).map(([x, z]): { shape: Flat } => {
    const at: Vec = [x < 0 ? b.x0 : x > 0 ? b.x1 : mx, 0, z < 0 ? b.z0 : z > 0 ? b.z1 : mz];
    // An end only has the last step's height, and its own width.
    const isEnd = run.alongX ? x !== 0 : z !== 0;
    const step = steps[(x || z) < 0 ? 0 : n - 1]!;
    const wide = square.filter((e) => e[0] * x === 0 && e[2] * z === 0);
    return { shape: { way: 'flat', at: [at[0], runFoot(b, run, at[0], at[2]) + run.tall / 2, at[2]], out: [x, 0, z], pieces: isEnd ? [[...wide, ...step.slice(2)]] : steps } };
  });
  const height = (x: number, z: number) => runFoot(b, run, x, z) + run.tall;
  const top: Flat = { way: 'flat', at: [mx, height(mx, mz), mz], out: UPRIGHT, pieces: steps.map((step) => [...square, ...step.slice(0, 2)]), height };
  return [...sides, {
    shape: top,
    gap: (x, y, z) => {
      const off = y - height(x, z);
      return off < -BEHIND ? Infinity : Math.max(Math.abs(off), ...square.map((e) => past(e, x, y, z)));
    },
  }];
}

/** Everything a box can be marked on. They're always in the same order, as a mark says which it's on by its place in the list. */
export function sidesOf(b: Box, rock = SMOOTH): Side[] {
  const { bits, stands, roof } = MADE_OF[b.look];
  const side = (shape: Shape, gap?: Side['gap'], more: Partial<Side> = {}): Side => (
    { shape, gap: gap ?? ((x, y, z) => gapTo(shape as Flat, x, y, z)), bits, stands, size: SCORCH_SIZE.flat, ...more }
  );
  if (b.run) return runFaces(b, b.run, b.look === 'fence' ? 0.15 : 0).map(({ shape, gap }) => side(shape, gap));
  const [mx, mz, y] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, b.y ?? 0];
  const l = b.lean;
  const frame: Frame = l ? { at: [l.x, l.y, l.z], axes: [l.ax, l.up, l.az] } : { at: [mx, y, mz], axes: PLAIN_AXES };
  const [w, d, tall] = l ? [l.wide, l.deep, l.tall] : [(b.x1 - b.x0) / 2, (b.z1 - b.z0) / 2, b.h - y];
  const low = (b.foot ?? y) - y;
  const within = (px: number, py: number, pz: number) => withinOf({ x: frame.at[0], y: frame.at[1], z: frame.at[2] }, frame.axes, px, py, pz);
  const alongX = w > d;
  switch (b.look) {
    case 'rock': {
      // It's drawn as a boulder a bit bigger than the box it stops shots with, and turned.
      const [sin, cos] = [Math.sin(rock.turn), Math.cos(rock.turn)];
      const axes = [spotOf(frame, cos, 0, -sin), frame.axes[1], spotOf(frame, sin, 0, cos)] as const;
      const size: Vec = [(w * 2) / 1.6, tall / 1.2, (d * 2) / 1.6];
      return [side({ way: 'ball', at: spotIn(frame, 0, tall * 0.42, 0), axes, size, reach: rock.reach }, (x, y, z) => {
        const [u, v, k] = within(x, y, z);
        return Math.max(Math.abs(u) - w, Math.abs(k) - d, v - tall, -v, 0);
      }, { size: clamp(Math.min(...size), 0.7, SCORCH_SIZE.flat) })];
    }
    case 'log': {
      const [r, half] = [tall / 2, Math.max(w, d)];
      const axis = alongX ? 0 : 2;
      const ends = [false, true].map((far) => {
        const face = faceOf(frame, [-w, w, 0, tall, -d, d], axis, far);
        const across = frame.axes[alongX ? 2 : 0];
        const up = frame.axes[1];
        const middle = spotIn(frame, ...(alongX ? [far ? w : -w, r, 0] : [0, r, far ? d : -d]) as [number, number, number]);
        return side({ ...face, pieces: [roundPiece(middle, across, up, r * 0.97)] });
      });
      const along = frame.axes[axis];
      return [...ends, side({ way: 'tube', at: spotIn(frame, 0, r, 0), along, from: -half, to: half, thick: () => r * 0.95, bend: [0, 0, 0] }, (x, y, z) => {
        const at = within(x, y, z);
        const off = Math.max(Math.abs(at[alongX ? 2 : 0]) - r, Math.abs(at[1] - r) - r);
        return off < -BEHIND ? Infinity : Math.max(off, Math.abs(at[axis]) - half, 0);
      }, { size: SCORCH_SIZE.trunk })];
    }
    case 'tower': {
      // Round, and narrower at the top, where there's a lamp room.
      const top: Flat = { way: 'flat', at: [mx, b.h, mz], out: UPRIGHT, pieces: [roundPiece([mx, b.h, mz], [1, 0, 0], [0, 0, 1], w * 0.74)] };
      return [side({ way: 'tube', at: [mx, y, mz], along: UPRIGHT, from: low, to: tall, thick: (at) => w * (1 - 0.24 * clamp(at / tall, 0, 1)) * 0.985, bend: [0, 0, 0] }, (x, py, z) => {
        const off = Math.max(Math.abs(x - mx) - w, Math.abs(z - mz) - d);
        return off < -BEHIND ? Infinity : Math.max(off, py - b.h, y + low - py, 0);
      }), side(top)];
    }
    case 'car': {
      // A body with a cabin on it, which is a bit nearer the back (see `drawCar` in world.ts).
      const [front, back] = [1.4, 0.9];
      const [a0, a1] = b.tint % 2 ? [back, front] : [front, back];
      const [long, wide] = [Math.max(w, d), Math.min(w, d)];
      const block = (from: number, to: number, v0: number, v1: number, half: number): Block => (alongX ? [from, to, v0, v1, -half, half] : [-half, half, v0, v1, from, to]);
      return [...facesOf(frame, block(-long + 0.1, long - 0.1, 0.3, 0.95, wide - 0.05)), ...facesOf(frame, block(-long + a0, long - a1, 0.95, tall, wide - 0.17))].map((face) => side(face));
    }
    case 'bench':
      return facesOf(frame, [-w, w, 0.4, tall, -d, d]).map((face) => side(face));
    case 'shed':
      // Its flat roof is a slab on top of its walls.
      return facesOf(frame, [-w, w, low, tall, -d, d]).map((face, k) => (k < 4 ? side(face)
        : side(faceOf(frame, [-w - 0.2, w + 0.2, 0, tall + 0.18, -d - 0.2, d + 0.2], 1, true), (x, py, z) => gapTo(face, x, py, z))));
    case 'fence':
      return facesOf(frame, [-w, w, 0.15, tall, -d, d]).map((face) => side(face));
    default: {
      // There's water in the top of a fountain, and a roof over some walls.
      const faces = facesOf(frame, [-w, w, low, tall, -d, d], !b.roof && b.look !== 'fountain').map((face) => side(face));
      return b.roof ? [...faces, ...roofFaces(b.roof).map((face) => side(face, undefined, roof))] : faces;
    }
  }
}
const spotOf = (frame: Frame, u: number, v: number, w: number): Up => {
  const spot = spotIn(frame, u, v, w);
  return [spot[0] - frame.at[0], spot[1] - frame.at[1], spot[2] - frame.at[2]];
};
/** The edges of something round and flat, near enough. */
const roundPiece = (middle: Vec, a: Vec, b: Vec, radius: number): Edge[] => Array.from({ length: 12 }, (_, i) => {
  const [sin, cos] = [Math.sin((i * Math.PI) / 6), Math.cos((i * Math.PI) / 6)];
  const out: Vec = [a[0] * cos + b[0] * sin, a[1] * cos + b[1] * sin, a[2] * cos + b[2] * sin];
  return [...out, dot(out, middle) + radius];
});

/** A tree's trunk. What's drawn gets thinner on the way up, and a palm's leans. */
function trunkOf(t: Tree): Side {
  const [radius, high] = [trunkRadius(t), trunkHeight(t)];
  const yaw = treeTurn(t.x, t.z);
  const lean = t.kind === 'palm' ? 0.08 : 0;
  const [leanX, leanZ] = t.lean ?? [0, 0];
  return {
    bits: ['wood', 'leaves'], stands: 0.18, size: SCORCH_SIZE.trunk,
    shape: {
      way: 'tube', at: [t.x, t.y, t.z], along: UPRIGHT, from: 0, to: high, bend: [Math.cos(yaw) * lean + leanX, 0, -Math.sin(yaw) * lean + leanZ],
      thick: (at) => (t.kind === 'palm' ? 0.31 - (at / t.size) * 0.009 : 0.42 - (at / t.size) * 0.055) * t.size * 0.95,
    },
    gap: (x, y, z) => Math.max(Math.abs(Math.hypot(x - t.x, z - t.z) - radius), t.y - 1 - y, y - t.y - high),
  };
}

/** What the ground's covered in at (x, z). */
function groundBits(a: Arena, x: number, z: number): readonly Bits[] {
  let on: Strip | null = null;
  const most = raiseAt(a, x, z);
  for (const s of a.strips) if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && raiseAt({ ...a, strips: [s] }, x, z) === most) on = s;
  if (on) return GROUND_BITS[on.look];
  if (a.round) return Math.hypot(x, z) < INLAND ? GROUND_BITS.lawn : GROUND_BITS.sand;
  return a.kind === 'city' || a.kind === 'neon' ? GROUND_BITS.path : GROUND_BITS.lawn;
}

/** A box's sides are numbered from its own number times this. */
const SIDES = 16;
/** What a mark is on, from its number: 0 is the ground, more than that is a side of a box, and less is a tree. Null if there's no such thing. */
export function sideOf(a: Arena, [, x, , z, what]: Scorch, rockOf: Land['rockOf'] = PLAIN.rockOf): Side | null {
  if (what === 0) return { shape: { way: 'ground' }, gap: (px, py, pz) => groundGap(a, px, py, pz), bits: groundBits(a, x, z), stands: 0.03, size: SCORCH_SIZE.ground };
  if (isMarkGone(a, what)) return null;
  if (what < 0) {
    const tree = treeNow(a, -what - 1);
    return tree ? trunkOf(tree) : null;
  }
  const box = builtOf(a).boxes[Math.floor((what - 1) / SIDES)];
  return box ? sidesOf(box, rockOf(box))[(what - 1) % SIDES] ?? null : null;
}
/** Whether what a mark was on has been destroyed since, and the mark with it. */
export const isMarkGone = (a: Arena, what: number): boolean => what !== 0 && isGone(a, what < 0 ? builtOf(a).boxes.length - what - 1 : Math.floor((what - 1) / SIDES));
function groundGap(a: Arena, x: number, y: number, z: number): number {
  if (a.round && Math.hypot(x, z) > SAND_ENDS) return Infinity;
  const [sx, sz] = slopeAt(a, x, z, 0.3);
  const off = (y - groundAt(a, x, z)) / Math.hypot(sx, 1, sz);
  return off < -BEHIND ? Infinity : Math.abs(off);
}

/**
 * What a rocket going off at (x, y, z) marks: whatever solid is nearest, if anything's within `SCORCH_NEAR`. Null if it's in the
 * air, or over the sea.
 */
export function scorchOn(a: Arena, x: number, y: number, z: number): number | null {
  let [best, what]: [number, number | null] = [SCORCH_NEAR, null];
  const look = (gap: number, which: number) => { if (gap < best) [best, what] = [gap, which]; };
  const { boxes, trees } = builtOf(a);
  boxes.forEach((b, i) => {
    const r = b.lean ?? b.roof ?? b;
    if (x < r.x0 - SCORCH_NEAR || x > r.x1 + SCORCH_NEAR || z < r.z0 - SCORCH_NEAR || z > r.z1 + SCORCH_NEAR) return;
    if (!isGone(a, i)) sidesOf(b).forEach((side, k) => look(side.gap(x, y, z), 1 + i * SIDES + k));
  });
  trees.forEach((t, i) => {
    if (Math.abs(x - t.x) < 1 + SCORCH_NEAR && Math.abs(z - t.z) < 1 + SCORCH_NEAR && !isGone(a, boxes.length + i)) look(trunkOf(t).gap(x, y, z), -1 - i);
  });
  look(groundGap(a, x, y, z), 0);
  return what;
}

// --- Laying a mark on one ---

/** A mark's corners and triangles. */
export interface Laid {
  /** Where each corner is, which way is out of the surface there, and where on the mark it is: -1 to 1 each way. */
  at: number[];
  out: number[];
  on: number[];
  /** How much of it shows at each corner: it fades out where the sand meets the sea. */
  shows: number[];
  triangles: number[];
  /** Which way is out in the middle of it. */
  facing: Vec;
  /** How far what's drawn there stands out past it (see `Side.stands`). */
  stands: number;
  side: Side;
}
/** However a mark lies, it never has more corners or triangles than this, with this many squares each way where it has to bend. */
export const mostCorners = (cells: number): number => Math.max(40, (cells + 1) ** 2);
export const mostTriangles = (cells: number): number => Math.max(38, cells * cells * 2);

/**
 * Lays a mark along what it's on, in up to `cells` by `cells` squares where that isn't flat. On the ground it follows the hills, as
 * they're drawn. On anything flat it's cut off at the edges. Round a trunk, a log or a rock it bends.
 */
export function layScorch(a: Arena, scorch: Scorch, cells: number, land: Land = PLAIN): Laid | null {
  const side = sideOf(a, scorch, land.rockOf);
  if (!side) return null;
  const [id, x, y, z] = scorch;
  const laid: Laid = { at: [], out: [], on: [], shows: [], triangles: [], facing: UPRIGHT, stands: side.stands, side };
  const corner = (at: Vec, out: Vec, s: number, t: number, shows = 1) => {
    laid.at.push(...at);
    laid.out.push(...out);
    laid.on.push(s, t);
    laid.shows.push(shows);
  };
  /** A sheet of squares, each corner of it put where `spot` says: from -1 to 1 across, and up. */
  const sheet = (spot: (s: number, t: number) => void) => {
    for (let k = 0; k <= cells; k++) for (let i = 0; i <= cells; i++) spot((i / cells) * 2 - 1, (k / cells) * 2 - 1);
    for (let k = 0; k < cells; k++) for (let i = 0; i < cells; i++) {
      const n = k * (cells + 1) + i;
      laid.triangles.push(n, n + 1, n + cells + 2, n, n + cells + 2, n + cells + 1);
    }
  };
  const { shape, size } = side;
  /** Nothing with a foot in the ground is marked under it. */
  const above = ([px, py, pz]: Vec): Vec => [px, Math.max(py, groundAt(a, px, pz)), pz];

  if (shape.way === 'ground') {
    const up = upOf(...slopeAt(a, x, z, size / 2));
    laid.facing = up;
    const [ax, , az] = axesOf(up);
    const raise = raiseUnder(a, x - size, x + size, z - size, z + size)[1] + LIFT;
    const near = size / cells / 2;
    sheet((s, t) => {
      // Up the picture is toward -z, so it's always lit from the side the sun's on.
      const [px, pz] = [x + (ax[0] * s - az[0] * t) * size, z + (ax[2] * s - az[2] * t) * size];
      // Over the highest of it round each corner, so what's between two corners is hardly ever higher.
      let most = land.lies(px, pz);
      for (const [dx, dz] of [[near, 0], [-near, 0], [0, near], [0, -near]] as const) most = Math.max(most, land.lies(px + dx, pz + dz));
      const shows = a.round ? clamp(SAND_ENDS - Math.hypot(px, pz), 0, 1) : 1;
      if (most !== 0) laid.stands = ROUGH;
      corner([px, groundAt(a, px, pz) + most + raise, pz], upOf(...slopeAt(a, px, pz, 0.5)), s, t, shows);
    });
    // Along the top of a ridge a straight line between two corners cuts through it, so those go up until it doesn't.
    const more = laid.shows.map(() => 0);
    for (let i = 0; i < laid.triangles.length; i += 3) {
      const [p, q, r] = laid.triangles.slice(i, i + 3) as [number, number, number];
      // The middle of each side, and of the whole triangle.
      for (const ends of [[p, q], [q, r], [r, p], [p, q, r]]) {
        const [mx, my, mz] = [0, 1, 2].map((k) => ends.reduce((sum, n) => sum + laid.at[n * 3 + k]!, 0) / ends.length) as [number, number, number];
        const under = groundAt(a, mx, mz) + Math.min(0, land.lies(mx, mz)) + raise - LIFT * 0.8 - my;
        if (under > 0) for (const n of ends) more[n] = Math.max(more[n]!, under);
      }
    }
    more.forEach((up, i) => { laid.at[i * 3 + 1] = laid.at[i * 3 + 1]! + up; });
    return laid;
  }

  // Turned its own way, or flipped, so no two next to each other look the same.
  const [flipS, flipT] = [id % 2 ? 1 : -1, id % 4 > 1 ? 1 : -1];
  if (shape.way === 'tube') {
    const { at, along, from, to, thick, bend } = shape;
    const height = clamp((x - at[0]) * along[0] + (y - at[1]) * along[1] + (z - at[2]) * along[2], from, to);
    const middleAt = (h: number): Vec => [at[0] + along[0] * h + bend[0] * h, at[1] + along[1] * h + bend[1] * h, at[2] + along[2] * h + bend[2] * h];
    const e1 = unit(cross(Math.abs(along[1]) > 0.9 ? [0, 0, 1] : UPRIGHT, along));
    const e2 = cross(along, e1);
    const middle = [at[0] + along[0] * height, at[1] + along[1] * height, at[2] + along[2] * height] as const;
    const off: Vec = [x - middle[0], y - middle[1], z - middle[2]];
    const way = Math.atan2(dot(off, e2), dot(off, e1));
    laid.facing = [0, 1, 2].map((k) => e1[k]! * Math.cos(way) + e2[k]! * Math.sin(way)) as unknown as Vec;
    // It never goes so far round that its two sides meet.
    const round = Math.min(size, thick(height) * Math.PI * 0.9) / size;
    const [low, high] = [Math.max(from - height, -size) / size, Math.min(to - height, size) / size];
    sheet((s, t) => {
      const up = (low + ((t + 1) / 2) * (high - low)) * size;
      const r = thick(height + up);
      const turn = way + (s * round * size) / thick(height);
      const out = [0, 1, 2].map((k) => e1[k]! * Math.cos(turn) + e2[k]! * Math.sin(turn)) as unknown as Vec;
      const m = middleAt(height + up);
      corner(above([m[0] + out[0] * r, m[1] + out[1] * r, m[2] + out[2] * r]), out, s * round * flipS, (up / size) * flipT);
    });
    return laid;
  }
  if (shape.way === 'ball') {
    const { at, axes, size: reach, reach: share } = shape;
    const off: Vec = [x - at[0], y - at[1], z - at[2]];
    const q = unit(axes.map((axis, k) => dot(off, axis) / reach[k]!) as unknown as Vec);
    const outAt = (p: Vec) => unit([0, 1, 2].map((k) => axes.reduce((sum, axis, i) => sum + (axis[k]! * p[i]!) / reach[i]!, 0)) as unknown as Vec);
    const out = (laid.facing = outAt(q));
    const [u, v] = acrossOf(out, 0);
    sheet((s, t) => {
      const d: Vec = [0, 1, 2].map((k) => (u[k]! * s + v[k]! * t) * size) as unknown as Vec;
      const p = unit(q.map((n, i) => n + dot(d, axes[i]!) / reach[i]!) as unknown as Vec);
      const far = share(p);
      const spot = [0, 1, 2].map((k) => at[k]! + axes.reduce((sum, axis, i) => sum + axis[k]! * p[i]! * reach[i]! * far, 0)) as unknown as Vec;
      corner(above(spot), outAt(p), s * flipS, t * flipT);
    });
    return laid;
  }

  const { at, pieces, height } = shape;
  let { out } = shape;
  if (height) {
    const reach = 0.3;
    out = upOf((height(x + reach, z) - height(x - reach, z)) / (reach * 2), (height(x, z + reach) - height(x, z - reach)) / (reach * 2));
  }
  laid.facing = out;
  const away = height ? (y - height(x, z)) * out[1] : (x - at[0]) * out[0] + (y - at[1]) * out[1] + (z - at[2]) * out[2];
  let middle: Vec = [x - out[0] * away, y - out[1] * away, z - out[2] * away];
  // Its middle is on the face, not off the edge of it.
  const nearest = pieces.reduce((a, b) => (Math.max(...b.map((e) => past(e, ...middle))) < Math.max(...a.map((e) => past(e, ...middle))) ? b : a));
  for (const e of nearest) {
    const over = past(e, ...middle);
    if (over > 0) middle = [middle[0] - e[0] * over, middle[1] - e[1] * over, middle[2] - e[2] * over];
  }
  const [u, v] = acrossOf(out, id * 2.399963);
  // What's under the ground isn't marked.
  const [gx, gz] = slopeAt(a, middle[0], middle[2], 0.5);
  const ground = edge(gx, -1, gz, gx * middle[0] + gz * middle[2] - groundAt(a, middle[0], middle[2]));
  for (const piece of pieces) {
    let spots: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const spot = ([s, t]: [number, number]): Vec => [0, 1, 2].map((k) => middle[k]! + (u[k]! * s + v[k]! * t) * size) as unknown as Vec;
    for (const e of [...piece, ground]) {
      const offs = spots.map((p) => past(e, ...spot(p)));
      spots = spots.flatMap((p, i) => {
        const k = (i + spots.length - 1) % spots.length;
        const [now, was, before] = [offs[i]!, offs[k]!, spots[k]!];
        // Where the side it came in on crosses the edge.
        const cut: [number, number][] = (now > 0) !== (was > 0) ? [[before[0] + ((p[0] - before[0]) * was) / (was - now), before[1] + ((p[1] - before[1]) * was) / (was - now)]] : [];
        return now > 0 ? cut : [...cut, p];
      });
    }
    if (spots.length < 3) continue;
    const first = laid.shows.length;
    for (const p of spots) {
      const [px, py, pz] = spot(p);
      corner([px, height ? height(px, pz) : py, pz], out, p[0], p[1]);
    }
    for (let i = 2; i < spots.length; i++) laid.triangles.push(first, first + i - 1, first + i);
  }
  return laid;
}

/** Two ways across a surface, square to each other, turned by `turn`: with `out` they go round the way corners do. */
export function acrossOf(out: Vec, turn: number): [Vec, Vec] {
  const up: Vec = Math.abs(out[1]) < 0.95 ? UPRIGHT : [0, 0, -1];
  const v = unit([0, 1, 2].map((k) => up[k]! - out[k]! * dot(up, out)) as unknown as Vec);
  const u = cross(v, out);
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  return [[0, 1, 2].map((k) => u[k]! * cos + v[k]! * sin) as unknown as Vec, [0, 1, 2].map((k) => v[k]! * cos - u[k]! * sin) as unknown as Vec];
}
