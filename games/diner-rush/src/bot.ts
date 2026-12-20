import type { Match } from './match.ts';
import {
  addPart, colOf, cookFrom, DIRS, dishOf, FOODS, isReady, partOf, plateTakes, RECIPES, rowOf, servedParts, tileOf,
} from './shared.ts';
import type { Food, Item, Kind, Recipe } from './shared.ts';

// Bot skill. Times are in seconds.
/** How often a bot thinks again about what to do next. */
const THINK_EVERY = 0.25;
/** A pause after each pick-up or put-down, so bots help without carrying the team. */
const REACT = 0.8;
/** Cooked food this far toward burning gets taken off even with no plate ready. */
const RESCUE_AT = 0.4;

export interface Goal {
  tile: number;
  act: 'grab' | 'use';
  /** What it's going to fetch, so other bots don't fetch it too. */
  fetch?: Food | 'plate';
}

const SURFACES = new Set<Kind>(['counter', 'board', 'grill', 'fryer', 'griddle', 'blender']);
const COOKERS = new Set<Kind>(['grill', 'fryer', 'griddle']);

/** Plays for one computer cook. It sees the same kitchen everyone does. */
export class Bot {
  readonly id: string;
  goal: Goal | null = null;
  private nextThink: number;
  private waitUntil = 0;

  constructor(id: string, random: () => number = Math.random) {
    this.id = id;
    // Not all thinking on the same tick.
    this.nextThink = random() * THINK_EVERY;
  }

  think(match: Match, crew: readonly Bot[] = [this]): void {
    const me = match.find(this.id);
    if (!me) return;
    if (match.phase !== 'shift' || match.now < this.waitUntil) {
      match.steer(this.id, 0, 0);
      return;
    }
    if (match.now >= this.nextThink || !this.goal) {
      this.nextThink = match.now + THINK_EVERY;
      const others = crew.filter((b) => b !== this && match.find(b.id)).map((b) => b.goal).filter((g): g is Goal => !!g);
      this.goal = plan(match, this.id, others);
    }
    const goal = this.goal;
    if (!goal) {
      match.steer(this.id, 0, 0);
      return;
    }

    const k = match.kitchen;
    const field = distancesFrom(match, standTiles(match, goal.tile));
    const here = tileOf(k, Math.floor(me.x), Math.floor(me.y));
    const d = field[here]!;
    if (d === Infinity) {
      this.goal = null;
      match.steer(this.id, 0, 0);
      return;
    }
    if (d > 0) {
      // Step to the neighbouring tile that's closer, aiming for its middle.
      let best = here;
      for (const [dx, dy] of DIRS) {
        const next = tileOf(k, colOf(k, here) + dx, rowOf(k, here) + dy);
        if (inside(match, colOf(k, here) + dx, rowOf(k, here) + dy) && field[next]! < field[best]!) best = next;
      }
      const tx = colOf(k, best) + 0.5 - me.x;
      const ty = rowOf(k, best) + 0.5 - me.y;
      const length = Math.hypot(tx, ty) || 1;
      match.steer(this.id, tx / length, ty / length);
      return;
    }

    // There: turn to face it, then act.
    const want = DIRS.findIndex(([dx, dy]) =>
      colOf(k, here) + dx === colOf(k, goal.tile) && rowOf(k, here) + dy === rowOf(k, goal.tile));
    if (me.facing !== want) {
      const [dx, dy] = DIRS[want]!;
      match.steer(this.id, dx * 0.5, dy * 0.5);
      return;
    }
    if (goal.act === 'grab') {
      match.steer(this.id, 0, 0);
      match.grab(this.id);
      this.goal = null;
      this.waitUntil = match.now + REACT;
    } else {
      match.steer(this.id, 0, 0, true);
    }
  }
}

function inside(match: Match, col: number, row: number) {
  return col >= 0 && row >= 0 && col < match.kitchen.cols && row < match.kitchen.rows.length;
}

/** The floor tiles a cook can stand on to reach a tile. */
function standTiles(match: Match, tile: number): number[] {
  const k = match.kitchen;
  const out: number[] = [];
  for (const [dx, dy] of DIRS) {
    const col = colOf(k, tile) + dx;
    const row = rowOf(k, tile) + dy;
    if (inside(match, col, row) && k.kinds[tileOf(k, col, row)] === 'floor') out.push(tileOf(k, col, row));
  }
  return out;
}

/** Steps over the floor from the given tiles to every tile; Infinity where it can't get. */
function distancesFrom(match: Match, from: number[]): number[] {
  const k = match.kitchen;
  const dist = k.kinds.map(() => Infinity);
  const queue = [...from];
  for (const t of from) dist[t] = 0;
  for (let i = 0; i < queue.length; i++) {
    const t = queue[i]!;
    for (const [dx, dy] of DIRS) {
      const col = colOf(k, t) + dx;
      const row = rowOf(k, t) + dy;
      if (!inside(match, col, row)) continue;
      const next = tileOf(k, col, row);
      if (k.kinds[next] !== 'floor' || dist[next] !== Infinity) continue;
      dist[next] = dist[t]! + 1;
      queue.push(next);
    }
  }
  return dist;
}

const plated = (r: Recipe) => !FOODS[r.parts[0]!].noPlate;

/** Works out what one bot should do next. */
export function plan(match: Match, id: string, others: readonly Goal[]): Goal | null {
  const me = match.find(id)!;
  const k = match.kitchen;
  const menu = k.menu;
  const items = match.items;
  const open = match.tickets.map((t) => RECIPES[t.recipe]);
  const fromMe = distancesFrom(match, [tileOf(k, Math.floor(me.x), Math.floor(me.y))]);
  const away = (t: number) => Math.min(Infinity, ...standTiles(match, t).map((s) => fromMe[s]!));
  const taken = new Set(others.map((g) => g.tile));
  const all = k.kinds.map((_, i) => i);
  const nearest = (tiles: number[]): number | null => {
    let best: number | null = null;
    for (const t of tiles) if (away(t) < Infinity && (best === null || away(t) < away(best))) best = t;
    return best;
  };
  const of = (kind: Kind) => all.filter((t) => k.kinds[t] === kind);
  const go = (tiles: number[], act: Goal['act'] = 'grab', fetch?: Goal['fetch']): Goal | null => {
    const t = nearest(tiles);
    return t === null ? null : { tile: t, act, fetch };
  };
  const free = (t: number) => !match.fire[t] && !taken.has(t);
  const useful = (parts: readonly Food[]) => open.some((r) => plated(r) && partOf(parts, r));
  const wanted = (parts: readonly Food[]) => {
    const dish = dishOf(parts, menu);
    return dish !== null && match.tickets.some((t) => t.recipe === dish);
  };
  const cleanPlate = (item: Item | null | undefined): item is Item & { k: 'plate' } => item?.k === 'plate' && !item.dirty;
  const surfaces = all.filter((t) => SURFACES.has(k.kinds[t]!) && !match.fire[t]);
  const emptyCounters = surfaces.filter((t) => k.kinds[t] === 'counter' && !items[t] && free(t));
  /** Clean plates on surfaces that could take this food and still be on the way to a ticket. */
  const platesFor = (food: Item) =>
    surfaces.filter((t) => cleanPlate(items[t]) && plateTakes((items[t] as { parts: Food[] }).parts, food, menu)
      && useful(addPart((items[t] as { parts: Food[] }).parts, (food as { f: Food }).f)));
  const putDown = () => go(emptyCounters);
  const fires = all.filter((t) => match.fire[t]! > 0);
  const window = of('window');

  const held = me.held;
  if (held) {
    if (held.k === 'ext') return fires.length ? go(fires, 'use') : putDown();
    if (held.k === 'plate') {
      if (held.dirty) return go(of('sink'));
      if (wanted(held.parts)) return go(window);
      const loose = surfaces.filter((t) => !taken.has(t) && isReady(items[t]) && plateTakes(held.parts, items[t], menu)
        && useful(addPart(held.parts, (items[t] as { f: Food }).f)));
      return go(loose) ?? putDown();
    }
    if (held.s === 'burnt') return go(of('trash'));
    const food = held;
    if (isReady(food)) {
      if (FOODS[food.f].noPlate) return wanted([food.f]) ? go(window) : putDown();
      return go(platesFor(food)) ?? putDown();
    }
    const info = FOODS[held.f];
    if (info.chop && held.s === 'raw') return go(of('board').filter((t) => !items[t] && free(t))) ?? putDown();
    if (info.cook && held.s === cookFrom(held.f)) return go(of(info.cook).filter((t) => !items[t] && free(t))) ?? putDown();
    return putDown();
  }

  // Empty hands. Fires first.
  const ext = surfaces.find((t) => items[t]?.k === 'ext');
  const someoneHasExt = match.cooks.some((c) => c.held?.k === 'ext');
  if (fires.length && ext !== undefined && !someoneHasExt && !taken.has(ext)) return go([ext]);

  const cookers = surfaces.filter((t) => COOKERS.has(k.kinds[t]!) && free(t));
  const burnt = cookers.filter((t) => items[t]?.k === 'food' && (items[t] as { s: string }).s === 'burnt');
  if (burnt.length) return go(burnt);

  const toChop = of('board').filter((t) => free(t) && items[t]?.k === 'food' && FOODS[(items[t] as { f: Food }).f].chop
    && (items[t] as { s: string }).s === 'raw');
  if (toChop.length) return go(toChop, 'use');

  const done = cookers.filter((t) => {
    const item = items[t];
    return isReady(item) && (platesFor(item).length > 0 || item.p > RESCUE_AT);
  });
  if (done.length) return go(done);

  const shakes = surfaces.filter((t) => free(t) && isReady(items[t]) && FOODS[(items[t] as { f: Food }).f].noPlate
    && wanted([(items[t] as { f: Food }).f]));
  const shakesCarried = match.cooks.filter((c) => c.held && servedParts(c.held)?.[0] === 'icecream').length;
  const shakeTickets = match.tickets.filter((t) => t.recipe === 'shake').length;
  if (shakes.length && shakesCarried < shakeTickets) return go(shakes);

  const finished = surfaces.filter((t) => free(t) && cleanPlate(items[t]) && wanted((items[t] as { parts: Food[] }).parts));
  if (finished.length) return go(finished);

  const loose = surfaces.filter((t) => free(t) && !COOKERS.has(k.kinds[t]!) && isReady(items[t]) && platesFor(items[t]!).length > 0);
  if (loose.length) return go(loose);

  // Plates: one for every ticket that needs one.
  const rack = of('rack')[0]!;
  const sink = of('sink')[0]!;
  const hatch = of('dirty')[0]!;
  const plates = surfaces.filter((t) => cleanPlate(items[t]) && (useful((items[t] as { parts: Food[] }).parts))).length
    + match.cooks.filter((c) => cleanPlate(c.held)).length
    + others.filter((g) => g.fetch === 'plate').length;
  const platesWanted = open.filter(plated).length;
  if (plates < platesWanted) {
    if (match.counts[rack]! > 0) return go([rack], 'grab', 'plate');
    if (match.counts[sink]! > 0 && !taken.has(sink)) return go([sink], 'use');
    if (match.counts[hatch]! > 0 && !taken.has(hatch)) return go([hatch]);
  }

  // Fetch what the tickets still need, oldest ticket first.
  const supply = new Map<Food, number>();
  const add = (f: Food) => supply.set(f, (supply.get(f) ?? 0) + 1);
  const count = (item: Item | null | undefined) => {
    if (item?.k === 'food' && item.s !== 'burnt') add(item.f);
    if (item?.k === 'plate' && !item.dirty) item.parts.forEach(add);
  };
  items.forEach(count);
  match.cooks.forEach((c) => count(c.held));
  for (const g of others) if (g.fetch && g.fetch !== 'plate') add(g.fetch);
  const demand = new Map<Food, number>();
  for (const r of open) {
    for (const f of r.parts) {
      demand.set(f, (demand.get(f) ?? 0) + 1);
      if (demand.get(f)! > (supply.get(f) ?? 0)) {
        const crate = all.filter((t) => k.crates[t] === f);
        return go(crate, 'grab', f);
      }
    }
  }

  // Nothing pressing: wash up.
  if (match.counts[hatch]! > 0 && !taken.has(hatch)) return go([hatch]);
  if (match.counts[sink]! > 0 && !taken.has(sink)) return go([sink], 'use');
  return null;
}
