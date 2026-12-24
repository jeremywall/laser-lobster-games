import * as THREE from 'three';
import { Baker } from './bake.ts';
import type { Patch, Vec } from './bake.ts';
import { AREA_LOOKS, BAY, CORRIDOR, FAN, inside } from './office.ts';
import type { Lamp, Office, Plan, Room, Section, Solid } from './office.ts';
import { ahead, HERE, Place } from './place.ts';
import type { Frame } from './place.ts';
import { createSign, dice, picture } from './shapes.ts';

/** The office at night, built from the same lists the rules use. It doesn't change during a race, so it's lit once and drawn in
 * a few big pieces. Each area's drawn on its own plan, and then put wherever it is this time. */

export const DARK = 0x0a1230;
const PAPER = 0xfaf6ea;
const BRIGHTS = [0xe5484d, 0x3f7fd6, 0xf2b632, 0x35a06f, 0xb05bd6, 0xff8a3d, 0x27b5b5, 0xff6fa3];
const pick = <T>(list: readonly T[], n: number) => list[((Math.floor(n) % list.length) + list.length) % list.length]!;

/** The big windows down the outside walls, on each area's plan. `out` is which side of the wall is outside. */
interface Glass { x: number; z: number; alongX: boolean; out: -1 | 1; wide: number }
const GLASS: Partial<Record<Plan['name'], Glass[]>> = {
  cubicles: Array.from({ length: 10 }, (_, i) => ({ x: -58, z: 200 + i * 22, alongX: false, out: -1, wide: 15 })),
  break: [94, 116, 138, 160, 182].map((x) => ({ x, z: 450, alongX: true, out: 1, wide: 15 })),
  copy: [224, 246, 268, 290, 312].map((x) => ({ x, z: 450, alongX: true, out: 1, wide: 15 })),
  boss: [-29, -8, 13].map((x) => ({ x, z: 124, alongX: true, out: 1, wide: 15 })),
};
const GLASS_LOW = 11;
const GLASS_HIGH = 27;

/** Where the moon comes through them and lands on the floor. */
function patchesIn(office: Office): Patch[] {
  const patch = (place: Place, x0: number, x1: number, z0: number, z1: number): Patch => {
    const b = place.box({ x0, x1, y0: 0, y1: 0, z0, z1 });
    return [b.x0, b.x1, b.z0, b.z1];
  };
  const patches = office.sections.flatMap(({ plan, place }) => (GLASS[plan.name] ?? []).map(({ x, z, alongX, out, wide }) => {
    const h = wide / 2 - 0.5;
    return alongX ? patch(place, x - h, x + h, z - out * 24 - 6, z - out * 24 + 6) : patch(place, x - out * 24 - 6, x - out * 24 + 6, z - h, z + h);
  }));
  // And a big one from the open window.
  patches.push(patch(new Place({ x: 0, z: 0, turn: 0 }, office.window), -17, 17, -12, 15));
  return patches;
}

const COLORS: Record<Room['name'], { floor: number; wall: number; roof: number; mottle: number; /** Laid in two colors, like a kitchen. */ other?: number }> = {
  mail: { floor: 0x8b7a6b, wall: 0xb9a98c, roof: 0x5a5f73, mottle: 0.1 },
  cubicles: { floor: 0x4e6a8f, wall: 0xa9b2c6, roof: 0x5a5f73, mottle: 0.16 },
  break: { floor: 0xa9a08c, wall: 0xd0b48e, roof: 0x5a5f73, mottle: 0, other: 0x5b6f78 },
  copy: { floor: 0x5d7f72, wall: 0xaebdb4, roof: 0x5a5f73, mottle: 0.16 },
  boss: { floor: 0x7d3f48, wall: 0xb08a62, roof: 0x5a4a4a, mottle: 0.08 },
  server: { floor: 0x46557a, wall: 0x8f9fbd, roof: 0x4a5068, mottle: 0.2 },
  door: { floor: 0x757a88, wall: 0xc4c8d4, roof: 0x5a5f73, mottle: 0 },
  bay: { floor: 0x7a6f8c, wall: 0xc4c8d4, roof: 0x5a5f73, mottle: 0.1 },
  duct: { floor: 0x9aa6b8, wall: 0xaab6c6, roof: 0x9aa6b8, mottle: 0.12 },
  outside: { floor: 0, wall: 0, roof: 0, mottle: 0 },
};

/** The inside of a room, with a hole wherever another room opens into it. */
function shell(s: Baker, room: Room, { rooms: ROOMS }: Office): void {
  const { x0, x1, y0, y1, z0, z1 } = room;
  const look = COLORS[room.name];
  const cuts = (from: number, to: number, key: 'x' | 'y' | 'z', step: number) => {
    const at = new Set([from, to]);
    for (const other of ROOMS) if (other !== room) for (const edge of [other[`${key}0`], other[`${key}1`]]) if (edge > from && edge < to) at.add(edge);
    const list = [...at].sort((a, b) => a - b);
    // No bigger than this, so there's somewhere for the light to land.
    return list.slice(1).flatMap((end, i) => {
      const start = list[i]!;
      const many = Math.ceil((end - start) / step);
      return Array.from({ length: many }, (_, n) => [start + ((end - start) * n) / many, start + ((end - start) * (n + 1)) / many] as const);
    });
  };
  const open = (x: number, y: number, z: number) => ROOMS.some((other) => other !== room && inside(other, x, y, z));
  const cell = room.name === 'duct' ? 5 : 8;
  const [xs, ys, zs] = [cuts(x0, x1, 'x', cell), cuts(y0, y1, 'y', cell), cuts(z0, z1, 'z', cell)];
  const how = { cell: 20, mottle: 0 };
  // The floor's laid in squares of carpet.
  const tile = room.name === 'duct' || room.name === 'door' || room.name === 'bay' ? 5 : 4;
  for (const [a, b] of cuts(x0, x1, 'x', tile)) {
    for (const [c, d] of cuts(z0, z1, 'z', tile)) {
      const [x, z] = [(a + b) / 2, (c + d) / 2];
      if (open(x, y0 - 0.1, z)) continue;
      // Where a doorway overlaps a room, just one of them has the floor.
      if ((room.name === 'door' || room.name === 'bay') && ROOMS.some((o) => o.name !== 'door' && o.name !== 'bay' && o.name !== 'duct' && o.name !== 'outside' && inside(o, x, 1, z))) continue;
      const shade = 1 + look.mottle * (((Math.floor(x / 4) * 7 + Math.floor(z / 4) * 13) % 5) / 2.5 - 0.8);
      const color = look.other !== undefined && (Math.floor(x / 4) + Math.floor(z / 4)) % 2 ? look.other : look.floor;
      s.panel(new THREE.Color(color).multiplyScalar(shade), [a, y0, d], [b - a, 0, 0], [0, 0, c - d], how);
    }
  }
  for (const [a, b] of xs) {
    for (const [c, d] of zs) if (!open((a + b) / 2, y1 + 0.1, (c + d) / 2)) s.panel(look.roof, [a, y1, c], [b - a, 0, 0], [0, 0, d - c], how);
    for (const [c, d] of ys) {
      if (!open((a + b) / 2, (c + d) / 2, z1 + 0.1)) s.panel(look.wall, [b, c, z1], [a - b, 0, 0], [0, d - c, 0], how);
      if (!open((a + b) / 2, (c + d) / 2, z0 - 0.1)) s.panel(look.wall, [a, c, z0], [b - a, 0, 0], [0, d - c, 0], how);
    }
  }
  for (const [a, b] of zs) {
    for (const [c, d] of ys) {
      if (!open(x1 + 0.1, (c + d) / 2, (a + b) / 2)) s.panel(look.wall, [x1, c, a], [0, 0, b - a], [0, d - c, 0], how);
      if (!open(x0 - 0.1, (c + d) / 2, (a + b) / 2)) s.panel(look.wall, [x0, c, b], [0, 0, a - b], [0, d - c, 0], how);
    }
  }
}

/** Everything standing about, each kind its own way, filling just the box the rules say it does. */
function thing(s: Baker, o: Solid, random: () => number): void {
  const [x, y, z] = [(o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2, (o.z0 + o.z1) / 2];
  const [w, h, d] = [o.x1 - o.x0, o.y1 - o.y0, o.z1 - o.z0];
  const alongX = w > d;
  const mug = (mx: number, my: number, mz: number) => s.box(pick(BRIGHTS, random() * 9), [mx, my + 0.5, mz], [0.8, 1, 0.8]);
  const paper = (mx: number, my: number, mz: number) => s.box(pick([PAPER, PAPER, 0xfff2a8, 0xcfe6ff], random() * 4), [mx, my + 0.06, mz], [1.7, 0.1, 2.2], { yaw: random() * 3 });
  switch (o.kind) {
    case 'wall': {
      s.box(pick([0x6d86ad, 0x5f8f8a, 0x8a7aa8], Math.floor(o.z0 / 80) + Math.floor(o.x0 / 90)), [x, y - 0.3, z], [w, h - 0.6, d], { cell: 5 }).box(0xd6dbe6, [x, o.y1 - 0.25, z], [w + 0.14, 0.5, d + 0.14], { cell: 6 });
      // Notes and pictures pinned up, both sides.
      for (let i = 0; i < 3; i++) {
        const side = random() < 0.5 ? -1 : 1;
        const [along, up] = [(random() - 0.5) * (Math.max(w, d) - 4), 5.8 + random() * 2];
        const color = pick([0xfff07a, 0xff9ec4, 0x9be7ff, PAPER, 0xb9f59a], random() * 5);
        if (alongX) s.box(color, [x + along, up, z + side * (d / 2 + 0.04)], [1.3, 1.3, 0.05]);
        else s.box(color, [x + side * (w / 2 + 0.04), up, z + along], [0.05, 1.3, 1.3]);
      }
      break;
    }
    case 'desk': {
      s.box(0xc99a63, [x, o.y1 - 0.2, z], [w, 0.4, d], { hung: true, cell: 4 });
      const long = Math.max(w, d);
      for (const side of [-1, 1]) {
        const at = side * (long / 2 - 0.3);
        s.box(0x8e97a8, alongX ? [x + at, (h - 0.4) / 2, z] : [x, (h - 0.4) / 2, z + at], alongX ? [0.5, h - 0.4, d - 0.4] : [w - 0.4, h - 0.4, 0.5]);
      }
      const drawers = long / 2 - 2.2;
      s.box(0x9aa3b4, alongX ? [x - drawers, 2.2, z] : [x, 2.2, z - drawers], [3.4, 4.4, 3.4]);
      for (let i = 0; i < 4; i++) {
        const along = (random() - 0.5) * (long - 4);
        const over = (random() - 0.5) * 3;
        (i === 0 ? mug : paper)(alongX ? x + along : x + over, o.y1, alongX ? z + over : z + along);
      }
      break;
    }
    case 'monitor': {
      s.box(0x2a3042, [x, y + 0.4, z], [w * (alongX ? 1 : 0.5), h - 0.8, d * (alongX ? 0.5 : 1)]).box(0x2a3042, [x, o.y0 + 0.4, z], [1, 0.8, 1]);
      // Somebody's left a screen saver on, here and there.
      const on = random() < 0.4;
      const color = on ? pick([0x3fc1ff, 0x7dffb0, 0xff8ad0], random() * 3) : 0x161b2c;
      for (const side of [-1, 1]) {
        if (alongX) s.box(color, [x, y + 0.45, z + side * 0.27], [w - 0.6, h - 1.4, 0.04], { bright: on ? 0.8 : 0 });
        else s.box(color, [x + side * 0.27, y + 0.45, z], [0.04, h - 1.4, d - 0.6], { bright: on ? 0.8 : 0 });
      }
      break;
    }
    case 'shelf': {
      // Pigeonholes, with the odd letter sticking out. In the boss's office, it's books.
      const face = x < 0 ? 1 : -1;
      const front = x + face * (w / 2);
      s.box(0x8a6744, [x - face * 0.4, y, z], [w - 0.8, h, d]);
      for (let k = 0; k <= 5; k++) s.box(0xb98a5a, [x, 0.3 + (k * (h - 0.6)) / 5, z], [w, 0.4, d], { hung: true });
      for (let i = 0; i <= 6; i++) s.box(0xb98a5a, [x, y, o.z0 + 0.2 + (i * (d - 0.4)) / 6], [w, h, 0.4]);
      for (let i = 0; i < 6; i++) for (let k = 0; k < 5; k++) if (random() < 0.62) s.box(pick([PAPER, PAPER, 0xe9d2a0, 0xbfe0ff], random() * 4), [front - face * 0.5, 0.9 + (k * (h - 0.6)) / 5, o.z0 + 2.2 + (i * (d - 0.4)) / 6], [1.2, 0.5 + random() * 0.8, 2.4]);
      break;
    }
    case 'table': {
      s.box(0xb7bfcc, [x, o.y1 - 0.25, z], [w, 0.5, d], { hung: true, cell: 3 });
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) s.box(0x6d7687, [x + dx * (w / 2 - 0.6), (h - 0.5) / 2, z + dz * (d / 2 - 0.6)], [0.6, h - 0.5, 0.6]);
      s.box(0x7d8798, [x, 1.4, z], [w - 1.4, 0.3, d - 1.4], { hung: true });
      for (let i = 0; i < 9; i++) paper(x + (random() - 0.5) * (w - 3), o.y1, z + (random() - 0.5) * (d - 3));
      mug(x - w / 2 + 1.4, o.y1, z + d / 2 - 1.4);
      break;
    }
    case 'copier': {
      s.box(0xd8dce4, [x, 2.2, z], [w, 4.4, d]).box(0x4a5266, [x, 4.7, z], [w, 0.6, d]).box(0xe8ecf4, [x + 0.4, h - 0.3, z], [w - 0.8, 0.6, d]);
      s.box(0xff9b4a, [x, h + 0.02, z], [w - 2, 0.05, d - 1.6], { bright: 1.1 }).box(0x7dffb0, [x - w / 2 + 1, 4.9, z + d / 2 + 0.04], [1.2, 0.5, 0.06], { bright: 1 });
      for (const k of [0.9, 2.2, 3.5]) s.box(0xaab2c0, [x, k, z + d / 2 + 0.05], [w - 1, 1, 0.1]);
      s.box(PAPER, [x + w / 2 + 0.02, 3.6, z], [0.5, 0.3, 3]);
      break;
    }
    case 'parcel': {
      s.box(pick([0xc89a62, 0xb98850, 0xd4a96f], o.tint), [x, y, z], [w, h, d], { cell: 5 });
      s.box(0xf0dfb4, [x, h + 0.02, z], [1.4, 0.06, d + 0.08]).box(0xf0dfb4, [x, h - 1.2, z], [1.4, 2.4, d + 0.1]).box(PAPER, [x - w / 4, y, z + d / 2 + 0.04], [2.6, 1.8, 0.05]).box(PAPER, [x - w / 4, y, z - d / 2 - 0.04], [2.6, 1.8, 0.05]);
      break;
    }
    case 'cabinet': {
      s.box(0x7c8aa3, [x, y, z], [w, h, d], { cell: 5 });
      const many = Math.max(2, Math.round(h / 3));
      for (let i = 0; i < many; i++) {
        const at = ((i + 0.5) * h) / many;
        for (const side of [-1, 1]) {
          s.box(0x93a1b9, [x, at, z + side * (d / 2 + 0.03)], [w - 0.6, h / many - 0.4, 0.1]).box(0xe2e7ef, [x, at + 0.4, z + side * (d / 2 + 0.12)], [1.6, 0.3, 0.16]);
          s.box(0x93a1b9, [x + side * (w / 2 + 0.03), at, z], [0.1, h / many - 0.4, d - 0.6]);
        }
      }
      break;
    }
    case 'printer': {
      s.box(0xe6e9f0, [x, o.y0 + 1.4, z], [w, 2.8, d]).box(0x39415a, [x, o.y0 + 2.9, z], [w - 0.8, 0.25, d - 0.8]).box(0xf6f7fb, [x, o.y1 - 0.1, z], [w - 2, 0.3, d - 2]);
      for (const side of [-1, 1]) s.box(0x39415a, [x + side * (w / 2 + 0.03), o.y0 + 1.6, z], [0.08, 0.7, d - 2]).box(0x39415a, [x, o.y0 + 1.6, z + side * (d / 2 + 0.03)], [w - 2, 0.7, 0.08]);
      break;
    }
    case 'shredder': {
      s.box(0x343a4c, [x, y - 0.4, z], [w, h - 0.8, d], { cell: 4 });
      // Black and yellow stripes round the top, and a red glow in its mouth.
      const many = 8;
      for (let i = 0; i < many; i++) {
        const at = -w / 2 + ((i + 0.5) * w) / many;
        const color = i % 2 ? 0x1a1d28 : 0xffd23c;
        for (const side of [-1, 1]) {
          s.box(color, [x + at, h - 1.3, z + side * (d / 2 + 0.05)], [w / many, 1.6, 0.12], { bright: i % 2 ? 0 : 0.7 });
          s.box(color, [x + side * (w / 2 + 0.05), h - 1.3, z + at], [0.12, 1.6, w / many], { bright: i % 2 ? 0 : 0.7 });
        }
      }
      for (const side of [-1, 1]) s.box(0x4a5268, [x + side * (w / 2 - 0.7), h - 0.4, z], [1.4, 0.8, d]).box(0x4a5268, [x, h - 0.4, z + side * (d / 2 - 0.7)], [w, 0.8, 1.4]);
      s.box(0xff3b30, [x, h - 0.75, z], [w - 2.8, 0.1, d - 2.8], { bright: 1 });
      for (let i = 0; i < 9; i++) s.box(i % 2 ? 0xe2e7ef : 0xaab2c0, [x - w / 2 + 1.9 + (i * (w - 3.8)) / 8, h - 0.5, z], [0.35, 0.5, d - 2.8], { bright: 0.55 });
      break;
    }
    case 'cart': {
      s.box(0xaab4c6, [x, 1.6, z], [w, 0.4, d]).box(0xc9a66b, [x, 5, z], [w - 0.4, 3.8, d - 0.4], { cell: 4 }).box(0xe6d3a4, [x, h - 0.1, z], [w - 0.2, 0.2, d - 0.2], { cell: 3 });
      for (const side of [-1, 1]) s.box(0x3f7fd6, [x, 6.9, z + side * (d / 2)], [w + 0.3, 0.4, 0.3]).box(0x3f7fd6, [x + side * (w / 2), 6.9, z], [0.3, 0.4, d + 0.3]);
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) s.box(0x2a3042, [x + dx * (w / 2 - 1.2), 0.7, z + dz * (d / 2 - 1)], [0.6, 1.4, 1.4]);
      for (let i = 0; i < 10; i++) paper(x + (random() - 0.5) * (w - 3), h - 0.1, z + (random() - 0.5) * (d - 3));
      break;
    }
    case 'counter': {
      s.box(0xe9e2d2, [x, h - 0.25, z], [w + 0.3, 0.5, d + 0.3], { cell: 4 }).box(0x3f7d8c, [x, (h - 0.5) / 2, z], [w, h - 0.5, d], { cell: 5 });
      const many = Math.max(2, Math.round(w / 5));
      for (let i = 0; i < many; i++) for (const side of [-1, 1]) {
        const at = x - w / 2 + ((i + 0.5) * w) / many;
        s.box(0x57a0b0, [at, 2.4, z + side * (d / 2 + 0.04)], [w / many - 0.5, 4, 0.1]).box(0xf2e2b0, [at + w / many / 2 - 0.9, 3.4, z + side * (d / 2 + 0.14)], [0.3, 1, 0.16]);
      }
      break;
    }
    case 'coffee': {
      // The machine the pipe comes out of, with a red light on.
      s.box(0x6b2f2a, [x, y, z], [w, h, d], { cell: 4 }).box(0x2a1a18, [x, o.y0 + 2, z + d / 2 + 0.05], [w - 2, 3.2, 0.2]).box(0xd9b48a, [x, o.y0 + 5, z + d / 2 + 0.06], [w - 1.6, 1.4, 0.16], { bright: 0.8 });
      for (const [k, color] of [0xff5a4a, 0x7dffb0, 0xffd23c].entries()) s.box(color, [x - 2 + k * 2, o.y0 + 6.4, z + d / 2 + 0.08], [0.8, 0.8, 0.2], { bright: 1 });
      s.box(0xf4f1e8, [x, o.y0 + 1.1, z + d / 2 + 0.3], [1.6, 1.8, 0.9]);
      break;
    }
    case 'fridge': {
      s.box(0xdfe6ee, [x, y, z], [w, h, d], { cell: 5 }).box(0x8d97a8, [x, h * 0.62, z + d / 2 + 0.03], [w, 0.2, 0.1]);
      for (const k of [h * 0.35, h * 0.78]) s.box(0x8d97a8, [x - w / 2 + 1, k, z + d / 2 + 0.3], [0.4, 3, 0.5]);
      for (let i = 0; i < 6; i++) s.box(pick(BRIGHTS, i * 3), [x - 1.5 + random() * 5, 5 + random() * 8, z + d / 2 + 0.08], [1 + random(), 1 + random(), 0.08]);
      break;
    }
    case 'vending': {
      s.box(o.tint % 2 ? 0xc23b4a : 0x2f62b8, [x, y, z], [w, h, d], { cell: 5 }).box(0xcfeaff, [x - 1, h * 0.58, z + d / 2 + 0.05], [w - 3.4, h * 0.66, 0.14], { bright: 0.75 });
      for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) s.box(pick(BRIGHTS, random() * 9), [x - 3 + i * 1.4, 5 + k * 2.1, z + d / 2 + 0.16], [0.9, 1.3, 0.14], { bright: 0.9 });
      s.box(0x1a1d28, [x + w / 2 - 1.2, h * 0.6, z + d / 2 + 0.08], [1.3, 3, 0.14]).box(0x7dffb0, [x + w / 2 - 1.2, h * 0.68, z + d / 2 + 0.16], [0.9, 0.7, 0.1], { bright: 1 });
      break;
    }
    case 'microwave': {
      s.box(0xe4e8ef, [x, y, z], [w, h, d], { cell: 4 });
      for (const side of [-1, 1]) {
        s.box(0xffb347, [x - 1, y, z + side * (d / 2 + 0.05)], [w - 3, h - 1.2, 0.14], { bright: 1.15 }).box(0x2a3042, [x + w / 2 - 1.1, y, z + side * (d / 2 + 0.05)], [1.6, h - 1, 0.14]);
        s.box(0x7dffb0, [x + w / 2 - 1.1, y + 0.9, z + side * (d / 2 + 0.14)], [1.2, 0.6, 0.1], { bright: 1.1 });
      }
      // Hot on top.
      s.box(0xff8a3d, [x, o.y1 + 0.02, z], [w - 1.4, 0.06, d - 1.2], { bright: 0.9 });
      break;
    }
    case 'toaster': {
      s.box(0xe06a5a, [x, y - 0.2, z], [w, h - 0.4, d], { cell: 4 }).box(0xf0f2f6, [x, o.y1 - 0.2, z], [w - 0.5, 0.4, d - 0.5]);
      for (const side of [-1, 1]) s.box(0xff7a2a, [x, o.y1 + 0.03, z + side * 1.2], [w - 2, 0.08, 0.9], { bright: 1.3 }).box(0xb87a3c, [x, o.y1 + 0.7, z + side * 1.2], [w - 2.6, 1.6, 0.6]);
      s.box(0x2a3042, [x + w / 2 + 0.3, y, z], [0.6, 0.6, 1.4]);
      break;
    }
    case 'cooler':
      s.box(0xe8ecf4, [x, 3, z], [w, 6, d], { cell: 4 }).box(0x7cc4ff, [x, 8.5, z], [w - 1, h - 6, d - 1], { bright: 0.55 }).box(0x3f7fd6, [x - 0.7, 4.4, z - d / 2 - 0.2], [0.6, 0.6, 0.5]).box(0xe5484d, [x + 0.7, 4.4, z - d / 2 - 0.2], [0.6, 0.6, 0.5]);
      break;
    case 'tape':
      // The stand and the dispenser: its roll is in gadgets.ts.
      s.box(0x8d97a8, [x, 1.9, z], [w - 0.8, 3.8, d - 0.6]).box(0x2f62b8, [x, 4.3, z], [w, 1, d], { bright: 0.5 }).box(0x2f62b8, [x - w / 2 + 0.4, 5.6, z], [0.7, 2.4, d - 0.4], { bright: 0.5 }).box(0xdfe5f0, [x - w / 2 + 0.4, 6.9, z], [0.8, 0.2, d - 0.2], { bright: 0.9 });
      break;
    case 'rack': {
      // Its lights are in gadgets.ts, since they blink.
      s.box(0x1c2233, [x, y, z], [w, h, d], { cell: 5 }).box(0x3a4560, [x, h + 0.1, z], [w + 0.3, 0.4, d + 0.3]);
      const many = Math.round(w / 5);
      for (let i = 0; i <= many; i++) for (const side of [-1, 1]) s.box(0x46526e, [x - w / 2 + (i * w) / many, y, z + side * (d / 2 + 0.05)], [0.4, h, 0.16]);
      for (const side of [-1, 1]) for (let k = 1; k < 6; k++) s.box(0x2b3550, [x, (k * h) / 6, z + side * (d / 2 + 0.04)], [w, 0.24, 0.1]);
      // Cables up to the ceiling.
      for (const [i, color] of [0x3f7fd6, 0xe5484d, 0xf2b632].entries()) s.box(color, [x - w / 4 + i * 1.1, (h + 30) / 2, z], [0.4, 30 - h, 0.4], { cell: 8 });
      break;
    }
    case 'tank': {
      // The stand, the sand and the frame: the water and the fish are in gadgets.ts.
      s.box(0x5a3422, [x, 2.4, z], [w, 4.8, d], { cell: 5 }).box(0xe8c98a, [x, 5.1, z], [w - 0.6, 0.7, d - 0.6], { bright: 0.75 });
      for (const side of [-1, 1]) for (const high of [4.9, h - 0.2]) s.box(0x2a3042, [x, high, z + side * (d / 2 - 0.2)], [w, 0.5, 0.5]).box(0x2a3042, [x + side * (w / 2 - 0.2), high, z], [0.5, 0.5, d]);
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) s.box(0x2a3042, [x + dx * (w / 2 - 0.2), (h + 4.8) / 2, z + dz * (d / 2 - 0.2)], [0.5, h - 4.8, 0.5]);
      // A little castle, and some weed.
      s.box(0xb9a0d8, [x + 6, 7, z], [3.6, 3.4, 3], { bright: 0.7 }).box(0xb9a0d8, [x + 4.8, 8.6, z], [1.2, 6, 1.2], { bright: 0.75 }).box(0xb9a0d8, [x + 7.2, 8.2, z], [1.2, 5, 1.2], { bright: 0.75 });
      for (let i = 0; i < 9; i++) s.box(i % 2 ? 0x3fbf6a : 0x2f9a78, [x - w / 2 + 2 + random() * (w - 4), 6.5 + random(), z + (random() - 0.5) * (d - 3)], [0.35, 3 + random() * 2, 0.35], { bright: 0.7 });
      break;
    }
    case 'boss': {
      // The boss's desk: far too big, with a gold rim.
      s.box(0x6b3320, [x, (h - 0.7) / 2, z], [w - 2, h - 0.7, d - 2], { cell: 5 }).box(0x8f4a2c, [x, h - 0.35, z], [w, 0.7, d], { cell: 4 }).box(0xe0b050, [x, h - 0.8, z], [w + 0.1, 0.25, d + 0.1]);
      for (let i = 0; i < 4; i++) s.box(0x8f4a2c, [x - w / 2 + 6 + i * ((w - 12) / 3), 3.6, z - d / 2 + 0.9], [6.4, 5, 0.3]).box(0xe0b050, [x - w / 2 + 6 + i * ((w - 12) / 3), 4.6, z - d / 2 + 0.7], [1.6, 0.4, 0.3]);
      s.box(0x2f7a55, [x, h + 0.05, z], [14, 0.1, 7]).box(0x1a1d28, [x + 11, h + 0.9, z + 1], [3, 1.8, 2.4]).box(0xe0b050, [x, h + 0.7, z - 3.6], [8, 1.3, 0.8]);
      for (let i = 0; i < 6; i++) paper(x + (random() - 0.5) * (w - 8), h, z + (random() - 0.5) * (d - 4));
      break;
    }
    case 'chair':
      s.box(0x3a2028, [x, 5, z - 1], [w, 1.4, d + 2]).box(0x54303c, [x, y + 2.5, z + 0.6], [w, h - 5, d - 1.4], { cell: 3 }).box(0xe0b050, [x, h - 0.1, z + 0.6], [w + 0.2, 0.4, d - 1.2]).box(0x8e97a8, [x, 2.2, z], [0.8, 4.4, 0.8]);
      break;
    case 'tree':
      // The cat's tower: every area has one, just in case.
      s.box(0xb98a5a, [x, 0.4, z], [w, 0.8, d]).box(0xe0c49a, [x + 1.2, h / 2, z + 1.2], [1.5, h, 1.5], { cell: 2.5 }).box(0xe0c49a, [x - 1.3, 3, z - 1.2], [1.3, 6, 1.3], { cell: 2.5 });
      s.box(0xb05bd6, [x - 1, 5.8, z - 0.8], [3, 0.6, 3.2], { hung: true }).box(0xb05bd6, [x, h - 0.5, z], [w, 1, d], { hung: true, cell: 2.5 }).box(0xe5484d, [x - 1.8, h - 2.6, z + 1.8], [0.8, 0.8, 0.8]).box(PAPER, [x - 1.8, h - 1.6, z + 1.8], [0.1, 1.4, 0.1]);
      break;
    case 'pillar':
      s.box(0xc2c6d2, [x, y, z], [w, h, d], { cell: 5 }).box(0x8d93a5, [x, 0.8, z], [w + 0.5, 1.6, d + 0.5]).box(0xff8a3d, [x, 7, z], [w + 0.1, 1.2, d + 0.1]);
      break;
    case 'fan':
      // Just its stand: its head and blades are in breeze.ts.
      s.box(0x39415a, [x, 0.3, z], [5, 0.6, 5]).box(0x8e97a8, [x, (h - FAN.radius) / 2, z], [0.9, h - FAN.radius, 0.9]);
      break;
  }
}

function lamps(s: Baker, list: readonly Lamp[]): void {
  for (const { x, y, z, size } of list) {
    s.box(0x2a3042, [x, y - 2.8 * size, z], [1.6 * size, 0.3, 1.6 * size]).box(0xaab4c6, [x, y - 1.3 * size, z], [0.25, 3 * size, 0.25]);
    s.box(0xff9b4a, [x, y + 0.5 * size, z], [2.6 * size, 1.3 * size, 2.6 * size], { bright: 0.95 }).box(0xfff1c9, [x, y - 0.25 * size, z], [2.1 * size, 0.3, 2.1 * size], { bright: 1.5, hung: true });
  }
}

/** A city at night, for the windows and for outside. */
function city(g: CanvasRenderingContext2D, width: number, height: number, random: () => number, ground: number, tall = 1): void {
  for (let layer = 0; layer < 3; layer++) {
    for (let x = -10; x < width; ) {
      const w = 18 + random() * 34;
      const h = (0.16 + random() * 0.34) * height * tall * (1 - layer * 0.22);
      g.fillStyle = ['#25346b', '#1a2652', '#101a3c'][layer]!;
      g.fillRect(x, ground - h, w, h + height);
      for (let wy = ground - h + 5; wy < Math.min(height, ground + 60); wy += 8) for (let wx = x + 4; wx < x + w - 5; wx += 7) {
        if (random() > 0.3) continue;
        g.fillStyle = ['#ffd98a', '#ffe9b8', '#9fc4ff'][Math.floor(random() * 3)]!;
        g.fillRect(wx, wy, 3, 4);
      }
      x += w + random() * 8;
    }
  }
}

function glass(office: Office): THREE.Group {
  const random = dice(9);
  const map = picture(512, 256, (g) => {
    const fade = g.createLinearGradient(0, 0, 0, 256);
    fade.addColorStop(0, '#1c2f74');
    fade.addColorStop(1, '#5b79c9');
    g.fillStyle = fade;
    g.fillRect(0, 0, 512, 256);
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 90; i++) g.fillRect(random() * 512, random() * 130, 1.6, 1.6);
    city(g, 512, 256, random, 232);
  });
  const points: number[] = [];
  const uvs: number[] = [];
  const rays: number[] = [];
  const fade: number[] = [];
  const frames = new Baker();
  const panes = office.sections.flatMap(({ plan, place }) => (GLASS[plan.name] ?? []).map((pane) => ({ ...pane, place })));
  panes.forEach(({ x, z, alongX, out, wide, place }, i) => {
    const flat = (a: number, y: number, into: number): Vec => (alongX ? [x + a, y, z - out * into] : [x - out * into, y, z + a]);
    const at = (a: number, y: number, into: number): Vec => { const [px, py, pz] = flat(a, y, into); const p = place.spot({ x: px, z: pz }); return [p.x, py, p.z]; };
    frames.within(place);
    const h = wide / 2;
    const quad = (list: number[], corners: Vec[]) => { for (const n of [0, 1, 2, 0, 2, 3]) list.push(...corners[n]!); };
    quad(points, [at(-h, GLASS_LOW, 0.1), at(h, GLASS_LOW, 0.1), at(h, GLASS_HIGH, 0.1), at(-h, GLASS_HIGH, 0.1)]);
    const u = (i % 4) / 4;
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) uvs.push(u + a / 4, b);
    // A shaft of moonlight, from the window down to its patch on the floor.
    for (const side of [-h + 0.5, h - 0.5]) quad(rays, [at(side, GLASS_LOW, 0.4), at(side, GLASS_HIGH, 0.4), at(side, 0.2, 30), at(side, 0.2, 18)]);
    quad(rays, [at(-h + 0.5, GLASS_HIGH, 0.4), at(h - 0.5, GLASS_HIGH, 0.4), at(h - 0.5, 0.2, 30), at(-h + 0.5, 0.2, 30)]);
    for (let n = 0; n < 3; n++) for (const f of n < 2 ? [1, 1, 0, 1, 0, 0] : [1, 1, 0, 1, 0, 0]) fade.push(f, f, f);
    const bar = (a: number, y: number, long: number, tall: number) => frames.box(0xdfe5f0, flat(a, y, 0.3), alongX ? [long, tall, 0.6] : [0.6, tall, long]);
    bar(0, GLASS_LOW - 0.3, wide + 1.2, 0.7);
    bar(0, GLASS_HIGH + 0.3, wide + 1.2, 0.7);
    for (const a of [-h - 0.2, 0, h + 0.2]) bar(a, (GLASS_LOW + GLASS_HIGH) / 2, 0.5, GLASS_HIGH - GLASS_LOW);
  });
  const pane = new THREE.BufferGeometry();
  pane.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  pane.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  const light = new THREE.BufferGeometry();
  light.setAttribute('position', new THREE.Float32BufferAttribute(rays, 3));
  light.setAttribute('color', new THREE.Float32BufferAttribute(fade, 3));
  const shafts = new THREE.Mesh(light, new THREE.MeshBasicMaterial({ color: 0x5f86e8, vertexColors: true, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  shafts.renderOrder = 3;
  const group = new THREE.Group();
  group.add(new THREE.Mesh(pane, new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, fog: false })), frames.build(), shafts);
  return group;
}

/** The night outside, only ever seen through the open window. */
function night(office: Office): THREE.Group {
  const random = dice(77);
  const group = new THREE.Group();
  const map = picture(1024, 512, (g) => {
    const fade = g.createLinearGradient(0, 0, 0, 330);
    fade.addColorStop(0, '#0d1a4a');
    fade.addColorStop(1, '#6c86d6');
    g.fillStyle = fade;
    g.fillRect(0, 0, 1024, 512);
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 260; i++) g.fillRect(random() * 1024, random() * 250, 1 + random() * 1.6, 1 + random() * 1.6);
    const glow = g.createRadialGradient(585, 205, 8, 585, 205, 150);
    glow.addColorStop(0, '#fff7d8');
    glow.addColorStop(0.22, '#fff3c4');
    glow.addColorStop(0.25, '#a8b8ee90');
    glow.addColorStop(1, '#a8b8ee00');
    g.fillStyle = glow;
    g.fillRect(430, 50, 310, 310);
    city(g, 1024, 512, random, 392, 0.5);
  });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(560, 280), new THREE.MeshBasicMaterial({ map, fog: false }));
  const { x, z } = ahead(office.window, 240);
  back.position.set(x, 24, z);
  back.rotation.y = office.outYaw + Math.PI;
  group.add(back);
  return group;
}

/** Curtains blowing about on either side of the way out. */
function curtains(office: Office): { mesh: THREE.Mesh; update(time: number): void } {
  const shape = new THREE.PlaneGeometry(9, 28, 12, 6);
  const [left, right] = [shape.clone().translate(-19, 0, 0), shape.clone().translate(19, 0, 0)];
  const at = [left, right].map((s) => s.toNonIndexed().getAttribute('position').array as Float32Array);
  const base = new Float32Array(at[0]!.length * 2);
  base.set(at[0]!);
  base.set(at[1]!, at[0]!.length);
  for (const s of [shape, left, right]) s.dispose();
  const joined = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(base.slice(), 3);
  joined.setAttribute('position', position);
  joined.computeBoundingSphere();
  const mesh = new THREE.Mesh(joined, new THREE.MeshBasicMaterial({ color: 0x9db4ff, side: THREE.DoubleSide, transparent: true, opacity: 0.55, depthWrite: false }));
  const { x, z } = ahead(office.window, 14);
  mesh.position.set(x, 14, z);
  mesh.rotation.y = office.outYaw + Math.PI;
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return {
    mesh,
    update(time) {
      for (let i = 0; i < base.length; i += 3) {
        const [x, y] = [base[i]!, base[i + 1]!];
        const loose = (14 - y) / 28;
        position.setZ(i / 3, base[i + 2]! + (Math.sin(time * 2.1 + x * 0.7 + y * 0.2) * 1.4 + 2.2 + Math.sin(time * 0.9) * 1.5) * loose + Math.sin(x * 2.2) * 0.5);
        position.setX(i / 3, x + Math.sin(time * 1.3 + y * 0.25) * 0.8 * loose);
      }
      position.needsUpdate = true;
    },
  };
}

/** Which way to go: glowing arrows along the floor, and a dashed line at each checkpoint. */
function floorLights(office: Office): THREE.Mesh {
  const { checkpoints: CHECKPOINTS, finish: FINISH } = office;
  const at: number[] = [];
  const colors: number[] = [];
  const tri = (color: THREE.Color, ...points: [number, number][]) => { for (const [x, z] of points) { at.push(x, 0.09, z); colors.push(color.r, color.g, color.b); } };
  const [cyan, green] = [new THREE.Color(0x4fd8ff).multiplyScalar(0.75), new THREE.Color(0x7dffb0)];
  for (let along = 24; along < FINISH - 6; along += 17) {
    const { x, z, yaw } = office.routeAt(along);
    if (CHECKPOINTS.some((c, i) => i > 0 && Math.abs(c.along - along) < 5)) continue;
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const p = (across: number, ahead: number): [number, number] => [x + across * cos + ahead * sin, z - across * sin + ahead * cos];
    // A chevron.
    for (const side of [-1, 1]) {
      const [a, b, c, d] = [p(0, 2.4), p(side * 2.6, -0.4), p(side * 2.6, -2.2), p(0, 0.6)];
      if (side > 0) tri(cyan, a, b, c, a, c, d);
      else tri(cyan, a, c, b, a, d, c);
    }
  }
  CHECKPOINTS.forEach(({ along }, i) => {
    if (i === 0) return;
    const { x, z, yaw } = office.routeAt(along);
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    for (let across = -13.5; across <= 13.5; across += 3) {
      const p = (a: number, ahead: number): [number, number] => [x + a * cos + ahead * sin, z - a * sin + ahead * cos];
      const [a, b, c, d] = [p(across - 1, -0.6), p(across + 1, -0.6), p(across + 1, 0.6), p(across - 1, 0.6)];
      tri(green, a, b, c, a, c, d);
    }
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  shape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}

/** Words to steer by. `yaw` is the way you're flying when you read them. */
function signs(office: Office): THREE.Object3D[] {
  const all: THREE.Object3D[] = [];
  const hang = (text: string, x: number, y: number, z: number, yaw: number, high = 3.2, ink = '#d6fff0', plate = '#0c6b4c') => {
    const sign = createSign(text, high, ink, plate);
    sign.position.set(x, y, z);
    sign.rotation.y = yaw + Math.PI;
    all.push(sign);
  };
  /** The same, on an area's plan. */
  const inside = ({ place }: Section, text: string, x: number, y: number, z: number, yaw: number, ...how: [number?, string?, string?]) => {
    const p = place.spot({ x, z });
    hang(text, p.x, y, p.z, place.yaw(yaw), ...how);
  };
  office.sections.forEach((s, i) => {
    const next = office.sections[i + 1];
    const door = ahead(s.place.frame(s.plan.exit), -0.6);
    if (next && next.plan.name !== 'mail') hang(AREA_LOOKS[next.plan.name].name.toUpperCase(), door.x, 26.5, door.z, door.turn * (Math.PI / 2), 2.6);
    // On the wall you'd fly into if you didn't turn. Every plan with a bend turns left, unless it's the other way round.
    const turn = s.place.flip ? 'THIS WAY  ➡' : '⬅  THIS WAY';
    const other = s.place.flip ? '⬅' : '➡';
    // Across from where a duct comes out: the last one's in the bay, which is wider.
    const over = (next ? CORRIDOR.half : BAY.half) - 0.4;
    if (s.plan.name === 'cubicles') {
      inside(s, turn, 10, 25.5, 429.4, 0);
      inside(s, other, 76.8, 19, 300, Math.PI / 2, 4.4, '#1a1d28', '#ffd23c');
      inside(s, turn, 69, 18, 402 + over, 0, 2.6);
    }
    if (s.plan.name === 'copy') {
      inside(s, turn, 329.4, 22, 396, Math.PI / 2);
      inside(s, other, 230, 19, 330.8, Math.PI, 4.4, '#1a1d28', '#ffd23c');
      inside(s, turn, 300 + over, 18, 338, Math.PI / 2, 2.6);
    }
    if (s.plan.name === 'boss') inside(s, turn, 34, 29, 123.4, 0, 2.8);
    if (s.plan.name === 'server') inside(s, 'THIS WAY', 38, 27, 67.3, 0, 2.6);
    for (const { x, z, yaw } of MOUTHS[s.plan.name]?.slice(0, 1) ?? []) inside(s, 'AIR DUCT · SHORTCUT', x - Math.sin(yaw) * 0.4, 26.2, z - Math.cos(yaw) * 0.4, yaw, 2.3, '#1a1d28', '#ffd23c');
    for (const o of s.plan.shredders) for (const side of [-1, 1]) inside(s, 'SHREDDER', o.x + side * (o.half + 0.2), 4, o.z, (-side * Math.PI) / 2, 1.9, '#ffffff', '#c4281f');
  });
  const out = ahead(office.window, 3);
  hang('✦ OPEN WINDOW ✦', out.x, 26.2, out.z, office.outYaw, 2.8);
  return all;
}

/** Where each area's duct comes out of the wall, on its plan: the way in first. `yaw` is the way you'd be flying. */
const MOUTHS: Partial<Record<Plan['name'], { x: number; z: number; yaw: number; half: number }[]>> = {
  cubicles: [{ x: 57.8, z: 300, yaw: Math.PI / 2, half: 10 }, { x: 69, z: 388.3, yaw: 0, half: 7.5 }],
  copy: [{ x: 230, z: 350.2, yaw: Math.PI, half: 10 }, { x: 286.3, z: 338, yaw: Math.PI / 2, half: 7.5 }],
  server: [{ x: -4, z: 67.8, yaw: 0, half: 7.5 }, { x: -4, z: 92.2, yaw: 0, half: 7.5 }],
};

/** Whiteboards nobody's wiped, all with the same drawing on them. */
function whiteboards(office: Office): THREE.Group {
  const map = picture(512, 256, (g) => {
    g.fillStyle = '#8d9ac6';
    g.fillRect(0, 0, 512, 256);
    g.fillStyle = '#b9c4e6';
    g.fillRect(10, 10, 492, 236);
    g.lineWidth = 5;
    g.lineCap = g.lineJoin = 'round';
    const line = (color: string, ...points: [number, number][]) => {
      g.strokeStyle = color;
      g.beginPath();
      points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
    };
    line('#23408f', [40, 150], [170, 60], [120, 165], [40, 150], [98, 158], [170, 60]);
    for (let i = 0; i < 6; i++) line('#23408f', [185 + i * 26, 74 + Math.sin(i * 1.3) * 16], [198 + i * 26, 74 + Math.sin(i * 1.3 + 0.6) * 16]);
    line('#b03030', [360, 40], [450, 40], [450, 120], [360, 120], [360, 40]);
    line('#b03030', [405, 40], [405, 120]);
    line('#b03030', [360, 80], [450, 80]);
    line('#2b7a4b', [40, 210], [120, 210], [150, 185], [200, 222], [250, 190], [300, 214], [470, 170]);
    g.fillStyle = '#23408f';
    g.font = '800 25px "Nunito Variable", system-ui, sans-serif';
    g.fillText('OUT BY MIDNIGHT!', 190, 150);
  });
  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ map });
  const shape = new THREE.PlaneGeometry(22, 11);
  const boards: [Plan['name'], number, number, number, number][] = [
    ['cubicles', -30, 17, 429.6, Math.PI], ['mail', -33.7, 16, 88, Math.PI / 2], ['mail', 33.7, 17, 92, -Math.PI / 2], ['copy', 329.7, 14, 425, -Math.PI / 2], ['server', -53.7, 21, 128, Math.PI / 2], ['boss', 61.7, 20, 36, -Math.PI / 2],
  ];
  for (const [name, bx, y, bz, by] of boards) {
    const { place } = office.sectionOf(name);
    const { x, z } = place.spot({ x: bx, z: bz });
    const yaw = place.yaw(by);
    const mesh = new THREE.Mesh(shape, material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    group.add(mesh);
  }
  return group;
}

/** Frames round the ducts and doors, so you can see where they are in the dark. */
function frames(s: Baker, office: Office): void {
  const YELLOW = 0xffd23c;
  const bar = (color: number, a: Vec, b: Vec, thick: number, bright: number) =>
    s.box(color, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [Math.abs(a[0] - b[0]) + thick, Math.abs(a[1] - b[1]) + thick, Math.abs(a[2] - b[2]) + thick], { bright, hung: true });
  const ring = (color: number, at: (across: number, y: number) => Vec, half: number, low: number, high: number, bright: number) => {
    bar(color, at(-half, high), at(half, high), 0.8, bright);
    for (const side of [-half, half]) bar(color, at(side, low), at(side, high), 0.8, bright);
    if (low > 1) bar(color, at(-half, low), at(half, low), 0.8, bright);
  };
  const across = (f: Frame, far: number) => (a: number, y: number): Vec => { const p = ahead(f, far, a); return [p.x, y, p.z]; };
  for (const { plan, place } of office.sections) {
    s.within(place);
    for (const [i, { x, z, yaw, half }] of (MOUTHS[plan.name] ?? []).entries()) ring(YELLOW, (a, y) => [x + Math.cos(yaw) * a, y, z - Math.sin(yaw) * a], half, 14, 24, i === 0 ? 0.8 : 0.5);
    if (plan.name === 'server') ring(0x2fd08a, (a, y) => [38 + a, y, 67.8], 14, 0, 25, 0.6);
  }
  s.within(HERE);
  office.sections.slice(0, -1).forEach(({ plan, place }) => ring(0x2fd08a, across(place.frame(plan.exit), -0.2), CORRIDOR.half, 0, CORRIDOR.high, 0.6));
  ring(PAPER, across(office.window, -0.2), BAY.half, 0, BAY.high, 0.8);
  ring(PAPER, across(office.window, BAY.long - 0.4), BAY.half - 0.4, 0, BAY.high - 0.4, 0.9);
  // Seams along the ducts, so you can tell how fast you're going.
  for (const { line } of office.ducts) {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1]!, line[i]!];
      const long = Math.hypot(b.x - a.x, b.z - a.z);
      for (let t = 9; t < long - 6; t += 9) {
        const [x, z] = [a.x + ((b.x - a.x) * t) / long, a.z + ((b.z - a.z) * t) / long];
        const wide = Math.abs(b.x - a.x) > 1;
        for (const side of [-7.4, 7.4]) s.box(0x6fa8d8, wide ? [x, 19, z + side] : [x + side, 19, z], wide ? [0.5, 10, 0.2] : [0.2, 10, 0.5], { bright: 0.55 });
        for (const y of [14.1, 23.9]) s.box(0x6fa8d8, [x, y, z], wide ? [0.5, 0.2, 15] : [15, 0.2, 0.5], { bright: 0.55, hung: true });
      }
    }
  }
  // Vents are set into the floor, with a warm rim.
  for (const a of office.air) {
    if (a.ceiling || (a.kind !== 'vent' && !(a.kind === 'hot' && a.y === 0))) continue;
    const r = Math.min(4.5, a.radius * 0.55);
    s.panel(a.kind === 'hot' ? 0x9a2a12 : 0x151a2c, [a.x - r, 0.05, a.z + r], [r * 2, 0, 0], [0, 0, -r * 2], { bright: 1 });
    for (let i = 0; i < 7; i++) s.panel(0x8e97a8, [a.x - r, 0.12, a.z - r + 0.55 + (i * (r * 2 - 0.7)) / 6.4], [r * 2, 0, 0], [0, 0, -0.45], { bright: 0.7 });
    for (const side of [-1, 1]) s.box(0xff9b3d, [a.x + side * r, 0.12, a.z], [0.5, 0.24, r * 2 + 0.5], { bright: 1 }).box(0xff9b3d, [a.x, 0.12, a.z + side * r], [r * 2 + 0.5, 0.24, 0.5], { bright: 1 });
  }
}

/** On the break room's plan. The coffee pipe: out of the machine, along under the ceiling, and over each drip, with a puddle below. */
function coffeePipe(s: Baker, { plan: { drips: DRIPS } }: Section): void {
  const COPPER = 0xd07a3a;
  const HIGH = 27.4;
  const run = (a: Vec, b: Vec) => s.box(COPPER, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [Math.abs(a[0] - b[0]) + 0.9, Math.abs(a[1] - b[1]) + 0.9, Math.abs(a[2] - b[2]) + 0.9], { hung: true, cell: 5, bright: 0.42 });
  run([138, 12.5, 353], [138, HIGH, 353]);
  run([138, HIGH, 353], [138, HIGH, 404]);
  run([Math.min(...DRIPS.map((d) => d.x)), HIGH, 404], [Math.max(...DRIPS.map((d) => d.x)), HIGH, 404]);
  for (const { x, z } of DRIPS) {
    run([x, HIGH, 404], [x, HIGH, z]);
    s.box(0x8a4a22, [x, HIGH - 0.9, z], [1.5, 1.2, 1.5], { hung: true, bright: 0.5 });
    for (const [w, d] of [[5.4, 2.8], [2.8, 5.4], [4.4, 4.4]] as const) s.panel(0x5a3014, [x - w / 2, 0.07, z + d / 2], [w, 0, 0], [0, 0, -d], { bright: 0.8 });
  }
}

/** The boss's putting green, on its plan: a strip of it under the clock, with a flag at the end that nobody's ever got near. */
function green(s: Baker): void {
  s.panel(0x3f9a55, [-18, 0.06, 78], [15, 0, 0], [0, 0, -36], { cell: 3, mottle: 0.12 });
  for (const x of [-18, -3]) s.box(0x2d6e3e, [x, 0.15, 60], [0.5, 0.3, 36]);
  s.panel(0x10131c, [-8.2, 0.1, 74.6], [1.8, 0, 0], [0, 0, -1.8], { bright: 1 }).box(PAPER, [-7.3, 3, 73.7], [0.2, 6, 0.2]).box(0xe5484d, [-6.2, 5.3, 73.7], [2, 1.3, 0.12], { bright: 0.8 });
  for (const [x, z] of [[-14, 50], [-6, 55], [-15, 68], [-5, 66]] as const) s.box(PAPER, [x, 0.3, z], [0.6, 0.6, 0.6]);
}

/** Soft round glows, for the lamps and the printers' lights. */
function glows({ lamps: LAMPS, checkpoints: CHECKPOINTS }: Office): { group: THREE.Group; ready: THREE.Mesh[] } {
  const group = new THREE.Group();
  const map = picture(64, 64, (g) => {
    const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, '#ffffff');
    fade.addColorStop(0.3, '#ffffff70');
    fade.addColorStop(1, '#ffffff00');
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 64);
  });
  const points = new THREE.BufferGeometry();
  points.setAttribute('position', new THREE.Float32BufferAttribute(LAMPS.flatMap(({ x, y, z }) => [x, y, z]), 3));
  const halo = new THREE.Points(points, new THREE.PointsMaterial({ map, size: 15, color: 0xffa04a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.renderOrder = 3;
  group.add(halo);
  // A light on top of each printer: green once it's the one that'd print you.
  const bulb = new THREE.SphereGeometry(0.55, 10, 8);
  const ready = CHECKPOINTS.map((c) => {
    const mesh = new THREE.Mesh(bulb, new THREE.MeshBasicMaterial({ color: 0x6d7687 }));
    mesh.position.set(c.x - Math.sin(c.yaw) * 3, c.y - 0.9, c.z - Math.cos(c.yaw) * 3);
    group.add(mesh);
    return mesh;
  });
  return { group, ready };
}

export function createScenery(office: Office) {
  const random = dice(31);
  const s = new Baker(office.lamps, patchesIn(office));
  for (const room of office.rooms) if (room.name !== 'outside') shell(s, room, office);
  for (const section of office.sections) {
    s.within(section.place);
    for (const o of section.plan.solids) thing(s, o, random);
    lamps(s, section.plan.lamps);
    if (section.plan.name === 'break') coffeePipe(s, section);
    if (section.plan.name === 'boss') green(s);
  }
  s.within(HERE);
  frames(s, office);
  // Pipes and dead strip lights across the ceilings, so you can tell how fast you're going up there.
  for (const room of office.rooms) {
    if (room.name === 'duct' || room.name === 'door' || room.name === 'bay' || room.name === 'outside') continue;
    for (let z = room.z0 + 14; z < room.z1 - 8; z += 26) for (let x = room.x0 + 14; x < room.x1 - 8; x += 26) s.box(0xaab4cc, [x, room.y1 - 0.25, z], [2, 0.5, 10], { hung: true });
  }
  // A clock on the mail room wall, stuck at midnight.
  s.box(PAPER, [0, 24, 0.3], [6, 6, 0.4], { bright: 0.5 }).box(0x1a1d28, [0, 25.2, 0.6], [0.4, 2.4, 0.1]).box(0x1a1d28, [0, 24.8, 0.6], [0.5, 1.6, 0.1]);
  const group = s.build();
  const drapes = curtains(office);
  const { group: lights, ready } = glows(office);
  group.add(glass(office), night(office), drapes.mesh, floorLights(office), lights, whiteboards(office), ...signs(office));
  let was = -1;
  return {
    group,
    /** `cp` is the checkpoint you'd be printed at. */
    update(time: number, cp: number) {
      drapes.update(time);
      if (cp === was) return;
      was = cp;
      ready.forEach((mesh, i) => (mesh.material as THREE.MeshBasicMaterial).color.set(i === cp ? 0x5dff9b : i < cp ? 0x3f7fd6 : 0x6d7687));
    },
  };
}
