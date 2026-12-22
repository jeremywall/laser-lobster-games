import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dimmable, glowing } from './dark.ts';
import { ALL_SHUT, awayFrom } from './house.ts';
import type { Mansion, Spot } from './house.ts';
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
const shine = (color: THREE.ColorRepresentation, opacity: number) =>
  dimmable(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));

// --- Treasure ---

const COIN = 0xffc93d;
const GEM = 0x4dffd2;
const RUBY = 0xff3d6e;

/** Everything one kind of treasure is drawn with, each as one shape, since there's a lot of it about. */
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
function coinShape(): THREE.BufferGeometry {
  const heap = new Heap();
  heap.add(drum, COIN, [0, 0, 0], [0.27, 0.09, 0.27], [Math.PI / 2, 0, 0]);
  heap.add(drum, 0xffe89a, [0, 0, 0], [0.17, 0.11, 0.17], [Math.PI / 2, 0, 0]);
  return heap.shape();
}
function gemShape(): THREE.BufferGeometry {
  const heap = new Heap();
  heap.add(star, GEM, [0, 0, 0], [0.4, 0.5, 0.4]);
  return heap.shape();
}

interface Look {
  shape: THREE.BufferGeometry;
  glow: number;
  /** The patch of light under it. */
  light: number;
  lightSize: number;
  lightOpacity: number;
  /** How high it floats, and how big it is on the floor. */
  high: number;
  size: number;
}
const LOOKS = {
  coin: { shape: coinShape(), glow: 0.47, light: 0xffe9a0, lightSize: 0.42, lightOpacity: 0.22, high: 0.5, size: 1 },
  gem: { shape: gemShape(), glow: 0.5, light: GEM, lightSize: 0.62, lightOpacity: 0.3, high: 0.72, size: 1 },
  // Room for a few side by side in the vault.
  crown: { shape: crownShape(), glow: 0.4, light: RUBY, lightSize: 0.4, lightOpacity: 0.3, high: 0.72, size: 0.8 },
} satisfies Record<string, Look>;
type LookName = keyof typeof LOOKS;
const lookOf = (worth: number): LookName => (worth >= VAULT_WORTH ? 'crown' : worth > 1 ? 'gem' : 'coin');

/** One piece, for someone's head: a gold coin, a big glowing gem worth more, or a crown from the vault. */
function createPiece(worth: number): THREE.Mesh {
  const { shape, glow } = LOOKS[lookOf(worth)];
  return new THREE.Mesh(shape, glowing(glow));
}

/** More pieces than there ever are at once. */
const MOST_PIECES = 80;

/** Every piece on the floor, bobbing and turning. Pieces that appear pop up. Each kind is drawn all at once. */
export function createTreasure(scene: THREE.Scene) {
  const many = (shape: THREE.BufferGeometry, material: THREE.Material) => {
    const mesh = new THREE.InstancedMesh(shape, material, MOST_PIECES);
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  };
  const kinds = (Object.keys(LOOKS) as LookName[]).map((name) => ({
    name, look: LOOKS[name] as Look, pieces: many(LOOKS[name].shape, glowing(LOOKS[name].glow)), lights: many(disc, shine(LOOKS[name].light, LOOKS[name].lightOpacity)),
  }));
  const gemShine = many(star, shine(GEM, 0.25));
  const ages = new Map<number, number>();
  const spot = new THREE.Matrix4();
  const put = (mesh: THREE.InstancedMesh, x: number, y: number, z: number, turn: number, wide: number, tall = wide) => {
    if (mesh.count >= MOST_PIECES) return;
    spot.makeRotationY(turn);
    spot.scale(new THREE.Vector3(wide, tall, wide));
    spot.setPosition(x, y, z);
    mesh.setMatrixAt(mesh.count++, spot);
  };
  return {
    show(pieces: readonly TreasureView[], dt: number, time: number) {
      const here = new Set(pieces.map(([id]) => id));
      for (const id of ages.keys()) if (!here.has(id)) ages.delete(id);
      const all = [gemShine, ...kinds.flatMap((k) => [k.pieces, k.lights])];
      for (const mesh of all) mesh.count = 0;
      for (const [id, x, z, worth] of pieces) {
        const age = (ages.get(id) ?? 0) + dt;
        ages.set(id, age);
        const grown = Math.min(1, age * 5);
        const { name, look, pieces: mesh, lights } = kinds.find((k) => k.name === lookOf(worth))!;
        const y = (look.high + Math.sin(time * 3 + id) * 0.07) * grown;
        put(mesh, x, y, z, time * 2 + id, look.size * grown);
        put(lights, x, 0.06, z, 0, look.lightSize * grown);
        if (name === 'gem') put(gemShine, x, y, z, time * 2 + id, 0.56 * grown, 0.68 * grown);
      }
      for (const mesh of all) {
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = true;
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

/** How far the light gets before a wall or furniture stops it. */
function beamLength(mansion: Mansion, from: Spot, yaw: number): number {
  const stopsLight = mansion.solid(ALL_SHUT);
  const [dx, dz] = [Math.sin(yaw), Math.cos(yaw)];
  for (let far = 0.5; far < BEAM_LONG; far += 0.2) {
    const at = { x: from.x + dx * far, z: from.z + dz * far };
    if (Math.abs(at.x) > mansion.half.x || Math.abs(at.z) > mansion.half.z || stopsLight.some((b) => awayFrom(at, b) === 0)) return far;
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
export function createKid(color: string, look: number, mansion: Mansion) {
  const group = new THREE.Group();
  const body = pivot(group, 0, 0, 0);
  const pajamas = new THREE.Color(color);
  const stripes = pajamas.clone().lerp(WHITE, 0.6);
  const slippers = pajamas.clone().multiplyScalar(0.5);
  const skin = SKINS[look % SKINS.length]!;
  const hair = HAIRS[look % HAIRS.length]!;
  // Each part that moves by itself is one shape, so eight kids are quick to draw.
  const cloth = glowing(0.16);
  const limb = (parent: THREE.Object3D, at: Vec, build: (heap: Heap) => void) => {
    const joint = pivot(parent, ...at);
    const heap = new Heap();
    build(heap);
    joint.add(heap.build(cloth));
    return joint;
  };

  limb(body, [0, 0, 0], (heap) => {
    heap.add(ball, pajamas, [0, 0.62, 0], [0.4, 0.42, 0.33]);
    for (const y of [0.5, 0.74]) heap.add(ball, stripes, [0, y, 0], [0.405, 0.05, 0.345]);
    heap.add(ball, hair, [0, 1.25, -0.05], [0.41, 0.4, 0.39]);
    heap.add(ball, skin, [0, 1.2, 0.05], [0.37, 0.36, 0.36]);
    for (const side of [-1, 1]) heap.add(ball, 0x1a1420, [side * 0.14, 1.22, 0.385], [0.05, 0.07, 0.04]);
    // The nightcap flops over backward.
    heap.add(drum, 0xffffff, [0, 1.46, -0.02], [0.37, 0.1, 0.36]);
    heap.add(cone, pajamas, [0, 1.68, -0.12], [0.33, 0.5, 0.33], [-0.5, 0, 0]);
    heap.add(ball, 0xffffff, [0, 1.84, -0.3], [0.11, 0.11, 0.11]);
  });
  const legs = [-1, 1].map((side) => limb(body, [side * 0.18, 0.4, 0], (heap) => {
    heap.add(drum, pajamas, [0, -0.14, 0], [0.14, 0.28, 0.14]);
    heap.add(ball, slippers, [0, -0.3, 0.07], [0.16, 0.1, 0.24]);
  }));
  const arms = [-1, 1].map((side) => limb(body, [side * 0.36, 0.82, 0], (heap) => {
    heap.add(ball, pajamas, [side * 0.06, -0.14, 0.04], [0.12, 0.22, 0.13]);
    heap.add(ball, skin, [side * 0.07, -0.33, 0.07], [0.1, 0.1, 0.1]);
    if (side < 0) return;
    // The flashlight.
    heap.add(drum, 0x3a3f55, [0.08, -0.34, 0.2], [0.065, 0.3, 0.065], [Math.PI / 2, 0, 0]);
    heap.add(drum, 0xfff2b8, [0.08, -0.34, 0.37], [0.1, 0.06, 0.1], [Math.PI / 2, 0, 0]);
  }));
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
  const ring = new Heap();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ring.add(star, 0xffe14d, [Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6], [0.15, 0.15, 0.15]);
  }
  const stars = ring.build(new THREE.MeshBasicMaterial({ vertexColors: true }));
  stars.position.y = 1.1;
  group.add(stars);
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
        beam.scale.setScalar(beamLength(mansion, position, rotation.y));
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
/** The same shape twice, either side of the middle, drawn at once. */
const twice = (shape: THREE.BufferGeometry, apart: number, size: Vec) => mergeGeometries([-1, 1].map((side) => shape.clone().scale(...size).translate(side * apart, 0, 0)));
const twoArms = twice(ball, 0.42, [0.15, 0.15, 0.3]);
/** One meter tall, to be squashed down to however wide open they are. */
const twoEyes = twice(ball, 0.16, [0.085, 1, 0.05]);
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
  const arms = part(body, twoArms, cloth, [0, 0.85, 0.2], [1, 1, 1]);
  const eyes = part(body, twoEyes, black, [0, 1.2, 0.36], [1, 1, 1]);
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
      arms.position.y = 0.72 + boo * 0.26;
      arms.position.z = 0.1 + boo * 0.3;
      arms.rotation.set(-0.3 * boo + Math.sin(time * 6) * 0.12, 0, Math.sin(time * 4.3) * 0.07);
      eyes.scale.y = 0.025 + boo * 0.115;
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
