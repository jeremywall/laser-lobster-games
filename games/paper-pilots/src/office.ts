/**
 * The whole office for one race: the mail room, then the five areas in some order with a short corridor between each, and then the
 * open window. It's put together from the plans in areas.ts. The server and the browser both build it from the order alone, so they
 * always agree, and each works with the office of the race it's on.
 */
import { AREAS, MAIL, PLANS } from './areas.ts';
import type { Air, Lamp, Plan, Room, Solid } from './areas.ts';
import { ahead, at, box, HERE, inside, overlap, Place, QUARTER, seenFrom, wayOf } from './place.ts';
import type { Box, Frame, Spot } from './place.ts';

export { AREAS, AREA_LOOKS, DESK_HIGH, FAN, PARTITION_HIGH, TANK_HIGH, TREE_HIGH } from './areas.ts';
export type { Air, AreaName, Lamp, Plan, Room, RoomName, Solid, SolidKind } from './areas.ts';
export { inside } from './place.ts';
export type { Box, Spot } from './place.ts';

/** Which area comes when: numbers into AREAS. */
export type Order = readonly number[];
export const isOrder = (o: unknown): o is Order => Array.isArray(o) && o.length === AREAS.length && AREAS.every((_, i) => o.includes(i));

export interface Checkpoint {
  /** How far along it is. */
  along: number;
  /** Where its printer is, and which way it throws you. */
  x: number;
  y: number;
  z: number;
  yaw: number;
}
/** A cord hanging from the ceiling. Fly through it and its fan goes on, or off, for a bit, and then back. */
export interface Switch extends Spot { fan: Air }
export interface Duct {
  line: Spot[];
  rooms: Room[];
  long: number[];
  from: number;
  to: number;
  /** How a bot flies it: which point is just inside, and how far along to start. */
  points: Spot[];
  start: number;
}
/** One of the areas, where it's ended up. */
export interface Section {
  plan: Plan;
  place: Place;
  /** Its own rooms, and the corridor into it. */
  rooms: Room[];
  corridor: Room | null;
  /** How far along the way it starts, from the end of its corridor, and ends. */
  from: number;
  to: number;
}
interface Leg { a: Spot; b: Spot; /** How far along it starts, how long it is, and which section it's in. */ from: number; long: number; section: number }

/** Corridors are this long, wide and high, and reach this far into the rooms at each end. */
export const CORRIDOR = { long: 24, half: 14, high: 25, into: 3 };
/** The bay with the open window in it, and how far down it you're out. */
export const BAY = { long: 24, half: 20, high: 28, out: 20 };
/** How far you can see out of the window, where there mustn't be any building: as wide as this if there's a way to, or else less. */
const VIEW = { halves: [115, 60], far: 245 };
const TILE = 20;

const corridorFrom = (f: Frame, b = CORRIDOR as { long: number; half: number; high: number }): Box => {
  const [p, q] = [ahead(f, -CORRIDOR.into, -b.half), ahead(f, b.long + (b === CORRIDOR ? CORRIDOR.into : 0), b.half)];
  return box(Math.min(p.x, q.x), Math.max(p.x, q.x), 0, b.high, Math.min(p.z, q.z), Math.max(p.z, q.z));
};

/** Where each area goes if these ones are the other way round, or null if they'd get in each other's way. */
function layOut(order: Order, flips: number, wide: number): { places: Place[]; exit: Frame } | null {
  const places: Place[] = [];
  let door = MAIL.exit;
  const taken: Box[][] = [MAIL.rooms];
  for (const [i, n] of order.entries()) {
    const plan = PLANS[AREAS[n]!];
    const place = new Place(plan.entry, ahead(door, CORRIDOR.long), ((flips >> i) & 1) === 1);
    const rooms = [...plan.rooms, ...plan.ducts.flatMap((d) => d.rooms)].map((r) => place.box(r));
    // Never up against one it isn't joined to, or in the way of its corridor. An area's own duct may come out in the next corridor.
    const mine = [...rooms, corridorFrom(door)];
    if (taken.some((others, k) => others.some((o) => (k === taken.length - 1 ? rooms : mine).some((r) => overlap(r, o, k === taken.length - 1 ? 0.5 : 4))))) return null;
    taken.push(mine);
    places.push(place);
    door = place.frame(plan.exit);
  }
  const [p, q] = [ahead(door, 1, -wide), ahead(door, VIEW.far, wide)];
  const view = box(Math.min(p.x, q.x), Math.max(p.x, q.x), 0, 1, Math.min(p.z, q.z), Math.max(p.z, q.z));
  const last = taken.at(-1)!;
  if (taken.some((rooms) => rooms !== last && rooms.some((r) => overlap(r, view)))) return null;
  return { places, exit: door };
}

/** The nearest place on a line, as a share of the way along it, and how far off it is. */
function nearest(p: Spot, a: Spot, b: Spot): { t: number; off: number } {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
  return { t, off: Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z) };
}

export class Office {
  readonly order: Order;
  /**
   * Where there's air to fly in. You're always inside at least one of these, and where two overlap you can go from one to the
   * other, so corridors and ducts reach a little way into the rooms they join.
   */
  readonly rooms: Room[] = [];
  /** The mail room, and then the areas in order. */
  readonly sections: Section[] = [];
  /** The middle of the way through, all of it. */
  readonly route: Spot[] = [];
  private readonly legs: Leg[] = [];
  readonly checkpoints: Checkpoint[] = [];
  readonly solids: Solid[] = [];
  readonly lamps: Lamp[] = [];
  readonly air: Air[] = [];
  readonly switches: Switch[] = [];
  readonly tapes: Spot[] = [];
  readonly cups: (Spot & { y: number })[] = [];
  readonly drips: Spot[] = [];
  readonly drawers: Spot[] = [];
  readonly shredders: (Spot & { high: number; half: number })[] = [];
  readonly ducts: Duct[] = [];
  /** The wall the open window's in, facing out. Past `out` along it, you're out. */
  readonly window: Frame;
  /** How far it is to the window. */
  readonly finish: number;
  /** Air worth going to, with how far along the way through it is, and how far off to the side. */
  readonly goodAir: { x: number; z: number; along: number; off: number }[];
  private readonly solidTiles = new Map<number, Solid[]>();
  private readonly airTiles = new Map<number, Air[]>();

  constructor(order: Order) {
    this.order = order;
    const { places, exit } = arrange(order);
    this.window = exit;
    const door = (f: Frame): Room => ({ name: 'door', ...corridorFrom(f) });
    this.add(MAIL, HERE, null);
    order.forEach((n, i) => {
      const before = i === 0 ? MAIL.exit : places[i - 1]!.frame(PLANS[AREAS[order[i - 1]!]!].exit);
      this.add(PLANS[AREAS[n]!], places[i]!, door(before));
      // The air in a corridor.
      const middle = ahead(before, CORRIDOR.long / 2);
      this.air.push({ kind: 'vent', x: middle.x, y: 0, z: middle.z, yaw: 0, radius: 8, reach: 17, speed: 9.5 });
    });
    const past = ahead(exit, BAY.out + 16);
    this.route.push(at(past.x, past.z));
    this.leg(this.route.length - 1, order.length);
    this.rooms.push({ name: 'bay', ...corridorFrom(exit, BAY) }, { name: 'outside', ...this.nightAir(exit) });
    this.finish = this.legs.at(-1)!.from + BAY.out;
    // Everything that depends on how far along something is, now that's known.
    for (const [i, s] of this.sections.entries()) {
      for (const c of s.plan.checkpoints) {
        const [gate, printer] = [s.place.spot(c.gate), s.place.spot(c.printer)];
        const along = this.alongMain(gate, [i]).along;
        // It throws you at the way through this much further on, so you aren't flung at the outside of a bend.
        const to = this.routeAt(along + c.on);
        this.checkpoints.push({ along, ...printer, y: c.y, yaw: Math.atan2(to.x - printer.x, to.z - printer.z) });
      }
      for (const along of s.plan.drawers) for (const right of [5, -5]) {
        const { x, z, yaw } = this.routeAt(s.from + along);
        this.drawers.push(at(x - Math.cos(yaw) * right, z + Math.sin(yaw) * right));
      }
      for (const d of s.plan.ducts) {
        const line = d.line.map((p) => s.place.spot(p));
        const long = [0];
        for (let k = 1; k < line.length; k++) long.push(long[k - 1]! + Math.hypot(line[k]!.x - line[k - 1]!.x, line[k]!.z - line[k - 1]!.z));
        const points = d.points.map((p) => s.place.spot(p));
        this.ducts.push({
          line, long, points, rooms: d.rooms.map((r) => s.place.box(r)), start: this.alongMain(points[0]!, [i]).along - d.early,
          from: this.alongMain(line[0]!, [i]).along, to: this.alongMain(line.at(-1)!, [i, i + 1]).along,
        });
      }
    }
    for (const d of this.ducts) this.rooms.push(...d.rooms);
    for (const s of this.solids) this.tile(this.solidTiles, s, s, 1);
    for (const a of this.air) {
      const far = a.kind === 'fan' || a.kind === 'duct' ? a.reach + a.radius : a.radius;
      this.tile(this.airTiles, a, box(a.x - far, a.x + far, 0, 1, a.z - far, a.z + far), 0);
    }
    this.goodAir = this.air.filter((a) => (a.kind === 'vent' || a.kind === 'hot') && a.cord === undefined).map((a) => {
      const along = this.progressAt(a.x, 10, a.z);
      const on = this.routeAt(along);
      return { x: a.x, z: a.z, along, off: Math.hypot(a.x - on.x, a.z - on.z) };
    });
  }

  /** Just outside the window, for whatever's flown out of it. */
  private nightAir(exit: Frame): Box {
    const [p, q] = [ahead(exit, BAY.out - 4, -90), ahead(exit, 260, 90)];
    return box(Math.min(p.x, q.x), Math.max(p.x, q.x), -60, 120, Math.min(p.z, q.z), Math.max(p.z, q.z));
  }

  private tile<T>(tiles: Map<number, T[]>, what: T, b: Box, room: number): void {
    for (let i = Math.floor((b.x0 - room) / TILE); i <= Math.floor((b.x1 + room) / TILE); i++) {
      for (let k = Math.floor((b.z0 - room) / TILE); k <= Math.floor((b.z1 + room) / TILE); k++) {
        const key = i * 4096 + k;
        const list = tiles.get(key);
        if (list) list.push(what);
        else tiles.set(key, [what]);
      }
    }
  }

  private leg(i: number, section: number): void {
    const [a, b] = [this.route[i - 1]!, this.route[i]!];
    const last = this.legs.at(-1);
    this.legs.push({ a, b, from: last ? last.from + last.long : 0, long: Math.hypot(b.x - a.x, b.z - a.z), section });
  }

  private add(plan: Plan, place: Place, corridor: Room | null): void {
    const section = this.sections.length;
    const rooms = plan.rooms.map((r) => place.box(r));
    if (corridor) this.rooms.push(corridor);
    this.rooms.push(...rooms);
    let from = 0;
    plan.route.forEach((p, i) => {
      this.route.push(place.spot(p));
      if (this.route.length > 1) this.leg(this.route.length - 1, section);
      if (i === 0) from = this.legs.length > 0 ? this.legs.at(-1)!.from + this.legs.at(-1)!.long : 0;
    });
    const end = this.legs.at(-1)!;
    this.sections.push({ plan, place, rooms, corridor, from, to: end.from + end.long });
    for (const s of plan.solids) this.solids.push(place.box(s));
    for (const l of plan.lamps) this.lamps.push({ ...l, ...place.spot(l) });
    const air = plan.air.map((a): Air => ({ ...a, ...place.spot(a), yaw: a.kind === 'fan' || a.kind === 'duct' ? place.yaw(a.yaw) : 0 }));
    this.air.push(...air);
    for (const c of plan.cords) {
      air[c.air]!.cord = this.switches.length;
      this.switches.push({ ...place.spot(c), fan: air[c.air]! });
    }
    const spots = <T extends Spot>(list: T[]): T[] => list.map((s) => ({ ...s, ...place.spot(s) }));
    this.tapes.push(...spots(plan.tapes));
    this.cups.push(...spots(plan.cups));
    this.drips.push(...spots(plan.drips));
    this.shredders.push(...spots(plan.shredders));
  }

  /** `sections` keeps it to some of them, so a wall between two is never jumped over. */
  private alongMain(p: Spot, sections?: readonly number[]): { along: number; off: number } {
    let best = { along: 0, off: Infinity };
    for (const { a, b, from, long, section } of this.legs) {
      if (sections && !sections.includes(section)) continue;
      const { t, off } = nearest(p, a, b);
      if (off < best.off) best = { along: from + long * t, off };
    }
    return best;
  }

  /** The section somewhere's in: the mail room is 0. In a corridor, it's the one it leads to. */
  sectionAt(x: number, z: number): number {
    for (let i = this.sections.length - 1; i >= 0; i--) {
      const { rooms, corridor } = this.sections[i]!;
      if (rooms.some((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) || (corridor && x >= corridor.x0 && x <= corridor.x1 && z >= corridor.z0 && z <= corridor.z1)) return i;
    }
    return -1;
  }

  /** How far along the way through somewhere is, in units. */
  progressAt(x: number, y: number, z: number): number {
    for (const { line, rooms, long, from, to } of this.ducts) {
      if (!rooms.some((r) => inside(r, x, y, z)) || this.rooms.some((r) => r.name !== 'duct' && inside(r, x, y, z))) continue;
      let best = { long: 0, off: Infinity };
      for (let i = 1; i < line.length; i++) {
        const { t, off } = nearest({ x, z }, line[i - 1]!, line[i]!);
        if (off < best.off) best = { long: long[i - 1]! + (long[i]! - long[i - 1]!) * t, off };
      }
      return from + ((to - from) * best.long) / long.at(-1)!;
    }
    const i = this.sectionAt(x, z);
    // The bay belongs to the section after the last.
    const last = this.sections.length - 1;
    return this.alongMain({ x, z }, i === -1 ? undefined : i === last ? [i, i + 1] : [i]).along;
  }

  /** The place this far along, and the way it's heading there. */
  routeAt(along: number): Spot & { yaw: number } {
    let i = 0;
    while (i < this.legs.length - 1 && this.legs[i + 1]!.from < along) i++;
    const { a, b, from, long } = this.legs[i]!;
    const t = (along - from) / long;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: Math.atan2(b.x - a.x, b.z - a.z) };
  }

  /**
   * How far past the window somewhere is: more than 0 is out. Only counts through the window itself, and only as far as there's
   * sure to be no building: the way through can bend right round and pass in front of the window, a long way off.
   */
  outBy(p: Spot): number {
    const { far, across } = seenFrom(this.window, p);
    return Math.abs(across) > BAY.half + 1 || far > VIEW.far ? -Infinity : far - BAY.out;
  }

  /** The solid things near a bit of floor, so nobody has to check every one in the building. */
  solidsNear(x: number, z: number): readonly Solid[] { return this.solidTiles.get(Math.floor(x / TILE) * 4096 + Math.floor(z / TILE)) ?? NO_SOLIDS; }
  /** And the moving air. */
  airNear(x: number, z: number): readonly Air[] { return this.airTiles.get(Math.floor(x / TILE) * 4096 + Math.floor(z / TILE)) ?? NO_AIR; }

  /** The area by its name, wherever it is this race. */
  sectionOf(name: Plan['name']): Section { return this.sections.find((s) => s.plan.name === name)!; }
  /** Which way out of the window is. */
  get outYaw(): number { return this.window.turn * QUARTER; }
  get outWay(): Spot { return wayOf(this.window.turn); }
}
const NO_SOLIDS: Solid[] = [];
const NO_AIR: Air[] = [];

/** Turns areas round until they all fit. Which way is always the same for the same order. */
function arrange(order: Order) {
  const pick = order.reduce((all, n) => (all * 7 + n * 3 + 1) % 9973, 5);
  for (const wide of VIEW.halves) {
    const fits = [];
    for (let flips = 0; flips < 1 << order.length; flips++) {
      const plan = layOut(order, flips, wide);
      if (plan) fits.push(plan);
    }
    if (fits.length > 0) return fits[pick % fits.length]!;
  }
  throw new Error(`There's no room for ${order.join()}`);
}

const built = new Map<string, Office>();
/** The office for an order. The last few are kept, since every lobby and test asks for the same ones over and over. */
export function officeFor(order: Order): Office {
  const key = order.join('');
  let office = built.get(key);
  if (!office) {
    office = new Office([...order]);
    if (built.size >= 24) built.delete(built.keys().next().value!);
    built.set(key, office);
  }
  return office;
}

/** Which switches have been flown through, a bit each, from the seconds each has left. */
export const flipsOf = (flips: readonly number[]) => flips.reduce((all, left, i) => (left > 0 ? all | (1 << i) : all), 0);
/** Whether it's blowing, given which switches have been flown through (a bit each). */
export const isOn = (a: Air, flips: number) => a.cord === undefined || !!a.off === ((flips >> a.cord) & 1) > 0;

/** Where everyone is before they're thrown: in a row on the mail cart. */
export const cartSpot = (slot: number, of: number) => ({ x: (slot - (of - 1) / 2) * 2.8, y: 8.2, z: 11, yaw: 0 });

/** Big mugs of coffee: not solid, so you go through the coffee. */
export const CUP = { radius: 1.3, high: 2.6 };
/** You're shredded this close above the top of a shredder. */
export const SHRED_HIGH = 1.8;

const shuffled = <T>(list: readonly T[], random: () => number): T[] => {
  const all = [...list];
  for (let i = all.length - 1; i > 0; i--) {
    const k = Math.floor(random() * (i + 1));
    [all[i], all[k]] = [all[k]!, all[i]!];
  }
  return all;
};
/** An order for each race of a game: no two races start or finish with the same area, so the way out's always somewhere new. */
export function pickOrders(races: number, random: () => number): Order[] {
  const last = shuffled(AREAS.map((_, i) => i), random);
  return Array.from({ length: races }, (_, race) => {
    const [end, start] = [last[race % 5]!, last[(race + 2) % 5]!];
    return [start, ...shuffled(AREAS.map((_, i) => i).filter((n) => n !== end && n !== start), random), end];
  });
}
