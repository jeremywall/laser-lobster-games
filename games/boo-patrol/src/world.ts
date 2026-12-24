import * as THREE from 'three';
import type { DropKind } from './boss.ts';
import { first, second, third } from './floors.ts';
import { BACK, box, DOOR_HEIGHT, DRIVE, FRONT, middle, ROAD, van, WALL, WALL_HEIGHT, WIDE } from './hotel.ts';
import type { Door, Floor, PropKind, RoomId, Solid } from './hotel.ts';
import type { PropView } from './shared.ts';

/**
 * Draws a floor of the hotel, the driveway and the van. It's nearly all one merged mesh, and the lamplight is
 * worked out once and painted into its colors, so there are no real lights or shadows to slow it down.
 * Each hiding place is its own mesh, so it can shake, and so is each lamp, chair and plant standing about.
 */

export const NIGHT = 0x171230;

/** Each room's checkered floor and its walls, so you can tell at a glance which one you're in. */
const COLORS: Record<RoomId, { floor: [number, number]; wall: number }> = {
  drive: { floor: [0x4a4a5e, 0x454558], wall: 0x8a5f8f },
  lobby: { floor: [0xb08a5c, 0x9c7850], wall: 0xb56a72 },
  lounge: { floor: [0x7a5a80, 0x6d4f73], wall: 0x6d8f7a },
  library: { floor: [0x8f7052, 0x806347], wall: 0xb08a5a },
  hall: { floor: [0x99784f, 0x8a6b46], wall: 0x9c7bb0 },
  games: { floor: [0x4f7f8f, 0x467280], wall: 0xd09a55 },
  music: { floor: [0x8f6a5a, 0x81604f], wall: 0x6f7fc0 },
  laundry: { floor: [0xb9c4c0, 0x8fa9a8], wall: 0x6fb0b0 },
  ballroom: { floor: [0xc89a5e, 0xa87a48], wall: 0x8f6fb8 },
  restaurant: { floor: [0x8a4a4a, 0x7a3f42], wall: 0xd0a060 },
  kitchen: { floor: [0xd8dcd4, 0x5f6f7a], wall: 0x8fc0a8 },
  suite: { floor: [0x5a4a8a, 0x4f407c], wall: 0xd0a84a },
  corridor: { floor: [0x99784f, 0x8a6b46], wall: 0xa86f8a },
  twin: { floor: [0x9a7a52, 0x8a6c48], wall: 0x7fa86a },
  rose: { floor: [0xa07a60, 0x906c54], wall: 0xd98a9c },
  sky: { floor: [0x9a8460, 0x8a7554], wall: 0x74a8d8 },
  moon: { floor: [0x6a6480, 0x5e5874], wall: 0x7f80b8 },
  attic: { floor: [0x9a7048, 0x8a623e], wall: 0xb08058 },
  trunks: { floor: [0x86684a, 0x785c40], wall: 0x8a9a62 },
  costumes: { floor: [0x9a6a6a, 0x8a5c5e], wall: 0xc07aa8 },
  glass: { floor: [0x9aa88a, 0x86967a], wall: 0xa8d8c0 },
  roof: { floor: [0x6a7094, 0x5d6386], wall: 0x8a5f8f },
};
const TRIM = 0xe8d9b8;
const WOOD = 0x8a5a34;
const DARK_WOOD = 0x5f3d26;
const CREAM = 0xf1e6cc;
const GOLD = 0xe0b23c;
const INK = 0x2a2438;
const LEAF = [0x3f9a50, 0x57b35c, 0x2f7d47];

/** A lamp, and how far its light spreads. */
interface Lamp { x: number; y: number; z: number; reach: number; warm: number }

/** What makes one floor look different from another, besides its rooms and furniture. */
interface Look {
  /** Over the front door, outside. */
  sign: string;
  /** Where light comes from. Most have a lamp drawn too: `hanging` from the ceiling, or `standing`. */
  lamps: Lamp[];
  hanging: [x: number, z: number][];
  standing: [x: number, z: number][];
  /** Each is a box of floor, the color of its edge, and of its middle. */
  rugs: [x0: number, x1: number, z0: number, z1: number, edge: number, color: number][];
  /** Windows along the back wall, and on the two sides (1 is east). */
  back: number[];
  sides: [side: 1 | -1, z: number][];
}

const FIRST: Look = {
  sign: 'Creaky Pines Hotel',
  hanging: [[15.6, -8], [-14, -0.5], [0, -0.5], [13, -0.5], [-15, 9.6], [0, 8.5], [14.5, 9]],
  standing: [[-15, -3.75], [10.4, -15.3]],
  rugs: [
    [-WIDE + 1, WIDE - 1, -2, 1, 0x9c3f4c, 0xb04a58], [-18, -12, -12, -6, 0x3f6a78, 0x4f8294],
    [-3, 3, -13, -6, 0x7a2f48, 0x9c3f58], [-3, 3, 7, 14, 0x4a3f7c, 0x5c4f98],
  ],
  back: [-18, -12, -3.6, 2.6, 11.5],
  sides: [[1, -11.5], [1, -0.5], [1, 12], [-1, -13.6], [-1, 6]],
  lamps: [
    { x: 0, y: 3.4, z: -9.5, reach: 7, warm: 0xffd9a0 },
    { x: -15, y: 2.4, z: -5.2, reach: 5, warm: 0xffcf90 }, { x: -20.6, y: 1, z: -9, reach: 4.5, warm: 0xff9a50 },
    { x: 11, y: 2.4, z: -14.6, reach: 5, warm: 0xffcf90 }, { x: 15.6, y: 3, z: -8, reach: 4.5, warm: 0xffd9a0 },
    { x: -14, y: 3, z: -0.5, reach: 5, warm: 0xffe0b0 }, { x: 0, y: 3, z: -0.5, reach: 5, warm: 0xffe0b0 }, { x: 13, y: 3, z: -0.5, reach: 5, warm: 0xffe0b0 },
    { x: -15, y: 3.2, z: 9.6, reach: 6.5, warm: 0xffe6b8 }, { x: -20, y: 1.6, z: 12.4, reach: 3, warm: 0x70d0ff },
    { x: 0, y: 3.2, z: 8.5, reach: 6.5, warm: 0xd8c8ff },
    { x: 14.5, y: 3.2, z: 9, reach: 7, warm: 0xe0fff4 },
  ],
};

const SECOND: Look = {
  sign: 'Creaky Pines Terrace',
  hanging: [[-14.8, -9.4], [-14.5, 1.5], [15.5, -7], [-3.5, 3.5], [8, 3.5], [18.5, 3.5], [-14.5, 12.2], [-2, 10.8], [8, 10.8], [17.6, 10.8]],
  standing: [],
  rugs: [
    [-6, 21, 2.6, 4.6, 0x3f5a78, 0x4f7094], [-2, 4, -11, -4, 0xe6d4a4, 0xf0e2bc], [12, 18, -10, -4, 0x9c3f6a, 0xb85080],
    [-17, -13, 11, 14, 0x4f7a48, 0x639458], [-4, 0, 9, 12, 0xb8506a, 0xd0708a], [6, 10, 9, 12, 0x3f6fa0, 0x5488bc], [16, 20, 9, 12, 0x4a4a80, 0x5e5e9c],
  ],
  back: [-15.5, -5, 5.6, 11, 15.9, 21],
  sides: [[1, -11.4], [1, -4.6], [1, 13], [-1, -10.5], [-1, -4], [-1, 5.8], [-1, 13.4]],
  lamps: [
    { x: 1, y: 3.4, z: -7.5, reach: 8, warm: 0xffe2b0 }, { x: -14.8, y: 3, z: -9.4, reach: 6.5, warm: 0xffc890 },
    { x: -14.5, y: 3.2, z: 1.5, reach: 7, warm: 0xf0fff4 }, { x: -20.6, y: 1.2, z: 3, reach: 3, warm: 0xff9a50 },
    { x: 15.5, y: 3, z: -7, reach: 7, warm: 0xffd0c0 },
    { x: -3.5, y: 3, z: 3.5, reach: 5, warm: 0xffe0b0 }, { x: 8, y: 3, z: 3.5, reach: 5, warm: 0xffe0b0 }, { x: 18.5, y: 3, z: 3.5, reach: 5, warm: 0xffe0b0 },
    { x: -14.5, y: 3, z: 12.2, reach: 6, warm: 0xffe6b8 }, { x: -2, y: 3, z: 10.8, reach: 5.5, warm: 0xffc8c8 },
    { x: 8, y: 3, z: 10.8, reach: 5.5, warm: 0xd8f0ff }, { x: 17.6, y: 3, z: 10.8, reach: 5.5, warm: 0xd8d0ff },
  ],
};
const THIRD: Look = {
  sign: 'Creaky Pines Attic',
  hanging: [[-15, -9.5], [14.6, -8], [-16, 1], [-16, 11.5]],
  standing: [],
  rugs: [[-3, 3, -13, -6, 0x5a4a34, 0x6e5a3e], [-18, -10, -8, -5, 0x3f5a78, 0x4f7094], [12, 17, -7, -4, 0x7a3f8a, 0x9452a4]],
  back: [-18.6, -13.6],
  sides: [[1, -12.6], [1, -9], [-1, -12.4], [-1, -7], [-1, 0], [-1, 3], [-1, 6], [-1, 9], [-1, 12]],
  lamps: [
    { x: 0, y: 3.4, z: -9.5, reach: 7, warm: 0xffd9a0 }, { x: -15, y: 3, z: -9.5, reach: 6.5, warm: 0xffd090 }, { x: 14.6, y: 3, z: -8, reach: 7, warm: 0xffc8e8 },
    { x: -16, y: 3, z: 1, reach: 5.5, warm: 0xe8ffd0 }, { x: -16, y: 3, z: 11.5, reach: 5.5, warm: 0xe8ffd0 },
    // The roof: strings of lights, and the moon.
    { x: -4, y: 4, z: 14.5, reach: 6, warm: 0xffd890 }, { x: 5, y: 4, z: 14.5, reach: 6, warm: 0xffb8a0 }, { x: 14, y: 4, z: 14.5, reach: 6, warm: 0xa8e0ff },
    { x: 20.5, y: 4, z: 6, reach: 6, warm: 0xffd890 }, { x: 6, y: 7, z: 5, reach: 10, warm: 0x9aa8e8 },
  ],
};
const LOOKS = new Map<Floor, Look>([[first, FIRST], [second, SECOND], [third, THIRD]]);
/** The two either side of the front door, and the light in the back of the van. */
const OUTSIDE: Lamp[] = [
  { x: -3.6, y: 2.6, z: -16.8, reach: 4.5, warm: 0xffd080 }, { x: 3.6, y: 2.6, z: -16.8, reach: 4.5, warm: 0xffd080 },
  { x: -2, y: 1.2, z: -21, reach: 4, warm: 0xffe6a0 },
];
const DIM = new THREE.Color(0x8d86c8).multiplyScalar(0.78);
/** How bright a spot is, as a color to multiply the paint by: moonlight, plus every lamp in sight. */
type LightAt = (x: number, y: number, z: number, out: THREE.Color) => THREE.Color;
function lighting(floor: Floor, lamps: readonly Lamp[]): LightAt {
  const colors = lamps.map((l) => new THREE.Color(l.warm));
  return (x, y, z, out) => {
    out.copy(DIM);
    lamps.forEach((l, i) => {
      const far = Math.hypot(l.x - x, l.y - y, l.z - z);
      if (far > l.reach * 2.2 || floor.wallBetween(x, z, l.x, l.z)) return;
      const strength = 1.15 / (1 + (far / l.reach) ** 2 * 3.2) * (1 - far / (l.reach * 2.2));
      out.r += colors[i]!.r * strength;
      out.g += colors[i]!.g * strength;
      out.b += colors[i]!.b * strength;
    });
    return out;
  };
}

/** Collects boxes and posts into one mesh, each with its own color, lit by the lamps. */
class Boxes {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private color = new THREE.Color();
  private light = new THREE.Color();
  /** Paint that glows by itself ignores the lamps. */
  private bright = false;
  private lightAt: LightAt;

  constructor(lightAt: LightAt) {
    this.lightAt = lightAt;
  }

  private corner([x, y, z]: number[], [nx, ny, nz]: number[]) {
    this.positions.push(x!, y!, z!);
    this.normals.push(nx!, ny!, nz!);
    if (this.bright) this.colors.push(this.color.r, this.color.g, this.color.b);
    else {
      // A little way off the surface, so a wall doesn't stand in its own light.
      const l = this.lightAt(x! + nx! * 0.35, y! + ny! * 0.1, z! + nz! * 0.35, this.light);
      // Sides are a little darker than tops, so corners show.
      const shade = ny! > 0.5 ? 1 : Math.abs(nx!) > 0.7 ? 0.76 : 0.88;
      this.colors.push(this.color.r * l.r * shade, this.color.g * l.g * shade, this.color.b * l.b * shade);
    }
  }

  private face(corners: number[][], normal: number[]) {
    for (const i of [0, 1, 2, 0, 2, 3]) this.corner(corners[i]!, normal);
  }

  /** A box. `cut` splits its long sides into pieces about that long, so lamplight can fade along them. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number, { cut = 0, glow = false } = {}) {
    this.color.set(color);
    this.bright = glow;
    const pieces = (from: number, to: number) => {
      const n = cut > 0 ? Math.max(1, Math.round((to - from) / cut)) : 1;
      return Array.from({ length: n }, (_, i) => [from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n] as const);
    };
    const ups = pieces(y0, y1);
    for (const [a, b] of pieces(x0, x1)) {
      for (const [l, h] of ups) {
        this.face([[a, l, z1], [b, l, z1], [b, h, z1], [a, h, z1]], [0, 0, 1]);
        this.face([[b, l, z0], [a, l, z0], [a, h, z0], [b, h, z0]], [0, 0, -1]);
      }
      this.face([[a, y1, z1], [b, y1, z1], [b, y1, z0], [a, y1, z0]], [0, 1, 0]);
    }
    for (const [a, b] of pieces(z0, z1)) {
      for (const [l, h] of ups) {
        this.face([[x1, l, b], [x1, l, a], [x1, h, a], [x1, h, b]], [1, 0, 0]);
        this.face([[x0, l, a], [x0, l, b], [x0, h, b], [x0, h, a]], [-1, 0, 0]);
      }
    }
  }

  /** A floor tile, facing up. */
  top(x0: number, x1: number, y: number, z0: number, z1: number, color: number) {
    this.color.set(color);
    this.bright = false;
    this.face([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [0, 1, 0]);
  }

  /** A round post, or a drum or a pot: `r1` is how wide it is at the top. */
  post(x: number, z: number, r0: number, r1: number, y0: number, y1: number, color: number, glow = false) {
    this.color.set(color);
    this.bright = glow;
    const sides = 12;
    for (let i = 0; i < sides; i++) {
      const [a, b] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
      const [sa, ca, sb, cb] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b)];
      const normal = [Math.sin((a + b) / 2), 0, Math.cos((a + b) / 2)];
      this.face([[x + sa * r0, y0, z + ca * r0], [x + sb * r0, y0, z + cb * r0], [x + sb * r1, y1, z + cb * r1], [x + sa * r1, y1, z + ca * r1]], normal);
      this.corner([x, y1, z], [0, 1, 0]);
      this.corner([x + sa * r1, y1, z + ca * r1], [0, 1, 0]);
      this.corner([x + sb * r1, y1, z + cb * r1], [0, 1, 0]);
    }
  }

  /** Everything so far as one mesh, with `at` as its middle. */
  mesh(material: THREE.Material, at = { x: 0, z: 0 }): THREE.Mesh {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.translate(-at.x, 0, -at.z);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(at.x, 0, at.z);
    return mesh;
  }
}

/** A wall in the colors of the rooms either side of it. */
function drawWall(b: Boxes, s: Solid, floor: Floor) {
  const across = s.x1 - s.x0 > s.z1 - s.z0;
  const mid = middle(s);
  const cut = { cut: 1.4 };
  // Long walls pass several rooms, so they change color at each.
  const edges = (from: number, to: number, corners: number[]) => [from, ...[...new Set(corners)].filter((n) => n > from && n < to).sort((p, q) => p - q), to];
  if (across) {
    const xs = edges(s.x0, s.x1, floor.rooms.flatMap((r) => (r.id === 'drive' ? [] : [r.x0, r.x1])));
    for (let i = 1; i < xs.length; i++) {
      const [x0, x1] = [xs[i - 1]!, xs[i]!];
      const wall = (z: number) => COLORS[floor.roomAt((x0 + x1) / 2, z).id].wall;
      const south = s.z0 < FRONT ? COLORS.drive.wall : wall(s.z0 - 0.3);
      b.box(x0, x1, 0, s.h, s.z0, mid.z, south, cut);
      b.box(x0, x1, 0, s.h, mid.z, s.z1, wall(s.z1 + 0.3), cut);
    }
    b.box(s.x0, s.x1, 0, 0.3, s.z0 - 0.05, s.z1 + 0.05, TRIM, { cut: 2 });
    b.box(s.x0, s.x1, 1.25, 1.35, s.z0 - 0.03, s.z1 + 0.03, TRIM, { cut: 2 });
  } else {
    const zs = edges(s.z0, s.z1, floor.rooms.flatMap((r) => (r.id === 'drive' ? [] : [r.z0, r.z1])));
    for (let i = 1; i < zs.length; i++) {
      const [z0, z1] = [zs[i - 1]!, zs[i]!];
      const wall = (x: number) => COLORS[floor.roomAt(x, (z0 + z1) / 2).id].wall;
      b.box(s.x0, mid.x, 0, s.h, z0, z1, wall(s.x0 - 0.3), cut);
      b.box(mid.x, s.x1, 0, s.h, z0, z1, wall(s.x1 + 0.3), cut);
    }
    b.box(s.x0 - 0.05, s.x1 + 0.05, 0, 0.3, s.z0, s.z1, TRIM, { cut: 2 });
    b.box(s.x0 - 0.03, s.x1 + 0.03, 1.25, 1.35, s.z0, s.z1, TRIM, { cut: 2 });
  }
}

/** The outside walls you see from indoors, with windows showing the night. */
function drawOutside(b: Boxes, floor: Floor, look: Look) {
  const cut = { cut: 1.4 };
  for (const r of floor.rooms) {
    if (r.id === 'drive') continue;
    if (r.id === 'roof') {
      drawEdge(b, r);
      continue;
    }
    const { wall } = COLORS[r.id];
    if (r.z1 === BACK) b.box(r.x0, r.x1, 0, WALL_HEIGHT, BACK, BACK + WALL, wall, cut);
    if (r.x0 === -WIDE) b.box(-WIDE - WALL, -WIDE, 0, WALL_HEIGHT, r.z0, r.z1, wall, cut);
    if (r.x1 === WIDE) b.box(WIDE, WIDE + WALL, 0, WALL_HEIGHT, r.z0, r.z1, wall, cut);
  }
  const night = (x0: number, x1: number, z0: number, z1: number) => b.box(x0, x1, 1.55, 3.1, z0, z1, 0x3a4a9c, { glow: true });
  for (const x of look.back) {
    b.box(x - 0.95, x + 0.95, 1.4, 3.25, BACK - 0.07, BACK, TRIM);
    night(x - 0.8, x - 0.06, BACK - 0.1, BACK);
    night(x + 0.06, x + 0.8, BACK - 0.1, BACK);
  }
  for (const [side, z] of look.sides) {
    const [x0, x1] = side > 0 ? [WIDE - 0.07, WIDE] : [-WIDE, -WIDE + 0.07];
    b.box(x0, x1, 1.4, 3.25, z - 0.95, z + 0.95, TRIM);
    for (const [a, c] of [[-0.8, -0.06], [0.06, 0.8]]) night(side > 0 ? x0 - 0.03 : x0, side > 0 ? x1 : x1 + 0.03, z + a!, z + c!);
  }
}

/** The rooftop has no walls to the north and east: a low one, strings of lights, and the tops of the pines. */
function drawEdge(b: Boxes, r: { x0: number }) {
  const cut = { cut: 1.4 };
  const [brick, cap] = [0x7a5a78, 0xb8a4b8];
  b.box(r.x0, WIDE + WALL, 0, 0.85, BACK, BACK + WALL, brick, cut);
  b.box(r.x0, WIDE + WALL + 0.1, 0.85, 1, BACK - 0.1, BACK + WALL + 0.1, cap, cut);
  b.box(WIDE, WIDE + WALL, 0, 0.85, -3, BACK, brick, cut);
  b.box(WIDE - 0.1, WIDE + WALL + 0.1, 0.85, 1, -3, BACK, cap, cut);
  const bulbs = [0xffd23d, 0xff7a8a, 0x7fe9cb, 0x8fcfff, 0xffb58c];
  const string = (from: number, to: number, at: (n: number) => [number, number]) => {
    for (const end of [from, to]) b.post(...at(end), 0.07, 0.05, 1, 3.7, INK);
    const many = Math.round((to - from) * 1.6);
    for (let i = 1; i < many; i++) {
      const t = i / many;
      const y = 3.65 - Math.sin(t * Math.PI) * 0.6;
      const [x, z] = at(from + (to - from) * t);
      b.box(x - 0.32, x + 0.32, y + 0.08, y + 0.1, z - 0.02, z + 0.02, INK);
      b.post(x, z, 0.05, 0.09, y - 0.12, y + 0.08, bulbs[i % bulbs.length]!, true);
    }
  };
  const north = BACK + WALL / 2;
  for (const x of [r.x0 + 0.6, r.x0 + 11, r.x0 + 21.4]) string(x, x + 10.2, (n) => [n, north]);
  string(-2.4, 6, (n) => [WIDE + WALL / 2, n]);
  string(6.2, BACK - 0.2, (n) => [WIDE + WALL / 2, n]);
  // Creaky pines, down below and all round.
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    const out = 4 + ((i * 7) % 5) * 1.7;
    const [x, z] = t < 0.62 ? [r.x0 - 4 + (t / 0.62) * 42, BACK + out] : [WIDE + out, BACK + 2 - ((t - 0.62) / 0.38) * 20];
    const top = 1.4 + ((i * 5) % 6) * 0.75;
    for (const [low, high, wide] of [[-5, top - 1.6, 2.6], [-1.5, top - 0.7, 1.9], [top - 2.4, top, 1.2]] as const) b.post(x, z, wide, 0.02, low, high, i % 2 ? 0x2c5a50 : 0x264e4a);
  }
}

function signMaterial(text: string, back = '#2b2238', ink = '#ffe2a0', wide = 512): THREE.MeshBasicMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = wide;
  canvas.height = 128;
  const g = canvas.getContext('2d')!;
  g.fillStyle = back;
  g.fillRect(0, 0, wide, 128);
  g.font = '800 76px "Nunito Variable", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = ink;
  g.fillText(text, wide / 2, 70, wide - 40);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map });
}

/** The top of a doorway (the wall above it, its frame and its signs), which hides when it's in the camera's way. */
interface DoorTop { door: Door; group: THREE.Group }

/** A frame round each doorway, wall above it, and signs naming the room beyond. */
function drawDoors(b: Boxes, group: THREE.Group, paint: THREE.Material, floor: Floor, light: LightAt, look: Look): DoorTop[] {
  const { doors, rooms } = floor;
  const roomAt = (x: number, z: number) => floor.roomAt(x, z);
  const signs = new Map(rooms.map((r) => [r.id, signMaterial(r.name)]));
  const shape = new THREE.PlaneGeometry(2.4, 0.6);
  return doors.map((d) => {
    const half = d.wide / 2;
    const out = WALL / 2 + 0.07;
    const above = new Boxes(light);
    const top = new THREE.Group();
    /** `from` and `to` run along the wall, and `w0` and `w1` through it. */
    const piece = (to: Boxes, from: number, till: number, w0: number, w1: number, y0: number, y1: number, color: number) => (d.across
      ? to.box(d.x + from, d.x + till, y0, y1, d.z + w0, d.z + w1, color, { cut: 1.4 })
      : to.box(d.x + w0, d.x + w1, y0, y1, d.z + from, d.z + till, color, { cut: 1.4 }));
    for (const side of [-1, 1]) {
      const [dx, dz] = d.across ? [0, side] : [side, 0];
      const outdoors = d.z === FRONT && side < 0;
      // Each side of the wall above is in its own room's color.
      piece(above, -half, half, Math.min(0, side * (WALL / 2)), Math.max(0, side * (WALL / 2)), DOOR_HEIGHT, WALL_HEIGHT,
        COLORS[outdoors ? 'drive' : roomAt(d.x + dx, d.z + dz).id].wall);
      const sign = outdoors
        ? new THREE.Mesh(new THREE.PlaneGeometry(4.8, 0.7), signMaterial(look.sign, '#2b2238', '#ffcf70', 896))
        : new THREE.Mesh(shape, signs.get(roomAt(d.x - dx, d.z - dz).id)!);
      sign.position.set(d.x + dx * (WALL / 2 + 0.05), 3.62, d.z + dz * (WALL / 2 + 0.05));
      sign.rotation.y = Math.atan2(dx, dz);
      top.add(sign);
    }
    piece(b, -half - 0.2, -half + 0.05, -out, out, 0, DOOR_HEIGHT, TRIM);
    piece(b, half - 0.05, half + 0.2, -out, out, 0, DOOR_HEIGHT, TRIM);
    piece(above, -half - 0.2, half + 0.2, -out, out, DOOR_HEIGHT, DOOR_HEIGHT + 0.2, TRIM);
    top.add(above.mesh(paint));
    group.add(top);
    return { door: d, group: top };
  });
}

/** One piece of furniture. Everything stays inside its box, so what you see is what you bump into. */
function drawFurniture(b: Boxes, s: Solid) {
  const { x0, x1, z0, z1, h } = s;
  const { x, z } = middle(s);
  const slab = (y0: number, y1: number, grow: number, color: number) => b.box(x0 - grow, x1 + grow, y0, y1, z0 - grow, z1 + grow, color);
  const wide = x1 - x0 >= z1 - z0;
  /** A box measured along the furniture's long side (`a`) and across it (`w`), from its middle. */
  const at = (a0: number, a1: number, w0: number, w1: number, y0: number, y1: number, color: number, glow = false) => (wide
    ? b.box(x + a0, x + a1, y0, y1, z + w0, z + w1, color, { glow })
    : b.box(x + w0, x + w1, y0, y1, z + a0, z + a1, color, { glow }));
  const long = Math.max(x1 - x0, z1 - z0) / 2;
  const deep = Math.min(x1 - x0, z1 - z0) / 2;
  switch (s.kind) {
    case 'desk':
      at(-long, long, -deep, deep, h - 0.12, h, DARK_WOOD);
      at(-long + 0.1, long - 0.1, -deep + 0.08, deep - 0.08, 0, h - 0.12, WOOD);
      for (let i = -1; i <= 1; i++) for (const side of [-1, 1]) at(i * long * 0.6 - long * 0.24, i * long * 0.6 + long * 0.24, side * (deep - 0.06) - 0.04, side * (deep - 0.06) + 0.04, 0.2, h - 0.3, 0xa06c40);
      b.post(x - 0.5, z, 0.09, 0.12, h, h + 0.12, GOLD);
      at(0.2, 0.7, -0.2, 0.2, h, h + 0.08, 0x5a8f9a);
      break;
    case 'clock':
      slab(0, 0.35, 0, DARK_WOOD);
      slab(0.35, h - 0.35, -0.14, WOOD);
      slab(h - 0.35, h, 0, DARK_WOOD);
      for (const side of [-1, 1]) {
        b.box(x - 0.36, x + 0.36, 1.65, 2.35, z + side * 0.47 - 0.02, z + side * 0.47 + 0.02, CREAM);
        b.box(x - 0.03, x + 0.03, 1.98, 2.28, z + side * 0.5 - 0.02, z + side * 0.5 + 0.02, INK);
        b.box(x - 0.03, x + 0.2, 1.97, 2.03, z + side * 0.5 - 0.02, z + side * 0.5 + 0.02, INK);
        b.box(x - 0.2, x + 0.2, 0.5, 1.45, z + side * 0.47 - 0.02, z + side * 0.47 + 0.02, 0x3a2618);
        b.box(x - 0.09, x + 0.09, 0.7, 0.88, z + side * 0.5 - 0.02, z + side * 0.5 + 0.02, GOLD);
      }
      break;
    case 'luggage':
      at(-long, 0.1, -deep, deep, 0, 0.75, 0x9c5a3a);
      at(0.15, long, -deep + 0.1, deep - 0.1, 0, 0.95, 0x3f7f8c);
      at(-long + 0.2, 0, -deep + 0.15, deep - 0.2, 0.75, 1.25, 0xc9a24a);
      at(-long + 0.4, -0.3, -deep + 0.35, deep - 0.4, 1.25, h, 0xb0506a);
      for (const a of [-0.85, -0.35]) at(a, a + 0.1, -deep - 0.01, deep + 0.01, 0, 0.76, INK);
      break;
    case 'plant': {
      b.post(x, z, 0.36, 0.5, 0, 0.6, 0xc06a42);
      b.post(x, z, 0.43, 0.43, 0.6, 0.64, 0x4a3426);
      const r = deep;
      for (let i = 0; i < 9; i++) {
        const angle = i * 2.4;
        const out = r * (0.25 + (i % 3) * 0.22);
        const [lx, lz, top] = [x + Math.sin(angle) * out, z + Math.cos(angle) * out, h - (i % 3) * 0.28];
        b.box(lx - 0.17, lx + 0.17, 0.62, top, lz - 0.17, lz + 0.17, LEAF[i % 3]!);
      }
      break;
    }
    case 'sofa':
    case 'armchair': {
      const color = s.kind === 'sofa' ? 0xc25b6e : 0x5b82c2;
      const pale = s.kind === 'sofa' ? 0xd9798a : 0x7b9cd6;
      at(-long, long, -deep, deep, 0.08, 0.5, color);
      at(-long, long, deep - 0.4, deep, 0.5, h, color);
      for (const side of [-1, 1]) at(side > 0 ? long - 0.32 : -long, side > 0 ? long : -long + 0.32, -deep, deep, 0.5, 0.82, color);
      const seats = s.kind === 'sofa' ? 3 : 1;
      const span = (long * 2 - 0.72) / seats;
      for (let i = 0; i < seats; i++) at(-long + 0.36 + i * span + 0.03, -long + 0.36 + (i + 1) * span - 0.03, -deep + 0.02, deep - 0.42, 0.5, 0.64, pale);
      break;
    }
    case 'cabinet':
      slab(0, 0.12, 0, DARK_WOOD);
      slab(0.12, h - 0.1, -0.04, WOOD);
      slab(h - 0.1, h, 0, DARK_WOOD);
      for (const side of [-1, 1]) {
        for (const half of [-1, 1]) {
          at(half * long * 0.48 - long * 0.42, half * long * 0.48 + long * 0.42, side * (deep - 0.03) - 0.03, side * (deep - 0.03) + 0.03, 0.25, h - 0.25, 0xa8744a);
          at(half * 0.12 - 0.04, half * 0.12 + 0.04, side * deep - 0.04, side * deep + 0.04, h * 0.5, h * 0.5 + 0.12, GOLD);
        }
      }
      break;
    case 'wardrobe':
      slab(0, h - 0.18, -0.05, 0x7a4b6a);
      slab(h - 0.18, h, 0, 0x5c3650);
      for (const side of [-1, 1]) {
        for (const half of [-1, 1]) {
          at(half * long * 0.47 - long * 0.4, half * long * 0.47 + long * 0.4, side * (deep - 0.04) - 0.03, side * (deep - 0.04) + 0.03, 0.2, h - 0.35, 0x95627f);
          at(half * 0.1 - 0.04, half * 0.1 + 0.04, side * deep - 0.05, side * deep + 0.05, 1.15, 1.35, GOLD);
        }
      }
      break;
    case 'bookcase': {
      at(-long, long, -deep, deep, 0, 0.12, DARK_WOOD);
      at(-long, long, -deep, deep, h - 0.1, h, DARK_WOOD);
      at(-long, long, -0.05, 0.05, 0.1, h - 0.1, DARK_WOOD);
      for (const side of [-1, 1]) at(side > 0 ? long - 0.1 : -long, side > 0 ? long : -long + 0.1, -deep, deep, 0.1, h - 0.1, DARK_WOOD);
      const books = [0xc0503a, 0x3f7fb0, 0x5a9a5a, 0xd9a83a, 0x8a5ab0, 0xd97a4a, 0x4a9a9a];
      for (let shelf = 0; shelf < 4; shelf++) {
        const y = 0.12 + shelf * 0.6;
        at(-long, long, -deep, deep, y + 0.5, y + 0.58, WOOD);
        for (let i = 0, a = -long + 0.14; a < long - 0.3; i++) {
          const thick = 0.12 + ((i * 7 + shelf * 3) % 4) * 0.045;
          at(a, a + thick, -deep + 0.08, deep - 0.08, y, y + 0.3 + ((i * 5 + shelf) % 4) * 0.05, books[(i * 3 + shelf * 2) % books.length]!);
          a += thick + 0.02;
        }
      }
      break;
    }
    case 'globe':
      b.post(x, z, 0.5, 0.3, 0, 0.2, DARK_WOOD);
      b.post(x, z, 0.09, 0.09, 0.2, 0.5, GOLD);
      [[0.3, 0.6], [0.6, 0.78], [0.78, 0.8], [0.78, 0.6], [0.6, 0.28]].forEach(([r0, r1], i) => b.post(x, z, r0!, r1!, 0.5 + i * 0.24, 0.74 + i * 0.24, 0x4a90c0));
      for (const [dx, dz, y] of [[0.5, 0.42, 0.95], [-0.62, 0.3, 1.1], [0.1, -0.72, 0.9], [-0.25, 0.62, 0.75]]) b.box(x + dx! - 0.18, x + dx! + 0.18, y!, y! + 0.32, z + dz! - 0.16, z + dz! + 0.16, 0x6fb35c);
      break;
    case 'pingpong':
      at(-long, long, -deep, deep, h - 0.24, h - 0.16, 0x2f7f5a);
      at(-long, long, -0.03, 0.03, h - 0.16, h - 0.15, CREAM);
      at(-0.03, 0.03, -deep, deep, h - 0.16, h, CREAM);
      for (const a of [-1, 1]) for (const w of [-1, 1]) at(a * (long - 0.3) - 0.08, a * (long - 0.3) + 0.08, w * (deep - 0.25) - 0.08, w * (deep - 0.25) + 0.08, 0, h - 0.24, INK);
      at(-1.4, -1.05, 0.2, 0.5, h - 0.16, h - 0.12, 0xd0483e);
      break;
    case 'arcade':
      at(-long, long, -deep, deep, 0, 0.9, 0x5a3a9c);
      at(-long, long, -deep, deep - 0.35, 0.9, h, 0x6a48b0);
      at(-long + 0.1, long - 0.1, deep - 0.4, deep - 0.3, 1.05, 1.75, 0x70e0ff, true);
      at(-0.1, 0.1, deep - 0.32, deep - 0.28, 1.2, 1.5, 0xff6a9c, true);
      at(-long, long, deep - 0.4, deep - 0.25, 1.85, h, 0xffd23d, true);
      for (const a of [-0.6, -0.2, 0.2, 0.6]) at(a - 0.07, a + 0.07, deep - 0.25, deep - 0.1, 0.9, 0.96, a < 0 ? 0xff5a4a : 0x5ae06a, true);
      break;
    case 'toybox':
      slab(0, h - 0.25, -0.04, 0xd99a3a);
      slab(h - 0.25, h - 0.1, 0, 0xc0503a);
      at(-0.7, -0.3, -0.25, 0.25, h - 0.1, h, 0x5a9ad0);
      at(0.1, 0.6, -0.3, 0.15, h - 0.1, h, 0x6ab35c);
      for (const side of [-1, 1]) for (const a of [-0.6, 0, 0.6]) at(a - 0.12, a + 0.12, side * deep - 0.03, side * deep + 0.03, 0.2, 0.5, a ? 0xf4e9c8 : 0xc0503a);
      break;
    case 'piano':
      at(-long, long, -deep + 0.55, deep, 0.1, h, INK);
      at(-long, long, -deep, -deep + 0.6, 0.1, 0.8, INK);
      at(-long + 0.15, long - 0.15, -deep + 0.04, -deep + 0.42, 0.8, 0.86, CREAM);
      for (let i = 0; i < 12; i++) if (i % 7 !== 2 && i % 7 !== 6) at(-long + 0.32 + i * 0.2, -long + 0.42 + i * 0.2, -deep + 0.2, -deep + 0.42, 0.86, 0.9, 0x111018);
      at(-0.4, 0.4, -deep + 0.5, -deep + 0.56, 0.95, 1.35, CREAM);
      at(-long, long, -deep + 0.45, deep, h - 0.08, h, 0x3d3350);
      break;
    case 'drum':
      b.post(x, z, 0.95, 0.95, 0.1, h - 0.1, 0xc0503a);
      b.post(x, z, 1, 1, 0.1, 0.25, GOLD);
      b.post(x, z, 1, 1, h - 0.25, h - 0.05, GOLD);
      b.post(x, z, 0.92, 0.92, h - 0.05, h, CREAM);
      break;
    case 'washers':
      for (let i = 0; i < 3; i++) {
        const a = -long + 0.05 + (i * (long * 2)) / 3;
        const to = a + (long * 2) / 3 - 0.1;
        at(a, to, -deep, deep, 0, h, 0xe9eef0);
        at((a + to) / 2 - 0.42, (a + to) / 2 + 0.42, -deep - 0.02, -deep + 0.03, 0.2, 0.95, 0x9fb0b8);
        at((a + to) / 2 - 0.32, (a + to) / 2 + 0.32, -deep - 0.04, -deep + 0.03, 0.29, 0.86, [0x3a6fa0, 0x57b0c0, 0x3a6fa0][i]!);
        at(a + 0.1, a + 0.3, -deep - 0.03, -deep + 0.03, 1.05, 1.18, 0xff8a5a, true);
      }
      break;
    case 'hamper':
      b.post(x, z, 0.82, 0.98, 0, h - 0.3, 0xcaa56a);
      for (const y of [0.25, 0.6]) b.post(x, z, 0.93, 0.96, y, y + 0.1, 0xa8834a);
      b.box(x - 0.6, x + 0.1, h - 0.35, h - 0.05, z - 0.5, z + 0.4, 0xf4f1ea);
      b.box(x - 0.1, x + 0.6, h - 0.35, h, z - 0.3, z + 0.6, 0x7fb0e0);
      break;
    case 'table':
      at(-long, long, -deep, deep, h - 0.12, h, 0xd9d2c0);
      for (const a of [-1, 1]) at(a * (long - 0.2) - 0.1, a * (long - 0.2) + 0.1, -deep + 0.1, deep - 0.1, 0, h - 0.12, 0x9fb0b8);
      at(-1.1, -0.4, -0.4, 0.4, h, h + 0.35, 0xf0a0b8);
      at(0.1, 0.8, -0.4, 0.4, h, h + 0.22, 0xa0d0f0);
      break;
    case 'dining': {
      // A round table with a cloth down to the floor, and chairs tucked in under it.
      for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
        const [cx, cz] = [x + dx * (long - 0.34), z + dz * (long - 0.34)];
        b.box(cx - 0.28, cx + 0.28, 0, 0.5, cz - 0.28, cz + 0.28, WOOD);
        b.box(cx + dx * 0.24 - (dx ? 0.05 : 0.28), cx + dx * 0.24 + (dx ? 0.05 : 0.28), 0.5, h + 0.05, cz + dz * 0.24 - (dz ? 0.05 : 0.28), cz + dz * 0.24 + (dz ? 0.05 : 0.28), DARK_WOOD);
      }
      b.post(x, z, 0.92, 0.84, 0, h - 0.04, 0xf4ece0);
      b.post(x, z, 0.86, 0.86, h - 0.04, h, 0xc0504a);
      b.post(x, z, 0.07, 0.05, h, h + 0.22, GOLD);
      b.post(x, z, 0.035, 0.02, h + 0.22, h + 0.34, 0xffd070, true);
      break;
    }
    case 'cart':
      for (const a of [-1, 1]) for (const w of [-1, 1]) at(a * (long - 0.14) - 0.05, a * (long - 0.14) + 0.05, w * (deep - 0.12) - 0.05, w * (deep - 0.12) + 0.05, 0, h, GOLD);
      for (const [y, icing] of [[0.35, 0xf0a0b8], [0.85, 0xfff0c8]] as const) {
        at(-long, long, -deep, deep, y, y + 0.07, 0xb5784a);
        for (const a of [-0.65, 0, 0.65]) {
          b.post(x + (wide ? a : 0), z + (wide ? 0 : a), 0.25, 0.25, y + 0.07, y + 0.27, a ? icing : 0x7a4630);
          b.post(x + (wide ? a : 0), z + (wide ? 0 : a), 0.05, 0.05, y + 0.27, y + 0.34, 0xe0483e);
        }
      }
      break;
    case 'stove':
      at(-long, long, -deep, deep - 0.05, 0, h - 0.06, 0x5a6270);
      at(-long, long, -deep, deep, h - 0.06, h, 0x2f3440);
      at(-long, long, -deep, -deep + 0.12, h, h + 0.35, 0x7a828e);
      for (const a of [-1, 1]) {
        at(a * long * 0.5 - 0.75, a * long * 0.5 + 0.75, deep - 0.06, deep, 0.15, 0.75, 0x23262e);
        at(a * long * 0.5 - 0.55, a * long * 0.5 + 0.55, deep - 0.03, deep + 0.01, 0.28, 0.6, 0xff9a40, true);
        for (const da of [-0.4, 0.4]) b.post(x + 0.05, z + a * long * 0.5 + da, 0.25, 0.25, h, h + 0.03, da < 0 ? 0xff6a3a : 0x15171c, da < 0);
      }
      b.post(x + 0.05, z - long * 0.5 - 0.4, 0.3, 0.32, h + 0.03, h + 0.4, TIN);
      b.post(x + 0.05, z + long * 0.5 + 0.4, 0.26, 0.26, h + 0.03, h + 0.25, 0xc05a3a);
      break;
    case 'counter':
      at(-long + 0.08, long - 0.08, -deep + 0.1, deep - 0.1, 0, h - 0.1, 0x7fa8a0);
      at(-long, long, -deep, deep, h - 0.1, h, 0xe6dcc4);
      for (const side of [-1, 1]) for (const a of [-1.8, -0.6, 0.6, 1.8]) at(a - 0.5, a + 0.5, side * (deep - 0.08) - 0.03, side * (deep - 0.08) + 0.03, 0.15, h - 0.2, 0x94bcb4);
      // Pies cooling, and a loaf.
      for (const a of [-0.55, 0.1]) {
        b.post(x + a, z - 0.35, 0.26, 0.3, h, h + 0.09, TIN);
        b.post(x + a, z - 0.35, 0.28, 0.2, h + 0.09, h + 0.18, a < 0 ? 0xd99a4a : 0xf6ead0);
      }
      at(-0.4, 0.3, 0.25, 0.5, h, h + 0.18, 0xb5743a);
      break;
    case 'fridge':
      slab(0, h, -0.02, 0xdfe8ec);
      b.box(x1 - 0.05, x1, 0.1, 1.45, z0 + 0.08, z1 - 0.08, 0xf2f7f8);
      b.box(x1 - 0.05, x1, 1.53, h - 0.08, z0 + 0.08, z1 - 0.08, 0xf2f7f8);
      for (const [low, high] of [[0.9, 1.35], [1.6, 1.95]] as const) b.box(x1 - 0.02, x1 + 0.04, low, high, z0 + 0.16, z0 + 0.22, 0x8a96a0);
      b.box(x1, x1 + 0.02, 1.75, 1.95, z + 0.1, z + 0.35, 0xffd23d);
      b.box(x1, x1 + 0.02, 1.05, 1.2, z + 0.2, z + 0.4, 0xff8fb0);
      break;
    case 'bed': {
      // The head is at the wall end.
      const quilt = [0xc0607a, 0x5a8fd0, 0x7a6ab8, 0x6aa06a, 0xd0963a][Math.abs(Math.round(x)) % 5]!;
      at(-long, long, -deep, deep, 0.12, 0.4, WOOD);
      at(-long + 0.06, long - 0.12, -deep + 0.05, deep - 0.05, 0.4, 0.62, CREAM);
      at(-long + 0.03, long * 0.35, -deep, deep, 0.4, 0.7, quilt);
      at(long * 0.18, long * 0.35, -deep - 0.01, deep + 0.01, 0.62, 0.74, 0xfff2dc);
      for (const side of deep > 1.1 ? [-1, 1] : [0]) at(long * 0.48, long * 0.84, side * deep * 0.48 - 0.42, side * deep * 0.48 + 0.42, 0.62, 0.82, 0xffffff);
      at(long - 0.14, long, -deep, deep, 0.12, h + 0.35, DARK_WOOD);
      at(-long, -long + 0.1, -deep, deep, 0.12, 0.8, DARK_WOOD);
      break;
    }
    case 'tub':
      for (const a of [-1, 1]) for (const w of [-1, 1]) at(a * (long - 0.35) - 0.09, a * (long - 0.35) + 0.09, w * (deep - 0.2) - 0.09, w * (deep - 0.2) + 0.09, 0, 0.2, GOLD);
      at(-long + 0.05, long - 0.05, -deep + 0.05, deep - 0.05, 0.18, h - 0.1, 0xf4f4f0);
      at(-long, long, -deep, deep, h - 0.14, h, 0xffffff);
      at(-long + 0.16, long - 0.16, -deep + 0.16, deep - 0.16, h - 0.02, h + 0.02, 0x7fd0e8);
      for (const [a, w, r] of [[-0.5, 0.1, 0.22], [-0.15, -0.2, 0.17], [0.3, 0.2, 0.2], [0.6, -0.1, 0.14]] as const) b.post(x + (wide ? a : w), z + (wide ? w : a), r, r * 0.6, h + 0.02, h + 0.16, 0xffffff);
      at(long - 0.22, long - 0.08, -0.06, 0.06, h, h + 0.4, GOLD);
      break;
    case 'harp':
      b.box(x - 0.62, x + 0.62, 0, 0.18, z - 0.4, z + 0.4, DARK_WOOD);
      b.box(x - 0.62, x - 0.46, 0.18, h, z - 0.09, z + 0.09, GOLD);
      b.box(x + 0.44, x + 0.62, 0.18, 1.35, z - 0.14, z + 0.14, GOLD);
      b.box(x - 0.62, x + 0.15, h - 0.18, h, z - 0.09, z + 0.09, GOLD);
      b.box(x + 0.05, x + 0.45, h - 0.45, h - 0.22, z - 0.09, z + 0.09, GOLD);
      b.box(x + 0.32, x + 0.62, 1.3, h - 0.42, z - 0.09, z + 0.09, GOLD);
      for (let i = 0; i < 7; i++) b.box(x - 0.36 + i * 0.11, x - 0.345 + i * 0.11, 0.18, h - 0.18 - Math.max(0, i - 4) * 0.13, z - 0.01, z + 0.01, CREAM);
      break;
    case 'buffet':
      at(-long + 0.06, long - 0.06, -deep + 0.06, deep - 0.06, 0, h - 0.05, 0xf4ece0);
      at(-long, long, -deep, deep, h - 0.08, h, 0xe9dcc0);
      for (const side of [-1, 1]) for (let i = 0; i < 6; i++) at(-long + 0.35 + i * 0.66 - 0.2, -long + 0.35 + i * 0.66 + 0.2, side * (deep - 0.05) - 0.02, side * (deep - 0.05) + 0.02, h - 0.34, h - 0.08, i % 2 ? 0xb85080 : 0x8f6fb8);
      // A wobbly jelly, a big cake and a punch bowl.
      b.post(x, z + 0.1, 0.34, 0.2, h, h + 0.42, 0xe04a6a);
      for (const [r, y] of [[0.42, 0], [0.3, 0.24], [0.17, 0.48]] as const) b.post(x, z + 1.35, r, r, h + y, h + y + 0.24, y === 0.24 ? 0xf0a0b8 : 0xfff6e6);
      b.post(x, z - 0.6, 0.2, 0.3, h, h + 0.25, 0xbfe0ea);
      break;
    case 'trunk':
      at(-long, long, -deep, deep, 0, h * 0.62, 0x9c6238);
      at(-long, long, -deep, deep, h * 0.66, h, 0xb0733f);
      at(-long + 0.03, long - 0.03, -deep + 0.03, deep - 0.03, h * 0.62, h * 0.66, INK);
      for (const a of [-0.62, 0.62]) at(a * long - 0.09, a * long + 0.09, -deep - 0.02, deep + 0.02, 0, h + 0.02, DARK_WOOD);
      for (const side of [-1, 1]) at(-0.14, 0.14, side * deep - 0.04, side * deep + 0.04, h * 0.5, h * 0.78, GOLD);
      at(-0.3, 0.12, -deep * 0.4, deep * 0.3, h, h + 0.01, 0x5a9fd8);
      break;
    case 'boxes': {
      const [card, tape] = [0xc69a66, 0xe6cfa4];
      for (const [bx, bz, w, y0, y1] of [[-0.28, 0.1, 0.7, 0, 0.75], [0.5, -0.3, 0.48, 0, 0.6], [0.45, 0.6, 0.38, 0, 0.45], [-0.3, 0.05, 0.52, 0.75, 1.3], [-0.2, 0.1, 0.36, 1.3, h]] as const) {
        b.box(x + bx - w, x + bx + w, y0, y1 - 0.01, z + bz - w, z + bz + w, card);
        b.box(x + bx - 0.07, x + bx + 0.07, y0, y1, z + bz - w - 0.01, z + bz + w + 0.01, tape);
      }
      b.box(x - 0.75, x - 0.35, 0.3, 0.55, z - 0.62, z - 0.6, 0xe0483e);
      break;
    }
    case 'horse':
      // On its rockers, looking along +a.
      for (const side of [-1, 1]) {
        at(-long + 0.25, long - 0.25, side * 0.34 - 0.05, side * 0.34 + 0.05, 0, 0.1, 0xc0503a);
        for (const end of [-1, 1]) at(end * (long - 0.2) - 0.18, end * (long - 0.2) + 0.18, side * 0.34 - 0.05, side * 0.34 + 0.05, 0.08, 0.22, 0xc0503a);
        for (const a of [-0.42, 0.38]) at(a - 0.07, a + 0.07, side * 0.24 - 0.07, side * 0.24 + 0.07, 0.1, 0.65, CREAM);
      }
      at(-0.6, 0.55, -0.27, 0.27, 0.6, 1.02, CREAM);
      at(0.34, 0.66, -0.17, 0.17, 0.9, h - 0.05, CREAM);
      at(0.42, 0.95, -0.15, 0.15, h - 0.4, h - 0.08, CREAM);
      at(0.24, 0.38, -0.08, 0.08, 0.95, h, 0x8a4a2a);
      at(-0.8, -0.58, -0.07, 0.07, 0.5, 0.98, 0x8a4a2a);
      at(-0.24, 0.2, -0.3, 0.3, 1, 1.08, 0x5a7fd0);
      for (const side of [-1, 1]) at(0.62, 0.7, side * 0.15 - 0.01, side * 0.15 + 0.01, h - 0.26, h - 0.17, INK);
      break;
    case 'rack': {
      const clothes = [0xd0483e, 0x5a8fd0, 0xe0b23c, 0x6ab35c, 0x9a5ab8, 0xf0a0b8, 0x3f9a9a, 0xf4ece0];
      for (const a of [-1, 1]) {
        at(a * (long - 0.1) - 0.05, a * (long - 0.1) + 0.05, -0.05, 0.05, 0, h, GOLD);
        at(a * (long - 0.1) - 0.05, a * (long - 0.1) + 0.05, -deep, deep, 0, 0.1, GOLD);
      }
      at(-long + 0.1, long - 0.1, -0.04, 0.04, h - 0.08, h, GOLD);
      for (let i = 0; i < 11; i++) {
        const a = -long + 0.35 + i * ((long * 2 - 0.7) / 10);
        const low = 0.3 + ((i * 5) % 4) * 0.17;
        at(a - 0.1, a + 0.1, -deep * 0.62, deep * 0.62, h - 0.6, h - 0.14, clothes[(i * 3) % clothes.length]!);
        at(a - 0.11, a + 0.11, -deep * 0.8, deep * 0.8, low, h - 0.58, clothes[(i * 3) % clothes.length]!);
      }
      break;
    }
    case 'planter':
      at(-long, long, -deep, deep, 0, 0.5, WOOD);
      at(-long + 0.1, long - 0.1, -deep + 0.1, deep - 0.1, 0.5, 0.54, 0x4a3426);
      for (let i = 0; i < Math.round(long * 7); i++) {
        const a = -long + 0.32 + ((i * 0.37) % 1) * 0.2 + (i * (long * 2 - 0.7)) / Math.round(long * 7);
        const w = (deep - 0.3) * Math.sin(i * 2.4);
        const top = 0.8 + ((i * 7) % 4) * 0.1;
        at(a - 0.13, a + 0.13, w - 0.13, w + 0.13, 0.5, top, LEAF[i % 3]!);
        if (i % 2) at(a - 0.07, a + 0.07, w - 0.07, w + 0.07, top - 0.04, top + 0.09, [0xff6a5a, 0xffd23d, 0xff9ccc][i % 3]!);
      }
      break;
    case 'chimney':
      slab(0, h - 0.5, -0.12, 0xa0584a);
      for (let y = 0.35; y < h - 0.5; y += 0.42) slab(y, y + 0.04, -0.1, 0xc88a78);
      slab(h - 0.5, h - 0.25, 0, 0xb5685a);
      for (const a of [-0.42, 0.42]) {
        b.post(x + a, z, 0.26, 0.32, h - 0.25, h + 0.35, 0xd07a50);
        b.post(x + a, z, 0.22, 0.22, h + 0.35, h + 0.37, 0xff9a50, true);
      }
      break;
    case 'tank': {
      // A wooden water tank on legs, with a pointed lid.
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) b.box(x + dx * 1.1 - 0.12, x + dx * 1.1 + 0.12, 0, 0.9, z + dz * 1.1 - 0.12, z + dz * 1.1 + 0.12, INK);
      b.box(x - 1.35, x + 1.35, 0.8, 0.95, z - 1.35, z + 1.35, DARK_WOOD);
      b.post(x, z, 1.4, 1.34, 0.95, h - 0.1, 0x9a6a44);
      for (const y of [1.2, 1.95, 2.7]) b.post(x, z, 1.42, 1.41, y, y + 0.1, TIN);
      b.post(x, z, 1.5, 0.05, h - 0.1, h + 0.8, 0x5b3a66);
      break;
    }
    case 'coop':
      // Where the pigeons live.
      at(-long + 0.05, long - 0.05, -deep + 0.1, deep - 0.1, 0.35, h - 0.25, 0x6f9ab0);
      for (const a of [-1, 1]) at(a * (long - 0.25) - 0.08, a * (long - 0.25) + 0.08, -deep + 0.15, deep - 0.15, 0, 0.35, DARK_WOOD);
      at(-long, long, -deep, deep, h - 0.25, h - 0.05, 0x5b3a66);
      at(-long, long, -deep, -deep + 0.2, 0.75, 0.82, CREAM);
      for (const a of [-1.4, -0.47, 0.47, 1.4]) {
        at(a - 0.24, a + 0.24, -deep + 0.07, -deep + 0.12, 0.82, 1.3, 0x1f1a2c);
        if (a === 0.47) continue;
        at(a - 0.13, a + 0.13, -deep + 0.02, -deep + 0.32, 0.84, 1.06, 0xa8b0c0);
        at(a - 0.07, a + 0.07, -deep, -deep + 0.14, 1.04, 1.2, 0x8890a8);
        at(a - 0.02, a + 0.02, -deep - 0.05, -deep, 1.08, 1.12, 0xffa03a);
      }
      for (const a of [-0.8, 0.3, 0.75]) {
        at(a - 0.12, a + 0.18, -0.1, 0.12, h - 0.05, h + 0.16, 0xb8c0cc);
        at(a + 0.12, a + 0.25, -0.05, 0.07, h + 0.12, h + 0.27, 0x8890a8);
      }
      break;
    case 'stand':
      slab(0, 0.1, 0, DARK_WOOD);
      slab(0.1, h - 0.08, -0.16, 0x8f6aa8);
      slab(h - 0.08, h, 0, TRIM);
      break;
    case 'fireplace':
      b.box(x0, x1 - 0.35, 0, h, z0 + 0.3, z1 - 0.3, 0xa0584a);
      b.box(x0, x1, 0, 1.6, z0, z0 + 0.7, 0xb5685a);
      b.box(x0, x1, 0, 1.6, z1 - 0.7, z1, 0xb5685a);
      b.box(x0, x1 + 0.1, 1.6, 1.8, z0 - 0.05, z1 + 0.05, TRIM);
      b.box(x0, x1 - 0.3, 0, 1.6, z0 + 0.7, z1 - 0.7, 0x241a20);
      [[-0.5, 0.6], [-0.1, 0.95], [0.35, 0.7]].forEach(([dz, top], i) => b.box(x0 + 0.5, x0 + 0.95, 0.15, top!, z + dz! - 0.18, z + dz! + 0.18, [0xff8a3a, 0xffc04a, 0xff6a3a][i]!, { glow: true }));
      b.box(x0 + 0.4, x0 + 1, 0, 0.18, z - 0.8, z + 0.8, DARK_WOOD);
      break;
  }
}

/** The crew's van: secondhand, hand-painted, with a colander tied on the roof. */
function drawVan(b: Boxes, group: THREE.Group) {
  const { x0, x1, z0, z1, h } = van;
  const { x, z } = middle(van);
  const [teal, cream, plum] = [0x2f9c98, 0xf4e3b5, 0x6d3f86];
  b.box(x0, x1, 0.4, 1.25, z0, z1, teal, { cut: 1.2 });
  b.box(x0 + 0.9, x1, 1.25, h - 0.15, z0 + 0.06, z1 - 0.06, cream, { cut: 1.2 });
  b.box(x0 + 0.95, x1, h - 0.15, h, z0, z1, plum, { cut: 1.2 });
  b.box(x0, x1, 1.2, 1.3, z0 - 0.02, z1 + 0.02, plum, { cut: 1.2 });
  // The windshield and side windows (the front is at the west end), headlights and bumpers.
  b.box(x0 + 0.86, x0 + 0.92, 1.35, 2.1, z0 + 0.25, z1 - 0.25, 0x8fd0f0, { glow: true });
  for (const side of [z0 + 0.03, z1 - 0.03]) b.box(x0 + 1.15, x0 + 2, 1.4, 2.05, side - 0.05, side + 0.05, 0x8fd0f0, { glow: true });
  for (const dz of [-0.8, 0.8]) b.box(x0 - 0.04, x0 + 0.02, 0.75, 1, z + dz - 0.15, z + dz + 0.15, 0xfff2b0, { glow: true });
  b.box(x0 - 0.1, x0, 0.4, 0.6, z0, z1, TIN);
  // The back is open, showing the shelf where the ghosts go.
  b.box(x1 - 0.02, x1 + 0.03, 0.55, 2.1, z0 + 0.25, z1 - 0.25, 0x2a1f45, { glow: true });
  b.box(x1, x1 + 0.05, 1.2, 1.28, z0 + 0.25, z1 - 0.25, GOLD);
  // Painted splotches and a star on each side.
  for (const side of [z0 - 0.02, z1 + 0.02]) {
    for (const [dx, y, size, color] of [[-1.5, 0.8, 0.16, 0xffd23d], [0.4, 0.75, 0.13, 0xff8fb0], [1.7, 0.85, 0.15, 0xffd23d]] as const) {
      b.box(x + dx - size, x + dx + size, y - size, y + size, side - 0.02, side + 0.02, color);
    }
  }
  // The colander, upside down on the roof.
  b.post(x + 0.7, z, 0.75, 0.62, h, h + 0.2, TIN);
  b.post(x + 0.7, z, 0.62, 0.2, h + 0.2, h + 0.5, TIN);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const [hx, hz] = [x + 0.7 + Math.sin(angle) * 0.66, z + Math.cos(angle) * 0.66];
    b.box(hx - 0.05, hx + 0.05, h + 0.08, h + 0.18, hz - 0.05, hz + 0.05, INK);
  }

  const rubber = new THREE.MeshLambertMaterial({ color: 0x23202c });
  const hub = new THREE.MeshLambertMaterial({ color: 0xf4e3b5 });
  const wheel = new THREE.CylinderGeometry(0.44, 0.44, 0.26, 18).rotateX(Math.PI / 2);
  const cap = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 12).rotateX(Math.PI / 2);
  for (const wx of [x0 + 0.95, x1 - 0.95]) {
    for (const wz of [z0 + 0.05, z1 - 0.05]) {
      for (const [shape, material] of [[wheel, rubber], [cap, hub]] as const) {
        const mesh = new THREE.Mesh(shape, material);
        mesh.position.set(wx, 0.44, wz);
        group.add(mesh);
      }
    }
  }
  const name = signMaterial('Boo Patrol', '#f4e3b5', '#6d3f86');
  for (const side of [-1, 1]) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), name);
    sign.position.set(x + 0.95, 1.75, side > 0 ? z1 - 0.03 : z0 + 0.03);
    sign.rotation.y = side > 0 ? 0 : Math.PI;
    group.add(sign);
  }
}
const TIN = 0xc3ccd6;

/** The front of the hotel, the driveway, its hedges and the road. */
function drawDrive(b: Boxes, floor: Floor) {
  for (const s of floor.solids) {
    if (s.kind !== 'hedge') continue;
    b.box(s.x0, s.x1, 0, s.h, s.z0, s.z1, 0x2f6a48, { cut: 1.6 });
    // Bumps along the top of the edge you see.
    const edge = s.x0 < 0 ? s.x1 : s.x0;
    for (let i = 0; i < 7; i++) b.box(edge - 0.45, edge + 0.45, s.h - 0.2, s.h + 0.2 + (i % 3) * 0.12, s.z0 + 0.3 + i * 1.5, s.z0 + 1.3 + i * 1.5, LEAF[i % 3]!);
  }
  // A path to the door, in stepping stones.
  for (let i = 0; i < 6; i++) b.box(-0.9 + (i % 2) * 0.3, 0.9 + (i % 2) * 0.3, 0, 0.03, -17.5 - i * 1.15, -16.7 - i * 1.15, 0x7d7a92);
  for (const x of [-3.6, 3.6]) {
    b.post(x, FRONT - 0.7, 0.09, 0.07, 0, 2.4, INK);
    b.post(x, FRONT - 0.7, 0.2, 0.26, 2.4, 2.85, 0xffe6a0, true);
  }
  // Lit windows, and the hotel's name over the door.
  for (const x of [-7, 7]) {
    b.box(x - 1.1, x + 1.1, 1.3, 3.2, FRONT - WALL / 2 - 0.08, FRONT - WALL / 2, TRIM);
    b.box(x - 0.95, x - 0.05, 1.45, 3.05, FRONT - WALL / 2 - 0.12, FRONT - WALL / 2, 0xffc868, { glow: true });
    b.box(x + 0.05, x + 0.95, 1.45, 3.05, FRONT - WALL / 2 - 0.12, FRONT - WALL / 2, 0xffc868, { glow: true });
  }
  for (const side of [-1, 1]) b.box(Math.min(side * 2.5, side * WIDE), Math.max(side * 2.5, side * WIDE), WALL_HEIGHT, WALL_HEIGHT + 0.25, FRONT - WALL / 2 - 0.15, FRONT + WALL / 2, 0x5b3a66, { cut: 2 });
  b.box(-DRIVE, DRIVE, 0, 0.7, ROAD - 0.3, ROAD, 0x6a5a80, { cut: 2 });
}

/** One of the lamps, chairs and plants that stand about. An `odd` one is a ghost, and not quite right. */
function drawProp(b: Boxes, kind: PropKind, x: number, z: number, odd: boolean) {
  switch (kind) {
    case 'lamp':
      b.post(x, z, 0.26, 0.22, 0, 0.08, INK);
      b.post(x, z, 0.04, 0.04, 0.08, 1.75, INK);
      // Its shade is on upside down.
      if (odd) b.post(x, z, 0.24, 0.42, 1.55, 2, 0xffd8f0, true);
      else b.post(x, z, 0.42, 0.24, 1.55, 2, 0xffd890, true);
      break;
    case 'chair': {
      const color = odd ? 0x9a5a50 : WOOD;
      // One leg short of a full set.
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], ...(odd ? [] : [[1, 1]])]) b.box(x + dx! * 0.3 - 0.05, x + dx! * 0.3 + 0.05, 0, 0.55, z + dz! * 0.3 - 0.05, z + dz! * 0.3 + 0.05, DARK_WOOD);
      b.box(x - 0.38, x + 0.38, 0.55, 0.64, z - 0.38, z + 0.38, color);
      b.box(x - 0.32, x + 0.32, 0.64, 0.7, z - 0.32, z + 0.32, odd ? 0x7f6fc0 : 0xc0504a);
      for (const side of [-1, 1]) b.box(x + side * 0.3 - 0.05, x + side * 0.3 + 0.05, 0.64, 1.45 + (odd && side > 0 ? 0.16 : 0), z + 0.28, z + 0.38, DARK_WOOD);
      b.box(x - 0.36, x + 0.36, 1.05, 1.4, z + 0.3, z + 0.37, color);
      break;
    }
    case 'plant':
      b.post(x, z, 0.28, 0.4, 0, 0.5, odd ? 0x8a6ac0 : 0xc06a42);
      b.post(x, z, 0.34, 0.34, 0.5, 0.54, 0x4a3426);
      for (let i = 0; i < 7; i++) {
        const [lx, lz] = [x + Math.sin(i * 2.4) * (0.08 + (i % 3) * 0.1), z + Math.cos(i * 2.4) * (0.08 + (i % 3) * 0.1)];
        b.box(lx - 0.11, lx + 0.11, 0.52, 1.5 - (i % 3) * 0.25, lz - 0.11, lz + 0.11, odd ? [0x3f9a8a, 0x57b3a5, 0x2f7d74][i % 3]! : LEAF[i % 3]!);
      }
      break;
  }
}
/** How high up a pretender's eyes are. */
const EYES: Record<PropKind, number> = { lamp: 1.78, chair: 1.22, plant: 1.1 };

const mixAt = (a: number, b: number, t: number) => a + (b - a) * t;

/** A piece of furniture to fall out of the sky, with its middle at 0. It's lit as if by the moon. */
const FALLING: Record<DropKind, [wide: number, deep: number, high: number]> = {
  sofa: [2.6, 1.2, 1.1], armchair: [1.5, 1.5, 1.2], tub: [2.4, 1.4, 0.95], wardrobe: [1.9, 1.1, 2.3], drum: [1.9, 1.9, 1.3], toybox: [2, 1.3, 1],
};
export function createFurniture(kind: DropKind): THREE.Mesh {
  const b = new Boxes((_x, _y, _z, out) => out.setRGB(1.05, 1.02, 1.12));
  drawFurniture(b, box(kind, 0, 0, ...FALLING[kind]));
  return b.mesh(new THREE.MeshBasicMaterial({ vertexColors: true }));
}

/** The lights flicker: once in a while when all's calm, and a lot when the hotel is scared. Seconds between, and how far they dip. */
const FLICKER_EVERY: [number, number] = [13, 3.5];
const FLICKER_DIP: [number, number] = [0.16, 0.36];
/** One flicker: when each dip starts, how long it lasts, and how deep it is. Two dips, so it never strobes. */
const DIPS = [[0, 0.1, 0.7], [0.36, 0.2, 1]] as const;

export interface World {
  floor: Floor;
  group: THREE.Group;
  /** Stands the lamps, chairs and plants where they are now. The ghosts among them breathe, and peek. */
  setOut(props: readonly PropView[], time: number, camera: { x: number; z: number }): void;
  /** Shakes the hiding places a beam is flushing a ghost out of. */
  shake(which: readonly number[], time: number): void;
  /** Flickers the lights. `scare` is from 0 to 1. */
  flicker(scare: number, time: number): void;
  /** Hides hanging lamps and the tops of doorways that would come between the camera and you. */
  clearView(camera: { x: number; z: number }, you: { x: number; z: number }): void;
}

export function createWorld(floor: Floor): World {
  const look = LOOKS.get(floor)!;
  const light = lighting(floor, [...look.lamps, ...OUTSIDE]);
  const group = new THREE.Group();
  const paint = new THREE.MeshBasicMaterial({ vertexColors: true });
  const b = new Boxes(light);
  // The floors, in tiles of a meter.
  for (let x = -WIDE; x < WIDE; x++) {
    for (let z = ROAD; z < BACK; z++) {
      const room = floor.roomAt(x + 0.5, z + 0.5);
      if (room.id === 'drive' && Math.abs(x + 0.5) > DRIVE) continue;
      const size = room.id === 'laundry' || room.id === 'kitchen' ? 1 : 2;
      b.top(x, x + 1, 0, z, z + 1, COLORS[room.id].floor[(Math.floor(x / size) + Math.floor(z / size)) & 1]!);
    }
  }
  // Rugs, cut up so the lamplight fades across them.
  for (const [x0, x1, z0, z1, edge, color] of look.rugs) {
    for (let x = x0; x < x1; x++) {
      for (let z = z0; z < z1; z++) {
        const rim = x === x0 || z === z0 || x + 1 >= x1 || z + 1 >= z1;
        b.top(x, Math.min(x1, x + 1), 0.015, z, Math.min(z1, z + 1), rim ? edge : color);
      }
    }
  }
  for (const s of floor.walls) drawWall(b, s, floor);
  drawOutside(b, floor, look);
  const tops = drawDoors(b, group, paint, floor, light, look);
  drawDrive(b, floor);
  drawVan(b, group);
  for (const s of floor.solids) if (s.kind === 'fireplace' || s.kind === 'stand') drawFurniture(b, s);
  // The lamps themselves: shades hanging from cords indoors, or standing in corners.
  // (The biggest room's light is the chandelier, which can break: see models.ts.)
  const hanging = look.hanging.map(([x, z]) => {
    const lamp = new Boxes(light);
    lamp.post(x, z, 0.45, 0.16, 3.25, 3.6, 0xffe2a0, true);
    lamp.post(x, z, 0.02, 0.02, 3.6, 5.2, INK);
    const mesh = lamp.mesh(paint);
    group.add(mesh);
    return { x, z, mesh };
  });
  for (const [x, z] of look.standing) {
    b.post(x, z, 0.22, 0.18, 0, 0.08, INK);
    b.post(x, z, 0.04, 0.04, 0.08, 1.9, INK);
    b.post(x, z, 0.34, 0.2, 1.8, 2.25, 0xffd890, true);
  }
  group.add(b.mesh(paint));

  const hiding = floor.hides.map((s) => {
    const one = new Boxes(light);
    drawFurniture(one, s);
    const mesh = one.mesh(paint, middle(s));
    group.add(mesh);
    return mesh;
  });

  /** Each lamp, chair or plant that's been put out so far, by where and what it is. */
  const props = new Map<string, { mesh: THREE.Mesh; eyes: THREE.Group | null; nook: number }>();
  const white = new THREE.MeshBasicMaterial({ color: 0xfff6c0 });
  const black = new THREE.MeshBasicMaterial({ color: 0x1b1430 });
  const ball = new THREE.SphereGeometry(1, 10, 8);
  function makeProp({ nook, kind, odd }: PropView) {
    const { x, z } = middle(floor.nooks[nook]!);
    const one = new Boxes(light);
    drawProp(one, kind, x, z, odd);
    const mesh = one.mesh(paint, { x, z });
    group.add(mesh);
    let eyes: THREE.Group | null = null;
    if (odd) {
      eyes = new THREE.Group();
      eyes.position.y = EYES[kind];
      for (const side of [-1, 1]) {
        for (const [material, size, out] of [[white, 0.075, 0.42], [black, 0.038, 0.475]] as const) {
          const eye = new THREE.Mesh(ball, material);
          eye.scale.set(size, size * 1.2, 0.04);
          eye.position.set(side * 0.11, 0, out);
          eyes.add(eye);
        }
      }
      mesh.add(eyes);
    }
    return { mesh, eyes, nook };
  }

  // Stars, a big moon, and something soft to light the people and the ghosts by.
  const stars = new THREE.BufferGeometry();
  const spots = Array.from({ length: 260 }, (_, i) => {
    const angle = i * 2.399;
    const up = 0.12 + ((i * 37) % 100) / 100 * 1.3;
    return [Math.sin(angle) * Math.cos(up) * 120, Math.sin(up) * 120, Math.cos(angle) * Math.cos(up) * 120];
  });
  stars.setAttribute('position', new THREE.Float32BufferAttribute(spots.flat(), 3));
  group.add(new THREE.Points(stars, new THREE.PointsMaterial({ color: 0xcfd4ff, size: 2, sizeAttenuation: false, fog: false })));
  const moonBall = new THREE.Mesh(new THREE.SphereGeometry(7, 20, 14), new THREE.MeshBasicMaterial({ color: 0xfff3cf, fog: false }));
  moonBall.position.set(-55, 60, 80);
  const sky = new THREE.HemisphereLight(0xe6dcff, 0x6a5070, 2.3);
  const moon = new THREE.DirectionalLight(0xfff0d8, 1.3);
  moon.position.set(-12, 30, -14);
  group.add(moonBall, sky, moon);

  const shudder = (mesh: THREE.Object3D, on: boolean, time: number) => {
    mesh.rotation.z = on ? Math.sin(time * 42) * 0.05 : 0;
    mesh.rotation.y = on ? Math.sin(time * 31) * 0.04 : 0;
    mesh.position.y = on ? Math.abs(Math.sin(time * 26)) * 0.1 : 0;
  };
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let flickerAt = -1;
  return {
    floor,
    group,
    flicker(scare, time) {
      if (still) return;
      if (flickerAt < 0 || time > flickerAt + 1) flickerAt = time + mixAt(...FLICKER_EVERY, scare) * (0.5 + Math.random());
      let dim = 0;
      for (const [at, lasts, deep] of DIPS) {
        const t = (time - flickerAt - at) / lasts;
        if (t > 0 && t < 1) dim = Math.sin(t * Math.PI) * deep;
      }
      const bright = 1 - dim * mixAt(...FLICKER_DIP, scare);
      paint.color.setScalar(bright);
      sky.intensity = 2.3 * (0.4 + bright * 0.6);
    },
    setOut(list, time, camera) {
      for (const one of props.values()) one.mesh.visible = false;
      for (const p of list) {
        const key = `${p.nook} ${p.kind} ${p.odd}`;
        let one = props.get(key);
        if (!one) props.set(key, one = makeProp(p));
        one.mesh.visible = true;
        if (!one.eyes) continue;
        // Real furniture doesn't breathe, and doesn't open its eyes every few seconds for a look.
        const breath = Math.sin(time * 1.9 + p.nook) * 0.035;
        one.mesh.scale.set(1 - breath, 1 + breath, 1 - breath);
        const peek = (time + p.nook * 1.3) % 4.2;
        one.eyes.visible = peek < 0.7;
        one.eyes.scale.y = Math.min(1, peek * 8, Math.max(0.05, (0.7 - peek) * 8));
        one.eyes.rotation.y = Math.atan2(camera.x - one.mesh.position.x, camera.z - one.mesh.position.z);
      }
    },
    shake(which, time) {
      hiding.forEach((mesh, i) => shudder(mesh, which.includes(i), time));
      for (const { mesh, nook } of props.values()) if (mesh.visible) shudder(mesh, which.includes(floor.hides.length + nook), time);
    },
    clearView(camera, you) {
      for (const lamp of hanging) lamp.mesh.visible = Math.hypot(lamp.x - camera.x, lamp.z - camera.z) > 4;
      for (const { door, group: top } of tops) {
        // The camera is on the other side of the wall, looking at you through this doorway.
        const [from, to, wall] = door.across ? [camera.z, you.z, door.z] : [camera.x, you.x, door.x];
        const t = (wall - from) / (to - from || 1e-9);
        const passes = door.across ? mixAt(camera.x, you.x, t) - door.x : mixAt(camera.z, you.z, t) - door.z;
        top.visible = !(t > -0.12 && t < 1 && Math.abs(passes) < door.wide / 2 + 1);
      }
    },
  };
}

/** Frees everything a scene put on the graphics card. */
export function disposeAll(root: THREE.Object3D): void {
  root.traverse((node) => {
    const { geometry, material } = node as Partial<THREE.Mesh>;
    geometry?.dispose();
    for (const m of material ? [material].flat() : []) {
      (m as THREE.MeshLambertMaterial).map?.dispose();
      m.dispose();
    }
  });
}
