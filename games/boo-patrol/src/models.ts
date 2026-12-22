import * as THREE from 'three';
import type { GhostMood } from './shared.ts';
import { ARMFUL, HEAT_WARNING } from './tuning.ts';
import type { Fragile, GhostKind } from './tuning.ts';

/** The kids, the ghosts, the lunchboxes and the beams, built from simple shapes. They all face +z. */

export const ball = new THREE.SphereGeometry(1, 16, 12);
export const dome = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
export const rod = new THREE.CylinderGeometry(1, 1, 1, 16);
export const cube = new THREE.BoxGeometry(1, 1, 1);
export const spike = new THREE.ConeGeometry(1, 1, 8);

type Vec = [number, number, number];
export const paint = (color: THREE.ColorRepresentation) => new THREE.MeshLambertMaterial({ color });

export function part(
  parent: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material, at: Vec, size: Vec, turn: Vec = [0, 0, 0],
): THREE.Mesh {
  const mesh = new THREE.Mesh(shape, material);
  mesh.position.set(...at);
  mesh.scale.set(...size);
  mesh.rotation.set(...turn);
  parent.add(mesh);
  return mesh;
}

export function pivot(parent: THREE.Object3D, ...at: Vec): THREE.Group {
  const group = new THREE.Group();
  group.position.set(...at);
  parent.add(group);
  return group;
}

/** A soft round shadow, instead of real ones: quick on any device. */
export function shadow(parent: THREE.Object3D, size: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(size, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }),
  );
  mesh.position.y = 0.03;
  parent.add(mesh);
  return mesh;
}

// --- The crew ---

export interface KidPose {
  /** How far they've walked, which swings their legs. */
  stride: number;
  /** 0 is standing still and 1 is walking. */
  pace: number;
  /** Holding the beam up in front, or a lunchbox in both hands. */
  beaming: boolean;
  carrying: boolean;
  slimed: boolean;
  /** A ghost is inside them. */
  possessed: boolean;
  /** How hot their beam is, from 0 to 1: it glows red. */
  heat: number;
  /** Their beam has overheated: helmet hopping, and smoking. */
  hot: boolean;
  /** Wearing a raincoat that still works. */
  coat: boolean;
  time: number;
}

export interface KidModel { group: THREE.Group; pose(p: KidPose): void }

/** Hair for each seat, so nobody in the crew looks the same: its color, and what it's like. */
const HAIR = [
  { color: 0x5a3420, style: 'spikes' }, { color: 0xd98032, style: 'bunches' },
  { color: 0x241c22, style: 'curls' }, { color: 0xe8c65a, style: 'bob' },
] as const;
const SKIN = [0xf0c19a, 0x9c6544, 0xd29a70, 0x7a4a30];
const TIN = 0xc3ccd6;
const TAPE = 0xb7bcc4;

/**
 * A kid in a T-shirt of their player's color, shorts and big sneakers. The gear is homemade: a
 * colander for a helmet, a cereal box and duct tape on their back, and a beam made from a
 * flashlight poked through another colander.
 */
export function createKid(color: string, seat: number): KidModel {
  const group = new THREE.Group();
  const body = pivot(group, 0, 0, 0);
  body.scale.setScalar(0.92);
  shadow(group, 0.5);
  const shirt = paint(color);
  const skin = paint(SKIN[seat % SKIN.length]!);
  const shorts = paint([0x3d4a6b, 0x6b5a3d, 0x4c3d6b, 0x3d6b56][seat % 4]!);
  const shoe = paint(0xf4f1ea);
  const sole = paint(color);
  const dark = paint(0x1c1a24);
  const tin = paint(TIN);
  const tape = paint(TAPE);
  const { color: hairColor, style } = HAIR[seat % HAIR.length]!;
  const hair = paint(hairColor);

  part(body, ball, shirt, [0, 0.92, 0], [0.29, 0.35, 0.22]);
  part(body, ball, shorts, [0, 0.66, 0], [0.27, 0.17, 0.22]);
  // A pale stripe, so the shirt isn't a plain egg.
  part(body, rod, paint(0xfff6df), [0, 0.95, 0], [0.292, 0.07, 0.222]);

  const head = pivot(body, 0, 1.5, 0);
  part(head, ball, skin, [0, 0, 0], [0.34, 0.34, 0.32]);
  for (const side of [-1, 1]) {
    part(head, ball, paint(0xffffff), [side * 0.13, 0.02, 0.27], [0.075, 0.09, 0.05]);
    part(head, ball, dark, [side * 0.125, 0.015, 0.31], [0.04, 0.052, 0.03]);
    part(head, ball, skin, [side * 0.34, -0.02, 0], [0.06, 0.08, 0.05]);
  }
  part(head, ball, paint(0xd9705f), [0, -0.14, 0.285], [0.075, 0.03, 0.03]);
  part(head, ball, skin, [0, -0.05, 0.33], [0.04, 0.035, 0.035]);
  // Hair under the colander.
  part(head, ball, hair, [0, 0.07, -0.05], [0.355, 0.32, 0.32]);
  if (style === 'spikes') for (const x of [-0.2, -0.07, 0.07, 0.2]) part(head, spike, hair, [x, 0.17, 0.27], [0.07, 0.16, 0.05], [2.2, 0, 0]);
  if (style === 'bunches') for (const side of [-1, 1]) part(head, ball, hair, [side * 0.42, -0.02, -0.08], [0.13, 0.19, 0.13]);
  if (style === 'curls') for (let i = 0; i < 7; i++) part(head, ball, hair, [Math.sin(i * 0.75 - 2.25) * -0.33, -0.05, Math.cos(i * 0.75 - 2.25) * -0.3 - 0.04], [0.12, 0.13, 0.12]);
  if (style === 'bob') for (const side of [-1, 1]) part(head, ball, hair, [side * 0.27, -0.12, -0.06], [0.1, 0.24, 0.2]);

  // The colander helmet, with holes, two handles and a strip of tape.
  const helmet = pivot(head, 0, 0.12, -0.02);
  helmet.rotation.x = -0.12;
  part(helmet, dome, tin, [0, 0, 0], [0.39, 0.33, 0.38]);
  part(helmet, rod, tin, [0, 0, 0], [0.42, 0.03, 0.41]);
  for (const side of [-1, 1]) part(helmet, cube, dark, [side * 0.45, 0, 0], [0.07, 0.03, 0.16]);
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * Math.PI * 2 + row * 0.35;
      const up = 0.42 + row * 0.42;
      part(helmet, ball, dark, [Math.sin(angle) * Math.cos(up) * 0.392, Math.sin(up) * 0.332, Math.cos(angle) * Math.cos(up) * 0.382], [0.03, 0.03, 0.03]);
    }
  }

  // A cereal box on their back, taped on, with a wire up to the flashlight.
  const pack = pivot(body, 0, 0.98, -0.28);
  part(pack, cube, paint([0xf2b632, 0x57b0e0, 0xe86f5c, 0x8ccf62][seat % 4]!), [0, 0, 0], [0.36, 0.5, 0.17]);
  part(pack, cube, paint(0xfff6df), [0, 0.06, -0.09], [0.24, 0.2, 0.01]);
  part(pack, cube, tape, [0, -0.13, 0], [0.38, 0.06, 0.19]);
  part(pack, rod, tin, [0.1, 0.32, 0], [0.015, 0.22, 0.015]);
  const bulb = new THREE.MeshBasicMaterial({ color });
  part(pack, ball, bulb, [0.1, 0.45, 0], [0.045, 0.045, 0.045]);

  const legs = [-1, 1].map((side) => {
    const leg = pivot(body, side * 0.13, 0.62, 0);
    part(leg, rod, shorts, [0, -0.1, 0], [0.115, 0.22, 0.115]);
    part(leg, rod, skin, [0, -0.32, 0], [0.075, 0.3, 0.075]);
    part(leg, ball, shoe, [0, -0.52, 0.06], [0.115, 0.09, 0.2]);
    part(leg, cube, sole, [0, -0.59, 0.06], [0.19, 0.035, 0.34]);
    return leg;
  });
  const arms = [-1, 1].map((side) => {
    const arm = pivot(body, side * 0.3, 1.14, 0);
    part(arm, ball, shirt, [0, -0.04, 0], [0.12, 0.14, 0.12]);
    part(arm, rod, skin, [0, -0.25, 0], [0.065, 0.3, 0.065]);
    part(arm, ball, skin, [0, -0.43, 0], [0.085, 0.09, 0.085]);
    return arm;
  });
  // The beam, in the right hand (the player's own right, so -x when facing +z).
  const gun = pivot(arms[0]!, 0, -0.46, 0.05);
  gun.rotation.x = Math.PI / 2;
  part(gun, rod, dark, [0, 0, 0.06], [0.055, 0.34, 0.055], [Math.PI / 2, 0, 0]);
  part(gun, rod, tape, [0, 0, 0.14], [0.065, 0.07, 0.065], [Math.PI / 2, 0, 0]);
  const funnel = new THREE.MeshLambertMaterial({ color: TIN });
  part(gun, dome, funnel, [0, 0, 0.3], [0.17, 0.13, 0.17], [-Math.PI / 2, 0, 0]);
  const lens = part(gun, ball, new THREE.MeshBasicMaterial({ color: 0xfff4c2 }), [0, 0, 0.29], [0.1, 0.1, 0.05]);
  // The hair dryer, tucked in at the hip.
  const dryer = pivot(body, 0.3, 0.68, 0.02);
  part(dryer, rod, paint(0xff7fb0), [0, 0.04, 0.05], [0.07, 0.2, 0.07], [Math.PI / 2, 0, 0]);
  part(dryer, rod, paint(0xff7fb0), [0, -0.05, -0.02], [0.035, 0.16, 0.035]);

  // The raincoat: a see-through yellow poncho, so their shirt still shows who they are.
  const coat = pivot(body, 0, 0, 0);
  const plastic = new THREE.MeshLambertMaterial({ color: 0xffdf3a, emissive: 0x4a3a00, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
  part(coat, new THREE.CylinderGeometry(0.2, 0.5, 0.78, 14, 1, true), plastic, [0, 0.88, 0], [1, 1, 0.95]);
  part(coat, new THREE.TorusGeometry(0.21, 0.04, 6, 14).rotateX(Math.PI / 2), plastic, [0, 1.27, 0], [1, 1, 1]);
  part(coat, new THREE.TorusGeometry(0.5, 0.025, 6, 18).rotateX(Math.PI / 2), paint(0xffc928), [0, 0.5, 0], [1, 1, 0.95]);

  // Goo, for when they've been slimed: blobs all over and a puddle.
  const goo = pivot(body, 0, 0, 0);
  const slime = new THREE.MeshLambertMaterial({ color: 0xb6f03a, emissive: 0x3f6a00, transparent: true, opacity: 0.85 });
  const drips = [
    [0, 1.92, 0, 0.3, 0.12], [0.2, 1.74, 0.2, 0.13, 0.2], [-0.24, 1.68, 0.14, 0.12, 0.24], [0.02, 1.6, 0.3, 0.09, 0.14],
    [0.26, 1.15, 0.08, 0.16, 0.2], [-0.27, 1.1, 0.06, 0.15, 0.24], [0.05, 0.98, 0.2, 0.17, 0.2], [-0.08, 0.75, 0.2, 0.12, 0.18],
  ].map(([x, y, z, w, h]) => part(goo, ball, slime, [x!, y!, z!], [w!, h!, w!]));
  part(goo, rod, slime, [0, 0.02, 0], [0.55, 0.03, 0.5]);
  // With a ghost inside: they glow violet, with its eyes over theirs, and wisps whirl round them.
  const haunt = pivot(body, 0, 0, 0);
  const spirit = new THREE.MeshBasicMaterial({ color: 0x9a4aff, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending });
  const shell = part(haunt, ball, spirit, [0, 1.12, 0], [0.62, 1.12, 0.58]);
  const wisp = new THREE.MeshBasicMaterial({ color: 0xc890ff, transparent: true, opacity: 0.85 });
  const whirl = pivot(haunt, 0, 1, 0);
  for (let i = 0; i < 12; i++) {
    const size = 0.13 - (i % 4) * 0.025;
    const angle = Math.floor(i / 4) * 2.1 - (i % 4) * 0.24;
    part(whirl, ball, wisp, [Math.sin(angle) * 0.72, Math.floor(i / 4) * 0.42 - 0.4 + (i % 4) * 0.05, Math.cos(angle) * 0.72], [size, size, size]);
  }
  for (const side of [-1, 1]) {
    part(head, ball, new THREE.MeshBasicMaterial({ color: 0xf4ff5a }), [side * 0.13, 0.03, 0.31], [0.1, 0.12, 0.05]).name = 'spook';
    part(head, ball, new THREE.MeshBasicMaterial({ color: 0x3a0a6a }), [side * 0.13, 0.03, 0.355], [0.035, 0.09, 0.02]).name = 'spook';
    part(haunt, spike, wisp, [side * 0.24, 2.14, 0], [0.08, 0.3, 0.08], [0, 0, side * -0.4]);
  }
  const spooks = head.children.filter((c) => c.name === 'spook');
  const smoke = pivot(body, 0, 2, 0);
  const puff = new THREE.MeshBasicMaterial({ color: 0x9a94a8, transparent: true, opacity: 0.5 });
  const puffs = [0, 1, 2].map(() => part(smoke, ball, puff, [0, 0, 0], [0.1, 0.1, 0.1]));

  return {
    group,
    pose({ stride, pace, beaming, carrying, slimed, possessed, heat, hot, coat: wearing, time }) {
      const swing = Math.sin(stride * 2.6) * pace;
      legs.forEach((leg, i) => { leg.rotation.x = (i ? 1 : -1) * swing * 0.9; });
      body.position.y = Math.abs(Math.cos(stride * 2.6)) * pace * 0.05;
      arms.forEach((arm, i) => {
        const side = i ? 1 : -1;
        if (carrying) arm.rotation.set(-1.25, 0, -side * 0.25);
        else if (beaming && i === 0) arm.rotation.set(-1.45 + Math.sin(time * 50) * 0.03, 0.12, 0);
        else if (beaming) arm.rotation.set(-1.2, 0, -0.75);
        else arm.rotation.set(-side * swing * 0.8 + (i === 0 ? -0.35 : 0), 0, side * (slimed ? 0.8 : 0.14));
      });
      gun.visible = !carrying;
      (lens.material as THREE.MeshBasicMaterial).color.set(beaming ? 0xffffff : hot ? 0x40384a : 0xfff4c2);
      // Warm from halfway, and pulsing red once it's nearly too hot.
      const glow = Math.max(0, heat * 2 - 1) * (heat > HEAT_WARNING ? 0.8 + Math.sin(time * 22) * 0.2 : 1);
      funnel.emissive.setRGB(glow, glow * 0.14, 0);
      coat.visible = wearing;
      haunt.visible = possessed;
      for (const eye of spooks) eye.visible = possessed;
      if (possessed) {
        whirl.rotation.y = time * 5;
        spirit.opacity = 0.3 + Math.sin(time * 7) * 0.1;
        shell.scale.x = 0.62 + Math.sin(time * 9) * 0.04;
        if (!carrying && !beaming) arms.forEach((arm, i) => { arm.rotation.set(-0.4 + Math.sin(time * 9 + i * 2) * 0.5, 0, (i ? 1 : -1) * (1.5 + Math.sin(time * 11 + i) * 0.4)); });
      }
      head.rotation.z = possessed ? Math.sin(time * 8) * 0.28 : slimed ? Math.sin(time * 5) * 0.12 : 0;
      helmet.position.y = hot ? 0.2 + Math.sin(time * 30) * 0.02 : 0.12;
      goo.visible = slimed;
      if (slimed) drips.forEach((drip, i) => { drip.position.y += Math.sin(time * 3 + i) * 0.0009; });
      smoke.visible = hot;
      if (hot) {
        puffs.forEach((p, i) => {
          const t = (time * 0.8 + i / 3) % 1;
          p.position.set(Math.sin(i * 2 + t * 3) * 0.12, t * 0.7, 0);
          p.scale.setScalar(0.06 + t * 0.14);
        });
      }
    },
  };
}

// --- Ghosts ---

const GHOST_COLORS = [0x7fe9cb, 0xc7a3ff, 0xffb58c, 0x8fcfff, 0xff9ccc];

export interface GhostPose {
  mood: GhostMood;
  beams: number;
  tired: number;
  sleepy: boolean;
  /** How much food it's carrying. */
  food: number;
  time: number;
}
export interface GhostModel { group: THREE.Group; pose(p: GhostPose, camera: THREE.Camera): void }

/** What makes each kind stand out: its color, how big it is, and how wide and tall for its size. Basic ghosts come in all colors. */
const KINDS: Record<Exclude<GhostKind, 'boss'>, { color: number | null; size: number; wide: number; tall: number }> = {
  basic: { color: null, size: 1, wide: 1, tall: 1 },
  thrower: { color: 0xffa03a, size: 1.05, wide: 1.25, tall: 0.92 },
  pretender: { color: 0xe8d9a0, size: 0.95, wide: 0.95, tall: 1.05 },
  possessor: { color: 0x8a45e8, size: 1.05, wide: 0.72, tall: 1.22 },
  splitter: { color: 0xc8e84a, size: 1.95, wide: 1.1, tall: 0.95 },
  little: { color: 0xc8e84a, size: 0.62, wide: 1.05, tall: 0.95 },
};

type Mien = 'cheeky' | 'cross' | 'mean' | 'straining' | 'scared' | 'sleepy';
/** How each looks: how far its lids are down (0 to 1), how its brows sit and tilt (up in the middle is worried), and how big its pupils are. */
const MIENS: Record<Mien, { lid: number; brow: number; tilt: number; pupil: number }> = {
  cheeky: { lid: 0.18, brow: 0, tilt: 0.12, pupil: 1 },
  cross: { lid: 0.3, brow: -0.05, tilt: -0.6, pupil: 0.65 },
  mean: { lid: 0.36, brow: -0.06, tilt: -0.7, pupil: 0.6 },
  straining: { lid: 0.05, brow: 0.05, tilt: 0.55, pupil: 0.75 },
  scared: { lid: 0, brow: 0.09, tilt: 0.4, pupil: 0.55 },
  sleepy: { lid: 0.78, brow: 0.02, tilt: 0.25, pupil: 1 },
};

/**
 * A face that changes with its mood: eyes with lids that blink and pupils that look about, brows, rosy
 * cheeks, and a mouth for each: a cheeky smile with one tooth (and a tongue, now and then), a fanged
 * grin, gritted teeth, a round "oh!" and a snore. `eyes` are where each one goes, and how big it is.
 */
function createFace(body: THREE.Group, skin: THREE.Material, eyes: number[][], mouthY: number): (mien: Mien, look: number, time: number) => void {
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const black = new THREE.MeshBasicMaterial({ color: 0x1b1430 });
  const pink = new THREE.MeshBasicMaterial({ color: 0xff7f9c });
  const blush = new THREE.MeshBasicMaterial({ color: 0xff7f9c, transparent: true, opacity: 0.4, depthWrite: false });
  const lidded = skin.clone() as THREE.MeshLambertMaterial;
  lidded.opacity = 1;
  const sights = eyes.map(([x, y, size], i) => {
    const eye = pivot(body, x!, y!, 0.34);
    part(eye, ball, white, [0, 0, 0], [size!, size! * 1.15, 0.07]);
    const pupil = pivot(eye, 0, 0, 0.055);
    part(pupil, ball, black, [0, 0, 0], [size! * 0.48, size! * 0.55, 0.03]);
    part(pupil, ball, white, [size! * 0.16, size! * 0.22, 0.025], [size! * 0.14, size! * 0.14, 0.012]);
    // The lid comes down over the eye from above, like a blind.
    const lid = part(eye, dome, lidded, [0, 0, 0.004], [size! * 1.12, size! * 1.25, 0.1]);
    const brow = part(eye, cube, black, [0, size! * 1.45, 0.06], [size! * 1.7, 0.032, 0.03]);
    return { eye, pupil, lid, brow, size: size!, side: i ? 1 : -1 };
  });
  for (const side of [-1, 1]) part(body, ball, blush, [side * 0.29, mouthY + 0.1, 0.3], [0.075, 0.05, 0.05]);

  const mouth = pivot(body, 0.01, mouthY, 0.42);
  const smile = pivot(mouth, 0, 0, 0);
  part(smile, new THREE.TorusGeometry(0.13, 0.022, 6, 14, Math.PI * 0.8), black, [0, 0.08, 0], [1, 1, 1], [0, 0, Math.PI * 1.1]);
  part(smile, cube, white, [0.05, -0.02, 0.02], [0.055, 0.06, 0.02]);
  const tongue = part(smile, ball, pink, [-0.04, -0.09, 0.02], [0.05, 0.08, 0.025]);
  const grin = pivot(mouth, 0, 0, 0);
  part(grin, ball, black, [0, 0, 0], [0.2, 0.14, 0.035]);
  part(grin, ball, pink, [0, -0.08, 0.018], [0.1, 0.045, 0.025]);
  for (const side of [-1, 1]) part(grin, spike, white, [side * 0.09, 0.055, 0.035], [0.035, 0.1, 0.02], [Math.PI, 0, 0]);
  const teeth = pivot(mouth, 0, 0, 0);
  part(teeth, cube, black, [0, 0, 0], [0.3, 0.13, 0.05]);
  for (let i = 0; i < 4; i++) for (const y of [-0.026, 0.028]) part(teeth, cube, white, [(i - 1.5) * 0.068, y, 0.028], [0.058, 0.044, 0.02]);
  const oh = pivot(mouth, 0, 0, 0);
  part(oh, ball, black, [0, 0, 0], [0.075, 0.1, 0.035]);

  return (mien, look, time) => {
    const { lid, brow, tilt, pupil } = MIENS[mien];
    const blink = mien !== 'sleepy' && (time * 0.9) % 3.7 < 0.13;
    for (const one of sights) {
      const shut = blink ? 1 : lid;
      // A dome squashed flat is a lid that's up; let down, it covers the eye from the top.
      one.lid.position.y = one.size * (1.15 - shut * 1.35);
      one.lid.scale.y = one.size * Math.max(0.02, shut * 1.5);
      one.lid.visible = shut > 0.02;
      one.brow.position.y = one.size * 1.35 + brow + 0.03;
      one.brow.rotation.z = -one.side * tilt;
      one.pupil.scale.setScalar(pupil);
      one.pupil.position.x = Math.max(-1, Math.min(1, look)) * one.size * 0.42;
      one.pupil.position.y = mien === 'scared' ? one.size * 0.15 : 0;
      one.eye.scale.setScalar(mien === 'scared' ? 1.2 : 1);
    }
    smile.visible = mien === 'cheeky';
    tongue.visible = (time * 0.8) % 7 < 1.4;
    tongue.rotation.z = Math.sin(time * 16) * 0.3;
    grin.visible = mien === 'cross' || mien === 'mean';
    grin.scale.setScalar(mien === 'mean' ? 1.25 + Math.sin(time * 20) * 0.05 : 0.95);
    teeth.visible = mien === 'straining';
    teeth.scale.x = 1 + Math.sin(time * 30) * 0.05;
    oh.visible = mien === 'scared' || mien === 'sleepy';
    oh.scale.setScalar(mien === 'scared' ? 1.25 : 0.55 + Math.sin(time * 2.4) * 0.2);
  };
}

/**
 * The basic ghost: a bright, see-through blob shaped like a drip, with a curl on top, odd eyes, one
 * tooth and a ragged fringe that sways underneath. The others are drips too, with extras: a saucepan
 * hat and an armful of food, a lampshade, horns and a long tail, or three little faces inside a big belly.
 */
export function createGhost(id: number, kind: Exclude<GhostKind, 'boss'> = 'basic'): GhostModel {
  const group = new THREE.Group();
  const { color: own, size, wide, tall } = KINDS[kind];
  const color = new THREE.Color(own ?? GHOST_COLORS[id % GHOST_COLORS.length]!);
  const calm = color.clone().multiplyScalar(0.38);
  const angry = new THREE.Color(0xc22a1e);
  const skin = new THREE.MeshLambertMaterial({ color, emissive: calm.clone(), transparent: true, opacity: 0.86 });
  const deep = new THREE.MeshLambertMaterial({ color: color.clone().multiplyScalar(0.7), emissive: calm.clone(), transparent: true, opacity: 0.8 });
  const black = new THREE.MeshBasicMaterial({ color: 0x1b1430 });
  shadow(group, 0.45 * size);

  /** How high its middle floats: a big one mustn't drag along the floor. */
  const height = Math.max(1.1, 0.42 + size * 0.83);
  const body = pivot(group, 0, height, 0);
  // Narrow at the top, plump at the middle: a drip, the right way up.
  const outline = [[0, 0.72], [0.12, 0.66], [0.24, 0.52], [0.36, 0.3], [0.45, 0.04], [0.47, -0.2], [0.42, -0.4]]
    .map(([r, y]) => new THREE.Vector2(r, y)).reverse();
  part(body, new THREE.LatheGeometry(outline, 18), skin, [0, 0, 0], [1, 1, 0.92]);
  const curl = pivot(body, 0, 0.7, 0);
  curl.visible = kind !== 'pretender' && kind !== 'thrower';
  part(curl, new THREE.TorusGeometry(0.13, 0.05, 8, 14, Math.PI * 1.35), skin, [0.1, 0.06, 0], [1, 1, 1], [0, 0, 1.9]);
  const fringe = Array.from({ length: 8 }, (_, i) => {
    const angle = (i / 8) * Math.PI * 2;
    const strand = pivot(body, Math.sin(angle) * 0.32, -0.36, Math.cos(angle) * 0.3);
    part(strand, spike, i % 2 ? skin : deep, [0, -0.2, 0], [0.15, i % 2 ? 0.5 : 0.36, 0.13], [Math.PI, 0, 0]);
    return strand;
  });
  if (kind === 'thrower') {
    // A saucepan for a hat.
    const pan = pivot(body, 0, 0.5, 0);
    pan.rotation.z = 0.16;
    const steel = new THREE.MeshLambertMaterial({ color: 0xaab4c0, emissive: 0x20242a, side: THREE.DoubleSide });
    part(pan, new THREE.CylinderGeometry(0.3, 0.33, 0.28, 16, 1), steel, [0, 0.12, 0], [1, 1, 1]);
    part(pan, cube, black, [0.55, 0.12, 0], [0.5, 0.07, 0.09]);
  } else if (kind === 'pretender') {
    // It never quite gets the lampshade off.
    part(body, new THREE.CylinderGeometry(0.2, 0.42, 0.42, 16, 1, true), new THREE.MeshLambertMaterial({ color: 0xffb0d0, emissive: 0x6a3a50, side: THREE.DoubleSide }), [0.03, 0.62, 0], [1, 1, 1], [0, 0, -0.18]);
  } else if (kind === 'possessor') {
    for (const side of [-1, 1]) part(body, spike, deep, [side * 0.22, 0.68, 0], [0.08, 0.34, 0.08], [0, 0, side * -0.45]);
    for (let i = 0; i < 5; i++) part(body, ball, skin, [Math.sin(i * 0.9) * 0.12, -0.6 - i * 0.13, -0.1 - i * 0.1], [0.2 - i * 0.034, 0.14, 0.2 - i * 0.034]);
  } else if (kind === 'splitter') {
    // The three little ones, squashed up inside.
    const inner = new THREE.MeshBasicMaterial({ color: 0xf4ffb0, transparent: true, opacity: 0.55, depthWrite: false });
    for (const [x, y] of [[-0.22, -0.2], [0.22, -0.18], [0, -0.32]] as const) {
      part(body, ball, inner, [x, y, 0.3], [0.12, 0.14, 0.09]);
      for (const side of [-1, 1]) part(body, ball, black, [x + side * 0.045, y + 0.03, 0.39], [0.02, 0.028, 0.015]);
    }
  }
  /** An armful of pies and plates, whirling round it. */
  const larder = pivot(body, 0, 0, 0);
  const armful = kind === 'thrower' ? Array.from({ length: ARMFUL }, (_, i) => {
    const item = i % 2 ? plate() : pie();
    item.position.set(Math.sin((i / ARMFUL) * 6.283) * 0.85, 0, Math.cos((i / ARMFUL) * 6.283) * 0.85);
    larder.add(item);
    return item;
  }) : [];
  const face = createFace(body, skin, kind === 'possessor' ? [[-0.15, 0.2, 0.13], [0.15, 0.2, 0.13]] : [[-0.16, 0.16, 0.13], [0.17, 0.2, 0.1]], kind === 'splitter' ? 0 : -0.1);
  const arms = [-1, 1].map((side) => {
    const arm = pivot(body, side * 0.42, 0, 0.05);
    part(arm, ball, skin, [side * 0.1, -0.04, 0.05], [0.16, 0.08, 0.08], [0, 0, side * -0.4]);
    return arm;
  });

  const alarm = createLabel('!', '#ff5a4a', 0.09);
  alarm.position.y = height + 0.35 + size;
  const zzz = createLabel('💤', '#ffffff', 0.05);
  zzz.position.set(0.5, height + 0.9 * size, 0);
  // How tired it is: a bar that fills up, over its head.
  const bar = pivot(group, 0, height + 0.2 + 0.9 * size, 0);
  const flat = new THREE.PlaneGeometry(1, 1);
  const overlay = (c: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, fog: false });
  const back = part(bar, flat, overlay(0x04182a), [0, 0, 0], [1.08, 0.2, 1]);
  const fill = part(bar, flat, overlay(0xffd23d), [0, 0, 0.01], [1, 0.12, 1]);
  back.renderOrder = 5;
  fill.renderOrder = 6;
  group.add(alarm, zzz);

  return {
    group,
    pose({ mood, beams, tired, sleepy, food, time }, camera) {
      const held = beams > 0;
      const t = time + id * 1.7;
      const cross = mood === 'warn' || mood === 'aim';
      const pulse = cross ? 1.18 + Math.sin(time * 22) * 0.1 : 1;
      const stretch = mood === 'swoop' ? 1.35 : 1;
      // Nearly ready to burst, a splitter swells and wobbles.
      const swell = kind === 'splitter' && held ? 1 + tired * (0.14 + Math.sin(time * 30) * 0.06) : 1;
      body.scale.set(pulse * wide * swell, (pulse * tall) / Math.sqrt(stretch), pulse * stretch * swell).multiplyScalar(size);
      body.position.y = height + Math.sin(t * 2.2) * 0.12 + (cross ? 0.25 : 0) + (mood === 'load' ? Math.abs(Math.sin(time * 13)) * 0.15 : 0);
      larder.rotation.y = time * 2.4;
      armful.forEach((item, i) => { item.visible = i < food; });
      // Held, it strains and shakes; worn out, it droops.
      const shake = held && !sleepy ? 0.05 : 0;
      body.position.x = Math.sin(time * 47) * shake;
      body.rotation.set(mood === 'swoop' ? 0.9 : mood === 'flee' ? 0.35 : held && !sleepy ? -0.25 : 0, 0, held && !sleepy ? Math.sin(time * 14) * 0.22 : sleepy ? 0.25 : Math.sin(t * 1.3) * 0.08);
      curl.rotation.z = Math.sin(t * 3) * 0.25;
      fringe.forEach((strand, i) => { strand.rotation.set(Math.sin(t * 4 + i) * 0.28, 0, Math.cos(t * 3.4 + i * 1.3) * 0.28); });
      arms.forEach((arm, i) => {
        const side = i ? 1 : -1;
        arm.rotation.z = side * (cross || mood === 'swoop' ? 1.1 : mood === 'load' ? Math.sin(time * 20 + i * 2) : held && !sleepy ? Math.sin(time * 26) * 0.8 : Math.sin(t * 2) * 0.25);
      });
      // Loose, it looks at you. Held, its eyes dart about for a way out.
      const look = held ? Math.sin(time * 9) : Math.sin(Math.atan2(camera.position.x - group.position.x, camera.position.z - group.position.z) - group.rotation.y);
      face(sleepy ? 'sleepy' : cross ? 'cross' : mood === 'swoop' ? 'mean' : held ? 'straining' : mood === 'flee' ? 'scared' : 'cheeky', look, t);
      skin.emissive.copy(calm).lerp(angry, cross || mood === 'swoop' ? 0.8 : 0);
      skin.opacity = sleepy ? 0.7 : 0.86;
      alarm.visible = cross && Math.sin(time * 14) > -0.4;
      zzz.visible = sleepy;
      bar.visible = held || tired > 0.02;
      if (bar.visible) {
        const share = Math.max(0.001, tired);
        fill.scale.x = share;
        fill.position.x = (share - 1) / 2;
        (fill.material as THREE.MeshBasicMaterial).color.set(sleepy ? 0x7dff6a : kind === 'splitter' ? 0xff8a3a : 0xffd23d);
        // Face the camera whichever way the ghost has turned.
        group.getWorldQuaternion(turned).invert();
        bar.quaternion.copy(turned).multiply(camera.quaternion);
      }
    },
  };
}
const turned = new THREE.Quaternion();

// --- Flying food ---

/** A cream pie in a tin, tipped toward whoever it's headed for. */
function pie(): THREE.Group {
  const group = new THREE.Group();
  part(group, rod, paint(TIN), [0, 0, 0], [0.24, 0.08, 0.24]);
  part(group, dome, new THREE.MeshLambertMaterial({ color: 0xfff6e0, emissive: 0x3a362c }), [0, 0.04, 0], [0.22, 0.14, 0.22]);
  part(group, ball, paint(0xe0483e), [0, 0.19, 0], [0.05, 0.05, 0.05]);
  return group;
}
function plate(): THREE.Group {
  const group = new THREE.Group();
  part(group, new THREE.CylinderGeometry(0.27, 0.16, 0.05, 18), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x33363a }), [0, 0, 0], [1, 1, 1]);
  part(group, rod, paint(0x5a9fd8), [0, 0.024, 0], [0.2, 0.012, 0.2]);
  return group;
}

export interface FoodModel {
  group: THREE.Group;
  /** `down` is how many seconds ago it landed, or null while it's flying. Returns whether there's anything left to see. */
  show(down: number | null, time: number): boolean;
}
/** How long the mess stays. */
const MESS_SECONDS = 2.6;

/** A wobbling blob of the boss's slime. */
function goo(): THREE.Group {
  const group = new THREE.Group();
  const slime = new THREE.MeshLambertMaterial({ color: 0xb6f03a, emissive: 0x4f7a00, transparent: true, opacity: 0.92 });
  part(group, ball, slime, [0, 0, 0], [0.34, 0.34, 0.34]);
  for (const [x, z, size] of [[0.2, -0.3, 0.17], [-0.14, -0.42, 0.13], [0.02, -0.6, 0.1]] as const) part(group, ball, slime, [x, 0, z], [size, size, size]);
  return group;
}

/** A pie, a plate or a blob of slime in the air, and the splat or the bits it leaves. */
export function createFood(kind: 'pie' | 'plate' | 'goo'): FoodModel {
  const group = new THREE.Group();
  const drop = shadow(group, kind === 'goo' ? 0.4 : 0.24);
  const whole = kind === 'pie' ? pie() : kind === 'goo' ? goo() : plate();
  const wet = kind !== 'plate';
  whole.position.y = 1.2;
  group.add(whole);
  const mess = new THREE.MeshLambertMaterial({ color: kind === 'pie' ? 0xfff2d0 : kind === 'goo' ? 0xb6f03a : 0xf4f8ff, emissive: kind === 'goo' ? 0x3f6a00 : 0x3a362c, transparent: true });
  const bits = Array.from({ length: 10 }, (_, i) => {
    const angle = i * 2.4;
    const size = 0.06 + ((i * 7) % 5) * 0.018;
    const mesh = wet
      ? part(group, ball, mess, [0, 0, 0], [size * 2, size * 0.7, size * 2])
      : part(group, spike, mess, [0, 0, 0], [size, size * 1.6, size * 0.4]);
    return { mesh, angle, out: 0.6 + ((i * 5) % 7) * 0.3, up: 0.6 + ((i * 3) % 5) * 0.5 };
  });
  return {
    group,
    show(down, time) {
      whole.visible = drop.visible = down === null;
      if (kind === 'goo') whole.scale.set(1 + Math.sin(time * 17) * 0.12, 1 - Math.sin(time * 17) * 0.12, 1.1);
      else if (kind === 'pie') whole.rotation.set(1.1, time * 3, 0);
      else whole.rotation.set(0.35, time * 14, 0.2);
      const t = down ?? 0;
      mess.opacity = Math.min(1, Math.max(0, (MESS_SECONDS - t) * 1.6));
      for (const { mesh, angle, out, up } of bits) {
        mesh.visible = down !== null;
        const lands = (up + Math.sqrt(up * up + 2 * 9.8 * 1.15)) / 9.8;
        const s = Math.min(t, lands);
        mesh.position.set(Math.sin(angle) * out * s, Math.max(0.03, 1.15 + up * s - 4.9 * s * s), Math.cos(angle) * out * s);
        if (kind === 'plate') mesh.rotation.set(1.4 + s * 9, angle, s * 5);
      }
      return t < MESS_SECONDS;
    },
  };
}

// --- Lunchbox traps ---

export interface TrapModel {
  group: THREE.Group;
  /** `ghosts` is how many are inside, and `room` how many fit. */
  /** `reach` is how much wider than usual the ring round an open one is: the boss doesn't have to be so close. */
  pose(p: { state: 'closed' | 'open' | 'full'; ghosts: number; room: number; raided: boolean; carried: boolean; reach: number; time: number }): void;
}

/** A tin lunchbox with a sticker. Open, light shines up out of it; full, it rattles and glows. */
export function createTrap(id: number): TrapModel {
  const group = new THREE.Group();
  const tin = paint([0xe0483e, 0x3f86e0][id % 2]!);
  const edge = paint(0xf4e9c8);
  const steel = paint(TIN);
  const drop = shadow(group, 0.6);
  const box = pivot(group, 0, 0, 0);
  box.scale.setScalar(1.15);
  part(box, cube, tin, [0, 0.17, 0], [0.8, 0.3, 0.52]);
  part(box, cube, edge, [0, 0.31, 0], [0.83, 0.05, 0.55]);
  part(box, ball, edge, [0.16, 0.17, 0.255], [0.1, 0.1, 0.02]);
  part(box, spike, paint(0xffd23d), [-0.18, 0.17, 0.265], [0.09, 0.16, 0.02]);
  part(box, cube, steel, [0, 0.28, 0.275], [0.14, 0.12, 0.03]);
  const inside = part(box, cube, new THREE.MeshBasicMaterial({ color: 0xfff3a8 }), [0, 0.325, 0], [0.7, 0.02, 0.42]);
  const lid = pivot(box, 0, 0.34, -0.26);
  part(lid, cube, tin, [0, 0.07, 0.26], [0.8, 0.13, 0.52]);
  part(lid, cube, edge, [0, 0.14, 0.26], [0.5, 0.012, 0.3]);
  for (const side of [-1, 1]) part(lid, rod, steel, [side * 0.14, 0.18, 0.26], [0.02, 0.1, 0.02]);
  part(lid, rod, steel, [0, 0.23, 0.26], [0.024, 0.3, 0.024], [0, 0, Math.PI / 2]);
  const glowing = (color: number, opacity: number) => new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  });
  // The light shining up out of an open one, and a ring on the floor as wide as it catches.
  const shaft = part(group, new THREE.CylinderGeometry(0.95, 0.36, 2.3, 20, 1, true), glowing(0xfff3a8, 0.24), [0, 1.5, 0], [1, 1, 1]);
  const ring = part(group, new THREE.RingGeometry(1.08, 1.2, 36).rotateX(-Math.PI / 2), glowing(0xfff3a8, 0.7), [0, 0.05, 0], [1, 1, 1]);
  const glow = part(group, ball, glowing(0xb98cff, 0.28), [0, 0.3, 0], [0.75, 0.5, 0.6]);
  // A second lunchbox strapped underneath, for one that holds two.
  const extra = pivot(group, 0, 0, 0);
  extra.scale.setScalar(1.15);
  part(extra, cube, tin, [0, 0.13, 0], [0.84, 0.26, 0.56]);
  part(extra, cube, paint(0xffd23d), [0, 0.26, 0], [0.9, 0.05, 0.61]);
  for (const side of [-1, 1]) part(extra, cube, steel, [side * 0.26, 0.14, 0], [0.09, 0.27, 0.6]);
  let hinge = 0;
  return {
    group,
    pose({ state, ghosts, room, raided, carried, reach, time }) {
      ring.scale.setScalar(reach);
      hinge += ((state === 'open' ? 1 : 0) - hinge) * 0.35;
      lid.rotation.x = -hinge * 1.9;
      inside.visible = hinge > 0.05;
      shaft.visible = ring.visible = state === 'open';
      (shaft.material as THREE.MeshBasicMaterial).opacity = 0.2 + Math.sin(time * 5) * 0.05;
      drop.visible = !carried;
      glow.visible = ghosts > 0;
      extra.visible = room > 1;
      (glow.material as THREE.MeshBasicMaterial).color.set(raided ? 0xff5a4a : 0xb98cff);
      (glow.material as THREE.MeshBasicMaterial).opacity = 0.26 + Math.sin(time * (raided ? 20 : 4)) * 0.12;
      const rattle = ghosts > 0 ? (raided ? 0.13 : Math.sin(time * 2.1) > 0.6 ? 0.06 : 0) : 0;
      box.rotation.z = Math.sin(time * 38) * rattle;
      box.position.y = (room > 1 ? 0.33 : 0) + Math.abs(Math.sin(time * 19)) * rattle * 0.7;
    },
  };
}

// --- Things that break ---

/** The china's colors, so no two vases near each other match. */
const CHINA = [0x4f9fd8, 0xe06a7e, 0x6cc08a, 0xb583e0, 0xf0a04a];
/** A round glow that fades to nothing at its edge. */
function softGlow(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d')!;
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, '#ffd890');
  fade.addColorStop(0.4, '#5a4420');
  fade.addColorStop(1, '#000');
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
/** How long the chandelier takes to drop, in seconds. */
const DROP_SECONDS = 0.35;

export interface FragileModel {
  group: THREE.Group;
  /** `age` is how many seconds ago it broke, or null while it's in one piece. */
  show(age: number | null, time: number): void;
}

/**
 * A vase, a lamp, a stack of plates or the chandelier, with its bottom at height `y` (the chandelier
 * hangs from there). Broken, it bursts into bits that stay on the floor.
 */
export function createFragile(kind: Fragile, id: number, y: number): FragileModel {
  const group = new THREE.Group();
  const whole = pivot(group, 0, y, 0);
  const china = new THREE.MeshLambertMaterial({ color: CHINA[id % CHINA.length]!, emissive: 0x181420, side: THREE.DoubleSide });
  const cream = new THREE.MeshLambertMaterial({ color: 0xfff6df, emissive: 0x2a2620 });
  const gold = new THREE.MeshLambertMaterial({ color: 0xf0c040, emissive: 0x4a3608 });
  const lit = new THREE.MeshBasicMaterial({ color: 0xffe9b0 });
  const halo = (size: number, at: Vec) => {
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softGlow(), depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
    glow.position.set(...at);
    glow.scale.setScalar(size);
    whole.add(glow);
  };
  const turnings = (points: [number, number][]) => new THREE.LatheGeometry(points.map(([r, h]) => new THREE.Vector2(r, h)), 16);
  let bits: THREE.Material[] = [china, cream];
  switch (kind) {
    case 'vase':
      part(whole, turnings([[0, 0], [0.13, 0], [0.24, 0.2], [0.25, 0.32], [0.12, 0.5], [0.1, 0.56], [0.17, 0.66]]), china, [0, 0, 0], [1, 1, 1]);
      part(whole, rod, cream, [0, 0.27, 0], [0.258, 0.07, 0.258]);
      for (const [x, z] of [[-0.06, 0.03], [0.07, -0.02]] as const) {
        part(whole, rod, paint(0x4f9a50), [x * 1.4, 0.76, z], [0.015, 0.3, 0.015], [0, 0, x * -3]);
        part(whole, ball, paint(x < 0 ? 0xffd23d : 0xff8fb0), [x * 2, 0.94, z], [0.09, 0.08, 0.09]);
      }
      break;
    case 'lamp':
      part(whole, turnings([[0, 0], [0.14, 0], [0.15, 0.05], [0.06, 0.1], [0.13, 0.22], [0.05, 0.36], [0, 0.38]]), china, [0, 0, 0], [1, 1, 1]);
      part(whole, new THREE.CylinderGeometry(0.13, 0.27, 0.3, 14, 1, true), lit, [0, 0.52, 0], [1, 1, 1]);
      halo(1.7, [0, 0.5, 0]);
      bits = [china, cream, gold];
      break;
    case 'plates':
      for (let i = 0; i < 6; i++) {
        part(whole, new THREE.CylinderGeometry(0.24, 0.15, 0.045, 16), i % 2 ? china : cream, [Math.sin(i * 2.3 + id) * 0.03, 0.03 + i * 0.05, Math.cos(i * 1.7) * 0.03], [1, 1, 1]);
      }
      break;
    case 'chandelier':
      part(whole, rod, gold, [0, -0.6, 0], [0.025, 1.2, 0.025]);
      part(whole, ball, gold, [0, -1.3, 0], [0.16, 0.24, 0.16]);
      for (const [size, h, many] of [[0.95, -1.5, 10], [0.5, -1.15, 6]] as const) {
        part(whole, new THREE.TorusGeometry(size, 0.035, 6, 28).rotateX(Math.PI / 2), gold, [0, h, 0], [1, 1, 1]);
        for (let i = 0; i < many; i++) {
          const angle = (i / many) * Math.PI * 2;
          const [x, z] = [Math.sin(angle) * size, Math.cos(angle) * size];
          part(whole, rod, lit, [x, h + 0.13, z], [0.035, 0.2, 0.035]);
          part(whole, spike, cream, [x, h - 0.14, z], [0.045, 0.18, 0.045], [Math.PI, 0, 0]);
        }
      }
      for (let i = 0; i < 4; i++) part(whole, rod, gold, [Math.sin(i * 1.571) * 0.42, -1.4, Math.cos(i * 1.571) * 0.42], [0.015, 0.92, 0.015], [Math.cos(i * 1.571) * 1.35, 0, -Math.sin(i * 1.571) * 1.35]);
      halo(4, [0, -1.4, 0]);
      bits = [gold, lit, cream];
      break;
  }
  const big = kind === 'chandelier';
  const from = big ? 0.3 : y + 0.3;
  const shards = Array.from({ length: big ? 26 : 11 }, (_, i) => {
    const angle = i * 2.4 + id;
    const size = 0.05 + ((i * 7) % 5) * 0.016;
    return {
      mesh: part(group, i % 3 ? spike : cube, bits[i % bits.length]!, [0, 0, 0], [size, size * 1.5, size * 0.5]),
      // How fast it flies out and up.
      out: (big ? 1.9 : 1) + ((i * 5) % 7) * 0.24, up: 1 + ((i * 3) % 5) * 0.5, angle, spin: 5 + (i % 4) * 3,
    };
  });
  return {
    group,
    show(age, time) {
      const broken = age !== null;
      const fallen = big && broken;
      whole.visible = !broken || big;
      whole.position.y = fallen ? Math.max(1.62, y - (y - 1.62) * (age / DROP_SECONDS) ** 2) : y;
      // The chandelier sways a little as it hangs, and ends up crooked on the floor.
      const down = fallen && age >= DROP_SECONDS;
      whole.rotation.set(down ? 0.12 : 0, 0, down ? 0.16 : big && !broken ? Math.sin(time * 0.9) * 0.02 : 0);
      const t = broken ? age - (big ? DROP_SECONDS : 0) : -1;
      for (const { mesh, out, up, angle, spin } of shards) {
        mesh.visible = t >= 0;
        if (t < 0) continue;
        // Up and out, then it lies where it lands.
        const lands = (up + Math.sqrt(up * up + 2 * 9.8 * from)) / 9.8;
        const s = Math.min(t, lands);
        mesh.position.set(Math.sin(angle) * out * s, Math.max(0.03, from + up * s - 4.9 * s * s), Math.cos(angle) * out * s);
        mesh.rotation.set(1.4 + s * spin, angle, s * spin * 0.6);
      }
    },
  };
}

// --- Beams ---

const BEAM_STEPS = 18;
const WHITE = new THREE.Color(0xffffff);

/** A beam's color as it heats up, from cold to about to overheat. The same colors as the bar under your feet. */
const HEAT_COLORS = [[0, new THREE.Color(0xffd23d)], [0.6, new THREE.Color(0xff8a3a)], [1, new THREE.Color(0xff2a1a)]] as const;
function heatColor(heat: number, into: THREE.Color): THREE.Color {
  const [cool, warm, hot] = HEAT_COLORS;
  return heat < warm[0] ? into.lerpColors(cool[1], warm[1], heat / warm[0]) : into.lerpColors(warm[1], hot[1], Math.min(1, (heat - warm[0]) / (1 - warm[0])));
}

/**
 * A beam: a wavering ribbon of light with a bright middle, always turned to face the camera. It goes
 * from yellow through orange to red as it heats up. The glow at its end is its player's color.
 */
export function createBeam(color: string): {
  mesh: THREE.Group;
  /** `locked` pulls it into a tight twist round the ghost. `heat` and `rattle` (how hard it shakes) go from 0 to 1. */
  show(from: THREE.Vector3, to: THREE.Vector3, camera: THREE.Camera, time: number, locked: boolean, heat: number, rattle: number): void;
} {
  const mesh = new THREE.Group();
  const tint = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.15);
  // The middle stays paler than the rest, but not white, so the color shows against a bright wall.
  const ribbons = [{ wide: 0.3, pale: 0, opacity: 0.5 }, { wide: 0.075, pale: 0.55, opacity: 0.95 }].map((r) => {
    const spots = new THREE.BufferAttribute(new Float32Array((BEAM_STEPS + 1) * 6), 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', spots);
    geometry.setIndex(Array.from({ length: BEAM_STEPS }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat());
    const light = new THREE.MeshBasicMaterial({
      transparent: true, opacity: r.opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    });
    const ribbon = new THREE.Mesh(geometry, light);
    ribbon.frustumCulled = false;
    mesh.add(ribbon);
    return { spots, light, wide: r.wide, pale: r.pale };
  });
  const end = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({
    color: tint, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  }));
  mesh.add(end);
  const along = new THREE.Vector3();
  const across = new THREE.Vector3();
  const spot = new THREE.Vector3();
  const toEye = new THREE.Vector3();
  return {
    mesh,
    show(from, to, camera, time, locked, heat, rattle) {
      along.subVectors(to, from);
      const flat = across.set(-along.z, 0, along.x).normalize().clone();
      for (const { spots, light, wide, pale } of ribbons) {
        heatColor(heat, light.color).lerp(WHITE, pale);
        for (let i = 0; i <= BEAM_STEPS; i++) {
          const t = i / BEAM_STEPS;
          const swell = Math.sin(t * Math.PI);
          spot.copy(from).addScaledVector(along, t);
          const wave = locked ? 0.2 : 0.07;
          spot.addScaledVector(flat, Math.sin(t * 13 - time * 16) * wave * swell);
          spot.y += Math.cos(t * 10 - time * 13) * wave * swell;
          // Far quicker and more jagged than the wave, and the same for both ribbons.
          spot.addScaledVector(flat, Math.sin(i * 2.6 + time * 83) * 0.13 * rattle * swell);
          spot.y += Math.sin(i * 3.7 + time * 97) * 0.13 * rattle * swell;
          toEye.subVectors(camera.position, spot);
          across.crossVectors(along, toEye).normalize().multiplyScalar(wide * (locked ? 0.55 + 0.25 * t : 0.4 + t * 0.9));
          spots.setXYZ(i * 2, spot.x + across.x, spot.y + across.y, spot.z + across.z);
          spots.setXYZ(i * 2 + 1, spot.x - across.x, spot.y - across.y, spot.z - across.z);
        }
        spots.needsUpdate = true;
      }
      end.position.copy(to);
      end.scale.setScalar((locked ? 0.62 : 0.34) + Math.sin(time * 24) * 0.05);
    },
  };
}

/** Sparks where beams cross: jagged streaks that get bigger and wilder as a blast comes. */
export function createSparks(): { group: THREE.Group; show(x: number, y: number, z: number, heat: number): void } {
  const group = new THREE.Group();
  const lit = new THREE.MeshBasicMaterial({ color: 0xfff2a0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const core = part(group, ball, lit, [0, 0, 0], [0.2, 0.2, 0.2]);
  const streaks = Array.from({ length: 11 }, () => part(group, cube, lit, [0, 0, 0], [0.04, 0.04, 0.6]));
  return {
    group,
    show(x, y, z, heat) {
      group.position.set(x, y, z);
      core.scale.setScalar(0.14 + heat * 0.35 + Math.random() * 0.08);
      for (const s of streaks) {
        s.rotation.set(Math.random() * 6.3, Math.random() * 6.3, 0);
        const long = (0.3 + Math.random() * 0.9) * (0.5 + heat * 1.3);
        s.scale.z = long;
        s.position.set(0, 0, long / 2).applyEuler(s.rotation);
      }
    },
  };
}

/** The blast: a flash that swells and fades. `age` is in seconds. */
export function createBlast(): { group: THREE.Group; show(age: number): void } {
  const group = new THREE.Group();
  const flash = new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const wave = new THREE.MeshBasicMaterial({ color: 0xff9a4a, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
  const burst = part(group, ball, flash, [0, 1.2, 0], [1, 1, 1]);
  const ring = part(group, new THREE.RingGeometry(0.75, 1, 40).rotateX(-Math.PI / 2), wave, [0, 0.15, 0], [1, 1, 1]);
  return {
    group,
    show(age) {
      const t = age / 0.55;
      group.visible = t < 1;
      if (!group.visible) return;
      burst.scale.setScalar(0.4 + t * 2.4);
      ring.scale.setScalar(0.5 + t * 6);
      flash.opacity = (1 - t) * 0.8;
      wave.opacity = (1 - t) * 0.7;
    },
  };
}

/** Words that float over something and stay the same size on screen. */
export function createLabel(text: string, color: string, size = 0.042): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d')!;
  const font = '800 44px "Nunito Variable", sans-serif';
  g.font = font;
  canvas.width = Math.ceil(g.measureText(text).width) + 36;
  canvas.height = 64;
  g.font = font;
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 12;
  g.strokeStyle = '#04182a';
  g.strokeText(text, 18, 34);
  g.fillStyle = color;
  g.fillText(text, 18, 34);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, fog: false }));
  label.scale.set((size * canvas.width) / canvas.height, size, 1);
  return label;
}
