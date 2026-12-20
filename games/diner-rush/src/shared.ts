/** Everything the server and the browser must agree on: kitchens, food, recipes and moving about. */

export const TICK_MS = 50;

/** Positions are in tiles: a tile is 1 × 1. */
export const SPEED = 4.2;
/** Half the width of a cook. Cooks are squares to the walls, so they slide along counters. */
export const RADIUS = 0.32;

// --- Food ---

export type Food =
  | 'bun' | 'cheese' | 'patty' | 'sausage' | 'lettuce' | 'tomato' | 'potato' | 'sandwich' | 'batter' | 'icecream';

export type Cooker = 'grill' | 'fryer' | 'griddle' | 'blender';

export interface FoodInfo {
  name: string;
  /** Needs chopping on a cutting board first. */
  chop: boolean;
  /** Where it cooks, if it does. */
  cook: Cooker | null;
  /** Served on its own, not on a plate (a milkshake is its own glass). */
  noPlate?: boolean;
}

export const FOODS: Record<Food, FoodInfo> = {
  bun: { name: 'Buns', chop: false, cook: null },
  cheese: { name: 'Cheese', chop: false, cook: null },
  patty: { name: 'Patties', chop: false, cook: 'grill' },
  sausage: { name: 'Hot dogs', chop: false, cook: 'grill' },
  lettuce: { name: 'Lettuce', chop: true, cook: null },
  tomato: { name: 'Tomatoes', chop: true, cook: null },
  potato: { name: 'Potatoes', chop: true, cook: 'fryer' },
  sandwich: { name: 'Bread & cheese', chop: false, cook: 'griddle' },
  batter: { name: 'Batter', chop: false, cook: 'griddle' },
  icecream: { name: 'Ice cream', chop: false, cook: 'blender', noPlate: true },
};

export type FoodState = 'raw' | 'chopped' | 'cooked' | 'burnt';

/** The state a food has to be in to go on a plate (or out the window). */
export function readyState(food: Food): FoodState {
  const info = FOODS[food];
  return info.cook ? 'cooked' : info.chop ? 'chopped' : 'raw';
}

/** The state a food goes onto its cooker in. */
export function cookFrom(food: Food): FoodState {
  return FOODS[food].chop ? 'chopped' : 'raw';
}

// --- Things you can carry ---

export type Item =
  /** `p` is how far along the current step is, 0 to 1: chopping, cooking, burning or catching fire. */
  | { k: 'food'; f: Food; s: FoodState; p: number }
  /** Parts are kept in sorted order. */
  | { k: 'plate'; parts: Food[]; dirty?: boolean }
  | { k: 'ext' };

export const isReady = (item: Item | null | undefined): item is Item & { k: 'food' } =>
  item?.k === 'food' && item.s === readyState(item.f);

// --- Recipes ---

export type RecipeId =
  | 'burger' | 'hotdog' | 'fries' | 'shake' | 'cheeseburger' | 'grilledcheese' | 'pancakes' | 'salad' | 'deluxe';

export interface Recipe {
  name: string;
  /** Sorted. */
  parts: Food[];
  /** Dollars. */
  price: number;
}

const recipe = (name: string, parts: Food[], price: number): Recipe => ({ name, parts: [...parts].sort(), price });

export const RECIPES: Record<RecipeId, Recipe> = {
  burger: recipe('Burger', ['bun', 'patty'], 8),
  hotdog: recipe('Hot dog', ['bun', 'sausage'], 7),
  fries: recipe('Fries', ['potato'], 6),
  shake: recipe('Milkshake', ['icecream'], 5),
  cheeseburger: recipe('Cheeseburger', ['bun', 'cheese', 'patty'], 10),
  grilledcheese: recipe('Grilled cheese', ['sandwich'], 7),
  pancakes: recipe('Pancakes', ['batter'], 7),
  salad: recipe('Salad', ['lettuce', 'tomato'], 8),
  deluxe: recipe('Deluxe burger', ['bun', 'lettuce', 'patty', 'tomato'], 13),
};

const sameParts = (a: readonly Food[], b: readonly Food[]) => a.length === b.length && a.every((f, i) => f === b[i]);

/** Whether every one of `parts` is in the recipe, at most once. */
export function partOf(parts: readonly Food[], recipe: Recipe): boolean {
  return parts.every((f) => recipe.parts.includes(f)) && new Set(parts).size === parts.length;
}

/** The recipe on the menu that these parts make, if any. */
export function dishOf(parts: readonly Food[], menu: readonly RecipeId[]): RecipeId | null {
  const sorted = [...parts].sort();
  return menu.find((id) => sameParts(RECIPES[id].parts, sorted)) ?? null;
}

/** Whether a food can go on a plate holding `parts`: it's ready, and still on the way to something on the menu. */
export function plateTakes(parts: readonly Food[], item: Item | null | undefined, menu: readonly RecipeId[]): boolean {
  if (!isReady(item) || FOODS[item.f].noPlate || parts.includes(item.f)) return false;
  const next = [...parts, item.f];
  return menu.some((id) => !FOODS[RECIPES[id].parts[0]!].noPlate && partOf(next, RECIPES[id]));
}

export function addPart(parts: readonly Food[], food: Food): Food[] {
  return [...parts, food].sort();
}

/** What a carried thing would serve at the window: the parts, or null if it can't be served. */
export function servedParts(item: Item | null | undefined): Food[] | null {
  if (!item) return null;
  if (item.k === 'plate') return item.dirty || item.parts.length === 0 ? null : item.parts;
  if (isReady(item) && FOODS[item.f].noPlate) return [item.f];
  return null;
}

// --- Kitchens ---

export type Kind =
  | 'floor' | 'counter' | 'crate' | 'board' | Cooker | 'sink' | 'rack' | 'dirty' | 'window' | 'trash';

const CRATES: Record<string, Food> = {
  b: 'bun', c: 'cheese', m: 'patty', h: 'sausage', l: 'lettuce', t: 'tomato', p: 'potato', w: 'sandwich', k: 'batter', i: 'icecream',
};

const KINDS: Record<string, Kind> = {
  '.': 'floor', '#': 'counter', E: 'counter', X: 'board', G: 'grill', F: 'fryer', O: 'griddle', Z: 'blender',
  S: 'sink', R: 'rack', D: 'dirty', W: 'window', T: 'trash',
};

export type KitchenId = 'corner' | 'split' | 'spread';

export interface KitchenPlan {
  name: string;
  /**
   * One string per row. `.` floor, `#` counter, `E` counter with the extinguisher, `X` cutting
   * board, `G` grill, `F` fryer, `O` griddle, `Z` blender, `S` sink, `R` clean plates, `D` where
   * dirty plates come back, `W` serving window, `T` trash, and lower-case letters are crates
   * (see CRATES).
   */
  rows: string[];
  menu: RecipeId[];
  /** Where cooks start, [col, row], in the order players join. */
  spawns: [number, number][];
  plates: number;
  /** Seconds between new tickets for two cooks; more cooks get them faster. */
  ticketGap: number;
  /** Seconds a ticket waits before the customer gives up. */
  patience: number;
  /** Dollars for 1, 2 and 3 stars, for two cooks. */
  stars: [number, number, number];
}

export const KITCHENS: Record<KitchenId, KitchenPlan> = {
  corner: {
    name: 'Corner Diner',
    rows: [
      '#b#m#h#p#i###',
      '#...........W',
      'X...........D',
      'X...##.##...#',
      '#...##.##...R',
      'G...........S',
      'G...........#',
      '#...........T',
      '#F#F#Z#E#####',
    ],
    menu: ['burger', 'hotdog', 'fries', 'shake'],
    spawns: [[3, 2], [9, 2], [3, 6], [9, 6]],
    plates: 4,
    ticketGap: 13,
    patience: 90,
    stars: [30, 65, 105],
  },
  split: {
    name: 'Split Counter',
    rows: [
      '#bmhcl##GGFFOO#',
      't.....#.......W',
      'p.....#.......D',
      'w.....#.......#',
      'k.....#.......R',
      'i.....#.......S',
      '#.............#',
      'T.....#.......T',
      '#XX#ZZ#E#######',
    ],
    menu: ['burger', 'hotdog', 'fries', 'shake', 'cheeseburger', 'grilledcheese', 'pancakes', 'salad'],
    spawns: [[3, 3], [10, 3], [3, 5], [10, 5]],
    plates: 4,
    ticketGap: 13,
    patience: 80,
    stars: [30, 65, 110],
  },
  spread: {
    name: 'Spread Out',
    rows: [
      '#bm#####GG#####W#',
      'c...............D',
      'h...##.....##...E',
      'l...##..X..##...R',
      't...............S',
      'p...##..X..##...#',
      'w...##.....##...T',
      'k...............#',
      '#i#ZZ###FF###OO##',
    ],
    menu: ['burger', 'hotdog', 'fries', 'shake', 'cheeseburger', 'grilledcheese', 'pancakes', 'salad', 'deluxe'],
    spawns: [[2, 2], [14, 2], [2, 6], [14, 6]],
    plates: 5,
    ticketGap: 13,
    patience: 85,
    stars: [30, 65, 110],
  },
};

export const KITCHEN_IDS = Object.keys(KITCHENS) as KitchenId[];

export const kitchenId = (value: unknown): KitchenId =>
  KITCHEN_IDS.includes(value as KitchenId) ? (value as KitchenId) : 'corner';

/** A kitchen worked out from its plan, for quick lookups. */
export interface Kitchen extends KitchenPlan {
  id: KitchenId;
  cols: number;
  rows: string[];
  kinds: Kind[];
  /** The crate's food, by tile. */
  crates: (Food | null)[];
  /** Where the extinguisher starts. */
  extinguisher: number;
}

const built = new Map<KitchenId, Kitchen>();

export function kitchen(id: KitchenId): Kitchen {
  let k = built.get(id);
  if (k) return k;
  const plan = KITCHENS[id];
  const cols = plan.rows[0]!.length;
  const chars = plan.rows.join('').split('');
  k = {
    ...plan,
    id,
    cols,
    kinds: chars.map((ch) => (ch in CRATES ? 'crate' : KINDS[ch] ?? 'counter')),
    crates: chars.map((ch) => CRATES[ch] ?? null),
    extinguisher: chars.indexOf('E'),
  };
  built.set(id, k);
  return k;
}

export const tileOf = (k: Kitchen, col: number, row: number) => row * k.cols + col;
export const colOf = (k: Kitchen, tile: number) => tile % k.cols;
export const rowOf = (k: Kitchen, tile: number) => Math.floor(tile / k.cols);

export function kindAt(k: Kitchen, col: number, row: number): Kind {
  if (col < 0 || row < 0 || col >= k.cols || row >= k.rows.length) return 'counter';
  return k.kinds[tileOf(k, col, row)]!;
}

/** Right, down, left, up: `facing` is an index into this. */
export const DIRS: readonly [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/** Which of the four ways a push faces, or null if it's too small to count. */
export function facingOf(x: number, y: number): number | null {
  if (Math.hypot(x, y) < 0.2) return null;
  if (Math.abs(x) >= Math.abs(y)) return x > 0 ? 0 : 2;
  return y > 0 ? 1 : 3;
}

/** The tile a cook at (x, y) is facing: the one next to theirs, that way. Null if off the kitchen. */
export function facingTile(k: Kitchen, x: number, y: number, facing: number): number | null {
  const [dx, dy] = DIRS[facing] ?? DIRS[0]!;
  const col = Math.floor(x) + dx;
  const row = Math.floor(y) + dy;
  if (col < 0 || row < 0 || col >= k.cols || row >= k.rows.length) return null;
  return tileOf(k, col, row);
}

const EDGE = 1e-6;

/** Whether a cook's square at (x, y) overlaps anything that isn't floor. */
function blocked(k: Kitchen, x: number, y: number): boolean {
  for (let row = Math.floor(y - RADIUS + EDGE); row <= Math.floor(y + RADIUS - EDGE); row++) {
    for (let col = Math.floor(x - RADIUS + EDGE); col <= Math.floor(x + RADIUS - EDGE); col++) {
      if (kindAt(k, col, row) !== 'floor') return true;
    }
  }
  return false;
}

/**
 * Moves a cook by (dx, dy), sliding along counters. Pushing into a counter also eases the cook
 * toward the middle of their tile the other way, so lining up with a gap is easy.
 */
export function moveBody(k: Kitchen, p: { x: number; y: number }, dx: number, dy: number): void {
  if (dx !== 0) {
    const nx = p.x + dx;
    if (!blocked(k, nx, p.y)) p.x = nx;
    else {
      p.x = dx > 0 ? Math.floor(nx + RADIUS) - RADIUS - EDGE : Math.floor(nx - RADIUS) + 1 + RADIUS + EDGE;
      if (dy === 0) p.y = ease(p.y, Math.floor(p.y) + 0.5, Math.abs(dx), (y) => !blocked(k, p.x, y));
    }
  }
  if (dy !== 0) {
    const ny = p.y + dy;
    if (!blocked(k, p.x, ny)) p.y = ny;
    else {
      p.y = dy > 0 ? Math.floor(ny + RADIUS) - RADIUS - EDGE : Math.floor(ny - RADIUS) + 1 + RADIUS + EDGE;
      if (dx === 0) p.x = ease(p.x, Math.floor(p.x) + 0.5, Math.abs(dy), (x) => !blocked(k, x, p.y));
    }
  }
}

function ease(from: number, to: number, step: number, ok: (v: number) => boolean): number {
  const next = from + Math.max(-step * 0.6, Math.min(step * 0.6, to - from));
  return ok(next) ? next : from;
}

// --- What goes over the wire ---

export interface CookView {
  id: string;
  x: number;
  y: number;
  /** 0 right, 1 down, 2 left, 3 up. */
  facing: number;
  held: Item | null;
  /** Holding Use. */
  using: boolean;
}

export interface TileView {
  /** Tile index. */
  i: number;
  item?: Item;
  /** Plates in a stack, sink or the dirty-plate hatch. */
  n?: number;
  /** A fire's strength, 0 to 1. */
  fire?: number;
  /** How far the plate in the sink is washed, 0 to 1. */
  wash?: number;
}

export interface TicketView {
  id: number;
  recipe: RecipeId;
  /** Seconds before the customer gives up. */
  left: number;
  patience: number;
}

export interface State {
  phase: 'ready' | 'shift' | 'done';
  /** When this state was due, in ms since the game began. Browsers space states by this. */
  at: number;
  /** Seconds left in this phase. */
  clock: number;
  kitchen: KitchenId;
  cooks: CookView[];
  /** Only tiles with something on them. */
  tiles: TileView[];
  tickets: TicketView[];
  money: number;
  served: number;
  missed: number;
  /** Dollars for 1, 2 and 3 stars. */
  goals: [number, number, number];
}

export type Action = { dir: [number, number]; use?: boolean } | { grab: true };

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Stars for a total. */
export const starsFor = (money: number, goals: readonly number[]) => goals.filter((g) => money >= g).length;
