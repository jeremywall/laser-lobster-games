import {
  addPart, cookFrom, dishOf, facingOf, facingTile, FOODS, kitchen, moveBody, plateTakes,
  RECIPES, servedParts, SPEED, starsFor, TICK_MS, tileOf,
} from './shared.ts';
import type { Cooker, Item, Kitchen, KitchenId, RecipeId, State, TileView } from './shared.ts';

// Change these to tune how the game feels. Times are in seconds.
export const READY = 3;
export const SHIFT = 180;
export const DONE = 8;
/** Holding Use this long chops one thing, or washes one plate. */
export const CHOP_TIME = 2;
export const WASH_TIME = 2;
/** How long food takes to cook on each cooker. */
export const COOK_TIME: Record<Cooker, number> = { grill: 6, fryer: 6, griddle: 6, blender: 4 };
/** Once cooked, how long until it burns, then how long burnt food takes to catch fire. */
export const BURN_TIME = 8;
export const FIRE_TIME = 5;
/** Spraying a fire this long puts it out. */
export const SPRAY_TIME = 1.2;
/** A served plate comes back dirty this much later. */
export const RETURN_TIME = 8;
export const MAX_TICKETS = 5;
/** Dollars lost when a customer gives up. */
export const PENALTY = 4;
/** The most a tip can be, as a share of the price: a ticket served at once gets all of it. */
export const TIP = 0.5;
/** Stop a cook whose player went quiet. Browsers repeat themselves more often than this. */
const INPUT_TIMEOUT = 1.5;

const DT = TICK_MS / 1000;

export interface Cook {
  id: string;
  x: number;
  y: number;
  facing: number;
  dir: [number, number];
  using: boolean;
  held: Item | null;
  heardAt: number;
}

export interface Ticket {
  id: number;
  recipe: RecipeId;
  left: number;
  patience: number;
}

/** How much busier the kitchen gets with more cooks: 1 for two cooks. */
export const busyness = (cooks: number) => (Math.max(1, cooks) + 1) / 3;

export class Match {
  finished = false;
  phase: State['phase'] = 'ready';
  readonly kitchen: Kitchen;
  cooks: Cook[];
  /** What sits on each tile. */
  items: (Item | null)[];
  /** Plates in each stack, sink or dirty-plate hatch. */
  counts: number[];
  /** A fire's strength on each tile, 0 for none. */
  fire: number[];
  /** How far each sink's front plate is washed. */
  wash: number[];
  tickets: Ticket[] = [];
  money = 0;
  served = 0;
  missed = 0;
  readonly goals: [number, number, number];
  /** When this tick was due, in ms since the game began. Set by the server; tests leave it at 0. */
  madeAt = 0;
  now = 0;
  private phaseEnds = READY;
  /** When the next ticket comes in. */
  nextTicket = 0;
  private ticketId = 0;
  private gap: number;
  /** When served plates come back. */
  returns: number[] = [];
  private random: () => number;

  constructor(playerIds: string[], kitchenId: KitchenId = 'corner', random: () => number = Math.random) {
    this.kitchen = kitchen(kitchenId);
    this.random = random;
    const k = this.kitchen;
    const size = k.kinds.length;
    this.items = Array.from({ length: size }, () => null);
    this.counts = Array.from({ length: size }, () => 0);
    this.fire = Array.from({ length: size }, () => 0);
    this.wash = Array.from({ length: size }, () => 0);
    const rack = k.kinds.indexOf('rack');
    if (rack >= 0) this.counts[rack] = k.plates;
    if (k.extinguisher >= 0) this.items[k.extinguisher] = { k: 'ext' };
    this.cooks = playerIds.map((id, i) => {
      const [col, row] = k.spawns[i % k.spawns.length]!;
      return { id, x: col + 0.5, y: row + 0.5, facing: 1, dir: [0, 0], using: false, held: null, heardAt: 0 };
    });
    const busy = busyness(playerIds.length);
    this.gap = k.ticketGap / busy;
    this.goals = k.stars.map((s) => Math.round(s * busy)) as [number, number, number];
  }

  // --- What players do ---

  steer(id: string, x: number, y: number, use = false): void {
    const c = this.find(id);
    if (!c) return;
    const length = Math.hypot(x, y);
    c.dir = length > 1 ? [x / length, y / length] : [x, y];
    // Turn at once, so a grab straight after a turn reaches the new way.
    if (this.phase === 'shift') c.facing = facingOf(x, y) ?? c.facing;
    c.using = use;
    c.heardAt = this.now;
  }

  /** The tile a cook is facing, or null. */
  target(c: Cook): number | null {
    return facingTile(this.kitchen, c.x, c.y, c.facing);
  }

  /** Pick up or put down, whatever makes sense for what's in hand and what's in front. */
  grab(id: string): void {
    const c = this.find(id);
    if (!c || this.phase !== 'shift') return;
    const t = this.target(c);
    if (t === null || this.fire[t]! > 0) return;
    const kind = this.kitchen.kinds[t]!;
    const held = c.held;
    const here = this.items[t] ?? null;
    const menu = this.kitchen.menu;

    if (!held) {
      if (kind === 'crate') c.held = { k: 'food', f: this.kitchen.crates[t]!, s: 'raw', p: 0 };
      else if (kind === 'rack' || kind === 'dirty') {
        if (this.counts[t]! > 0) {
          this.counts[t]!--;
          c.held = { k: 'plate', parts: [], dirty: kind === 'dirty' || undefined };
        }
      } else if (here) {
        c.held = here;
        this.items[t] = null;
      }
      return;
    }

    switch (kind) {
      case 'floor':
      case 'crate':
        return;
      case 'trash':
        if (held.k === 'food') c.held = null;
        else if (held.k === 'plate') held.parts = [];
        return;
      case 'window':
        this.serve(c);
        return;
      case 'sink':
        if (held.k === 'plate' && held.dirty) {
          this.counts[t]!++;
          c.held = null;
        }
        return;
      case 'rack':
        if (held.k === 'plate' && !held.dirty && held.parts.length === 0) {
          this.counts[t]!++;
          c.held = null;
        }
        return;
      case 'dirty':
        if (held.k === 'plate' && held.dirty) {
          this.counts[t]!++;
          c.held = null;
        }
        return;
    }

    // A surface: a counter, a cutting board or a cooker.
    if (!here) {
      if (this.fits(kind, held)) {
        this.items[t] = held;
        c.held = null;
      }
    } else if (held.k === 'plate' && !held.dirty && here.k === 'food' && plateTakes(held.parts, here, menu)) {
      held.parts = addPart(held.parts, here.f);
      this.items[t] = null;
    } else if (here.k === 'plate' && !here.dirty && held.k === 'food' && plateTakes(here.parts, held, menu)) {
      here.parts = addPart(here.parts, held.f);
      c.held = null;
    }
  }

  /** Whether a thing can be put down on a surface of this kind. */
  private fits(kind: string, item: Item): boolean {
    if (kind === 'counter' || kind === 'board') return true;
    // Cookers only take their own food, and only once it's chopped if it needs chopping.
    return item.k === 'food' && FOODS[item.f].cook === kind && !(FOODS[item.f].chop && item.s === 'raw');
  }

  private serve(c: Cook): void {
    const parts = servedParts(c.held);
    if (!parts) return;
    const dish = dishOf(parts, this.kitchen.menu);
    const ticket = dish && this.tickets.find((t) => t.recipe === dish);
    if (!ticket || !dish) return;
    const price = RECIPES[dish].price;
    this.money += price + Math.round(price * TIP * (ticket.left / ticket.patience));
    this.served++;
    this.tickets = this.tickets.filter((t) => t !== ticket);
    if (c.held!.k === 'plate') this.returns.push(this.now + RETURN_TIME);
    c.held = null;
  }

  /** What they held goes back where it belongs, so no plate or extinguisher is lost. */
  leave(id: string): void {
    const c = this.find(id);
    if (!c) return;
    this.cooks = this.cooks.filter((other) => other !== c);
    const held = c.held;
    if (held?.k === 'plate') {
      const k = this.kitchen;
      const home = k.kinds.indexOf(held.dirty ? 'dirty' : 'rack');
      if (home >= 0) this.counts[home]!++;
    } else if (held?.k === 'ext') {
      const spot = this.items[this.kitchen.extinguisher] ? this.items.findIndex((item, i) => !item && this.kitchen.kinds[i] === 'counter' && !this.fire[i]) : this.kitchen.extinguisher;
      if (spot >= 0) this.items[spot] = held;
    }
  }

  // --- One step of time ---

  tick(): void {
    this.now += DT;
    if (this.phase === 'shift') {
      this.moveCooks();
      this.work();
      this.cookFood();
      this.runTickets();
      this.returnPlates();
    }
    if (this.now >= this.phaseEnds - 1e-9) this.nextPhase();
  }

  private nextPhase(): void {
    if (this.phase === 'ready') {
      this.phase = 'shift';
      this.phaseEnds = this.now + SHIFT;
      this.addTicket();
      this.nextTicket = this.now + this.gap;
    } else if (this.phase === 'shift') {
      this.phase = 'done';
      this.phaseEnds = this.now + DONE;
      for (const c of this.cooks) {
        c.dir = [0, 0];
        c.using = false;
      }
    } else {
      this.finished = true;
    }
  }

  private moveCooks(): void {
    for (const c of this.cooks) {
      if (this.now - c.heardAt > INPUT_TIMEOUT) {
        c.dir = [0, 0];
        c.using = false;
      }
      const [dx, dy] = c.dir;
      c.facing = facingOf(dx, dy) ?? c.facing;
      moveBody(this.kitchen, c, dx * SPEED * DT, dy * SPEED * DT);
    }
  }

  /** Holding Use: chop, wash or spray, depending on what's in front. */
  private work(): void {
    const k = this.kitchen;
    for (const c of this.cooks) {
      if (!c.using) continue;
      const t = this.target(c);
      if (t === null) continue;
      const kind = k.kinds[t];
      const item = this.items[t];
      if (this.fire[t]! > 0) {
        if (c.held?.k === 'ext') this.fire[t] = Math.max(0, this.fire[t]! - DT / SPRAY_TIME);
      } else if (kind === 'board' && item?.k === 'food' && FOODS[item.f].chop && item.s === 'raw') {
        item.p += DT / CHOP_TIME;
        if (item.p >= 1 - 1e-9) {
          item.s = 'chopped';
          item.p = 0;
        }
      } else if (kind === 'sink' && this.counts[t]! > 0) {
        this.wash[t]! += DT / WASH_TIME;
        if (this.wash[t]! >= 1 - 1e-9) {
          this.wash[t] = 0;
          this.counts[t]!--;
          const rack = k.kinds.indexOf('rack');
          this.counts[rack]!++;
        }
      }
    }
  }

  /** Food on its cooker cooks, then burns, then catches fire. */
  private cookFood(): void {
    const k = this.kitchen;
    this.items.forEach((item, t) => {
      const kind = k.kinds[t]!;
      if (item?.k !== 'food' || FOODS[item.f].cook !== kind) return;
      const cooker = kind as Cooker;
      if (item.s === cookFrom(item.f)) {
        item.p += DT / COOK_TIME[cooker];
        if (item.p >= 1 - 1e-9) {
          item.s = 'cooked';
          item.p = 0;
        }
      } else if (cooker === 'blender') {
        // A milkshake just waits.
      } else if (item.s === 'cooked') {
        item.p += DT / BURN_TIME;
        if (item.p >= 1 - 1e-9) {
          item.s = 'burnt';
          item.p = 0;
        }
      } else if (item.s === 'burnt') {
        item.p += DT / FIRE_TIME;
        if (item.p >= 1 - 1e-9) {
          this.items[t] = null;
          this.fire[t] = 1;
        }
      }
    });
  }

  private runTickets(): void {
    for (const t of this.tickets) t.left = Math.max(0, t.left - DT);
    const gone = this.tickets.filter((t) => t.left <= 0);
    if (gone.length > 0) {
      this.missed += gone.length;
      this.money = Math.max(0, this.money - PENALTY * gone.length);
      this.tickets = this.tickets.filter((t) => t.left > 0);
    }
    if (this.now >= this.nextTicket - 1e-9) {
      if (this.tickets.length < MAX_TICKETS) {
        this.addTicket();
        this.nextTicket = this.now + this.gap;
      } else {
        // Full: try again soon after one goes.
        this.nextTicket = this.now + 3;
      }
    }
  }

  addTicket(recipe?: RecipeId): Ticket {
    const menu = this.kitchen.menu;
    // The first ticket of a shift is always the first thing on the menu: an easy start.
    const pick = recipe ?? (this.ticketId === 0 ? menu[0]! : menu[Math.floor(this.random() * menu.length)]!);
    const patience = this.kitchen.patience;
    const ticket = { id: ++this.ticketId, recipe: pick, left: patience, patience };
    this.tickets.push(ticket);
    return ticket;
  }

  private returnPlates(): void {
    const back = this.returns.filter((at) => at <= this.now + 1e-9).length;
    if (back === 0) return;
    this.returns = this.returns.filter((at) => at > this.now + 1e-9);
    const hatch = this.kitchen.kinds.indexOf('dirty');
    this.counts[hatch]! += back;
  }

  // --- Results ---

  stars(): number {
    return starsFor(this.money, this.goals);
  }

  /** It's co-op: everyone wins with a star, and nobody without. */
  winnerIds(): string[] {
    return this.stars() > 0 ? this.cooks.map((c) => c.id) : [];
  }

  view(): State {
    const short = (n: number) => Math.round(n * 100) / 100;
    const copy = (item: Item): Item => (item.k === 'food' ? { ...item, p: short(item.p) } : item.k === 'plate' ? { ...item, parts: [...item.parts] } : item);
    const tiles: TileView[] = [];
    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      const n = this.counts[i]!;
      const fire = this.fire[i]!;
      const wash = this.wash[i]!;
      if (!item && !n && !fire && !wash) continue;
      const tile: TileView = { i };
      if (item) tile.item = copy(item);
      if (n) tile.n = n;
      if (fire) tile.fire = short(fire);
      if (wash) tile.wash = short(wash);
      tiles.push(tile);
    }
    return {
      phase: this.phase,
      at: Math.round(this.madeAt),
      clock: short(Math.max(0, this.phaseEnds - this.now)),
      kitchen: this.kitchen.id,
      cooks: this.cooks.map((c) => ({
        id: c.id, x: short(c.x), y: short(c.y), facing: c.facing, held: c.held && copy(c.held), using: c.using,
      })),
      tiles,
      tickets: this.tickets.map((t) => ({ ...t, left: short(t.left) })),
      money: this.money,
      served: this.served,
      missed: this.missed,
      goals: this.goals,
    };
  }

  find(id: string): Cook | undefined {
    return this.cooks.find((c) => c.id === id);
  }

  /** The tile index of a spot, for tests and bots. */
  tile(col: number, row: number): number {
    return tileOf(this.kitchen, col, row);
  }
}
