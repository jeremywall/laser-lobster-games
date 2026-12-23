import { BUILDINGS, ELBOW_ROOM, FLOOR_HEIGHT, LAST_BLOW_SHARE, TALL, TOUGHER_EACH } from './tuning.ts';

/** The table and the town on it: what's where, and what's left of it. The browser uses the same code. */

export interface Spot { x: number; z: number }

export type BuildingKind = keyof typeof BUILDINGS;

/** Each letter is a square of the table, this wide. */
export const CELL = 1.9;
export const COLUMNS = 9;
export const ROWS = 8;
/** The table is a bit bigger than the town, so there's an edge to walk along with the train's track on it, and to be knocked off. */
const EDGE = 1.05;
export const HALF_X = (COLUMNS * CELL) / 2 + EDGE;
export const HALF_Z = (ROWS * CELL) / 2 + EDGE;
/** Where the toy box is, just off the back of the table on the left. They come out of it onto the nearest free spot. */
export const BOX_SPOT: Spot = { x: -6.4, z: -HALF_Z };
/** How far down it is to the basement floor. */
export const FAR_DOWN = -8;

/**
 * The village, the city, and the city with a skyscraper in the middle. `h` and `H` are houses with one and two floors, `s` and `S` shops with
 * two and three, `o` and `O` offices with four and five, `t` the town hall, `w` a water tower, `B` a barn, `c` a church and `^` its steeple, `U` the
 * stadium, `b` the bridge and `X` the skyscraper. `-` is more of a building that takes up several squares. `=` is road, `~` river, `T` trees and
 * `.` grass, or paving in a city.
 */
const LAYOUTS = [
  [
    'hHs=Th=Hh',
    'whs=T.=hs',
    '=========',
    'hT=B-=c-^',
    'Hs=.h=T.h',
    '=========',
    'h.s=tT=hH',
    'ThT=.T=TT',
  ],
  [
    'Oo=S~o=OH',
    'sh=w~s=sh',
    '===b--===',
    'tS=h~H=U-',
    'Hs=T~s=--',
    '=========',
    'sh=H~s=hS',
    'Th=T~T=sT',
  ],
  [
    'oOs=t=SOo',
    'Shw=s=Hho',
    '=========',
    'c-^=X=oOS',
    'Hso=-=sho',
    '=========',
    'shH=S=wsh',
    'hTs=T=hTs',
  ],
] as const;

/** `columns` and `rows` are how many squares it takes up, from its letter to the right and toward the front, if it's more than one. */
interface Plan { kind: BuildingKind; floors: number; w: number; d: number; columns?: number; rows?: number }
const LETTERS: Record<string, Plan> = {
  h: { kind: 'house', floors: 1, w: 1.3, d: 1.2 },
  H: { kind: 'house', floors: 2, w: 1.3, d: 1.2 },
  s: { kind: 'shop', floors: 2, w: 1.45, d: 1.3 },
  S: { kind: 'shop', floors: 3, w: 1.45, d: 1.3 },
  o: { kind: 'office', floors: 4, w: 1.4, d: 1.35 },
  O: { kind: 'office', floors: 5, w: 1.4, d: 1.35 },
  t: { kind: 'hall', floors: 4, w: 1.5, d: 1.45 },
  B: { kind: 'barn', floors: 2, w: 3.1, d: 1.45, columns: 2 },
  c: { kind: 'church', floors: 2, w: 3.1, d: 1.35, columns: 2 },
  '^': { kind: 'steeple', floors: 1, w: 1.1, d: 1.1 },
  w: { kind: 'tower', floors: 1, w: 1.2, d: 1.2 },
  U: { kind: 'stadium', floors: 2, w: 3.35, d: 3.2, columns: 2, rows: 2 },
  b: { kind: 'bridge', floors: 1, w: 5.2, d: 1.3, columns: 3 },
  X: { kind: 'skyscraper', floors: 1, w: 1.8, d: 2, rows: 2 },
};

/** Where a building stands. Its walls are `w` across and `d` deep. */
export interface Lot extends Spot {
  kind: BuildingKind;
  floors: number;
  w: number;
  d: number;
}

export interface Floor {
  /** Which floor it was to begin with, from 0 at the bottom. */
  was: number;
  /** How many smashes it's taken. */
  hurt: number;
}

export interface Building {
  lot: Lot;
  /** What's left standing, from the bottom up. */
  floors: Floor[];
  /** Toppling over: which way, and for how much longer. */
  fall: { yaw: number; left: number } | null;
}

/** What a building is like now: `[was, hurt, was, hurt, …]` for its floors, and which way it's toppling and for how much longer. */
export interface Change { i: number; floors: number[]; fall?: [number, number] }

const layoutFor = (round: number) => LAYOUTS[(round - 1) % LAYOUTS.length]!;

/** The middle of a square. */
export const cellAt = (column: number, row: number): Spot => ({ x: (column + 0.5) * CELL - (COLUMNS * CELL) / 2, z: (row + 0.5) * CELL - (ROWS * CELL) / 2 });

/** Every square of a round's layout with this letter. */
export function cells(round: number, letter: string): { column: number; row: number }[] {
  return layoutFor(round).flatMap((line, row) => [...line].flatMap((l, column) => (l === letter ? [{ column, row }] : [])));
}

/** The first round is out in the country. After that it's a city, with offices and paving. */
export const isCity = (round: number) => (round - 1) % LAYOUTS.length > 0;

export const isRoad = (round: number, column: number, row: number) => layoutFor(round)[row]?.[column] === '=';

export function lotsFor(round: number): Lot[] {
  return layoutFor(round).flatMap((line, row) => [...line].flatMap((letter, column) => {
    const plan = LETTERS[letter];
    if (!plan) return [];
    const { kind, floors, w, d, columns = 1, rows = 1 } = plan;
    const { x, z } = cellAt(column + (columns - 1) / 2, row + (rows - 1) / 2);
    return [{ kind, floors, w, d, x, z }];
  }));
}

export const newBuilding = (lot: Lot): Building => ({ lot, floors: Array.from({ length: lot.floors }, (_, was) => ({ was, hurt: 0 })), fall: null });
export const newTown = (round: number): Building[] => lotsFor(round).map(newBuilding);

/** The steeple, the water tower and the skyscraper come down all in one piece. */
export const isTall = (kind: BuildingKind): kind is keyof typeof TALL => kind in TALL;

export const toughness = (players: number) => 1 + Math.max(0, players - 2) * TOUGHER_EACH;
/** How many smashes each floor takes. */
export const strengthOf = (kind: BuildingKind, tough: number) => Math.round(BUILDINGS[kind].hits * tough);

export function heightOf({ lot, floors }: Building): number {
  if (floors.length === 0) return 0;
  return isTall(lot.kind) ? TALL[lot.kind].high : floors.length * FLOOR_HEIGHT;
}

export const isFlat = (town: readonly Building[]) => town.every((b) => b.floors.length === 0 && !b.fall);

/** How far a spot is from a building's walls (0 inside them). */
export function gapTo({ x, z, w, d }: Lot, at: Spot): number {
  return Math.hypot(Math.max(0, Math.abs(at.x - x) - w / 2), Math.max(0, Math.abs(at.z - z) - d / 2));
}

/** The building someone here would be standing on or walking into. The highest, if there are two. */
export function buildingAt(town: readonly Building[], x: number, z: number): Building | null {
  let found: Building | null = null;
  for (const b of town) {
    const { lot } = b;
    if (b.floors.length === 0 || Math.abs(x - lot.x) > lot.w / 2 + ELBOW_ROOM || Math.abs(z - lot.z) > lot.d / 2 + ELBOW_ROOM) continue;
    if (!found || heightOf(b) > heightOf(found)) found = b;
  }
  return found;
}

export const onTable = (x: number, z: number) => Math.abs(x) <= HALF_X && Math.abs(z) <= HALF_Z;

export function groundAt(town: readonly Building[], x: number, z: number): number {
  if (!onTable(x, z)) return FAR_DOWN;
  const b = buildingAt(town, x, z);
  return b ? heightOf(b) : 0;
}

/** How far along a toppling building's line a spot is, and how far to its side (left is less than 0). */
export function alongFall(lot: Spot, yaw: number, at: Spot): { along: number; side: number } {
  const [dx, dz] = [at.x - lot.x, at.z - lot.z];
  const [nx, nz] = [Math.sin(yaw), Math.cos(yaw)];
  return { along: dx * nx + dz * nz, side: dz * nx - dx * nz };
}

/** The buildings that a tall one lands on when it topples this way, nearest first. */
export function underFall(town: readonly Building[], from: Building, yaw: number): number[] {
  const { lot } = from;
  if (!isTall(lot.kind)) return [];
  const under: number[] = [];
  const { high, wide } = TALL[lot.kind];
  for (let far = 0.8; far <= high; far += 0.15) {
    const at = { x: lot.x + Math.sin(yaw) * far, z: lot.z + Math.cos(yaw) * far };
    town.forEach((b, i) => {
      if (b !== from && b.floors.length > 0 && !under.includes(i) && gapTo(b.lot, at) <= wide) under.push(i);
    });
  }
  return under;
}

/** Somewhere to start: road squares, as far from each other as they can be. */
export function startsFor(round: number, count: number): Spot[] {
  const left = cells(round, '=').map(({ column, row }) => cellAt(column, row));
  const starts = left.splice(0, 1);
  const alone = (spot: Spot) => Math.min(...starts.map((s) => Math.hypot(s.x - spot.x, s.z - spot.z)));
  while (starts.length < count && left.length > 0) {
    const next = left.reduce((best, spot) => (alone(spot) > alone(best) + 1e-6 ? spot : best));
    starts.push(...left.splice(left.indexOf(next), 1));
  }
  return starts;
}

/**
 * Shares out a building's points, always whole and always adding up to `points`. Whoever brought it down gets about two
 * thirds. The rest is shared evenly by everyone else who hurt it, with any odd points going to whoever hurt it most (and
 * then to whoever hurt it first). With nobody else, it's all theirs.
 */
export function sharePoints(points: number, last: string, helpers: ReadonlyMap<string, number>): Map<string, number> {
  const others = [...helpers].filter(([id, hurt]) => id !== last && hurt > 0).sort((a, b) => b[1] - a[1]).map(([id]) => id);
  if (others.length === 0) return new Map([[last, points]]);
  const most = Math.round(points * LAST_BLOW_SHARE);
  const rest = points - most;
  const each = Math.floor(rest / others.length);
  const shares = new Map([[last, most]]);
  others.forEach((id, i) => shares.set(id, each + (i < rest % others.length ? 1 : 0)));
  return shares;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function changeFor(b: Building, i: number): Change {
  const change: Change = { i, floors: b.floors.flatMap((f) => [f.was, f.hurt]) };
  if (b.fall) change.fall = [round2(b.fall.yaw), round2(b.fall.left)];
  return change;
}

/** What a browser shows and plays for a change: a crack, a floor popping apart, a tall one starting to topple and hitting the table, or the last of it going. */
export type TownEvent =
  | { type: 'crack'; i: number; level: number }
  | { type: 'pop'; i: number; level: number; was: number }
  | { type: 'topple' | 'land'; i: number; yaw: number }
  | { type: 'flat'; i: number };

/** Brings a browser's own copy of the town up to date, and says what happened. A change it already has does nothing. */
export function applyChange(town: Building[], change: Change): TownEvent[] {
  const b = town[change.i];
  if (!b) return [];
  const { i } = change;
  const before = b.floors;
  const floors: Floor[] = [];
  for (let n = 0; n + 1 < change.floors.length; n += 2) floors.push({ was: change.floors[n]!, hurt: change.floors[n + 1]! });
  const events: TownEvent[] = [];
  before.forEach((old, level) => {
    const now = floors.find((f) => f.was === old.was);
    if (now && now.hurt > old.hurt) events.push({ type: 'crack', i, level });
    // A tall one topples instead of popping.
    if (!now && !isTall(b.lot.kind)) events.push({ type: 'pop', i, level, was: old.was });
  });
  const fall = change.fall ? { yaw: change.fall[0], left: change.fall[1] } : null;
  if (fall && !b.fall) events.push({ type: 'topple', i, yaw: fall.yaw });
  if (!fall && b.fall) events.push({ type: 'land', i, yaw: b.fall.yaw });
  if (before.length > 0 && floors.length === 0) events.push({ type: 'flat', i });
  b.floors = floors;
  b.fall = fall ? { ...fall, left: b.fall ? Math.min(b.fall.left, fall.left) : fall.left } : null;
  return events;
}
