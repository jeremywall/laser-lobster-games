import * as THREE from 'three';
import { tufts } from './pelt.ts';
import type { Tuft } from './pelt.ts';
import { of } from './sculpt.ts';
import type { Clay, Slice } from './sculpt.ts';
import type { Vec } from './shapes.ts';

/**
 * The little people in high poly: the aliens and the garden gnomes. They come in crowds, so they're
 * lighter than things there's only one of (`CROWD_MOST` in detail.ts), and most of what they're made
 * of is where you look: the face and the hands.
 */

const PUPIL = of('plastic', 0x0b0b0d, 0.12);
const GLINT = of('plastic', 0xffffff, 0.1, 0, 0.9);

// --- An alien, on the joints createAlien moves ---

const GREEN = of('slick', 0x6fdc4a, 0.42);
const DEEP = of('slick', 0x4fae33, 0.5);
const SUIT = of('metal', 0xb4bcc6, 0.28, 0.75);
const SEAM = of('metal', 0x7d8792, 0.35, 0.7);
const GEAR = of('metal', 0x2c3138, 0.4, 0.6);
const GLOW = of('glass', 0x7dff6a, 0.3, 0, 1.6);

export const alienLeg = (side: number) => (c: Clay): void => {
  c.body(GREEN, [[-0.37, 0.042, 0.045], [-0.2, 0.05, 0.052], [-0.17, 0.058, 0.06], [0, 0.062, 0.066], [0.05, 0.03, 0.03]], { detail: 0.8 });
  // A space boot with a thick sole and a cuff.
  c.ball(SUIT, [0, -0.375, 0.035], [0.072, 0.05, 0.105]);
  c.box(GEAR, [0, -0.412, 0.04], [0.13, 0.028, 0.21], [0, 0, 0], 0.013);
  c.turn(SUIT, [[0.052, -0.36], [0.066, -0.35, 0.01], [0.07, -0.29, 0.012], [0.05, -0.28]], [0, 0, 0], [0, 0, 0], c.fine ? 16 : 8);
  if (c.fine) {
    c.box(GLOW, [side * 0.068, -0.32, 0.01], [0.012, 0.03, 0.03]);
    c.ring(GREEN, [0, -0.185, 0], 0.052, 0.008);
  }
};

const ALIEN_BODY: Slice[] = [[0.4, 0.07, 0.06], [0.44, 0.145, 0.12], [0.55, 0.158, 0.128], [0.68, 0.162, 0.132], [0.78, 0.13, 0.11], [0.83, 0.06, 0.055]];
export const alienBody = (c: Clay): void => {
  c.body(SUIT, ALIEN_BODY);
  c.turn(SEAM, [[0.05, 0.795], [0.075, 0.8, 0.01], [0.075, 0.83, 0.01], [0.045, 0.835]], [0, 0, 0], [0, 0, 0], c.fine ? 20 : 10);
  c.rod(GREEN, [0, 0.86, 0], 0.04, 0.1, [0, 0, 0], 0.005, c.fine ? 14 : 8);
  // A belt with a glowing buckle, and a panel of buttons on its chest.
  c.turn(GEAR, [[0.15, 0.475], [0.17, 0.48, 0.008], [0.17, 0.52, 0.008], [0.15, 0.525]], [0, 0, 0], [0, 0, 0], c.fine ? 28 : 12);
  c.box(GLOW, [0, 0.5, 0.166], [0.05, 0.034, 0.016]);
  c.box(GEAR, [0, 0.66, 0.127], [0.125, 0.075, 0.022], [0.05, 0, 0], 0.01);
  for (const [x, color] of [[-0.036, 0xff5a5a], [0, 0xffd23f], [0.036, 0x4fd3ff]] as const) c.ball(of('glass', color, 0.3, 0, 0.9), [x, 0.66, 0.14], [0.012, 0.012, 0.007]);
  if (c.fine) {
    for (const s of [-1, 1]) {
      c.sweep(SEAM, [[s * 0.09, 0.79, 0.075], [s * 0.115, 0.68, 0.098], [s * 0.115, 0.55, 0.095]], 0.0055, { sides: 5 });
      c.box(SUIT, [s * 0.1, 0.64, -0.13], [0.07, 0.16, 0.06], [0, 0, 0], 0.022);
      c.sweep(SEAM, [[s * 0.1, 0.72, -0.14], [s * 0.07, 0.79, -0.1], [s * 0.04, 0.81, -0.06]], 0.012, { sides: 7 });
    }
  }
};

export const alienHead = (c: Clay): void => {
  // One smooth egg of a head, wide at the top and down to a little chin.
  c.body(GREEN, [[-0.25, 0, 0, 0.1], [-0.2, 0.115, 0.115, 0.085], [-0.12, 0.18, 0.18, 0.055], [-0.02, 0.262, 0.235, 0.015], [0.1, 0.3, 0.268, 0], [0.2, 0.25, 0.225, -0.01], [0.27, 0.12, 0.11, -0.01], [0.29, 0, 0, -0.01]], { along: 1.8 });
  for (const s of [-1, 1]) {
    // Big black almond eyes with a rim and a shine, tilted up at the outside.
    c.ball(PUPIL, [s * 0.13, -0.02, 0.21], [0.1, 0.06, 0.05], [0, s * 0.35, s * 0.5]);
    c.add(new THREE.TorusGeometry(0.1, 0.014, c.fine ? 8 : 5, c.fine ? 34 : 16), DEEP, [s * 0.128, -0.02, 0.203], [1, 0.62, 1], [0, s * 0.35, s * 0.5]);
    c.ball(GLINT, [s * 0.13 + 0.03, 0.015, 0.254], [0.017, 0.012, 0.007], [0, 0, s * 0.5]);
    c.ball(PUPIL, [s * 0.016, -0.12, 0.236], [0.007, 0.012, 0.007]);
    if (c.fine) {
      c.sweep(DEEP, [[s * 0.04, 0.115, 0.262], [s * 0.12, 0.145, 0.247], [s * 0.2, 0.125, 0.2]], 0.007, { sides: 6 });
      for (const [x, y, r] of [[0.17, 0.2, 0.024], [0.22, 0.14, 0.017], [0.13, 0.235, 0.014]] as const) c.ball(DEEP, [s * x, y, 0.105], [r, r, r * 0.8]);
      c.ball(DEEP, [s * 0.283, -0.01, -0.01], [0.018, 0.03, 0.028]);
    }
  }
  c.sweep(of('slick', 0x2b6a1f, 0.6), [[-0.045, -0.172, 0.206], [0, -0.183, 0.217], [0.05, -0.166, 0.205]], 0.0075, { sides: c.fine ? 7 : 4 });
};

export const alienAntenna = (c: Clay): void => {
  c.sweep(GREEN, [[0, -0.03, 0], [0, 0.06, 0.012], [0, 0.155, 0]], (t) => 0.021 - t * 0.009, { sides: c.fine ? 9 : 5 });
  if (c.fine) for (const y of [0.04, 0.075, 0.11]) c.ring(DEEP, [0, y, 0.008], 0.0155, 0.004);
  c.ball(GLOW, [0, 0.17, 0], [0.035, 0.035, 0.035]);
};

/** Its arms with the laser gun they hold, the gun's middle at `gun` from where the arms hang. */
export const alienArms = ([, gy, gz]: Vec) => (c: Clay): void => {
  const grip = gz - 0.04;
  for (const s of [-1, 1]) {
    c.ball(SUIT, [s * 0.15, 0, 0], [0.05, 0.055, 0.055]);
    c.sweep(GREEN, [[s * 0.15, -0.005, 0.015], [s * 0.165, -0.07, 0.09], [s * 0.105, -0.085, 0.19], [s * 0.035, gy - 0.02, s > 0 ? grip - 0.015 : grip + 0.1]], (t) => 0.038 - t * 0.008, { sides: c.fine ? 12 : 6 });
    // Three long fingers round the gun.
    const z = s > 0 ? grip : grip + 0.115;
    for (let i = 0; i < 3; i++) c.sweep(GREEN, [[s * 0.036, gy - 0.05 + (s > 0 ? -i * 0.026 : 0), z + (s > 0 ? 0 : (i - 1) * 0.03)], [s * 0.03, gy - 0.065 + (s > 0 ? -i * 0.026 : 0), z + (s > 0 ? 0.035 : (i - 1) * 0.03)], [-s * 0.024, gy - 0.062 + (s > 0 ? -i * 0.026 : 0), z + (s > 0 ? 0.03 : (i - 1) * 0.03)]], 0.0135, { sides: c.fine ? 8 : 4, steps: 4 });
  }
  const gun = (z: number): Vec => [0, gy, gz + z];
  c.turn(SUIT, [[0, -0.09], [0.034, -0.085, 0.012], [0.045, -0.03, 0.015], [0.042, 0.08, 0.02], [0.028, 0.13, 0.01], [0.028, 0.17]], gun(0), [Math.PI / 2, 0, 0], c.fine ? 20 : 10);
  for (const z of [-0.02, 0.06, 0.14]) c.ring(GEAR, gun(z), 0.045, 0.011, [Math.PI / 2, 0, 0]);
  c.box(GEAR, [0, gy - 0.075, gz - 0.045], [0.032, 0.11, 0.042], [0.3, 0, 0], 0.012);
  c.ball(GLOW, gun(0.2), [0.04, 0.04, 0.04]);
  if (c.fine) {
    c.box(GEAR, [0, gy + 0.052, gz + 0.0], [0.016, 0.022, 0.09]);
    c.ball(GLOW, [0, gy + 0.045, gz - 0.06], [0.014, 0.014, 0.014]);
    c.sweep(GEAR, [[0, gy - 0.045, gz + 0.02], [0, gy - 0.075, gz + 0.015], [0, gy - 0.08, gz - 0.03]], 0.006, { sides: 5 });
  }
};

// --- A garden gnome, about 0.95 tall ---

const BLUE = of('cloth', 0x2f6fc8, 0.5);
const NAVY = of('cloth', 0x23549b, 0.55);
const BOOT = of('boot', 0x5a3418, 0.5);
const DARK_BOOT = of('boot', 0x3a2414, 0.6);
const BRASS = of('metal', 0xf2d04a, 0.3, 0.5);
const FLESH = of('skin', 0xf6c7a8, 0.5);
const ROSY = of('skin', 0xe98a7a, 0.5);
const HAIR = of('fur', 0xf8f7f2, 0.75);
const HAT = of('felt', 0xd8322e, 0.55);
const HAT_DARK = of('felt', 0xa92320, 0.6);

export const gnome = (c: Clay): void => {
  const around = c.fine ? 30 : 12;
  for (const s of [-1, 1]) {
    // Boots with soles, turned up at the toe.
    c.sweep(BOOT, [[s * 0.08, 0.06, -0.03], [s * 0.082, 0.055, 0.05], [s * 0.086, 0.055, 0.12], [s * 0.088, 0.08, 0.165]], (t) => 0.066 - t * t * 0.026, { sides: c.fine ? 14 : 6, steps: c.fine ? 6 : 3 });
    c.box(DARK_BOOT, [s * 0.083, 0.01, 0.045], [0.12, 0.02, 0.21], [0, s * 0.03, 0], 0.009);
    // Sleeves with cuffs, and mittens.
    c.sweep(BLUE, [[s * 0.115, 0.43, 0.01], [s * 0.175, 0.37, 0.025], [s * 0.198, 0.285, 0.07]], (t) => 0.043 + t * 0.012, { sides: c.fine ? 12 : 6, steps: c.fine ? 6 : 3 });
    c.ball(FLESH, [s * 0.202, 0.255, 0.082], [0.04, 0.042, 0.042]);
    if (c.fine) {
      c.ring(HAIR, [s * 0.199, 0.283, 0.071], 0.047, 0.013, [0.45, 0, s * -0.2]);
      c.ball(FLESH, [s * 0.178, 0.262, 0.115], [0.015, 0.026, 0.017], [0.5, 0, 0]);
      for (let i = 0; i < 3; i++) c.ball(FLESH, [s * 0.21, 0.225, 0.064 + i * 0.024], [0.016, 0.026, 0.014]);
    }
  }
  // A round tummy in a blue coat that flares at the bottom, with a belt, a buckle and buttons.
  c.turn(BLUE, [[0.1, 0.075], [0.196, 0.08, 0.015], [0.19, 0.2, 0.05], [0.158, 0.28, 0.03], [0.145, 0.38, 0.05], [0.1, 0.465, 0.03], [0.06, 0.475]], [0, 0, 0], [0, 0, 0], around);
  c.turn(DARK_BOOT, [[0.15, 0.245], [0.176, 0.25, 0.008], [0.172, 0.29, 0.008], [0.14, 0.295]], [0, 0, 0], [0, 0, 0], around);
  c.box(BRASS, [0, 0.27, 0.172], [0.07, 0.058, 0.018], [0, 0, 0], 0.008);
  if (c.fine) {
    c.box(DARK_BOOT, [0, 0.27, 0.18], [0.04, 0.03, 0.01]);
    c.box(NAVY, [0, 0.16, 0.19], [0.012, 0.16, 0.012], [-0.03, 0, 0]);
    for (const y of [0.12, 0.19]) c.ball(BRASS, [0.03, y, 0.194], [0.013, 0.013, 0.008]);
    c.ring(NAVY, [0, 0.09, 0], 0.194, 0.008);
    for (const s of [-1, 1]) c.box(NAVY, [s * 0.115, 0.2, 0.152], [0.07, 0.014, 0.014], [0, s * 0.65, 0]);
  }
  // His face: rosy cheeks, a button nose, ears, and little black eyes with a twinkle.
  c.ball(FLESH, [0, 0.565, 0], [0.12, 0.115, 0.118]);
  c.ball(ROSY, [0, 0.558, 0.13], [0.038, 0.035, 0.036]);
  for (const s of [-1, 1]) {
    c.ball(ROSY, [s * 0.07, 0.558, 0.089], [0.027, 0.021, 0.014]);
    c.ball(FLESH, [s * 0.122, 0.565, 0.005], [0.02, 0.034, 0.024]);
    c.ball(PUPIL, [s * 0.045, 0.602, 0.103], [0.018, 0.022, 0.014]);
    c.sweep(HAIR, [[s * 0.022, 0.626, 0.114], [s * 0.05, 0.636, 0.112], [s * 0.078, 0.622, 0.094]], 0.0125, { sides: c.fine ? 8 : 4, steps: 3 });
    if (c.fine) c.ball(GLINT, [s * 0.045 + 0.006, 0.61, 0.116], [0.0055, 0.0055, 0.003]);
    // A big mustache, curled at its ends.
    c.sweep(HAIR, [[s * 0.004, 0.532, 0.134], [s * 0.05, 0.522, 0.133], [s * 0.095, 0.528, 0.107], [s * 0.115, 0.55, 0.088]], (t) => 0.026 * (1 - t * 0.72), { sides: c.fine ? 10 : 5, steps: c.fine ? 6 : 3 });
  }
  // The beard: a full shape, with wavy locks over it down to a point.
  c.body(HAIR, [[0.235, 0.012, 0.012, 0.155], [0.3, 0.052, 0.034, 0.142], [0.4, 0.105, 0.062, 0.105], [0.5, 0.122, 0.075, 0.07], [0.56, 0.115, 0.07, 0.035]], { detail: c.fine ? 0.8 : 1 });
  const locks: Tuft[] = [];
  const count = c.fine ? 58 : 15;
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const a = Math.sin(i * 2.4) * 1.25;
    const y = 0.525 - t * 0.21;
    const w = 0.122 - Math.max(0, t - 0.25) * 0.105;
    const at: Vec = [Math.sin(a) * w, y, 0.07 + t * 0.055 + Math.cos(a) * (0.075 - t * 0.028)];
    locks.push({ at, out: [Math.sin(a), 0, Math.cos(a)], way: [-Math.sin(a) * t * 0.7, -1, 0.1], long: 0.115, wide: c.fine ? 0.018 : 0.034, lift: 0.08, curl: -0.04, shade: 0.93 + (i % 3) * 0.035 });
  }
  c.add(tufts('fur', c.fine, locks), HAIR);
  // A tall felt hat with a rolled brim and a couple of soft folds, its tip bent over.
  c.turn(HAT_DARK, [[0.1, 0.615], [0.138, 0.622, 0.012], [0.138, 0.655, 0.014], [0.11, 0.668]], [0, 0, 0], [0, 0, 0], around);
  c.sweep(HAT, [[0, 0.7, -0.004], [0, 0.75, -0.014], [0.004, 0.82, -0.03], [0.012, 0.9, -0.05], [0.022, 0.948, -0.062]], (t) => 0.122 - t * 0.107 + (c.fine ? Math.sin(t * 22) * 0.0045 : 0), { sides: c.fine ? 26 : 11, steps: c.fine ? 10 : 4 });
};
