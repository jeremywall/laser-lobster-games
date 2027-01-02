import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { cladMaterial } from './cladding.ts';
import { CRATE_SIZE } from './disguise.ts';
import { litMaterial } from './lighting.ts';
import { bevelBox, Clay, coat, of, surface } from './sculpt.ts';
import type { Coat, Sculpture } from './sculpt.ts';
import type { Vec } from './shapes.ts';

/**
 * The high-poly props, and the bits that go on buildings: windows, doors, gutters, chimneys. Each
 * is modeled once, full and lighter, and world.ts stands copies of it all over the map.
 *
 * Two kinds of thing are in here:
 *
 * - **Stand-ins** take the simple one's place up close: crates, cars, rocks, logs, fences, benches,
 *   trash cans, ducks and a cabin's logs, and the stones and boards of a foundation. They fill the same space.
 * - **Trim** goes on a wall or roof that's drawn either way. It's thin, so it never looks like
 *   cover, and it never leaves a gap.
 *
 * They face +z, stand on y = 0, and are at the size they are on the map. A color that starts with
 * `dye` is multiplied by the copy's own, such as a car's paint.
 */

// --- The material ---

let mapSurface: THREE.MeshStandardMaterial | null = null;
/**
 * The one material of everything here. As `clayMaterial`, the color, the finish and what it's made of are
 * on the shape's corners; on top of that each copy can have its own color where it's dyed. Without the
 * materials' pictures, wood and stone show a plain grain, worked out for each pixel.
 */
export function mapMaterial(): THREE.MeshStandardMaterial {
  return mapSurface ??= cladMaterial(litMaterial({ vertexColors: true }), true);
}

/** Fills in which corners take the copy's color. */
function dyed({ shape, named }: Sculpture): THREE.BufferGeometry {
  const dye = new Float32Array(shape.getAttribute('position').count);
  const colors = shape.getAttribute('color');
  const color = new THREE.Color();
  for (const { name, from, count } of named) {
    color.set(name.slice(3) || '#ffffff');
    dye.fill(1, from, from + count);
    for (let i = from; i < from + count; i++) colors.setXYZ(i, color.r, color.g, color.b);
  }
  shape.setAttribute('dye', new THREE.BufferAttribute(dye, 1));
  return shape;
}

// --- Coats and grain ---

/** How much wood, bark and stone show their grain (see `Clay.grain`). It also says what the bits are made of, if their coat doesn't. */
const WOOD = 0.3;
const BARK = 0.5;
const STONE = -0.16;

const DARK = of('plastic', 0x2a2c30, 0.6, 0.2);
const IRON = of('metal', 0x33363b, 0.5, 0.6);
const STEEL = of('metal', 0xc2c8cd, 0.3, 0.85);
const RUBBER = of('rubber', 0x1a1a1b, 0.9);
const BRASS = of('metal', 0xd9b23a, 0.3, 0.8);
const WHITE = of('timber', 0xf3f0e8, 0.6);
const PANE = of('glass', 0x31485a, 0.08, 0.3);
const CREAM_STONE = of('stone', 0xd7d0c2, 0.85);
const LAMP_LIT = of('glass', 0xffe9a8, 0.4, 0, 1.4);

/** Puts bits on a wall: x runs along it to the right as you face it, y up, and z out from it. */
function onWall(c: Clay, x0: number, z0: number, yaw: number) {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const at = ([x, y, z]: Vec): Vec => [x0 + x * cos + z * sin, y, z0 - x * sin + z * cos];
  return {
    at,
    block(paint: Coat, spot: Vec, size: Vec, [tx, ty, tz]: Vec = [0, 0, 0], bevel?: number) {
      c.block(paint, at(spot), size, [tx, yaw + ty, tz], bevel);
    },
    /** A plain box, for what's too thin to see its edges. */
    box(paint: Coat, spot: Vec, size: Vec) {
      c.add(new THREE.BoxGeometry(...size), paint, at(spot), [1, 1, 1], [0, yaw, 0]);
    },
    ball(paint: Coat, spot: Vec, size: Vec) {
      c.ball(paint, at(spot), size, [0, yaw, 0]);
    },
    /** A round rod: `lie` 'x' along the wall, 'y' up it or 'z' out from it. */
    rod(paint: Coat, spot: Vec, radius: number, length: number, lie: 'x' | 'y' | 'z' = 'y', sides?: number) {
      const g = new THREE.CylinderGeometry(radius, radius, length, sides ?? Math.max(5, Math.round(c.sides(radius) * 0.6)));
      if (lie === 'x') g.rotateZ(Math.PI / 2);
      if (lie === 'z') g.rotateX(Math.PI / 2);
      c.add(g.rotateY(yaw), paint, at(spot));
    },
  };
}
type Wall = ReturnType<typeof onWall>;

// --- Bits of buildings ---

/** A sash window in a wall: frame, bars, sill and top, over the painted glass. `w` and `h` are the glass. */
function sash(c: Clay, wall: Wall, x: number, y: number, w: number, h: number, frame: Coat, sill: Coat, thick = 0.09, glass = false): void {
  const out = 0.05;
  if (glass) wall.block(PANE, [x, y, 0.015], [w, h, 0.03]);
  for (const s of [-1, 1]) {
    wall.block(frame, [x + s * (w / 2 + thick / 2), y, out], [thick, h + thick * 2, 0.12]);
    wall.block(frame, [x, y + s * (h / 2 + thick / 2), out], [w, thick, 0.12]);
  }
  wall.box(frame, [x, y, 0.035], [0.05, h, 0.07]);
  wall.box(frame, [x, y, 0.04], [w, 0.06, 0.08]);
  wall.block(sill, [x, y - h / 2 - thick - 0.05, 0.1], [w + 0.44, 0.1, 0.24]);
  if (c.fine) for (const s of [-1, 1]) wall.block(sill, [x + s * (w / 2 + 0.02), y - h / 2 - thick - 0.16, 0.07], [0.09, 0.13, 0.14]);
}

/** A shutter, folded back against the wall, with slats. */
function shutter(c: Clay, wall: Wall, x: number, y: number, w: number, h: number, paint: Coat): void {
  const t = 0.055;
  wall.block(paint, [x, y, 0.03], [w - 0.04, h - 0.04, 0.03]);
  for (const s of [-1, 1]) {
    wall.block(paint, [x + s * (w / 2 - t / 2), y, 0.045], [t, h, 0.07]);
    wall.block(paint, [x, y + s * (h / 2 - t / 2), 0.045], [w - t * 2, t, 0.07]);
  }
  wall.block(paint, [x, y, 0.045], [w - t * 2, t, 0.07]);
  const slats = c.fine ? 14 : 0;
  for (let i = 0; i < slats; i++) {
    const sy = y - h / 2 + t + ((i + 0.5) / slats) * (h - t * 2);
    wall.block(paint, [x, sy, 0.05], [w - t * 2, 0.07, 0.012], [-0.5, 0, 0]);
  }
  if (c.fine) for (const s of [-1, 1]) wall.block(IRON, [x, y + s * h * 0.34, 0.085], [w * 0.5, 0.03, 0.012]);
}

/** A paneled door with a frame, hinges and a round handle. `y` is where its foot is and `z` how far out its face is. */
function door(c: Clay, wall: Wall, x: number, z: number, w: number, h: number, paint: Coat, frame: Coat, handle: Coat): void {
  wall.block(paint, [x, h / 2, z], [w, h, 0.08]);
  for (const s of [-1, 1]) wall.block(frame, [x + s * (w / 2 + 0.07), h / 2 + 0.05, z + 0.02], [0.14, h + 0.1, 0.16]);
  wall.block(frame, [x, h + 0.08, z + 0.02], [w + 0.34, 0.16, 0.2]);
  for (const [py, ph] of [[h * 0.24, h * 0.32], [h * 0.68, h * 0.4]] as const) {
    for (const s of [-1, 1]) {
      wall.block(paint, [x + s * w * 0.23, py, z + 0.045], [w * 0.34, ph, 0.05], [0, 0, 0], 0.024);
      if (c.fine) wall.block(paint, [x + s * w * 0.23, py, z + 0.07], [w * 0.22, ph - w * 0.12, 0.03], [0, 0, 0], 0.013);
    }
  }
  wall.rod(handle, [x + w * 0.4, h * 0.47, z + 0.09], 0.02, 0.1, 'z');
  wall.ball(handle, [x + w * 0.4, h * 0.47, z + 0.15], [0.045, 0.045, 0.035]);
  wall.block(handle, [x + w * 0.4, h * 0.45, z + 0.045], [0.075, 0.2, 0.015]);
  if (c.fine) for (const hy of [0.16, 0.5, 0.84]) wall.rod(IRON, [x - w / 2, h * hy, z + 0.05], 0.02, 0.13);
}

/** A little lantern on a bracket. */
function lantern(c: Clay, wall: Wall, x: number, y: number, z = 0): void {
  wall.block(IRON, [x, y + 0.02, z + 0.02], [0.09, 0.2, 0.03]);
  wall.rod(IRON, [x, y + 0.13, z + 0.08], 0.014, 0.14, 'z');
  wall.block(LAMP_LIT, [x, y, z + 0.13], [0.1, 0.17, 0.1]);
  wall.block(IRON, [x, y + 0.1, z + 0.13], [0.16, 0.04, 0.16]);
  wall.block(IRON, [x, y - 0.1, z + 0.13], [0.13, 0.03, 0.13]);
  if (c.fine) for (const sx of [-1, 1]) for (const sz of [-1, 1]) wall.block(IRON, [x + sx * 0.05, y, z + 0.13 + sz * 0.05], [0.016, 0.18, 0.016]);
}

/** Two steps up to a door, with a thin iron rail on each side. Too low to hide behind. */
function steps(c: Clay, wall: Wall, x: number, z: number, w: number, paint: Coat): void {
  c.grain = STONE;
  wall.block(paint, [x, 0.09, z + 0.19], [w, 0.18, 0.38], [0, 0, 0], 0.025);
  wall.block(paint, [x, 0.04, z + 0.4], [w + 0.16, 0.08, 0.36], [0, 0, 0], 0.02);
  c.grain = 0;
  for (const s of [-1, 1]) {
    const rx = x + s * (w / 2 + 0.02);
    for (const [rz, h] of [[z + 0.1, 0.92], [z + 0.52, 0.76]] as const) wall.rod(IRON, [rx, h / 2, rz], 0.016, h, 'y', 6);
    wall.block(IRON, [rx, 0.86, z + 0.3], [0.036, 0.03, 0.56], [0.35, 0, 0]);
    if (c.fine) wall.ball(IRON, [rx, 0.76, z + 0.58], [0.032, 0.032, 0.032]);
  }
}

/** Office windows are painted 2 by 2 on a tile 7 units square (see `officeWall`). This is one, seen from outside, its middle at 0. */
const officeWindow = (c: Clay): void => {
  const wall = onWall(c, 0, 0, 0);
  const frame = of('plastic', 0x3f4043, 0.5, 0.3);
  const stone = of('stone', 'dye', 0.85);
  sash(c, wall, 0, 0, 1.91, 2.3, frame, stone, 0.085);
  wall.block(stone, [0, 1.36, 0.06], [2.36, 0.2, 0.16]);
  if (c.fine) wall.block(stone, [0, 1.4, 0.1], [0.24, 0.28, 0.2], [0, 0, 0]);
};

/** A shop's front, one tile of it: 7 across and 3.5 high (see `shopFront`), its foot at y = 0. */
const shopTile = (c: Clay): void => {
  const wall = onWall(c, 0, 0, 0);
  const trim = of('plastic', 0x3a3b3e, 0.5, 0.3);
  const stone = of('stone', 'dye', 0.85);
  const px = 7 / 512;
  const y = (n: number) => 3.5 * (1 - n / 512);
  for (const s of [-1, 1]) {
    const [x, w] = [s * (256 - 119) * px, 196 * px];
    const [low, high] = [y(490), y(64)];
    for (const e of [-1, 1]) wall.block(trim, [x + e * w / 2, (low + high) / 2, 0.05], [0.1, high - low, 0.12]);
    wall.block(trim, [x, high, 0.05], [w + 0.1, 0.1, 0.12]);
    wall.block(trim, [x, high - 0.52, 0.035], [w, 0.05, 0.07]);
    wall.block(trim, [x, (low + high) / 2 - 0.25, 0.035], [0.05, high - low - 0.5, 0.07]);
    // A paneled ledge under the glass.
    c.grain = STONE;
    wall.block(stone, [x, low, 0.09], [w + 0.2, 0.09, 0.22]);
    wall.block(stone, [x, low / 2, 0.04], [w + 0.06, low, 0.08]);
    c.grain = 0;
  }
  // Pillars at each end, and the door.
  c.grain = STONE;
  for (const s of [-1, 1]) {
    wall.block(stone, [s * 3.5, 1.62, 0.05], [0.42, 3.24, 0.12], [0, 0, 0], 0.03);
    wall.block(stone, [s * 3.5, 0.16, 0.08], [0.52, 0.32, 0.2], [0, 0, 0], 0.03);
    wall.block(stone, [s * 3.5, 3.16, 0.08], [0.52, 0.16, 0.2], [0, 0, 0], 0.03);
  }
  wall.block(stone, [0, 0.05, 0.2], [1.3, 0.1, 0.4], [0, 0, 0], 0.02);
  c.grain = 0;
  const [dh, dw] = [y(98), 0.94];
  for (const s of [-1, 1]) wall.block(trim, [s * (dw / 2), dh / 2, 0.06], [0.11, dh, 0.14]);
  wall.block(trim, [0, dh, 0.06], [dw + 0.2, 0.12, 0.16]);
  wall.block(trim, [0, 0.28, 0.04], [dw, 0.4, 0.07]);
  wall.block(trim, [0, 2.1, 0.04], [dw, 0.07, 0.08]);
  wall.rod(BRASS, [0.28, 1.2, 0.12], 0.02, 0.55);
  for (const s of [-1, 1]) wall.rod(BRASS, [0.28, 1.2 + s * 0.22, 0.08], 0.014, 0.09, 'z');
  lantern(c, wall, 0.78, 2.45);
};

/** A length of stone along the top of a wall, 1 long: the joints between them show. */
const copingStone = (c: Clay): void => {
  c.grain = STONE;
  c.block(coat('dye', 0.85), [0, 0, 0], [0.985, 0.16, 0.46], [0, 0, 0], 0.03);
};
/** The little blocks under a shop's ledge, 1 apart. */
const ledgeBlock = (c: Clay): void => {
  c.grain = STONE;
  c.block(coat('dye', 0.85), [0, -0.09, 0], [0.24, 0.18, 0.3], [0, 0, 0], 0.03);
};
/** The low wall round a square map, 3 along: a cap with joints, on a wall that's drawn anyway. */
const edgeStone = (c: Clay): void => {
  c.grain = STONE;
  const stone = coat(0xc4beb2, 0.9);
  c.block(stone, [0, 1.12, 0], [2.97, 0.12, 1.16], [0, 0, 0], 0.03);
  c.block(stone, [0, 0.07, 0], [2.99, 0.14, 1.1], [0, 0, 0], 0.03);
  if (c.fine) for (const x of [-0.75, 0.75]) for (const s of [-1, 1]) c.block(coat(0xbab4a8, 0.9), [x, 0.6, s * 0.49], [1.42, 0.8, 0.05], [0, 0, 0], 0.02);
};
/** A drainpipe, 1 high: it's stretched to the wall it's on. */
const drainpipe = (c: Clay): void => {
  const wall = onWall(c, 0, 0, 0);
  wall.rod(of('paint', 0x55595e, 0.5, 0.5), [0, 0.5, 0.09], 0.065, 1, 'y', c.fine ? 12 : 7);
  for (const y of [0.12, 0.37, 0.62, 0.87]) wall.block(of('paint', 0x44474b, 0.5, 0.5), [0, y, 0.07], [0.19, 0.012, 0.15]);
};

/** The air conditioner on some office roofs, 3 by 2.4 and 1.6 high. */
const airCon = (c: Clay): void => {
  const shell = of('paint', 0x8f969c, 0.5, 0.4);
  const dark = of('paint', 0x3a3f44, 0.7, 0.2);
  c.block(shell, [0, 0.84, 0], [3, 1.44, 2.4], [0, 0, 0], 0.06);
  for (const x of [-1.2, 1.2]) c.block(dark, [x, 0.06, 0], [0.2, 0.12, 2.3]);
  for (const s of [-1, 1]) {
    c.block(dark, [0, 0.85, s * 1.2], [2.5, 1.05, 0.02]);
    for (let i = 0; i < (c.fine ? 11 : 5); i++) c.block(shell, [0, 0.4 + (i / (c.fine ? 10 : 4)) * 0.9, s * 1.215], [2.5, 0.05, 0.06], [s * 0.5, 0, 0]);
  }
  c.pipe(dark, [0.6, 1.58, 0], 0.62, 0.55, 0.12);
  for (let i = 0; i < 5; i++) c.block(dark, [0.6, 1.575, 0], [1.08, 0.02, 0.13], [0.25, (i / 5) * Math.PI, 0]);
  if (c.fine) for (const x of [-1.42, 1.42]) for (const y of [0.25, 1.45]) for (const s of [-1, 1]) c.rod(STEEL, [x, y, s * 1.205], 0.03, 0.02, [Math.PI / 2, 0, 0]);
};

/** A Suburbs house's walls, 10 by 10 and 4 high: windows with shutters, doors front and back, corner boards, a stone foot and a chimney. */
const houseWalls = (c: Clay): void => {
  const shut = of('timber', 0x494b4d, 0.7);
  const wood = of('timber', 0x6b4a32, 0.65);
  const [x3, w, h] = [10 / 3, 1.3, 1.875];
  for (let side = 0; side < 4; side++) {
    const yaw = (side * Math.PI) / 2;
    const wall = onWall(c, Math.sin(yaw) * 5, Math.cos(yaw) * 5, yaw);
    for (const x of [-x3, 0, x3]) {
      if (x === 0 && side % 2 === 0) continue;
      sash(c, wall, x, 2.25, w, h, WHITE, WHITE, 0.1);
      wall.block(WHITE, [x, 3.33, 0.07], [w + 0.4, 0.12, 0.18]);
      for (const s of [-1, 1]) shutter(c, wall, x + s * 0.93, 2.25, 0.36, 2.04, shut);
    }
    if (side % 2 === 0) {
      // The door, in a white surround with a window over it.
      wall.block(WHITE, [0, 1.65, 0.04], [2.28, 3.3, 0.08], [0, 0, 0], 0.02);
      door(c, wall, 0, 0.1, 1.2, 2.2, wood, WHITE, BRASS);
      wall.block(PANE, [0, 2.72, 0.075], [1.3, 0.62, 0.05]);
      for (const s of [-1, 1]) wall.block(WHITE, [s * 0.24, 2.72, 0.1], [0.05, 0.62, 0.07]);
      for (const s of [-1, 1]) {
        wall.block(WHITE, [s * 1.0, 1.6, 0.1], [0.2, 3.1, 0.14], [0, 0, 0], 0.03);
        wall.block(WHITE, [s * 1.0, 0.16, 0.12], [0.28, 0.32, 0.2], [0, 0, 0], 0.03);
      }
      wall.block(WHITE, [0, 3.28, 0.18], [2.5, 0.16, 0.4], [0, 0, 0], 0.04);
      wall.block(WHITE, [0, 3.16, 0.13], [2.36, 0.1, 0.28]);
      lantern(c, wall, 1.42, 2.1);
      steps(c, wall, 0, 0.08, 1.5, CREAM_STONE);
    }
    // White boards up the corners.
    for (const s of [-1, 1]) wall.block(WHITE, [s * 4.92, 2, 0.03], [0.2, 4, 0.07]);
    wall.block(WHITE, [0, 3.9, 0.03], [9.7, 0.2, 0.07]);
    c.grain = STONE;
    const stones = c.fine ? 9 : 1;
    for (let i = 0; i < stones; i++) {
      const long = 10.1 / stones;
      const x = -5.05 + long * (i + 0.5);
      if (stones > 1 && side % 2 === 0 && Math.abs(x) < 0.6) continue;
      wall.block(coat(0xa9a396, 0.9), [x, 0.14, 0.03], [long - (stones > 1 ? 0.025 : 0), 0.28, 0.1], [0, 0, 0], 0.03);
    }
    c.grain = 0;
  }
  // The chimney: courses of stone, a cap and two pots.
  c.grain = STONE;
  const stone = of('stone', 0xf3f0e8, 0.85);
  if (c.fine) {
    for (let i = 0; i < 9; i++) c.block(stone, [3, 4.15 + i * 0.29, 0], [1.06 - (i % 2) * 0.03, 0.27, 1.06 - (i % 2) * 0.03], [0, 0, 0], 0.03);
  } else c.block(stone, [3, 5.3, 0], [1.04, 2.6, 1.04], [0, 0, 0], 0.04);
  c.block(stone, [3, 6.66, 0], [1.24, 0.14, 1.24], [0, 0, 0], 0.03);
  c.block(stone, [3, 6.78, 0], [1.1, 0.1, 1.1], [0, 0, 0], 0.03);
  c.grain = 0;
  for (const z of [-0.24, 0.24]) {
    c.turn(of('stone', 0xb5653a, 0.8), [[0.17, 6.8], [0.14, 7.1], [0.18, 7.12, 0.01], [0.18, 7.18, 0.01], [0.12, 7.18], [0.12, 6.95]], [3, 0, z]);
    c.block(of('stone', 0x1a1a1a, 1), [3, 6.95, z], [0.2, 0.02, 0.2]);
  }
};

/** A pitched roof's edges: `w` along the ridge (x) and `d` across, both with the overhang, from height `y` up to the ridge `rise` over it. */
function roofEdges(c: Clay, w: number, d: number, y: number, rise: number, board: Coat, cap: Coat): { slope: number; long: number } {
  const slope = Math.atan2(rise, d / 2);
  const long = Math.hypot(rise, d / 2);
  for (const s of [-1, 1]) {
    // A board along each eave, and one up each side of the gables.
    c.block(board, [0, y - 0.05, s * (d / 2 - 0.02)], [w + 0.02, 0.18, 0.06]);
    for (const e of [-1, 1]) c.block(board, [e * (w / 2 - 0.01), y + rise / 2 - 0.06, s * (d / 4)], [0.07, 0.2, long + 0.05], [s * slope, 0, 0]);
  }
  const tiles = c.fine ? Math.round(w / 0.62) : Math.round(w / 1.9);
  for (let i = 0; i < tiles; i++) {
    const x = -w / 2 + (w / tiles) * (i + 0.5);
    for (const s of [-1, 1]) c.block(cap, [x, y + rise - 0.035, s * 0.14], [w / tiles - 0.02, 0.05, 0.34], [s * slope, 0, 0], 0.015);
  }
  return { slope, long };
}

/** A house's roof, its ridge along x: gutters and drainpipes, boards along its edges and tiles along its ridge. */
const houseRoof = (c: Clay): void => {
  const [w, d, y] = [11.2, 11.2, 4];
  roofEdges(c, w, d, y, 2.6, WHITE, of('stone', 'dye', 0.85));
  const metal = of('paint', 0xdedbd2, 0.45, 0.3);
  for (const s of [-1, 1]) {
    const z = s * (d / 2 + 0.07);
    // An open gutter: half a pipe, with a lip.
    const around = c.fine ? 8 : 4;
    const g = surface(around, 1, (u, v) => {
      const a = Math.PI * u;
      return [(v - 0.5) * (w + 0.1), y - 0.02 - Math.sin(a) * 0.1, z + Math.cos(a) * 0.09];
    }, false);
    c.add(g, metal);
    const inside = g.clone();
    inside.setIndex(Array.from(g.index!.array).reverse());
    c.add(inside, metal);
    for (const e of [-1, 1]) c.block(metal, [e * (w / 2 + 0.05), y - 0.06, z], [0.03, 0.13, 0.2]);
    if (c.fine) for (let i = 0; i <= 8; i++) c.block(metal, [-w / 2 + 0.3 + (i / 8) * (w - 0.6), y - 0.1, z], [0.04, 0.06, 0.2]);
    // Its drainpipe, back under the eaves and down the corner of the wall.
    const x = s * 4.72;
    c.sweep(metal, [[x, y - 0.1, z], [x, y - 0.24, z - s * 0.06], [x, y - 0.48, s * 5.16], [x, y - 0.7, s * 5.12], [x, 0.4, s * 5.12], [x, 0.16, s * 5.16], [x, 0.09, s * 5.32]], 0.05, { sides: c.fine ? 9 : 5, steps: 4 });
    for (const by of [0.9, 2.1, 3.1]) c.block(metal, [x, by, s * 5.1], [0.17, 0.04, 0.12]);
  }
};

/** A log cabin's walls, 8 by 6 and 4 high: round logs with cut ends in place of the simple ones, doors and windows. */
const cabinWalls = (c: Clay): void => {
  const [hx, hz] = [4, 3];
  const bark = coat(0x6e4a2e, 0.9);
  const cut = of('timber', 0xb98a58, 0.85);
  const ring = of('timber', 0x94683d, 0.85);
  const sides = c.fine ? 14 : 8;
  for (let i = 0; i < 7; i++) {
    const y = 0.45 + i * 0.55;
    for (const [along, long, x, z] of [[true, hx * 2 + 0.62, 0, hz], [true, hx * 2 + 0.62, 0, -hz], [false, hz * 2 + 0.62, hx, 0], [false, hz * 2 + 0.62, -hx, 0]] as const) {
      // Every other wall's logs sit half a log lower, so they cross at the corners.
      const up = along ? y : y - 0.13;
      const r = 0.235 + 0.018 * Math.sin(i * 2.3 + x + z);
      const turn: Vec = along ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0];
      c.grain = BARK;
      c.add(new THREE.CylinderGeometry(r, r, long, sides, 1, true), bark, [x, up, z], [1, 1, 1], turn);
      c.grain = 0;
      for (const s of [-1, 1]) {
        const end: Vec = along ? [s * long / 2, up, z] : [x, up, s * long / 2];
        const face: Vec = along ? [0, s * Math.PI / 2, 0] : [0, s > 0 ? 0 : Math.PI, 0];
        c.add(new THREE.CircleGeometry(r, sides), cut, end, [1, 1, 1], face);
        if (c.fine) for (const q of [0.35, 0.68]) c.add(new THREE.RingGeometry(r * q, r * (q + 0.1), sides), ring, [end[0] + (along ? s * 0.004 : 0), up, end[2] + (along ? 0 : s * 0.004)], [1, 1, 1], face);
      }
    }
  }
  // Clay packed between the logs.
  const chink = coat(0x9c8f7a, 0.95);
  c.grain = STONE;
  for (let i = 0; i < 6; i++) {
    c.add(new THREE.BoxGeometry(hx * 2, 0.16, hz * 2 + 0.16), chink, [0, 0.725 + i * 0.55, 0]);
    c.add(new THREE.BoxGeometry(hx * 2 + 0.16, 0.16, hz * 2), chink, [0, 0.6 + i * 0.55, 0]);
  }
  c.grain = WOOD;
  const frame = coat(0x4d3522, 0.8);
  const planks = coat(0x3b2a1c, 0.8);
  for (const yaw of [0, Math.PI]) {
    const wall = onWall(c, 0, Math.cos(yaw) * hz, yaw);
    // A door of upright boards, with iron straps.
    for (let i = 0; i < 5; i++) wall.block(planks, [-0.48 + i * 0.24, 1.1, 0.26], [0.232, 2.2, 0.08]);
    for (const s of [-1, 1]) wall.block(frame, [s * 0.68, 1.15, 0.2], [0.18, 2.3, 0.28]);
    wall.block(frame, [0, 2.32, 0.2], [1.7, 0.2, 0.32]);
    c.grain = 0;
    for (const y of [0.5, 1.7]) wall.block(IRON, [-0.12, y, 0.31], [0.92, 0.08, 0.025]);
    if (c.fine) for (const y of [0.5, 1.7]) for (const x of [-0.5, -0.25, 0, 0.25]) wall.ball(IRON, [x, y, 0.325], [0.022, 0.022, 0.014]);
    wall.rod(IRON, [0.44, 1.05, 0.35], 0.02, 0.3);
    for (const s of [-1, 1]) wall.rod(IRON, [0.44, 1.05 + s * 0.13, 0.32], 0.015, 0.08, 'z');
    lantern(c, wall, 1.02, 1.8, 0.22);
    c.grain = WOOD;
    for (const s of [-1, 1]) cabinWindow(c, wall, s * 2.5, frame);
  }
  for (const yaw of [Math.PI / 2, -Math.PI / 2]) cabinWindow(c, onWall(c, Math.sin(yaw) * hx, 0, yaw), 0, frame);
};
function cabinWindow(c: Clay, wall: Wall, x: number, frame: Coat): void {
  c.grain = 0;
  wall.block(PANE, [x, 1.75, 0.22], [1.1, 1.0, 0.04]);
  c.grain = WOOD;
  for (const s of [-1, 1]) {
    wall.block(frame, [x + s * 0.6, 1.75, 0.18], [0.14, 1.26, 0.26]);
    wall.block(frame, [x, 1.75 + s * 0.56, 0.18], [1.34, 0.14, 0.26]);
    // Shutters made of boards.
    for (let i = 0; i < 2; i++) wall.block(coat(0x5b6b3e, 0.85), [x + s * (0.8 + i * 0.2), 1.75, 0.26], [0.19, 1.14, 0.05]);
    if (c.fine) for (const e of [-1, 1]) wall.block(coat(0x4d5b34, 0.85), [x + s * 0.9, 1.75 + e * 0.36, 0.295], [0.38, 0.09, 0.03]);
  }
  wall.block(frame, [x, 1.75, 0.245], [0.06, 1.0, 0.06]);
  wall.block(frame, [x, 1.75, 0.245], [1.1, 0.06, 0.06]);
  wall.block(frame, [x, 1.13, 0.26], [1.5, 0.08, 0.32]);
}
/** A cabin's roof: boards and rafter ends along its edges, a ridge of split logs, and a thin tin stovepipe. */
const cabinRoof = (c: Clay): void => {
  const [w, d, y] = [9.4, 7.4, 4];
  c.grain = WOOD;
  const board = coat(0x5a4029, 0.85);
  roofEdges(c, w, d, y, 2.2, board, coat(0x46553f, 0.9));
  for (let i = 0; i < (c.fine ? 9 : 5); i++) {
    const x = -4.2 + (i / (c.fine ? 8 : 4)) * 8.4;
    for (const s of [-1, 1]) c.block(board, [x, y - 0.12 + 0.1, s * 3.3], [0.14, 0.16, 0.75], [s * Math.atan2(2.2, 3.7), 0, 0]);
  }
  c.grain = 0;
  const tin = of('metal', 0x565b60, 0.45, 0.6);
  c.turn(tin, [[0.12, 4.9], [0.12, 6.7], [0.15, 6.7], [0.15, 6.76], [0, 6.76]], [2.2, 0, 1.1]);
  c.turn(tin, [[0.24, 6.86], [0.02, 7.0], [0, 7.0]], [2.2, 0, 1.1]);
  for (const s of [-1, 1]) c.block(tin, [2.2 + s * 0.11, 6.8, 1.1], [0.02, 0.16, 0.02]);
};

/** A beach hut's trim, 6 by 6 and 3.4 high: bamboo corners tied with rope, windows, doors, and layers of thatch hanging off its roof. */
const hutTrim = (c: Clay): void => {
  const bamboo = of('wood', 0xc79a55, 0.6);
  const joint = of('wood', 0xa87c3e, 0.7);
  const rope = of('webbing', 0xe6d3a4, 0.95);
  const dark = coat(0x4a3423, 0.8);
  const pole = (at: Vec, r: number, long: number, turn: Vec) => {
    const sides = c.fine ? 12 : 6;
    c.add(new THREE.CylinderGeometry(r, r, long, sides), bamboo, at, [1, 1, 1], turn);
    const knots = c.fine ? Math.round(long / 0.85) : 0;
    const dir = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(...turn));
    for (let i = 1; i < knots; i++) {
      const s = -long / 2 + (i / knots) * long;
      c.add(new THREE.CylinderGeometry(r * 1.13, r * 1.13, 0.05, sides), joint, [at[0] + dir.x * s, at[1] + dir.y * s, at[2] + dir.z * s], [1, 1, 1], turn);
    }
  };
  for (const x of [-3, 3]) for (const z of [-3, 3]) {
    pole([x, 1.7, z], 0.13, 3.4, [0, 0, 0]);
    if (c.fine) for (const y of [0.42, 2.98]) for (let k = 0; k < 3; k++) c.ring(rope, [x, y + k * 0.045, z], 0.145, 0.024);
  }
  for (let side = 0; side < 4; side++) {
    const yaw = (side * Math.PI) / 2;
    const wall = onWall(c, Math.sin(yaw) * 3, Math.cos(yaw) * 3, yaw);
    for (const y of [0.42, 3.0]) pole(wall.at([0, y, 0.06]), 0.075, 6, [0, yaw, Math.PI / 2]);
    if (side % 2 === 0) {
      c.grain = WOOD;
      for (let i = 0; i < 5; i++) wall.block(dark, [-0.56 + i * 0.28, 1.1, 0.09], [0.27, 2.2, 0.08]);
      wall.block(coat(0x6a4c32, 0.8), [0, 1.55, 0.145], [1.36, 0.12, 0.04]);
      wall.block(coat(0x6a4c32, 0.8), [0, 0.6, 0.145], [1.36, 0.12, 0.04]);
      c.grain = 0;
      for (const s of [-1, 1]) pole(wall.at([s * 0.78, 1.15, 0.1]), 0.075, 2.3, [0, 0, 0]);
      pole(wall.at([0, 2.3, 0.1]), 0.08, 1.9, [0, yaw, Math.PI / 2]);
      wall.ball(BRASS, [0.5, 1.05, 0.17], [0.04, 0.04, 0.04]);
    }
    for (const x of side % 2 === 0 ? [-1.95, 1.95] : [0]) {
      // Woven blinds, propped a little way open.
      wall.block(of('timber', 0x2b2018, 0.9), [x, 1.7, 0.02], [1.1, 0.95, 0.04]);
      for (const s of [-1, 1]) {
        pole(wall.at([x + s * 0.6, 1.7, 0.07]), 0.05, 1.2, [0, 0, 0]);
        pole(wall.at([x, 1.7 + s * 0.52, 0.07]), 0.05, 1.35, [0, yaw, Math.PI / 2]);
      }
      const slats = c.fine ? 7 : 3;
      for (let i = 0; i < slats; i++) wall.block(bamboo, [x, 2.16 - (i / slats) * 0.62, 0.1 + (i / slats) * 0.16], [1.08, 0.5 / slats, 0.03], [-0.25, 0, 0]);
    }
    // Thatch: rows of straw up the roof, the lowest hanging over the eaves.
    const straw = [of('hair', 0xe0c27a, 0.95), of('hair', 0xcfae66, 0.95), of('hair', 0xecd294, 0.95)];
    const [half, rise] = [3.9, 2.6];
    const slope = Math.atan2(rise, half);
    const rows = c.fine ? 6 : 3;
    for (let row = 0; row < rows; row++) {
      const t = row / rows;
      // Each row stops short of the corners, where the caps go.
      const wide = half * 2 * (1 - t) - 0.3;
      const n = Math.max(2, Math.round(wide / (c.fine ? 0.24 : 0.62)));
      const long = c.fine ? 0.75 : 1.1;
      for (let i = 0; i < n; i++) {
        const x = -wide / 2 + (wide / n) * (i + 0.5);
        const [out, up] = [half * (1 - t) - 3 + 0.02, 3.4 + rise * t];
        const lean = slope + 0.1 + (row === 0 ? 0.12 : 0) + Math.sin(i * 5.3 + row) * 0.07;
        // Each bundle is a flat wedge lying down the slope, its end past the row below.
        const mid = long * 0.32;
        wall.block(straw[(i * 7 + row * 3 + side) % 3]!, [x, up + Math.sin(slope) * mid + 0.035, out - Math.cos(slope) * mid], [(wide / n) * 1.12, 0.06, long], [lean, Math.sin(i * 3.1) * 0.08, 0], 0.025);
      }
    }
  }
  // Straw caps down the four corners.
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    c.sweep(of('hair', 0xb8934e, 0.95), [[x * 3.98, 3.36, z * 3.98], [x * 2, 4.76, z * 2], [x * 0.1, 6.02, z * 0.1]], 0.15, { sides: c.fine ? 8 : 5 });
  }
  c.turn(of('hair', 0xb8934e, 0.95), [[0.34, -0.3], [0.2, 0.02], [0.24, 0.05], [0.24, 0.12], [0.12, 0.2], [0.05, 0.42], [0, 0.44]], [0, 6.02, 0]);
};

/**
 * The step at a cabin's or a hut's door, standing on the ground just out from the wall. It goes on down into the
 * ground, so there's no gap under it on a slope.
 */
const doorstep = (paint: Coat, high: number, wide: number, out: number) => (c: Clay): void => {
  c.grain = WOOD;
  const deep = high + STEP_DEEP;
  c.block(paint, [0, high - deep / 2, out], [wide, deep, 0.5], [0, 0, 0], 0.03);
  if (c.fine) for (const s of [-1, 1]) c.ball(IRON, [s * (wide / 2 - 0.12), high, out], [0.022, 0.012, 0.022]);
};
const STEP_DEEP = 0.3;
const cabinStep = doorstep(coat(0x4d3522, 0.8), 0.14, 1.6, 0.5);
const hutStep = doorstep(coat(0x8a6a48, 0.85), 0.12, 1.7, 0.34);

/** One stone of a cabin's foundation, 1 by 1 seen from the front, which is at z = 0: it's stretched to its size. */
const footStone = (c: Clay): void => {
  c.grain = STONE;
  c.block(coat('dye', 0.95), [0, 0, -0.07], [1, 1, 0.14], [0, 0, 0], 0.04);
};
/** One board of a hut's, just the same. */
const footBoard = (c: Clay): void => {
  c.grain = WOOD;
  c.block(coat('dye', 0.85), [0, 0, -0.05], [1, 1, 0.1], [0, 0, 0], 0.02);
};

/** A garden shed's trim, 3 by 3 and 2.4 high: corner posts, a braced door, a window and a wavy tin roof. */
const shedTrim = (c: Clay): void => {
  const post = of('timber', 0x8a6644, 0.85);
  const plank = of('timber', 0xb98f66, 0.85);
  c.grain = WOOD;
  for (const x of [-1.5, 1.5]) for (const z of [-1.5, 1.5]) c.block(post, [x, 1.2, z], [0.17, 2.4, 0.17], [0, 0, 0], 0.025);
  for (let side = 0; side < 4; side++) {
    const yaw = (side * Math.PI) / 2;
    const wall = onWall(c, Math.sin(yaw) * 1.5, Math.cos(yaw) * 1.5, yaw);
    wall.block(post, [0, 0.08, 0.02], [2.85, 0.16, 0.08]);
    wall.block(post, [0, 2.3, 0.02], [2.85, 0.16, 0.08]);
    if (side % 2 === 0) {
      for (let i = 0; i < 5; i++) wall.block(plank, [-0.48 + i * 0.24, 1.05, 0.04], [0.232, 1.86, 0.06]);
      for (const y of [0.35, 1.75]) wall.block(post, [0, y, 0.085], [1.18, 0.14, 0.05]);
      wall.block(post, [0, 1.05, 0.08], [0.13, 1.72, 0.045], [0, 0, 0.66]);
      for (const s of [-1, 1]) wall.block(post, [s * 0.66, 1.08, 0.05], [0.12, 2.1, 0.1]);
      c.grain = 0;
      wall.block(IRON, [0.4, 1.12, 0.11], [0.06, 0.16, 0.03]);
      wall.rod(IRON, [0.4, 1.08, 0.13], 0.03, 0.05, 'z');
      for (const y of [0.35, 1.75]) wall.block(IRON, [-0.42, y, 0.115], [0.34, 0.06, 0.02]);
      c.grain = WOOD;
    } else sash(c, wall, 0, 1.4, 0.8, 0.7, post, post, 0.08, true);
  }
  c.grain = 0;
  const tin = of('metal', 0x6a7078, 0.5, 0.5);
  const waves = c.fine ? 96 : 34;
  for (const [flip, y] of [[1, 2.58], [-1, 2.5]] as const) {
    const g = surface(waves, 1, (u, v) => [(u - 0.5) * 3.5, y + 0.035 * Math.sin(u * Math.PI * 2 * 17), (0.5 - v) * 3.5 * flip], false);
    c.add(g, tin);
  }
  for (const s of [-1, 1]) {
    c.block(post, [0, 2.48, s * 1.7], [3.44, 0.13, 0.05]);
    c.block(post, [s * 1.7, 2.48, 0], [0.05, 0.13, 3.44]);
  }
  if (c.fine) for (let i = 0; i < 8; i++) for (const z of [-1.4, 0, 1.4]) c.ball(STEEL, [-1.45 + i * 0.415, 2.625, z], [0.03, 0.018, 0.03]);
};

/** The lighthouse, 5 across and 16 high: a door, little windows up it, bands, a gallery with a thin rail, and a lamp room. */
const towerTrim = (c: Clay): void => {
  const red = of('paint', 0xd8312a, 0.5);
  const white = of('stone', 0xf5f2ea, 0.6);
  const wide = (y: number) => 2.5 * (1 - (y / 16) * 0.24);
  const sides = c.fine ? 40 : 20;
  for (let i = 1; i < 6; i++) {
    const y = (16 / 6) * i;
    c.turn(i % 2 ? white : red, [[wide(y) - 0.02, y - 0.08], [wide(y) + 0.06, y - 0.08, 0.02], [wide(y) + 0.06, y + 0.08, 0.02], [wide(y) - 0.02, y + 0.08]], [0, 0, 0], [0, 0, 0], sides);
  }
  c.grain = STONE;
  c.turn(coat(0xa9a396, 0.9), [[2.7, 0], [2.7, 0.34, 0.06], [2.44, 0.5], [2.4, 0.5]], [0, 0, 0], [0, 0, 0], sides);
  c.grain = 0;
  const front = onWall(c, 0, 2.42, 0);
  front.block(white, [0, 1.35, 0.02], [1.75, 2.7, 0.2], [0, 0, 0], 0.05);
  door(c, front, 0, 0.12, 1.1, 2.1, of('timber', 0x2f5f8a, 0.55), white, BRASS);
  front.block(red, [0, 2.7, 0.18], [1.9, 0.16, 0.46], [0, 0, 0], 0.04);
  lantern(c, front, 1.15, 2.05, 0.02);
  steps(c, front, 0, 0.12, 1.4, CREAM_STONE);
  for (const [yaw, y] of [[0, 5.2], [Math.PI / 2, 7.6], [Math.PI, 10], [-Math.PI / 2, 12.4], [Math.PI, 4.6], [0, 12.2]] as const) {
    const r = wide(y) - 0.02;
    const wall = onWall(c, Math.sin(yaw) * r, Math.cos(yaw) * r, yaw);
    sash(c, wall, 0, y, 0.55, 0.9, white, white, 0.1, true);
  }
  // The gallery, right at the top of what's solid.
  c.turn(white, [[1.8, 15.4], [2.1, 15.75, 0.04], [2.1, 15.98, 0.04], [0, 15.99]], [0, 0, 0], [0, 0, 0], sides);
  const posts = c.fine ? 20 : 10;
  for (let i = 0; i < posts; i++) {
    const a = (i / posts) * Math.PI * 2;
    c.add(new THREE.CylinderGeometry(0.02, 0.02, 0.8, c.fine ? 7 : 4), IRON, [Math.sin(a) * 2.0, 16.4, Math.cos(a) * 2.0]);
  }
  for (const y of c.fine ? [16.4, 16.8] : [16.8]) c.ring(IRON, [0, y, 0], 2.0, 0.024);
  // The lamp room's bars, and a rounder roof with a ball on top.
  for (const x of [-1, 1]) for (const z of [-1, 1]) c.block(red, [x * 0.97, 16.8, z * 0.97], [0.1, 1.6, 0.1]);
  for (const y of [16.05, 17.55]) for (const s of [-1, 1]) {
    c.block(red, [0, y, s * 0.97], [2.04, 0.1, 0.1]);
    c.block(red, [s * 0.97, y, 0], [0.1, 0.1, 2.04]);
  }
  c.turn(red, [[1.62, 17.56], [1.66, 17.64, 0.03], [1.2, 18.1, 0.2], [0.5, 18.8, 0.2], [0.1, 19.06], [0, 19.06]], [0, 0, 0], [0, 0, 0], sides);
  c.ball(BRASS, [0, 19.14, 0], [0.13, 0.13, 0.13]);
  c.rod(IRON, [0, 19.5, 0], 0.02, 0.6);
};

/** A plaza fountain's trim, 5 by 5 and 1 high: a rim of stones round the water, panels down its sides, corner posts and a spout. */
const fountainTrim = (c: Clay): void => {
  c.grain = STONE;
  const pale = coat(0xe2dccf, 0.8);
  for (let side = 0; side < 4; side++) {
    const yaw = (side * Math.PI) / 2;
    const wall = onWall(c, Math.sin(yaw) * 2.5, Math.cos(yaw) * 2.5, yaw);
    const stones = c.fine ? 5 : 2;
    for (let i = 0; i < stones; i++) wall.block(pale, [-2.1 + (4.2 / stones) * (i + 0.5), 1.0, -0.19], [4.2 / stones - 0.02, 0.14, 0.5], [0, 0, 0], 0.04);
    wall.block(pale, [0, 0.09, 0.03], [5.1, 0.18, 0.12], [0, 0, 0], 0.03);
    for (const x of [-1.4, 0, 1.4]) {
      wall.block(CREAM_STONE, [x, 0.55, 0.01], [1.2, 0.6, 0.07], [0, 0, 0], 0.03);
      if (c.fine) wall.block(pale, [x, 0.55, 0.04], [0.86, 0.32, 0.05], [0, 0, 0], 0.024);
    }
  }
  for (const x of [-2.32, 2.32]) for (const z of [-2.32, 2.32]) {
    c.block(pale, [x, 0.55, z], [0.5, 1.1, 0.5], [0, 0, 0], 0.05);
    c.ball(pale, [x, 1.2, z], [0.19, 0.17, 0.19]);
  }
  c.turn(pale, [[0.75, 0.98], [0.75, 1.04, 0.02], [0.6, 1.05]], [0, 0, 0]);
  c.grain = 0;
  if (c.fine) for (const [r, y] of [[0.95, 1.03], [1.4, 1.028], [1.8, 1.026]] as const) c.add(new THREE.RingGeometry(r, r + 0.035, 36).rotateX(-Math.PI / 2), of('glass', 0xbfe6f4, 0.1, 0.1, 0.1), [0, y, 0]);
};

// --- Props that stand in for the simple ones ---

/** A wooden crate: boards inside a frame on every side, a brace across, and iron corners. */
const crate = (c: Clay): void => {
  const half = CRATE_SIZE / 2;
  const shade = (hex: number, k: number) => `dye#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;
  c.grain = 0;
  c.add(new THREE.BoxGeometry(1.42, 1.42, 1.42), of('timber', 'dye#7a5530', 0.9), [0, half, 0]);
  const faces: [Vec, Vec][] = [[[0, 0, 1], [0, 0, 0]], [[0, 0, -1], [0, Math.PI, 0]], [[1, 0, 0], [0, Math.PI / 2, 0]], [[-1, 0, 0], [0, -Math.PI / 2, 0]], [[0, 1, 0], [-Math.PI / 2, 0, 0]]];
  faces.forEach(([out, [tx, ty]], side) => {
    const turn = new THREE.Euler(tx, ty, 0, 'YXZ');
    const on = (x: number, y: number, z: number): Vec => {
      const v = new THREE.Vector3(x, y, z).applyEuler(turn);
      return [v.x + out[0] * half, v.y + half + out[1] * half, v.z + out[2] * half];
    };
    const put = (paint: Coat, at: Vec, size: Vec, lean = 0) => c.block(paint, on(...at), size, [tx, ty, lean], 0.016);
    c.grain = WOOD;
    for (let i = 0; i < 4; i++) put(coat(shade(0xdcb27a, 0.92 + ((i * 5 + side * 3) % 7) * 0.025), 0.85), [0, -0.525 + i * 0.35, -0.05], [1.3, 0.336, 0.06]);
    const frame = coat(shade(0x9a7042, 1), 0.85);
    for (const s of [-1, 1]) {
      put(frame, [s * (half - 0.075), 0, -0.03], [0.15, 1.5, 0.06]);
      put(frame, [0, s * (half - 0.075), -0.03], [1.2, 0.15, 0.06]);
    }
    put(frame, [0, 0, -0.035], [0.13, 1.72, 0.05], side % 2 ? 0.785 : -0.785);
    c.grain = 0;
    if (!c.fine) return;
    for (const x of [-1, 1]) for (const y of [-1, 1]) {
      const [cx, cy] = [x * (half - 0.09), y * (half - 0.09)];
      put(IRON, [cx, cy, -0.006], [0.16, 0.16, 0.016]);
      const nail = on(cx, cy, 0.006);
      c.add(new THREE.SphereGeometry(1, 7, 4), STEEL, nail, [0.026, 0.026, 0.026]);
      for (const n of [-0.17, 0.17]) c.add(new THREE.SphereGeometry(1, 5, 3), IRON, on(x * (half - 0.075), y * 0.35 + n, 0.002), [0.013, 0.013, 0.013]);
    }
  });
};

/** A white garden fence, `long` (z) and 1.25 high: pickets on a solid middle, so there's no gap to see or shoot through. `reach` is how far from its middle its last posts are. */
const fenceOf = (long: number, posts: number, reach: number) => (c: Clay): void => {
  const white = coat(0xefe9dc, 0.7);
  const behind = coat(0xcfc8b8, 0.8);
  c.grain = WOOD * 0.35;
  c.add(new THREE.BoxGeometry(0.12, 1.02, long), behind, [0, 0.64, 0]);
  for (const y of [0.38, 0.95]) for (const s of [-1, 1]) c.block(white, [s * 0.1, y, 0], [0.05, 0.11, long], [0, 0, 0], 0.014);
  for (let i = 0; i < posts; i++) {
    const z = -reach + (i / (posts - 1)) * reach * 2;
    c.block(white, [0, 0.6, z], [0.2, 1.2, 0.2], [0, 0, 0], 0.025);
    c.block(white, [0, 1.2, z], [0.27, 0.05, 0.27], [0, 0, 0], 0.015);
    c.add(new THREE.ConeGeometry(0.15, 0.08, 4).rotateY(Math.PI / 4), white, [0, 1.255, z]);
  }
  const pickets = Math.round((c.fine ? 4.4 : 3) * long);
  const wide = c.fine ? 0.17 : 0.27;
  for (let i = 0; i < pickets; i++) {
    const z = -reach + ((i + 0.5) / pickets) * reach * 2;
    // Pointed at the top: a picket seen side on is a house shape.
    const y = 1.12;
    const shape = new THREE.Shape([[-wide / 2, 0.12], [wide / 2, 0.12], [wide / 2, y], [0, y + 0.12], [-wide / 2, y]].map(([a, b]) => new THREE.Vector2(a, b)));
    const g = c.fine
      ? new THREE.ExtrudeGeometry(shape, { depth: 0.26, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelOffset: -0.012, bevelSegments: 1, curveSegments: 1 }).translate(0, 0, -0.13)
      : new THREE.ExtrudeGeometry(shape, { depth: 0.28, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -0.14);
    c.add(g, white, [0, 0, z], [1, 1, 1], [0, Math.PI / 2, 0]);
  }
};

const fence = fenceOf(10, 5, 4.9);
/** One piece of a fence that follows a slope. Its posts are right at its ends, where the next piece has one too. */
export const FENCE_PIECE = 2.5;
const fencePiece = fenceOf(FENCE_PIECE, 2, FENCE_PIECE / 2);

/** A park bench, 3 by 0.8 and 0.6 high: slats on iron legs, over the dark block that says it's solid underneath. */
const bench = (c: Clay): void => {
  const wood = of('timber', 0x8a5a36, 0.7);
  c.add(new THREE.BoxGeometry(2.7, 0.42, 0.36), of('rubber', 0x242424, 0.9), [0, 0.21, 0]);
  c.grain = WOOD;
  for (let i = 0; i < 5; i++) c.block(wood, [0, 0.55, -0.324 + i * 0.162], [3, 0.09, 0.145], [0, 0, 0], 0.025);
  for (const s of [-1, 1]) c.block(wood, [0, 0.45, s * 0.36], [2.96, 0.1, 0.05], [0, 0, 0], 0.015);
  c.grain = 0;
  for (const x of [-1.25, 0, 1.25]) {
    for (const s of [-1, 1]) {
      c.sweep(IRON, [[x, 0.48, s * 0.1], [x, 0.4, s * 0.26], [x, 0.22, s * 0.24], [x, 0.03, s * 0.36]], 0.032, { sides: c.fine ? 8 : 5 });
      c.block(IRON, [x, 0.02, s * 0.36], [0.12, 0.04, 0.12]);
    }
    if (c.fine) for (let i = 0; i < 5; i++) c.ball(STEEL, [x, 0.597, -0.324 + i * 0.162], [0.02, 0.01, 0.02]);
  }
};

/** A fallen tree, 6 long (x) and 0.9 through: ridged bark, sawn ends with rings, stubs of branches, moss and mushrooms on its side. */
const log = (c: Clay): void => {
  const r = 0.45;
  c.grain = BARK;
  const around = c.fine ? 34 : 14;
  const rows = c.fine ? 22 : 6;
  const skin = (a: number, x: number) => r * (0.97 + (c.fine ? 0.035 * Math.sin(a * 13 + Math.sin(x * 1.6) * 1.5) : 0) + 0.03 * Math.sin(a * 5 + x * 0.9) + 0.02 * Math.sin(x * 2.4 + a));
  c.add(surface(around, rows, (u, v) => {
    const a = u * Math.PI * 2;
    const x = (v - 0.5) * 6;
    return [x, r + Math.cos(a) * skin(a, x), Math.sin(a) * skin(a, x)];
  }), coat(0x6e4a2e, 0.92));
  for (const s of [-1, 1]) {
    c.grain = WOOD;
    c.add(new THREE.CircleGeometry(r * 0.96, around), coat(0xc49a66, 0.85), [s * 3, r, 0], [1, 1, 1], [0, s * Math.PI / 2, 0]);
    c.grain = 0;
    for (const q of c.fine ? [0.16, 0.32, 0.48, 0.64, 0.8] : [0.4, 0.72]) c.add(new THREE.RingGeometry(r * q, r * (q + 0.035), around), of('timber', 0x94683d, 0.85), [s * 3.004, r, 0], [1, 1, 1], [0, s * Math.PI / 2, 0]);
  }
  c.grain = BARK;
  for (const [x, a, long] of [[-1.7, 0.7, 0.2], [0.9, -0.9, 0.18], [2.1, 0.2, 0.14]] as const) {
    const at: Vec = [x, r + Math.cos(a) * r, Math.sin(a) * r];
    c.rod(coat(0x6e4a2e, 0.92), at, 0.09, long * 2, [a, 0, 0.3]);
    c.rod(coat(0xc49a66, 0.85), [x - 0.3 * long * 1.02, r + Math.cos(a) * (r + long * 0.97), Math.sin(a) * (r + long * 0.97)], 0.07, 0.03, [a, 0, 0.3]);
  }
  c.grain = STONE * 2;
  const moss = of('felt', 0x5f8a3a, 0.98);
  for (const [x, z, w, d] of [[-0.6, 0.05, 0.7, 0.26], [1.6, -0.12, 0.5, 0.22], [-2.3, -0.08, 0.42, 0.24]] as const) c.ball(moss, [x, r * 2 - 0.05 - Math.abs(z) * 0.2, z], [w, 0.055, d]);
  c.grain = 0;
  // Bracket mushrooms, in steps up its side.
  for (const [x, y, s, side] of [[-1.0, 0.52, 0.13, 1], [-0.82, 0.66, 0.1, 1], [-1.16, 0.68, 0.08, 1], [0.35, 0.5, 0.12, -1], [0.55, 0.62, 0.09, -1]] as const) {
    const z = side * Math.sqrt(Math.max(0, r * r - (y - r) ** 2));
    c.ball(of('skin', 0xe8a45a, 0.7), [x, y, z], [s, s * 0.28, s * 0.95]);
    c.ball(of('skin', 0xfff0d4, 0.8), [x, y - s * 0.09, z], [s * 0.92, s * 0.2, s * 0.86]);
  }
};

const CHROME = of('metal', 0xd4d8ee, 0.16, 0.95);
/** Something on Neon that's lit from inside. */
const lit = (color: number, glow: number): Coat => of('glass', color, 0.2, 0, glow);

/** One of Neon's cubes, 1 each way: a glossy block in a chrome frame, with a lit pane in each side. It's stretched to its size. */
const neonCube = (c: Clay): void => {
  const body = of('plastic', 'dye', 0.22, 0.1);
  c.add(new THREE.BoxGeometry(0.95, 0.95, 0.95), body, [0, 0.5, 0]);
  const [t, e] = [0.055, 0.5 - 0.0275];
  for (const s of [-1, 1]) for (const r of [-1, 1]) {
    c.block(CHROME, [0, 0.5 + s * e, r * e], [1, t, t], [0, 0, 0], 0.012);
    c.block(CHROME, [s * e, 0.5, r * e], [t, 1, t], [0, 0, 0], 0.012);
    c.block(CHROME, [s * e, 0.5 + r * e, 0], [t, t, 1], [0, 0, 0], 0.012);
  }
  for (let side = 0; side < 5; side++) {
    const turn = new THREE.Euler(side === 4 ? -Math.PI / 2 : 0, side === 4 ? 0 : (side * Math.PI) / 2, 0, 'YXZ');
    const on = (x: number, y: number, z: number): Vec => {
      const v = new THREE.Vector3(x, y, z).applyEuler(turn);
      return [v.x, v.y + 0.5, v.z];
    };
    const put = (paint: Coat, at: Vec, size: Vec, lean = 0) => c.block(paint, on(...at), size, [turn.x, turn.y, lean], 0.01);
    // A diamond in a dark pane, and a thin line round it.
    put(of('glass', 0x0c1030, 0.08, 0.3), [0, 0, 0.478], [0.66, 0.66, 0.012]);
    put(lit(0x1f9fd0, 0.9), [0, 0, 0.486], [0.24, 0.24, 0.012], Math.PI / 4);
    for (const s of [-1, 1]) {
      put(lit(0x1f9fd0, 0.5), [0, s * 0.345, 0.482], [0.71, 0.02, 0.012]);
      put(lit(0x1f9fd0, 0.5), [s * 0.345, 0, 0.482], [0.02, 0.71, 0.012]);
    }
    if (c.fine) for (const x of [-0.41, 0.41]) for (const y of [-0.41, 0.41]) c.ball(CHROME, on(x, y, 0.477), [0.02, 0.02, 0.02]);
  }
};
/** One of its low walls, 1 each way and long along x: glass blocks lit from inside, between a chrome foot and cap. */
const neonWall = (c: Clay): void => {
  c.add(new THREE.BoxGeometry(0.99, 0.98, 0.95), of('plastic', 'dye', 0.3, 0.1), [0, 0.49, 0]);
  c.block(CHROME, [0, 0.96, 0], [1, 0.08, 1], [0, 0, 0], 0.02);
  c.block(CHROME, [0, 0.05, 0], [1, 0.1, 1], [0, 0, 0], 0.02);
  const [across, rows] = c.fine ? [12, 2] : [6, 1];
  for (let i = 0; i < across; i++) for (let row = 0; row < rows; row++) for (const s of [-1, 1]) {
    const color = (i + row) % 3 ? 0x2c4fb0 : 0x3f8fd8;
    c.block(lit(color, 0.5), [-0.5 + (i + 0.5) / across, 0.1 + ((row + 0.5) / rows) * 0.82, s * 0.45], [0.92 / across, 0.76 / rows, 0.1], [0, 0, 0], 0.014);
  }
  for (const s of [-1, 1]) c.block(CHROME, [s * 0.49, 0.5, 0], [0.02, 0.98, 1], [0, 0, 0], 0.006);
};
/** One of its pyramids, 1 by 1 and as high as they are (see `ROOFS` in arena.ts): glossy sides with lit bands round them, on a chrome foot, with a chrome tip. */
const neonPyramid = (c: Clay): void => {
  const [foot, high] = [0.35, 2.2];
  const body = of('plastic', 'dye', 0.2, 0.15);
  /** A slice of it between two heights, `out` from its sides. */
  const slice = (paint: Coat, from: number, to: number, out: number) => {
    const at = (y: number) => (0.5 * (1 - (y - foot) / high) + out) * Math.SQRT2;
    // Each side is flat.
    const sides = new THREE.CylinderGeometry(Math.max(0, at(to)), at(from), to - from, 4, 1, true).rotateY(Math.PI / 4).toNonIndexed();
    sides.computeVertexNormals();
    c.add(sides, paint, [0, (from + to) / 2, 0]);
  };
  c.add(new THREE.BoxGeometry(0.99, foot, 0.99), CHROME, [0, foot / 2, 0]);
  slice(body, foot, foot + high, -0.004);
  const bands = c.fine ? [0.3, 0.52, 0.72, 0.9, 1.06, 1.2] : [0.3, 0.72, 1.1];
  bands.forEach((up, i) => slice(lit(i % 2 ? 0xc23a86 : 0xe0507a, 0.7), foot + up, foot + up + 0.055 - i * 0.004, 0.0015));
  slice(CHROME, foot + high * 0.86, foot + high, 0.002);
};

/** How many different rocks there are. */
export const ROCK_SHAPES = 6;
/** A boulder about 1 in radius: a ball cut by a couple of dozen flat faces, worn round at the edges, with chips and cracks. */
const rock = (which: number) => (c: Clay): void => {
  let seed = which * 97 + 13;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 5; i++) random();
  const cuts = Array.from({ length: 24 }, () => {
    const v = random() * 2 - 1;
    const a = random() * Math.PI * 2;
    return { n: new THREE.Vector3(Math.sqrt(1 - v * v) * Math.sin(a), v, Math.sqrt(1 - v * v) * Math.cos(a)), d: 0.86 + random() * 0.16 };
  });
  const g = new THREE.IcosahedronGeometry(1, c.fine ? 9 : 4);
  const at = g.getAttribute('position');
  const d = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    d.fromBufferAttribute(at, i).normalize();
    // A soft minimum over the cuts, so the edges between them are worn.
    let sum = (1 / 1.12) ** 34;
    for (const cut of cuts) {
      const facing = d.dot(cut.n);
      if (facing > 0) sum += (facing / cut.d) ** 34;
    }
    let r = sum ** (-1 / 34);
    r += 0.012 * Math.sin(d.x * 17 + which) * Math.sin(d.y * 19) + 0.01 * Math.sin(d.z * 31 + d.y * 23);
    d.multiplyScalar(r);
    at.setXYZ(i, d.x, d.y, d.z);
  }
  c.grain = STONE * 1.7;
  // Lit smoothly over its worn edges. (The ball it's cut from has no shared corners.)
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  const whole = mergeVertices(g);
  whole.computeVertexNormals();
  c.add(whole, coat('dye', 0.95));
};

/** A rubber duck, 1.4 or so tall, facing +x. Because why not. */
const duck = (c: Clay): void => {
  const yellow = of('plastic', 0xffd23f, 0.35);
  const beak = of('plastic', 0xff8a1f, 0.4);
  c.body(yellow, [[0, 0.28, 0.2], [0.1, 0.5, 0.4], [0.32, 0.62, 0.5, 0, 0.02], [0.55, 0.56, 0.47, 0, 0.02], [0.72, 0.36, 0.34, 0, 0.12], [0.82, 0.22, 0.24, 0, 0.26], [0.86, 0.08, 0.1, 0, 0.3]]);
  c.ball(yellow, [0.42, 0.95, 0], [0.35, 0.34, 0.34]);
  c.sweep(yellow, [[-0.4, 0.5, 0], [-0.62, 0.66, 0], [-0.74, 0.86, 0]], (t) => 0.2 * (1 - t * 0.75), { flat: 1.2, up: [0, 0, 1] });
  c.sweep(yellow, [[0.4, 1.26, 0], [0.46, 1.36, 0], [0.4, 1.45, 0]], (t) => 0.055 * (1 - t * 0.6));
  for (const s of [-1, 1]) {
    c.ball(of('plastic', 0xf7c22f, 0.4), [-0.08, 0.5, s * 0.44], [0.34, 0.2, 0.1], [0, s * 0.12, 0.2]);
    if (c.fine) for (let i = 0; i < 3; i++) c.ball(of('plastic', 0xf0b61f, 0.4), [-0.28 - i * 0.03, 0.44 + i * 0.09, s * 0.49], [0.13, 0.05, 0.05], [0, s * 0.12, 0.35]);
    c.ball(of('plastic', 0xffffff, 0.2), [0.64, 1.05, s * 0.17], [0.075, 0.09, 0.075]);
    c.ball(of('plastic', 0x111111, 0.15), [0.685, 1.05, s * 0.19], [0.05, 0.06, 0.05]);
  }
  c.ball(beak, [0.79, 0.93, 0], [0.22, 0.05, 0.18], [0, 0, 0.12]);
  c.ball(beak, [0.76, 0.87, 0], [0.18, 0.04, 0.15], [0, 0, -0.08]);
};

/** A dented old trash can: ribbed sides, rolled rims, a domed lid and bent wire handles. */
const trashcan = (c: Clay): void => {
  const tin = of('metal', 0x7d8a8f, 0.45, 0.4);
  const rim = of('metal', 0x94a2a7, 0.4, 0.5);
  const wire = of('metal', 0x4f595d, 0.5, 0.5);
  const around = c.fine ? 40 : 18;
  const rows = c.fine ? 20 : 8;
  c.add(surface(around, rows, (u, v) => {
    const a = u * Math.PI * 2;
    const y = 0.02 + v * 0.94;
    const dent = 0.022 * Math.max(0, Math.cos(a - 1.1)) ** 6 * Math.sin(v * Math.PI) + 0.016 * Math.max(0, Math.cos(a - 3.9)) ** 8 * Math.sin(v * 5) ** 2;
    const rib = c.fine ? 0.006 * Math.sign(Math.sin(a * 20)) * (v > 0.1 && v < 0.9 ? 1 : 0) : 0;
    const r = 0.32 + 0.06 * v + rib - dent;
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  }), tin);
  for (const [y, r] of [[0.04, 0.325], [0.33, 0.347], [0.64, 0.366], [0.94, 0.382]] as const) c.ring(rim, [0, y, 0], r, 0.016);
  c.turn(rim, [[0.36, 0.95], [0.42, 0.95, 0.015], [0.425, 1.02, 0.02], [0.37, 1.05, 0.02], [0.24, 1.11, 0.05], [0.08, 1.135], [0, 1.137]], [0, 0, 0], [0, 0, 0], around);
  c.sweep(wire, [[-0.09, 1.12, 0], [-0.08, 1.155, 0], [0.08, 1.155, 0], [0.09, 1.12, 0]], 0.014);
  for (const s of [-1, 1]) {
    c.block(wire, [s * 0.37, 0.74, 0], [0.02, 0.07, 0.2]);
    c.sweep(wire, [[s * 0.375, 0.74, -0.085], [s * 0.42, 0.7, -0.075], [s * 0.42, 0.7, 0.075], [s * 0.375, 0.74, 0.085]], 0.012);
  }
};

/**
 * A parked car, 4.6 long (z, facing +z), 2.2 wide and 1.5 high: a rounded body with wheel arches,
 * doors with seams and handles, glass set in pillars, mirrors, lamps, bumpers, a grille, number
 * plates, and wheels with tread, spokes and nuts.
 */
const car = (c: Clay): void => {
  const paint = of('gloss', 'dye', 0.25, 0.25);
  const seam = of('rubber', 0x141518, 0.8);
  const glass = of('glass', 0x2a3a48, 0.05, 0.3);
  // The body, side on: [z, y], up over each wheel.
  const wheels = [1.35, -1.35];
  const arch = (z: number, n: number): [number, number][] => Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * Math.PI;
    return [z + Math.cos(a) * 0.47, 0.36 + Math.sin(a) * 0.46];
  });
  const n = c.fine ? 12 : 6;
  const outline: [number, number][] = [
    [2.22, 0.36], [2.26, 0.62], [2.18, 0.82], [1.2, 0.94], [0.7, 0.97], [-1.45, 0.97], [-2.16, 0.9], [-2.26, 0.68], [-2.22, 0.36],
    ...arch(wheels[1]!, n).reverse(), ...arch(wheels[0]!, n).reverse(),
  ];
  c.plate(paint, outline, 2.08, [0, 0, 0], [0, 0, 0], 0.05, 0.075);
  c.add(new THREE.BoxGeometry(1.7, 0.5, 3.9), seam, [0, 0.48, 0]);
  // Glass, with painted pillars and a roof over it.
  const [back, front] = [-1.42, 0.95];
  c.plate(glass, [[front + 0.42, 0.94], [front - 0.12, 1.42], [back + 0.3, 1.42], [back - 0.18, 0.94]], 1.72, [0, 0, 0], [0, 0, 0], 0.04, 0.05);
  c.plate(paint, [[front - 0.06, 1.39], [front - 0.14, 1.47], [front - 0.5, 1.5], [back + 0.6, 1.5], [back + 0.26, 1.46], [back + 0.2, 1.39]], 1.7, [0, 0, 0], [0, 0, 0], 0.03, 0.035);
  for (const s of [-1, 1]) {
    const side = s * 0.85;
    c.sweep(paint, [[side * 1.02, 0.95, front + 0.4], [side * 0.99, 1.43, front - 0.14]], 0.042, { flat: 0.7, up: [1, 0, 0], sides: 6, steps: 2 });
    c.sweep(paint, [[side * 1.02, 0.95, back - 0.16], [side * 0.99, 1.43, back + 0.28]], 0.07, { flat: 0.6, up: [1, 0, 0], sides: 6, steps: 2 });
    c.block(paint, [side * 1.012, 1.18, -0.3], [0.05, 0.5, 0.09]);
    // Doors: a seam round each, a handle, and a strip of trim.
    for (const z of [0.78, -0.3, -0.98]) c.block(seam, [s * 1.041, 0.68, z], [0.008, 0.5, 0.016]);
    c.block(seam, [s * 1.041, 0.43, -0.1], [0.008, 0.016, 1.76]);
    c.block(DARK, [s * 1.045, 0.6, -0.02], [0.03, 0.05, 1.62]);
    for (const z of [-0.12, -0.82]) c.block(STEEL, [s * 1.055, 0.84, z], [0.03, 0.035, 0.17], [0, 0, 0], 0.01);
    c.block(paint, [s * 1.0, 1.06, front + 0.12], [0.2, 0.13, 0.1], [0, 0, 0], 0.03);
    c.block(STEEL, [s * 1.0, 1.06, front + 0.066], [0.16, 0.095, 0.01]);
    c.block(DARK, [s * 0.98, 0.32, 0], [0.1, 0.12, 1.7], [0, 0, 0], 0.03);
  }
  // Seams round the bonnet and the trunk lid, and wipers.
  for (const s of [-1, 1]) c.sweep(seam, [[s * 0.78, 0.95, 1.18], [s * 0.74, 0.865, 1.95]], 0.01, { sides: 4, steps: 2 });
  c.block(seam, [0, 0.98, back - 0.22], [1.6, 0.008, 0.014]);
  if (c.fine) for (const x of [-0.45, 0.25]) c.sweep(DARK, [[x, 0.985, front + 0.44], [x + 0.18, 1.06, front + 0.345], [x + 0.5, 1.12, front + 0.275]], 0.011, { sides: 5 });
  // Bumpers, a grille, lamps and number plates.
  for (const s of [1, -1]) {
    c.sweep(DARK, [[-1.04, 0.47, s * 1.96], [-0.94, 0.47, s * 2.21], [0, 0.47, s * 2.24], [0.94, 0.47, s * 2.21], [1.04, 0.47, s * 1.96]], 0.1, { flat: 0.55, up: [0, 0, 1], sides: c.fine ? 10 : 6 });
    c.block(of('plastic', s > 0 ? 0xf4f4ee : 0xffe07a, 0.5), [0, 0.47, s * 2.3], [0.48, 0.13, 0.015]);
    for (const x of [-0.76, 0.76]) {
      const lit = s > 0 ? of('glass', 0xfff4c8, 0.2, 0, 0.9) : of('glass', 0xe0302a, 0.25, 0, 0.7);
      if (s > 0) {
        c.rod(STEEL, [x, 0.7, 2.2], 0.155, 0.14, [Math.PI / 2, 0, 0]);
        c.ball(lit, [x, 0.7, 2.265], [0.125, 0.125, 0.045]);
      } else {
        c.block(STEEL, [x, 0.72, -2.23], [0.42, 0.21, 0.07], [0, 0, 0], 0.02);
        c.block(lit, [x, 0.72, -2.255], [0.36, 0.15, 0.06], [0, 0, 0], 0.02);
      }
    }
  }
  c.block(seam, [0, 0.7, 2.235], [1.08, 0.2, 0.05]);
  for (let i = 0; i < (c.fine ? 5 : 3); i++) c.block(STEEL, [0, 0.62 + (i / (c.fine ? 4 : 2)) * 0.16, 2.262], [1.06, 0.018, 0.03]);
  c.rod(STEEL, [-0.6, 0.29, -2.2], 0.045, 0.24, [Math.PI / 2, 0, 0]);
  if (c.fine) c.rod(DARK, [0.72, 1.7, back + 0.35], 0.008, 0.5, [-0.35, 0, 0]);
  for (const z of wheels) for (const s of [-1, 1]) {
    const turn: Vec = [0, 0, -s * Math.PI / 2];
    const at: Vec = [s * 0.95, 0.38, z];
    c.turn(RUBBER, [[0.24, -0.13], [0.35, -0.13, 0.04], [0.38, -0.09, 0.02], [0.38, 0.09, 0.02], [0.35, 0.13, 0.04], [0.24, 0.12, 0.01]], at, turn, c.fine ? 30 : 16);
    c.turn(STEEL, [[0.25, 0.11], [0.235, 0.125, 0.01], [0.2, 0.07], [0.06, 0.09, 0.02], [0.05, 0.125, 0.015], [0, 0.125]], at, turn, c.fine ? 24 : 12);
    const spoke = (a: number): Vec => [s * (0.95 + 0.105), 0.38 + Math.cos(a) * 0.14, z + Math.sin(a) * 0.14];
    for (let i = 0; i < 5; i++) c.block(STEEL, spoke((i / 5) * Math.PI * 2), [0.035, 0.17, 0.05], [(i / 5) * Math.PI * 2, 0, 0], 0.01, 'XYZ');
    if (!c.fine) continue;
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      c.add(bevelBox([0.23, 0.03, 0.045], 0.008), RUBBER, [s * 0.95, 0.38 + Math.cos(a) * 0.38, z + Math.sin(a) * 0.38], [1, 1, 1], [a, 0, 0]);
    }
  }
};

// --- The list ---

const MAKERS = {
  crate, fence, fencePiece, bench, log, duck, trashcan, car,
  rock0: rock(0), rock1: rock(1), rock2: rock(2), rock3: rock(3), rock4: rock(4), rock5: rock(5),
  officeWindow, shopTile, copingStone, ledgeBlock, edgeStone, drainpipe, airCon,
  houseWalls, houseRoof, cabinWalls, cabinRoof, hutTrim, shedTrim, towerTrim, fountainTrim,
  cabinStep, hutStep, footStone, footBoard, neonCube, neonWall, neonPyramid,
} satisfies Record<string, (c: Clay) => void>;
export type Prop3D = keyof typeof MAKERS;
export const PROP_NAMES = Object.keys(MAKERS) as Prop3D[];

const made = new Map<string, THREE.BufferGeometry>();
/** One thing's shape, full (`fine`) or lighter. It's made the first time it's asked for and kept for the next map. */
export function propShape(name: Prop3D, fine: boolean): THREE.BufferGeometry {
  const key = `${name}/${fine}`;
  let shape = made.get(key);
  if (!shape) {
    // Seen from further off than a weapon in your hands, so round things need fewer sides.
    const c = new Clay(fine ? 'full' : 'lighter', 0.55);
    c.grain = 0;
    MAKERS[name](c);
    made.set(key, (shape = dyed(c.build())));
  }
  return shape;
}
