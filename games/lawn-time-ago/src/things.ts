import * as THREE from 'three';
import { THINGS } from './items.ts';
import type { ThingKind } from './items.ts';
import type { State } from './shared.ts';
import { paint, Sculpture } from './shapes.ts';
import { PUDDLE_RADIUS, PUDDLE_SECONDS, PUFF_RADIUS, PUFF_SECONDS } from './tuning.ts';

/** Everything people leave on the track, each kind in one draw: eggs, what hatches out of them, puddles and clouds of clippings. */

const MOST: Record<ThingKind, number> = { egg: 16, baby: 16, puddle: 40, puff: 60 };
/** Lumps in each cloud. */
const LUMPS = 4;

const egg = () => new Sculpture().ball(0xf3ead2, [0, 0.95, 0], [0.75, 0.95, 0.75]).ball(0x7fb069, [0.4, 1.3, 0.45], [0.26, 0.3, 0.2]).ball(0x7fb069, [-0.45, 0.8, 0.45], [0.24, 0.26, 0.2]).ball(0x7fb069, [0, 1, -0.65], [0.3, 0.3, 0.2]);
/** A baby dinosaur with half its shell on its head. */
const baby = () => {
  const s = new Sculpture().ball(0x7ccf5a, [0, 0.85, 0], [0.62, 0.7, 0.8]).ball(0xe9f5c0, [0, 0.75, 0.25], [0.48, 0.55, 0.62]).ball(0x7ccf5a, [0, 1.75, 0.45], [0.55, 0.5, 0.62])
    .ball(0x7ccf5a, [0, 0.7, -0.95], [0.28, 0.26, 0.6]).ball(0xffffff, [-0.28, 1.95, 0.85], [0.17, 0.2, 0.15]).ball(0xffffff, [0.28, 1.95, 0.85], [0.17, 0.2, 0.15])
    .ball(0x1b1b1b, [-0.28, 1.95, 0.98], [0.08, 0.11, 0.06]).ball(0x1b1b1b, [0.28, 1.95, 0.98], [0.08, 0.11, 0.06]).tube(0xf3ead2, [0, 2.3, 0.35], [0.6, 0.5, 0.6], { top: 0.35, sides: 8 });
  for (const x of [-0.35, 0.35]) s.tube(0x7ccf5a, [x, 0.25, 0.1], [0.2, 0.5, 0.2], { sides: 6 }).ball(0x7ccf5a, [x * 1.5, 1.05, 0.6], [0.1, 0.1, 0.25]);
  return s;
};

export function createThings() {
  const group = new THREE.Group();
  const make = (kind: ThingKind, shape: THREE.BufferGeometry, material: THREE.Material, each = 1) => {
    const mesh = new THREE.InstancedMesh(shape, material, MOST[kind] * each);
    mesh.frustumCulled = false;
    mesh.visible = false;
    group.add(mesh);
    return mesh;
  };
  const meshes: Record<ThingKind, THREE.InstancedMesh> = {
    egg: make('egg', egg().shape(), paint()),
    baby: make('baby', baby().shape(), paint()),
    puddle: make('puddle', new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x6cc4f5, transparent: true, opacity: 0.75, depthWrite: false })),
    puff: make('puff', new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0x8fd14a, transparent: true, opacity: 0.82 }), LUMPS),
  };
  meshes.egg.castShadow = meshes.baby.castShadow = true;
  const pose = new THREE.Object3D();
  /** When we first saw each one, in seconds. */
  let born = new Map<number, number>();

  return {
    group,
    puffColor(color: number) {
      (meshes.puff.material as THREE.MeshLambertMaterial).color.set(color);
    },
    /** Call every frame with the newest state's things, and the time in seconds. */
    draw(things: State['things'], time: number) {
      const counts: Record<ThingKind, number> = { egg: 0, baby: 0, puddle: 0, puff: 0 };
      const now = new Map<number, number>();
      const place = (kind: ThingKind) => {
        pose.updateMatrix();
        meshes[kind].setMatrixAt(counts[kind]++, pose.matrix);
      };
      for (const [id, k, x, z] of things) {
        const kind = THINGS[k]!;
        const since = born.get(id) ?? time;
        now.set(id, since);
        const old = time - since;
        if (counts[kind] >= MOST[kind] * (kind === 'puff' ? LUMPS : 1)) continue;
        pose.rotation.set(0, id * 2.1, 0);
        if (kind === 'egg') {
          pose.position.set(x, 0, z);
          pose.rotation.set(Math.sin(old * 22) * 0.16, id * 2.1, Math.sin(old * 27) * 0.16);
          pose.scale.setScalar(Math.min(1, 0.4 + old * 4) * 1.15);
          place(kind);
        } else if (kind === 'baby') {
          // Hopping about on the spot, very pleased with itself.
          pose.position.set(x, Math.abs(Math.sin(time * 7 + id)) * 0.55, z);
          pose.rotation.y = time * 1.7 + id;
          pose.scale.setScalar(1.25);
          place(kind);
        } else if (kind === 'puddle') {
          const size = Math.min(1, 0.3 + old * 3) * Math.min(1, Math.max(0.05, (PUDDLE_SECONDS - old) * 2)) * PUDDLE_RADIUS;
          pose.position.set(x, 0.12 + (id % 5) * 0.006, z);
          pose.scale.set(size, 1, size * 0.9);
          place(kind);
        } else {
          const size = Math.min(1, 0.45 + old * 2.4) * Math.min(1, Math.max(0.02, (PUFF_SECONDS - old) * 2.2));
          for (let i = 0; i < LUMPS; i++) {
            const a = id * 1.3 + (i / LUMPS) * Math.PI * 2 + old * 0.8;
            const away = PUFF_RADIUS * 0.5 * Math.min(1, 0.3 + old * 2);
            pose.position.set(x + Math.cos(a) * away, 1 + (i % 2) * 0.8 + old * 0.5, z + Math.sin(a) * away);
            pose.scale.setScalar(PUFF_RADIUS * 0.46 * size);
            place(kind);
          }
        }
      }
      born = now;
      for (const kind of THINGS) {
        const mesh = meshes[kind];
        mesh.visible = counts[kind] > 0;
        mesh.count = counts[kind];
        if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
