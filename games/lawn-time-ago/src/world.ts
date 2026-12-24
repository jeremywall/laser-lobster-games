import * as THREE from 'three';
import { createCreatures } from './creatures.ts';
import { Crowd } from './crowd.ts';
import type { Grass } from './grass.ts';
import type { Course, HistorySpot, Pond } from './courses.ts';
import { groundFor, inPond } from './history.ts';
import type { Ground, History, Slab } from './history.ts';
import { itemFor } from './items.ts';
import type { Kit } from './kit.ts';
import { lawnMask } from './lawn.ts';
import { createScenery, createSky, LOOKS, spread } from './scenery.ts';
import { createLabel, dice, disposeAll, paint, picture, Sculpture } from './shapes.ts';
import { CUT_HALF, HALF_WIDTH } from './tuning.ts';
import { signFor } from './words.ts';

/** One age of the track, for one history: the lawn, what lines it, the ponds, and whatever everyone's mowing did. */

/** How much ground the sun's shadow picture covers around you. */
export const SHADOW_SPAN = 110;
const SUN_AT = new THREE.Vector3(60, 120, 40);

interface Point { x: number; z: number }

/** A flat strip of ground along a line of points, from one edge to the other. */
function strip(left: Point[], right: Point[], y: number, material: THREE.Material): THREE.Mesh {
  const positions: number[] = [];
  const index: number[] = [];
  left.forEach((l, i) => {
    const r = right[i]!;
    positions.push(l.x, y, l.z, r.x, y, r.z);
    if (i > 0) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

/** What lines the track: one piece for every bit of edge, except where there's a way through. */
function edges(ground: Ground, range: number): Crowd {
  const { track } = ground.course;
  const { cut } = track;
  const pieces: [Point, Point][] = [];
  const add = (a: Point, b: Point, skip: (p: Point) => boolean) => {
    if (!skip({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 })) pieces.push([a, b]);
  };
  for (const side of [-1, 1]) {
    const at = (HALF_WIDTH + 0.6) * side;
    for (let i = 0; i < track.points; i++) {
      add(track.pointAt(i * track.step, at), track.pointAt((i + 1) * track.step, at), (p) => (ground.open && track.inCut(p.x, p.z, 0.2)) || inPond(ground.course, p.x, p.z, -1));
    }
    if (!ground.open) continue;
    for (let d = cut.from - 12; d < cut.to + 12; d += 3.5) {
      add(track.cutPoint(d, (CUT_HALF + 0.6) * side), track.cutPoint(d + 3.5, (CUT_HALF + 0.6) * side), (p) => Math.abs(track.locate(p.x, p.z).side) < HALF_WIDTH + 0.6);
    }
  }
  const pose = new THREE.Object3D();
  const places = pieces.map(([a, b]) => {
    pose.position.set((a.x + b.x) / 2, 0, (a.z + b.z) / 2);
    pose.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    pose.scale.set(1, 1, Math.hypot(b.x - a.x, b.z - a.z) / 4);
    pose.updateMatrix();
    return pose.matrix.clone();
  });
  const crowd = new Crowd(LOOKS[ground.age]!.edge().shape(), paint(), places, range);
  crowd.mesh.receiveShadow = true;
  return crowd;
}

/** The start and finish: a checkered line, and the ring of light everyone comes out of the storm through. */
function startLine({ track }: Course): THREE.Group {
  const line = track.center(0);
  const group = new THREE.Group();
  group.position.set(line.x, 0, line.z);
  group.rotation.y = line.yaw;
  const checks = new THREE.Mesh(new THREE.PlaneGeometry(HALF_WIDTH * 2, 3).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({
    map: picture(224, 24, (g) => {
      for (let col = 0; col < 28; col++) for (let row = 0; row < 3; row++) {
        g.fillStyle = (col + row) % 2 ? '#ffffff' : '#1b1b1b';
        g.fillRect(col * 8, row * 8, 8, 8);
      }
    }),
  }));
  checks.position.y = 0.07;
  checks.receiveShadow = true;
  const posts = new Sculpture();
  const span = HALF_WIDTH + 1.6;
  for (const x of [-span, span]) posts.box(0x4c4460, [x, 1.2, 0], [2.2, 2.4, 2.6]).box(0xf5c542, [x, 2.5, 0], [2.6, 0.3, 3]);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(span, 0.55, 8, 40, Math.PI), new THREE.MeshBasicMaterial({ color: 0xb48cff }));
  const glow = new THREE.Mesh(new THREE.TorusGeometry(span, 1.3, 8, 40, Math.PI), new THREE.MeshBasicMaterial({ color: 0x8f5bff, transparent: true, opacity: 0.3, depthWrite: false }));
  for (const arc of [ring, glow]) arc.position.y = 1.6;
  const sign = createLabel('🌱 Lawn Time Ago 🌱', '#ffffff', '#4b2c8f');
  sign.scale.set(sign.userData.wide * 2.4, 2.4, 1);
  sign.position.y = span + 2.6;
  (sign.material as THREE.SpriteMaterial).depthTest = true;
  sign.renderOrder = 0;
  group.add(checks, posts.mesh(), ring, glow, sign);
  return group;
}

/** A pond, with someone from the age having a dip in it. */
function water({ track }: Course, pond: Pond, age: number): { group: THREE.Group; friend: THREE.Object3D } {
  const group = new THREE.Group();
  group.position.set(pond.x, 0, pond.z);
  const disc = (radius: number, y: number, color: number) => {
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 36).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color }));
    mesh.position.y = y;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  disc(pond.r + 0.7, 0.07, 0xd9c48c);
  disc(pond.r - 0.1, 0.1, 0x2a7fb8);
  disc(pond.r - 1.6, 0.13, 0x3b9ad1);
  const around = new Sculpture();
  const random = dice(9);
  // Reeds and lily pads, on the side away from the track.
  const away = Math.atan2(pond.x - track.center(pond.s).x, pond.z - track.center(pond.s).z);
  for (let i = 0; i < 26; i++) {
    const a = away + (random() - 0.5) * 2.6;
    const [x, z] = [Math.sin(a) * (pond.r - 0.4), Math.cos(a) * (pond.r - 0.4)];
    around.tube(0x4f8a3c, [x, 1.1, z], [0.09, 2.2 + random(), 0.09], { sides: 4, turn: [random() * 0.3, 0, random() * 0.3] });
    if (i % 3 === 0) around.ball(0x7a4a24, [x, 2.4, z], [0.16, 0.5, 0.16]);
  }
  for (let i = 0; i < 7; i++) {
    const a = random() * Math.PI * 2;
    around.tube(0x5fae4c, [Math.sin(a) * 6.5, 0.17, Math.cos(a) * 6.5], [0.9, 0.05, 0.9], { sides: 9 });
    if (i % 2) around.ball(0xffb3d9, [Math.sin(a) * 6.5, 0.35, Math.cos(a) * 6.5], [0.3, 0.22, 0.3]);
  }
  group.add(around.mesh());
  const friend = new Sculpture();
  if (age === 0) friend.tube(0x6f9e86, [0, 1.6, 0], [0.7, 3.4, 0.7], { top: 0.6, turn: [0.2, 0, 0] }).ball(0x6f9e86, [0, 3.4, 0.9], [0.75, 0.65, 1.2]).ball(0x1b1b1b, [-0.6, 3.7, 1.1], [0.15, 0.2, 0.2]).ball(0x1b1b1b, [0.6, 3.7, 1.1], [0.15, 0.2, 0.2]).ball(0x6f9e86, [0, 0, -2.6], [1.5, 1, 2.2]);
  else if (age === 1) {
    // A sea serpent, in three humps.
    for (let i = 0; i < 3; i++) friend.ring(0x3f8f7a, [0, 0, -1.6 - i * 2.8], 1.1, 0.4, [0, Math.PI / 2, 0]);
    friend.tube(0x3f8f7a, [0, 1.6, 0.6], [0.5, 3.2, 0.5], { turn: [0.2, 0, 0] }).ball(0x3f8f7a, [0, 3.3, 1.3], [0.6, 0.6, 1]).tube(0xf5c542, [0, 4, 1], [0.45, 0.4, 0.45], { top: 1.2, sides: 6 });
  } else if (age === 2) {
    // A crocodile in a cowboy hat.
    friend.ball(0x5d8f3f, [0, 0.1, -1.6], [1, 0.55, 2.4]).ball(0x5d8f3f, [0, 0.35, 0.9], [0.8, 0.5, 0.9]).box(0x5d8f3f, [0, 0.3, 2.2], [1, 0.4, 1.9]).ball(0xfff27a, [-0.4, 0.85, 1], [0.22, 0.24, 0.22]).ball(0xfff27a, [0.4, 0.85, 1], [0.22, 0.24, 0.22])
      .tube(0x8a5f3c, [0, 1.1, 0.4], [1.15, 0.12, 1.15], { sides: 12 }).tube(0x9c6f48, [0, 1.5, 0.4], [0.6, 0.8, 0.6], { top: 0.8, sides: 10 });
  } else if (age === 4) {
    // A robot duck.
    friend.ball(0xcfd6e6, [0, 0.6, 0], [1.3, 0.9, 1.8]).ball(0xe8ecf6, [0, 2, 1.1], [0.75, 0.75, 0.75]).box(0xffa52e, [0, 1.85, 1.95], [0.7, 0.22, 0.7]).ball(0x7ff3ff, [-0.4, 2.2, 1.65], [0.16, 0.2, 0.12]).ball(0x7ff3ff, [0.4, 2.2, 1.65], [0.16, 0.2, 0.12])
      .tube(0xff5fd0, [0, 3, 1.1], [0.07, 0.8, 0.07], { sides: 4 }).ball(0xff5fd0, [0, 3.45, 1.1], [0.2, 0.2, 0.2]).ring(0x7ff3ff, [0, 0.35, 0], 1.6, 0.14, [Math.PI / 2, 0, 0]);
  } else {
    // A blow-up flamingo.
    friend.ring(0xff6fa5, [0, 0.35, 0], 1.6, 0.6, [Math.PI / 2, 0, 0]).tube(0xff6fa5, [0, 1.7, 1.5], [0.35, 2.4, 0.35]).ball(0xff6fa5, [0, 3, 1.8], [0.45, 0.45, 0.7]).ball(0x2b2b2b, [0, 2.8, 2.5], [0.2, 0.3, 0.3]);
  }
  const mesh = friend.mesh();
  mesh.position.y = 0.1;
  group.add(mesh);
  return { group, friend: mesh };
}

const PETALS: Record<string, readonly [number, number]> = {
  'the daisies': [0xffffff, 0xfff2a8], 'the roses': [0xe8344e, 0xff7f95], 'the tulips': [0xffa52e, 0xb45cff], 'the bluebonnets': [0x4f6fe8, 0x8fb0ff], 'the petunias': [0xff5fa8, 0xc04fe0],
  'the buttercups': [0xffd829, 0xffef8a], 'the lilies': [0xffffff, 0xffb8d8], 'the poppies': [0xff5a2e, 0xe8344e], 'the marigolds': [0xff9a1f, 0xffc62e],
};

/** Dots of color on some of the hedges. */
const BERRIES: Record<string, number> = { 'the holly hedge': 0xe8242e, 'the royal hedge': 0xf5c542, 'the lilac hedge': 0xc9a0ff, 'the palm hedge': 0xffb13d };

/** Something that can still be mowed. */
function young(spot: HistorySpot, i: number): THREE.Object3D {
  const s = new Sculpture();
  const random = dice(i * 17 + 3);
  if (spot.kind === 'sapling') {
    s.tube(0x7a5638, [0, 0.9, 0], [0.13, 1.9, 0.13], { sides: 6 }).lump(0x7ddc4a, [0, 2.1, 0], [0.75, 0.7, 0.75]).lump(0x9af05e, [0.35, 2.6, 0.1], [0.45, 0.45, 0.45])
      .box(0xe9d7a8, [0.4, 0.7, 0], [0.12, 1.5, 0.12]).tube(0x8a5a33, [0, 0.12, 0], [0.95, 0.24, 0.95], { sides: 9 });
  } else if (spot.kind === 'flowers') {
    const petals = PETALS[spot.name] ?? [0xffffff, 0xffffff];
    for (let n = 0; n < 30; n++) {
      const [x, z] = [(random() * 2 - 1) * spot.wide, (random() * 2 - 1) * spot.long];
      const tall = 1 + random() * 0.7;
      s.tube(0x3c8f3c, [x, tall / 2, z], [0.06, tall, 0.06], { sides: 4 }).lump(petals[n % 2]!, [x, tall, z], [0.36, 0.2, 0.36]).ball(0xffd23c, [x, tall + 0.14, z], [0.14, 0.12, 0.14]);
    }
  } else if (spot.kind === 'nest') {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      s.tube(i % 2 ? 0x9b7a45 : 0xb8955a, [Math.sin(a) * 1.35, 0.35 + (i % 3) * 0.12, Math.cos(a) * 1.35], [0.2, 1.5, 0.2], { sides: 5, turn: [0, a, Math.PI / 2 + (random() - 0.5) * 0.4] });
    }
    for (const [x, z, turn] of [[0, 0.45, 0.2], [-0.5, -0.35, -0.3], [0.5, -0.35, 0.3]] as const) s.ball(0xf3ead2, [x, 0.95, z], [0.5, 0.7, 0.5], [0, 0, turn]).ball(0x7fb069, [x + 0.15, 1.2, z + 0.35], [0.18, 0.2, 0.14]);
  } else if (spot.kind === 'weed') {
    // Only little, but it's already got its eye on you.
    s.tube(0x4a8f3c, [0, 0.7, 0], [0.14, 1.4, 0.14], { sides: 6 }).ball(0xa04ad0, [0, 1.65, 0], [0.55, 0.5, 0.5]).ball(0xffffff, [0, 1.7, -0.42], [0.28, 0.3, 0.14]).ball(0x1b1b1b, [0, 1.7, -0.54], [0.12, 0.16, 0.06]);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      s.ball(i % 2 ? 0x66b84a : 0x7ccf5a, [Math.cos(a) * 0.7, 0.35, Math.sin(a) * 0.7], [0.75, 0.1, 0.3], [0, -a, 0.4]);
    }
  } else if (spot.age === 2) {
    for (let x = -spot.wide + 0.6; x < spot.wide; x += 1.05) {
      const tall = 1.5 + random() * 0.9;
      s.tube(random() < 0.5 ? 0x4f8f4a : 0x63a85c, [x, tall / 2, (random() - 0.5) * 0.6], [0.5, tall, 0.5], { top: 0.9, sides: 7 }).ball(0x63a85c, [x, tall, 0], [0.45, 0.35, 0.45]);
      if (random() < 0.5) s.ball(0xff7fb0, [x, tall + 0.35, 0], [0.22, 0.16, 0.22]);
    }
  } else {
    // Palm fronds, holly berries, lilac... or just a hedge.
    const berries = BERRIES[spot.name];
    for (let x = -spot.wide + 0.6; x < spot.wide; x += 1.15) {
      const green = [0x2f7d3a, 0x3c9147, 0x276e33][Math.floor(random() * 3)]!;
      s.lump(green, [x, 0.75 + random() * 0.2, (random() - 0.5) * 0.5], [0.95, 0.95 + random() * 0.25, 0.95], [random(), random(), 0]);
      if (berries) for (let n = 0; n < 3; n++) s.ball(berries, [x + (random() - 0.5) * 0.9, 1 + random() * 0.8, (random() < 0.5 ? -1 : 1) * (0.7 + random() * 0.2)], [0.16, 0.16, 0.16]);
    }
  }
  return s.mesh();
}

/** The tree the sapling grew into, right across the way in, and its roots across the way out. */
function giantTree({ track }: Course): THREE.Object3D {
  const { cut } = track;
  const group = new THREE.Group();
  const bark = [0x6b4a30, 0x7d5839];
  const tree = new Sculpture()
    .tube(bark[0]!, [0, 13, 0], [4.6, 26, 4.6], { top: 0.62, sides: 11 })
    .lump(0x2f7d3a, [0, 32, 0], [15, 10, 15]).lump(0x3c9147, [9, 29, 6], [10, 7, 10]).lump(0x276e33, [-9, 30, -5], [11, 8, 10]).lump(0x4aa251, [2, 38, -3], [10, 7, 10]);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    tree.tube(bark[i % 2]!, [Math.cos(a) * 5, 0.9, Math.sin(a) * 5], [0.95, 6, 0.95], { top: 0.5, sides: 6, turn: [Math.PI / 2 - 0.35, -a + Math.PI / 2, 0] });
  }
  // A face in the bark, looking pleased with itself.
  tree.box(0x3a2718, [-1.3, 6.5, 4.1], [0.7, 1.3, 0.5]).box(0x3a2718, [1.3, 6.5, 4.1], [0.7, 1.3, 0.5]).ring(0x3a2718, [0, 4.6, 4.1], 1.1, 0.22, [0, 0, 0]);
  const trunk = tree.mesh();
  const mouth = track.cutPoint(cut.from + 3.5);
  trunk.position.set(mouth.x, 0, mouth.z);
  trunk.rotation.y = mouth.yaw + Math.PI;
  group.add(trunk);
  // Bushes fill the rest, all the way to the other end.
  const wild = new Sculpture();
  const random = dice(40);
  for (let d = cut.from + 9; d < cut.to - 1; d += 2.6) {
    const p = track.cutPoint(d, (random() * 2 - 1) * (CUT_HALF - 2));
    wild.lump([0x2f7d3a, 0x3c9147, 0x4aa251][Math.floor(random() * 3)]!, [p.x, 0.9, p.z], [2.4 + random(), 1.7 + random(), 2.4 + random()], [0, random() * 3, 0]);
  }
  group.add(wild.mesh());
  return group;
}

/** The wall a hedge grew into. `side` is the side of the track it's on: 1 is right, -1 left. */
function wall(slab: Slab, side: number, age: number): THREE.Object3D {
  const s = new Sculpture();
  const random = dice(slab.spot + 60);
  // Stone, adobe, brick, and whatever they build walls out of in the far future.
  const [a, b] = ([[0x9d988d, 0xb7b2a6], [0xc98b5a, 0xdba06c], [0xb5563f, 0xc76a50], [0x6f63d8, 0x8f86f0]] as const)[age - 1]!;
  const tall = 5;
  for (let y = 0; y < 5; y++) {
    const shift = y % 2 ? 0.75 : 0;
    for (let x = -slab.wide + 0.75 - shift; x < slab.wide; x += 1.5) {
      s.box(random() < 0.5 ? a : b, [x + 0.375, y * (tall / 5) + 0.5, 0], [1.44, 0.94, slab.long * 2 - (random() < 0.2 ? 0.2 : 0)]);
    }
  }
  // Still a hedge at heart.
  for (let n = 0; n < 18; n++) {
    const x = (random() * 2 - 1) * slab.wide;
    const front = random() < 0.5 ? -1 : 1;
    s.lump(random() < 0.5 ? 0x2f7d3a : 0x4aa251, [x, random() * 5, front * slab.long], [0.9, 0.8 + random() * 0.6, 0.35]);
  }
  for (let x = -slab.wide; x <= slab.wide; x += 1.7) s.lump(random() < 0.5 ? 0x2f7d3a : 0x3c9147, [x, tall + 0.4, 0], [1.3, 0.9, 1.7]);
  // A striped post at the end you go round.
  const end = -side * slab.wide;
  // Right of the way everyone's going is -x here.
  for (let y = 0; y < 4; y++) s.box(y % 2 ? 0xffffff : 0xe8343f, [-end, y * 1.6 + 0.8, 0], [0.7, 1.6, slab.long * 2 + 0.5]);
  return s.mesh();
}

export interface World {
  /** What it was made for: the age, and the history that shaped it. */
  key: string;
  ground: Ground;
  root: THREE.Group;
  sky: THREE.Group;
  sun: THREE.DirectionalLight;
  /** Hides spots once they're mowed. */
  mowed(history: History): void;
  /** Call every frame. `clock` is the seconds since the age began, `pickups` which of them are there, and `eyes` where you are. The camera has to be in place. */
  update(time: number, camera: THREE.PerspectiveCamera, clock: number, pickups: string, eyes: { x: number; z: number }): void;
  dispose(): void;
}

export function createWorld(course: Course, age: number, history: History, grass: Grass, kit: Kit, shadowSize: number, fewer: boolean): World {
  const ground = groundFor(course, age, history);
  const { track, pickups: rows } = course;
  const look = LOOKS[age]!;
  const root = new THREE.Group();
  const mask = lawnMask(ground);
  grass.grow(mask, look.grass);

  // In lots of pieces and pushed back a little: as two huge triangles, rounding sometimes put it in front of the lawn for a frame.
  const land = new THREE.Mesh(
    new THREE.PlaneGeometry(1920, 1920, 48, 48).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: look.land, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }),
  );
  const middle = spread(track);
  land.position.set(middle.x, -0.06, middle.z);
  land.receiveShadow = true;
  root.add(land);

  // The lawns belong to the grass, which outlives this age, so they're only borrowed.
  const lawns: THREE.Mesh[] = [];
  const all = Array.from({ length: track.points + 1 }, (_, i) => i * track.step);
  lawns.push(strip(all.map((s) => track.pointAt(s, -HALF_WIDTH)), all.map((s) => track.pointAt(s, HALF_WIDTH)), 0.02, grass.ground));
  if (ground.open) {
    const cut: number[] = [];
    for (let d = track.cut.from - 14; d <= track.cut.to + 14; d += 3) cut.push(d);
    lawns.push(strip(cut.map((d) => track.cutPoint(d, -CUT_HALF)), cut.map((d) => track.cutPoint(d, CUT_HALF)), 0, grass.ground));
  }
  const scenery = createScenery(course, age, fewer);
  const edge = edges(ground, fewer ? 180 : 260);
  const crowds = [edge, ...scenery.crowds];
  root.add(...lawns, edge.mesh, scenery.group, startLine(course));
  const ponds = course.ponds.map((pond) => water(course, pond, age));
  root.add(...ponds.map((p) => p.group));

  const arrows = picture(64, 64, (g) => {
    g.fillStyle = '#ff8a1f';
    g.fillRect(0, 0, 64, 64);
    g.strokeStyle = '#fff27a';
    g.lineWidth = 13;
    g.lineJoin = 'miter';
    g.beginPath();
    g.moveTo(4, 50);
    g.lineTo(32, 20);
    g.lineTo(60, 50);
    g.stroke();
  });
  arrows.wrapS = arrows.wrapT = THREE.RepeatWrapping;
  for (const slab of ground.strips) {
    const plane = new THREE.PlaneGeometry(slab.wide * 2, slab.long * 2).rotateX(-Math.PI / 2);
    const uv = plane.getAttribute('uv');
    // Up the picture is the way everyone's going, and it repeats every 3 or so.
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.round(slab.wide / 1.4), (1 - uv.getY(i)) * Math.round(slab.long / 1.4));
    const mesh = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: arrows }));
    mesh.position.set(slab.x, 0.09, slab.z);
    mesh.rotation.y = slab.yaw;
    root.add(mesh);
    // The flowers it grew from, along both sides.
    const border = new Sculpture();
    for (const side of [-1, 1]) for (let z = -slab.long; z <= slab.long; z += 1.4) border.lump(z % 2.8 ? 0xffffff : 0xff7fb0, [side * (slab.wide + 0.3), 0.25, z], [0.4, 0.3, 0.4]);
    const flowers = border.mesh();
    flowers.position.copy(mesh.position);
    flowers.rotation.y = slab.yaw;
    root.add(flowers);
  }
  for (const slab of ground.walls) {
    const mesh = wall(slab, Math.sign(course.spots[slab.spot]!.side), age);
    mesh.position.set(slab.x, 0, slab.z);
    mesh.rotation.y = slab.yaw;
    root.add(mesh);
  }
  if (!ground.open) root.add(giantTree(course));
  const creatures = createCreatures(ground);
  root.add(creatures.group);

  // Pick-ups: this age's item, turning over a ring of light. The kit owns the shape, so it outlives this age too.
  const items = new THREE.InstancedMesh(kit.shape(itemFor(age)), kit.material, rows.length);
  const rings = new THREE.InstancedMesh(new THREE.TorusGeometry(1.5, 0.13, 6, 20).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xb48cff }), rows.length);
  for (const mesh of [items, rings]) mesh.frustumCulled = false;
  items.castShadow = true;
  root.add(items, rings);
  const pose = new THREE.Object3D();
  const sizes = rows.map(() => 1);

  /** What can be mowed in this age, each with an icon showing what it becomes if it isn't. */
  const spots = course.spots.flatMap((spot, i) => {
    if (spot.age !== age) return [];
    const at = course.spotAt[i]!;
    const model = young(spot, i);
    model.position.set(at.x, 0, at.z);
    model.rotation.y = at.yaw;
    const sign = signFor(spot.kind);
    // A warning is red, with a white edge.
    const icon = sign.trouble ? createLabel(sign.text, '#ffffff', '#c8201c', '#ffffff') : createLabel(sign.text, '#1c2b1a', '#ffffffe8');
    icon.position.set(at.x, 5.4, at.z);
    root.add(model, icon);
    return [{ i, model, icon }];
  });

  const sun = new THREE.DirectionalLight(look.sun, 2.1);
  sun.position.copy(SUN_AT);
  if (shadowSize > 0) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    const cam = sun.shadow.camera;
    cam.left = cam.bottom = -SHADOW_SPAN / 2;
    cam.right = cam.top = SHADOW_SPAN / 2;
    cam.near = 20;
    cam.far = 320;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.4;
  }
  root.add(new THREE.HemisphereLight(look.haze, look.land, 1.7), sun, sun.target);
  const sky = createSky(age, SUN_AT);

  return {
    key: ground.key,
    ground,
    root,
    sky,
    sun,
    mowed(now) {
      for (const { i, model, icon } of spots) model.visible = icon.visible = !now[i];
    },
    update(time, camera, clock, pickups, eyes) {
      camera.updateMatrixWorld();
      for (const crowd of crowds) crowd.look(camera);
      creatures.update(clock, time, eyes);
      rows.forEach((at, i) => {
        // Gone at once when taken, and back with a little pop.
        sizes[i] = pickups[i] === '0' ? 0 : sizes[i]! + (1 - sizes[i]!) * 0.15;
        pose.position.set(at.x, 1.9 + Math.sin(time * 2.2 + i) * 0.2, at.z);
        pose.rotation.y = time * 1.6 + i;
        pose.scale.setScalar(sizes[i]! * 1.15);
        pose.updateMatrix();
        items.setMatrixAt(i, pose.matrix);
        pose.position.y = 0.3;
        pose.updateMatrix();
        rings.setMatrixAt(i, pose.matrix);
      });
      items.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = true;
      arrows.offset.y = (-time * 1.6) % 1;
      for (const { friend } of ponds) {
        friend.position.set(Math.sin(time * 0.35) * 3, 0.1 + Math.sin(time * 1.7) * 0.15, Math.cos(time * 0.35) * 3);
        friend.rotation.y = time * 0.35 + Math.PI / 2;
      }
      for (const { icon } of spots) {
        const away = icon.position.distanceTo(camera.position);
        const size = Math.max(2, Math.min(7, away * 0.052));
        icon.scale.set(size * (icon.userData.wide as number), size, 1);
        icon.position.y = 4.4 + size * 0.5 + Math.sin(time * 2.4) * 0.25;
        (icon.material as THREE.SpriteMaterial).opacity = Math.max(0, Math.min(1, (190 - away) / 40));
      }
    },
    dispose() {
      for (const lawn of lawns) {
        lawn.geometry.dispose();
        lawn.removeFromParent();
      }
      items.removeFromParent();
      items.dispose();
      disposeAll(root);
      disposeAll(sky);
      sun.shadow.map?.dispose();
    },
  };
}

