/**
 * The office: the rooms, everything solid in them, the moving air, the way through and the checkpoints. The server and the
 * browser both read it, and the scenery is built from it, so what you see is what you hit.
 *
 * The way through is a big U: from the mail room (z 0) up through the west cubicles, along the break room and the copy room (toward
 * +x) and back down the east cubicles to the open window. Two air ducts cut the corners.
 */

export interface Box { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Box => ({ x0, x1, y0, y1, z0, z1 });

export type RoomName = 'mail' | 'west' | 'break' | 'copy' | 'east' | 'door' | 'duct' | 'outside';
export interface Room extends Box { name: RoomName }
const room = (name: RoomName, b: Box): Room => ({ name, ...b });

// The first duct: in from the west cubicles, round a corner and out over the break room.
const FIRST_DUCT = [room('duct', box(55, 125, 14, 24, 295, 305)), room('duct', box(115, 125, 14, 24, 295, 353))];
// The second: from the copy room, round a corner, into the east cubicles.
const SECOND_DUCT = [room('duct', box(225, 235, 14, 24, 285, 353)), room('duct', box(225, 243, 14, 24, 285, 295))];

/**
 * Where there's air to fly in. You're always inside at least one of these, and where two overlap you can go from one to the
 * other, so doors and ducts reach a little way into the rooms they join.
 */
export const ROOMS: readonly Room[] = [
  room('mail', box(-34, 34, 0, 28, 0, 160)),
  room('door', box(-11, 11, 0, 20, 157, 183)),
  room('west', box(-58, 58, 0, 30, 180, 430)),
  room('door', box(55, 85, 0, 20, 388, 416)),
  room('break', box(82, 200, 0, 30, 350, 450)),
  room('door', box(197, 215, 0, 20, 381, 409)),
  room('copy', box(212, 330, 0, 30, 350, 450)),
  room('door', box(286, 314, 0, 20, 327, 353)),
  room('east', box(240, 360, 0, 32, 50, 330)),
  // The open window, and the night outside it.
  room('door', box(280, 320, 0, 28, 42, 53)),
  room('outside', box(150, 450, -60, 120, -400, 45)),
  ...FIRST_DUCT,
  ...SECOND_DUCT,
];

/** Past here you're out of the window. */
export const WINDOW_Z = 46;
/** The mail room's as far back as the window is, but it's over on the other side of the building. */
export const isOut = (p: { x: number; z: number }) => p.x > 240 && p.z < WINDOW_Z;

// --- The way through ---

export interface Spot { x: number; z: number }
const at = (x: number, z: number): Spot => ({ x, z });

/** Down the middle of the good way through, clear along the floor for a rolling ball. */
export const ROUTE: readonly Spot[] = [
  at(0, 10), at(-9, 55), at(9, 105), at(0, 145), at(0, 190),
  at(13, 240), at(-13, 295), at(0, 345), at(10, 385), at(34, 402), at(72, 402),
  at(105, 402), at(145, 411), at(192, 389), at(240, 409), at(280, 402), at(300, 380), at(300, 338),
  at(300, 315), at(287, 262), at(313, 200), at(287, 138), at(300, 92), at(300, 30),
];

const steps: number[] = [0];
for (let i = 1; i < ROUTE.length; i++) steps.push(steps[i - 1]! + Math.hypot(ROUTE[i]!.x - ROUTE[i - 1]!.x, ROUTE[i]!.z - ROUTE[i - 1]!.z));

/** The nearest place on a line, as a share of the way along it, and how far off it is. */
function nearest(p: Spot, a: Spot, b: Spot): { t: number; off: number } {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
  return { t, off: Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z) };
}

function alongMain(p: Spot): { along: number; off: number } {
  let best = { along: 0, off: Infinity };
  for (let i = 1; i < ROUTE.length; i++) {
    const { t, off } = nearest(p, ROUTE[i - 1]!, ROUTE[i]!);
    if (off < best.off) best = { along: steps[i - 1]! + (steps[i]! - steps[i - 1]!) * t, off };
  }
  return best;
}

export const inside = (b: Box, x: number, y: number, z: number, room = 0) =>
  x > b.x0 + room && x < b.x1 - room && y > b.y0 + room && y < b.y1 - room && z > b.z0 + room && z < b.z1 - room;

/** The ducts, each as a line through its middle. Going through one counts as going the same share of the way it skips. */
const ductLine = (line: Spot[], rooms: Room[]) => {
  const long = [0];
  for (let i = 1; i < line.length; i++) long.push(long[i - 1]! + Math.hypot(line[i]!.x - line[i - 1]!.x, line[i]!.z - line[i - 1]!.z));
  return { line, rooms, long, from: alongMain(line[0]!).along, to: alongMain(line.at(-1)!).along };
};
export const DUCTS = [
  ductLine([at(55, 300), at(120, 300), at(120, 353)], FIRST_DUCT),
  ductLine([at(230, 353), at(230, 290), at(243, 290)], SECOND_DUCT),
];

/** How far along the way through somewhere is, in units. */
export function progressAt(x: number, y: number, z: number): number {
  for (const { line, rooms, long, from, to } of DUCTS) {
    if (!rooms.some((r) => inside(r, x, y, z)) || ROOMS.some((r) => r.name !== 'duct' && inside(r, x, y, z))) continue;
    let best = { long: 0, off: Infinity };
    for (let i = 1; i < line.length; i++) {
      const { t, off } = nearest({ x, z }, line[i - 1]!, line[i]!);
      if (off < best.off) best = { long: long[i - 1]! + (long[i]! - long[i - 1]!) * t, off };
    }
    return from + ((to - from) * best.long) / long.at(-1)!;
  }
  return alongMain({ x, z }).along;
}

/** The place this far along, and the way it's heading there. */
export function routeAt(along: number): Spot & { yaw: number } {
  let i = 1;
  while (i < ROUTE.length - 1 && steps[i]! < along) i++;
  const [a, b] = [ROUTE[i - 1]!, ROUTE[i]!];
  const t = (along - steps[i - 1]!) / (steps[i]! - steps[i - 1]!);
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: Math.atan2(b.x - a.x, b.z - a.z) };
}

/** How far it is to the window. */
export const FINISH = alongMain({ x: 300, z: WINDOW_Z }).along;

// --- Checkpoints, each with a printer beside it ---

export interface Checkpoint {
  /** How far along it is. */
  along: number;
  /** Where its printer is, and which way it throws you. */
  x: number;
  y: number;
  z: number;
  yaw: number;
}

const checkpoint = (gate: Spot, printer: Spot, y = 13, on = 34): Checkpoint => {
  const { along } = alongMain(gate);
  // It throws you at the way through this much further on, so you aren't flung at the outside of a bend.
  const to = routeAt(along + on);
  return { along, x: printer.x, y, z: printer.z, yaw: Math.atan2(to.x - printer.x, to.z - printer.z) };
};
/** The first is the start. */
export const CHECKPOINTS: readonly Checkpoint[] = [
  checkpoint(at(0, 10), at(-16, 8)),
  checkpoint(at(0, 88), at(27, 84)),
  checkpoint(at(0, 186), at(-17, 187)),
  checkpoint(at(0, 292), at(-34, 290), 14),
  checkpoint(at(3, 356), at(-15, 356)),
  checkpoint(at(96, 402), at(97, 421)),
  checkpoint(at(222, 401), at(224, 426), 14),
  checkpoint(at(300, 372), at(322, 380)),
  checkpoint(at(295, 288), at(322, 296), 14, 56),
  checkpoint(at(300, 170), at(328, 176), 14, 75),
];

// --- Everything solid ---

export type SolidKind = 'desk' | 'wall' | 'shelf' | 'table' | 'copier' | 'parcel' | 'cabinet' | 'printer' | 'shredder' | 'cart' | 'pillar' | 'monitor' | 'fan'
  | 'counter' | 'coffee' | 'fridge' | 'vending' | 'microwave' | 'toaster' | 'cooler' | 'tape';
export interface Solid extends Box { kind: SolidKind; tint: number }
export const SOLIDS: Solid[] = [];
const solid = (kind: SolidKind, x: number, z: number, wide: number, deep: number, y1: number, y0 = 0, tint = SOLIDS.length) => {
  SOLIDS.push({ kind, ...box(x - wide / 2, x + wide / 2, y0, y1, z - deep / 2, z + deep / 2), tint });
};

/** Desk lamps: where the light is, and how bright. */
export interface Lamp { x: number; y: number; z: number; size: number }
export const LAMPS: Lamp[] = [];

export const PARTITION_HIGH = 9;
export const DESK_HIGH = 5;

/** One cubicle: three partitions, a desk against the back, and its open side facing the way through (`face` is a direction). */
function cubicle(x: number, z: number, wide: number, deep: number, face: 'x+' | 'x-' | 'z+' | 'z-', lamp: boolean): void {
  const thick = 0.7;
  const alongX = face[0] === 'x';
  const way = face[1] === '+' ? 1 : -1;
  if (alongX) {
    solid('wall', x - way * (wide / 2), z, thick, deep, PARTITION_HIGH);
    for (const side of [-1, 1]) solid('wall', x, z + side * (deep / 2), wide, thick, PARTITION_HIGH);
    solid('desk', x - way * (wide / 2 - 3.2), z, 5, deep - 3, DESK_HIGH);
    solid('monitor', x - way * (wide / 2 - 2.2), z - 1, 1, 5, DESK_HIGH + 3.6, DESK_HIGH);
    if (lamp) LAMPS.push({ x: x - way * (wide / 2 - 3.4), y: DESK_HIGH + 3, z: z + (deep / 2 - 3.6), size: 1 });
  } else {
    solid('wall', x, z - way * (deep / 2), wide, thick, PARTITION_HIGH);
    for (const side of [-1, 1]) solid('wall', x + side * (wide / 2), z, thick, deep, PARTITION_HIGH);
    solid('desk', x, z - way * (deep / 2 - 3.2), wide - 3, 5, DESK_HIGH);
    solid('monitor', x - 1, z - way * (deep / 2 - 2.2), 5, 1, DESK_HIGH + 3.6, DESK_HIGH);
    if (lamp) LAMPS.push({ x: x + (wide / 2 - 3.6), y: DESK_HIGH + 3, z: z - way * (deep / 2 - 3.4), size: 1 });
  }
}

// The mail room: pigeonholes along the walls, sorting tables to weave between, and piles of parcels.
solid('cart', 0, 9, 22, 6, 7.2);
for (const side of [-1, 1]) for (const z of [34, 62, 118]) solid('shelf', side * 31.5, z, 5, 24, 15);
solid('table', 15, 52, 16, 9, 6);
solid('table', -15, 104, 16, 9, 6);
solid('parcel', -24, 78, 9, 9, 8);
solid('parcel', -22, 87, 6, 6, 5);
solid('parcel', 25, 142, 11, 10, 10);
solid('parcel', 16, 146, 6, 6, 5);
solid('parcel', -24, 144, 10, 10, 7);
LAMPS.push({ x: 19, y: 9.5, z: 52, size: 1.2 }, { x: -19, y: 9.5, z: 104, size: 1.2 }, { x: 29, y: 17.5, z: 118, size: 1 }, { x: -29, y: 17.5, z: 34, size: 1 });

// The west cubicles. The way through winds between two islands.
for (const z of [205, 227, 249, 271]) cubicle(-44, z, 20, 20, 'x+', z % 4 < 2);
for (const z of [325, 347, 369, 391]) cubicle(-44, z, 20, 20, 'x+', z % 4 > 1);
for (const z of [205, 227, 249]) cubicle(44, z, 20, 20, 'x-', z !== 227);
for (const z of [332, 354]) cubicle(44, z, 20, 20, 'x-', z === 332);
solid('table', -13, 240, 14, 12, 6);
solid('cabinet', -13, 252, 12, 5, 11);
solid('table', 15, 282, 13, 9, 6);
solid('pillar', -20, 345, 6, 6, 30);
solid('pillar', 22, 320, 6, 6, 30);
LAMPS.push({ x: -17, y: 9.5, z: 238, size: 1.2 }, { x: 19, y: 9.5, z: 282, size: 1.2 });

// The break room: a kitchen along one side, tables to weave round, and something hot on two of the counters.
solid('counter', 152, 353.7, 46, 7, 5.5);
solid('coffee', 138, 353.4, 9, 5, 13, 5.5);
solid('fridge', 184, 354.5, 9, 8, 15);
for (const x of [90, 100]) solid('vending', x, 354.5, 9, 8, 14);
solid('counter', 170, 376, 14, 8, 5.5);
solid('microwave', 170, 376, 8, 5.4, 9.5, 5.5);
solid('counter', 150, 425, 13, 8, 5.5);
solid('toaster', 150, 425, 6.4, 5, 9.3, 5.5);
solid('table', 145, 392, 15, 10, 6);
solid('table', 106, 432, 14, 10, 6);
solid('table', 180, 432, 14, 10, 6);
solid('cooler', 194, 445, 5, 5, 11);
LAMPS.push({ x: 140, y: 9.5, z: 390, size: 1.2 }, { x: 110, y: 9.5, z: 434, size: 1.2 }, { x: 184, y: 9.5, z: 430, size: 1.2 }, { x: 162, y: 9, z: 353, size: 1 });

// The copy room: a row of copiers down one side (see the moving air), a shredder, and paper everywhere.
solid('shelf', 326.5, 363, 5, 22, 15);
solid('table', 256, 357, 20, 9, 6);
solid('parcel', 218, 442, 9, 9, 8);
solid('parcel', 304, 442, 11, 9, 9);
solid('parcel', 314, 444, 7, 7, 5);
solid('parcel', 283, 357, 9, 8, 6);
LAMPS.push({ x: 262, y: 9.5, z: 357, size: 1.2 }, { x: 249, y: 9, z: 442, size: 1.1 }, { x: 271, y: 9, z: 442, size: 1.1 }, { x: 326, y: 17.5, z: 356, size: 1 });

// The east cubicles, and an open end by the window.
for (const z of [256, 234, 212, 190]) cubicle(254, z, 20, 20, 'x+', z % 4 === 0);
for (const z of [262, 240, 218, 196, 152]) cubicle(346, z, 20, 20, 'x-', z % 4 !== 0);
solid('table', 313, 258, 14, 11, 6);
solid('cabinet', 285, 200, 12, 5, 11);
solid('table', 314, 138, 14, 11, 6);
solid('pillar', 266, 160, 6, 6, 32);
solid('pillar', 334, 118, 6, 6, 32);
solid('table', 262, 96, 14, 10, 6);
solid('table', 338, 84, 14, 10, 6);
LAMPS.push({ x: 317, y: 9.5, z: 258, size: 1.2 }, { x: 318, y: 9.5, z: 138, size: 1.2 }, { x: 258, y: 9.5, z: 96, size: 1 }, { x: 342, y: 9.5, z: 84, size: 1 });

/** Each printer sits on a filing cabinet. */
CHECKPOINTS.forEach((c) => {
  solid('cabinet', c.x, c.z, 6, 6, c.y - 4.6);
  solid('printer', c.x, c.z, 7, 7, c.y - 1.4, c.y - 4.6);
});

// --- Shredders: get near the top of one and it's got you ---

export const SHREDDERS: readonly (Spot & { high: number; half: number })[] = [
  // Right under the way into the first duct, for whoever doesn't quite make it.
  { x: 49, z: 300, high: 8, half: 5 },
  // In the copy room, for whoever cuts the corner.
  { x: 268, z: 374, high: 8, half: 5 },
  // And in the open, on the inside of the last bend.
  { x: 270, z: 128, high: 8, half: 5 },
];
/** You're shredded this close above the top. */
export const SHRED_HIGH = 1.8;
for (const s of SHREDDERS) solid('shredder', s.x, s.z, s.half * 2, s.half * 2, s.high);

// --- Moving air ---

/** `x` and `z` are the middle of rising or sinking air, or where a beam starts. */
export interface Air {
  /** `hot` is above a copier or something in the kitchen: it lifts you like a vent, and dries you too. */
  kind: 'vent' | 'hot' | 'fan' | 'duct' | 'shredder';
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
  /** Which of SWITCHES works it, for some fans, and whether it's one that's usually off. */
  cord?: number;
  off?: boolean;
}
export const AIR: Air[] = [];
const vent = (x: number, z: number, speed = 12.5, radius = 8, reach = 24) => AIR.push({ kind: 'vent', x, y: 0, z, yaw: 0, radius, reach, speed });
const hot = (x: number, z: number, y: number, reach = 24, radius = 7.5) => AIR.push({ kind: 'hot', x, y, z, yaw: 0, radius, reach: reach - y, speed: 12 });
const copier = (x: number, z: number, reach = 24) => {
  solid('copier', x, z, 8, 6, 5.6);
  hot(x, z, 5, reach);
};
/** How big a fan is, and how far the middle of it is behind where its air starts. */
export const FAN = { radius: 4, back: 1.6 };
const fan = (x: number, z: number, toX: number, toZ: number, y = 9, reach = 46, speed = 12) => {
  const yaw = Math.atan2(toX - x, toZ - z);
  AIR.push({ kind: 'fan', x, y, z, yaw, radius: 7.5, reach, speed });
  solid('fan', x - Math.sin(yaw) * FAN.back, z - Math.cos(yaw) * FAN.back, 5, 5, y + FAN.radius);
};

/** A cord hanging from the ceiling. Fly through it and its fan goes on, or off, for a bit, and then back. */
export interface Switch extends Spot { fan: Air }
export const SWITCHES: Switch[] = [];
/** Hangs one for the fan that was just put up. */
const cord = (x: number, z: number, off = false) => {
  const air = AIR.at(-1)!;
  Object.assign(air, { cord: SWITCHES.length, off });
  SWITCHES.push({ x, z, fan: air });
};
/** Which switches have been flown through, a bit each, from the seconds each has left. */
export const flipsOf = (flips: readonly number[]) => flips.reduce((all, left, i) => (left > 0 ? all | (1 << i) : all), 0);
/** Whether it's blowing, given which switches have been flown through (a bit each). */
export const isOn = (a: Air, flips: number) => a.cord === undefined || !!a.off === ((flips >> a.cord) & 1) > 0;

vent(-8, 50);
copier(8, 80);
vent(8, 112);
fan(-10, 128, 0, 160);
vent(0, 170, 10, 7, 17);
vent(9, 212);
fan(20, 222, 6, 264, 11);
cord(5, 274);
vent(-5, 264);
// This one's on the way to the first duct, and throws you high enough for it.
vent(26, 298, 17, 9, 26);
vent(-8, 314);
copier(10, 354);
fan(-6, 372, 24, 404, 9, 40);
vent(8, 378, 10, 7, 18);
vent(38, 402, 11, 8, 20);
vent(71, 402, 9, 8, 17);
fan(90, 389, 130, 407);
cord(137, 417);
vent(112, 402);
vent(150, 413);
vent(181, 395, 11, 8, 20);
hot(170, 376, 9, 26);
hot(150, 425, 9, 26);
fan(188, 380, 226, 408, 10);
// And this one's for the second.
vent(230, 374, 17, 9, 26);
vent(222, 406);
fan(219, 377, 262, 406, 10, 50, 17);
cord(206, 403, true);
copier(250, 396);
vent(260, 407);
// The row that throws its paper about: see sheets.ts.
for (const x of [238, 260, 282]) copier(x, 436);
fan(278, 412, 304, 376, 9, 38);
vent(297, 387, 11, 7, 20);
vent(300, 356, 11, 8, 20);
fan(309, 322, 288, 268, 10, 52, 17);
cord(291, 343, true);
vent(299, 312);
vent(287, 270);
fan(278, 250, 306, 212, 10);
cord(303, 202);
vent(310, 216);
vent(306, 193, 11, 7, 20);
copier(293, 176);
vent(288, 150);
fan(280, 134, 298, 96, 10);
vent(299, 104);
fan(288, 92, 302, 48, 9, 50, 14);
fan(318, 84, 304, 46, 10, 44, 18);
cord(307, 112, true);
// Ducts blow you through, round the corner and out.
const duct = (x: number, z: number, toX: number, toZ: number) => AIR.push({ kind: 'duct', x, y: 19, z, yaw: Math.atan2(toX - x, toZ - z), radius: 5, reach: Math.hypot(toX - x, toZ - z), speed: 21 });
duct(44, 300, 116, 300);
duct(120, 295, 120, 366);
duct(230, 364, 230, 294);
duct(225, 290, 254, 290);
for (const s of SHREDDERS) AIR.push({ kind: 'shredder', x: s.x, y: s.high, z: s.z, yaw: 0, radius: 8, reach: 7, speed: 7 });

/** Where everyone is before they're thrown: in a row on the mail cart. */
export const cartSpot = (slot: number, of: number) => ({ x: (slot - (of - 1) / 2) * 2.8, y: 8.2, z: 11, yaw: 0 });

// --- Tape, coffee and supplies ---

/** Tape dispensers, each on its own stand beside the way. */
export const TAPES: readonly Spot[] = [at(-9, 200), at(-1, 292), at(160, 392), at(267, 395), at(303, 246), at(284, 108)];
for (const t of TAPES) solid('tape', t.x, t.z, 4, 3, 7);

/** Big mugs of coffee somebody left, standing on tables: `y` is the table top. Not solid: you go through the coffee. */
export const CUP = { radius: 1.3, high: 2.6 };
export const CUPS: readonly (Spot & { y: number })[] = [
  { x: -8, y: 6, z: 242 }, { x: 10.5, y: 6, z: 281 }, { x: 150.5, y: 6, z: 394 }, { x: 103, y: 6, z: 431 }, { x: 177, y: 6, z: 433 }, { x: 155, y: 5.5, z: 354 },
  { x: 250, y: 6, z: 358 }, { x: 308, y: 6, z: 260 }, { x: 309, y: 6, z: 136 },
];
/** Where the break room's coffee pipe leaks, all the way down to a puddle. */
export const DRIPS: readonly Spot[] = [at(127, 397), at(163, 411), at(186, 401)];

/** Desk drawers full of supplies, floating in pairs across the way: how far along, and how far to the right. */
export const DRAWERS: readonly Spot[] = ([[128, 5], [128, -5], [230, 5], [230, -5], [322, 6], [322, -6], [494, 5], [494, -5], [612, 5], [612, -5], [748, 5], [748, -5], [856, 5], [856, -5], [950, 5], [950, -5]] as const).map(([along, right]) => {
  const { x, z, yaw } = routeAt(along);
  return at(x - Math.cos(yaw) * right, z + Math.sin(yaw) * right);
});
