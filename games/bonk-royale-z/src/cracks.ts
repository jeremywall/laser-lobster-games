/**
 * What rockets do to buildings, houses, huts and cabins: two leave one damaged and five badly damaged, and it never falls.
 *
 * It's only a look, and nothing here changes a box: it's as solid, as big and as good to hide behind as ever. The server counts
 * the rockets and where each went off (`hitBuildings`) and sends that as a short text, and every browser works out the same cracks,
 * broken windows and rubble from it and the map (`layCracks`). It's all plain math, so the tests can run it. crackwork.ts draws them.
 */
import { groundAt, raiseAt, raiseUnder, seeded, standAt } from './arena.ts';
import type { Arena, Box, Look } from './arena.ts';
import type { Up } from './lean.ts';
import { acrossOf, past, sidesOf } from './scorch.ts';
import type { Edge, Flat, Vec } from './scorch.ts';
import { builtOf, one, two, valueAt } from './smash.ts';

// Change these to tune it, in units.
/** How many rockets leave a building damaged, and badly damaged. Any after that only leave scorch marks. */
export const DAMAGED = 2;
export const WRECKED = 5;
/** A rocket counts against a building if it goes off this close to its walls, its roof or its foundation. */
export const HIT_NEAR = 1.5;
/** How far the cracks reach round where a rocket hit, in each look, and how much further for each more that hit the same place, which is anywhere within `SAME`. */
export const CRACK_SIZE = { damaged: 3, bad: 3.8, more: 0.35 } as const;
/** That's for a building at least this wide. On a narrower one they're smaller, down to this share of it, so there's still some wall to see. */
const CRACK_FULL = { wide: 9, least: 0.68 } as const;
const SAME = 1.6;
/** Windows this close to where one hit are broken: at most so many in a building, and always the nearest. */
const WINDOWS_NEAR = { damaged: 2.8, bad: 4.2 } as const;
export const WINDOWS_MOST = 16;
/** How much trim is missing round where one hit, and round the eaves over it. */
export const TRIM_GONE = { damaged: 0.75, bad: 1.05 } as const;
/** How high a piece of rubble can be, and how far out from the wall it lies. */
export const RUBBLE_HIGH = 0.34;
const RUBBLE_OUT = 1.9;
/** A piece's middle is this share of its height over the ground, so it's a little way into it. And how far round it the ground's looked at. */
export const SUNK = 0.35;
const ROUND = 0.3;

export type Wear = 'whole' | 'damaged' | 'bad';
/** What each kind that gets damaged is made of: its walls, and its roof. Whatever isn't here never shows any: the lighthouse, sheds and the rest. */
type Stuff = 'stone' | 'wood' | 'tiles';
const MADE_OF: Partial<Record<Look, { wall: Stuff; roof: Stuff; /** Its boards and straw go up and down, not along. */ upright?: boolean }>> = {
  building: { wall: 'stone', roof: 'stone' }, house: { wall: 'wood', roof: 'tiles' }, cabin: { wall: 'wood', roof: 'tiles' }, hut: { wall: 'wood', roof: 'wood', upright: true },
};
export const canCrack = (b: Pick<Box, 'look'>): boolean => !!MADE_OF[b.look];
export const wearOf = (rockets: number): Wear => (rockets >= WRECKED ? 'bad' : rockets >= DAMAGED ? 'damaged' : 'whole');

// --- Counting the rockets ---

/** Where the rockets that hit each building went off, three letters each, by the building's place among the boxes the map was built with. Only as many as make a difference. */
export type Hits = Map<number, string>;
/** From one corner of a building to the other, roof, foundation and all. */
const reachOf = (b: Box) => {
  const r = b.roof ?? b;
  return [[r.x0, r.x1], [b.foot ?? b.y ?? 0, b.roof?.top ?? b.h], [r.z0, r.z1]] as const;
};
const FINE = 63;

/** Counts a rocket going off at (x, y, z) against every building it hit. Returns whether any looks different for it. */
export function hitBuildings(a: Arena, hits: Hits, x: number, y: number, z: number): boolean {
  let changed = false;
  builtOf(a).boxes.forEach((b, i) => {
    const r = b.roof ?? b;
    if (!canCrack(b) || x < r.x0 - HIT_NEAR || x > r.x1 + HIT_NEAR || z < r.z0 - HIT_NEAR || z > r.z1 + HIT_NEAR) return;
    const before = hits.get(i) ?? '';
    if (before.length >= WRECKED * 3 || !sidesOf(b).some((side) => side.gap(x, y, z) <= HIT_NEAR)) return;
    const spot = reachOf(b).map(([from, to], k) => one(Math.round(Math.min(1, Math.max(0, ([x, y, z][k]! - from) / (to - from))) * FINE))).join('');
    hits.set(i, before + spot);
    if (hits.get(i)!.length >= DAMAGED * 3) changed = true;
  });
  return changed;
}

/** Every building that looks any different, as a short text: two letters for which, one for how many rockets, and three for where each went off. */
export const packHits = (hits: Hits): string => [...hits].filter(([, spots]) => spots.length >= DAMAGED * 3).map(([index, spots]) => two(index) + one(spots.length / 3) + spots).join('');
export function unpackHits(text: string): Hits {
  const hits: Hits = new Map();
  for (let i = 0; i + 3 <= text.length;) {
    const end = i + 3 + valueAt(text, i + 2) * 3;
    hits.set(valueAt(text, i) * 64 + valueAt(text, i + 1), text.slice(i + 3, end));
    i = end;
  }
  return hits;
}

/** A place on a building that's been hit: where, and by how many rockets. */
export interface Place { at: Vec; many: number }
export function placesOf(b: Box, spots: string): Place[] {
  const reach = reachOf(b);
  const places: { at: Vec; many: number }[] = [];
  for (let i = 0; i + 3 <= spots.length; i += 3) {
    const at = reach.map(([from, to], k) => from + ((to - from) * valueAt(spots, i + k)) / FINE) as unknown as Vec;
    const same = places.find((p) => far(p.at, at) < SAME);
    if (same) same.many++;
    else places.push({ at, many: 1 });
  }
  return places;
}
const far = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Where trim's missing from a building, and how far round each: where it was hit, and the edge of its roof over that. */
export function trimGone(b: Box, spots: string): { at: Vec; reach: number }[] {
  const wear = wearOf(spots.length / 3);
  if (wear === 'whole') return [];
  const reach = TRIM_GONE[wear];
  return placesOf(b, spots).flatMap(({ at }) => {
    if (!b.roof) return [{ at, reach }];
    const { x0, x1, z0, z1, base } = b.roof;
    const [x, , z] = at;
    const edges: Vec[] = [[x0, base, z], [x1, base, z], [x, base, z0], [x, base, z1]];
    return [{ at, reach }, { at: edges.reduce((p, q) => (Math.hypot(q[0] - x, q[2] - z) < Math.hypot(p[0] - x, p[2] - z) ? q : p)), reach: reach * 0.8 }];
  });
}

// --- Its windows ---

/** A pane of glass: its middle, which way it faces, and how wide and high it is. */
interface Pane { at: Vec; out: Vec; wide: number; high: number }
/** Every window on a building, in the same places as they're drawn (`dressBuilding` in world.ts, and the walls in scenery.ts). A hut has blinds, and no glass. */
export function windowsOf(b: Box): Pane[] {
  const [mx, mz, y] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, b.y ?? 0];
  const panes: Pane[] = [];
  for (const [cx, cz, long, sin, cos] of [[mx, b.z1, b.x1 - b.x0, 0, 1], [mx, b.z0, b.x1 - b.x0, 0, -1], [b.x1, mz, b.z1 - b.z0, 1, 0], [b.x0, mz, b.z1 - b.z0, -1, 0]] as const) {
    const pane = (along: number, up: number, wide: number, high: number, over = 0.014) => panes.push({ at: [cx + along * cos + over * sin, y + up, cz - along * sin + over * cos], out: [sin, 0, cos], wide, high });
    if (b.look === 'building') {
      const tiles = Math.max(1, Math.round(long / 7));
      const rows = Math.max(1, Math.round((b.h - y - 3.5) / 7));
      const [wide, high] = [long / tiles, (b.h - y - 3.5) / rows];
      for (let i = 0; i < tiles; i++) {
        const left = -long / 2 + i * wide;
        for (const s of [-1, 1]) pane(left + wide / 2 + (s * 1.873 * wide) / 7, 1.67, (2.58 * wide) / 7, 2.66);
        for (let row = 0; row < rows; row++) for (const u of [0.25, 0.75]) for (const v of [0.246, 0.746]) pane(left + u * wide, 3.5 + (row + v) * high, (1.91 * wide) / 7, (2.3 * high) / 7);
      }
    } else if (b.look === 'house') {
      for (const along of sin ? [-10 / 3, 0, 10 / 3] : [-10 / 3, 10 / 3]) pane(along, 2.25, 1.3, 1.875);
    } else if (b.look === 'cabin') {
      for (const along of sin ? [0] : [-2.5, 2.5]) pane(along, 1.75, 1.1, 1, 0.246);
    }
  }
  return panes;
}

// --- Laying the cracks ---

/** One picture on the sheet of them (see crackwork.ts): a row for what it's on and a column for which. In the first three rows the first two are damaged and the others badly damaged. The last is broken windows. */
export const LOOKS = 4;
const ROWS: Record<Stuff, number> = { stone: 0, wood: 1, tiles: 2 };
const WINDOW_ROW = 3;
/** How much of its square a picture fills, so none of the next one ever shows. */
export const FILLS = 0.97;

/** Everything there is to draw on one building. */
export interface Laid {
  wear: Wear;
  /** Where each corner is, which way is out of the wall there, where on the sheet of pictures it is, and how far what's drawn there stands out past it. */
  at: number[];
  out: number[];
  on: number[];
  nearer: number[];
  triangles: number[];
  /** Where smoke comes out of it, if it's badly damaged. */
  smoke: Vec | null;
}
/** A building never has more corners or triangles than this. */
export const MOST_CORNERS = 640;
export const MOST_TRIANGLES = 900;

/** How far the ground's drawn above where it really is (see `World.lies`). */
export type Lies = (x: number, z: number) => number;
type Two = [number, number];

/** Cuts a flat shape with straight sides off at an edge. `spot` says where each corner of it is. */
function cut(spots: Two[], e: Edge, spot: (p: Two) => Vec): Two[] {
  const offs = spots.map((p) => past(e, ...spot(p)));
  return spots.flatMap((p, i) => {
    const k = (i + spots.length - 1) % spots.length;
    const [now, was, before] = [offs[i]!, offs[k]!, spots[k]!];
    const at: Two[] = (now > 0) !== (was > 0) ? [[before[0] + ((p[0] - before[0]) * was) / (was - now), before[1] + ((p[1] - before[1]) * was) / (was - now)]] : [];
    return now > 0 ? at : [...at, p];
  });
}

/**
 * Lays the cracks on a building, by its place among the boxes the map was built with, and breaks its windows (`glass`). They go round
 * its corners and over its eaves, down its foundation to the ground, and nowhere past any of them.
 */
export function layCracks(a: Arena, index: number, spots: string, glass: boolean, lies: Lies = () => 0): Laid {
  const b = builtOf(a).boxes[index]!;
  const wear = wearOf(spots.length / 3);
  const laid: Laid = { wear, at: [], out: [], on: [], nearer: [], triangles: [], smoke: null };
  const made = MADE_OF[b.look];
  if (!made || wear === 'whole') return laid;
  const places = placesOf(b, spots);
  const faces = sidesOf(b).map((side) => ({ flat: side.shape as Flat, stands: side.stands }));
  const floor = b.y ?? 0;
  /** How high the ground's drawn. */
  const ground = (x: number, z: number) => groundAt(a, x, z) + raiseAt(a, x, z) + Math.max(0, lies(x, z));
  /** Adds what's left of one picture, once it's been cut to shape. `on` is from -1 to 1 each way. */
  const add = (corners: Two[], spot: (p: Two) => Vec, out: Vec, turn: (p: Two) => Two, row: number, column: number, nearer: number) => {
    if (corners.length < 3 || laid.nearer.length + corners.length > MOST_CORNERS) return;
    const first = laid.nearer.length;
    for (const p of corners) {
      const [s, t] = turn(p);
      laid.at.push(...spot(p));
      laid.out.push(...out);
      laid.on.push((column + 0.5 + (s * FILLS) / 2) / LOOKS, 1 - (row + 0.5 - (t * FILLS) / 2) / LOOKS);
      laid.nearer.push(nearer);
    }
    for (let i = 2; i < corners.length; i++) laid.triangles.push(first, first + i - 1, first + i);
  };

  const narrow = Math.max(CRACK_FULL.least, Math.min(1, Math.min(b.x1 - b.x0, b.z1 - b.z0) / CRACK_FULL.wide));
  places.forEach(({ at, many }, n) => {
    const size = (CRACK_SIZE[wear] + CRACK_SIZE.more * (many - 1)) * narrow;
    faces.forEach(({ flat, stands }, k) => {
      const { out, pieces: [piece] } = flat;
      const off = out[0] * (at[0] - flat.at[0]) + out[1] * (at[1] - flat.at[1]) + out[2] * (at[2] - flat.at[2]);
      let middle: Vec = [at[0] - out[0] * off, at[1] - out[1] * off, at[2] - out[2] * off];
      for (const e of piece!) {
        const over = past(e, ...middle);
        if (over <= 0) continue;
        // Along the face, as an edge isn't always square to it.
        const lean = e[0] * out[0] + e[1] * out[1] + e[2] * out[2];
        const way = [0, 1, 2].map((i) => (e[i]! - out[i]! * lean) / (1 - lean * lean)) as unknown as Vec;
        middle = [middle[0] - way[0] * over, middle[1] - way[1] * over, middle[2] - way[2] * over];
      }
      // Further from it they're smaller, as if it was a ball of cracks with the building through it.
      const away = far(at, middle) / size;
      if (away > 0.8) return;
      const half = size * Math.sqrt(1 - away * away);
      const [u, v] = acrossOf(out, 0);
      const spot = ([s, t]: Two): Vec => [0, 1, 2].map((i) => middle[i]! + (u[i]! * s + v[i]! * t) * half) as unknown as Vec;
      // Flipped and swapped about, so no two next to each other look the same.
      const pick = index * 7 + n * 3 + k;
      const flip = pick % 2 ? 1 : -1;
      const turn = ([s, t]: Two): Two => (made.upright ? [t * flip, -s] : [s * flip, t]);
      const column = (wear === 'bad' ? 2 : 0) + ((pick >> 1) % 2);
      let shape: Two[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (const e of piece!) shape = cut(shape, e, spot);
      const isWall = Math.abs(out[1]) < 0.01;
      if (!isWall) return add(shape, spot, out, turn, ROWS[made.roof], column, stands);
      if (shape.length < 3) return;
      // Down to the ground, which isn't straight: so it's in a few strips, each with the ground's own slope at its foot.
      const [from, to] = [Math.min(...shape.map(([s]) => s)), Math.max(...shape.map(([s]) => s))];
      const strips = a.hills.length > 0 && Math.min(...shape.map((p) => spot(p)[1])) < floor + 0.5 ? Math.ceil(((to - from) * half) / 2.6) : 1;
      for (let i = 0; i < strips; i++) {
        const [s0, s1] = [from + ((to - from) * i) / strips, from + ((to - from) * (i + 1)) / strips];
        const [p, q] = [spot([s0, 0]), spot([s1, 0])];
        const along = (p2: Vec) => u[0] * p2[0] + u[1] * p2[1] + u[2] * p2[2];
        const [low, next] = [ground(p[0], p[2]), ground(q[0], q[2])];
        const rise = (next - low) / (along(q) - along(p) || 1);
        // Above the line from one end's ground to the other's.
        const foot: Edge = [u[0] * rise, -1, u[2] * rise, along(p) * rise - low];
        let strip = cut(shape, foot, spot);
        if (strips > 1) for (const e of [[-u[0], 0, -u[2], -along(p)], [u[0], 0, u[2], along(q)]] as Edge[]) strip = cut(strip, e, spot);
        // A foundation's stone, whatever's on top of it.
        if (b.foot === undefined || made.wall === 'stone' || b.look === 'hut') add(strip, spot, out, turn, ROWS[made.wall], column, stands);
        else {
          add(cut(strip, [0, -1, 0, -floor], spot), spot, out, turn, ROWS[made.wall], column, stands);
          add(cut(strip, [0, 1, 0, floor], spot), spot, out, ([s, t]) => [s * flip, t], ROWS.stone, column, stands);
        }
      }
    });
  });

  if (glass) {
    const near = WINDOWS_NEAR[wear];
    const panes = windowsOf(b).map((pane, i) => ({ pane, i, off: Math.min(...places.map((p) => far(p.at, pane.at))) })).sort((p, q) => p.off - q.off || p.i - q.i);
    panes.filter(({ off }, i) => i === 0 || (i < WINDOWS_MOST && off < near)).forEach(({ pane: { at, out, wide, high }, i }) => {
      const [u, v] = acrossOf(out, 0);
      const spot = ([s, t]: Two): Vec => [0, 1, 2].map((k) => at[k]! + (u[k]! * s * wide + v[k]! * t * high) / 2) as unknown as Vec;
      add([[-1, -1], [1, -1], [1, 1], [-1, 1]], spot, out, ([s, t]) => [(i >> 2) % 2 ? s : -s, t], WINDOW_ROW, (i + index) % LOOKS, 0.006);
    });
  }
  if (wear === 'bad') laid.smoke = smokeFrom(b, places.at(-1)!.at);
  return laid;
}
/** Just out from a wall that was hit, and clear of its eaves. */
function smokeFrom(b: Box, [x, y, z]: Vec): Vec {
  const r = b.roof ?? b;
  if (y > (b.roof?.base ?? b.h) - 0.2) return [x, y, z];
  const clear = 0.35;
  const sides: [number, Vec][] = [[x - r.x0, [r.x0 - clear, y, z]], [r.x1 - x, [r.x1 + clear, y, z]], [z - r.z0, [x, y, r.z0 - clear]], [r.z1 - z, [x, y, r.z1 + clear]]];
  return sides.reduce((p, q) => (q[0] < p[0] ? q : p))[1];
}

// --- The rubble ---

/** One piece of rubble: where its middle is, which way is up for it and how it's turned, its size, and a number from 0 to 1 to pick its color by. */
export interface Chunk { at: Vec; up: Up; yaw: number; size: Vec; tone: number }

/** Rubble round the foot of a badly damaged building: most of it under where it was hit, lying along the ground, and the same for everyone. `most` is how many pieces. */
export function layRubble(a: Arena, index: number, spots: string, most: number, lies: Lies = () => 0): Chunk[] {
  const b = builtOf(a).boxes[index]!;
  if (wearOf(spots.length / 3) !== 'bad') return [];
  const random = seeded(index * 977 + 5);
  const places = placesOf(b, spots);
  const chunks: Chunk[] = [];
  const [w, d] = [b.x1 - b.x0, b.z1 - b.z0];
  for (let tries = 0; chunks.length < most && tries < most * 4; tries++) {
    // Seven random numbers each, whether it's used or not, so a level with fewer has the same ones.
    const [which, along, side, out, yaw, big, tone] = [random(), random() + random() - 1, random(), random(), random(), random(), random()];
    const { at } = places[Math.floor(which * places.length)]!;
    // The wall nearest to where it was hit, or now and then any of them.
    const gaps = [at[0] - b.x0, b.x1 - at[0], at[2] - b.z0, b.z1 - at[2]];
    const any = tries % 5 === 4;
    const wall = any ? Math.floor(side * 4) : gaps.indexOf(Math.min(...gaps));
    const size: Vec = [0.2 + big * big * 0.55, 0.1 + big * tone * 0.2, 0.16 + big * 0.22];
    const from = 0.25 + size[0] / 2 + out * out * RUBBLE_OUT;
    const spread = (middle: number, low: number, high: number, long: number) => Math.min(high, Math.max(low, any ? low + ((along + 1) / 2) * long : middle + along * 2.8));
    const x = wall === 0 ? b.x0 - from : wall === 1 ? b.x1 + from : spread(at[0], b.x0, b.x1, w);
    const z = wall === 2 ? b.z0 - from : wall === 3 ? b.z1 + from : spread(at[2], b.z0, b.z1, d);
    // Not inside something else that's there, or was when the match started.
    if (builtOf(a).boxes.some((o) => x > o.x0 - 0.2 && x < o.x1 + 0.2 && z > o.z0 - 0.2 && z < o.z1 + 0.2)) continue;
    const { y, up } = standAt(a, 'rubble', x, z, yaw * Math.PI * 2);
    // Where the ground folds sharply, a flat one goes right under it.
    if (y + size[1] * (SUNK + 0.5) <= groundAt(a, x, z) + 0.01) continue;
    // On the lower side of a curb, like everything else that's across one.
    const raise = raiseUnder(a, x - ROUND, x + ROUND, z - ROUND, z + ROUND)[0];
    chunks.push({ at: [x, y + raise + lies(x, z) + size[1] * SUNK, z], up, yaw: yaw * Math.PI * 2, size, tone });
  }
  return chunks;
}
