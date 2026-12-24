import * as THREE from 'three';
import type { MonsterKind } from './shared.ts';
import { disposeAll, painted, Sculpture } from './shapes.ts';
import type { Vec } from './shapes.ts';

/**
 * The monsters: chunky wind-up toys, each with a key in its back that turns while it's moving. They face +z. They're all
 * mostly their player's color.
 */

/** They're drawn a bit bigger than they really are, so they're easy to see on a phone. */
const SCALE = 1.22;

export interface Pose {
  /** How far they've walked, which swings their legs. */
  stride: number;
  /** 0 is standing still and 1 is walking. */
  pace: number;
  /** 1 as a smash begins, down to 0. */
  smash: number;
  /** How far through using their power they are, from 0 to 1, or -1 when they aren't. */
  power: number;
  /** 0 on their feet and 1 flat on their back. */
  tipped: number;
  /** Off the ground. */
  air: boolean;
  /** Pretending to be a toy: no breathing, no blinking. */
  stiff: boolean;
  /** Seconds, for things that wobble. */
  time: number;
}

export interface MonsterModel {
  group: THREE.Group;
  pose(p: Pose): void;
}

/** Part of a monster that moves by itself, around `at`. */
function limb(parent: THREE.Object3D, at: Vec, build: (s: Sculpture) => void): THREE.Mesh {
  const sculpture = new Sculpture();
  build(sculpture);
  const mesh = sculpture.mesh(painted);
  mesh.position.set(...at);
  parent.add(mesh);
  return mesh;
}

const WHITE = 0xffffff;
const DARK = 0x1c2230;
const GOLD = 0xf2b632;

/** Big round eyes with a shine, `apart` from each other. */
function eyes(s: Sculpture, y: number, z: number, apart: number, size: number): void {
  for (const x of [-apart, apart]) {
    s.ball(WHITE, [x, y, z], [size, size * 1.1, size * 0.7]).ball(DARK, [x * 0.94, y, z + size * 0.42], [size * 0.62, size * 0.72, size * 0.42]);
    s.ball(WHITE, [x * 0.94 + size * 0.2, y + size * 0.28, z + size * 0.78], [size * 0.2, size * 0.2, size * 0.12]);
  }
}

const shade = (color: string, by: number) => new THREE.Color(color).lerp(new THREE.Color(by < 0 ? DARK : WHITE), Math.abs(by));

/** What every one of them is made of: a body that leans and tips, two arms, two feet and a key. */
interface Build {
  body(s: Sculpture): void;
  arm(s: Sculpture, side: number): void;
  armAt: Vec;
  foot(s: Sculpture, side: number): void;
  footAt: Vec;
  keyAt: Vec;
  /** How far the arms go up before they come down. */
  raise: number;
  /** An extra wagging bit. */
  tail?: { at: Vec; build(s: Sculpture): void };
  /** Wings, which flap around where they join. */
  wings?: { at: Vec; build(s: Sculpture, side: number): void };
}

function plans(kind: MonsterKind, color: string): Build {
  const main = new THREE.Color(color);
  const dark = shade(color, -0.28);
  const pale = shade(color, 0.72);
  if (kind === 'lizard') {
    return {
      body(s) {
        s.ball(main, [0, 0.55, 0], [0.42, 0.5, 0.38]).ball(pale, [0, 0.5, 0.11], [0.31, 0.4, 0.31]);
        // A big wide head with a friendly snout.
        s.ball(main, [0, 1.08, 0.08], [0.38, 0.33, 0.36]).ball(main, [0, 0.98, 0.36], [0.31, 0.2, 0.26]).ball(pale, [0, 0.9, 0.36], [0.27, 0.13, 0.25]);
        for (const x of [-0.09, 0.09]) s.ball(dark, [x, 1.09, 0.57], [0.03, 0.025, 0.03]);
        for (const x of [-0.14, 0.14]) s.tube(WHITE, [x, 0.9, 0.55], [0.035, 0.09, 0.035], { top: 0, sides: 6, turn: [Math.PI, 0, 0] });
        eyes(s, 1.25, 0.2, 0.2, 0.14);
        // Soft round buttons down its back.
        for (const [y, z, r] of [[1.36, -0.12, 0.13], [1.1, -0.28, 0.12]] as const) s.ball(GOLD, [0, y, z], [r, r, r * 0.8]);
        for (const [x, y, z] of [[0.3, 0.8, -0.2], [-0.33, 0.65, -0.17], [0.34, 0.45, -0.17]] as const) s.ball(dark, [x, y, z], [0.09, 0.09, 0.07]);
      },
      armAt: [0.36, 0.72, 0.1],
      arm(s) {
        s.ball(main, [0, -0.02, 0.16], [0.11, 0.11, 0.22]);
        for (const x of [-0.06, 0, 0.06]) s.ball(WHITE, [x, -0.02, 0.38], [0.03, 0.03, 0.05]);
      },
      footAt: [0.2, 0.12, 0],
      foot(s) {
        s.ball(dark, [0, 0, 0.07], [0.17, 0.13, 0.26]);
        for (const x of [-0.09, 0, 0.09]) s.ball(WHITE, [x, -0.04, 0.31], [0.04, 0.04, 0.05]);
      },
      keyAt: [0, 0.72, -0.4],
      raise: 2.3,
      tail: {
        at: [0, 0.32, -0.25],
        build(s) {
          s.ball(main, [0, 0, -0.16], [0.24, 0.22, 0.3]).ball(main, [0, 0, -0.42], [0.16, 0.15, 0.25]).ball(main, [0, 0.06, -0.62], [0.1, 0.1, 0.16]).ball(GOLD, [0, 0.12, -0.74], [0.09, 0.09, 0.09]);
        },
      },
    };
  }
  if (kind === 'crab') {
    return {
      body(s) {
        s.ball(main, [0, 0.55, 0], [0.62, 0.36, 0.44]).ball(pale, [0, 0.45, 0.1], [0.5, 0.26, 0.38]);
        for (const [x, z] of [[-0.28, -0.12], [0.3, -0.05], [0, -0.22], [0.1, 0.1]] as const) s.ball(dark, [x, 0.84 - Math.abs(x) * 0.25, z], [0.1, 0.05, 0.1]);
        // Its eyes are up on stalks.
        for (const x of [-0.18, 0.18]) s.tube(main, [x, 0.98, 0.18], [0.055, 0.36, 0.055], { sides: 8 });
        eyes(s, 1.24, 0.2, 0.19, 0.16);
        s.box(DARK, [0, 0.62, 0.44], [0.24, 0.035, 0.05]);
        for (const x of [-0.08, 0.08]) s.box(WHITE, [x, 0.585, 0.445], [0.07, 0.07, 0.04]);
        for (const x of [-1, 1]) for (const z of [-0.24, 0.02]) s.ball(dark, [x * 0.6, 0.3, z], [0.16, 0.07, 0.07], [0, 0, x * -0.7]).ball(dark, [x * 0.72, 0.12, z], [0.06, 0.14, 0.06]);
      },
      armAt: [0.5, 0.6, 0.2],
      arm(s, side) {
        s.ball(dark, [side * 0.1, 0, 0.08], [0.1, 0.1, 0.18]);
        // A claw with a gap in it.
        s.ball(main, [side * 0.14, 0.02, 0.36], [0.24, 0.2, 0.22]).ball(main, [side * 0.26, 0.06, 0.62], [0.1, 0.13, 0.22], [0, side * -0.25, 0]).ball(main, [side * 0.02, 0.06, 0.6], [0.08, 0.11, 0.2], [0, side * 0.25, 0]);
      },
      footAt: [0.26, 0.1, 0.1],
      foot(s) { s.ball(dark, [0, 0, 0.04], [0.11, 0.12, 0.16]); },
      keyAt: [0, 0.68, -0.44],
      raise: 1.9,
    };
  }
  if (kind === 'moth') {
    return {
      body(s) {
        // A fluffy barrel with a ruff, and feathery feelers.
        s.ball(main, [0, 0.55, 0], [0.34, 0.46, 0.33]);
        for (const y of [0.32, 0.5]) s.ring(pale, [0, y, 0], y === 0.5 ? 0.31 : 0.28, 0.05, [Math.PI / 2, 0, 0]);
        for (let i = 0; i < 9; i++) s.ball(0xfff4de, [Math.sin((i / 9) * Math.PI * 2) * 0.25, 0.86, Math.cos((i / 9) * Math.PI * 2) * 0.23], [0.13, 0.12, 0.13]);
        s.ball(main, [0, 1.1, 0.06], [0.3, 0.27, 0.28]);
        eyes(s, 1.14, 0.25, 0.14, 0.14);
        s.ball(0xff8fa3, [0, 1.0, 0.34], [0.05, 0.035, 0.04]);
        for (const x of [-1, 1]) {
          s.tube(dark, [x * 0.17, 1.42, 0.08], [0.025, 0.3, 0.025], { sides: 6, turn: [0.2, 0, x * -0.45] });
          for (const n of [0, 1, 2]) s.ball(GOLD, [x * (0.17 + n * 0.055), 1.42 + n * 0.08, 0.1 + n * 0.015], [0.08 - n * 0.015, 0.03, 0.03], [0, 0, x * 0.6]);
        }
      },
      armAt: [0.27, 0.66, 0.16],
      arm(s) { s.ball(dark, [0, -0.03, 0.09], [0.06, 0.06, 0.14]); },
      footAt: [0.13, 0.09, 0.03],
      foot(s) { s.ball(dark, [0, 0, 0.05], [0.09, 0.09, 0.15]); },
      keyAt: [0, 0.6, -0.33],
      raise: 2,
      wings: {
        at: [0.16, 0.78, -0.2],
        build(s, side) {
          s.ball(main, [side * 0.46, 0.2, -0.03], [0.5, 0.36, 0.05], [0, 0, side * 0.35]).ball(dark, [side * 0.34, -0.24, -0.04], [0.34, 0.28, 0.045], [0, 0, side * -0.4]);
          for (const z of [0.03, -0.09]) s.ball(pale, [side * 0.56, 0.25, z], [0.2, 0.19, 0.02]).ball(GOLD, [side * 0.56, 0.25, z * 1.2], [0.1, 0.1, 0.02]).ball(pale, [side * 0.4, -0.27, z], [0.1, 0.1, 0.02]);
        },
      },
    };
  }
  if (kind === 'frog') {
    return {
      body(s) {
        s.ball(main, [0, 0.5, 0], [0.54, 0.42, 0.47]).ball(pale, [0, 0.42, 0.15], [0.42, 0.32, 0.37]);
        s.ball(main, [0, 0.82, 0.1], [0.47, 0.25, 0.41]);
        // A very wide smile.
        s.box(DARK, [0, 0.76, 0.5], [0.4, 0.03, 0.04]);
        for (const x of [-1, 1]) s.box(DARK, [x * 0.24, 0.785, 0.465], [0.12, 0.03, 0.04], [0, x * 0.5, x * 0.5]).ball(0xffb3b8, [x * 0.35, 0.72, 0.4], [0.07, 0.05, 0.05]).ball(main, [x * 0.24, 1.05, 0.14], [0.19, 0.19, 0.17]);
        eyes(s, 1.1, 0.25, 0.24, 0.15);
        for (const [x, y, z] of [[0.2, 0.9, -0.2], [-0.25, 0.75, -0.3], [0.05, 0.75, -0.38]] as const) s.ball(dark, [x, y, z], [0.1, 0.09, 0.08]);
        // Big folded back legs.
        for (const x of [-1, 1]) s.ball(main, [x * 0.5, 0.3, -0.12], [0.2, 0.25, 0.32], [0.35, 0, 0]);
      },
      armAt: [0.36, 0.42, 0.28],
      arm(s, side) {
        s.ball(main, [side * 0.03, -0.08, 0.04], [0.09, 0.2, 0.1]);
        for (const x of [-0.08, 0, 0.08]) s.ball(GOLD, [side * 0.03 + x, -0.28, 0.1], [0.045, 0.04, 0.06]);
      },
      footAt: [0.42, 0.07, 0.08],
      foot(s) {
        s.ball(main, [0, 0, 0.08], [0.15, 0.07, 0.28]);
        for (const x of [-0.12, 0, 0.12]) s.ball(GOLD, [x, -0.01, 0.34], [0.055, 0.045, 0.07]);
      },
      keyAt: [0, 0.6, -0.45],
      raise: 1.8,
    };
  }
  if (kind === 'dino') {
    return {
      body(s) {
        // A very small dinosaur...
        s.ball(main, [0, 0.46, 0.06], [0.28, 0.32, 0.28]).ball(pale, [0, 0.43, 0.15], [0.2, 0.25, 0.22]);
        s.ball(main, [0, 0.86, 0.2], [0.26, 0.22, 0.28]).ball(main, [0, 0.8, 0.42], [0.19, 0.13, 0.18]).ball(pale, [0, 0.74, 0.42], [0.16, 0.08, 0.16]);
        for (const x of [-0.06, 0.06]) s.ball(dark, [x, 0.87, 0.58], [0.022, 0.02, 0.02]);
        eyes(s, 0.96, 0.31, 0.15, 0.115);
        // Three soft tufts on its head, like a feather hat.
        for (const [x, turn] of [[-0.09, 0.5], [0, 0], [0.09, -0.5]] as const) s.ball(GOLD, [x, 1.11, 0.1], [0.045, 0.12, 0.05], [-0.3, 0, turn]);
      },
      armAt: [0.22, 0.52, 0.22],
      arm(s) { s.ball(main, [0, -0.02, 0.07], [0.05, 0.05, 0.11]); },
      footAt: [0.16, 0.12, 0.08],
      foot(s) {
        s.ball(dark, [0, 0, 0.05], [0.13, 0.12, 0.2]);
        for (const x of [-0.07, 0, 0.07]) s.ball(WHITE, [x, -0.05, 0.23], [0.03, 0.03, 0.04]);
      },
      keyAt: [0, 0.74, -0.16],
      raise: 1.4,
      // ...who's mostly tail.
      tail: {
        at: [0, 0.4, -0.12],
        build(s) {
          const sizes = [0.29, 0.31, 0.32, 0.31, 0.29, 0.25];
          sizes.forEach((size, i) => {
            const [y, z] = [Math.sin(i * 0.28) * 0.3 + i * 0.045, -0.12 - i * 0.24];
            s.ball(i % 2 ? dark : main, [0, y, z], [size, size, size * 0.72]).ball(GOLD, [0, y + size * 0.95, z], [0.07, 0.09, 0.09]);
          });
          s.ball(main, [0, 0.6, -1.5], [0.34, 0.31, 0.3]).ball(pale, [0, 0.62, -1.62], [0.24, 0.22, 0.22]);
        },
      },
    };
  }
  return {
    body(s) {
      s.ball(main, [0, 0.62, 0], [0.5, 0.55, 0.46]).ball(0xfff4de, [0, 0.5, 0.13], [0.37, 0.4, 0.36]);
      // Fat cheeks, a pink nose and two front teeth.
      s.ball(0xfff4de, [0, 0.86, 0.33], [0.27, 0.18, 0.18]);
      for (const x of [-0.24, 0.24]) s.ball(0xfff4de, [x, 0.82, 0.29], [0.18, 0.17, 0.16]).ball(0xffb3b8, [x * 1.35, 0.84, 0.36], [0.06, 0.05, 0.05]);
      s.ball(0xff8fa3, [0, 0.95, 0.5], [0.065, 0.05, 0.05]);
      for (const x of [-0.035, 0.035]) s.box(WHITE, [x, 0.76, 0.49], [0.06, 0.1, 0.04]);
      eyes(s, 1.03, 0.32, 0.18, 0.115);
      for (const x of [-0.29, 0.29]) s.ball(main, [x, 1.19, -0.02], [0.17, 0.18, 0.09]).ball(0xffb3b8, [x, 1.19, 0.045], [0.11, 0.12, 0.05]);
      s.ball(dark, [0, 1.06, -0.14], [0.2, 0.14, 0.3]).ball(0xffb3b8, [0, 0.35, -0.46], [0.07, 0.07, 0.09]);
    },
    armAt: [0.42, 0.68, 0.14],
    arm(s) { s.ball(main, [0, 0, 0.1], [0.12, 0.12, 0.2]).ball(0xffb3b8, [0, 0, 0.29], [0.08, 0.08, 0.08]); },
    footAt: [0.22, 0.09, 0.08],
    foot(s) { s.ball(0xffb3b8, [0, 0, 0.09], [0.13, 0.09, 0.22]); },
    keyAt: [0, 0.75, -0.44],
    raise: 2.4,
  };
}

export function createMonster(kind: MonsterKind, color: string): MonsterModel {
  const plan = plans(kind, color);
  const group = new THREE.Group();
  group.scale.setScalar(SCALE);
  // Leans around its feet, and tips over around its middle.
  const middle = new THREE.Group();
  group.add(middle);
  const upper = new THREE.Group();
  middle.add(upper);
  limb(upper, [0, 0, 0], (s) => plan.body(s));
  const arms = [-1, 1].map((side) => limb(upper, [plan.armAt[0] * side, plan.armAt[1], plan.armAt[2]], (s) => plan.arm(s, side)));
  const feet = [-1, 1].map((side) => limb(middle, [plan.footAt[0] * side, plan.footAt[1], plan.footAt[2]], (s) => plan.foot(s, side)));
  const tail = plan.tail && limb(upper, plan.tail.at, (s) => plan.tail!.build(s));
  const wings = plan.wings ? [-1, 1].map((side) => limb(upper, [plan.wings!.at[0] * side, plan.wings!.at[1], plan.wings!.at[2]], (s) => plan.wings!.build(s, side))) : [];
  const key = limb(upper, plan.keyAt, (s) => {
    s.tube(GOLD, [0, 0, -0.08], [0.045, 0.24, 0.045], { sides: 8, turn: [Math.PI / 2, 0, 0] });
    for (const x of [-0.13, 0.13]) s.ring(GOLD, [x, 0, -0.22], 0.1, 0.04);
  });

  return {
    group,
    pose({ stride, pace, smash, power, tipped, air, stiff, time }) {
      const using = power >= 0;
      const step = Math.sin(stride * 4.4);
      const breath = stiff ? 0 : Math.sin(time * 3) * 0.02 * (1 - pace);
      // Up first, then slamming down.
      const up = smash > 0.62 ? (1 - smash) / 0.38 : smash / 0.62;
      const slam = smash > 0 && smash <= 0.62 ? smash / 0.62 : 0;
      middle.position.set(0, tipped * 0.42, 0);
      middle.rotation.set(-tipped * (Math.PI / 2 - 0.15), 0, 0);
      // The dinosaur whirls right round, twice.
      if (using && kind === 'dino') middle.rotation.y = -power * Math.PI * 4;
      // The hamster tucks itself up and tumbles with its ball.
      const rolling = using && kind === 'hamster';
      if (rolling) {
        middle.rotation.x = stride * 1.1;
        middle.position.set(0, 0.62 - Math.cos(stride * 1.1) * 0.55, -Math.sin(stride * 1.1) * 0.55);
      }
      middle.scale.setScalar(rolling ? 0.88 : 1);
      upper.position.y = Math.abs(step) * 0.07 * pace;
      upper.scale.set(1 + slam * 0.08, 1 + breath - slam * 0.1, 1 + slam * 0.08);
      upper.rotation.set(slam * 0.42 - (smash > 0.62 ? up * 0.25 : 0), 0, step * 0.12 * pace);
      // Leaning back for a big breath, and then forward to let it out.
      if (using && (kind === 'lizard' || kind === 'frog' || kind === 'moth')) upper.rotation.x = power < 0.12 ? -0.35 : 0.22;
      arms.forEach((arm, i) => {
        const flap = tipped > 0.3 ? Math.sin(time * 17 + i * 2) * 0.9 - 0.6 : 0;
        arm.rotation.x = -up * plan.raise * (smash > 0 ? 1 : 0) + slam * 0.7 + step * (i ? 0.5 : -0.5) * pace + (air ? -1.1 : 0) * (1 - tipped) + flap;
        // Holding something up over its head.
        if (using && kind === 'crab') arm.rotation.x = -2.1;
      });
      wings.forEach((wing, i) => {
        const beat = using ? Math.sin(time * 42) * 0.95 : air || tipped > 0.3 ? Math.sin(time * 26) * 0.6 : stiff ? 0 : Math.sin(time * 3.4) * 0.16 + Math.sin(stride * 8) * 0.22 * pace;
        wing.rotation.y = (i ? 1 : -1) * (0.25 + beat);
      });
      feet.forEach((foot, i) => {
        const swing = step * (i ? 1 : -1) * pace;
        const kick = tipped > 0.3 ? Math.sin(time * 15 + i * 3) * 0.7 : 0;
        foot.position.set(plan.footAt[0] * (i ? 1 : -1), plan.footAt[1] + Math.max(0, swing) * 0.12, plan.footAt[2] + swing * 0.2);
        foot.rotation.x = kick;
      });
      if (tail) tail.rotation.set(0, Math.sin(time * 4 + stride * 3) * (stiff ? 0 : 0.18 + pace * 0.25) + slam * (kind === 'dino' ? 1.6 : 0.9), 0);
      if (!stiff) key.rotation.z += 0.02 + pace * 0.16;
    },
  };
}

/** Pictures of monsters, for the buttons that pick them and the boxes at the end, drawn with the game's own renderer. It has to be given its size back afterward. */
export function drawPictures(renderer: THREE.WebGLRenderer, toys: readonly { kind: MonsterKind; color: string }[]): string[] {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8b0a0, 2.4));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(2, 5, 4);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(27, 1, 0.1, 30);
  camera.position.set(1.6, 2.3, 4.6);
  camera.lookAt(0, 0.82, 0);
  // The dinosaur's better from the side, or you'd never know about the tail.
  const turns: Partial<Record<MonsterKind, number>> = { dino: 1.15, frog: 0.15 };
  const ratio = renderer.getPixelRatio();
  renderer.setPixelRatio(1);
  renderer.setSize(224, 224, false);
  const pictures = toys.map(({ kind, color }) => {
    const model = createMonster(kind, color);
    model.pose({ stride: 0, pace: 0, smash: 0, power: -1, tipped: 0, air: false, stiff: true, time: 0 });
    model.group.rotation.y = turns[kind] ?? 0;
    if (kind === 'dino' || kind === 'moth') model.group.scale.multiplyScalar(kind === 'dino' ? 0.86 : 0.88);
    if (kind === 'dino') model.group.position.set(0.55, 0.15, 0);
    scene.add(model.group);
    renderer.render(scene, camera);
    const picture = renderer.domElement.toDataURL();
    scene.remove(model.group);
    model.group.traverse((node) => { if (node instanceof THREE.Mesh) node.geometry.dispose(); });
    return picture;
  });
  disposeAll(scene);
  renderer.setPixelRatio(ratio);
  return pictures;
}

/** The ring round someone's feet, in their color, which shows faintly through buildings. Yours is bigger, with a white edge. */
export function createRing(color: string, mine: boolean): THREE.Group {
  const group = new THREE.Group();
  const disc = (inner: number, outer: number, paint: THREE.ColorRepresentation, through: boolean, opacity: number) => {
    const material = new THREE.MeshBasicMaterial({ color: paint, transparent: true, opacity, depthWrite: false, depthTest: !through });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 36).rotateX(-Math.PI / 2), material);
    mesh.renderOrder = 4;
    group.add(mesh);
  };
  disc(0, 0.62, 0x0b1a14, false, 0.3);
  if (mine) disc(0.78, 0.86, 0xffffff, false, 1);
  disc(0.6, mine ? 0.86 : 0.78, color, true, 0.4);
  disc(0.6, 0.78, color, false, 1);
  return group;
}
