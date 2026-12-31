import { cover, skinOf, skinOfBall, tufts } from './pelt.ts';
import type { Tuft } from './pelt.ts';
import { of } from './sculpt.ts';
import type { Clay, Coat, Slice } from './sculpt.ts';
import type { Vec } from './shapes.ts';

/**
 * The sasquatch and the zoo animals in high poly: the full and lighter versions of the simple ones
 * in models.ts, a function for each part that moves, on the same joints and about the same size,
 * since that's what shots and bumps go by.
 */

const WHITE = of('plastic', 0xffffff, 0.12);
const PUPIL = of('plastic', 0x0a0a0c, 0.12);
const GLINT = of('plastic', 0xffffff, 0.1, 0, 0.8);

/** Big round googly eyes with a rim, a pupil and a glint, on a head facing +z, as in `googly` in models.ts. */
export function eyes(c: Clay, rim: Coat, y: number, z: number, apart: number, size: number, look = 0.95): void {
  for (const s of [-1, 1]) {
    c.ball(WHITE, [s * apart, y, z], [size, size, size * 0.6]);
    c.ring(rim, [s * apart, y, z - size * 0.06], size * 1.0, size * 0.16, [Math.PI / 2, 0, 0]);
    c.ball(PUPIL, [s * apart * look, y - size * 0.15, z + size * 0.42], [size * 0.45, size * 0.45, size * 0.3]);
    c.ball(GLINT, [s * apart * look + size * 0.14, y + size * 0.04, z + size * 0.68], [size * 0.12, size * 0.12, size * 0.06]);
    // A heavy upper lid.
    c.sweep(rim, [-1, -0.5, 0, 0.5, 1].map((t): Vec => [s * apart + t * size * 1.02, y + Math.sqrt(Math.max(0, 1 - t * t)) * size * 0.98 + size * 0.05, z + size * 0.12 + (1 - t * t) * size * 0.2]), size * 0.17, { sides: c.fine ? 8 : 5 });
  }
}

/** A nail on the end of a finger or a toe. */
const nail = (c: Clay, paint: Coat, at: Vec, size: Vec, turn: Vec = [0, 0, 0]) => c.ball(paint, at, size, turn);

// --- The sasquatch ---

const FUR = 0x6b4423;
const DARK_FUR = 0x4a2d16;
const HIDE = of('fur', 0x4f3018, 0.95);
const FACE = of('hide', 0xa77b55, 0.8);
const CREASE = of('hide', 0x7d5638, 0.9);
const SOLE = of('hide', 0x3a2414, 0.85);
const CLAW = of('plastic', 0x2a1a10, 0.45);
const COAT = of('fur', FUR, 0.95);
const DARK_COAT = of('fur', DARK_FUR, 0.95);
/** Brown with darker and redder locks mixed in. */
const browns = (_: Vec, __: number, ___: number, r: number) => (r < 0.18 ? DARK_FUR : r > 0.86 ? 0x87582f : r > 0.7 ? 0x754b28 : FUR);

const SQUATCH_BODY: Slice[] = [
  [1.3, 0.22, 0.2], [1.42, 0.54, 0.42], [1.7, 0.6, 0.44, 0, 0, 2.2], [2.05, 0.72, 0.54, 0.04, 0, 2.2], [2.45, 0.84, 0.62, 0.05, 0, 2.3], [2.8, 0.98, 0.58, 0, 0, 2.3], [3.05, 0.94, 0.52, -0.06], [3.24, 0.66, 0.42, -0.1], [3.38, 0, 0, -0.06],
];
/** Whether a spot on its front is its bare tummy. */
const onTummy = ([x, y, z]: Vec, grow = 1) => z > 0.2 && (x / (0.45 * grow)) ** 2 + ((y - 2.27) / (0.46 * grow)) ** 2 < 1;

export const squatchBody = (c: Clay): void => {
  c.body(HIDE, SQUATCH_BODY);
  // Its bare tummy and chest, with a belly button and creases.
  c.ball(FACE, [0, 2.25, 0.37], [0.5, 0.49, 0.31]);
  for (const s of [-1, 1]) {
    c.ball(FACE, [s * 0.2, 2.5, 0.55], [0.23, 0.17, 0.13]);
    c.sweep(CREASE, [[s * 0.03, 2.38, 0.68], [s * 0.18, 2.345, 0.685], [s * 0.33, 2.41, 0.6]], 0.014, { flat: 0.6 });
  }
  c.ball(CREASE, [0, 2.06, 0.655], [0.03, 0.045, 0.02]);
  cover(c, COAT, { kind: 'fur', skin: skinOf(SQUATCH_BODY, 3.36, 1.32), long: 0.3, wide: 0.055, lift: 0.16, curl: 0.05, messy: 0.8, skip: (p) => onTummy(p), color: browns });
  // A longer fringe round its tummy, a mane over its shoulders, and a shaggy hump.
  cover(c, DARK_COAT, { kind: 'fur', skin: skinOfBall([0, 3.0, -0.28], [0.72, 0.4, 0.38]), long: 0.4, wide: 0.065, lift: 0.1, curl: 0.03, messy: 0.8, skip: (p) => p[2] > 0.02 });
  cover(c, DARK_COAT, { kind: 'fur', skin: skinOf(SQUATCH_BODY, 3.12, 2.75, 0.02), long: 0.42, wide: 0.06, step: 0.14, lift: 0.12, messy: 0.7, skip: (p) => p[2] > 0.15 && Math.abs(p[0]) < 0.35 });
};

export const squatchHead = (c: Clay): void => {
  c.ball(HIDE, [0, 0.27, -0.01], [0.4, 0.42, 0.38]);
  // A muzzle that sticks out, cheeks, and a big flat nose with nostrils.
  c.ball(FACE, [0, 0.2, 0.25], [0.3, 0.27, 0.2]);
  c.ball(FACE, [0, 0.07, 0.31], [0.2, 0.13, 0.15]);
  for (const s of [-1, 1]) c.ball(FACE, [s * 0.18, 0.14, 0.33], [0.1, 0.085, 0.08]);
  c.ball(SOLE, [0, 0.2, 0.45], [0.09, 0.062, 0.055]);
  for (const s of [-1, 1]) {
    c.ball(SOLE, [s * 0.06, 0.185, 0.445], [0.045, 0.04, 0.045]);
    c.ball(PUPIL, [s * 0.042, 0.172, 0.49], [0.019, 0.015, 0.012]);
    // Ears.
    c.ball(FACE, [s * 0.4, 0.27, -0.02], [0.045, 0.1, 0.07], [0, s * 0.3, s * -0.2]);
    c.ring(CREASE, [s * 0.42, 0.27, -0.01], 0.06, 0.016, [0, 0, Math.PI / 2], [1, 1, 1]);
  }
  for (const s of [-1, 1]) {
    c.ball(WHITE, [s * 0.13, 0.29, 0.41], [0.1, 0.1, 0.06]);
    c.ball(PUPIL, [s * 0.12, 0.27, 0.46], [0.045, 0.045, 0.03]);
    c.ball(GLINT, [s * 0.12 + 0.016, 0.292, 0.485], [0.013, 0.013, 0.006]);
    c.sweep(CREASE, [[s * 0.05, 0.215, 0.445], [s * 0.13, 0.187, 0.452], [s * 0.21, 0.22, 0.41]], 0.016);
  }
  // Heavy, shaggy brows.
  c.sweep(DARK_COAT, [[-0.27, 0.34, 0.3], [-0.14, 0.4, 0.4], [0, 0.375, 0.42], [0.14, 0.4, 0.4], [0.27, 0.34, 0.3]], 0.06);
  const brow: Tuft[] = [];
  const hairs = c.fine ? 26 : 12;
  for (let i = 0; i < hairs; i++) {
    const t = (i / (hairs - 1)) * 2 - 1;
    brow.push({ at: [t * 0.27, 0.42 - t * t * 0.06, 0.42 - t * t * 0.11], out: [t * 0.4, 0.5, 1], way: [t * 0.9, -0.5 + Math.abs(t) * 0.5, 0.35], long: 0.11, wide: c.fine ? 0.024 : 0.045, lift: 0.3 });
  }
  c.add(tufts('fur', c.fine, brow), DARK_COAT);
  // The hair on its head and cheeks, sweeping up to a point, and a beard.
  const bare = ([x, y, z]: Vec) => z > 0.12 && (x / 0.31) ** 2 + ((y - 0.21) / 0.26) ** 2 < 1;
  cover(c, COAT, { kind: 'fur', skin: skinOfBall([0, 0.27, -0.01], [0.41, 0.43, 0.39]), long: 0.2, wide: 0.036, lift: 0.22, messy: 0.8, skip: (p) => bare(p), color: browns });
  const crest: Tuft[] = [];
  const locks = c.fine ? 34 : 14;
  for (let i = 0; i < locks; i++) {
    const [a, r] = [i * 2.4, 0.13 * Math.sqrt(i / locks)];
    crest.push({ at: [Math.sin(a) * r, 0.66 - r * 0.5, -0.04 + Math.cos(a) * r], out: [Math.sin(a), 0.35, Math.cos(a)], way: [Math.sin(a) * 0.35, 1, Math.cos(a) * 0.35 - 0.35], long: 0.21, wide: c.fine ? 0.036 : 0.06, lift: 0.05 });
  }
  const beards = c.fine ? 30 : 13;
  for (let i = 0; i < beards; i++) {
    const t = (i / (beards - 1)) * 2 - 1;
    const row = i % 2;
    crest.push({ at: [t * 0.24, -0.015 + t * t * 0.1 - row * 0.03, 0.33 - t * t * 0.14 - row * 0.04], out: [t * 0.6, -0.1, 1], way: [t * 0.25, -1, 0.15], long: 0.2 - Math.abs(t) * 0.05, wide: c.fine ? 0.035 : 0.06, lift: 0.12 });
  }
  c.add(tufts('fur', c.fine, crest), DARK_COAT);
};

/** Its mouth, open a crack: 0.13 across, stretched open as it roars. Its middle is at 0. */
export const squatchMouth = (c: Clay): void => {
  c.ball(of('slick', 0x1c0a08, 0.6), [0, 0, 0], [0.135, 0.036, 0.05]);
  c.sweep(CREASE, [[-0.135, 0.002, 0.012], [-0.07, 0.03, 0.042], [0, 0.035, 0.052], [0.07, 0.03, 0.042], [0.135, 0.002, 0.012]], 0.011);
  c.sweep(CREASE, [[-0.135, 0.002, 0.012], [-0.07, -0.029, 0.042], [0, -0.034, 0.05], [0.07, -0.029, 0.042], [0.135, 0.002, 0.012]], 0.012);
  for (const s of [-1, 1]) for (const x of c.fine ? [0.025, 0.065] : [0.05]) c.ball(of('plastic', 0xf3ecd6, 0.35), [s * x, 0.016, 0.047 - x * 0.1], [0.018, 0.014, 0.008]);
  c.ball(of('slick', 0xc75a5a, 0.5), [0, -0.018, 0.034], [0.06, 0.012, 0.02]);
};

const LEG: Slice[] = [[-1.44, 0.19, 0.24, 0.05], [-1.3, 0.2, 0.22, 0.02], [-1.0, 0.26, 0.27], [-0.6, 0.3, 0.32], [-0.25, 0.29, 0.31], [0.02, 0.2, 0.24], [0.1, 0, 0]];
export const squatchLeg = (side: number) => (c: Clay): void => {
  c.body(HIDE, LEG);
  // A big flat foot with five fat toes.
  c.ball(SOLE, [0, -1.47, 0.14], [0.27, 0.115, 0.42]);
  c.ball(SOLE, [0, -1.41, 0.02], [0.2, 0.13, 0.24]);
  for (let i = 0; i < 5; i++) {
    const x = side * (-0.19 + i * 0.095);
    const z = 0.6 - i * 0.028 - (i === 0 ? 0.02 : 0);
    const r = i === 0 ? 0.075 : 0.056;
    c.ball(SOLE, [x, -1.5, z - 0.02], [r, r * 0.95, 0.09]);
    nail(c, CLAW, [x, -1.47, z + 0.055], [r * 0.5, 0.018, 0.03], [0.5, 0, 0]);
  }
  cover(c, COAT, { kind: 'fur', skin: skinOf(LEG, 0, -1.4), long: 0.26, wide: 0.05, lift: 0.15, messy: 0.8, color: browns });
};

const ARM: Slice[] = [[-1.58, 0.17, 0.17, 0.07], [-1.35, 0.21, 0.21, 0.05], [-1.05, 0.215, 0.215, 0.03], [-0.75, 0.22, 0.23], [-0.4, 0.25, 0.26], [-0.1, 0.24, 0.27], [0.06, 0.17, 0.2], [0.14, 0, 0]];
export const squatchArm = (side: number) => (c: Clay): void => {
  c.body(HIDE, ARM);
  // A great big hand: a palm with a pad, four curled fingers and a thumb.
  c.ball(FACE, [0, -1.68, 0.08], [0.24, 0.23, 0.16]);
  c.ball(FACE, [0, -1.72, 0.17], [0.17, 0.15, 0.08]);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.115;
    c.sweep(FACE, [[x * 0.85, -1.74, 0.09], [x, -1.88, 0.1], [x * 1.02, -1.97, 0.15], [x, -2.02, 0.21]], (t) => 0.062 - t * 0.012, { sides: c.fine ? 12 : 6 });
    if (c.fine) c.ring(CREASE, [x, -1.88, 0.1], 0.058, 0.007);
    nail(c, CLAW, [x, -2.04, 0.17], [0.032, 0.03, 0.022], [0.5, 0, 0]);
  }
  c.sweep(FACE, [[-side * 0.17, -1.6, 0.13], [-side * 0.26, -1.7, 0.2], [-side * 0.25, -1.8, 0.26]], (t) => 0.066 - t * 0.012, { sides: c.fine ? 12 : 6 });
  nail(c, CLAW, [-side * 0.25, -1.82, 0.295], [0.03, 0.032, 0.02], [0.3, 0, 0]);
  cover(c, COAT, { kind: 'fur', skin: skinOf(ARM, 0.13, -1.52), long: 0.3, wide: 0.05, lift: 0.16, messy: 0.8, color: browns });
  // Long shaggy hair off the back of its forearm.
  const long: Tuft[] = [];
  const locks = c.fine ? 26 : 10;
  for (let i = 0; i < locks; i++) {
    const t = i / (locks - 1);
    long.push({ at: [side * 0.12 * Math.sin(i * 2.1), -0.72 - t * 0.62, -0.17 + t * 0.03], out: [side * 0.5 * Math.sin(i * 2.1), 0, -1], way: [0, -1, -0.25], long: 0.34, wide: c.fine ? 0.045 : 0.08, lift: 0.18 });
  }
  c.add(tufts('fur', c.fine, long), DARK_COAT);
};

// --- The ostrich ---

const PINK = of('hide', 0xe8a39a, 0.7);
const ROSE = of('hide', 0xd4827b, 0.75);
const BEAK = of('plastic', 0xf0a030, 0.45);
const JET = of('feather', 0x262326, 0.85);
const FLUFF = of('feather', 0xf5f1e8, 0.9);
const HAIRS = of('fur', 0x262326, 0.85);
/** Black feathers with a sheen of blue in them. */
const blacks = (_: Vec, __: number, ___: number, r: number) => (r < 0.3 ? 0x343039 : r > 0.85 ? 0x3c3a4a : 0x2a272b);

export const ostrichBody = (c: Clay): void => {
  c.ball(JET, [0, 1.4, 0], [0.46, 0.35, 0.58]);
  c.ball(PINK, [0, 1.24, 0], [0.35, 0.22, 0.4]);
  c.body(PINK, [[1.38, 0.2, 0.2, 0.34], [1.55, 0.14, 0.15, 0.44], [1.72, 0.09, 0.1, 0.46]]);
  cover(c, JET, { kind: 'feather', skin: skinOfBall([0, 1.4, 0], [0.47, 0.36, 0.59], 'back'), long: 0.2, wide: 0.055, lift: 0.14, messy: 0.5, skip: (p) => p[1] < 1.16, color: blacks });
  // A great fluffy tail, plume over plume.
  c.ball(FLUFF, [0, 1.53, -0.53], [0.24, 0.2, 0.16]);
  const tail: Tuft[] = [];
  const plumes = c.fine ? 70 : 26;
  for (let i = 0; i < plumes; i++) {
    const a = i * 2.399;
    const r = Math.sqrt(i / plumes);
    const [x, y] = [Math.sin(a) * r, Math.cos(a) * r];
    tail.push({ at: [x * 0.24, 1.55 + y * 0.19, -0.6 + r * 0.1], out: [x, y + 0.4, -0.25], way: [x * 0.75, y * 0.6 + 0.35, -1], long: 0.27 + 0.05 * Math.sin(i * 5), wide: c.fine ? 0.06 : 0.1, lift: 0.05, curl: -0.35, shade: 0.92 + 0.1 * Math.sin(i * 3) });
  }
  c.add(tufts('quill', c.fine, tail), FLUFF);
};

export const ostrichWing = (side: number) => (c: Clay): void => {
  c.ball(JET, [side * 0.05, 0, -0.05], [0.09, 0.23, 0.42]);
  cover(c, JET, { kind: 'feather', skin: skinOfBall([side * 0.05, 0, -0.05], [0.1, 0.24, 0.43], 'back'), long: 0.18, wide: 0.05, lift: 0.1, messy: 0.4, skip: (p) => p[0] * side < 0.02, color: blacks });
  // Fluffy white plumes along the back edge.
  const list: Tuft[] = [];
  const plumes = c.fine ? 22 : 9;
  for (let i = 0; i < plumes; i++) {
    const t = i / (plumes - 1);
    list.push({ at: [side * (0.05 + (i % 3) * 0.025), 0.13 - t * 0.3, -0.27 + t * 0.04], out: [side, 0.15, -0.1], way: [side * 0.12, -0.15 - t * 0.35, -1], long: 0.3 - 0.06 * Math.abs(t - 0.4), wide: c.fine ? 0.05 : 0.09, lift: 0.05, curl: 0.2 });
  }
  c.add(tufts('quill', c.fine, list), FLUFF);
};

export const ostrichLeg = (c: Clay): void => {
  c.body(PINK, [[-1.18, 0.045, 0.045, 0.06], [-1.0, 0.045, 0.048, 0.055], [-0.82, 0.052, 0.055, 0.04], [-0.7, 0.078, 0.082, 0.03], [-0.6, 0.066, 0.075, 0.015], [-0.4, 0.095, 0.115], [-0.15, 0.135, 0.165], [0.05, 0.12, 0.16], [0.13, 0, 0]]);
  // Two toes, one big and one small, with claws, and scales down its shin.
  c.sweep(ROSE, [[0, -1.17, 0.05], [-0.02, -1.2, 0.16], [-0.025, -1.215, 0.33]], (t) => 0.052 - t * 0.014, { flat: 0.75, up: [0, 1, 0] });
  c.sweep(ROSE, [[0.015, -1.18, 0.05], [0.07, -1.21, 0.14], [0.095, -1.22, 0.23]], (t) => 0.04 - t * 0.012, { flat: 0.75, up: [0, 1, 0] });
  c.sweep(ROSE, [[0, -1.17, 0.06], [0, -1.21, -0.04]], 0.035);
  c.sweep(CLAW, [[-0.025, -1.2, 0.33], [-0.025, -1.215, 0.39], [-0.025, -1.235, 0.42]], (t) => 0.024 * (1 - t * 0.7));
  c.sweep(CLAW, [[0.095, -1.21, 0.23], [0.103, -1.23, 0.275]], (t) => 0.018 * (1 - t * 0.6));
  if (c.fine) for (let i = 0; i < 9; i++) c.ball(ROSE, [0, -0.78 - i * 0.043, 0.09 + i * 0.002], [0.034, 0.019, 0.018]);
};

const OSTRICH_NECK: Slice[] = [[-0.12, 0.13, 0.13, -0.02], [0.04, 0.095, 0.1], [0.3, 0.072, 0.076, 0.012], [0.55, 0.066, 0.07, 0.006], [0.78, 0.07, 0.076]];
export const ostrichNeck = (c: Clay): void => {
  c.body(PINK, OSTRICH_NECK);
  // Bare skin in soft folds, and a ruff of white fluff at the bottom.
  if (c.fine) for (const y of [0.2, 0.32, 0.44, 0.56, 0.67]) c.ring(PINK, [0, y, 0.008], 0.067, 0.011, [0.12, 0, 0]);
  cover(c, FLUFF, { kind: 'feather', skin: skinOf(OSTRICH_NECK, 0.1, -0.12, 0.012), long: 0.14, wide: 0.045, lift: 0.25, messy: 0.6 });
};

export const ostrichHead = (c: Clay): void => {
  c.ball(PINK, [0, 0, 0], [0.135, 0.125, 0.165]);
  c.ball(PINK, [0, -0.035, 0.11], [0.085, 0.07, 0.09]);
  // A flat beak in two halves, with nostrils and a smile.
  c.body(BEAK, [[0.1, 0.075, 0.034, -0.005], [0.2, 0.066, 0.03, 0.005], [0.27, 0.05, 0.024, 0.012], [0.31, 0.012, 0.01, 0.02]], { at: [0, -0.03, 0], turn: [Math.PI / 2, 0, 0] });
  c.body(of('plastic', 0xd98a22, 0.5), [[0.1, 0.066, 0.02, 0.035], [0.2, 0.055, 0.018, 0.036], [0.27, 0.035, 0.013, 0.034], [0.29, 0.008, 0.006, 0.033]], { at: [0, -0.03, 0], turn: [Math.PI / 2, 0, 0] });
  for (const s of [-1, 1]) c.ball(of('plastic', 0x8a5512, 0.7), [s * 0.028, -0.008, 0.2], [0.009, 0.006, 0.016]);
  eyes(c, ROSE, 0.05, 0.08, 0.09, 0.07);
  // Long lashes, and wisps of hair on top.
  const wisps: Tuft[] = [];
  for (const s of [-1, 1]) for (let i = 0; i < (c.fine ? 5 : 3); i++) wisps.push({ at: [s * (0.055 + i * 0.022), 0.12 - Math.abs(i - 1.5) * 0.008, 0.115], out: [0, 0, 1], way: [s * (i - 1) * 0.3, 1, 0.5], long: 0.05, wide: 0.008, lift: 0.1 });
  const hairs = c.fine ? 22 : 9;
  for (let i = 0; i < hairs; i++) {
    const a = i * 2.4;
    const r = 0.07 * Math.sqrt(i / hairs);
    wisps.push({ at: [Math.sin(a) * r, 0.115 - r * 0.2, -0.04 + Math.cos(a) * r], out: [Math.sin(a), 0.3, Math.cos(a)], way: [Math.sin(a) * 0.5, 1, Math.cos(a) * 0.5 - 0.4], long: 0.11, wide: 0.012, lift: 0.1 });
  }
  c.add(tufts('fur', c.fine, wisps), HAIRS);
};

// --- The kangaroo ---

const ROO = of('fur', 0xb7804a, 0.95);
const ROO_PALE = of('fur', 0xe8c9a0, 0.95);
const ROO_DARK = of('hide', 0x5a3a20, 0.7);
const sandy = (_: Vec, __: number, ___: number, r: number) => (r < 0.2 ? 0x9f6c3c : r > 0.85 ? 0xc99258 : 0xb7804a);

const ROO_BODY: Slice[] = [[0.52, 0.1, 0.1, -0.12], [0.62, 0.29, 0.26, -0.1], [0.85, 0.36, 0.32, -0.04], [1.08, 0.33, 0.3, 0.02], [1.3, 0.25, 0.23, 0.07], [1.48, 0.17, 0.17, 0.11], [1.62, 0.12, 0.13, 0.12], [1.68, 0, 0, 0.12]];
export const rooBody = (c: Clay): void => {
  c.body(ROO, ROO_BODY);
  // A pale tummy, with a pouch and a very small face peeping out of it.
  c.ball(ROO_PALE, [0, 1.0, 0.16], [0.255, 0.37, 0.2], [0.2, 0, 0]);
  c.sweep(ROO_PALE, [[-0.2, 0.93, 0.27], [-0.1, 0.865, 0.35], [0, 0.845, 0.37], [0.1, 0.865, 0.35], [0.2, 0.93, 0.27]], 0.026);
  c.ball(ROO, [0, 0.92, 0.355], [0.075, 0.07, 0.06]);
  c.ball(ROO, [0, 0.9, 0.405], [0.036, 0.03, 0.035]);
  c.ball(ROO_DARK, [0, 0.908, 0.438], [0.013, 0.01, 0.008]);
  for (const s of [-1, 1]) {
    c.ball(ROO, [s * 0.045, 0.99, 0.345], [0.018, 0.045, 0.012], [0, 0, s * -0.25]);
    c.ball(WHITE, [s * 0.03, 0.935, 0.4], [0.017, 0.017, 0.01]);
    c.ball(PUPIL, [s * 0.028, 0.932, 0.409], [0.008, 0.008, 0.005]);
  }
  cover(c, ROO, { kind: 'fur', skin: skinOf(ROO_BODY, 1.6, 0.56), long: 0.13, wide: 0.028, lift: 0.1, messy: 0.7, skip: ([x, y, z]) => z > 0.08 && (x / 0.235) ** 2 + ((y - 1.0) / 0.36) ** 2 < 1, color: sandy });
};

export const rooLeg = (side: number) => (c: Clay): void => {
  const thigh: Slice[] = [[-0.46, 0.08, 0.1, -0.02], [-0.32, 0.15, 0.2, 0.02], [-0.12, 0.185, 0.27, 0.05], [0.08, 0.16, 0.22, 0.04], [0.2, 0, 0, 0.03]];
  c.body(ROO, thigh);
  c.body(ROO, [[-0.74, 0.06, 0.07, -0.06], [-0.6, 0.055, 0.065, -0.08], [-0.42, 0.075, 0.09, -0.04]]);
  // A very long foot, with toes and claws.
  c.sweep(ROO, [[0, -0.7, -0.1], [0, -0.725, 0.08], [0, -0.73, 0.3], [0, -0.735, 0.42]], (t) => 0.082 - Math.abs(t - 0.4) * 0.04, { flat: 0.55, up: [0, 1, 0] });
  for (const [x, z, r] of [[0, 0.46, 0.042], [side * 0.055, 0.42, 0.032], [-side * 0.055, 0.42, 0.032]] as const) {
    c.ball(ROO_DARK, [x, -0.735, z], [r, 0.032, 0.05]);
    c.sweep(CLAW, [[x, -0.73, z + 0.035], [x, -0.74, z + 0.075], [x, -0.757, z + 0.095]], (t) => r * 0.42 * (1 - t * 0.7));
  }
  cover(c, ROO, { kind: 'fur', skin: skinOf(thigh, 0.19, -0.44), long: 0.12, wide: 0.028, lift: 0.1, messy: 0.7, color: sandy });
};

export const rooTail = (c: Clay): void => {
  // A thick tail that props it up, down to the ground and up at its tip.
  const way: Vec[] = [[0, 0.02, 0.06], [0, -0.06, -0.18], [0, -0.17, -0.45], [0, -0.32, -0.75], [0, -0.4, -1.0]];
  c.sweep(ROO, way, (t) => 0.135 - t * 0.085, { up: [0, 1, 0] });
  const locks: Tuft[] = [];
  const count = c.fine ? 120 : 40;
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const k = Math.min(3, Math.floor(t * 4));
    const f = t * 4 - k;
    const [p, q] = [way[k]!, way[k + 1]!];
    const a = i * 2.4;
    const r = (0.135 - t * 0.085) * 0.96;
    locks.push({ at: [Math.sin(a) * r, p[1] + (q[1] - p[1]) * f + Math.cos(a) * r, p[2] + (q[2] - p[2]) * f], out: [Math.sin(a), Math.cos(a), 0], way: [0, q[1] - p[1], q[2] - p[2]], long: 0.12, wide: c.fine ? 0.026 : 0.046, lift: 0.08, color: t > 0.82 ? 0x7a4f2a : i % 5 ? 0xb7804a : 0xa06d3e });
  }
  c.add(tufts('fur', c.fine, locks), { ...ROO, color: 0xffffff });
};

export const rooArm = (side: number) => (c: Clay): void => {
  c.sweep(ROO, [[0, 0.04, 0], [0, -0.1, 0.02], [0, -0.17, 0.07], [0, -0.21, 0.17]], (t) => 0.062 - t * 0.026);
  c.ball(ROO_DARK, [0, -0.215, 0.19], [0.036, 0.028, 0.045]);
  for (const x of [-0.02, 0.003, 0.026]) c.sweep(ROO_DARK, [[x, -0.215, 0.215], [x * 1.2, -0.225, 0.245], [x * 1.3, -0.245, 0.26]], (t) => 0.0115 * (1 - t * 0.6), { sides: c.fine ? 7 : 4 });
  if (c.fine) c.add(tufts('fur', true, Array.from({ length: 24 }, (_, i): Tuft => {
    const t = i / 24;
    return { at: [Math.sin(i * 2.4) * 0.05, -0.02 - t * 0.13, 0.01 + Math.cos(i * 2.4) * 0.045 + t * 0.03], out: [Math.sin(i * 2.4), 0, Math.cos(i * 2.4)], way: [side * 0.1, -1, 0.2], long: 0.08, wide: 0.018, lift: 0.12 };
  })), ROO);
};

export const rooHead = (c: Clay): void => {
  c.ball(ROO, [0, 0.05, 0], [0.165, 0.16, 0.185]);
  c.body(ROO, [[0.05, 0.13, 0.125, -0.03], [0.17, 0.1, 0.095, -0.012], [0.27, 0.08, 0.074, 0], [0.33, 0.055, 0.052, 0.002], [0.352, 0, 0, 0]], { turn: [Math.PI / 2, 0, 0] });
  c.ball(ROO_PALE, [0, -0.05, 0.2], [0.075, 0.045, 0.13]);
  // A black nose, a mouth, whiskers, and cheeks.
  c.ball(ROO_DARK, [0, 0.03, 0.335], [0.042, 0.031, 0.026]);
  for (const s of [-1, 1]) {
    c.ball(PUPIL, [s * 0.018, 0.027, 0.355], [0.01, 0.008, 0.007]);
    c.sweep(ROO_DARK, [[0, -0.01, 0.345], [s * 0.03, -0.035, 0.325], [s * 0.07, -0.028, 0.26]], 0.006, { sides: 5 });
    if (c.fine) for (const y of [-0.01, 0.004, 0.018]) c.sweep(of('hair', 0xf4ead8, 0.6), [[s * 0.05, y - 0.005, 0.3], [s * 0.16, y * 2 + 0.01, 0.29]], 0.002, { sides: 4, steps: 2 });
    // Tall ears, pink inside.
    c.sweep(ROO, [[s * 0.075, 0.16, -0.05], [s * 0.11, 0.3, -0.055], [s * 0.135, 0.455, -0.05]], (t) => 0.058 * Math.sin(Math.PI * (0.25 + t * 0.7)) + 0.004, { flat: 0.4, up: [0, 0, 1] });
    c.sweep(of('hide', 0xe8a896, 0.8), [[s * 0.083, 0.19, -0.03], [s * 0.112, 0.3, -0.031], [s * 0.13, 0.415, -0.033]], (t) => 0.036 * Math.sin(Math.PI * (0.2 + t * 0.7)), { flat: 0.25, up: [0, 0, 1] });
  }
  eyes(c, ROO_DARK, 0.1, 0.13, 0.08, 0.065);
  cover(c, ROO, { kind: 'fur', skin: skinOfBall([0, 0.05, -0.01], [0.168, 0.163, 0.185]), long: 0.075, wide: 0.018, lift: 0.12, messy: 0.7, skip: (p) => p[2] > 0.06, color: sandy });
};

// --- The gorilla ---

const APE = of('fur', 0x2d2b2e, 0.92);
const SKIN = of('hide', 0x55505a, 0.6);
const SKIN_DARK = of('hide', 0x3d3942, 0.7);
const SILVER = 0x8d8a92;
const darks = (_: Vec, __: number, ___: number, r: number) => (r < 0.25 ? 0x232125 : r > 0.85 ? 0x413e45 : 0x302e32);

const APE_BODY: Slice[] = [[-0.12, 0.3, 0.27], [0.05, 0.46, 0.38], [0.35, 0.58, 0.46], [0.65, 0.62, 0.47, 0, 0, 2.2], [0.92, 0.6, 0.42, -0.02, 0, 2.3], [1.1, 0.42, 0.34, -0.02], [1.26, 0, 0, 0]];
export const apeBody = (c: Clay): void => {
  c.body(APE, APE_BODY);
  // A big bare chest and tummy.
  for (const s of [-1, 1]) {
    c.ball(SKIN, [s * 0.19, 0.74, 0.33], [0.225, 0.19, 0.16], [0, s * 0.25, 0]);
    for (const y of [0.47, 0.3]) c.ball(SKIN, [s * 0.12, y, 0.36], [0.14, 0.1, 0.13]);
    c.ball(SKIN_DARK, [s * 0.22, 0.69, 0.485], [0.022, 0.022, 0.012]);
  }
  c.ball(SKIN, [0, 0.5, 0.29], [0.37, 0.4, 0.19]);
  c.ball(SKIN_DARK, [0, 0.27, 0.475], [0.018, 0.028, 0.012]);
  const bare = ([x, y, z]: Vec) => z > 0.1 && (x / 0.36) ** 2 + ((y - 0.56) / 0.38) ** 2 < 1;
  cover(c, APE, { kind: 'fur', skin: skinOf(APE_BODY, 1.25, -0.05), long: 0.2, wide: 0.04, lift: 0.12, messy: 0.75, skip: (p) => bare(p),
    // Silver across its back.
    color: (p, _, __, r) => (p[2] < -0.12 && Math.abs(p[0]) < 0.47 && p[1] > 0.12 && p[1] < 1.02 ? (r < 0.3 ? 0x77747d : r > 0.8 ? 0xa5a2ab : SILVER) : darks(p, 0, 0, r)) });
};

export const apeHead = (c: Clay): void => {
  c.ball(APE, [0, 0.1, -0.01], [0.28, 0.29, 0.27]);
  // The high crest of its skull, and its bare face: heavy brows, a flat nose and a wide mouth.
  c.ball(APE, [0, 0.3, -0.05], [0.18, 0.13, 0.18]);
  c.ball(SKIN, [0, 0.12, 0.165], [0.205, 0.18, 0.08]);
  c.ball(SKIN, [0, -0.04, 0.21], [0.2, 0.125, 0.13]);
  c.sweep(SKIN, [[-0.19, 0.24, 0.2], [-0.09, 0.275, 0.25], [0, 0.245, 0.262], [0.09, 0.275, 0.25], [0.19, 0.24, 0.2]], 0.038);
  for (const s of [-1, 1]) {
    c.ball(SKIN_DARK, [s * 0.045, 0.045, 0.305], [0.045, 0.034, 0.03]);
    c.ball(PUPIL, [s * 0.04, 0.036, 0.33], [0.02, 0.015, 0.01]);
    c.ball(SKIN, [s * 0.3, 0.1, 0], [0.03, 0.065, 0.05], [0, s * 0.4, 0]);
    c.ring(SKIN_DARK, [s * 0.318, 0.1, 0.005], 0.035, 0.01, [0, 0, Math.PI / 2]);
  }
  c.ball(SKIN_DARK, [0, 0.085, 0.29], [0.028, 0.045, 0.025]);
  c.sweep(PUPIL, [[-0.12, -0.05, 0.285], [-0.05, -0.068, 0.328], [0.05, -0.068, 0.328], [0.12, -0.05, 0.285]], 0.011);
  c.sweep(SKIN_DARK, [[-0.1, -0.09, 0.285], [0, -0.107, 0.32], [0.1, -0.09, 0.285]], 0.016);
  if (c.fine) for (const s of [-1, 1]) c.sweep(SKIN_DARK, [[s * 0.075, 0.03, 0.305], [s * 0.125, -0.01, 0.29], [s * 0.14, -0.06, 0.26]], 0.006);
  eyes(c, SKIN_DARK, 0.16, 0.22, 0.09, 0.07);
  cover(c, APE, { kind: 'fur', skin: skinOfBall([0, 0.14, -0.02], [0.285, 0.3, 0.265]), long: 0.14, wide: 0.028, lift: 0.14, messy: 0.7, skip: ([x, y, z]) => z > 0.07 && (x / 0.225) ** 2 + ((y - 0.05) / 0.23) ** 2 < 1, color: darks });
  const crest: Tuft[] = [];
  const count = c.fine ? 40 : 14;
  for (let i = 0; i < count; i++) {
    const [a, r] = [i * 2.4, 0.15 * Math.sqrt(i / count)];
    crest.push({ at: [Math.sin(a) * r, 0.425 - r * 0.45, -0.05 + Math.cos(a) * r], out: [Math.sin(a) * 0.8, 1, Math.cos(a) * 0.8], way: [Math.sin(a), -0.3, Math.cos(a) - 0.6], long: 0.13, wide: c.fine ? 0.028 : 0.05, lift: 0.16, color: i % 6 ? 0x302e32 : 0x6b3d2a });
  }
  c.add(tufts('fur', c.fine, crest), { ...APE, color: 0xffffff });
};

const APE_ARM: Slice[] = [[-1.2, 0.12, 0.12, 0.06], [-1.0, 0.145, 0.15, 0.05], [-0.75, 0.15, 0.155, 0.02], [-0.45, 0.17, 0.175], [-0.12, 0.18, 0.2], [0.08, 0.13, 0.15], [0.15, 0, 0]];
export const apeArm = (side: number) => (c: Clay): void => {
  c.body(APE, APE_ARM);
  // Curled to walk on its knuckles.
  c.ball(SKIN, [0, -1.25, 0.06], [0.13, 0.115, 0.11]);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.068;
    c.sweep(SKIN, [[x, -1.28, 0.06], [x, -1.37, 0.11], [x, -1.375, 0.19], [x, -1.31, 0.215]], 0.038, { sides: c.fine ? 10 : 6 });
    if (c.fine) c.ball(SKIN_DARK, [x, -1.405, 0.13], [0.026, 0.012, 0.026]);
    nail(c, SKIN_DARK, [x, -1.302, 0.248], [0.02, 0.022, 0.009]);
  }
  c.sweep(SKIN, [[-side * 0.1, -1.22, 0.1], [-side * 0.145, -1.28, 0.16], [-side * 0.1, -1.31, 0.23]], (t) => 0.04 - t * 0.008, { sides: c.fine ? 10 : 6 });
  cover(c, APE, { kind: 'fur', skin: skinOf(APE_ARM, 0.145, -1.16), long: 0.21, wide: 0.036, lift: 0.14, messy: 0.75, color: darks });
};

const APE_LEG: Slice[] = [[-0.76, 0.13, 0.15, 0.02], [-0.55, 0.17, 0.18], [-0.28, 0.2, 0.215], [-0.02, 0.2, 0.22], [0.12, 0, 0]];
export const apeLeg = (side: number) => (c: Clay): void => {
  c.body(APE, APE_LEG);
  c.ball(SKIN, [0, -0.77, 0.09], [0.15, 0.065, 0.2]);
  for (let i = 0; i < 4; i++) {
    const x = side * (-0.045 + i * 0.056);
    c.ball(SKIN, [x, -0.785, 0.29 - i * 0.02], [0.032, 0.036, 0.055]);
    nail(c, SKIN_DARK, [x, -0.765, 0.335 - i * 0.02], [0.018, 0.012, 0.015], [0.5, 0, 0]);
  }
  // Its big toe sticks out like a thumb.
  c.sweep(SKIN, [[-side * 0.08, -0.775, 0.1], [-side * 0.165, -0.785, 0.17], [-side * 0.18, -0.79, 0.24]], 0.042, { sides: c.fine ? 10 : 6 });
  cover(c, APE, { kind: 'fur', skin: skinOf(APE_LEG, 0.11, -0.72), long: 0.18, wide: 0.036, lift: 0.13, messy: 0.75, color: darks });
};
