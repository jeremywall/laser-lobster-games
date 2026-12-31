import { cover, laid, lying, LYING, skinOf, skinOfBall, tufts } from './pelt.ts';
import type { Tuft } from './pelt.ts';
import { seatOf } from './ride.ts';
import { of } from './sculpt.ts';
import type { Clay, Coat, Slice } from './sculpt.ts';
import type { Vec } from './shapes.ts';

/**
 * The birds in high poly: the City's giant pigeon, the one everyone rides in on, and the chickens
 * and their eggs. Full and lighter versions of the simple ones in models.ts, a function for each
 * part that moves, on the same joints and the same size.
 */

const WHITE = of('plastic', 0xffffff, 0.12);
const PUPIL = of('plastic', 0x0b0b0d, 0.12);
const GLINT = of('plastic', 0xffffff, 0.1, 0, 0.8);
/** The color comes from each feather. */
const plain = (rough: number, metal = 0): Coat => of('feather', 0xffffff, rough, metal);

/** A bird's foot and shin: scaly, with three toes in front and one behind, and claws. `size` is how thick its shin is. */
function foot(c: Clay, paint: Coat, claw: Coat, top: number, floor: number, size: number, long: number): void {
  c.sweep(paint, [[0, top, 0], [0, (top + floor) / 2, -size * 0.4], [0, floor + size * 0.8, 0]], (t) => size * (1.25 - Math.sin(t * Math.PI) * 0.35));
  for (const turn of [-0.5, 0, 0.5, Math.PI]) {
    const reach = turn > 1 ? long * 0.6 : long;
    const at = (r: number, y: number): Vec => [Math.sin(turn) * r, floor + y, Math.cos(turn) * r];
    c.sweep(paint, [at(0, size * 0.9), at(reach * 0.45, size * 1.05), at(reach * 0.85, size * 0.6)], (t) => size * (0.85 - t * 0.25));
    c.sweep(claw, [at(reach * 0.82, size * 0.7), at(reach, size * 0.62), at(reach * 1.1, size * 0.1)], (t) => size * 0.45 * (1 - t * 0.7), { sides: c.fine ? 7 : 4 });
    if (c.fine) for (const r of [0.3, 0.5, 0.68]) c.ring(paint, at(reach * r, size * 0.95), size * 0.8, size * 0.14, [Math.PI / 2, 0, 0]);
  }
  if (c.fine) for (let i = 0; i < 6; i++) c.ball(paint, [0, top + (floor - top) * (0.3 + i * 0.1), size * 0.75], [size * 0.75, size * 0.42, size * 0.4]);
}

// --- The City's giant pigeon: 1 tall, drawn at PIGEON_HEIGHT ---

const PINK = of('scales', 0xe07a8a, 0.6);
const CLAW = of('plastic', 0x4a2f35, 0.4);
const GRAY = 0x8b95aa;
const DARK = 0x6c7589;
const BAR = 0x2d2e36;
const PALE = 0xa3adc0;

const PIGEON_BODY = lying([
  [-0.5, 0, 0, 0.32], [-0.42, 0.11, 0.08, 0.34], [-0.28, 0.2, 0.17, 0.375], [-0.08, 0.275, 0.245, 0.415], [0.1, 0.29, 0.265, 0.44], [0.25, 0.235, 0.23, 0.48], [0.36, 0.14, 0.14, 0.51], [0.405, 0, 0, 0.525],
]);

export const pigeonBody = (c: Clay): void => {
  c.body(of('feather', GRAY, 0.85), PIGEON_BODY, LYING);
  cover(c, plain(0.8), {
    kind: 'feather', skin: laid(skinOf(PIGEON_BODY, 0.4, -0.46)), long: 0.085, wide: 0.024, lift: 0.1, messy: 0.35,
    // Paler underneath, and darker toward its tail.
    color: ([, y, z], _, __, r) => (y < 0.36 + z * 0.15 ? (r < 0.4 ? 0xb1bacb : PALE) : z < -0.25 ? 0x7a849a : r < 0.25 ? 0x7f8aa0 : r > 0.85 ? 0x98a2b6 : GRAY),
  });
  // The tail: two layers of long feathers in a fan, with a black band near their tips.
  const [tail, tips]: [Tuft[], Tuft[]] = [[], []];
  const count = c.fine ? 13 : 7;
  for (const layer of [0, 1]) for (let i = 0; i < count - layer; i++) {
    const t = count - layer > 1 ? (i / (count - layer - 1)) * 2 - 1 : 0;
    const way: Vec = [t * 0.36, -0.36 - Math.abs(t) * 0.04, -1];
    const n = Math.hypot(...way);
    const at: Vec = [t * 0.075, 0.355 + layer * 0.016 - Math.abs(t) * 0.018, -0.36 - layer * 0.02];
    const long = 0.35 - layer * 0.09 - Math.abs(t) * 0.02;
    tail.push({ at, out: [t * 0.25, 1, -0.35], way, long, wide: c.fine ? 0.03 : 0.046, lift: 0.02, color: layer ? 0x79839a : DARK, shade: i % 2 ? 1 : 0.92 });
    if (!layer) tips.push({ at: at.map((x, k) => x + (way[k]! / n) * long * 0.74) as Vec, out: [t * 0.25, 1, -0.35], way, long: long * 0.27, wide: c.fine ? 0.031 : 0.047, lift: 0.05, color: BAR });
  }
  c.add(tufts('quill', c.fine, tail), plain(0.75));
  c.add(tufts('quill', c.fine, tips), plain(0.75));
  // Fluffy trousers where its legs go in.
  for (const s of [-1, 1]) cover(c, plain(0.9), { kind: 'feather', skin: skinOfBall([s * 0.09, 0.24, 0.02], [0.062, 0.085, 0.066]), long: 0.05, wide: 0.02, lift: 0.12, messy: 0.5, color: () => PALE });
};

const PIGEON_NECK: Slice[] = [[-0.22, 0.15, 0.13, 0.0], [-0.1, 0.205, 0.185], [0.0, 0.2, 0.18], [0.1, 0.165, 0.15, 0.01], [0.2, 0.115, 0.115, 0.04], [0.25, 0, 0, 0.05]];
export const pigeonNeck = (c: Clay): void => {
  c.body(of('feather', 0x6a6f8a, 0.4, 0.3), PIGEON_NECK);
  // Shiny feathers that go from purple to green, scale over scale.
  cover(c, plain(0.3, 0.35), {
    kind: 'feather', skin: skinOf(PIGEON_NECK, 0.23, -0.2), long: 0.062, wide: 0.02, lift: 0.14, messy: 0.25,
    color: ([, y], u, _, r) => {
      const green = y + Math.sin(u * Math.PI * 6) * 0.03 + (r - 0.5) * 0.05;
      return green > 0.02 ? (r < 0.3 ? 0x3f9a86 : 0x4fa57c) : green > -0.04 ? 0x5d7ba6 : r < 0.3 ? 0x9a58b4 : 0x8a5aa8;
    },
  });
};

export const pigeonHead = (c: Clay): void => {
  const skull: Slice[] = lying([[-0.13, 0, 0, -0.01], [-0.09, 0.08, 0.08, -0.005], [-0.02, 0.115, 0.118, 0], [0.05, 0.105, 0.105, 0], [0.11, 0.065, 0.062, -0.012], [0.135, 0, 0, -0.018]]);
  c.body(of('feather', DARK, 0.8), skull, LYING);
  cover(c, plain(0.8), { kind: 'feather', skin: laid(skinOf(skull, 0.1, -0.12)), long: 0.04, wide: 0.0125, lift: 0.1, messy: 0.4, skip: ([x, y, z]) => Math.hypot(Math.abs(x) - 0.085, y - 0.035, z - 0.07) < 0.058, color: (_, __, ___, r) => (r < 0.3 ? 0x5f687c : DARK) });
  // A hooked beak in two halves, a white cere over it with nostrils, and a cross little mouth.
  const beak = of('plastic', 0x3a3a3a, 0.35);
  c.sweep(beak, [[0, -0.008, 0.11], [0, -0.012, 0.18], [0, -0.024, 0.235], [0, -0.045, 0.258]], (t) => 0.031 * (1 - t * 0.68), { flat: 0.8, up: [0, 1, 0] });
  c.sweep(beak, [[0, -0.032, 0.11], [0, -0.036, 0.17], [0, -0.04, 0.225]], (t) => 0.023 * (1 - t * 0.6), { flat: 0.6, up: [0, 1, 0] });
  for (const s of [-1, 1]) {
    c.ball(of('scales', 0xf2efe8, 0.6), [s * 0.014, 0.012, 0.137], [0.02, 0.017, 0.03], [0.35, 0, 0]);
    c.ball(PUPIL, [s * 0.021, 0.006, 0.157], [0.006, 0.003, 0.009]);
    // Big googly eyes in orange rims, one on each side, looking forward-ish.
    c.ball(WHITE, [s * 0.085, 0.035, 0.07], [0.055, 0.055, 0.045]);
    c.ring(of('scales', 0xe8793a, 0.5), [s * 0.083, 0.035, 0.066], 0.053, 0.0075, [Math.PI / 2, 0, s * -0.95]);
    c.sweep(of('feather', DARK, 0.7), [[s * 0.045, 0.07, 0.115], [s * 0.09, 0.092, 0.095], [s * 0.125, 0.075, 0.045]], 0.0105);
  }
};
export const pigeonPupil = (side: number) => (c: Clay): void => {
  c.ball(PUPIL, [0, 0, 0], [0.024, 0.024, 0.02]);
  c.ball(GLINT, [side * 0.006, 0.01, 0.0175], [0.0065, 0.0065, 0.004]);
};

export const pigeonLeg = (c: Clay): void => foot(c, PINK, CLAW, 0.02, -0.2, 0.02, 0.1);

/** A folded wing, hanging from its shoulder: small feathers over bigger ones, two black bars, and long flight feathers crossed at the back. */
export const pigeonWing = (side: number) => (c: Clay): void => {
  const middle: Vec = [side * 0.02, -0.21, -0.1];
  c.ball(of('feather', DARK, 0.85), middle, [0.034, 0.27, 0.28], [-0.2, 0, 0]);
  const flight: Tuft[] = [];
  const quills = c.fine ? 13 : 7;
  for (let i = 0; i < quills; i++) {
    const t = i / (quills - 1);
    // The lowest are the longest, reaching back past its tail.
    flight.push({
      at: [side * (0.012 + t * 0.014), -0.4 + t * 0.34, -0.1 - t * 0.02], out: [side, 0.12, 0], way: [side * 0.02, -0.34 + t * 0.12, -1], long: 0.42 - t * 0.1, wide: c.fine ? 0.036 : 0.055, lift: 0.02,
      color: t < 0.35 ? 0x4a4f5e : DARK, shade: i % 2 ? 1 : 0.92,
    });
  }
  c.add(tufts('quill', c.fine, flight), plain(0.75));
  // Rows of small feathers down its outside and its inside.
  const small: Tuft[] = [];
  const [rows, each] = c.fine ? [9, 15] : [5, 8];
  for (const face of [1, -1]) for (let j = 0; j < rows; j++) for (let i = 0; i < each; i++) {
    const z = 0.17 - (j / (rows - 1)) * 0.42;
    const y = 0.035 - ((i + (j % 2) / 2) / each) * 0.5;
    // Inside the oval it all sits on.
    const [oy, oz] = [(y + 0.21) / 0.275, (z + 0.1) / 0.29];
    if (oy * oy + oz * oz > 1) continue;
    const bar = Math.abs(z + 0.13 - y * 0.1) < 0.026 || Math.abs(z + 0.235 - y * 0.1) < 0.026;
    small.push({
      at: [side * (0.02 + face * 0.036 * Math.sqrt(1 - oy * oy - oz * oz)), y, z], out: [side * face, 0, 0], way: [0, -0.3, -1], long: 0.105, wide: c.fine ? 0.026 : 0.045, lift: 0.05,
      color: face < 0 ? 0xc3cad8 : bar ? BAR : z > 0.02 ? GRAY : 0x7a849a, shade: 0.94 + ((i * 7 + j * 3) % 5) * 0.03,
    });
  }
  c.add(tufts('feather', c.fine, small), plain(0.8));
};

// --- The giant pigeon everyone rides in on ---

const CREAM = 0xf6ead0;
const PALE_CREAM = 0xfff8ea;
const CARAMEL = 0xc98a55;
const TOFFEE = 0x9c6238;
const RED = of('felt', 0xe2453c, 0.8);
const DARK_RED = of('felt', 0xb52f2a, 0.85);
const GOLD = of('metal', 0xe8b44a, 0.3, 0.6);
const LEATHER = of('leather', 0x7a4a2a, 0.6);
const DARK_LEATHER = of('leather', 0x553018, 0.7);
const THREAD = of('webbing', 0xf4dfae, 0.85);
const TOES = of('hide', 0xf08a96, 0.6);
const creams = (_: Vec, __: number, ___: number, r: number) => (r < 0.2 ? 0xeedcb8 : r > 0.85 ? PALE_CREAM : CREAM);

const RIDE_BODY = lying([
  [-7.4, 0, 0, -2.35], [-6.3, 1.35, 0.95, -2.35], [-4.4, 2.45, 1.85, -2.5], [-2, 3.2, 2.5, -2.68], [1, 3.45, 2.85, -3.0], [3.6, 3.0, 2.75, -3.05], [5.6, 2.1, 2.05, -2.6], [6.9, 0.9, 0.9, -2.1], [7.3, 0, 0, -1.95],
]);

/** Its body, saddle, tail and feet. `cushions` are the colors of the seats, front to back in pairs. The top of the saddle is at y 0. */
export const rideBody = (cushions: readonly number[]) => (c: Clay): void => {
  c.body(of('feather', CREAM, 0.9), RIDE_BODY, LYING);
  // Nothing under the rug, where nobody sees it.
  cover(c, plain(0.85), {
    kind: 'feather', skin: laid(skinOf(RIDE_BODY, 7.0, -7.0)), long: 0.95, wide: 0.27, lift: 0.09, messy: 0.35, color: creams,
    skip: ([x, y, z]) => Math.abs(x) < 1.95 && Math.abs(z) < 3.8 && y > -1.6,
  });
  // The tail: a fan of long feathers in two layers, caramel and toffee.
  const tail: Tuft[] = [];
  const count = c.fine ? 13 : 9;
  for (const layer of [0, 1]) for (let i = 0; i < count - layer * 2; i++) {
    const t = (i / (count - layer * 2 - 1)) * 2 - 1;
    tail.push({
      at: [t * 1.1, -2.0 + layer * 0.17 - Math.abs(t) * 0.16, -6.1], out: [t * 0.3, 1, -0.12], way: [t * 0.52, -0.12, -1], long: 5 - layer * 1.7 - Math.abs(t) * 0.5, wide: c.fine ? 0.42 : 0.5, lift: 0.02, curl: 0.03,
      color: layer ? CREAM : i % 2 ? TOFFEE : CARAMEL,
    });
  }
  c.add(tufts('quill', c.fine, tail), plain(0.75));
  for (const s of [-1, 1]) {
    // Feet tucked away underneath in fluffy trousers, toes trailing.
    cover(c, plain(0.9), { kind: 'feather', skin: skinOfBall([s * 1.5, -4.9, -2.2], [0.8, 0.7, 1.3], 'back'), long: 0.55, wide: 0.19, lift: 0.12, messy: 0.5, color: creams });
    c.ball(of('feather', CREAM, 0.9), [s * 1.5, -4.9, -2.2], [0.75, 0.65, 1.22]);
    for (const turn of [-0.3, 0, 0.3]) {
      const x = s * 1.5 + turn * 1.4;
      const at = (r: number, y: number): Vec => [x - Math.sin(turn) * -r, y, -3.1 - r];
      c.sweep(TOES, [at(0, -5.2), at(0.7, -5.28), at(1.35, -5.38), at(1.75, -5.5)], (t) => 0.2 - t * 0.06);
      c.sweep(of('plastic', 0x6b3f3f, 0.4), [at(1.7, -5.47), at(1.98, -5.6), at(2.08, -5.78)], (t) => 0.1 * (1 - t * 0.7));
      if (c.fine) for (const r of [0.35, 0.65, 0.95, 1.25]) c.ring(TOES, at(r, -5.24 - r * 0.1), 0.185 - r * 0.02, 0.03, [Math.PI / 2, 0, 0]);
    }
  }
  // The saddle rug: quilted, with gold trim, and a fringe of tassels down each side.
  c.box(RED, [0, -0.42, 0], [4.1, 0.7, 8], [0, 0, 0], 0.12);
  for (const s of [-1, 1]) {
    c.box(GOLD, [s * 2.06, -0.2, 0], [0.12, 0.3, 8.12], [0, 0, 0], 0.05);
    c.box(GOLD, [0, -0.2, s * 4.02], [4.2, 0.3, 0.12], [0, 0, 0], 0.05);
    const tassels = c.fine ? 20 : 13;
    for (let i = 0; i < tassels; i++) {
      const z = -3.85 + (i / (tassels - 1)) * 7.7;
      c.turn(i % 2 ? GOLD : DARK_RED, [[0, -1.12], [0.12, -1.1, 0.03], [0.085, -0.82, 0.04], [0.045, -0.76], [0.07, -0.7, 0.03], [0.04, -0.62], [0, -0.6]], [s * 2.06, 0, z], [0, 0, s * 0.12], c.fine ? 9 : 5);
    }
    // A brass rail along each side, on turned posts with knobs.
    c.rod(GOLD, [s * 1.95, 0.55, 0], 0.07, 7.7, [Math.PI / 2, 0, 0], 0.03, c.fine ? 14 : 7);
    for (const z of [-3.7, -1.85, 0, 1.85, 3.7]) {
      c.turn(GOLD, [[0.13, -0.18], [0.13, -0.1, 0.02], [0.06, -0.06, 0.02], [0.05, 0.2, 0.03], [0.085, 0.26, 0.03], [0.05, 0.32, 0.03], [0.055, 0.5]], [s * 1.95, 0, z], [0, 0, 0], c.fine ? 14 : 7);
      c.ball(GOLD, [s * 1.95, 0.56, z], [0.11, 0.11, 0.11]);
    }
  }
  if (c.fine) for (let i = -7; i <= 7; i++) for (const lean of [-1, 1]) c.box(THREAD, [0, -0.068, i * 0.42], [4.35, 0.012, 0.02], [0, lean * 0.42, 0]);
  cushions.forEach((color, i) => {
    const [x, z] = seatOf(i);
    const cloth = of('cloth', color, 0.85);
    // A plump cushion, piped round its edge, with a button in the middle.
    c.turn(cloth, [[0, -0.14], [0.42, -0.14, 0.1], [0.58, 0, 0.13], [0.44, 0.17, 0.13], [0.1, 0.19, 0.05], [0, 0.155]], [x, 0, z - 0.1], [0, 0, 0], c.fine ? 26 : 14);
    c.ring(THREAD, [x, 0.005, z - 0.1], 0.565, 0.02);
    c.ball(GOLD, [x, 0.165, z - 0.1], [0.06, 0.03, 0.06]);
  });
  // A strap round its tummy holds it all on, with a big buckle.
  const strap = Array.from({ length: 17 }, (_, i): Vec => {
    // Not over the top, where the rug is.
    const a = 0.62 + (i / 16) * (Math.PI * 2 - 1.24);
    return [Math.sin(a) * 3.52, -2.96 + Math.cos(a) * 2.86, 0.4];
  });
  c.sweep(LEATHER, strap, 0.27, { flat: 0.24, up: strap.map(([x, y]): Vec => [x, y + 2.96, 0]), steps: 5 });
  for (const s of [-1, 1]) {
    c.box(GOLD, [s * 3.52, -2.6, 0.4], [0.12, 0.7, 0.72], [0, 0, 0], 0.05);
    c.box(DARK_LEATHER, [s * 3.55, -2.6, 0.4], [0.12, 0.42, 0.44], [0, 0, 0], 0.05);
    c.rod(GOLD, [s * 3.6, -2.6, 0.4], 0.04, 0.62);
  }
};

/** Its neck and head, hinged at the neck: a flying cap with a strap and goggles, a big beak, and googly eyes out to the sides. */
export const rideHead = (c: Clay): void => {
  // Up and forward from the shoulders in one smooth curve.
  const neck: Vec[] = [[0, -1.3, -0.9], [0, -0.1, 0.1], [0, 1.2, 0.9], [0, 2.5, 1.7]];
  const thick = (t: number) => 1.95 - t * 0.55;
  c.sweep(of('feather', CREAM, 0.9), neck, thick, { steps: 10, sides: c.fine ? 40 : 18 });
  c.ball(of('feather', CREAM, 0.9), [0, 2.9, 1.9], [1.42, 1.42, 1.47]);
  const scales: Tuft[] = [];
  const [rows, around] = c.fine ? [12, 30] : [7, 16];
  for (let j = 0; j < rows; j++) for (let i = 0; i < around; i++) {
    const t = 0.94 - (j / (rows - 1)) * 0.94;
    const a = ((i + (j % 2) / 2) / around) * Math.PI * 2;
    const [y, z, r] = [-1.3 + t * 3.8, -0.9 + t * 2.6, thick(t) * 0.985];
    const out: Vec = [Math.sin(a), -Math.cos(a) * 0.5, Math.cos(a) * 0.87];
    // A caramel ring round the neck, as doves have.
    scales.push({ at: [out[0] * r, y + out[1] * r, z + out[2] * r], out, way: [0, -0.87, -0.5], long: c.fine ? 0.75 : 1.15, wide: (thick(t) * Math.PI * 1.25) / around, lift: 0.1, color: t > 0.34 && t < 0.62 ? (i % 3 ? 0xe8a27c : 0xd98e66) : i % 4 ? CREAM : 0xeedcb8 });
  }
  c.add(tufts('feather', c.fine, scales), plain(0.8));
  // The cap: stitched leather panels, a rolled brim, ear flaps, and a strap under the chin.
  c.ball(LEATHER, [0, 3.2, 1.6], [1.54, 1.4, 1.5], [-0.25, 0, 0]);
  c.sweep(DARK_LEATHER, [[-1.42, 2.75, 2.3], [-0.95, 3.5, 2.85], [0, 3.85, 3.0], [0.95, 3.5, 2.85], [1.42, 2.75, 2.3]], 0.13, { steps: 9 });
  for (const x of [-0.5, 0, 0.5]) c.sweep(DARK_LEATHER, [-0.75, -0.35, 0.1, 0.5, 0.9, 1.35, 1.8].map((a): Vec => {
    const [y, z, w] = [Math.cos(a) * 1.42, Math.sin(-a) * 1.52, Math.sqrt(1 - (x / 1.54) ** 2)];
    return [x, 3.2 + (y * 0.97 - z * -0.25) * w, 1.6 + (z * 0.97 + y * -0.25) * w];
  }), 0.045, { steps: 6 });
  for (const s of [-1, 1]) {
    c.sweep(LEATHER, [[s * 1.42, 3.0, 1.5], [s * 1.52, 2.4, 1.5], [s * 1.38, 1.75, 1.6]], (t) => 0.5 - t * 0.2, { flat: 0.3, up: [1, 0, 0] });
    c.ring(DARK_LEATHER, [s * 1.62, 2.55, 1.5], 0.26, 0.045, [0, 0, Math.PI / 2]);
    c.ball(GOLD, [s * 1.62, 2.55, 1.5], [0.05, 0.1, 0.1]);
    c.sweep(LEATHER, [[s * 1.38, 1.8, 1.6], [s * 1.0, 1.45, 2.1], [s * 0.3, 1.25, 2.6], [0, 1.22, 2.68]], 0.12, { flat: 0.4, up: [0, 1, 0] });
    // Goggles pushed up on the cap: thick brass rims, blue glass with a shine, and rivets.
    const lens: Vec = [s * 0.6, 4.05, 2.55];
    c.turn(GOLD, [[0.36, -0.2], [0.55, -0.16, 0.05], [0.56, 0.1, 0.07], [0.44, 0.17, 0.05], [0.4, 0.06]], lens, [1.05, 0, 0], c.fine ? 32 : 16);
    c.turn(of('glass', 0x8fe0ff, 0.05, 0.1, 0.15), [[0, 0.02], [0.42, 0.04], [0.36, 0.1, 0.05], [0, 0.16]], lens, [1.05, 0, 0], c.fine ? 32 : 16);
    c.ball(GLINT, [s * 0.6 - 0.14, 4.3, 2.72], [0.09, 0.03, 0.05], [1.05, 0, 0.5]);
    if (c.fine) for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      c.ball(DARK_LEATHER, [lens[0] + Math.sin(a) * 0.5, lens[1] + 0.05 - Math.cos(a) * 0.44, lens[2] + 0.15 + Math.cos(a) * 0.25], [0.03, 0.03, 0.03]);
    }
    c.sweep(DARK_LEATHER, [[s * 1.1, 4.0, 2.4], [s * 1.5, 3.55, 1.7], [s * 1.35, 3.3, 0.8], [s * 0.6, 3.35, 0.14], [0, 3.38, 0.05]], 0.13, { flat: 0.35, up: [[s * 0.5, 1, 0.5], [s, 0.5, 0], [s, 0.4, -0.5], [0, 0.3, -1], [0, 0.3, -1]] });
    // Its eyes, with lids and lashes.
    c.ball(WHITE, [s * 1.02, 2.95, 2.75], [0.62, 0.66, 0.55]);
    c.ball(PUPIL, [s * 1.3, 2.85, 3.08], [0.27, 0.3, 0.22]);
    c.ball(GLINT, [s * 1.36, 3.0, 3.25], [0.08, 0.09, 0.05]);
    c.ring(of('hide', 0xe8a27c, 0.7), [s * 1.0, 2.95, 2.7], 0.62, 0.075, [Math.PI / 2, 0, s * -0.62]);
    c.sweep(of('feather', CARAMEL, 0.8), [[s * 0.45, 3.35, 3.05], [s * 0.95, 3.62, 3.1], [s * 1.5, 3.4, 2.75], [s * 1.62, 3.1, 2.4]], 0.13);
    const lashes: Tuft[] = Array.from({ length: c.fine ? 6 : 4 }, (_, i, ) => {
      const t = i / ((c.fine ? 6 : 4) - 1);
      return { at: [s * (0.85 + t * 0.75), 3.62 - t * 0.35, 3.18 - t * 0.55], out: [0, 0, 1], way: [s * (0.1 + t), 1, 0.6 - t * 0.3], long: 0.42, wide: 0.05, lift: 0.1 };
    });
    c.add(tufts('fur', c.fine, lashes), of('fur', 0x3a2214, 0.8));
  }
  c.rod(GOLD, [0, 4.12, 2.62], 0.08, 0.3, [0, 0, Math.PI / 2]);
  // The beak: hooked, in two halves, with a soft white cere and nostrils.
  const beak = of('plastic', 0xf2a33c, 0.35);
  c.sweep(beak, [[0, 2.52, 3.1], [0, 2.5, 3.8], [0, 2.32, 4.4], [0, 2.0, 4.66]], (t) => 0.46 * (1 - t * 0.72), { flat: 0.78, up: [0, 1, 0], steps: 8 });
  c.sweep(of('plastic', 0xd98a2a, 0.4), [[0, 2.22, 3.1], [0, 2.16, 3.7], [0, 2.08, 4.25]], (t) => 0.34 * (1 - t * 0.62), { flat: 0.6, up: [0, 1, 0] });
  for (const s of [-1, 1]) {
    c.ball(of('hide', PALE_CREAM, 0.8), [s * 0.2, 2.78, 3.42], [0.32, 0.25, 0.4], [0.3, s * 0.2, 0]);
    c.ball(PUPIL, [s * 0.3, 2.7, 3.76], [0.06, 0.035, 0.1]);
  }
  // The scarf goes round and round the neck, knotted at the back.
  for (const [y, z, r] of [[1.5, 1.2, 1.72], [1.85, 1.38, 1.62]] as const) c.ring(RED, [0, y, z], r, 0.27, [0.5, 0, y === 1.5 ? 0.05 : -0.05]);
  if (c.fine) for (const [y, z, r] of [[1.47, 1.2, 1.985], [1.82, 1.38, 1.885]] as const) c.ring(DARK_RED, [0, y, z], r, 0.03, [0.5, 0, 0]);
  c.ball(RED, [0, 1.9, -0.36], [0.55, 0.42, 0.36]);
};

/** One of the scarf's two ends, streaming out behind from its knot: a wavy strip with stripes and a fringe. */
export const rideScarf = (side: number) => (c: Clay): void => {
  const x = side * 0.1;
  const at = (t: number): Vec => [x, 0.3 + Math.sin(t * 7) * 0.09, -t * 3];
  const strip = (paint: Coat, from: number, to: number, thick: number) => {
    const n = Math.max(2, Math.round((to - from) * 14));
    c.sweep(paint, Array.from({ length: n + 1 }, (_, i) => at(from + ((to - from) * i) / n)), thick, { flat: 0.16, up: [0, 1, 0], sides: c.fine ? 12 : 6 });
  };
  strip(RED, 0, 1, 0.31);
  strip(of('felt', PALE_CREAM, 0.85), 0.67, 0.79, 0.325);
  strip(of('felt', PALE_CREAM, 0.85), 0.88, 0.97, 0.325);
  const threads = c.fine ? 11 : 5;
  for (let i = 0; i < threads; i++) {
    const [, y] = at(1);
    const w = x + (i / (threads - 1) - 0.5) * 0.52;
    c.sweep(i % 2 ? DARK_RED : RED, [[w, y, -2.95], [w + 0.02, y - 0.03, -3.12], [w - 0.02, y - 0.02, -3.32]], 0.03, { sides: c.fine ? 6 : 4 });
  }
};

/** Feathers in rows over the top and the bottom of a flat wing, an oval `wide` by `deep` round `middle`. */
function wingRows(c: Clay, middle: Vec, [wide, high, deep]: Vec, color: (z: number, top: boolean, n: number) => number): void {
  const list: Tuft[] = [];
  const [rows, each] = c.fine ? [9, 17] : [5, 9];
  for (const top of [true, false]) for (let j = 0; j < rows; j++) for (let i = 0; i < each; i++) {
    const oz = 0.94 - (j / (rows - 1)) * 1.7;
    const ox = -0.97 + ((i + (j % 2) / 2) / each) * 1.94;
    if (ox * ox + oz * oz > 0.99) continue;
    const up = Math.sqrt(1 - ox * ox - oz * oz) * (top ? 1 : -1);
    list.push({
      at: [middle[0] + ox * wide, middle[1] + up * high, middle[2] + oz * deep], out: [ox * 0.3, top ? 1 : -1, oz * 0.2], way: [0, 0, -1], long: deep * (c.fine ? 0.38 : 0.6), wide: (wide * 1.35) / each, lift: 0.05,
      color: color(oz, top, i * 7 + j * 3), shade: 0.95 + ((i * 5 + j * 3) % 4) * 0.03,
    });
  }
  c.add(tufts('feather', c.fine, list), plain(0.8));
}

/** The inner half of a wing, out to its wrist: a rounded front edge, rows of small feathers, and long ones behind. */
export const rideArm = (side: number) => (c: Clay): void => {
  c.ball(of('feather', CARAMEL, 0.85), [side * 2.7, 0, -0.4], [3.25, 0.36, 2.45]);
  c.sweep(of('feather', CREAM, 0.85), [[side * -0.4, 0.05, 1.0], [side * 1.4, 0.08, 1.85], [side * 3.4, 0.05, 1.85], [side * 5.5, 0, 1.0]], (t) => 0.42 - t * 0.14, { flat: 0.75, up: [0, 1, 0], steps: 9 });
  wingRows(c, [side * 2.7, 0.02, -0.4], [3.25, 0.4, 2.45], (z, top, n) => (!top ? (n % 3 ? PALE_CREAM : CREAM) : z > 0.45 ? CREAM : z > -0.1 ? (n % 3 ? 0xe2bd92 : CREAM) : n % 3 ? CARAMEL : 0xb97a47));
  const list: Tuft[] = [];
  const quills = c.fine ? 11 : 7;
  for (let i = 0; i < quills; i++) {
    const t = i / (quills - 1);
    list.push({ at: [side * (0.3 + t * 5.0), -0.02, -1.5 + Math.sin(t * Math.PI) * -0.3], out: [0, 1, 0], way: [side * t * 0.32, -0.02, -1], long: 2.6 + t * 0.3, wide: c.fine ? 0.38 : 0.52, lift: 0, curl: -0.03, color: i % 2 ? TOFFEE : 0xb3764a });
  }
  c.add(tufts('quill', c.fine, list), plain(0.75));
};

/** The outer half, past the wrist: the long flight feathers fan out like fingers. */
export const rideTip = (side: number) => (c: Clay): void => {
  c.ball(of('feather', CARAMEL, 0.85), [side * 1.3, 0, -0.4], [2.0, 0.24, 1.7]);
  c.sweep(of('feather', CREAM, 0.85), [[side * -0.2, 0, 0.85], [side * 1.2, 0, 1.25], [side * 2.5, 0, 0.75], [side * 3.3, 0, -0.2]], (t) => 0.27 - t * 0.12, { flat: 0.8, up: [0, 1, 0], steps: 8 });
  wingRows(c, [side * 1.3, 0.01, -0.4], [2.0, 0.27, 1.7], (z, top, n) => (!top ? PALE_CREAM : z > 0.3 ? CREAM : n % 3 ? CARAMEL : 0xb97a47));
  const list: Tuft[] = [];
  const quills = c.fine ? 10 : 7;
  for (let i = 0; i < quills; i++) {
    const t = i / (quills - 1);
    list.push({ at: [side * (0.15 + t * 2.55), -0.01 - (i % 2) * 0.015, -1.1 + t * 0.95], out: [0, 1, 0], way: [side * (0.1 + t * 0.95), 0, -1 + t * 0.32], long: 2.75 - Math.abs(t - 0.6) * 0.7, wide: c.fine ? 0.36 : 0.46, lift: 0, curl: 0.04, color: i % 2 ? PALE_CREAM : TOFFEE });
  }
  c.add(tufts('quill', c.fine, list), plain(0.75));
};

// --- The chicken rain ---

const HEN = 0xfafaf2;
const COMB = of('scales', 0xe02a2a, 0.55);
const YELLOW = of('scales', 0xf2a81d, 0.55);
const hens = (_: Vec, __: number, ___: number, r: number) => (r < 0.25 ? 0xeceadc : 0xfdfdf6);
const HEN_BODY = lying([[-0.235, 0, 0, 0.37], [-0.17, 0.09, 0.08, 0.345], [-0.06, 0.155, 0.14, 0.305], [0.06, 0.16, 0.148, 0.295], [0.14, 0.115, 0.115, 0.33], [0.19, 0, 0, 0.36]]);

/** A chicken without its wings, about 0.6 tall. There can be 32 of them, so it's kept light. */
export const hen = (c: Clay): void => {
  c.body(of('feather', HEN, 0.85), HEN_BODY, LYING);
  c.sweep(of('feather', HEN, 0.85), [[0, 0.33, 0.09], [0, 0.4, 0.125], [0, 0.47, 0.13], [0, 0.505, 0.13]], (t) => 0.105 - t * 0.03, { sides: c.fine ? 16 : 8 });
  c.ball(of('feather', HEN, 0.85), [0, 0.475, 0.135], [0.083, 0.083, 0.085]);
  cover(c, plain(0.85), { kind: 'feather', skin: laid(skinOf(HEN_BODY, 0.17, -0.2)), long: c.fine ? 0.07 : 0.085, wide: c.fine ? 0.023 : 0.033, step: c.fine ? 0.04 : 0.046, lift: 0.14, messy: 0.5, color: hens });
  // A ruff round its neck.
  const ruff: Tuft[] = [];
  const count = c.fine ? 34 : 12;
  for (let i = 0; i < count; i++) {
    const a = i * 2.4;
    const t = i / count;
    ruff.push({ at: [Math.sin(a) * (0.066 + t * 0.03), 0.45 - t * 0.07, 0.122 + Math.cos(a) * (0.066 + t * 0.03)], out: [Math.sin(a), 0.3, Math.cos(a)], way: [Math.sin(a) * 0.35, -1, Math.cos(a) * 0.35 - 0.1], long: 0.085, wide: c.fine ? 0.018 : 0.032, lift: 0.12 });
  }
  // A perky tail of curved plumes.
  for (let i = 0, n = c.fine ? 13 : 6; i < n; i++) {
    const t = (i / (n - 1)) * 2 - 1;
    ruff.push({ at: [t * 0.045, 0.37, -0.17], out: [t * 0.9, -0.35, -0.8], way: [t * 0.42, 0.95 - Math.abs(t) * 0.25, -0.55], long: 0.19 - Math.abs(t) * 0.035, wide: c.fine ? 0.026 : 0.04, lift: 0.05, curl: 0.2, shade: 0.95 });
  }
  c.add(tufts('quill', c.fine, ruff), of('feather', HEN, 0.85));
  // A comb with points, wattles, and a beak in two halves.
  c.plate(COMB, [[0.055, 0.535], [0.19, 0.53], [0.2, 0.585], [0.165, 0.565], [0.15, 0.61], [0.12, 0.575], [0.095, 0.605], [0.08, 0.565], [0.045, 0.575]], 0.028, [0, 0, 0], [0, 0, 0], 0.012);
  for (const s of [-1, 1]) {
    c.ball(COMB, [s * 0.016, 0.405, 0.2], [0.016, 0.035, 0.02], [0.1, 0, s * 0.15]);
    c.ball(WHITE, [s * 0.056, 0.495, 0.178], [0.027, 0.029, 0.022]);
    c.ball(PUPIL, [s * 0.066, 0.492, 0.193], [0.014, 0.017, 0.012]);
    if (c.fine) c.ball(GLINT, [s * 0.07, 0.499, 0.203], [0.004, 0.004, 0.003]);
    foot2(c, s);
  }
  c.turn(YELLOW, [[0.034, 0], [0.032, 0.02, 0.01], [0.016, 0.06, 0.02], [0, 0.082]], [0, 0.472, 0.206], [Math.PI / 2 + 0.12, 0, 0], c.fine ? 14 : 7);
  c.turn(of('plastic', 0xd98a12, 0.6), [[0.026, 0], [0.012, 0.045, 0.01], [0, 0.055]], [0, 0.455, 0.206], [Math.PI / 2 + 0.3, 0, 0], c.fine ? 10 : 6);
};
function foot2(c: Clay, s: number): void {
  const x = s * 0.06;
  c.sweep(YELLOW, [[x, 0.21, -0.005], [x, 0.1, -0.012], [x, 0.018, 0]], (t) => 0.02 - Math.sin(t * Math.PI) * 0.007, { sides: c.fine ? 9 : 5 });
  for (const turn of c.fine ? [-0.55, 0, 0.55, Math.PI] : [-0.5, 0.05, 0.55]) {
    const long = turn > 1 ? 0.04 : 0.078;
    c.sweep(YELLOW, [[x, 0.016, 0], [x + Math.sin(turn) * long * 0.6, 0.015, Math.cos(turn) * long * 0.6], [x + Math.sin(turn) * long, 0.006, Math.cos(turn) * long]], (t) => 0.0125 - t * 0.007, { sides: c.fine ? 7 : 4, steps: c.fine ? 6 : 3 });
  }
}

/** Its right wing, hinged at its shoulder and lying out to +x: three rows of feathers over each other. */
export const henWing = (c: Clay): void => {
  c.ball(of('feather', 0xeeeee2, 0.85), [0.065, -0.03, -0.015], [0.078, 0.012, 0.095], [0, 0, -0.3]);
  const list: Tuft[] = [];
  const rows = c.fine ? 3 : 2;
  for (let j = 0; j < rows; j++) {
    const count = c.fine ? 7 : 4;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const x = 0.015 + t * 0.105;
      list.push({ at: [x, 0.012 - x * 0.31 + j * 0.006, 0.045 - (rows - 1 - j) * 0.045 - t * t * 0.03], out: [0.3, 1, 0], way: [t * 0.55, -t * 0.15, -1], long: 0.115 - j * 0.02 - t * 0.02, wide: c.fine ? 0.017 : 0.028, lift: 0.03, shade: j % 2 ? 1 : 0.94 });
    }
  }
  c.add(tufts('quill', c.fine, list), of('feather', 0xf6f6ec, 0.85));
};

/** An egg, narrower at the top, with freckles. Its color is its copy's own. */
export const henEgg = (c: Clay): void => {
  c.turn(of('shell', 0xffffff, 0.4), [[0, 0], [0.045, 0.004, 0.02], [0.08, 0.05, 0.035], [0.09, 0.115, 0.05], [0.074, 0.185, 0.045], [0.036, 0.24, 0.025], [0, 0.25]], [0, 0, 0], [0, 0, 0], c.fine ? 28 : 14);
  const specks = c.fine ? 22 : 7;
  for (let i = 0; i < specks; i++) {
    const a = i * 2.4;
    const y = 0.05 + (i / specks) * 0.15;
    const r = 0.0885 * Math.sqrt(Math.max(0, 1 - ((y - 0.112) / 0.145) ** 2)) ;
    c.ball(of('shell', 0xd8bd94, 0.5), [Math.sin(a) * r, y, Math.cos(a) * r], [0.0075 + (i % 3) * 0.002, 0.008, 0.0075]);
  }
};
