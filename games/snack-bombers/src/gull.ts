import * as THREE from 'three';
import { HATS } from './hats.ts';
import { clamp } from './physics.ts';
import { paint, Sculpture } from './shapes.ts';

/** The seagulls: a round white body, wings and a scarf in the player's color, and a silly hat. They face +z. */

const WHITE = 0xfdfdf8;
const DARK = 0x22303c;
const BEAK = 0xffa62b;

type HatId = (typeof HATS)[number]['id'];

/** Each hat sits on [0, 0, 0], and is about as wide as a gull's head. */
const HAT_BUILDS: Record<HatId, (s: Sculpture) => void> = {
  propeller(s) {
    s.ball(0xe5484d, [0, 0.02, 0], [0.31, 0.24, 0.31]).ball(0xffd23c, [0, 0.03, 0], [0.12, 0.25, 0.32]).ball(0x3f7fd6, [0, 0.03, 0], [0.32, 0.25, 0.12]).box(0x3f7fd6, [0, 0, 0.32], [0.34, 0.05, 0.24]);
    s.tube(DARK, [0, 0.33, 0], [0.025, 0.2, 0.025], { sides: 6 }).box(0xffd23c, [0, 0.43, 0], [0.78, 0.035, 0.12], [0.25, 0.4, 0]).bead(0xe5484d, [0, 0.45, 0], [0.06, 0.06, 0.06]);
  },
  pirate(s) {
    s.ball(DARK, [0, 0.06, 0], [0.34, 0.24, 0.3]).ball(DARK, [0, 0.16, 0.12], [0.58, 0.24, 0.1]).ball(DARK, [0, 0.16, -0.16], [0.56, 0.22, 0.1]);
    s.bead(WHITE, [0, 0.2, 0.22], [0.1, 0.1, 0.04]).box(WHITE, [0, 0.09, 0.22], [0.26, 0.04, 0.03], [0, 0, 0.5]).box(WHITE, [0, 0.09, 0.22], [0.26, 0.04, 0.03], [0, 0, -0.5]);
    s.ball(0xe5484d, [0.45, 0.3, -0.1], [0.07, 0.24, 0.07], [0, 0, -0.5]);
  },
  traffic(s) {
    s.box(0xff6a1f, [0, 0, 0], [0.66, 0.07, 0.66]).tube(0xff6a1f, [0, 0.38, 0], [0.26, 0.72, 0.26], { top: 0.25, sides: 12 }).tube(WHITE, [0, 0.34, 0], [0.215, 0.16, 0.215], { top: 0.78, sides: 12 }).tube(WHITE, [0, 0.58, 0], [0.145, 0.09, 0.145], { top: 0.8, sides: 12 });
  },
  chef(s) {
    s.tube(WHITE, [0, 0.12, 0], [0.27, 0.3, 0.27], { sides: 12 }).tube(0xd8dee6, [0, 0.02, 0], [0.285, 0.07, 0.285], { sides: 12 });
    for (const [x, z] of [[0.17, 0], [-0.17, 0.03], [0, 0.17], [0.02, -0.17]] as const) s.ball(WHITE, [x, 0.38, z], [0.21, 0.19, 0.21]);
    s.ball(WHITE, [0, 0.48, 0], [0.22, 0.17, 0.22]);
  },
  crown(s) {
    s.tube(0xffc928, [0, 0.08, 0], [0.29, 0.2, 0.29], { sides: 12 }).tube(0xb5352f, [0, 0.12, 0], [0.24, 0.2, 0.24], { sides: 12 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      s.tube(0xffc928, [Math.sin(a) * 0.26, 0.28, Math.cos(a) * 0.26], [0.09, 0.24, 0.05], { top: 0, sides: 5, turn: [0, a, 0] }).bead(i % 2 ? 0x3fc1ff : 0xff5fa8, [Math.sin(a) * 0.27, 0.42, Math.cos(a) * 0.27], [0.05, 0.05, 0.05]);
    }
  },
  cowboy(s) {
    s.ball(0x9a6334, [0, 0, 0], [0.5, 0.05, 0.56]).ball(0x9a6334, [0.42, 0.1, 0], [0.12, 0.09, 0.42], [0, 0, 0.5]).ball(0x9a6334, [-0.42, 0.1, 0], [0.12, 0.09, 0.42], [0, 0, -0.5]);
    s.tube(0xa86d3b, [0, 0.18, 0], [0.27, 0.34, 0.3], { top: 0.8, sides: 12 }).tube(0xffd23c, [0, 0.07, 0], [0.275, 0.07, 0.305], { sides: 12 }).ball(0x9a6334, [0, 0.36, 0], [0.18, 0.05, 0.22]);
  },
  party(s) {
    s.tube(0xff5fa8, [0, 0.32, 0], [0.24, 0.72, 0.24], { top: 0, sides: 12 });
    for (const [y, r] of [[0.12, 0.21], [0.32, 0.14]] as const) s.tube(0x52e0d0, [0, y, 0], [r, 0.07, r], { top: 0.88, sides: 12 });
    for (const [x, z] of [[0, 0], [0.07, 0.04], [-0.07, 0.03], [0, -0.07]] as const) s.bead(0xffe066, [x, 0.68 + x * 0.4, z], [0.075, 0.075, 0.075]);
  },
  duck(s) {
    s.ball(0xffd91f, [0, 0.16, -0.04], [0.27, 0.2, 0.33]).ball(0xffd91f, [0, 0.24, -0.36], [0.1, 0.09, 0.14], [0.6, 0, 0]).ball(0xffd91f, [0, 0.44, 0.13], [0.19, 0.18, 0.19]).ball(0xff8a1f, [0, 0.41, 0.33], [0.11, 0.04, 0.1]);
    for (const x of [-0.09, 0.09]) s.bead(DARK, [x, 0.49, 0.28], [0.03, 0.04, 0.03]);
    for (const x of [-0.25, 0.25]) s.bead(0xf2c200, [x, 0.17, -0.08], [0.07, 0.12, 0.2]);
  },
};

export interface GullPose {
  /** Seconds. */
  time: number;
  dt: number;
  /** 1 flapping, -1 diving, 0 gliding. */
  wings: number;
  /** Going up or down, in units a second. */
  vy: number;
  /** Turning, -1 (left) to 1 (right). */
  turn: number;
  /** Seconds left of tumbling. */
  tumble: number;
  /** How much what it's carrying wobbles it, 0 to 1, and where in the wobble it is. */
  load: number;
  sway: number;
  /** Tangled up in a kite string. */
  tangled: boolean;
  /** Sitting on its nest. */
  perched: boolean;
  /** For people who asked for less motion. */
  still: boolean;
}

/** `scarf` is its own color, when `color` is its flock's. */
export function createGull(color: string, number: number, scarf = color) {
  const main = new THREE.Color(color);
  const own = new THREE.Color(scarf);
  const pale = main.clone().lerp(new THREE.Color(0xffffff), 0.45);
  const root = new THREE.Group();
  /** Leans, tips and rolls, while `root` says where it is and which way it's going. */
  const body = new THREE.Group();
  root.add(body);
  const material = paint();

  const s = new Sculpture()
    .ball(WHITE, [0, 0, 0], [0.44, 0.4, 0.78]).ball(WHITE, [0, 0.18, 0.42], [0.32, 0.36, 0.42], [-0.5, 0, 0])
    .box(0xe4e9ee, [0, 0.06, -0.85], [0.42, 0.07, 0.5], [0.12, 0, 0]).box(main, [0, 0.07, -1.05], [0.46, 0.075, 0.16], [0.12, 0, 0])
    .ball(WHITE, [0, 0.5, 0.68], [0.32, 0.31, 0.33])
    .tube(BEAK, [0, 0.43, 1.12], [0.12, 0.42, 0.13], { top: 0.25, sides: 8, turn: [Math.PI / 2 + 0.08, 0, 0] }).bead(0xe5543a, [0, 0.36, 1.25], [0.05, 0.05, 0.07])
    .ring(own, [0, 0.24, 0.55], 0.3, 0.1, [Math.PI / 2 - 0.45, 0, 0]).box(own, [0.2, 0.08, 0.25], [0.14, 0.07, 0.5], [0.35, -0.35, 0]);
  for (const x of [-1, 1]) {
    // Big daft eyes, a bit further apart than they should be.
    s.ball(WHITE, [x * 0.19, 0.6, 0.86], [0.13, 0.15, 0.11]).bead(DARK, [x * 0.2, 0.6, 0.95], [0.06, 0.08, 0.04]);
    s.box(DARK, [x * 0.19, 0.77, 0.88], [0.18, 0.035, 0.05], [0, 0, x * -0.3]);
    s.tube(BEAK, [x * 0.16, -0.4, -0.2], [0.035, 0.26, 0.035], { sides: 6, turn: [0.9, 0, 0] }).box(BEAK, [x * 0.16, -0.48, -0.36], [0.17, 0.035, 0.2], [0.5, 0, 0]);
  }
  const trunk = new THREE.Mesh(s.shape(), material);
  body.add(trunk);

  const wing = (side: number) => {
    const inner = new THREE.Mesh(new Sculpture().ball(main, [side * 0.52, 0, 0], [0.6, 0.075, 0.36]).ball(pale, [side * 0.5, -0.025, -0.12], [0.55, 0.06, 0.36]).shape(), material);
    const outer = new THREE.Mesh(new Sculpture().ball(main, [side * 0.42, 0, -0.06], [0.56, 0.06, 0.28], [0, side * 0.28, 0]).ball(DARK, [side * 0.86, 0, -0.2], [0.26, 0.045, 0.14], [0, side * 0.5, 0]).ball(pale, [side * 0.36, -0.02, -0.18], [0.42, 0.045, 0.24], [0, side * 0.28, 0]).shape(), material);
    inner.position.set(side * 0.26, 0.2, 0.06);
    outer.position.set(side * 0.96, 0, 0);
    inner.add(outer);
    body.add(inner);
    return { side, inner, outer };
  };
  const wings = [wing(1), wing(-1)];

  const hat = new THREE.Mesh(undefined, material);
  hat.position.set(0, 0.76, 0.62);
  hat.rotation.x = -0.12;
  body.add(hat);
  let wearing = -1;
  // Wound round and round, with a couple of the string's flags.
  const tie = new THREE.Mesh(new Sculpture().ring(0xffffff, [0, 0, 0.3], 0.52, 0.045, [0.3, 0.2, 0]).ring(0xffffff, [0, 0, 0.05], 0.56, 0.045, [-0.25, 0.1, 0.3]).ring(0xffffff, [0, 0.05, -0.2], 0.52, 0.045, [0.2, -0.3, 0])
    .box(0xe5484d, [0.5, 0.2, 0.1], [0.3, 0.3, 0.05], [0, 0.4, 0.7]).box(0xffd23c, [-0.5, -0.1, 0.25], [0.3, 0.3, 0.05], [0.4, 0, 0.4]).box(0x3f7fd6, [0.1, 0.55, -0.1], [0.3, 0.3, 0.05], [0.9, 0.3, 0]).shape(), material);
  tie.visible = false;
  body.add(tie);

  let beat = number * 1.7;
  let [lean, tip, fold, lift, feet] = [0, 0, 0, 0.2, 0];

  return {
    root,
    body,
    wear(which: number) {
      if (which === wearing || !HATS[which]) return;
      wearing = which;
      const made = new Sculpture();
      HAT_BUILDS[HATS[which]!.id](made);
      hat.geometry.dispose();
      hat.geometry = made.shape();
    },
    /** Moves everything for this frame. Says whether the wings just beat down, for the sound. */
    pose({ time, dt, wings: how, vy, turn, tumble, load, sway, tangled, perched, still }: GullPose): boolean {
      tie.visible = tangled;
      const ease = 1 - Math.exp(-dt * 9);
      const before = beat;
      const flapping = how > 0 || ((tumble > 0 || tangled) && !still);
      beat += dt * (tumble > 0 ? 30 : how > 0 ? 17 : perched ? 1.5 : 2.4);
      const swing = perched ? 0.05 : flapping ? 0.85 : 0.1;
      lift += (swing - lift) * (1 - Math.exp(-dt * 14));
      fold += ((perched || tangled ? 1.15 : how < 0 ? 0.75 : 0) - fold) * ease;
      const up = Math.sin(beat) * lift + (how < 0 ? 0.15 : 0.12);
      const lag = Math.sin(beat - 0.9) * lift;
      for (const { side, inner, outer } of wings) {
        inner.rotation.set(0, side * fold * 0.9, side * (up - (perched ? 0.35 : 0)));
        outer.rotation.set(0, side * fold * 0.9, side * (lag * 0.9 - 0.12));
      }
      const wobble = still ? 0 : tangled ? Math.sin(time * 22) * 0.9 : Math.sin(sway) * load * load;
      lean += (-turn * 0.62 - lean) * ease;
      tip += ((perched ? -0.18 : clamp(-vy * 0.05, -0.5, 0.95)) - tip) * ease;
      feet += ((load > 0 ? 1 : 0) - feet) * ease;
      // Positive x tips the nose down. It rolls right over once while it tumbles.
      const over = tumble > 0 && !still ? (1 - tumble) * Math.PI * 2 : 0;
      body.rotation.set(tip + over + load * 0.12, over * 0.5, -lean + wobble * 0.38, 'YXZ');
      body.position.y = perched ? 0 : flapping ? -Math.cos(beat) * 0.06 : Math.sin(time * 2 + number) * 0.04;
      return how > 0 && Math.floor((before + Math.PI / 2) / (Math.PI * 2)) !== Math.floor((beat + Math.PI / 2) / (Math.PI * 2));
    },
    dispose() {
      root.traverse((node) => { if (node instanceof THREE.Mesh) node.geometry.dispose(); });
      material.dispose();
    },
  };
}

export type GullModel = ReturnType<typeof createGull>;

/** A gull from above, wings out, for its shadow: 1 across from the middle to a wing tip, lying flat, facing +z. */
export function shadowShape(): THREE.BufferGeometry {
  const outline: [number, number][] = [[0, 0.62], [0.13, 0.42], [0.16, 0.26], [0.55, 0.22], [0.85, 0.05], [1, -0.16], [0.72, -0.08], [0.5, -0.1], [0.18, -0.16], [0.14, -0.42], [0.13, -0.62]];
  const shape = new THREE.Shape();
  shape.moveTo(...outline[0]!);
  for (const [x, z] of outline.slice(1)) shape.lineTo(x, z);
  for (const [x, z] of outline.slice(1).reverse()) shape.lineTo(-x, z);
  // It's drawn standing up, so it's laid flat with its nose still toward +z.
  return new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2);
}
