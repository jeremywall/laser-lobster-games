import * as THREE from 'three';
import { dimmable } from './dark.ts';
import { awayFrom, blocks, bookcases, gates, HALF_X, HALF_Z } from './house.ts';
import type { Spot } from './house.ts';
import type { TreasureView } from './shared.ts';
import { BIG_WORTH, CARRY_MOST, VAULT_WORTH } from './tuning.ts';
import { Heap } from './world.ts';

/** The kids, their ghosts and the treasure, built from simple chunky shapes. People face +z. */

const ball = new THREE.SphereGeometry(1, 16, 12);
const drum = new THREE.CylinderGeometry(1, 1, 1, 18);
const cone = new THREE.ConeGeometry(1, 1, 12);
const star = new THREE.OctahedronGeometry(1, 0);
const disc = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);

type Vec = [number, number, number];

function part(parent: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material, at: Vec, size: Vec): THREE.Mesh {
  const mesh = new THREE.Mesh(shape, material);
  mesh.position.set(...at);
  mesh.scale.set(...size);
  parent.add(mesh);
  return mesh;
}

function pivot(parent: THREE.Object3D, ...at: Vec): THREE.Group {
  const group = new THREE.Group();
  group.position.set(...at);
  parent.add(group);
  return group;
}

const WHITE = new THREE.Color(0xffffff);
const paint = (color: THREE.ColorRepresentation, glow = 0) =>
  dimmable(new THREE.MeshLambertMaterial({ color, emissive: new THREE.Color(color).multiplyScalar(glow) }));
const shine = (color: THREE.ColorRepresentation, opacity: number) =>
  dimmable(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));

// --- Treasure ---

const COIN = 0xffc93d;
const GEM = 0x4dffd2;
const RUBY = 0xff3d6e;

/** A crown, as one shape, since everyone has three ready to put on their head. */
function crownShape(): THREE.BufferGeometry {
  const heap = new Heap();
  heap.add(drum, COIN, [0, -0.12, 0], [0.42, 0.2, 0.42]);
  heap.add(drum, 0x8a1f4a, [0, -0.01, 0], [0.34, 0.06, 0.34]);
  for (let i = 0; i < 6; i++) {
    const [x, z] = [Math.cos((i * Math.PI) / 3), Math.sin((i * Math.PI) / 3)];
    heap.add(cone, COIN, [x * 0.35, 0.16, z * 0.35], [0.13, 0.42, 0.13]);
    heap.add(ball, RUBY, [x * 0.35, 0.4, z * 0.35], [0.075, 0.075, 0.075]);
    heap.add(ball, RUBY, [x * 0.41, -0.12, z * 0.41], [0.07, 0.07, 0.07]);
  }
  return heap.shape();
}
const crown = crownShape();

/** One piece: a gold coin, a big glowing gem worth more, or a crown from the vault. */
function createPiece(worth: number): THREE.Group {
  const group = new THREE.Group();
  if (worth >= VAULT_WORTH) {
    group.add(new THREE.Mesh(crown, dimmable(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x8f6a22 }))));
  } else if (worth > 1) {
    part(group, star, paint(GEM, 0.5), [0, 0, 0], [0.4, 0.5, 0.4]);
    part(group, star, shine(GEM, 0.25), [0, 0, 0], [0.56, 0.68, 0.56]);
  } else {
    const coin = part(group, drum, paint(COIN, 0.45), [0, 0, 0], [0.27, 0.09, 0.27]);
    coin.rotation.x = Math.PI / 2;
    const middle = part(group, drum, paint(0xffe89a, 0.5), [0, 0, 0], [0.17, 0.11, 0.17]);
    middle.rotation.x = Math.PI / 2;
  }
  return group;
}

/** Every piece on the floor, bobbing and turning. Pieces that appear pop up. */
export function createTreasure(scene: THREE.Scene) {
  const shown = new Map<number, { group: THREE.Group; spin: THREE.Group; age: number }>();
  const glow = shine(0xffe9a0, 0.22);
  const bigGlow = shine(GEM, 0.3);
  const crownGlow = shine(RUBY, 0.3);
  return {
    show(pieces: readonly TreasureView[], dt: number, time: number) {
      const here = new Set(pieces.map(([id]) => id));
      for (const [id, { group }] of shown) {
        if (here.has(id)) continue;
        scene.remove(group);
        // The shapes are shared, so only the paint goes.
        group.traverse((node) => {
          const { material } = node as THREE.Mesh;
          if (material && ![glow, bigGlow, crownGlow].includes(material as THREE.MeshBasicMaterial)) (material as THREE.Material).dispose();
        });
        shown.delete(id);
      }
      for (const [id, x, z, worth] of pieces) {
        let piece = shown.get(id);
        if (!piece) {
          const group = new THREE.Group();
          const spin = createPiece(worth);
          // Room for a few side by side in the vault.
          if (worth >= VAULT_WORTH) spin.scale.setScalar(0.8);
          group.add(spin);
          const size = worth >= VAULT_WORTH ? 0.4 : worth > 1 ? 0.62 : 0.42;
          part(group, disc, worth >= VAULT_WORTH ? crownGlow : worth > 1 ? bigGlow : glow, [0, 0.06, 0], [size, 1, size]);
          scene.add(group);
          piece = { group, spin, age: 0 };
          shown.set(id, piece);
        }
        piece.age += dt;
        piece.group.position.set(x, 0, z);
        piece.group.scale.setScalar(Math.min(1, piece.age * 5));
        piece.spin.position.y = (worth > 1 ? 0.72 : 0.5) + Math.sin(time * 3 + id) * 0.07;
        piece.spin.rotation.y = time * 2 + id;
      }
    },
  };
}

// --- Kids ---

export interface Pose {
  /** How far they've walked, which swings their legs. */
  stride: number;
  /** 0 is standing still and 1 is walking. */
  pace: number;
  dashing: boolean;
  /** Lying knocked down. */
  down: boolean;
  /** Falling through a trapdoor: from 0, just stepped on it, to 1, out of sight. */
  fall: number;
  /** Ghosts and dashes can't touch them just now: they're in a bubble. */
  safe: boolean;
  /** What each piece they're carrying is worth. */
  carrying: readonly number[];
  /** Seconds, for things that wobble and spin. */
  time: number;
}

const SKINS = [0xf2c8a0, 0x8a5a3c, 0xe0a878, 0x5f3d2a, 0xf7d7b8, 0xb57a50];
const HAIRS = [0x5a3620, 0x1f1614, 0xc98a3a, 0x15100f, 0xa8482a, 0x2e1c14];

/** How far a flashlight reaches, and how wide its beam is each side, in radians. */
const BEAM_LONG = 3.4;
const BEAM_WIDE = 0.36;
/** How far down someone goes as they fall through a trapdoor, in meters: out of sight under the floor. */
const FALL_DEEP = 3;

const stopsLight = [...blocks, ...gates, ...bookcases];

/** How far the light gets before a wall or furniture stops it. */
function beamLength(from: Spot, yaw: number): number {
  const [dx, dz] = [Math.sin(yaw), Math.cos(yaw)];
  for (let far = 0.5; far < BEAM_LONG; far += 0.2) {
    const at = { x: from.x + dx * far, z: from.z + dz * far };
    if (Math.abs(at.x) > HALF_X || Math.abs(at.z) > HALF_Z || stopsLight.some((b) => awayFrom(at, b) === 0)) return far;
  }
  return BEAM_LONG;
}

/** A light patch on the floor, bright by the feet and fading out. */
function createBeam(): THREE.Mesh {
  const slices = 10;
  const spots = [0, 0, 0];
  const colors = [1, 1, 1, 0.5];
  const index: number[] = [];
  for (let i = 0; i <= slices; i++) {
    const a = (i / slices - 0.5) * 2 * BEAM_WIDE;
    spots.push(Math.sin(a), 0, Math.cos(a));
    colors.push(1, 1, 1, 0);
    if (i > 0) index.push(0, i, i + 1);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  shape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  shape.setIndex(index);
  const beam = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({
    color: 0xfff2b8, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }));
  beam.position.y = 0.07;
  beam.renderOrder = 3;
  return beam;
}

/** A kid in pajamas and a nightcap in their player's color, with slippers and a flashlight. About 1.5 m tall. */
export function createKid(color: string, look: number) {
  const group = new THREE.Group();
  const body = pivot(group, 0, 0, 0);
  const main = new THREE.Color(color);
  const pajamas = paint(main, 0.18);
  const stripes = paint(main.clone().lerp(WHITE, 0.6), 0.15);
  const dark = paint(main.clone().multiplyScalar(0.5));
  const skin = paint(SKINS[look % SKINS.length]!, 0.08);
  const hair = paint(HAIRS[look % HAIRS.length]!);
  const black = paint(0x1a1420);
  const white = paint(0xffffff, 0.2);

  part(body, ball, pajamas, [0, 0.62, 0], [0.4, 0.42, 0.33]);
  for (const y of [0.5, 0.74]) part(body, ball, stripes, [0, y, 0], [0.405, 0.05, 0.345]);
  const head = pivot(body, 0, 1.22, 0);
  part(head, ball, hair, [0, 0.03, -0.05], [0.41, 0.4, 0.39]);
  part(head, ball, skin, [0, -0.02, 0.05], [0.37, 0.36, 0.36]);
  for (const side of [-1, 1]) part(head, ball, black, [side * 0.14, 0, 0.385], [0.05, 0.07, 0.04]);
  // The nightcap flops over backward.
  part(head, drum, white, [0, 0.24, -0.02], [0.37, 0.1, 0.36]);
  const cap = part(head, cone, pajamas, [0, 0.46, -0.12], [0.33, 0.5, 0.33]);
  cap.rotation.x = -0.5;
  part(head, ball, white, [0, 0.62, -0.3], [0.11, 0.11, 0.11]);

  const legs = [-1, 1].map((side) => {
    const leg = pivot(body, side * 0.18, 0.4, 0);
    part(leg, drum, pajamas, [0, -0.14, 0], [0.14, 0.28, 0.14]);
    part(leg, ball, dark, [0, -0.3, 0.07], [0.16, 0.1, 0.24]);
    return leg;
  });
  const arms = [-1, 1].map((side) => {
    const arm = pivot(body, side * 0.36, 0.82, 0);
    part(arm, ball, pajamas, [side * 0.06, -0.14, 0.04], [0.12, 0.22, 0.13]);
    part(arm, ball, skin, [side * 0.07, -0.33, 0.07], [0.1, 0.1, 0.1]);
    return arm;
  });
  const torch = pivot(arms[1]!, 0.08, -0.34, 0.2);
  part(torch, drum, paint(0x3a3f55), [0, 0, 0], [0.065, 0.3, 0.065]).rotation.x = Math.PI / 2;
  part(torch, drum, paint(0xfff2b8, 1), [0, 0, 0.17], [0.1, 0.06, 0.1]).rotation.x = Math.PI / 2;
  const beam = createBeam();
  group.add(beam);
  part(group, disc, new THREE.MeshBasicMaterial({ color: 0x05060f, transparent: true, opacity: 0.4, depthWrite: false }), [0, 0.055, 0], [0.46, 1, 0.46]);

  // What they're carrying, piled up on their head.
  const pile = pivot(group, 0, 1.95, 0);
  const slots = Array.from({ length: CARRY_MOST }, (_, i) => {
    const slot = pivot(pile, 0, i * 0.4, 0);
    const pieces = new Map([1, BIG_WORTH, VAULT_WORTH].map((worth) => [worth, createPiece(worth)]));
    for (const [worth, piece] of pieces) if (worth > 1) piece.scale.setScalar(0.7);
    slot.add(...pieces.values());
    return { slot, pieces };
  });

  // Stars going round their head while they're down.
  const stars = pivot(group, 0, 1.1, 0);
  const gold = new THREE.MeshBasicMaterial({ color: 0xffe14d });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    part(stars, star, gold, [Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6], [0.15, 0.15, 0.15]);
  }
  const bubble = part(
    group, ball, new THREE.MeshBasicMaterial({ color: 0xd8f4ff, transparent: true, opacity: 0.3, depthWrite: false }),
    [0, 0.8, 0], [0.92, 1.05, 0.92],
  );
  bubble.renderOrder = 6;
  const halo = part(group, new THREE.RingGeometry(0.86, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }), [0, 0.08, 0], [1, 1, 1]);
  halo.renderOrder = 4;

  let tip = 0;
  return {
    group,
    pose({ stride, pace, dashing, down, fall, safe, carrying, time }: Pose, dt: number) {
      const swing = Math.sin(stride * 2.8) * pace;
      tip += ((down ? 1 : 0) - tip) * (1 - Math.exp(-18 * dt));
      legs.forEach((leg, i) => { leg.rotation.x = (i ? 1 : -1) * swing * 0.9; });
      arms[0]!.rotation.x = dashing ? 1.2 : swing * 0.8;
      arms[0]!.rotation.z = -0.15 - tip * 1.2;
      // The flashlight arm points ahead.
      arms[1]!.rotation.x = -0.7 + swing * 0.15;
      arms[1]!.rotation.z = 0.12 + tip * 1.2;
      body.position.y = Math.abs(swing) * 0.05 + tip * 0.25;
      body.rotation.x = (dashing ? 0.5 : 0) - tip * 1.45;
      body.rotation.z = swing * 0.05;
      group.position.y = -FALL_DEEP * fall * fall;
      body.rotation.y = fall * 5;
      beam.visible = !down && fall === 0;
      if (beam.visible) {
        const { rotation, position } = group;
        beam.scale.setScalar(beamLength(position, rotation.y));
      }
      pile.visible = carrying.length > 0;
      slots.forEach(({ slot, pieces }, i) => {
        slot.visible = i < carrying.length;
        for (const [worth, piece] of pieces) piece.visible = carrying[i] === worth;
        slot.rotation.y = time * 1.5 + i;
        slot.position.x = Math.sin(time * 9 + i) * 0.03 * i * pace;
      });
      stars.visible = down;
      stars.rotation.y = time * 7;
      // It blinks for the last bit: see `safe` where it's called.
      bubble.visible = halo.visible = safe && !down;
      halo.scale.setScalar(1 + Math.sin(time * 8) * 0.08);
    },
  };
}

// --- Ghosts ---

/** A bedsheet draped over someone, with a wavy hem. */
function sheetShape(): THREE.BufferGeometry {
  const outline = [[0, 1.5], [0.18, 1.47], [0.32, 1.38], [0.4, 1.22], [0.42, 1.02], [0.45, 0.7], [0.5, 0.4], [0.58, 0.12]] as const;
  const shape = new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)).reverse(), 28);
  const spots = shape.getAttribute('position');
  for (let i = 0; i < spots.count; i++) {
    const [x, y, z] = [spots.getX(i), spots.getY(i), spots.getZ(i)];
    const low = Math.max(0, 1 - y / 0.9);
    const wave = Math.sin(Math.atan2(x, z) * 7);
    spots.setXYZ(i, x * (1 + wave * 0.13 * low), y + wave * 0.08 * low, z * (1 + wave * 0.13 * low));
  }
  shape.computeVertexNormals();
  return shape;
}
const sheet = sheetShape();
/** Your own ghosts are this solid. */
export const OWN_SOLID = 0.34;

export interface GhostPose {
  stride: number;
  pace: number;
  dashing: boolean;
  down: boolean;
  /** As for kids, above. */
  fall: number;
  /** Could knock someone down just now. Its eyes are open wide and its arms are up; otherwise it dozes. */
  scary: boolean;
  /** From 0, not there at all, to 1. */
  solid: number;
  time: number;
}

/** A kid under a bedsheet in their player's color. */
export function createGhost(color: string) {
  const group = new THREE.Group();
  const body = pivot(group, 0, 0, 0);
  const main = new THREE.Color(color).lerp(WHITE, 0.22);
  const cloth = new THREE.MeshLambertMaterial({ color: main, emissive: main.clone().multiplyScalar(0.42), side: THREE.DoubleSide, transparent: true });
  const black = new THREE.MeshBasicMaterial({ color: 0x120c22, transparent: true });
  part(body, sheet, cloth, [0, 0, 0], [1, 1, 1]);
  const arms = [-1, 1].map((side) => part(body, ball, cloth, [side * 0.42, 0.85, 0.2], [0.15, 0.15, 0.3]));
  const eyes = [-1, 1].map((side) => part(body, ball, black, [side * 0.16, 1.2, 0.36], [0.085, 0.13, 0.05]));
  const mouth = part(body, ball, black, [0, 0.98, 0.42], [0.08, 0.1, 0.04]);
  let tip = 0;
  let boo = 0;
  return {
    group,
    pose({ stride, pace, dashing, down, fall, scary, solid, time }: GhostPose, dt: number) {
      const ease = 1 - Math.exp(-16 * dt);
      tip += ((down ? 1 : 0) - tip) * ease;
      boo += ((scary ? 1 : 0) - boo) * ease;
      const sway = Math.sin(stride * 2.8) * pace;
      body.position.y = 0.05 + Math.abs(sway) * 0.08 + Math.sin(time * 2.4 + stride) * 0.03 + tip * 0.35;
      body.rotation.set((dashing ? 0.5 : pace * 0.14) - tip * 1.45, 0, sway * 0.1);
      group.position.y = -FALL_DEEP * fall * fall;
      arms.forEach((arm, i) => {
        arm.position.y = 0.72 + boo * 0.26;
        arm.position.z = 0.1 + boo * 0.3;
        arm.rotation.x = -0.3 * boo + Math.sin(time * 6 + i * 2) * 0.12;
      });
      for (const eye of eyes) eye.scale.y = 0.025 + boo * 0.115;
      mouth.scale.y = 0.02 + boo * 0.1;
      cloth.opacity = solid;
      black.opacity = Math.min(1, solid * 1.6);
      // See-through ones let you see what's behind, and solid ones hide it.
      cloth.depthWrite = solid > 0.9;
      group.visible = solid > 0.01;
    },
  };
}

/** The faint trail on the floor: where a ghost is about to go. It fades away toward the far end. */
export function createTrail(color: string, strength: number, points: number) {
  const spots = new THREE.BufferAttribute(new Float32Array(points * 2 * 3), 3);
  const colors = new Float32Array(points * 2 * 4).fill(1);
  const index: number[] = [];
  for (let i = 0; i < points; i++) {
    const fade = 1 - i / (points - 1);
    colors[i * 8 + 3] = colors[i * 8 + 7] = fade * strength;
    if (i > 0) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', spots);
  shape.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  shape.setIndex(index);
  const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).lerp(WHITE, 0.12), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return {
    mesh,
    /** `path` has a spot for each point, soonest first. */
    set(path: readonly Spot[]) {
      let [nx, nz] = [0, 0];
      path.forEach((p, i) => {
        const next = path[i + 1] ?? p;
        const before = path[i - 1] ?? p;
        const [dx, dz] = [next.x - before.x, next.z - before.z];
        const long = Math.hypot(dx, dz);
        if (long > 0.01) [nx, nz] = [-dz / long, dx / long];
        const wide = 0.17 * (1 - (i / path.length) * 0.6);
        spots.setXYZ(i * 2, p.x + nx * wide, 0.065, p.z + nz * wide);
        spots.setXYZ(i * 2 + 1, p.x - nx * wide, 0.065, p.z - nz * wide);
      });
      spots.needsUpdate = true;
    },
  };
}

// --- Words ---

/** Words that float over the ground and stay the same size on screen (see `sizeLabel`). */
export function createLabel(text: string, color: string): THREE.Sprite {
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
  g.strokeStyle = '#0d1230';
  g.strokeText(text, 18, 34);
  g.fillStyle = color;
  g.fillText(text, 18, 34);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, depthTest: false }));
  label.userData.wide = canvas.width / canvas.height;
  label.renderOrder = 10;
  return label;
}

/** `tall` is a share of the screen's height, as three.js measures it: see `View.label` in view.ts. */
export function sizeLabel(label: THREE.Sprite, tall: number): void {
  label.scale.set(tall * (label.userData.wide as number), tall, 1);
}
