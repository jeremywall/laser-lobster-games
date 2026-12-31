import * as THREE from 'three';
import { airPose, extraOf, lyingPose, swinging } from './acting.ts';
import type { Acting } from './acting.ts';
import { GROOVE_BEATS } from './dances.ts';
import type { Moves } from './dances.ts';
import type { Detail } from './detail.ts';
import { DISCO_BPM } from './disco.ts';
import { LOOPS } from './clips.ts';
import { bodyPose, habitsOf, stepping } from './gait.ts';
import type { Gait } from './gait.ts';
import { hand, nailOf, PALM, skinOf } from './hands.ts';
import { createHat } from './hats.ts';
import type { HatModel } from './hats.ts';
import { malletTilt } from './mallet.ts';
import { bent, loopPose, lowestOf, mixPoses, NO_EXTRA, recordedPose } from './recorded.ts';
import type { RecordedPose } from './recorded.ts';
import { reloadPose } from './reload.ts';
import { Clay, clayMaterial, lightShadow, of, onBody, sculptureWithShadow, surface, tinted } from './sculpt.ts';
import type { Bind, Coat, Sculpture, Slice } from './sculpt.ts';
import { along, ball, capsule, cube, pivot, rod } from './shapes.ts';
import type { Vec } from './shapes.ts';
import type { WeaponId } from './shared.ts';
import { AT, boneIndex, createSkeleton } from './skeleton.ts';
import type { BoneName } from './skeleton.ts';
import { aboutY, fromLine, scaled, times, toLine } from './turns.ts';
import { createGun, HOLDS } from './weapons.ts';
import type { GunModel } from './weapons.ts';

/**
 * People. A person is one smooth skin over a skeleton (skeleton.ts), drawn in one go, with a hat on
 * their head and a weapon in their hands. The body comes in three versions (see detail.ts) that
 * all hang on the same skeleton. They face +z, and +x is their left.
 */

const PANTS = [0x3b4a3a, 0x2f3b52, 0x4a3f33, 0x3d3d46];
const HAIR = [0x5a3a22, 0x1d1613, 0x2e2019, 0x14100e, 0xc98f3f, 0x3b2416];

// --- What moves with which bones ---

const only = (name: BoneName): Bind => {
  const share = [[boneIndex(name), 1]] as const;
  return () => share;
};
/** Going down through these heights, each a bone's own: between two of them it's a smooth mix of both. */
const between = (...stops: [y: number, bone: BoneName][]): Bind => {
  const list = stops.map(([y, name]) => [y, boneIndex(name)] as const);
  return (_x, y) => {
    if (y >= list[0]![0]) return [[list[0]![1], 1]];
    for (let i = 1; i < list.length; i++) {
      const [[above, a], [below, b]] = [list[i - 1]!, list[i]!];
      if (y < below) continue;
      const t = (above - y) / (above - below);
      const k = t * t * (3 - 2 * t);
      return a === b ? [[a, 1]] : [[a, 1 - k], [b, k]];
    }
    return [[list.at(-1)![1], 1]];
  };
};
const TORSO = between([1.56, 'head'], [1.47, 'neck'], [1.41, 'chest'], [1.22, 'chest'], [1.08, 'spine'], [0.98, 'pelvis']);
/** Something stiff on the body, such as a pouch, all moves with the spot it's sewn on at. */
const sewnOn = (y: number): Bind => {
  const share = TORSO(0, y, 0);
  return () => share;
};
const ARM = [0, 1].map((side) => between([1.17, `upperArm${side}` as BoneName], [1.09, `halfElbow${side}` as BoneName], [1.01, `forearm${side}` as BoneName]));
const LEG = [0, 1].map((side) => between([0.55, `hip${side}` as BoneName], [0.45, `halfKnee${side}` as BoneName], [0.35, `knee${side}` as BoneName]));
const BOOT = [0, 1].map((side) => between([0.17, `knee${side}` as BoneName], [0.08, `ankle${side}` as BoneName]));

// --- The simple version: Bonk Royale's own body, its shapes hung on the skeleton ---

const shortCapsule = new THREE.CapsuleGeometry(1, 1, 3, 12);

function simpleBody(c: Clay): void {
  const team = of('quilt', 'team', 0.55);
  const skin = of('skin', 'skin', 0.6);
  const pants = of('cloth', 'pants', 0.92);
  const boots = of('boot', 0x2b2520, 0.75);
  const strap = of('webbing', 0x2a2d33, 0.7);
  const shirt = of('cloth', 0xe9e3d3, 0.92);
  const pouch = of('canvas', 0x4a5236, 0.9);
  const glove = of('leather', 0x2b2520, 0.8);
  // Shirt, a vest in their color with pouches, a belt with a buckle, and a backpack.
  c.bind = only('chest');
  c.add(capsule, shirt, [0, 1.18, 0], [0.22, 0.22, 0.16]);
  c.add(capsule, team, [0, 1.2, 0], [0.235, 0.16, 0.175]);
  for (const x of [-0.11, 0, 0.11]) c.add(cube, pouch, [x, 1.1, 0.17], [0.09, 0.11, 0.05]);
  c.add(capsule, of('canvas', 0x55613f, 0.9), [0, 1.24, -0.24], [0.17, 0.12, 0.09]);
  c.add(cube, of('canvas', 0x45502f, 0.9), [0, 1.08, -0.32], [0.22, 0.1, 0.06]);
  for (const side of [-1, 1]) c.add(cube, strap, [side * 0.12, 1.3, 0], [0.05, 0.3, 0.36]);
  c.add(rod, skin, [0, 1.47, 0], [0.065, 0.1, 0.065]);
  c.bind = only('pelvis');
  c.add(capsule, pants, [0, 0.9, 0], [0.21, 0.1, 0.15], [0, 0, Math.PI / 2]);
  c.add(cube, strap, [0, 0.96, 0], [0.45, 0.07, 0.31]);
  c.add(cube, of('metal', 0xd9b23a, 0.3, 0.8), [0, 0.96, 0.157], [0.07, 0.05, 0.01]);
  c.bind = only('head');
  c.add(ball, skin, [0, 1.6, 0], [0.15, 0.17, 0.155]);
  c.add(ball, skin, [0, 1.575, 0.155], [0.03, 0.035, 0.03]);
  for (const side of [-1, 1]) c.add(ball, skin, [side * 0.15, 1.6, 0], [0.025, 0.045, 0.03]);
  // A big goofy grin.
  c.add(ball, of('skin', 0x5a1f1f, 0.6), [0, 1.515, 0.12], [0.06, 0.022, 0.03]);
  const r = EYE;
  for (const [side, [x, y, z]] of AT.eye.entries()) {
    c.bind = only('head');
    c.add(ball, of('plastic', 0xffffff, 0.15), [x, y, z], [r, r, r * 0.55]);
    c.add(rod, of('metal', 0xdddddd, 0.3), [x, y, z - 0.01], [r * 1.08, 0.012, r * 1.08], along);
    c.bind = only(`pupil${side}` as BoneName);
    c.add(ball, of('plastic', 0x111111, 0.2), [x, y, z + r * 0.42], [r * 0.5, r * 0.5, r * 0.2]);
  }
  for (const side of [0, 1]) {
    const x = side ? 0.12 : -0.12;
    c.bind = only(`hip${side}` as BoneName);
    c.add(capsule, pants, [x, 0.67, 0], [0.085, 0.3, 0.085]);
    c.bind = only(`knee${side}` as BoneName);
    c.add(capsule, pants, [x, 0.25, 0], [0.075, 0.24, 0.075]);
    c.add(ball, pants, [x, 0.45, 0.04], [0.07, 0.06, 0.05]);
    c.bind = only(`ankle${side}` as BoneName);
    c.add(cube, boots, [x, 0.04, 0.05], [0.13, 0.1, 0.26]);
    c.add(cube, of('rubber', 0x15120f, 0.9), [x, -0.005, 0.05], [0.14, 0.03, 0.28]);
    const [ax] = AT.shoulder[side]!;
    c.bind = only(`upperArm${side}` as BoneName);
    c.add(shortCapsule, team, [ax, 1.35, 0], [0.085, 0.08, 0.085]);
    c.add(shortCapsule, shirt, [ax, 1.225, 0], [0.06, 0.1, 0.06]);
    c.bind = only(`forearm${side}` as BoneName);
    c.add(shortCapsule, shirt, [ax, 0.965, 0], [0.055, 0.095, 0.055]);
    c.bind = only(`wrist${side}` as BoneName);
    c.add(ball, glove, [ax, AT.wrist[side]![1] - PALM + 0.01, 0], [0.052, 0.052, 0.052]);
  }
}

// --- The detailed body, full and lighter ---

/** How big a googly eye is. */
const EYE = 0.052;
/** Where the middle of the head is. */
const HEAD: Vec = [0, 1.6, 0];

const SHIRT: Slice[] = [[0.93, 0.2, 0.15], [1.02, 0.2, 0.152], [1.12, 0.208, 0.158], [1.25, 0.222, 0.166], [1.35, 0.205, 0.15], [1.41, 0.15, 0.118], [1.45, 0.092, 0.086], [1.462, 0.07, 0.07]];
const VEST: Slice[] = [[0.99, 0.212, 0.163], [1.05, 0.217, 0.169], [1.14, 0.226, 0.176], [1.25, 0.24, 0.184], [1.33, 0.232, 0.172], [1.385, 0.19, 0.147], [1.42, 0.142, 0.119]];
const HIPS: Slice[] = [[0.785, 0.02, 0.02], [0.8, 0.1, 0.085], [0.83, 0.162, 0.125], [0.89, 0.2, 0.151], [0.95, 0.206, 0.157], [1.01, 0.202, 0.154]];
const PACK: Slice[] = [[1.055, 0.11, 0.05, 0, 0, 3], [1.075, 0.15, 0.076, 0, 0, 3.4], [1.15, 0.166, 0.086, 0, 0, 3.6], [1.3, 0.162, 0.08, 0, 0, 3.6], [1.39, 0.145, 0.068, 0, 0, 3.2], [1.425, 0.1, 0.045, 0, 0, 3], [1.432, 0.01, 0.01, 0, 0, 2]];

const SHIRT_COAT = of('cloth', 0xe9e3d3, 0.9);
const SHIRT_TRIM = of('cloth', 0xcfc6b0, 0.92);
const TEAM = of('quilt', 'team', 0.6);
const TRIM = of('quilt', 'trim', 0.65);
const PANTS_COAT = of('cloth', 'pants', 0.92);
const PANTS_TRIM = of('cloth', 'pantsTrim', 0.92);
const SKIN = of('skin', 'skin', 0.58);
const HAIR_COAT = of('hair', 'hair', 0.85);
const STRAP = of('webbing', 0x2a2d33, 0.72);
const POUCH = of('canvas', 0x4a5236, 0.88);
const POUCH_FLAP = of('canvas', 0x5b6543, 0.86);
const PACK_COAT = of('canvas', 0x55613f, 0.88);
const PACK_TRIM = of('canvas', 0x45502f, 0.88);
const GOLD = of('metal', 0xd9b23a, 0.3, 0.8);
const SILVER = of('metal', 0xb8bcc2, 0.3, 0.8);
const LEATHER = of('boot', 0x2f2822, 0.62);
const LEATHER_LIGHT = of('boot', 0x4a3e34, 0.65);
const SOLE = of('rubber', 0x15120f, 0.9);

/** A square buckle: a frame with a pin across it, facing `turn` round from the front. */
function buckle(c: Clay, at: Vec, wide: number, high: number, turn: Vec, metal = GOLD): void {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn));
  const on = (x: number, y: number, z: number): Vec => {
    const v = new THREE.Vector3(x, y, z).applyMatrix4(m);
    return [at[0] + v.x, at[1] + v.y, at[2] + v.z];
  };
  const t = high * 0.17;
  for (const side of [-1, 1]) {
    c.box(metal, on(0, side * (high - t) / 2, 0), [wide, t, 0.011], turn, 0.003);
    c.box(metal, on(side * (wide - t) / 2, 0, 0), [t, high, 0.011], turn, 0.003);
  }
  c.box(metal, on(wide * 0.12, 0, 0.003), [wide * 0.7, t * 0.75, 0.008], turn, 0.0025);
}

/** A seam round something at a height, with a stitch now and then. */
function hem(c: Clay, paint: Coat, slices: Slice[], y: number, thick: number, lift = 0): void {
  const n = c.fine ? 20 : 12;
  c.sweep(paint, Array.from({ length: n }, (_, i) => onBody(slices, (i / n) * Math.PI * 2, y, lift)), thick, { loop: true, steps: c.fine ? 3 : 2, sides: thick < 0.004 ? 4 : c.fine ? 6 : 4 });
}

function torso(c: Clay): void {
  c.bind = TORSO;
  c.body(SHIRT_COAT, SHIRT);
  c.body(TEAM, VEST);
  hem(c, TRIM, VEST, 0.994, 0.0085);
  hem(c, TRIM, VEST, 1.417, 0.008);
  // Quilted lines round the vest, and seams down its sides and shoulders.
  if (c.fine) for (const y of [1.2, 1.265, 1.33]) hem(c, TRIM, VEST, y, 0.0028, 0.0005);
  for (const side of [-1, 1]) {
    for (const turn of [0.62, 1.35, 2.5]) {
      const line = [1.0, 1.08, 1.17, 1.26, 1.34, 1.4].map((y) => onBody(VEST, side * turn, y, 0.001));
      c.sweep(TRIM, line, 0.0036, { steps: 3, sides: 5 });
      if (c.fine && turn < 1) for (let i = 0; i < 22; i++) {
        const y = 1.005 + i * 0.0178;
        const at = onBody(VEST, side * (turn - 0.055), y, 0.001);
        c.box(TRIM, at, [0.003, 0.009, 0.003], [0, side * turn, 0], 0.0011);
      }
    }
  }
  // The zip up the front, with teeth and a pull.
  c.sweep(STRAP, [1.0, 1.1, 1.2, 1.3, 1.37, 1.405].map((y) => onBody(VEST, 0, y, 0.001)), 0.013, { flat: 0.3, up: [0, 0, 1], steps: 4 });
  const teeth = c.fine ? 34 : 0;
  for (let i = 0; i < teeth; i++) {
    const at = onBody(VEST, (i % 2 ? 1 : -1) * 0.012, 1.012 + i * 0.0112, 0.0055);
    c.box(SILVER, at, [0.0065, 0.0055, 0.004], [0, 0, 0], 0.0012);
  }
  c.bind = sewnOn(1.34);
  c.box(SILVER, onBody(VEST, 0, 1.345, 0.009), [0.016, 0.02, 0.009], [-0.15, 0, 0], 0.003);
  c.box(GOLD, onBody(VEST, 0, 1.318, 0.01), [0.009, 0.034, 0.005], [-0.1, 0, 0], 0.002);
  // Three pouches, each with a flap and a snap.
  c.bind = sewnOn(1.1);
  for (const turn of [-0.56, 0, 0.56]) {
    const at = onBody(VEST, turn, 1.095, 0.014);
    const face: Vec = [0, turn * 0.85, 0];
    const out = (up: number, lift: number): Vec => {
      const p = onBody(VEST, turn, 1.095, 0.014 + lift);
      return [p[0], p[1] + up, p[2]];
    };
    c.box(POUCH, at, [0.09, 0.105, 0.052], face, 0.012);
    c.box(POUCH_FLAP, out(0.034, 0.006), [0.096, 0.046, 0.056], face, 0.012);
    c.turn(GOLD, [[0, -0.003], [0.0085, -0.003], [0.0085, 0.002, 0.002], [0.004, 0.0045, 0.002], [0, 0.0045]], out(0.024, 0.034), [Math.PI / 2, 0, -face[1]], 14);
    if (c.fine) {
      for (const side of [-1, 1]) {
        const slide = new THREE.Vector3(side * 0.036, 0, 0).applyEuler(new THREE.Euler(...face));
        const base = out(-0.02, 0.0265);
        c.box(PACK_TRIM, [base[0] + slide.x, base[1], base[2] + slide.z], [0.0035, 0.052, 0.0035], face, 0.0012);
      }
      c.box(PACK_TRIM, out(-0.043, 0.0255), [0.076, 0.0035, 0.004], face, 0.0012);
    }
  }
  // Two chest pockets, higher up: one with a pen, the other with a little badge.
  c.bind = sewnOn(1.27);
  for (const side of [-1, 1]) {
    const at = onBody(VEST, side * 0.33, 1.262, 0.002);
    const face: Vec = [-0.02, side * 0.24, 0];
    c.box(TEAM, at, [0.078, 0.07, 0.016], face, 0.006);
    c.box(TRIM, [at[0], at[1] + 0.03, at[2] + 0.004], [0.084, 0.022, 0.016], face, 0.005);
    c.ball(GOLD, [at[0], at[1] + 0.028, at[2] + 0.0125], [0.005, 0.005, 0.003]);
  }
  // Down to here is the vest. The collar stands up round the neck, open at the front, in two points.
  c.bind = TORSO;
  const collar = (lift: number) => (u: number, v: number): Vec => {
    // Round from one side of the opening to the other, up and folded back down.
    const a = 0.3 + u * (Math.PI * 2 - 0.6);
    const front = Math.max(0, Math.cos(a));
    const s = v * Math.PI;
    const r = 0.07 + (1 - Math.cos(s)) * 0.0155 + lift;
    const y = 1.447 + Math.sin(s) * 0.034 - (v > 0.5 ? (v - 0.5) * (0.02 + 0.075 * front ** 3) : 0) + 0.004 * Math.cos(a * 2);
    return [Math.sin(a) * r * 1.03, y, Math.cos(a) * r + 0.004];
  };
  c.add(surface(c.fine ? 40 : 20, c.fine ? 12 : 6, collar(0), false), SHIRT_COAT);
  c.add(surface(c.fine ? 40 : 20, c.fine ? 12 : 6, (u, v) => collar(-0.004)(1 - u, v), false), SHIRT_TRIM);
  // Belt, loops and buckle.
  c.bind = sewnOn(0.95);
  const belt: Slice[] = [[0.93, 0.207, 0.158], [0.936, 0.2145, 0.1655], [0.984, 0.2145, 0.1655], [0.99, 0.207, 0.158]];
  c.body(STRAP, belt);
  for (const turn of [0.75, 1.9, -0.75, -1.9, Math.PI]) {
    c.box(PANTS_COAT, onBody(belt, turn, 0.96, 0.002), [0.018, 0.074, 0.012], [0, turn, 0], 0.004);
  }
  buckle(c, onBody(belt, 0, 0.96, 0.007), 0.078, 0.058, [0, 0, 0]);
  if (c.fine) for (const x of [-0.055, -0.07, -0.085]) c.rod(of('webbing', 0x0b0b0d, 0.9), [x, 0.96, 0.166 * Math.sqrt(1 - (x / 0.2145) ** 2)], 0.0032, 0.003, along, 0.0005, 8);
  c.box(STRAP, [0.062, 0.96, 0.161], [0.012, 0.056, 0.01], [0, 0.2, 0], 0.003);
}

function backpack(c: Clay): void {
  c.bind = sewnOn(1.25);
  const at: Vec = [0, 0, -0.245];
  c.body(PACK_COAT, PACK, { at });
  // A lid over the top with a cord, a bottom pocket, and a rolled-up mat strapped underneath it.
  c.body(PACK_TRIM, [[1.335, 0.16, 0.076, 0, 0, 3.4], [1.342, 0.168, 0.087, 0, 0, 3.4], [1.385, 0.158, 0.08, 0, 0, 3.2], [1.43, 0.112, 0.054, 0, 0, 3], [1.442, 0.01, 0.01, 0, 0, 2]], { at });
  c.box(PACK_TRIM, [0, 1.125, -0.335], [0.22, 0.12, 0.052], [0, 0, 0], 0.018);
  c.box(POUCH_FLAP, [0, 1.17, -0.338], [0.228, 0.04, 0.056], [0, 0, 0], 0.014);
  for (const side of [-1, 1]) {
    c.box(PACK_TRIM, [side * 0.168, 1.16, -0.245], [0.034, 0.12, 0.09], [0, 0, 0], 0.014);
    c.box(STRAP, [side * 0.075, 1.25, -0.329], [0.022, 0.2, 0.008], [0, 0, 0], 0.003);
    buckle(c, [side * 0.075, 1.285, -0.336], 0.034, 0.028, [0, Math.PI, 0], SILVER);
    // The straps over the shoulders, sitting on the vest, with a buckle on the front.
    const front = (y: number, lift: number): Vec => {
      const turn = Math.asin(Math.min(1, 0.118 / 0.232));
      const p = onBody(VEST, side * turn, y, lift);
      return [side * 0.118, y, p[2]];
    };
    const path: Vec[] = [front(1.05, 0.012), front(1.15, 0.013), front(1.25, 0.013), front(1.33, 0.013), [side * 0.115, 1.405, 0.098], [side * 0.112, 1.441, 0.03], [side * 0.11, 1.432, -0.05], [side * 0.108, 1.385, -0.125], [side * 0.106, 1.33, -0.17]];
    const up: Vec[] = [[0, 0, 1], [0, 0, 1], [0, 0.1, 1], [0, 0.35, 1], [0, 1, 0.8], [0, 1, 0.1], [0, 1, -0.35], [0, 0.8, -0.9], [0, 0.3, -1]];
    c.sweep(STRAP, path, 0.026, { flat: 0.3, up, steps: 5 });
    buckle(c, [side * 0.118, 1.2, front(1.2, 0.025)[2]], 0.056, 0.036, [-0.06, side * 0.28, 0], SILVER);
  }
  const roll = of('canvas', 0x8a7f5a, 0.92);
  c.turn(roll, [[0, -0.15], [0.03, -0.15, 0.006], [0.043, -0.148, 0.01], [0.043, 0.148, 0.01], [0.03, 0.15, 0.006], [0, 0.15]], [0, 1.032, -0.262], [0, 0, Math.PI / 2]);
  for (const side of [-1, 1]) {
    c.ring(of('canvas', 0x6d6446, 0.92), [side * 0.151, 1.032, -0.262], 0.024, 0.004, [0, 0, Math.PI / 2]);
    c.turn(STRAP, [[0.042, -0.012], [0.0475, -0.01, 0.002], [0.0475, 0.01, 0.002], [0.042, 0.012]], [side * 0.09, 1.032, -0.262], [0, 0, Math.PI / 2]);
  }
  c.sweep(STRAP, [[-0.03, 1.425, -0.235], [-0.026, 1.462, -0.24], [0.026, 1.462, -0.24], [0.03, 1.425, -0.235]], 0.0085, { steps: 4 });
}

function legs(c: Clay): void {
  c.bind = only('pelvis');
  c.body(PANTS_COAT, HIPS);
  c.sweep(PANTS_TRIM, [onBody(HIPS, 0, 0.93, 0.001), onBody(HIPS, 0, 0.88, 0.001), onBody(HIPS, 0, 0.835, 0.001)], 0.0042, { steps: 4 });
  for (const s of [-1, 1]) {
    // Hip pockets, slanting down to the side, and patch pockets behind.
    c.sweep(PANTS_TRIM, [onBody(HIPS, s * 0.75, 0.925, 0.001), onBody(HIPS, s * 1.0, 0.895, 0.002), onBody(HIPS, s * 1.3, 0.875, 0.001)], 0.005, { steps: 4 });
    c.box(PANTS_COAT, onBody(HIPS, Math.PI - s * 0.5, 0.878, -0.002), [0.085, 0.076, 0.014], [0.12, Math.PI - s * 0.38, 0], 0.005);
    c.ball(GOLD, onBody(HIPS, Math.PI - s * 0.5, 0.902, 0.0065), [0.0055, 0.0055, 0.0035]);
  }
  for (const side of [0, 1]) {
    const s = side ? 1 : -1;
    const x = s * 0.12;
    const LEG_SHAPE: Slice[] = [
      [0.115, 0.066, 0.07, -0.002, x], [0.14, 0.083, 0.087, 0, x], [0.2, 0.077, 0.083, 0, x], [0.3, 0.081, 0.089, -0.004, x], [0.38, 0.078, 0.084, -0.002, x], [0.45, 0.077, 0.083, 0.004, x], [0.52, 0.08, 0.086, 0.004, x],
      [0.66, 0.09, 0.095, 0.002, x], [0.8, 0.099, 0.105, 0, x], [0.9, 0.099, 0.104, 0, x], [0.97, 0.078, 0.084, 0, x], [1.0, 0.012, 0.012, 0, x],
    ];
    c.bind = LEG[side]!;
    c.body(PANTS_COAT, LEG_SHAPE);
    // A seam down the outside, and soft folds round the back of the knee and over the boot.
    c.sweep(PANTS_TRIM, [0.16, 0.26, 0.36, 0.45, 0.54, 0.65, 0.76, 0.85].map((y) => onBody(LEG_SHAPE, s * Math.PI / 2, y, 0.0008)), 0.0035, { steps: 3, sides: 5 });
    if (c.fine) {
      for (const [y, from, to, r] of [[0.415, 1.9, 4.38, 0.006], [0.488, 2.0, 4.28, 0.006], [0.185, 0.3, 2.9, 0.0065], [0.17, 3.6, 5.9, 0.006], [0.235, 2.2, 4.4, 0.005]] as const) {
        c.sweep(PANTS_COAT, [0, 0.25, 0.5, 0.75, 1].map((t) => onBody(LEG_SHAPE, from + (to - from) * t, y + Math.sin(t * Math.PI) * 0.012, 0.0005)), (t) => 0.001 + r * Math.sin(t * Math.PI), { steps: 4, sides: 7 });
      }
    }
    hem(c, PANTS_TRIM, LEG_SHAPE, 0.142, 0.007);
    // A knee pad, held on by a strap.
    c.bind = only(`halfKnee${side}` as BoneName);
    c.ball(PANTS_TRIM, [x, 0.452, 0.052], [0.061, 0.068, 0.047]);
    c.box(STRAP, [x, 0.452, 0.098], [0.054, 0.058, 0.014], [0, 0, 0], 0.0065);
    if (c.fine) for (const y of [-0.016, 0, 0.016]) c.box(SOLE, [x, 0.452 + y, 0.105], [0.04, 0.005, 0.006], [0, 0, 0], 0.002);
    // A cargo pocket on the outside of the thigh.
    c.bind = only(`hip${side}` as BoneName);
    c.box(PANTS_COAT, [x + s * 0.092, 0.685, 0.006], [0.03, 0.115, 0.1], [0, 0, -s * 0.06], 0.011);
    c.box(PANTS_TRIM, [x + s * 0.097, 0.733, 0.006], [0.031, 0.034, 0.106], [0, 0, -s * 0.06], 0.009);
    for (const z of [-0.026, 0.038]) c.ball(GOLD, [x + s * 0.114, 0.728, z], [0.0035, 0.0055, 0.0055]);
    // The boot: a shaft that bends at the ankle, a stitched foot, a toe cap, laces and a thick sole.
    c.bind = BOOT[side]!;
    c.body(LEATHER, [[0.045, 0.057, 0.078, -0.004, x], [0.09, 0.058, 0.07, -0.004, x], [0.14, 0.063, 0.068, -0.003, x], [0.178, 0.069, 0.074, -0.002, x], [0.186, 0.061, 0.066, -0.002, x]]);
    c.sweep(LEATHER_LIGHT, Array.from({ length: 10 }, (_, i): Vec => [x + Math.sin(i * 0.6283) * 0.066, 0.18, -0.002 + Math.cos(i * 0.6283) * 0.071]), 0.0085, { loop: true, steps: 3 });
    c.bind = only(`ankle${side}` as BoneName);
    c.body(LEATHER, [[0.006, 0.064, 0.124, 0.052, x, 2.3], [0.03, 0.066, 0.127, 0.052, x, 2.3], [0.058, 0.061, 0.115, 0.044, x, 2.2], [0.082, 0.05, 0.085, 0.022, x], [0.1, 0.03, 0.05, 0.004, x], [0.106, 0.004, 0.004, 0, x]]);
    c.ball(LEATHER_LIGHT, [x, 0.026, 0.128], [0.0605, 0.041, 0.057]);
    c.box(LEATHER_LIGHT, [x, 0.05, -0.068], [0.066, 0.07, 0.022], [0.08, 0, 0], 0.01);
    c.box(LEATHER_LIGHT, [x, 0.185, -0.076], [0.018, 0.04, 0.009], [0, 0, 0], 0.004);
    // Sole and heel, wider than the foot, with treads that show round the edge.
    const slab = (at: Vec, size: Vec) => c.turn(SOLE, [[0, -0.5], [1, -0.5, 0.12], [1, 0.5, 0.2], [0, 0.5]].map(([r, y, b]) => [r! * size[0], y! * size[1], (b ?? 0) * size[1]] as [number, number, number]), at, [0, 0, 0], c.fine ? 30 : 16);
    c.body(SOLE, [[-0.021, 0.01, 0.02, 0.05, x, 2.4], [-0.02, 0.066, 0.132, 0.05, x, 2.4], [-0.006, 0.0705, 0.138, 0.05, x, 2.4], [0.01, 0.07, 0.137, 0.05, x, 2.4], [0.014, 0.062, 0.126, 0.05, x, 2.4]]);
    slab([x, -0.008, -0.04], [0.0605, 0.024, 0.06]);
    const treads = c.fine ? 7 : 0;
    for (let i = 0; i < treads; i++) for (const e of [-1, 1]) c.box(SOLE, [x + e * (0.069 - Math.abs(i - 2.6) ** 2 * 0.0022), -0.008, -0.055 + i * 0.036], [0.013, 0.02, 0.016], [0, 0, 0], 0.004);
    // Tongue, eyelets and laces, tied in a bow.
    c.sweep(LEATHER_LIGHT, [[x, 0.066, 0.112], [x, 0.088, 0.086], [x, 0.12, 0.069], [x, 0.17, 0.073], [x, 0.198, 0.082]], 0.026, { flat: 0.3, up: [[0, 1, 0.4], [0, 1, 0.9], [0, 0.2, 1], [0, 0, 1], [0, -0.1, 1]], steps: 4 });
    const lace = of('webbing', 0xe9e3d3, 0.85);
    const rows = c.fine ? 5 : 3;
    for (let i = 0; i < rows; i++) {
      const t = i / (rows - 1);
      const [y, z] = [0.074 + t * 0.09, 0.111 - Math.sin(Math.min(1, t * 1.6) * Math.PI / 2) * 0.032];
      const slant = i % 2 ? 0.006 : -0.006;
      c.sweep(lace, [[x - 0.027, y - slant, z - 0.007], [x, y, z + 0.0065], [x + 0.027, y + slant, z - 0.007]], 0.0038, { steps: 4, sides: 6 });
      if (c.fine) for (const e of [-1, 1]) c.ball(GOLD, [x + e * 0.0285, y - e * -slant, z - 0.008], [0.0042, 0.0042, 0.0042]);
    }
    if (c.fine) for (const e of [-1, 1]) {
      c.sweep(lace, [[x, 0.166, 0.087], [x + e * 0.018, 0.176, 0.094], [x + e * 0.032, 0.165, 0.092], [x + e * 0.018, 0.158, 0.091], [x, 0.165, 0.089]], 0.0034, { steps: 4, sides: 6 });
      c.sweep(lace, [[x, 0.165, 0.088], [x + e * 0.012, 0.148, 0.094], [x + e * 0.016, 0.13, 0.092]], 0.0034, { steps: 4, sides: 6 });
    }
  }
}

function armsOf(c: Clay): void {
  for (const side of [0, 1]) {
    const s = side ? 1 : -1;
    const [x] = AT.shoulder[side]!;
    // Round at the shoulder, so it turns in its socket like a ball and never opens a gap.
    const SLEEVE: Slice[] = [
      [0.862, 0.036, 0.038, 0, x], [0.9, 0.046, 0.048, 0, x], [0.96, 0.052, 0.054, 0, x], [1.03, 0.055, 0.057, 0, x], [1.09, 0.0565, 0.058, 0, x], [1.15, 0.058, 0.06, 0, x], [1.24, 0.063, 0.066, 0, x],
      [1.33, 0.071, 0.074, 0, x], [1.39, 0.062, 0.066, 0, x], [1.424, 0.034, 0.036, 0, x], [1.432, 0.002, 0.002, 0, x],
    ];
    const CAP: Slice[] = [[1.262, 0.0705, 0.0735, 0, x], [1.27, 0.079, 0.082, 0, x], [1.31, 0.084, 0.087, 0, x], [1.355, 0.086, 0.088, 0, x], [1.4, 0.071, 0.073, 0, x], [1.432, 0.038, 0.04, 0, x], [1.442, 0.002, 0.002, 0, x]];
    c.bind = ARM[side]!;
    c.body(SHIRT_COAT, SLEEVE);
    c.body(TEAM, CAP);
    hem(c, TRIM, CAP, 1.272, 0.0065);
    c.sweep(SHIRT_TRIM, [0.92, 1.0, 1.09, 1.18, 1.26].map((y) => onBody(SLEEVE, Math.PI, y, 0.0006)), 0.0028, { steps: 3, sides: 5 });
    if (c.fine) {
      for (const [y, from, to] of [[1.125, -1.1, 1.1], [1.06, -1.0, 1.2], [1.095, 0.4, 2.2], [1.2, 1.8, 4.2], [0.985, 2, 4.4], [0.935, -0.8, 1.6]] as const) {
        c.sweep(SHIRT_COAT, [0, 0.25, 0.5, 0.75, 1].map((t) => onBody(SLEEVE, from + (to - from) * t, y + Math.sin(t * Math.PI) * 0.009, 0)), (t) => 0.001 + 0.0052 * Math.sin(t * Math.PI), { steps: 4, sides: 7 });
      }
      // A round badge on the shoulder.
      c.turn(GOLD, [[0, -0.003], [0.024, -0.003], [0.024, 0.002, 0.002], [0.019, 0.0035, 0.001], [0, 0.0035]], [x + s * 0.0835, 1.335, 0], [0, 0, -s * (Math.PI / 2 - 0.06)]);
      c.turn(TRIM, [[0, 0], [0.016, 0], [0.015, 0.006, 0.002], [0, 0.006]], [x + s * 0.0835, 1.335, 0], [0, 0, -s * (Math.PI / 2 - 0.06)]);
    }
    // An elbow patch, and a buttoned cuff.
    c.bind = only(`halfElbow${side}` as BoneName);
    c.ball(SHIRT_TRIM, [x, 1.09, -0.034], [0.04, 0.05, 0.03]);
    c.bind = only(`forearm${side}` as BoneName);
    c.body(SHIRT_TRIM, [[0.852, 0.036, 0.04, 0, x], [0.857, 0.047, 0.05, 0, x], [0.898, 0.0505, 0.053, 0, x], [0.905, 0.045, 0.047, 0, x]]);
    c.body(of('cloth', 0x4a4338, 0.95), [[0.8535, 0.001, 0.001, 0, x], [0.8545, 0.037, 0.041, 0, x]]);
    c.ball(GOLD, [x + s * 0.0495, 0.878, 0.008], [0.004, 0.006, 0.006]);
    hand(c, side, AT.wrist[side]!, GRIP, (of) => { c.bind = only(`${of === 'palm' ? 'wrist' : 'fingers'}${side}` as BoneName); });
  }
}

function face(c: Clay): void {
  c.bind = TORSO;
  c.body(SKIN, [[1.4, 0.07, 0.07], [1.46, 0.063, 0.065], [1.52, 0.066, 0.07, 0.004], [1.56, 0.07, 0.072, 0.006]]);
  c.bind = only('head');
  const bump = (d: number, wide: number) => Math.exp(-(d * d) / (wide * wide));
  /** The head's skin: an egg with cheeks, a chin and a brow. */
  const skull = (dir: THREE.Vector3, lift = 0): Vec => {
    const { x, y, z } = dir;
    const cheeks = 0.012 * (bump(Math.hypot(Math.abs(x) - 0.62, y + 0.32, z - 0.72), 0.42));
    const chin = 0.012 * bump(Math.hypot(x, y + 0.82, z - 0.55), 0.36);
    const brow = 0.004 * bump(Math.hypot(Math.abs(x) - 0.35, y - 0.45, z - 0.8), 0.3);
    const out = cheeks + chin + brow + lift;
    const jaw = y < 0 ? 1 - 0.07 * y * y : 1;
    return [x * (0.15 * jaw + out), 1.6 + y * (0.17 + out * 0.6), z * (0.155 + out)];
  };
  const facing = new THREE.Vector3();
  const globe = (at: (d: THREE.Vector3) => Vec, from = 0, to = Math.PI) => (u: number, v: number): Vec => {
    const [a, e] = [u * Math.PI * 2, from + (to - from) * v];
    return at(facing.set(Math.sin(a) * Math.sin(e), -Math.cos(e), Math.cos(a) * Math.sin(e)));
  };
  c.add(surface(c.fine ? 44 : 24, c.fine ? 30 : 16, globe((d) => skull(d))), SKIN);
  // Hair under the hat, down the back and in front of the ears.
  c.add(surface(c.fine ? 48 : 26, c.fine ? 20 : 10, globe((d) => {
    // How low it comes: down to the neck behind, and only the hairline in front.
    const a = Math.atan2(d.x, d.z);
    const side = Math.max(0, Math.min(1, (Math.abs(a) - 0.8) / 0.75));
    const low = 0.44 - 0.76 * side * side * (3 - 2 * side) - Math.max(0, Math.abs(a) - 1.55) * 0.1;
    const e = Math.max(low, d.y);
    const r = Math.sqrt(Math.max(0, 1 - e * e));
    const tuck = -0.02 * Math.min(1, Math.max(0, low - d.y) * 12);
    const lock = c.fine ? 0.0016 * Math.cos(a * 26 + e * 6) : 0;
    return skull(new THREE.Vector3(Math.sin(a) * r, e, Math.cos(a) * r), 0.0085 + tuck + lock);
  }, Math.PI * 0.32, Math.PI)), HAIR_COAT);
  // The nose, with nostrils underneath.
  c.ball(SKIN, [0, 1.576, 0.16], [0.027, 0.029, 0.03]);
  c.sweep(SKIN, [[0, 1.63, 0.148], [0, 1.605, 0.158], [0, 1.585, 0.168]], (t) => 0.011 + t * 0.008, { steps: 4 });
  for (const s of [-1, 1]) {
    c.ball(SKIN, [s * 0.019, 1.567, 0.158], [0.0145, 0.0135, 0.0165]);
    if (c.fine) c.ball(of('skin', 0x3a1a14, 0.9), [s * 0.011, 1.5545, 0.17], [0.0055, 0.0035, 0.006]);
    // Ears with a rim and a hollow.
    c.ball(SKIN, [s * 0.152, 1.6, -0.002], [0.017, 0.043, 0.029], [0, s * 0.25, 0]);
    c.sweep(SKIN, [[s * 0.16, 1.573, 0.006], [s * 0.167, 1.588, -0.022], [s * 0.169, 1.62, -0.026], [s * 0.167, 1.638, -0.006], [s * 0.163, 1.63, 0.014], [s * 0.159, 1.615, 0.016]], 0.0062, { steps: 5, sides: c.fine ? 8 : 5 });
    if (c.fine) c.ball(of('skin', 'blush', 0.75), [s * 0.1635, 1.603, -0.002], [0.006, 0.019, 0.0125], [0, s * 0.25, 0]);
    // Rosy cheeks.
    c.ball(of('skin', 'blush', 0.7), skull(new THREE.Vector3(s * 0.62, -0.3, 0.72).normalize(), -0.0055), [0.034, 0.024, 0.0075], [0.28, s * 0.72, 0]);
  }
  // A big goofy grin: lips round a dark mouth, with teeth and a tongue.
  const smile = (x: number, up: number, out: number): Vec => [x, 1.519 + x * x * 5.2 + up, 0.153 - x * x * 5.4 + out];
  c.add(surface(c.fine ? 20 : 10, c.fine ? 12 : 8, (u, v) => {
    const x = (u - 0.5) * 0.128;
    const open = 0.021 * Math.sqrt(Math.max(0, 1 - (x / 0.064) ** 2));
    const a = v * Math.PI * 2;
    return smile(x, Math.sin(a) * open - open * 0.35, Math.cos(a) * 0.006 - 0.0015);
  }, false), of('skin', 0x4a1518, 0.7));
  const lip = of('skin', 'lip', 0.5);
  const xs = [-0.064, -0.05, -0.03, 0, 0.03, 0.05, 0.064];
  const opening = (x: number) => 0.021 * Math.sqrt(Math.max(0, 1 - (x / 0.064) ** 2));
  c.sweep(lip, xs.map((x) => smile(x, opening(x) * 0.66, 0.003)), (t) => 0.0035 + 0.0022 * Math.sin(t * Math.PI), { steps: 4 });
  c.sweep(lip, xs.map((x) => smile(x, -opening(x) * 1.34, 0.003)), (t) => 0.0035 + 0.0032 * Math.sin(t * Math.PI), { steps: 4 });
  for (const n of [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]) {
    const at = smile(n * 0.0148, opening(n * 0.0148) * 0.3, 0.0035);
    c.box(of('plastic', 0xfffaf0, 0.25), at, [0.0142, Math.abs(n) < 1 ? 0.0145 : 0.0115, 0.006], [0, n * 0.16, n * 0.13], 0.0028);
  }
  c.ball(of('skin', 0xe0686f, 0.5), [0, 1.5, 0.152], [0.026, 0.0065, 0.008]);
  // Googly eyes, set in a rim, under heavy lids and bushy brows.
  const r = EYE;
  for (const [side, [x, y, z]] of AT.eye.entries()) {
    const s = side ? 1 : -1;
    c.bind = only('head');
    c.ball(of('plastic', 0xffffff, 0.12), [x, y, z], [r, r, r * 0.62]);
    c.ring(SKIN, [x, y, z - 0.006], r * 1.02, 0.0095, along);
    c.bind = only(`pupil${side}` as BoneName);
    c.ball(of('plastic', 0x111111, 0.12), [x, y, z + r * 0.5], [r * 0.5, r * 0.5, r * 0.2]);
    c.ball(of('plastic', 0xffffff, 0.1, 0, 0.5), [x - r * 0.16, y + r * 0.18, z + r * 0.67], [r * 0.13, r * 0.13, r * 0.05]);
    // The upper lid closes when they blink. The lower one stays put.
    c.bind = only('lids');
    const lid = (from: number, to: number, size: number) => (u: number, v: number): Vec => {
      const [a, e] = [(u - 0.5) * Math.PI, from + (to - from) * v];
      // A slice of a ball round the eye, hinged at its corners.
      return [x + Math.sin(a) * r * size, y + Math.cos(a) * Math.sin(e) * r * size, z + Math.cos(a) * Math.cos(e) * r * size * 0.74];
    };
    c.add(surface(c.fine ? 22 : 12, c.fine ? 8 : 4, lid(0.62, 2.1, 1.1), false), SKIN);
    c.sweep(of('hair', 'lash', 0.7), [0.04, 0.2, 0.35, 0.5, 0.65, 0.8, 0.96].map((u) => lid(0.62, 1, 1.105)(u, 0)), (t) => 0.0018 + 0.0022 * Math.sin(t * Math.PI), { steps: 3, sides: 6 });
    c.bind = only('head');
    c.add(surface(c.fine ? 20 : 10, c.fine ? 5 : 3, lid(-1.75, -0.92, 1.07), false), SKIN);
    c.sweep(HAIR_COAT, [[x - s * 0.043, y + 0.056, z + 0.025], [x - s * 0.018, y + 0.068, z + 0.034], [x + s * 0.016, y + 0.068, z + 0.024], [x + s * 0.043, y + 0.053, z - 0.001]], (t) => 0.0062 + 0.0045 * Math.sin(Math.min(1, t * 1.1) * Math.PI), { flat: 0.75, up: [0, 0.3, 1], steps: 6 });
  }
}

/** How bent the fingers are modeled: round a grip. The fingers' bone opens them from there. */
const GRIP = 0.95;
/** How far they open when there's nothing in them. */
const RELAXED = 0.62;

const bodies = new Map<Detail, Sculpture>();
/** Everyone's body in one version, made once: only the colors are each person's own. */
function bodyShape(version: Detail): Sculpture {
  let made = bodies.get(version);
  if (!made) {
    const c = new Clay(version, 0.62);
    if (version === 'simple') simpleBody(c);
    else for (const build of [torso, backpack, legs, armsOf, face]) build(c);
    made = c.build();
    if (version === 'full') made = sculptureWithShadow(made, bodyShape('lighter'));
    // Room for every pose, so nobody blinks out at the edge of the view. Working it out from the pose would be slow.
    made.shape.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.7);
    bodies.set(version, made);
  }
  return made;
}

// --- Posing ---

export interface PersonModel {
  group: THREE.Group;
  /**
   * `dance` is 0 to 1: how much they're dancing, out in a disco storm. `emote` is a dance emote's
   * pose (see dances.ts), which takes over the whole body and puts the gun away. `sprint` is 0 to
   * 1: how much they're sprinting, for a bigger arm swing and a lean forward. `gait` is how
   * they're walking (see gait.ts): the steps, and the bob and sway of the body. `slide` is 0 to 1:
   * how far into a slide's pose they are (see slide.ts), low and leaning back with one leg out in front.
   * `airborne` is hanging in the air: under a parachute or in a bubble. Jumping, landing, being hit, falling over and getting
   * up are in `acting` (see acting.ts), which needs none of these.
   * `slope` is how far the ground under them rises for each unit to their left, and ahead, for their feet to stand on.
   * `swing` is how far into its strike their mallet is (see swingAt in mallet.ts), and `swung` how long ago they began to swing it, in seconds, for the body to go with it. `reload` is how
   * far they are into reloading their gun, 0 to 1, or null when they aren't, and `loaded` is whether
   * there's anything in it. `wheel` is how far they're turning a vehicle's steering wheel, -1 to 1, or null when they aren't driving.
   */
  pose(p: {
    gait: Gait; pitch: number; weapon: WeaponId; airborne: boolean; hurt: number; dance?: number; emote?: Moves | null;
    sprint?: number; slide?: number; swing?: number; swung?: number; sit?: boolean; slope?: readonly [number, number]; reload?: number | null; loaded?: boolean; wheel?: number | null; acting?: Acting;
  }): void;
  /** Where the weapon's barrel ends, in the world. */
  muzzle(target: THREE.Vector3): THREE.Vector3;
  /** Draws this version of them, and of the weapon they're holding. Each is made the first time it's asked for. */
  detail(version: Detail): void;
}

/** A googly eye's pupil. It rolls around inside and settles at the bottom, like a real one. */
function googly(pupil: THREE.Bone) {
  const rest = pupil.position.clone();
  const at = new THREE.Vector2(0, -0.45);
  const speed = new THREE.Vector2();
  const out = new THREE.Vector2();
  return (dt: number, shake: number) => {
    // Pulled down, slowed by friction, and knocked about by running and getting hit.
    speed.y -= 9 * dt;
    speed.x += (Math.random() - 0.5) * shake * dt * 60;
    speed.y += (Math.random() - 0.45) * shake * dt * 60;
    speed.multiplyScalar(Math.exp(-3 * dt));
    at.addScaledVector(speed, dt);
    if (at.length() > 0.55) {
      at.setLength(0.55);
      // Bounce off the rim, losing most of the speed.
      out.copy(at).normalize();
      speed.addScaledVector(out, -1.6 * speed.dot(out));
    }
    pupil.position.set(rest.x + at.x * EYE, rest.y + at.y * EYE, rest.z);
  };
}

/** How far out from the body the arms hang at rest. */
const ARM_REST = 0.3;
/** Where a person holds their gun, in the space they aim in, which turns about AIM_FROM. */
const GUN_HELD: Vec = [0.04, -0.1, 0.32];
const AIM_FROM: Vec = [0, 1.38, 0];
/** How far the left shoulder turns forward to reach the front of a gun. */
const STANCE = 0.42;
/** How much of looking up and down is done with the chest. The arms do the rest. */
const CHEST_NOD = 0.16;
/** How much of the back's bend is at the waist. The rest is higher up. */
const WAIST = 0.45;
/** How long it takes to blend into another sort of move (jumping, sitting down, a dance), in seconds. */
const BLEND = 0.16;
/** And into or out of a recorded dance, which can be facing any way: a bit longer, so nobody whips round. */
const DANCE_BLEND = 0.28;
/** Not posed for this long, in seconds, they start over without blending. */
const AWAY = 0.3;
/** How far the elbows swing with the recorded arms, though the hands stay on the weapon. */
const ELBOW_SWING = 0.4;
/** How much further out the elbows are held meanwhile, clear of a chest that leans and turns. */
const ELBOW_OUT = 1.3;
/** How much of the disco groove's bending and turning the chest does. */
const GROOVE_CHEST = 0.7;
/** Every recorded dance is a sort of move of its own, from this one on, so they all blend into each other. */
const LOOP_SORTS = 10;
const LOOP_NAMES = Object.keys(LOOPS);
/** How long a blink lasts, and the least and most time between two, in seconds. */
const BLINK = 0.14;
const BLINK_EVERY: [number, number] = [1.8, 5.5];

/** Which way a hand is turned on a gun, from hanging down: round an upright handle, or flat underneath with the palm up. */
const FIST = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
const UNDER = (() => {
  const along = new THREE.Vector3(-0.5, 0.12, 0.8).normalize();
  const palm = new THREE.Vector3(0, 1, 0).addScaledVector(along, -along.y).normalize();
  const [x, y] = [palm.clone().negate(), along.clone().negate()];
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
})();
/** Where the wrist is from what the hand holds, as the hand hangs: up by a palm, and out to its own side. */
const WRIST_OFF = [0, 1].map((side) => new THREE.Vector3((side ? 1 : -1) * 0.026, PALM + 0.012, -0.006));
/** Flat under something it's closer up against it. */
const UNDER_OFF = new THREE.Vector3(0.008, PALM + 0.012, -0.006);

/** Everything below the neck but the arms, stood on the ground. Moves are mixed in this space, so the weapon can keep its own. */
class Stance {
  readonly at = new THREE.Vector3();
  readonly pelvis = new THREE.Quaternion();
  readonly chest = new THREE.Quaternion();
  readonly hip = [new THREE.Quaternion(), new THREE.Quaternion()] as const;
  readonly knee: [number, number] = [0, 0];
  readonly ankle = [new THREE.Quaternion(), new THREE.Quaternion()] as const;
  /** How far the weapon moves with the shoulders. */
  readonly carry = new THREE.Vector3();

  copy(from: Stance): this {
    return this.mix(from, 1);
  }
  /** Goes `share` of the way to another. */
  mix(to: Stance, share: number): this {
    this.at.lerp(to.at, share);
    this.carry.lerp(to.carry, share);
    this.pelvis.slerp(to.pelvis, share);
    this.chest.slerp(to.chest, share);
    for (const side of [0, 1] as const) {
      this.hip[side].slerp(to.hip[side], share);
      this.knee[side] += (to.knee[side] - this.knee[side]) * share;
      this.ankle[side].slerp(to.ankle[side], share);
    }
    return this;
  }
}

/** A stance as plain numbers, for feeling where its lowest bit is. */
const plain = ({ at, pelvis, chest, hip, knee, ankle }: Stance): Parameters<typeof lowestOf>[0] => ({
  at: at.toArray(), pelvis: pelvis.toArray(), chest: chest.toArray(), hip: [hip[0].toArray(), hip[1].toArray()], knee, ankle: [ankle[0].toArray(), ankle[1].toArray()],
});

/** A player, in their own color. `look` picks their skin, trousers, hair and hat. */
export function createPerson(color: string, look: number, version: Detail = 'full'): PersonModel {
  const group = new THREE.Group();
  const skeleton = createSkeleton();
  const { pelvis, spine, chest, neck, head, shoulder, elbow, wrist, hip, knee, ankle } = skeleton.joints;
  const { fingers, pupil, lids } = skeleton.helpers;
  group.add(skeleton.root);
  const team = new THREE.Color(color);
  const skin = new THREE.Color(skinOf(look));
  const hair = new THREE.Color(HAIR[look % HAIR.length]!);
  const pants = new THREE.Color(PANTS[look % PANTS.length]!);
  const palette = {
    team, trim: team.clone().multiplyScalar(0.62), skin, nail: nailOf(look), hair, lash: hair.clone().multiplyScalar(0.5),
    pants, pantsTrim: pants.clone().multiplyScalar(0.72), lip: skin.clone().lerp(new THREE.Color(0xb03a48), 0.45), blush: skin.clone().lerp(new THREE.Color(0xe8604c), 0.13),
  };

  // The hat sits on the middle of the head, a little above the joint it nods on.
  const crown = pivot(head, 0, HEAD[1] - AT.head[1], 0);
  const versions = new Map<Detail, { body: THREE.SkinnedMesh; hat: HatModel }>();
  let shown: { body: THREE.SkinnedMesh; hat: HatModel } | null = null;
  let now: Detail = version;
  const guns = new Map<WeaponId, GunModel>();
  let held: GunModel | null = null;
  const detail = (to: Detail) => {
    now = to;
    held?.detail(to);
    let next = versions.get(to);
    if (next && next === shown) return;
    if (!next) {
      const body = lightShadow(new THREE.SkinnedMesh(tinted(bodyShape(to), palette), clayMaterial()));
      body.castShadow = true;
      body.bind(skeleton.skin, new THREE.Matrix4());
      // A fixed one, big enough for every pose (see bodyShape).
      body.boundingSphere = body.geometry.boundingSphere;
      next = { body, hat: createHat(look, color, to) };
      group.add(body);
      crown.add(next.hat.group);
      versions.set(to, next);
    }
    if (shown) shown.body.visible = shown.hat.group.visible = false;
    shown = next;
    shown.body.visible = shown.hat.group.visible = true;
  };
  detail(version);

  // The weapon turns about the shoulders to aim up and down, and the hands follow it.
  const aim = pivot(group, ...AIM_FROM);
  const eyes = pupil.map(googly);
  let blinkAt = performance.now() / 1000 + 1 + Math.random() * 4;
  let last = performance.now();
  const spot = new THREE.Vector3();
  const off = new THREE.Vector3();
  const turned = new THREE.Quaternion();
  const swung = new THREE.Quaternion();
  const facing = new THREE.Quaternion();
  const tilt = new THREE.Euler();
  const poles = [new THREE.Vector3(-0.55, -1, -0.15), new THREE.Vector3(0.75, -1, 0)];
  const elbowsOut = poles.map((pole) => pole.clone());
  // The recordings' moves, and blending between those and the others.
  const stanceNow = new Stance();
  const recorded = new Stance();
  const before = new Stance();
  const upright = new THREE.Quaternion();
  let sort = -1;
  let blend = 0;
  /** How long this blend takes, in seconds. */
  let blendOver = BLEND;
  /** How the arms were as they last let go of a weapon, or took hold of one, to blend from. */
  const armBones = [...shoulder, ...elbow, ...wrist];
  const armsBefore = armBones.map(() => new THREE.Quaternion());
  /** What the arms were doing: holding a weapon (-1), or which sort of move without one. */
  let armsAt = -1;
  let armBlend = 0;
  /** Nobody stands still in time with their neighbor. */
  const own = habitsOf(look);
  /** How the head was turned from the chest, to blend a dance's into looking where they look. */
  const headNow = new THREE.Quaternion();
  const headBefore = new THREE.Quaternion();
  let headBlend = 0;

  /**
   * Puts a recording (`played`) on the bones, `share` of the way, and blends every sort of move into the next (`next` is which
   * it is), `fade` further along the blend this frame. The bones are posed for the other moves already. Sliding, `under` is how the ground leans, to keep them out of it. `nod` and `roll` are how the chest tips with the weapon.
   */
  const play = (played: RecordedPose | null, share: number, next: number, fade: number, fresh: boolean, nod: number, roll: number, under: readonly [number, number] | null) => {
    if (sort !== next && !fresh) {
      before.copy(stanceNow);
      blend = 1;
    } else blend = fresh ? 0 : Math.max(0, blend - fade);
    sort = next;
    const pose = stanceNow;
    pose.pelvis.copy(group.quaternion).multiply(pelvis.quaternion);
    pose.chest.copy(pose.pelvis).multiply(spine.quaternion).multiply(chest.quaternion);
    pose.at.set(...AT.pelvis).applyQuaternion(group.quaternion);
    pose.at.y += group.position.y;
    pose.carry.set(0, 0, 0);
    for (const side of [0, 1] as const) {
      pose.hip[side].copy(hip[side].quaternion);
      pose.knee[side] = knee[side].rotation.x;
      pose.ankle[side].copy(ankle[side].quaternion);
      elbowsOut[side]!.copy(poles[side]!);
    }
    pelvis.position.set(...AT.pelvis);
    if (!played && blend <= 0 && !under) return;
    if (played) {
      recorded.at.set(...played.at);
      recorded.pelvis.set(...played.pelvis);
      recorded.chest.set(...played.chest).multiply(turned.setFromEuler(tilt.set(nod, 0, roll)));
      for (const side of [0, 1] as const) {
        recorded.hip[side].set(...played.hip[side]);
        recorded.knee[side] = played.knee[side];
        recorded.ankle[side].set(...played.ankle[side]);
        elbowsOut[side]!.x *= 1 + ELBOW_OUT * share;
        elbowsOut[side]!.z += played.arm[side][2] * ELBOW_SWING * share;
      }
      // Where the shoulders' middle has got to, for the weapon to go with it.
      upright.copy(group.quaternion).invert();
      recorded.carry.set(...played.shoulders);
      recorded.carry.y -= group.position.y;
      recorded.carry.applyQuaternion(upright).sub(off.set(...AIM_FROM));
      pose.mix(recorded, share);
    }
    if (under) {
      const lift = Math.max(0, -lowestOf(plain(pose), under));
      pose.at.y += lift;
      pose.carry.y += lift;
    }
    if (blend > 0) pose.mix(before, blend * blend * (3 - 2 * blend));
    // Back onto the bones, which hang in the group that leans with the weapon.
    upright.copy(group.quaternion).invert();
    pelvis.position.copy(pose.at);
    pelvis.position.y -= group.position.y;
    pelvis.position.applyQuaternion(upright);
    pelvis.quaternion.copy(upright).multiply(pose.pelvis);
    turned.copy(pose.pelvis).invert().multiply(pose.chest);
    spine.quaternion.identity().slerp(turned, WAIST);
    chest.quaternion.copy(spine.quaternion).invert().multiply(turned);
    for (const side of [0, 1] as const) {
      hip[side].quaternion.copy(pose.hip[side]);
      knee[side].rotation.x = pose.knee[side];
      ankle[side].quaternion.copy(pose.ankle[side]);
    }
  };

  /** Puts a hand on a spot in the gun's own space. */
  const hold = (side: number, gun: GunModel, at: readonly [number, number, number], way: THREE.Quaternion, strike: number, mallet: boolean) => {
    spot.set(...at);
    turned.copy(way);
    if (mallet) {
      // The mallet tips forward as it swings, and the hands go with its handle.
      const { tip, lean } = malletTilt(strike);
      swung.setFromEuler(tilt.set(tip, 0, lean));
      spot.applyQuaternion(swung);
      turned.premultiply(swung);
    }
    spot.add(off.copy(way === UNDER ? UNDER_OFF : WRIST_OFF[side]!).applyQuaternion(turned));
    spot.applyMatrix4(gun.group.matrix).applyMatrix4(aim.matrix);
    turned.premultiply(gun.group.quaternion).premultiply(aim.quaternion);
    skeleton.reach(side, spot, turned, elbowsOut[side]!);
    fingers[side]!.rotation.z = 0;
  };

  return {
    group,
    detail,
    pose({ gait, pitch, weapon, airborne, hurt, dance = 0, emote = null, sprint = 0, slide = 0, swing = 0, swung = Infinity, sit = false, slope, reload = null, loaded = true, wheel = null, acting }) {
      const clock = performance.now();
      const dt = Math.min(0.05, (clock - last) / 1000);
      const fresh = sort < 0 || clock - last > AWAY * 1000;
      last = clock;
      const walking = stepping(gait);
      /** Down on the ground, or getting up; and off it, from a jump or a throw. */
      const lying = !!acting && acting.lying !== 'no' && !emote;
      const flying = !!acting?.air && !airborne && !sit && !emote;
      const run = airborne || flying || lying ? 0 : sprint * walking;
      const cycle = gait.phase * Math.PI * 2;
      // The bob, sway and twist of the body with each step; none of it in the air.
      const ground = airborne || flying || lying ? 0 : 1;
      const body = bodyPose(gait);
      // Standing still, a slow breath in and out.
      const breathe = Math.sin((clock / 1000) * 2.2) * (1 - walking) * ground;
      // Dancing in a disco storm: the gun's waved side to side on every beat, and the body's from a recording (below).
      const beat = (clock / 1000) * (DISCO_BPM / 60) * Math.PI;
      const groove = airborne || flying || lying ? 0 : dance;
      const dip = groove * Math.abs(Math.sin(beat));
      // The recordings turn these every way; the rest only one.
      for (const joint of ankle) joint.rotation.set(0, 0, 0);
      hip.forEach((leg, side) => {
        if (airborne) {
          leg.rotation.set(-0.5 + (side ? 1 : -1) * 0.25, 0, 0);
          knee[side]!.rotation.x = 0.7;
          ankle[side]!.rotation.x = 0.3;
          return;
        }
        // Standing straight, for a slide to go down from. Standing and walking about are all recordings.
        leg.rotation.set(0, 0, 0);
        knee[side]!.rotation.x = 0;
      });
      group.position.y = body.bob * ground + breathe * 0.004 - groove * 0.08 * Math.abs(Math.sin(beat));
      group.rotation.y = groove * 0.3 * Math.sin(beat / 2);
      // The gun stays where they aim, nodding a little with each step, and the shoulders turn against the hips.
      aim.rotation.x = -pitch * 0.85 + (0.035 * body.size * body.step + 0.012 * breathe) * ground;
      aim.rotation.y = -0.35 * body.twist * ground;
      aim.rotation.z = groove * 0.35 * Math.sin(beat / 2) + 0.03 * body.size * Math.sin(cycle) * ground;
      const look: Vec = [-pitch * 0.4 + 0.01 * breathe, 0, groove * 0.2 * Math.sin(beat)];
      group.rotation.z = groove * 0.12 * Math.sin(beat / 2 + 1) + (body.sway + body.tilt) * ground;
      // Sprinting: leaning into it, with the arms (and the gun in them) pumping in time with the legs.
      group.rotation.x = run * 0.16 + body.lean * ground;
      aim.rotation.x += Math.sin(cycle) * run * 0.3;
      aim.rotation.z += Math.cos(cycle) * run * 0.18;
      // Swinging the mallet: the arms go up and come down with it, and the body leans into it.
      const strike = weapon === 'mallet' ? swing : 0;
      aim.rotation.x += strike * 0.45;
      group.rotation.x += Math.max(0, strike) * 0.12;
      if (slide > 0.001 && !emote) {
        // Sliding: dropped low and leaning back, one leg out straight in front and the other
        // tucked under. The arms keep aiming where they look.
        const mix = (from: number, to: number) => from + (to - from) * slide;
        hip.forEach((leg, side) => {
          leg.rotation.set(mix(leg.rotation.x, side ? -0.75 : -1), mix(leg.rotation.y, 0), mix(leg.rotation.z, side ? 0 : -0.15));
          knee[side]!.rotation.x = mix(knee[side]!.rotation.x, side ? 0.1 : 2.2);
          ankle[side]!.rotation.x = mix(ankle[side]!.rotation.x, side ? -0.2 : 0);
        });
        group.position.y = mix(group.position.y, -0.55);
        group.rotation.x = mix(group.rotation.x, -0.45);
        group.rotation.z = mix(group.rotation.z, 0);
        // Leaning back tips the arms up: turn them back down so the gun stays on the aim.
        aim.rotation.x += 0.45 * slide;
        look[0] += 0.3 * slide;
      }
      if (sit) {
        // On the giant pigeon: sat on a cushion with both legs out in front, looking about.
        hip.forEach((leg, side) => {
          leg.rotation.set(-1.4, 0, (side ? 1 : -1) * 0.16);
          knee[side]!.rotation.x = 0.32;
          ankle[side]!.rotation.x = -0.1;
        });
        group.position.y = -0.66;
        group.rotation.x = -0.08;
      }
      if (emote) {
        // A dance emote: the whole body follows it, and the gun is put away.
        hip.forEach((leg, side) => {
          leg.rotation.set(-emote.legs[side]!, 0, 0);
          knee[side]!.rotation.x = emote.knees[side]!;
          ankle[side]!.rotation.x = 0;
        });
        group.position.y = emote.lift;
        group.rotation.set(emote.tip, emote.turn, emote.lean + hurt * 0.08 * Math.sin(hurt * 20));
        look[0] = 0;
        look[1] = emote.headTurn;
        look[2] = emote.headTilt;
      }
      // Driving a vehicle, both hands are on the steering wheel, so the gun's put away.
      // Flat on their back, it's dropped beside them.
      const down = lying && acting.lying === 'fallen';
      const away = !!emote || wheel !== null || down;
      aim.visible = !away;

      // The back: the hips turn one way and the shoulders the other, with the left one forward to reach the
      // front of the gun. Far off and at Low they stand square, as they always did.
      const stance = away || now === 'simple' || weapon === 'mallet' ? 0 : -STANCE;
      const upper = away ? 0 : aim.rotation.y + stance;
      pelvis.rotation.set(0, 0, 0);
      spine.rotation.set(0, upper * 0.4, away ? 0 : aim.rotation.z * 0.3);
      chest.rotation.set(away ? 0 : Math.max(-0.2, Math.min(0.2, aim.rotation.x * CHEST_NOD)), upper * 0.6, away ? 0 : aim.rotation.z * 0.3);
      // Standing, running every way, jumping, falling over and getting up are recordings of real people. The rest is posed by now, and blends in and out of them.
      const clip = emote?.clip ?? null;
      const aside = (!!emote && !clip) || wheel !== null || airborne || sit;
      const share = aside ? 0 : clip || lying || flying ? 1 : 1 - slide;
      const turnedBy = group.rotation.y + upper;
      let played: RecordedPose | null = null;
      if (share > 0) {
        if (clip) played = loopPose(...clip);
        else if (lying) played = lyingPose(acting, slope ?? [0, 0], clock / 1000);
        else if (flying) {
          played = airPose(acting, gait.turn, turnedBy);
          if (strike) played = bent(played, swinging(NO_EXTRA, swung).chest);
        }
        else {
          const extra = swinging(acting ? extraOf(acting, walking) : NO_EXTRA, weapon === 'mallet' ? swung : Infinity);
          // Dancing on the run: a bounce on every beat.
          played = recordedPose({ gait, time: clock / 1000 + own.time, own, upper: turnedBy, extra: { ...extra, sink: extra.sink + dip * walking * 0.08 }, ...(slope && { slope }) });
          const grooving = groove * (1 - walking);
          if (grooving > 0.001) {
            // Everyone's on the beat, but not all on the same step.
            const step = loopPose('groove', ((clock / 1000) * (DISCO_BPM / 60) + own.stand) / GROOVE_BEATS);
            // The shoulders go with it only so far, as the weapon in their hands stays on the aim.
            const chest = fromLine(...scaled(toLine(step.chest), GROOVE_CHEST));
            played = mixPoses(played, { ...step, chest: times(chest, aboutY(turnedBy)) }, grooving);
          }
        }
      }
      const next = clip ? LOOP_SORTS + LOOP_NAMES.indexOf(clip[0]) : emote ? 3 : airborne ? 1 : aside ? 2 : lying ? 4 : flying ? 5 : 0;
      // In or out of a dance the head has to come round too.
      const dancing = next >= LOOP_SORTS || sort >= LOOP_SORTS;
      if (next !== sort) blendOver = dancing ? DANCE_BLEND : BLEND;
      const fade = dt / blendOver;
      if (next !== sort && !fresh && dancing) {
        headBefore.copy(headNow);
        headBlend = 1;
      } else headBlend = fresh ? 0 : Math.max(0, headBlend - fade);
      play(played, share, next, fade, fresh, lying || clip ? 0 : chest.rotation.x, lying || clip ? 0 : aim.rotation.z * 0.6, slide > 0.001 && !aside ? slope ?? [0, 0] : null);
      aim.position.set(...AIM_FROM).add(stanceNow.carry);
      // Whatever the back does, the head looks where they look: half of it from the neck. Down on their back, it goes with the chest.
      facing.copy(pelvis.quaternion).multiply(spine.quaternion).multiply(chest.quaternion).invert();
      turned.setFromEuler(tilt.set(...look));
      facing.multiply(turned);
      if (down) facing.slerp(turned.identity(), 0.85);
      if (played?.head && clip) facing.set(...played.head);
      if (headBlend > 0) facing.slerp(headBefore, headBlend * headBlend * (3 - 2 * headBlend));
      headNow.copy(facing);
      neck.quaternion.identity().slerp(facing, 0.5);
      head.quaternion.copy(neck.quaternion).invert().multiply(facing);

      let gun = guns.get(weapon);
      if (!gun) {
        gun = createGun(weapon, now);
        gun.group.position.set(...GUN_HELD);
        // Turned, then tipped, then rolled.
        gun.group.rotation.order = 'YXZ';
        guns.set(weapon, gun);
        aim.add(gun.group);
      }
      if (held !== gun) {
        if (held) held.group.visible = false;
        held = gun;
        gun.detail(now);
      }
      gun.swing?.(strike);
      // Reloading: the gun comes round to be worked on, and the free hand does the work, with its arm reaching after it.
      const act = reload === null || emote ? null : reloadPose(weapon, reload);
      gun.load?.(act, loaded);
      const [mx, my, mz] = act?.move ?? [0, 0, 0];
      gun.group.position.set(GUN_HELD[0] + mx, GUN_HELD[1] + my, GUN_HELD[2] + mz);
      gun.group.rotation.set(-(act?.tip ?? 0), act?.turn ?? 0, act?.roll ?? 0);
      gun.group.visible = !away;

      const arms = away ? next : -1;
      if (arms !== armsAt || fresh) {
        armBlend = fresh ? 0 : 1;
        armsAt = arms;
        armBones.forEach((b, i) => armsBefore[i]!.copy(b.quaternion));
      } else armBlend = Math.max(0, armBlend - fade);
      if (away) {
        for (const side of [0, 1]) {
          const out = side ? 1 : -1;
          skeleton.relax(side);
          shoulder[side]!.rotation.set(-(emote?.armsUp[side] ?? 0), 0, out * (ARM_REST + (emote?.armsOut[side] ?? 0)));
          elbow[side]!.rotation.set(-(emote?.elbows[side] ?? 0), 0, 0);
          fingers[side]!.rotation.z = out * RELAXED;
          if (wheel !== null && !emote) {
            // Out in front and in toward each other, one up and the other down as they steer.
            shoulder[side]!.rotation.set(-0.95 + out * wheel * 0.22, 0, out * -0.12);
            elbow[side]!.rotation.x = -0.5;
            fingers[side]!.rotation.z = 0;
          }
          if ((down || clip) && played?.arms) {
            shoulder[side]!.quaternion.set(...played.arms.upper[side]!);
            elbow[side]!.rotation.set(-played.arms.elbow[side]!, 0, 0);
          }
        }
      } else {
        gun.group.updateMatrix();
        aim.updateMatrix();
        const { grip, fore, front } = HOLDS[weapon];
        hold(0, gun, grip, FIST, strike, weapon === 'mallet');
        hold(1, gun, act ? act.hand : fore, front === 'round' ? FIST : UNDER, strike, weapon === 'mallet');
      }
      if (armBlend > 0) armBones.forEach((b, i) => b.quaternion.slerp(armsBefore[i]!, armBlend * armBlend * (3 - 2 * armBlend)));
      skeleton.settle();

      const shake = walking * 0.6 + hurt * 6 + (airborne || flying ? 0.4 : 0) + groove * 0.5 + (emote ? emote.wobble : 0);
      for (const eye of eyes) eye(dt, shake);
      // A blink every few seconds, and eyes screwed up when they're hit.
      const since = clock / 1000 - blinkAt;
      if (since > BLINK) blinkAt = clock / 1000 + BLINK_EVERY[0] + Math.random() * (BLINK_EVERY[1] - BLINK_EVERY[0]);
      lids.rotation.x = Math.max(since > 0 && since < BLINK ? Math.sin((since / BLINK) * Math.PI) : 0, hurt * 0.45) * 1.15;
      shown!.hat.tick(dt);
    },
    muzzle(target) {
      if (!held) return group.localToWorld(target.set(0, 1.4, 0.6));
      return held.group.localToWorld(target.copy(held.muzzle));
    },
  };
}
