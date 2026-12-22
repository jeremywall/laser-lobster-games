import * as THREE from 'three';
import type { MonsterKind } from './shared.ts';
import { disposeAll, painted, Sculpture } from './shapes.ts';
import type { Vec } from './shapes.ts';

/**
 * The monsters: chunky wind-up toys, each with a key in its back that turns while it's moving. They face +z. All three are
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
  const key = limb(upper, plan.keyAt, (s) => {
    s.tube(GOLD, [0, 0, -0.08], [0.045, 0.24, 0.045], { sides: 8, turn: [Math.PI / 2, 0, 0] });
    for (const x of [-0.13, 0.13]) s.ring(GOLD, [x, 0, -0.22], 0.1, 0.04);
  });

  return {
    group,
    pose({ stride, pace, smash, tipped, air, stiff, time }) {
      const step = Math.sin(stride * 4.4);
      const breath = stiff ? 0 : Math.sin(time * 3) * 0.02 * (1 - pace);
      // Up first, then slamming down.
      const up = smash > 0.62 ? (1 - smash) / 0.38 : smash / 0.62;
      const slam = smash > 0 && smash <= 0.62 ? smash / 0.62 : 0;
      middle.position.set(0, tipped * 0.42, 0);
      middle.rotation.x = -tipped * (Math.PI / 2 - 0.15);
      upper.position.y = Math.abs(step) * 0.07 * pace;
      upper.scale.set(1 + slam * 0.08, 1 + breath - slam * 0.1, 1 + slam * 0.08);
      upper.rotation.set(slam * 0.42 - (smash > 0.62 ? up * 0.25 : 0), 0, step * 0.12 * pace);
      arms.forEach((arm, i) => {
        const flap = tipped > 0.3 ? Math.sin(time * 17 + i * 2) * 0.9 - 0.6 : 0;
        arm.rotation.x = -up * plan.raise * (smash > 0 ? 1 : 0) + slam * 0.7 + step * (i ? 0.5 : -0.5) * pace + (air ? -1.1 : 0) * (1 - tipped) + flap;
      });
      feet.forEach((foot, i) => {
        const swing = step * (i ? 1 : -1) * pace;
        const kick = tipped > 0.3 ? Math.sin(time * 15 + i * 3) * 0.7 : 0;
        foot.position.set(plan.footAt[0] * (i ? 1 : -1), plan.footAt[1] + Math.max(0, swing) * 0.12, plan.footAt[2] + swing * 0.2);
        foot.rotation.x = kick;
      });
      if (tail) tail.rotation.set(0, Math.sin(time * 4 + stride * 3) * (stiff ? 0 : 0.18 + pace * 0.25) + slam * 0.9, 0);
      if (!stiff) key.rotation.z += 0.02 + pace * 0.16;
    },
  };
}

/** Pictures of the monsters for the buttons that pick them, drawn with the game's own renderer. */
export function drawPictures(renderer: THREE.WebGLRenderer, kinds: readonly MonsterKind[], color: string): Record<MonsterKind, string> {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8b0a0, 2.4));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(2, 5, 4);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(27, 1, 0.1, 30);
  camera.position.set(1.6, 2.3, 4.6);
  camera.lookAt(0, 0.82, 0);
  const ratio = renderer.getPixelRatio();
  renderer.setPixelRatio(1);
  renderer.setSize(224, 224, false);
  const pictures = {} as Record<MonsterKind, string>;
  for (const kind of kinds) {
    const model = createMonster(kind, color);
    model.pose({ stride: 0, pace: 0, smash: 0, tipped: 0, air: false, stiff: true, time: 0 });
    scene.add(model.group);
    renderer.render(scene, camera);
    pictures[kind] = renderer.domElement.toDataURL();
    scene.remove(model.group);
    model.group.traverse((node) => { if (node instanceof THREE.Mesh) node.geometry.dispose(); });
  }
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
