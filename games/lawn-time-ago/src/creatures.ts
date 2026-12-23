import * as THREE from 'three';
import type { Course } from './courses.ts';
import type { Ground } from './history.ts';
import { dice, paint, Sculpture } from './shapes.ts';
import type { Spotted } from './track.ts';
import { HALF_WIDTH, VINE_REACH } from './tuning.ts';
import { animals, partyFor, vines } from './wild.ts';

/** How the wanderers and the mystery weed look. Where they are is in wild.ts. */

// --- Out of the nest. Each piece faces +z, the way it walks. ---

function littleDino(color: number, spots: number, size: number): Sculpture {
  const s = new Sculpture();
  const at = (x: number, y: number, z: number) => [x * size, y * size, z * size] as const;
  s.ball(color, at(0, 1.5, 0), at(1, 0.95, 1.5)).ball(spots, at(0, 2, -0.2), at(0.8, 0.6, 1.1)).ball(color, at(0, 1.6, 1.7), at(0.65, 0.62, 0.85))
    // A frill, three horns and a beak.
    .ball(spots, at(0, 2.05, 1.2), at(1.05, 0.95, 0.2), [-0.35, 0, 0]).tube(0xfff6e0, at(0, 1.95, 2.45), at(0.12, 0.5, 0.12), { top: 0, sides: 6, turn: [0.6, 0, 0] })
    .ball(0xe8c27a, at(0, 1.35, 2.4), at(0.3, 0.3, 0.35)).ball(color, at(0, 1.3, -1.7), at(0.35, 0.35, 0.9));
  for (const x of [-1, 1]) {
    s.tube(0xfff6e0, at(x * 0.42, 2.45, 1.8), at(0.13, 0.9, 0.13), { top: 0, sides: 6, turn: [0.7, 0, 0] }).ball(0x1b1b1b, at(x * 0.6, 1.8, 2), at(0.1, 0.15, 0.15));
    for (const z of [-0.8, 0.8]) s.tube(color, at(x * 0.6, 0.45, z), at(0.32, 0.95, 0.32), { sides: 7 });
  }
  return s;
}

/** A dragon in four pieces, from its head to its tail. */
function dragon(piece: number): Sculpture {
  const [skin, belly, wing] = [0xd23f3f, 0xf7c56b, 0xf58a3c];
  const s = new Sculpture();
  if (piece === 0) {
    s.tube(skin, [0, 2.8, -0.9], [0.55, 2.6, 0.55], { turn: [0.6, 0, 0] }).ball(skin, [0, 4, 0.1], [0.75, 0.7, 0.9]).box(skin, [0, 3.85, 1.05], [0.9, 0.6, 1.2]).box(belly, [0, 3.5, 1], [0.8, 0.25, 1.1])
      .ball(0x1b1b1b, [-0.25, 4.1, 1.62], [0.1, 0.1, 0.08]).ball(0x1b1b1b, [0.25, 4.1, 1.62], [0.1, 0.1, 0.08]);
    for (const x of [-1, 1]) s.ball(0xfff27a, [x * 0.55, 4.3, 0.55], [0.2, 0.28, 0.25]).ball(0x1b1b1b, [x * 0.6, 4.3, 0.75], [0.1, 0.18, 0.1]).tube(0xfff6e0, [x * 0.4, 4.9, -0.3], [0.15, 1, 0.15], { top: 0, sides: 6, turn: [-0.6, 0, 0] });
  } else if (piece === 1) {
    s.ball(skin, [0, 2.1, 0], [1.5, 1.5, 1.9]).ball(belly, [0, 1.7, 0.2], [1.25, 1.2, 1.6]);
    for (const x of [-1, 1]) {
      s.box(wing, [x * 2.4, 3.7, -0.2], [3, 0.14, 1.9], [0, x * 0.3, x * 0.55]).box(skin, [x * 2.4, 3.8, 0.75], [3.2, 0.24, 0.24], [0, x * 0.3, x * 0.55])
        .tube(skin, [x * 0.95, 0.65, 0.6], [0.4, 1.4, 0.4], { sides: 7 }).box(skin, [x * 0.95, 0.15, 0.9], [0.75, 0.3, 1.1]);
    }
  } else if (piece === 2) {
    s.ball(skin, [0, 1.8, 0], [1.3, 1.25, 1.8]);
    for (const x of [-1, 1]) s.tube(skin, [x * 0.9, 0.6, -0.1], [0.42, 1.3, 0.42], { sides: 7 }).box(skin, [x * 0.9, 0.15, 0.2], [0.75, 0.3, 1.1]);
  } else s.ball(skin, [0, 1.3, 0.8], [0.7, 0.7, 1.4]).ball(skin, [0, 1.2, -0.6], [0.4, 0.4, 1.2]).tube(wing, [0, 1.3, -1.9], [0.75, 1, 0.2], { top: 0, sides: 4, turn: [-Math.PI / 2, 0, 0] });
  if (piece > 0) for (let i = 0; i < 3; i++) s.tube(wing, [0, [0, 3.5, 3, 2][piece]! - i * 0.08, 0.9 - i * 0.9], [0.35, 0.7, 0.35], { top: 0, sides: 4 });
  return s;
}

function chicken(helmet: boolean): Sculpture {
  const s = new Sculpture().ball(0xffffff, [0, 0.75, 0], [0.5, 0.5, 0.65]).ball(0xffffff, [0, 1.35, 0.45], [0.3, 0.4, 0.3]).tube(0xffffff, [0, 1.1, -0.6], [0.4, 0.8, 0.25], { top: 0.4, sides: 6, turn: [-0.5, 0, 0] })
    .box(0xe8343f, [0, 1.8, 0.4], [0.1, 0.3, 0.4]).tube(0xffa52e, [0, 1.35, 0.82], [0.12, 0.3, 0.12], { top: 0, sides: 5, turn: [Math.PI / 2, 0, 0] }).ball(0xe8343f, [0, 1.12, 0.72], [0.08, 0.14, 0.08]);
  for (const x of [-1, 1]) s.ball(0x1b1b1b, [x * 0.24, 1.45, 0.62], [0.06, 0.08, 0.06]).tube(0xffa52e, [x * 0.2, 0.18, 0], [0.05, 0.4, 0.05], { sides: 4 }).ball(0xf1ede2, [x * 0.48, 0.8, -0.1], [0.12, 0.32, 0.45]);
  if (helmet) s.ring(0xcfd6e6, [0, 1.05, 0.42], 0.44, 0.08, [Math.PI / 2, 0, 0]).ring(0x7ff3ff, [0, 1.5, 0.42], 0.56, 0.05, [0, 0, 0]).ring(0x7ff3ff, [0, 1.5, 0.42], 0.56, 0.05, [0, Math.PI / 2, 0]);
  return s;
}

/** The farm itself: a hen house on wheels. */
function coop(space: boolean): Sculpture {
  const [wood, roof] = space ? [0xdfe4f2, 0xff5fd0] : [0xb5573f, 0x6b4a33];
  const s = new Sculpture().box(wood, [0, 2.2, 0], [2.5, 2, 2.9]).box(roof, [-0.8, 3.65, 0], [2.1, 0.22, 3.4], [0, 0, 0.7]).box(roof, [0.8, 3.65, 0], [2.1, 0.22, 3.4], [0, 0, -0.7]).box(wood, [0, 3.45, 0], [1.4, 0.8, 2.8])
    .ball(0x2b1d14, [0, 2.2, 1.4], [0.5, 0.65, 0.12]).box(0xffffff, [0, 2.95, 1.5], [1.7, 0.4, 0.08]).box(0xe8d08a, [0, 1.15, 1.9], [0.8, 0.1, 1.2], [0.5, 0, 0])
    .ball(0xffffff, [0, 4.6, 0], [0.3, 0.35, 0.45]).box(0xe8343f, [0, 5, 0.1], [0.08, 0.25, 0.3]);
  for (const x of [-1.35, 1.35]) for (const z of [-0.95, 0.95]) s.tube(space ? 0x7ff3ff : 0x2a2d31, [x, 0.6, z], [0.6, 0.25, 0.6], { sides: 10, turn: [0, 0, Math.PI / 2] });
  return s;
}

const PIECES: readonly ((i: number, nest: number) => Sculpture)[] = [
  (i) => littleDino([0x5fa8a0, 0xc98b4a, 0x9a78c0][i]!, [0x3f7f86, 0x9b5f2e, 0x6f4f96][i]!, i === 0 ? 1.15 : 0.9),
  dragon,
  (i, nest) => (i === 0 ? coop(nest > 3) : chicken(nest > 3)),
];

// --- The weed ---

/** How big the plant is, one to four ages later. */
const WEED_SIZE = [1, 1.7, 2.7, 4.2];

/** The plant at the edge of the track, looking at everyone. It faces +z. */
function plant(old: number): Sculpture {
  const boss = old === 4;
  const [stem, leaf, petal] = [0x4a8f3c, 0x66b84a, 0xa04ad0];
  const s = new Sculpture().tube(stem, [0, 1.4, 0], [0.4, 2.8, 0.4], { top: 0.7, sides: 8 }).ball(0x7ccf5a, [0, 3.2, 0.1], [1.15, 1, 1.05]);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    s.ball(i % 2 ? petal : 0xd070e8, [Math.cos(a) * 1.25, 3.2 + Math.sin(a) * 1.15, -0.2], [0.5, 0.5, 0.22]);
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    s.ball(leaf, [Math.cos(a) * 1.2, 0.5, Math.sin(a) * 1.2], [1.1, 0.14, 0.45], [0, -a, 0.35]);
  }
  // Two eyes that don't match, and a smile that's up to something.
  s.ball(0xffffff, [-0.42, 3.5, 0.95], [0.36, 0.42, 0.22]).ball(0xffffff, [0.42, 3.45, 0.95], [0.28, 0.32, 0.2]).ball(0x1b1b1b, [-0.38, 3.45, 1.15], [0.16, 0.2, 0.08]).ball(0x1b1b1b, [0.4, 3.42, 1.12], [0.13, 0.16, 0.08])
    .box(0x2f5a24, [0, 2.75, 1], [1.1, 0.16, 0.12], [0, 0, 0.08]);
  for (const x of [-0.35, 0, 0.35]) s.tube(0xffffff, [x, 2.62, 1.05], [0.11, 0.24, 0.08], { top: 0, sides: 4, turn: [Math.PI, 0, 0] });
  if (boss) {
    s.tube(0xf5c542, [0, 4.35, 0], [0.75, 0.4, 0.75], { sides: 8 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      s.tube(0xf5c542, [Math.cos(a) * 0.68, 4.75, Math.sin(a) * 0.68], [0.2, 0.55, 0.2], { top: 0, sides: 4 }).ball(0xff4f6d, [Math.cos(a) * 0.68, 5.05, Math.sin(a) * 0.68], [0.1, 0.1, 0.1]);
    }
  }
  return s;
}

/** One vine, along +z from its root, as long as VINE_REACH. */
function vine(): Sculpture {
  const s = new Sculpture();
  const random = dice(12);
  const pieces = 12;
  for (let i = 0; i < pieces; i++) {
    const t = (i + 0.5) / pieces;
    const thick = 0.62 - t * 0.34;
    const y = 0.5 + Math.sin(t * Math.PI * 3) * 0.28;
    s.ball(i % 2 ? 0x4a8f3c : 0x59a548, [Math.sin(t * 9) * 0.35, y, t * VINE_REACH], [thick, thick, VINE_REACH / pieces * 0.72]);
    if (i % 2) s.tube(0xf2e6ff, [Math.sin(t * 9) * 0.35, y + thick, t * VINE_REACH], [0.13, 0.5, 0.13], { top: 0, sides: 4 });
    else s.ball(0x7ccf5a, [(random() < 0.5 ? -1 : 1) * 0.8, y, t * VINE_REACH], [0.6, 0.1, 0.32], [0, random() * 2, 0.3]);
  }
  // It ends in a purple bud.
  return s.ball(0xa04ad0, [0, 0.8, VINE_REACH], [0.55, 0.55, 0.6]).ball(0xd070e8, [0, 1.05, VINE_REACH + 0.2], [0.35, 0.35, 0.4]);
}

/** Where the plant stands, just off the track beside where it was left. */
export function weedAt({ track, spots, weed }: Course): Spotted {
  return track.pointAt(spots[weed]!.s, Math.sign(spots[weed]!.side) * (HALF_WIDTH + 5));
}

/** Whatever's alive in this age. */
export function createCreatures(ground: Ground) {
  const { track, spots, nest } = ground.course;
  const stem = weedAt(ground.course);
  const group = new THREE.Group();
  const party: THREE.Mesh[] = [];
  if (ground.nest > 0) {
    const kind = partyFor(ground.nest);
    animals(ground, 0).forEach((_, i) => party.push(PIECES[kind]!(i, ground.nest).mesh()));
    group.add(...party);
  }
  let weed: THREE.Mesh | null = null;
  const size = WEED_SIZE[ground.weed - 1] ?? 0;
  let arms: THREE.InstancedMesh | null = null;
  if (ground.weed > 0) {
    weed = plant(ground.weed).mesh();
    weed.position.set(stem.x, 0, stem.z);
    group.add(weed);
    const count = vines(ground, 0).length;
    if (count > 0) {
      arms = new THREE.InstancedMesh(vine().shape(), paint(), count);
      arms.castShadow = true;
      arms.frustumCulled = false;
      group.add(arms);
    }
  }
  const pose = new THREE.Object3D();
  return {
    group,
    /** `clock` is the seconds since the age began, as near as we can tell, and `eyes` is where to look. */
    update(clock: number, time: number, eyes: { x: number; z: number }) {
      animals(ground, clock).forEach((a, i) => {
        const at = track.pointAt(spots[nest]!.s + a.along, a.side);
        const mesh = party[i]!;
        // Walking: a hop for chickens, and a sway for the rest.
        mesh.position.set(at.x, Math.abs(Math.sin(time * 6 + i * 1.3)) * (ground.nest > 2 && i > 0 ? 0.45 : 0.12), at.z);
        // Right of the way everyone's going is a quarter turn back.
        mesh.rotation.y = at.yaw - (a.facing * Math.PI) / 2;
        mesh.rotation.z = Math.sin(time * 5 + i) * 0.05;
      });
      if (weed) {
        weed.rotation.y = Math.atan2(eyes.x - stem.x, eyes.z - stem.z);
        weed.rotation.z = Math.sin(time * 1.3) * 0.08;
        weed.scale.setScalar(size * (1 + Math.sin(time * 2.1) * 0.03));
      }
      if (arms) {
        vines(ground, clock).forEach((v, i) => {
          pose.position.set(v.from.x, 0, v.from.z);
          pose.rotation.y = Math.atan2(v.to.x - v.from.x, v.to.z - v.from.z);
          pose.scale.set(1.25, 1.25, v.long / VINE_REACH);
          pose.updateMatrix();
          arms.setMatrixAt(i, pose.matrix);
        });
        arms.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
