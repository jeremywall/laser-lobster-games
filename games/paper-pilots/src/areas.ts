import type { AreaName } from './names.ts';
import { at, box } from './place.ts';
import type { Box, Frame, Spot } from './place.ts';

/**
 * The mail room and the five areas, each drawn up on its own plan. office.ts puts them together, in a different order each race.
 * Every plan has a way in and a way out, and works whatever comes before or after it. The rules and the scenery both read these
 * lists, so what you see is what you hit.
 */

export { AREAS, AREA_LOOKS } from './names.ts';
export type { AreaName } from './names.ts';

export type RoomName = 'mail' | AreaName | 'door' | 'bay' | 'duct' | 'outside';
export interface Room extends Box { name: RoomName }

export type SolidKind = 'desk' | 'wall' | 'shelf' | 'table' | 'copier' | 'parcel' | 'cabinet' | 'printer' | 'shredder' | 'cart' | 'pillar' | 'monitor' | 'fan'
  | 'counter' | 'coffee' | 'fridge' | 'vending' | 'microwave' | 'toaster' | 'cooler' | 'tape' | 'rack' | 'tank' | 'boss' | 'chair' | 'tree';
export interface Solid extends Box { kind: SolidKind; tint: number }

/** Desk lamps: where the light is, and how bright. */
export interface Lamp { x: number; y: number; z: number; size: number }

/** `x` and `z` are the middle of rising or sinking air, or where a beam starts. */
export interface Air {
  /**
   * `hot` is above a copier or something in the kitchen, or a grille in the server room: it lifts you like a vent, and dries you too.
   * `suck` is the robot vacuum, pulling everything low down toward it.
   */
  kind: 'vent' | 'hot' | 'fan' | 'duct' | 'shredder' | 'suck';
  x: number;
  y: number;
  z: number;
  /** Which way a beam blows. */
  yaw: number;
  /** How wide it is from the middle, and how far it reaches: up for vents, and along for beams. */
  radius: number;
  reach: number;
  /** How fast the air is, in units a second. */
  speed: number;
  /** Which of the switches works it, for some fans, and whether it's one that's usually off. */
  cord?: number;
  off?: boolean;
  /** It comes off the big fan on the boss's ceiling. */
  ceiling?: boolean;
}

export interface Plan {
  name: 'mail' | AreaName;
  /** Where you come in and go out, and which way you're going. */
  entry: Frame;
  exit: Frame;
  rooms: Room[];
  /** Down the middle of the good way through, clear along the floor for a rolling ball. */
  route: Spot[];
  /** Each a line across the way, with a printer beside it that throws you at the way through this much further on. */
  checkpoints: { gate: Spot; printer: Spot; y: number; on: number }[];
  solids: Solid[];
  lamps: Lamp[];
  air: Air[];
  /** Cords hanging from the ceiling, and which of this plan's `air` each works. */
  cords: (Spot & { air: number })[];
  tapes: Spot[];
  /** Big mugs of coffee somebody left, standing on tables: `y` is the table top. */
  cups: (Spot & { y: number })[];
  /** Where the coffee pipe leaks, all the way down to a puddle. */
  drips: Spot[];
  /** Drawers of supplies, in pairs across the way: how far along this plan's route. */
  drawers: number[];
  shredders: (Spot & { high: number; half: number })[];
  /** The air ducts, each as a line through its middle, its rooms, how bots fly it, and how far before its first point they decide to. */
  ducts: { line: Spot[]; rooms: Room[]; points: Spot[]; early: number }[];
  /** The copiers that throw paper across the way, and which way (see sheets.ts). */
  throwers: Spot[];
  /** Where the boss's clock hangs (see putter.ts). It swings along x. */
  putter: Spot | null;
  /** The cat's tower, where the night cleaner stands and what they face, and the bit of the way the vacuum drives (see surprise.ts). */
  perch: Spot;
  cleaner: Spot & { to: Spot };
  vacuum: [from: number, to: number];
}

export const PARTITION_HIGH = 9;
export const DESK_HIGH = 5;
export const TREE_HIGH = 10;
/** How big a fan is, and how far the middle of it is behind where its air starts. */
export const FAN = { radius: 4, back: 1.6 };

class Drawing {
  readonly plan: Plan;
  constructor(name: Plan['name'], entry: Frame, exit: Frame, rooms: Box[], route: Spot[]) {
    this.plan = {
      name, entry, exit, route, rooms: rooms.map((r) => ({ name, ...r })), checkpoints: [], solids: [], lamps: [], air: [], cords: [], tapes: [], cups: [], drips: [], drawers: [], shredders: [], ducts: [],
      throwers: [], putter: null, perch: at(0, 0), cleaner: { ...at(0, 0), to: at(0, 1) }, vacuum: [0, 0],
    };
  }
  solid(kind: SolidKind, x: number, z: number, wide: number, deep: number, y1: number, y0 = 0) {
    this.plan.solids.push({ kind, ...box(x - wide / 2, x + wide / 2, y0, y1, z - deep / 2, z + deep / 2), tint: this.plan.solids.length });
  }
  lamp(x: number, y: number, z: number, size = 1.2) { this.plan.lamps.push({ x, y, z, size }); }
  /** One cubicle: three partitions, a desk against the back, and its open side facing the way through. */
  cubicle(x: number, z: number, wide: number, deep: number, way: 1 | -1, lamp: boolean) {
    const thick = 0.7;
    this.solid('wall', x - way * (wide / 2), z, thick, deep, PARTITION_HIGH);
    for (const side of [-1, 1]) this.solid('wall', x, z + side * (deep / 2), wide, thick, PARTITION_HIGH);
    this.solid('desk', x - way * (wide / 2 - 3.2), z, 5, deep - 3, DESK_HIGH);
    this.solid('monitor', x - way * (wide / 2 - 2.2), z - 1, 1, 5, DESK_HIGH + 3.6, DESK_HIGH);
    if (lamp) this.lamp(x - way * (wide / 2 - 3.4), DESK_HIGH + 3, z + (deep / 2 - 3.6), 1);
  }
  /** Each printer sits on a filing cabinet. */
  checkpoint(gate: Spot, printer: Spot, y = 13, on = 34) {
    this.plan.checkpoints.push({ gate, printer, y, on });
    this.solid('cabinet', printer.x, printer.z, 6, 6, y - 4.6);
    this.solid('printer', printer.x, printer.z, 7, 7, y - 1.4, y - 4.6);
  }
  shredder(x: number, z: number, high = 8, half = 5) {
    this.plan.shredders.push({ x, z, high, half });
    this.solid('shredder', x, z, half * 2, half * 2, high);
    this.plan.air.push({ kind: 'shredder', x, y: high, z, yaw: 0, radius: 8, reach: 7, speed: 7 });
  }
  vent(x: number, z: number, speed = 12.5, radius = 8, reach = 24) { this.plan.air.push({ kind: 'vent', x, y: 0, z, yaw: 0, radius, reach, speed }); }
  hot(x: number, z: number, y: number, reach = 24, speed = 12, radius = 7.5) { this.plan.air.push({ kind: 'hot', x, y, z, yaw: 0, radius, reach: reach - y, speed }); }
  copier(x: number, z: number, reach = 24) {
    this.solid('copier', x, z, 8, 6, 5.6);
    this.hot(x, z, 5, reach);
  }
  fan(x: number, z: number, toX: number, toZ: number, y = 9, reach = 46, speed = 12) {
    const yaw = Math.atan2(toX - x, toZ - z);
    this.plan.air.push({ kind: 'fan', x, y, z, yaw, radius: 7.5, reach, speed });
    this.solid('fan', x - Math.sin(yaw) * FAN.back, z - Math.cos(yaw) * FAN.back, 5, 5, y + FAN.radius);
  }
  /** Hangs a cord for the fan that was just put up. */
  cord(x: number, z: number, off = false) {
    this.plan.air.at(-1)!.off = off;
    this.plan.cords.push({ x, z, air: this.plan.air.length - 1 });
  }
  tape(x: number, z: number) {
    this.plan.tapes.push(at(x, z));
    this.solid('tape', x, z, 4, 3, 7);
  }
  cup(x: number, y: number, z: number) { this.plan.cups.push({ x, y, z }); }
  /** A duct through these boxes, with air blowing along each part of its line. */
  duct(line: Spot[], rooms: Box[], points: Spot[], early: number, wide = 7) {
    this.plan.ducts.push({ line, rooms: rooms.map((r) => ({ name: 'duct', ...r })), points, early });
    for (let i = 1; i < line.length; i++) {
      // Starting a bit before each part and going on a bit after, so it takes you in, round the corner and out.
      const [a, b] = [line[i - 1]!, line[i]!];
      const long = Math.hypot(b.x - a.x, b.z - a.z);
      const [dx, dz] = [(b.x - a.x) / long, (b.z - a.z) / long];
      const [before, after] = [i === 1 ? 11 : wide, i === line.length - 1 ? 12 : wide];
      this.plan.air.push({ kind: 'duct', x: a.x - dx * before, y: 19, z: a.z - dz * before, yaw: Math.atan2(dx, dz), radius: wide, reach: long + before + after, speed: 21 });
    }
  }
  /** The cat's tower, the cleaner, and the vacuum. */
  mischief(perch: Spot, cleaner: Spot, to: Spot, vacuum: [number, number]) {
    this.solid('tree', perch.x, perch.z, 5, 5, TREE_HIGH);
    Object.assign(this.plan, { perch, cleaner: { ...cleaner, to }, vacuum });
  }
}

// --- The mail room: pigeonholes along the walls, sorting tables to weave between, and piles of parcels ---

function mail(): Plan {
  const d = new Drawing('mail', { x: 0, z: 0, turn: 0 }, { x: 0, z: 160, turn: 0 }, [box(-34, 34, 0, 28, 0, 160)], [at(0, 10), at(-9, 55), at(9, 105), at(0, 145), at(0, 160)]);
  d.solid('cart', 0, 9, 22, 6, 7.2);
  for (const side of [-1, 1]) for (const z of [34, 62, 118]) d.solid('shelf', side * 31.5, z, 5, 24, 15);
  d.solid('table', 15, 52, 16, 9, 6);
  d.solid('table', -15, 104, 16, 9, 6);
  d.solid('parcel', -24, 78, 9, 9, 8);
  d.solid('parcel', -22, 87, 6, 6, 5);
  d.solid('parcel', 25, 142, 11, 10, 10);
  d.solid('parcel', 16, 146, 6, 6, 5);
  d.solid('parcel', -24, 144, 10, 10, 7);
  d.lamp(19, 9.5, 52);
  d.lamp(-19, 9.5, 104);
  d.lamp(29, 17.5, 118, 1);
  d.lamp(-29, 17.5, 34, 1);
  d.checkpoint(at(0, 10), at(-16, 8));
  d.checkpoint(at(0, 88), at(27, 84));
  d.vent(-8, 50);
  d.copier(8, 80);
  d.vent(8, 112);
  d.fan(-10, 128, 0, 160);
  d.plan.drawers = [128];
  return d.plan;
}

// --- The cubicles: the way through winds between two islands ---

function cubicles(): Plan {
  const d = new Drawing('cubicles', { x: 0, z: 180, turn: 0 }, { x: 58, z: 402, turn: 1 }, [box(-58, 58, 0, 30, 180, 430)],
    [at(0, 180), at(0, 190), at(13, 240), at(-13, 295), at(0, 345), at(10, 385), at(34, 402), at(58, 402)]);
  for (const z of [205, 227, 249, 271]) d.cubicle(-44, z, 20, 20, 1, z % 4 < 2);
  for (const z of [325, 347, 369, 391]) d.cubicle(-44, z, 20, 20, 1, z % 4 > 1);
  for (const z of [205, 227, 249]) d.cubicle(44, z, 20, 20, -1, z !== 227);
  for (const z of [332, 354]) d.cubicle(44, z, 20, 20, -1, z === 332);
  d.solid('table', -13, 240, 14, 12, 6);
  d.solid('cabinet', -13, 252, 12, 5, 11);
  d.solid('table', 15, 282, 13, 9, 6);
  d.solid('pillar', -20, 345, 6, 6, 30);
  d.solid('pillar', 22, 320, 6, 6, 30);
  d.lamp(-17, 9.5, 238);
  d.lamp(19, 9.5, 282);
  d.checkpoint(at(0, 186), at(-17, 187));
  d.checkpoint(at(0, 292), at(-34, 290), 14);
  d.checkpoint(at(3, 356), at(-15, 356));
  d.vent(9, 212);
  d.fan(20, 222, 6, 264, 11);
  d.cord(5, 274);
  d.vent(-5, 264);
  // This one's on the way to the duct, and throws you high enough for it.
  d.vent(26, 298, 17, 9, 26);
  d.vent(-8, 314);
  d.copier(10, 354);
  d.fan(-6, 372, 24, 404, 9, 40);
  d.vent(8, 378, 10, 7, 18);
  d.vent(38, 402, 11, 8, 20);
  // Right under the way into the duct, for whoever doesn't quite make it.
  d.shredder(49, 300);
  d.duct([at(55, 300), at(69, 300), at(69, 391)], [box(55, 77, 14, 24, 290, 310), box(61.5, 76.5, 14, 24, 290, 391)], [at(26, 298), at(60, 300), at(69, 312), at(69, 380), at(84, 402)], 28);
  d.tape(-9, 200);
  d.tape(-1, 292);
  d.cup(-8, 6, 242);
  d.cup(10.5, 6, 281);
  d.plan.drawers = [55, 147];
  d.mischief(at(5, 322), at(-14, 214), at(8, 224), [55, 160]);
  return d.plan;
}

// --- The break room: a kitchen along one side, tables to weave round, and something hot on two of the counters ---

function breakRoom(): Plan {
  const d = new Drawing('break', { x: 82, z: 402, turn: 1 }, { x: 200, z: 395, turn: 1 }, [box(82, 200, 0, 30, 350, 450)],
    [at(82, 402), at(105, 402), at(145, 411), at(186, 393), at(200, 395)]);
  d.solid('counter', 152, 353.7, 46, 7, 5.5);
  d.solid('coffee', 138, 353.4, 9, 5, 13, 5.5);
  d.solid('fridge', 184, 354.5, 9, 8, 15);
  for (const x of [90, 100]) d.solid('vending', x, 354.5, 9, 8, 14);
  d.solid('counter', 170, 376, 14, 8, 5.5);
  d.solid('microwave', 170, 376, 8, 5.4, 9.5, 5.5);
  d.solid('counter', 150, 425, 13, 8, 5.5);
  d.solid('toaster', 150, 425, 6.4, 5, 9.3, 5.5);
  d.solid('table', 145, 392, 15, 10, 6);
  d.solid('table', 106, 432, 14, 10, 6);
  d.solid('table', 180, 432, 14, 10, 6);
  d.solid('cooler', 194, 445, 5, 5, 11);
  d.lamp(140, 9.5, 390);
  d.lamp(110, 9.5, 434);
  d.lamp(184, 9.5, 430);
  d.lamp(162, 9, 353, 1);
  d.checkpoint(at(96, 402), at(97, 421));
  d.fan(90, 389, 130, 407);
  d.cord(137, 417);
  d.vent(112, 402);
  d.vent(150, 413);
  d.vent(181, 395, 11, 8, 20);
  d.hot(170, 376, 9, 26);
  d.hot(150, 425, 9, 26);
  d.fan(188, 380, 214, 397, 10);
  d.tape(160, 392);
  d.cup(150.5, 6, 394);
  d.cup(103, 6, 431);
  d.cup(177, 6, 433);
  d.cup(155, 5.5, 354);
  d.plan.drips = [at(127, 397), at(163, 411), at(186, 401)];
  d.plan.drawers = [26];
  d.mischief(at(173, 410), at(120, 420), at(132, 407), [28, 100]);
  return d.plan;
}

// --- The copy room: a row of copiers down one side, a shredder, and paper everywhere ---

function copyRoom(): Plan {
  const d = new Drawing('copy', { x: 212, z: 395, turn: 1 }, { x: 300, z: 350, turn: 2 }, [box(212, 330, 0, 30, 350, 450)],
    [at(212, 395), at(240, 409), at(280, 402), at(300, 380), at(300, 350)]);
  d.solid('shelf', 326.5, 363, 5, 22, 15);
  d.solid('table', 256, 357, 20, 9, 6);
  d.solid('parcel', 218, 442, 9, 9, 8);
  d.solid('parcel', 304, 442, 11, 9, 9);
  d.solid('parcel', 314, 444, 7, 7, 5);
  d.solid('parcel', 283, 357, 9, 8, 6);
  d.lamp(262, 9.5, 357);
  d.lamp(249, 9, 442, 1.1);
  d.lamp(271, 9, 442, 1.1);
  d.lamp(326, 17.5, 356, 1);
  d.checkpoint(at(222, 401), at(224, 426), 14);
  d.checkpoint(at(300, 372), at(322, 380));
  // And this one's for this room's duct.
  d.vent(230, 374, 17, 9, 26);
  d.vent(222, 406);
  d.fan(219, 377, 262, 406, 10, 50, 17);
  d.cord(206, 403, true);
  d.copier(250, 396);
  d.vent(260, 407);
  // The row that throws its paper about: see sheets.ts.
  for (const x of [238, 260, 282]) d.copier(x, 436);
  d.plan.throwers = [238, 260, 282].map((x) => at(x, 433));
  d.fan(278, 412, 304, 376, 9, 38);
  d.vent(297, 387, 11, 7, 20);
  d.vent(300, 356, 11, 8, 20);
  // For whoever cuts the corner.
  d.shredder(268, 374);
  d.duct([at(230, 353), at(230, 338), at(289, 338)], [box(220, 240, 14, 24, 330.5, 353), box(220, 289, 14, 24, 330.5, 345.5)], [at(230, 374), at(230, 347), at(243, 338), at(278, 338), at(300, 322)], 14);
  d.tape(267, 395);
  d.cup(250, 6, 358);
  d.plan.drawers = [8];
  d.mischief(at(280, 386), at(236, 424), at(250, 407), [20, 85]);
  return d.plan;
}

// --- The boss's office: a fish tank to go round, a clock with a golf putter for a pendulum, and a great big ceiling fan ---

function bossOffice(): Plan {
  const d = new Drawing('boss', { x: 0, z: 0, turn: 0 }, { x: 62, z: 94, turn: 1 }, [box(-46, 62, 0, 32, 0, 124)],
    [at(0, 0), at(-6, 22), at(-14, 48), at(-4, 74), at(22, 92), at(46, 94), at(62, 94)]);
  d.solid('tank', 23, 42, 34, 12, TANK_HIGH);
  d.solid('boss', -8, 111, 40, 12, 8);
  d.solid('chair', -8, 121, 8, 4, 14);
  d.solid('shelf', -43.5, 98, 5, 24, 15);
  d.solid('shelf', -43.5, 56, 5, 24, 15);
  d.solid('table', -36, 12, 12, 10, 6);
  d.solid('table', 54, 62, 12, 9, 6);
  d.solid('cabinet', 54, 8, 10, 6, 11);
  d.lamp(-39, 9.5, 12);
  d.lamp(57, 9.5, 62);
  d.lamp(6, 11.4, 111, 1.1);
  d.lamp(54, 14, 8, 1);
  d.checkpoint(at(0, 10), at(20, 10));
  d.checkpoint(at(-4, 74), at(-28, 80));
  d.vent(-7, 24);
  d.fan(-34, 24, -12, 58, 10);
  d.vent(-14, 46, 11.5);
  d.vent(7, 81, 12);
  // The ceiling fan, turned round to pull the air up.
  d.plan.air.push({ kind: 'vent', x: 21, y: 0, z: 91, yaw: 0, radius: 13, reach: 27, speed: 10, ceiling: true });
  d.cord(51, 104);
  d.vent(46, 94, 11, 8, 20);
  d.fan(30, 113, 62, 97, 10);
  // On the inside of the bend.
  d.shredder(33, 68);
  d.tape(-19, 33);
  d.cup(-20, 8, 110);
  d.plan.drawers = [96];
  d.plan.putter = at(-9.5, 61);
  d.mischief(at(-26, 45), at(16, 70), at(10, 86), [18, 60]);
  return d.plan;
}
/** The top of the fish tank, just over the water. */
export const TANK_HIGH = 14;

// --- The server room: rows of blinking machines, strong hot air, and a cable duct straight through the wall ---

function serverRoom(): Plan {
  const d = new Drawing('server', { x: 0, z: 0, turn: 0 }, { x: 0, z: 158, turn: 0 }, [box(-54, 54, 0, 30, 0, 68), box(-54, 54, 0, 30, 92, 158)],
    [at(0, 0), at(8, 20), at(34, 48), at(38, 68), at(38, 94), at(30, 112), at(6, 134), at(0, 158)]);
  d.plan.rooms.push({ name: 'door', ...box(24, 52, 0, 25, 65, 95) });
  const rack = (x0: number, x1: number, z: number) => d.solid('rack', (x0 + x1) / 2, z, x1 - x0, 5, 13);
  for (const z of [18, 34, 50]) rack(-50, -18, z);
  rack(27, 50, 9);
  rack(31, 50, 23);
  for (const z of [104, 120, 138]) rack(-50, -20, z);
  rack(30, 50, 126);
  rack(22, 50, 143);
  d.solid('cabinet', -46, 63, 8, 6, 8);
  d.solid('cabinet', 47, 153, 8, 6, 8);
  d.solid('cabinet', -46, 153, 8, 6, 8);
  d.lamp(-46, 11, 63, 1);
  d.lamp(47, 11, 153, 1);
  d.lamp(-46, 11, 153, 1);
  d.checkpoint(at(2, 6), at(-14, 6));
  d.checkpoint(at(38, 94), at(17, 97));
  d.hot(10, 24, 0, 24, 14, 8);
  // This one's for the duct.
  d.hot(-4, 42, 0, 26, 17.5, 9);
  d.hot(35, 55, 0, 24, 14, 8);
  d.fan(48, 40, 38, 76);
  d.hot(37, 99, 0, 24, 14, 8);
  d.hot(14, 127, 0, 24, 14, 8);
  d.hot(1, 151, 0, 20, 12, 8);
  d.fan(47, 110, 12, 135, 10, 48, 17);
  d.cord(31, 80, true);
  d.duct([at(-4, 65), at(-4, 95)], [box(-11.5, 3.5, 14, 24, 65, 95)], [at(-4, 42), at(-4, 70), at(-4, 98), at(0, 128)], 22);
  d.tape(17, 17);
  d.plan.drawers = [40, 120];
  d.mischief(at(24, 131.5), at(4, 117), at(15, 129), [115, 165]);
  return d.plan;
}

export const MAIL = mail();
export const PLANS: Record<AreaName, Plan> = { cubicles: cubicles(), break: breakRoom(), copy: copyRoom(), boss: bossOffice(), server: serverRoom() };
