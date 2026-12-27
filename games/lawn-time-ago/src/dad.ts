import * as THREE from 'three';
import { DADS, MOWERS } from './garage.ts';
import type { DadKind, MowerKind, Outfit } from './garage.ts';
import type { ItemKind } from './items.ts';
import type { Kit } from './kit.ts';
import { disposeAll, Sculpture } from './shapes.ts';
import type { Vec } from './shapes.ts';

/**
 * A suburban dad on a lawn mower, facing +z and about 4 long. Everything in their player's color
 * matches. Whichever mower and dad they picked, and whatever each age adds to the outfit, it's only looks.
 */

const SKIN = [0xf2c39b, 0xc68642, 0x8d5524, 0xffdbac, 0xe0ac69];
const HAIR = [0x5b3a21, 0x2a2320, 0xa8a49c, 0xb5651d, 0x1d1a1a];
const DARK = 0x2a2d31;
const STEEL = 0xc9ced6;
const WHITE = 0xffffff;
/** Lying on its side, along z or along x. */
const ALONG_Z: Vec = [Math.PI / 2, 0, 0];
const ALONG_X: Vec = [0, 0, Math.PI / 2];

interface Paints { main: THREE.Color; deep: THREE.Color; shirt: THREE.Color; skin: number; hair: number }
interface Tire { at: Vec; radius: number; wide: number; front: boolean }

// --- The mowers ---

interface Machine {
  build(p: Paints): Sculpture;
  tires: readonly Tire[];
  /** Where the dad goes, whether he's standing, how far apart his legs are, and whether there's a steering wheel. */
  seat: Vec;
  standing: boolean;
  spread: number;
  steering: boolean;
}

/** What makes it a time machine: a humming coil and a clock, held on with tape. */
function timeMachine(s: Sculpture, x: number, y: number, z: number): Sculpture {
  return s.box(STEEL, [x, y, z], [1.1, 0.5, 0.7]).ring(0xb48cff, [x, y + 0.6, z], 0.42, 0.1, ALONG_Z).ring(0xb48cff, [x, y + 0.8, z], 0.3, 0.08, ALONG_Z)
    .ball(0x8ff5ff, [x, y + 1, z], [0.24, 0.24, 0.24]).tube(WHITE, [x, y + 0.05, z - 0.38], [0.24, 0.06, 0.24], { turn: ALONG_Z });
}

const MACHINES: Record<MowerKind, Machine> = {
  'ride-on': {
    seat: [0, 1.35, -0.72], standing: false, spread: 0.34, steering: true,
    tires: [
      { at: [-0.92, 0.42, 1.45], radius: 0.42, wide: 0.34, front: true }, { at: [0.92, 0.42, 1.45], radius: 0.42, wide: 0.34, front: true },
      { at: [-1.05, 0.72, -1.1], radius: 0.72, wide: 0.5, front: false }, { at: [1.05, 0.72, -1.1], radius: 0.72, wide: 0.5, front: false },
    ],
    build: ({ main, deep }) => timeMachine(new Sculpture()
      .box(DARK, [0, 0.72, -0.1], [1.05, 0.3, 3.5])
      // The deck the blades are under, sticking out both sides.
      .box(deep, [0, 0.5, 0.15], [2.9, 0.3, 1.7])
      .tube(deep, [0, 0.5, 0.15], [1.42, 0.34, 1.42], { sides: 12 })
      .box(0xf4f4f0, [1.62, 0.5, 0.1], [0.5, 0.16, 0.8], [0, 0, -0.35])
      // The hood, with its lights.
      .box(main, [0, 1.12, 1.25], [1.2, 0.62, 1.5])
      .tube(main, [0, 1.42, 1.25], [0.6, 1.5, 0.3], { turn: ALONG_Z })
      .box(DARK, [0, 1.05, 2.02], [0.95, 0.42, 0.08])
      .ball(0xfff6c8, [-0.36, 1.36, 1.98], [0.16, 0.16, 0.1])
      .ball(0xfff6c8, [0.36, 1.36, 1.98], [0.16, 0.16, 0.1])
      .box(0xf4f4f0, [0, 1.2, 1.25], [1.24, 0.12, 1.3])
      .box(DARK, [0, 1.5, 0.52], [0.9, 0.5, 0.14], [-0.3, 0, 0])
      // Fenders, and the seat.
      .box(main, [-0.95, 1.22, -1.05], [0.62, 0.16, 1.45])
      .box(main, [0.95, 1.22, -1.05], [0.62, 0.16, 1.45])
      .box(DARK, [0, 1.22, -0.8], [1.05, 0.22, 0.95])
      .box(DARK, [0, 1.7, -1.3], [1.05, 0.95, 0.2], [-0.15, 0, 0]), 0, 1.15, -1.85),
  },
  // Far too fast to walk behind, so he stands on a little trailer of his own.
  push: {
    seat: [0, 1.78, -1.05], standing: true, spread: 0.32, steering: false,
    tires: [
      { at: [-1.05, 0.36, 1.75], radius: 0.36, wide: 0.24, front: true }, { at: [1.05, 0.36, 1.75], radius: 0.36, wide: 0.24, front: true },
      { at: [-1.05, 0.46, 0.35], radius: 0.46, wide: 0.24, front: false }, { at: [1.05, 0.46, 0.35], radius: 0.46, wide: 0.24, front: false },
      { at: [-0.85, 0.32, -1.3], radius: 0.32, wide: 0.24, front: false }, { at: [0.85, 0.32, -1.3], radius: 0.32, wide: 0.24, front: false },
    ],
    build({ main, deep }) {
      const s = new Sculpture()
        .box(main, [0, 0.66, 1.05], [1.8, 0.4, 1.7]).tube(main, [0, 0.66, 1.85], [0.9, 0.4, 0.4], { sides: 12 }).box(deep, [0, 0.42, 1.05], [1.95, 0.16, 1.8])
        // The engine, with its pull cord and exhaust.
        .tube(DARK, [0, 1.1, 1.1], [0.55, 0.5, 0.55], { sides: 12 }).tube(main, [0, 1.42, 1.1], [0.5, 0.2, 0.5], { top: 0.7, sides: 12 }).tube(STEEL, [0, 1.55, 1.1], [0.16, 0.1, 0.16], { sides: 8 })
        .box(0xe8343f, [0.55, 1.15, 1.35], [0.3, 0.16, 0.16]).tube(STEEL, [-0.62, 1.1, 1.2], [0.13, 0.5, 0.13], { sides: 7, turn: ALONG_X })
        // The bag for the clippings.
        .ball(0x4f8f3c, [0, 0.95, 0.05], [0.7, 0.5, 0.5]).box(DARK, [0, 1.2, 0.15], [1.1, 0.08, 0.6])
        // His trailer, hitched on behind.
        .box(deep, [0, 0.42, -1.05], [1.5, 0.16, 1.5]).box(STEEL, [0, 0.42, -0.1], [0.16, 0.12, 0.8]).box(main, [0, 0.52, -1.05], [1.3, 0.06, 1.3]);
      for (const x of [-0.5, 0.5]) s.tube(DARK, [x, 1.55, 0.12], [0.07, 1.75, 0.07], { sides: 6, turn: [-0.7, 0, 0] });
      s.tube(main, [0, 2.24, -0.42], [0.1, 1.2, 0.1], { sides: 7, turn: ALONG_X });
      return timeMachine(s, 0, 0.75, -1.95);
    },
  },
  // It mows by itself. He's brought a lawn chair.
  robot: {
    seat: [0, 1.72, -0.5], standing: false, spread: 0.34, steering: false,
    tires: [
      { at: [-1.4, 0.55, -0.35], radius: 0.55, wide: 0.35, front: false }, { at: [1.4, 0.55, -0.35], radius: 0.55, wide: 0.35, front: false },
      { at: [0, 0.26, 1.35], radius: 0.26, wide: 0.24, front: true },
    ],
    build({ main, deep }) {
      const s = new Sculpture()
        .tube(deep, [0, 0.42, 0], [1.45, 0.24, 1.95], { sides: 16 }).tube(main, [0, 0.72, 0], [1.4, 0.4, 1.9], { top: 0.9, sides: 16 })
        // A face like a visor, with two bright eyes.
        .ball(0x14161c, [0, 0.8, 1.45], [0.85, 0.26, 0.45]).ball(0x7ff3ff, [-0.32, 0.84, 1.84], [0.16, 0.13, 0.08]).ball(0x7ff3ff, [0.32, 0.84, 1.84], [0.16, 0.13, 0.08])
        .tube(DARK, [0.8, 1.15, 0.7], [0.04, 0.6, 0.04], { sides: 4 }).ball(0xff4f6d, [0.8, 1.5, 0.7], [0.12, 0.12, 0.12])
        .box(WHITE, [0, 0.94, 0.9], [0.9, 0.05, 0.12]);
      // The chair: striped webbing on a shiny frame.
      for (let i = 0; i < 5; i++) {
        s.box(i % 2 ? WHITE : main, [-0.44 + i * 0.22, 1.58, -0.55], [0.22, 0.07, 1]).box(i % 2 ? WHITE : main, [-0.44 + i * 0.22, 2.1, -1.12], [0.22, 1.05, 0.07], [-0.2, 0, 0]);
      }
      for (const x of [-0.62, 0.62]) {
        s.box(STEEL, [x, 1.98, -0.5], [0.12, 0.08, 1]).tube(STEEL, [x, 1.45, -0.1], [0.05, 1.1, 0.05], { sides: 5 }).tube(STEEL, [x, 1.75, -1.05], [0.05, 1.8, 0.05], { sides: 5, turn: [-0.2, 0, 0] });
      }
      return timeMachine(s, 0, 1.05, -1.6);
    },
  },
  // It eats the grass. Nobody's told it that it isn't a mower.
  goat: {
    seat: [0, 1.98, -0.45], standing: false, spread: 0.8, steering: false,
    tires: [
      { at: [-0.62, 0.36, 0.95], radius: 0.36, wide: 0.26, front: true }, { at: [0.62, 0.36, 0.95], radius: 0.36, wide: 0.26, front: true },
      { at: [-0.62, 0.36, -1.2], radius: 0.36, wide: 0.26, front: false }, { at: [0.62, 0.36, -1.2], radius: 0.36, wide: 0.26, front: false },
    ],
    build({ main, deep }) {
      const [coat, shade, horn] = [0xf4efe4, 0xd9cfbd, 0x8a7a63];
      const s = new Sculpture()
        .ball(coat, [0, 1.42, -0.15], [0.82, 0.72, 1.65]).ball(shade, [0, 1.12, -0.15], [0.66, 0.5, 1.4])
        .tube(coat, [0, 1.95, 1.3], [0.42, 1.2, 0.42], { top: 0.8, sides: 9, turn: [0.5, 0, 0] })
        .ball(coat, [0, 2.5, 1.75], [0.42, 0.42, 0.55]).ball(shade, [0, 2.32, 2.2], [0.27, 0.25, 0.3]).ball(0xffb3b3, [0, 2.38, 2.46], [0.13, 0.09, 0.08])
        // A beard, and a mouthful of lawn.
        .tube(coat, [0, 1.95, 2.1], [0.16, 0.5, 0.16], { top: 0, sides: 6, turn: [Math.PI, 0, 0] }).box(0x62b83c, [0.2, 2.18, 2.42], [0.5, 0.06, 0.1], [0, 0.4, 0.3]).box(0x7ccf5a, [0.22, 2.24, 2.4], [0.45, 0.06, 0.1], [0, 0.2, -0.3])
        .ball(coat, [0, 1.95, -1.75], [0.16, 0.32, 0.16], [-0.5, 0, 0])
        // A blanket, a harness and a bell.
        .ball(main, [0, 1.5, -0.45], [0.88, 0.7, 0.75]).ring(deep, [0, 1.85, 1.2], 0.45, 0.09, [Math.PI / 2 + 0.5, 0, 0]).ball(0xf5c542, [0, 1.45, 1.52], [0.16, 0.18, 0.16]);
      for (const x of [-1, 1]) {
        s.ball(0x1b1b1b, [x * 0.34, 2.6, 2], [0.09, 0.12, 0.12]).ball(coat, [x * 0.58, 2.6, 1.6], [0.3, 0.1, 0.16], [0, 0, x * -0.35])
          .tube(horn, [x * 0.2, 2.95, 1.55], [0.12, 0.55, 0.12], { top: 0.8, sides: 7, turn: [-0.5, 0, 0] }).tube(horn, [x * 0.24, 3.2, 1.22], [0.1, 0.5, 0.1], { top: 0.1, sides: 7, turn: [-1.3, 0, 0] })
          // The reins.
          .tube(deep, [x * 0.42, 2.4, 1.1], [0.035, 1.4, 0.035], { sides: 4, turn: [Math.PI / 2 - 0.05, 0, 0] });
        // Legs, in roller skates.
        for (const z of [0.95, -1.2]) s.tube(coat, [x * 0.45, 0.85, z], [0.19, 0.8, 0.19], { sides: 7 }).box(main, [x * 0.45, 0.42, z + 0.05], [0.3, 0.24, 0.62]);
      }
      return timeMachine(s, 0, 2.05, -1.45);
    },
  },
};

// --- The dads. Hips at the bottom of the shirt, facing +z. ---

/** From the hips down: shorts (or a robe), shins, white socks pulled right up, and sandals. Every dad, every century. */
function legs(s: Sculpture, skin: number, shorts: THREE.ColorRepresentation | null, standing: boolean, spread: number): void {
  for (const side of [-1, 1]) {
    const x = side * spread;
    if (standing) {
      if (shorts !== null) s.box(shorts, [side * 0.25, -0.12, 0], [0.44, 0.62, 0.56]);
      s.tube(skin, [x * 0.8, -0.52, 0.02], [0.14, 0.4, 0.14], { sides: 7 }).tube(WHITE, [x * 0.8, -0.88, 0.02], [0.155, 0.5, 0.155], { sides: 7 })
        .box(WHITE, [x * 0.8, -1.1, 0.14], [0.24, 0.16, 0.5]).box(0x7a4a24, [x * 0.8, -1.2, 0.14], [0.3, 0.08, 0.6]).box(0x7a4a24, [x * 0.8, -1.08, 0.24], [0.29, 0.2, 0.12]);
      continue;
    }
    if (shorts !== null) s.box(shorts, [x * 0.82, 0.06, 0.38], [0.4, 0.34, 0.95]);
    s.tube(skin, [x, -0.12, 0.88], [0.13, 0.34, 0.13], { sides: 7, turn: [-0.3, 0, 0] })
      .tube(WHITE, [x, -0.46, 0.98], [0.15, 0.52, 0.15], { sides: 7, turn: [-0.2, 0, 0] })
      .box(WHITE, [x, -0.7, 1.16], [0.24, 0.16, 0.5])
      .box(0x7a4a24, [x, -0.8, 1.16], [0.3, 0.08, 0.6])
      .box(0x7a4a24, [x, -0.68, 1.26], [0.29, 0.2, 0.12]);
  }
}

/** Shoulders, and arms out in front. */
function arms(s: Sculpture, sleeve: THREE.ColorRepresentation, arm: THREE.ColorRepresentation, thick = 0.11): void {
  for (const side of [-1, 1]) {
    s.ball(sleeve, [side * 0.52, 0.86, 0.12], [0.2, 0.2, 0.26]).tube(arm, [side * 0.44, 0.66, 0.52], [thick, 0.85, thick], { sides: 7, turn: [1.25, 0, side * 0.12] });
  }
}

const sunglasses = (s: Sculpture) => s.box(0x1a1a1a, [0, 1.63, 0.4], [0.6, 0.15, 0.1]);
const eyes = (s: Sculpture) => s.ball(0x1b1b1b, [-0.15, 1.64, 0.43], [0.05, 0.07, 0.04]).ball(0x1b1b1b, [0.15, 1.64, 0.43], [0.05, 0.07, 0.04]);
const mustache = (s: Sculpture, hair: number) => s.box(hair, [0, 1.36, 0.43], [0.34, 0.1, 0.1]);

/** Everything but the legs and the hat. `hat` goes on in the ages that don't bring their own. */
const DRESS: Record<DadKind, { shorts: THREE.ColorRepresentation | null; body(s: Sculpture, p: Paints, standing: boolean): void; hat(s: Sculpture, p: Paints): void }> = {
  visor: {
    shorts: 0xcdb98a,
    body(s, { shirt, skin, hair }) {
      s.ball(shirt, [0, 0.55, 0], [0.56, 0.72, 0.46]).ball(shirt, [0, 0.38, 0.17], [0.5, 0.44, 0.42]).box(WHITE, [0, 1.12, 0.12], [0.42, 0.14, 0.42])
        .ball(hair, [0, 1.6, -0.09], [0.42, 0.34, 0.36]);
      arms(s, shirt, skin);
      sunglasses(s);
      mustache(s, hair);
    },
    hat: (s, { main }) => { s.ring(main, [0, 1.79, 0.03], 0.38, 0.09, ALONG_Z).box(main, [0, 1.78, 0.56], [0.62, 0.06, 0.5], [0.16, 0, 0]); },
  },
  // A vacation shirt covered in flowers.
  'straw-hat': {
    shorts: 0xf4f1e6,
    body(s, { shirt, skin, hair }) {
      s.ball(shirt, [0, 0.55, 0], [0.58, 0.72, 0.48]).ball(shirt, [0, 0.36, 0.2], [0.54, 0.46, 0.46]).ball(hair, [0, 1.56, -0.09], [0.42, 0.34, 0.36]);
      for (let i = 0; i < 18; i++) {
        const [a, y] = [i * 2.4, 0.1 + ((i * 7) % 18) * 0.055];
        const round = Math.sqrt(Math.max(0, 1 - ((y - 0.55) / 0.72) ** 2));
        s.ball(i % 3 ? WHITE : 0xffe14d, [Math.sin(a) * 0.57 * round, y, Math.cos(a) * 0.5 * round + (Math.cos(a) > 0.3 ? 0.1 : 0)], [0.11, 0.11, 0.11]);
      }
      arms(s, shirt, skin);
      eyes(s);
      mustache(s, hair);
    },
    hat(s, { main }) {
      s.tube(0xe9c766, [0, 1.84, 0.03], [0.86, 0.06, 0.86], { sides: 14 }).tube(0xe0bb55, [0, 2.02, 0.03], [0.45, 0.36, 0.45], { top: 0.82, sides: 12 }).tube(main, [0, 1.92, 0.03], [0.465, 0.12, 0.465], { sides: 12 });
    },
  },
  // Only popped out to get the paper.
  bathrobe: {
    shorts: null,
    body(s, { shirt, main, skin, hair }, standing) {
      s.ball(shirt, [0, 0.55, 0], [0.62, 0.74, 0.5]).ball(shirt, [0, 0.36, 0.17], [0.56, 0.48, 0.46]);
      if (standing) s.tube(shirt, [0, -0.32, 0], [0.62, 0.95, 0.5], { top: 0.85, sides: 10 }).tube(WHITE, [0, -0.78, 0], [0.64, 0.1, 0.52], { sides: 10 });
      else s.box(shirt, [0, 0.04, 0.42], [1.02, 0.4, 1]).box(WHITE, [0, 0.03, 0.93], [1.05, 0.42, 0.08]);
      s.box(WHITE, [-0.14, 0.86, 0.42], [0.13, 0.66, 0.1], [-0.12, 0, -0.35]).box(WHITE, [0.14, 0.86, 0.42], [0.13, 0.66, 0.1], [-0.12, 0, 0.35])
        .ring(WHITE, [0, 0.28, 0.06], 0.6, 0.07, ALONG_Z).ball(WHITE, [0.1, 0.26, 0.68], [0.12, 0.09, 0.08]).ball(shirt, [0, 1.08, -0.18], [0.4, 0.2, 0.26]);
      arms(s, shirt, main, 0.16);
      // Hair he hasn't looked at yet, half-open eyes, and his coffee.
      for (const [x, y, z] of [[0, 1.86, -0.05], [-0.26, 1.8, -0.1], [0.28, 1.82, -0.02], [0.1, 1.98, -0.16], [-0.16, 1.96, 0.05], [0, 1.66, -0.24], [0.22, 1.64, -0.2], [-0.22, 1.64, -0.2]] as const) s.lump(hair, [x, y, z], [0.23, 0.22, 0.22], [x * 9, y, z * 7]);
      eyes(s).box(skin, [0, 1.71, 0.44], [0.46, 0.08, 0.08]);
      s.box(0xb9b0a4, [0, 1.32, 0.34], [0.42, 0.16, 0.2]).tube(WHITE, [0.46, 0.78, 0.98], [0.16, 0.32, 0.16], { sides: 9 }).tube(0x5a3420, [0.46, 0.945, 0.98], [0.13, 0.02, 0.13], { sides: 9 }).ring(WHITE, [0.64, 0.78, 0.98], 0.1, 0.035);
    },
    hat(s, { main }) {
      // A sleep mask, pushed up.
      s.ring(DARK, [0, 1.8, 0.03], 0.39, 0.035, [Math.PI / 2 + 0.1, 0, 0]).box(main, [0, 1.84, 0.4], [0.56, 0.18, 0.08], [-0.3, 0, 0]);
    },
  },
  // Factor 5,000, and still pink.
  sunscreen: {
    shorts: 0x35b8c9,
    body(s, { shirt, skin }) {
      const pink = new THREE.Color(skin).lerp(new THREE.Color(0xff5a4a), 0.3);
      s.ball(shirt, [0, 0.52, 0], [0.55, 0.7, 0.46]).ball(shirt, [0, 0.38, 0.17], [0.5, 0.44, 0.42]).ball(pink, [0, 1.05, 0], [0.5, 0.22, 0.34]);
      arms(s, pink, pink);
      sunglasses(s);
      // Great white dollops of it, front and back, and the bottle.
      s.ball(WHITE, [0, 1.52, 0.47], [0.15, 0.14, 0.13]).ball(WHITE, [-0.27, 1.46, 0.34], [0.14, 0.1, 0.1]).ball(WHITE, [0.27, 1.46, 0.34], [0.14, 0.1, 0.1]).ball(WHITE, [0.04, 1.85, 0.32], [0.26, 0.09, 0.14])
        .ball(WHITE, [0.06, 1.9, -0.2], [0.24, 0.13, 0.18]).ball(WHITE, [-0.18, 1.72, -0.33], [0.13, 0.16, 0.07]).ball(WHITE, [-0.55, 0.98, 0.08], [0.16, 0.12, 0.2]).ball(WHITE, [0.56, 0.98, 0.02], [0.16, 0.12, 0.18]).ball(WHITE, [0, 1.12, -0.26], [0.28, 0.12, 0.12])
        .ball(WHITE, [0.44, 0.72, 0.62], [0.13, 0.08, 0.18])
        .tube(0xffa52e, [-0.46, 0.8, 0.96], [0.14, 0.42, 0.14], { sides: 9 }).tube(WHITE, [-0.46, 1.05, 0.96], [0.07, 0.12, 0.07], { sides: 7 }).tube(WHITE, [-0.46, 0.8, 0.96], [0.145, 0.16, 0.145], { sides: 9 });
    },
    hat() { /* Nothing but sunscreen. */ },
  },
};

/** What each age adds, over whatever they've got on. `hat` means it goes on instead of their own. */
const TOUCHES: readonly { hat: boolean; add(s: Sculpture, p: Paints): void }[] = [
  // Dinosaurs: a caveman's club, a spotted fur, and a bone behind the ear.
  {
    hat: false,
    add(s) {
      s.tube(0x7a5232, [0.78, 1.35, -0.42], [0.12, 1.5, 0.12], { top: 2.2, sides: 8, turn: [-0.45, 0, -0.2] }).ball(0x7a5232, [0.93, 2.1, -0.76], [0.3, 0.34, 0.3]);
      for (const [x, y, z] of [[1.2, 2.2, -0.76], [0.75, 2.3, -0.95], [1, 2.05, -1.05], [0.95, 2.42, -0.7]] as const) s.ball(0xf6efdd, [x, y, z], [0.09, 0.09, 0.09]);
      s.ball(0xd99a4e, [0.18, 0.92, -0.14], [0.5, 0.2, 0.42], [0, 0, -0.35]).ball(0xd99a4e, [-0.1, 0.55, -0.3], [0.42, 0.55, 0.24], [0, 0, -0.5]);
      for (const [x, y, z] of [[0.3, 1.06, -0.3], [0, 0.9, -0.5], [-0.24, 0.6, -0.53], [0.05, 0.55, -0.55], [-0.1, 0.3, -0.5], [0.45, 0.98, -0.1]] as const) s.ball(0x5a3a22, [x, y, z], [0.08, 0.08, 0.05]);
      s.tube(0xf6efdd, [0, 1.98, -0.24], [0.06, 0.8, 0.06], { sides: 6, turn: ALONG_X });
      for (const x of [-0.42, 0.42]) s.ball(0xf6efdd, [x, 2.04, -0.24], [0.1, 0.1, 0.08]).ball(0xf6efdd, [x, 1.92, -0.24], [0.1, 0.1, 0.08]);
    },
  },
  // Castles: a knight's helmet with the visor up and a plume, and shoulder plates.
  {
    hat: true,
    add(s, { main }) {
      s.ball(0xb9c0ca, [0, 1.72, -0.08], [0.52, 0.52, 0.5]).tube(0x98a0ac, [0, 1.36, -0.12], [0.5, 0.18, 0.46], { sides: 12 }).box(0x98a0ac, [0, 2.02, 0.36], [0.72, 0.3, 0.12], [-0.75, 0, 0]).box(DARK, [0, 2.06, 0.42], [0.5, 0.05, 0.1], [-0.75, 0, 0])
        .box(0xf5c542, [0, 2.2, -0.1], [0.1, 0.12, 0.7]);
      for (let i = 0; i < 5; i++) s.ball(main, [0, 2.44 - i * i * 0.05, -0.05 - i * 0.2], [0.13, 0.26 - i * 0.02, 0.17]);
      for (const x of [-1, 1]) s.ball(0xb9c0ca, [x * 0.56, 0.94, 0.05], [0.3, 0.2, 0.32], [0, 0, x * -0.3]).ball(0xf5c542, [x * 0.72, 0.98, 0.05], [0.07, 0.07, 0.07]);
    },
  },
  // The Wild West: a cowboy hat, a neckerchief and a sheriff's star.
  {
    hat: true,
    add(s, { main }) {
      s.tube(0x9c6f48, [0, 1.86, 0.03], [0.78, 0.07, 0.95], { sides: 14 }).ball(0x9c6f48, [-0.76, 1.97, 0.03], [0.12, 0.14, 0.7]).ball(0x9c6f48, [0.76, 1.97, 0.03], [0.12, 0.14, 0.7])
        .tube(0x8a5f3c, [0, 2.1, 0.03], [0.46, 0.48, 0.5], { top: 0.75, sides: 12 }).tube(DARK, [0, 1.95, 0.03], [0.475, 0.1, 0.515], { sides: 12 })
        .ring(main, [0, 1.14, 0.04], 0.36, 0.1, ALONG_Z).tube(main, [0, 0.98, -0.42], [0.3, 0.4, 0.08], { top: 0, sides: 4, turn: [Math.PI + 0.2, 0, 0] })
        .tube(0xf5c542, [-0.24, 0.78, 0.5], [0.15, 0.05, 0.15], { sides: 5, turn: [Math.PI / 2 - 0.2, 0, 0] });
    },
  },
  // Today: an apron with a bow behind, and a spatula at the ready.
  {
    hat: false,
    add(s) {
      s.box(0xfaf6ec, [0, 0.5, 0.56], [0.72, 0.82, 0.1], [0.1, 0, 0]).box(0xe8343f, [0, 0.62, 0.62], [0.3, 0.22, 0.04], [0.1, 0, 0]).ring(0xfaf6ec, [0, 0.36, 0.05], 0.58, 0.05, ALONG_Z).ring(0xfaf6ec, [0, 1.1, 0.02], 0.36, 0.04, [Math.PI / 2 - 0.4, 0, 0])
        .ball(0xfaf6ec, [-0.18, 0.4, -0.56], [0.19, 0.12, 0.07], [0, 0, 0.4]).ball(0xfaf6ec, [0.18, 0.4, -0.56], [0.19, 0.12, 0.07], [0, 0, -0.4]).box(0xfaf6ec, [-0.09, 0.16, -0.56], [0.09, 0.4, 0.04], [0, 0, -0.2]).box(0xfaf6ec, [0.09, 0.16, -0.56], [0.09, 0.4, 0.04], [0, 0, 0.2])
        .tube(DARK, [0.74, 1.1, -0.2], [0.06, 0.9, 0.06], { sides: 6, turn: [-0.35, 0, -0.15] }).tube(STEEL, [0.84, 1.75, -0.44], [0.035, 0.5, 0.035], { sides: 5, turn: [-0.35, 0, -0.15] }).box(STEEL, [0.91, 2.2, -0.6], [0.42, 0.55, 0.05], [-0.35, 0, -0.15]).box(DARK, [0.91, 2.2, -0.635], [0.06, 0.34, 0.03], [-0.35, 0, -0.15]);
    },
  },
  // The far future: a space bubble (see `createMower`), an antenna and a jet pack.
  {
    hat: false,
    add(s) {
      s.ring(STEEL, [0, 1.1, 0.02], 0.52, 0.1, ALONG_Z).box(0xff5fd0, [0, 1.1, 0.54], [0.24, 0.12, 0.08]);
      for (const x of [-0.24, 0.24]) s.tube(0xe8ecf6, [x, 0.62, -0.58], [0.2, 0.8, 0.2], { sides: 9 }).ball(0xff5fd0, [x, 1.02, -0.58], [0.2, 0.18, 0.2]).tube(0x7ff3ff, [x, 0.14, -0.58], [0.17, 0.2, 0.17], { top: 0.6, sides: 8 });
      s.box(0x4a3f8f, [0, 0.66, -0.52], [0.3, 0.4, 0.2]).tube(STEEL, [0.4, 1.35, -0.62], [0.03, 0.9, 0.03], { sides: 4 }).ball(0xfff27a, [0.4, 1.84, -0.62], [0.1, 0.1, 0.1]);
    },
  },
];

function buildDad(kind: DadKind, machine: Machine, age: number, paints: Paints): Sculpture {
  const { shorts, body, hat } = DRESS[kind];
  const touch = TOUCHES[age]!;
  const s = new Sculpture().ball(paints.skin, [0, 1.56, 0.06], [0.4, 0.46, 0.4]).ball(paints.skin, [0, 1.5, 0.45], [0.1, 0.1, 0.12]);
  legs(s, paints.skin, shorts, machine.standing, machine.spread);
  body(s, paints, machine.standing);
  if (!touch.hat) hat(s, paints);
  touch.add(s, paints);
  return s;
}

/** `seat` is their place in the crew: people's skin and hair vary by it. Nothing's drawn until `dress`. */
export function createMower(color: string, seat: number, kit: Kit) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const main = new THREE.Color(color);
  // The shirt isn't a paler one: a red player's looked like bare skin.
  const paints: Paints = { main, deep: main.clone().multiplyScalar(0.62), shirt: main.clone().multiplyScalar(0.85), skin: SKIN[seat % SKIN.length]!, hair: HAIR[(seat * 3 + 1) % HAIR.length]! };

  /** What's made for one outfit in one age, and thrown away for the next. */
  let worn: { key: string; machine: THREE.Mesh; dad: THREE.Mesh; high: number; tires: { pivot: THREE.Group; tire: THREE.Mesh; radius: number; front: boolean }[] } | null = null;

  const wheel = new Sculpture().ring(DARK, [0, 0, 0], 0.34, 0.06).box(DARK, [0, 0, 0], [0.6, 0.08, 0.05]).mesh();
  const column = new THREE.Group();
  column.position.set(0, 1.98, 0.3);
  column.rotation.x = -0.75;
  column.add(wheel);
  body.add(column);

  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.6, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffb13d }));
  flame.position.set(0, 0.9, -3.3);
  flame.visible = false;
  root.add(flame);
  // A rocket mower's: three fires, one inside the other, that you can see through to the hottest.
  const blaze = new THREE.Group();
  for (const [color, wide, long, opacity] of [[0xff3d12, 1.15, 6.4, 0.5], [0xff9a1f, 0.8, 5, 0.65], [0xfff6a8, 0.45, 3.4, 0.95]] as const) {
    const fire = new THREE.Mesh(new THREE.ConeGeometry(wide, long, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    fire.position.z = -long / 2;
    // The shortest is the hottest, and goes on top.
    fire.renderOrder = 7 - long;
    blaze.add(fire);
  }
  blaze.position.set(0, 1, -2);
  blaze.visible = false;
  root.add(blaze);

  // What he's holding, up over his shoulder where everyone behind can see it.
  const holding = new THREE.Mesh(undefined, kit.material);
  holding.visible = false;
  holding.castShadow = true;
  body.add(holding);

  return {
    root,
    body,
    flame,
    blaze,
    /** Puts them on the mower and in the clothes they picked, with this age's touch. Does nothing if they're wearing it. */
    dress([mower, dad]: Outfit, age: number) {
      const key = `${mower} ${dad} ${age}`;
      if (worn?.key === key) return;
      if (worn) for (const old of [worn.machine, worn.dad, ...worn.tires.map((t) => t.pivot)]) {
        old.removeFromParent();
        disposeAll(old);
      }
      const machine = MACHINES[MOWERS[mower]!.id];
      const him = buildDad(DADS[dad]!.id, machine, age, paints).mesh();
      him.position.set(...machine.seat);
      if (age === TOUCHES.length - 1) {
        const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.98, 18, 12), new THREE.MeshLambertMaterial({ color: 0xbff4ff, transparent: true, opacity: 0.26, depthWrite: false }));
        bubble.position.set(0, 1.72, 0.04);
        him.add(bubble);
      }
      const tires = machine.tires.map(({ at, radius, wide, front }) => {
        const tire = new Sculpture()
          .tube(0x1f2124, [0, 0, 0], [radius, wide, radius], { sides: 14, turn: ALONG_X })
          .tube(0xf0efe6, [0, 0, 0], [radius * 0.55, wide + 0.04, radius * 0.55], { sides: 5, turn: ALONG_X })
          .mesh();
        const pivot = new THREE.Group();
        pivot.position.set(...at);
        pivot.add(tire);
        root.add(pivot);
        return { pivot, tire, radius, front };
      });
      worn = { key, machine: machine.build(paints).mesh(), dad: him, high: machine.seat[1] - MACHINES['ride-on'].seat[1], tires };
      body.add(worn.machine, him);
      column.visible = machine.steering;
    },
    /** Shows the item he has, or a lance out in front once he's charging with it. */
    hold(kind: ItemKind | null, charging: boolean, time: number) {
      const shown = charging ? 'lance' : kind;
      holding.visible = shown !== null;
      if (!shown) return;
      const high = worn?.high ?? 0;
      holding.geometry = kit.shape(shown);
      if (charging) {
        holding.position.set(-0.75, 1.75 + high, 1.6);
        holding.rotation.set(0.04, 0, 0);
        holding.scale.setScalar(1);
      } else {
        holding.position.set(-1.05, 2.9 + high, -0.9);
        holding.rotation.set(shown === 'lance' ? -1.2 : 0, shown === 'lance' ? 0 : time * 1.5, 0);
        holding.scale.setScalar(shown === 'lance' ? 0.75 : 0.62);
      }
    },
    /** Takes the kit's own shape and paint back out, so it isn't thrown away with the mower. */
    release() {
      holding.removeFromParent();
    },
    /** `distance` rolled, `turn` for the front wheels in radians, and `lean` for the dad. */
    move(distance: number, turn: number, lean: number) {
      if (!worn) return;
      for (const t of worn.tires) {
        t.tire.rotation.x += distance / t.radius;
        if (t.front) t.pivot.rotation.y = turn;
      }
      wheel.rotation.z = -turn * 3;
      worn.dad.rotation.z = lean;
    },
  };
}
