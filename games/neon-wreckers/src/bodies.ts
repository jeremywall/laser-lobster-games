import { NEON } from './looks.ts';
import { Build, PART } from './shapes.ts';
import type { V } from './shapes.ts';

/**
 * The six cars. They all drive, hit and get hit the same: only the look is different. They face +z
 * with the ground at y 0, and share the same four wheels, which are drawn separately.
 *
 * None of them is a real make. Each is mostly the player's color, so you can tell whose it is.
 */

const DARK = '#1b1230';
const TRIM = '#b9aee0';
const GLASS = '#1a0d3c';
const SCREEN = '#4a1c6e';
const PAINT = '#ffffff';
const RED = '#ff2438';

/** A face on both sides of the car, given the right-hand one's corners (+x), counterclockwise seen from outside. */
function both(b: Build, points: readonly V[], color: string, finish: 'matte' | 'glow' | 'paint' | 'paintGlow' | 'glass' = 'matte'): void {
  b.face(points, color, finish);
  b.face([...points].reverse().map(([x, y, z]): V => [-x, y, z]), color, finish);
}
/** A flat panel facing forward (`way` 1) or back (-1). */
function panel(b: Build, x: number, y: number, z: number, w: number, h: number, way: 1 | -1, color: string, finish: 'matte' | 'glow' = 'glow'): void {
  const s = (w / 2) * way;
  b.face([[x - s, y - h / 2, z], [x + s, y - h / 2, z], [x + s, y + h / 2, z], [x - s, y + h / 2, z]], color, finish);
}
/** The dark bottom, and the tube of light along each side of it. */
function chassis(b: Build, back: number, front: number, wide = 2): void {
  b.prism([[back + 0.05, 0.28], [front - 0.05, 0.28], [front, 0.5], [back, 0.5]], 0, wide, wide + 0.05, DARK);
  const x = wide / 2 + 0.05;
  both(b, [[x, 0.32, 0.85], [x, 0.32, -0.85], [x, 0.44, -0.85], [x, 0.44, 0.85]], PAINT, 'paintGlow');
}
/** The back bumper, which comes off at one end when the car's had enough. */
function bumper(b: Build, y: number, z: number, wide: number): void {
  b.part = [PART.bumper, y];
  b.box(0, y, z, wide, 0.2, 0.2, TRIM);
  panel(b, 0, y, z - 0.11, 0.55, 0.13, -1, NEON.orange);
  b.part = [PART.body, 0];
}
/** Two headlights that pop up out of the hood. */
function popUps(b: Build, x: number, y: number, z: number): void {
  b.part = [PART.lamps, 0];
  for (const side of [-x, x]) {
    b.prism([[z - 0.34, y - 0.12], [z, y - 0.12], [z, y + 0.18], [z - 0.3, y + 0.18]], side, 0.46, 0.46, PAINT, 'paint');
    panel(b, side, y + 0.06, z + 0.01, 0.38, 0.17, 1, NEON.white);
  }
  b.part = [PART.body, 0];
}
/** Slats down a sloping back window, from its top to its bottom. */
function louvers(b: Build, n: number, top: readonly [z: number, y: number], bottom: readonly [z: number, y: number], wide: number, wideTop: number): void {
  for (let i = 0; i < n; i++) {
    const at = (t: number, lift: number): [number, number, number] => [
      bottom[0] + (top[0] - bottom[0]) * t, bottom[1] + (top[1] - bottom[1]) * t + lift, (wide + (wideTop - wide) * t) / 2,
    ];
    const [z0, y0, w0] = at((i + 0.1) / n, 0.1);
    const [z1, y1, w1] = at((i + 0.85) / n, 0.02);
    b.face([[w0, y0, z0], [-w0, y0, z0], [-w1, y1 + 0.06, z1], [w1, y1 + 0.06, z1]], '#6a5a9c');
  }
}
/** A wing on two posts. */
function wing(b: Build, y: number, z: number, rise: number, wide: number, deep = 0.5): void {
  for (const x of [-0.72, 0.72]) b.prism([[z - 0.12, y], [z + 0.14, y], [z + 0.08, y + rise], [z - 0.14, y + rise]], x, 0.1, 0.1, DARK);
  b.prism([[z - deep / 2, y + rise], [z + deep / 2, y + rise - 0.03], [z + deep / 2, y + rise + 0.04], [z - deep / 2, y + rise + 0.12]], 0, wide, wide, PAINT, 'paint');
}
/** Whoever's driving, where you can see them. */
function driver(b: Build, x: number, y: number, z: number): void {
  b.part = [PART.driver, 0];
  b.box(x, y, z, 0.5, 0.5, 0.32, PAINT, 'paint').box(x, y + 0.44, z, 0.38, 0.38, 0.38, NEON.white);
  panel(b, x, y + 0.46, z + 0.2, 0.34, 0.14, 1, '#120a2c', 'matte');
  b.part = [PART.body, 0];
}

/** A low wedge with a big wing and louvers. */
function wedge(): Build {
  const b = new Build();
  chassis(b, -2.2, 2.3);
  b.prism([[-2.2, 0.5], [0, 0.5], [2.3, 0.44], [2.3, 0.52], [0.8, 0.86], [-0.6, 0.98], [-2.2, 1.0]], 0, 2.14, 1.86, PAINT, 'paint');
  b.prism([[-1.75, 0.96], [1.1, 0.8], [0.15, 1.36], [-0.65, 1.38]], 0, 1.72, 1.2, GLASS, 'glass');
  b.prism([[-0.65, 1.36], [0.15, 1.34], [0.1, 1.44], [-0.6, 1.45]], 0, 1.22, 1.14, PAINT, 'paint');
  louvers(b, 4, [-0.68, 1.38], [-1.75, 0.97], 1.6, 1.2);
  // Scoops behind the doors, and a line along the side.
  both(b, [[1.07, 0.56, -0.5], [1.07, 0.56, -1.0], [1.0, 0.84, -1.0], [1.0, 0.84, -0.35]], DARK);
  popUps(b, 0.68, 0.72, 1.55);
  for (const x of [-0.75, 0.75]) panel(b, x, 0.48, 2.31, 0.4, 0.08, 1, NEON.orange);
  panel(b, 0, 0.78, -2.21, 1.84, 0.26, -1, DARK, 'matte');
  panel(b, 0, 0.8, -2.22, 1.74, 0.13, -1, RED);
  wing(b, 0.98, -1.9, 0.42, 2.2, 0.58);
  bumper(b, 0.5, -2.28, 1.95);
  return b;
}

/** A boxy van with a round window and a stripe. */
function van(): Build {
  const b = new Build();
  chassis(b, -2.2, 2.15);
  b.prism([[-2.2, 0.5], [0, 0.5], [2.15, 0.5], [2.15, 0.95], [1.7, 1.08], [1.15, 1.84], [-2.1, 1.88]], 0, 2.1, 1.84, PAINT, 'paint');
  // Windshield and side windows.
  b.face([[0.92, 1.13, 1.69], [0.84, 1.77, 1.23], [-0.84, 1.77, 1.23], [-0.92, 1.13, 1.69]], SCREEN, 'glass');
  both(b, [[1.0, 1.14, 1.5], [1.0, 1.14, 0.55], [0.94, 1.7, 0.55], [0.94, 1.7, 1.12]], GLASS, 'glass');
  // The round window, with a bright ring round it.
  for (const [r, x, color, finish] of [[0.33, 1.0, NEON.cyan, 'glow'], [0.25, 1.01, GLASS, 'glass']] as const) {
    both(b, Array.from({ length: 6 }, (_, i): V => {
      const a = (i / 6) * Math.PI * 2;
      const y = 1.42 + Math.sin(a) * r;
      return [x - (y - 1.2) * 0.1, y, -1.2 - Math.cos(a) * r];
    }), color, finish);
  }
  // A stripe that drops in two steps.
  both(b, [[1.06, 0.78, 1.9], [1.06, 0.78, 0.3], [1.05, 0.9, 0.3], [1.05, 0.9, 1.9]], NEON.white, 'glow');
  both(b, [[1.06, 0.66, 0.1], [1.06, 0.66, -2.0], [1.05, 0.78, -2.0], [1.05, 0.78, 0.25]], NEON.white, 'glow');
  for (const x of [-0.74, 0.74]) {
    panel(b, x, 0.78, 2.16, 0.42, 0.24, 1, NEON.white);
    panel(b, x * 1.18, 1.05, -2.2, 0.18, 0.62, -1, RED);
  }
  panel(b, 0, 0.78, 2.16, 0.9, 0.2, 1, DARK, 'matte');
  panel(b, 0, 1.45, -2.17, 1.2, 0.5, -1, GLASS, 'matte');
  // A lip over the back doors and a box on the roof.
  b.prism([[-2.35, 1.86], [-1.9, 1.86], [-1.9, 1.95], [-2.35, 2.02]], 0, 1.8, 1.8, PAINT, 'paint');
  b.box(0, 1.93, 0.1, 0.9, 0.14, 1, TRIM);
  bumper(b, 0.5, -2.28, 2.0);
  return b;
}

/** A tiny hatchback with lamps across its nose. */
function hatch(): Build {
  const b = new Build();
  chassis(b, -1.8, 1.85, 1.94);
  b.prism([[-1.8, 0.5], [0, 0.5], [1.85, 0.5], [1.85, 0.8], [0.95, 0.98], [-1.8, 1.02]], 0, 2.04, 1.8, PAINT, 'paint');
  b.prism([[-1.72, 1.0], [1.05, 0.96], [0.42, 1.58], [-1.3, 1.6]], 0, 1.74, 1.34, GLASS, 'glass');
  b.prism([[-1.3, 1.58], [0.42, 1.56], [0.36, 1.68], [-1.34, 1.72]], 0, 1.4, 1.3, PAINT, 'paint');
  // The pillar between the windows, and a lip over the back one.
  both(b, [[0.885, 1.0, -0.5], [0.885, 1.0, -0.85], [0.69, 1.58, -0.8], [0.69, 1.58, -0.5]], PAINT, 'paint');
  b.prism([[-1.78, 1.62], [-1.3, 1.6], [-1.3, 1.7], [-1.78, 1.76]], 0, 1.5, 1.5, PAINT, 'paint');
  louvers(b, 3, [-1.32, 1.56], [-1.74, 1.06], 1.5, 1.25);
  for (const x of [-0.72, 0.72]) {
    panel(b, x, 0.68, 1.86, 0.36, 0.2, 1, NEON.white);
    panel(b, x, 0.8, -1.81, 0.42, 0.26, -1, RED);
    // Two big extra lamps on the bumper.
    b.box(x * 0.45, 0.6, 1.95, 0.34, 0.34, 0.14, DARK);
    panel(b, x * 0.45, 0.6, 2.03, 0.26, 0.26, 1, '#ffe14a');
  }
  both(b, [[1.03, 0.56, 1.0], [1.03, 0.56, -1.0], [1.0, 0.7, -1.0], [1.0, 0.7, 1.0]], DARK);
  bumper(b, 0.5, -1.9, 1.85);
  return b;
}

/** A long convertible with fins, and its driver out in the open. */
function convertible(): Build {
  const b = new Build();
  chassis(b, -2.5, 2.5);
  // The sides, then the hood and the trunk on top of them, leaving the seats open.
  b.prism([[-2.5, 0.5], [0, 0.5], [2.5, 0.5], [2.55, 0.72], [0.9, 0.86], [-2.5, 0.86]], 0, 2.1, 1.96, PAINT, 'paint');
  b.prism([[0.85, 0.84], [2.4, 0.72], [2.35, 0.8], [0.85, 0.96]], 0, 1.7, 1.6, PAINT, 'paint');
  b.prism([[-2.45, 0.84], [-0.95, 0.84], [-1.05, 0.98], [-2.4, 0.94]], 0, 1.7, 1.6, PAINT, 'paint');
  b.face([[0.82, 0.875, 0.85], [0.82, 0.875, -0.95], [-0.82, 0.875, -0.95], [-0.82, 0.875, 0.85]], '#3a2466');
  // Fins with lights in them.
  for (const x of [-0.94, 0.94]) {
    b.prism([[-2.62, 0.8], [-1.0, 0.84], [-2.62, 1.28]], x, 0.14, 0.1, PAINT, 'paint');
    panel(b, x, 0.96, -2.63, 0.11, 0.3, -1, RED);
  }
  // The windshield, in a frame.
  b.prism([[0.72, 0.9], [0.86, 0.9], [0.5, 1.38], [0.42, 1.38]], 0, 1.66, 1.5, SCREEN, 'glass');
  b.box(0, 1.4, 0.46, 1.56, 0.07, 0.12, TRIM);
  // Seats, whoever's in the left one, and the steering wheel.
  b.box(0, 1.02, -0.72, 1.5, 0.34, 0.22, NEON.white);
  driver(b, 0.38, 1.08, -0.36);
  b.face([[0.58, 1.02, 0.18], [0.58, 1.24, 0.1], [0.18, 1.24, 0.1], [0.18, 1.02, 0.18]], DARK).face([[0.18, 1.02, 0.18], [0.18, 1.24, 0.1], [0.58, 1.24, 0.1], [0.58, 1.02, 0.18]], DARK);
  popUps(b, 0.7, 0.84, 2.1);
  panel(b, 0, 0.62, 2.54, 1.5, 0.14, 1, DARK, 'matte');
  panel(b, 0, 0.68, -2.51, 1.5, 0.1, -1, RED);
  both(b, [[1.05, 0.6, 2.2], [1.05, 0.6, -2.2], [1.03, 0.67, -2.2], [1.03, 0.67, 2.2]], NEON.white, 'glow');
  bumper(b, 0.48, -2.6, 2.05);
  return b;
}

/** A pickup with a roll bar and lamps on it. */
function pickup(): Build {
  const b = new Build();
  chassis(b, -2.3, 2.3);
  b.prism([[-0.35, 0.5], [2.3, 0.5], [2.3, 0.98], [1.15, 1.08], [-0.35, 1.08]], 0, 2.1, 1.96, PAINT, 'paint');
  // The cab.
  b.prism([[-0.35, 1.06], [1.2, 1.06], [0.7, 1.66], [-0.3, 1.66]], 0, 1.8, 1.42, GLASS, 'glass');
  b.prism([[-0.38, 1.64], [0.72, 1.64], [0.66, 1.76], [-0.34, 1.76]], 0, 1.5, 1.4, PAINT, 'paint');
  // The bed: a floor, two sides and a tailgate.
  b.face([[0.95, 0.66, -0.35], [0.95, 0.66, -2.3], [-0.95, 0.66, -2.3], [-0.95, 0.66, -0.35]], '#2c1c52');
  for (const x of [-0.96, 0.96]) b.prism([[-2.3, 0.5], [-0.35, 0.5], [-0.35, 1.08], [-2.3, 1.04]], x, 0.16, 0.14, PAINT, 'paint');
  b.box(0, 0.78, -2.24, 1.8, 0.54, 0.12, PAINT, 'paint');
  // The roll bar leans back, with four lamps on top.
  for (const x of [-0.72, 0.72]) b.prism([[-0.95, 0.66], [-0.78, 0.66], [-0.5, 1.8], [-0.64, 1.8]], x, 0.12, 0.12, TRIM);
  b.box(0, 1.84, -0.57, 1.6, 0.12, 0.16, TRIM);
  for (const x of [-0.5, 0, 0.5]) {
    b.box(x, 2.0, -0.55, 0.3, 0.22, 0.16, DARK);
    panel(b, x, 2.0, -0.46, 0.24, 0.16, 1, '#ffe14a');
  }
  for (const x of [-0.76, 0.76]) {
    panel(b, x, 0.78, 2.31, 0.38, 0.22, 1, NEON.white);
    panel(b, x * 1.24, 0.82, -2.31, 0.14, 0.4, -1, RED);
  }
  panel(b, 0, 0.76, 2.31, 1.0, 0.3, 1, DARK, 'matte');
  // A stripe along the side that kicks up at the bed.
  both(b, [[1.06, 0.66, 2.1], [1.06, 0.66, -0.2], [1.05, 0.78, -0.2], [1.05, 0.78, 2.1]], NEON.white, 'glow');
  both(b, [[1.06, 0.66, -0.35], [1.06, 0.66, -2.2], [1.05, 0.78, -2.2], [1.05, 0.78, -0.35]], NEON.white, 'glow');
  bumper(b, 0.48, -2.4, 2.05);
  return b;
}

/** A square sedan: three boxes, a hood scoop and a lot of straight lines. */
function sedan(): Build {
  const b = new Build();
  chassis(b, -2.35, 2.3);
  b.prism([[-2.35, 0.5], [0, 0.5], [2.3, 0.5], [2.3, 0.98], [0, 1.03], [-2.35, 1.03]], 0, 2.1, 2.0, PAINT, 'paint');
  b.prism([[-1.5, 1.02], [1.0, 1.02], [0.62, 1.56], [-1.15, 1.56]], 0, 1.8, 1.56, GLASS, 'glass');
  b.prism([[-1.2, 1.55], [0.66, 1.55], [0.62, 1.66], [-1.16, 1.66]], 0, 1.66, 1.58, PAINT, 'paint');
  // The pillars between the doors.
  both(b, [[0.91, 1.03, -0.15], [0.91, 1.03, -0.35], [0.8, 1.56, -0.35], [0.8, 1.56, -0.15]], PAINT, 'paint');
  // A scoop on the hood and a lip on the trunk.
  b.prism([[1.2, 0.98], [1.95, 0.96], [1.95, 1.14], [1.3, 1.16]], 0, 0.8, 0.7, PAINT, 'paint');
  panel(b, 0, 1.06, 1.96, 0.6, 0.11, 1, DARK, 'matte');
  b.prism([[-2.42, 1.02], [-1.95, 1.02], [-1.95, 1.08], [-2.42, 1.24]], 0, 1.96, 1.96, PAINT, 'paint');
  // A grille between two pairs of square lamps.
  panel(b, 0, 0.77, 2.31, 1.9, 0.34, 1, DARK, 'matte');
  for (const x of [-0.8, -0.5, 0.5, 0.8]) panel(b, x, 0.77, 2.32, 0.24, 0.22, 1, NEON.white);
  for (const y of [0.7, 0.84]) panel(b, 0, y, 2.32, 0.62, 0.05, 1, TRIM, 'matte');
  for (const x of [-0.7, 0.7]) panel(b, x, 0.8, -2.36, 0.56, 0.22, -1, RED);
  both(b, [[1.06, 0.72, 2.2], [1.06, 0.72, -2.25], [1.05, 0.8, -2.25], [1.05, 0.8, 2.2]], DARK);
  bumper(b, 0.5, -2.44, 2.1);
  return b;
}

/** `roof` is how high things on its roof sit, `back` is where its tail is, and `stand` is where its driver stands at the end: how high, and how far forward. */
export const CARS: readonly { name: string; build: () => Build; roof: number; back: number; stand: readonly [y: number, z: number] }[] = [
  { name: 'Wedge sports car', build: wedge, roof: 1.45, back: -2.3, stand: [1.45, -0.25] },
  { name: 'Boxy van', build: van, roof: 2, back: -2.3, stand: [1.88, -1] },
  { name: 'Tiny hatchback', build: hatch, roof: 1.72, back: -1.9, stand: [1.72, -0.45] },
  { name: 'Long convertible', build: convertible, roof: 1.6, back: -2.6, stand: [1.19, -0.72] },
  { name: 'Pickup', build: pickup, roof: 2.1, back: -2.4, stand: [1.76, 0.15] },
  { name: 'Square sedan', build: sedan, roof: 1.66, back: -2.45, stand: [1.66, -0.25] },
];
