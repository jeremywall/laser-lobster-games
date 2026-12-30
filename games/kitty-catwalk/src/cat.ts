import * as THREE from 'three';
import { buildItem } from './itemModels.ts';
import type { Model } from './itemModels.ts';
import { FEET, PARTS } from './parts.ts';
import type { FootId, PartId } from './parts.ts';
import type { Paints } from './paint.ts';
import { ball, cone, disposeAll, group, joined, moved, ring, rod, tube } from './shapes.ts';

/**
 * The cat: a big head on a small body, standing on its back legs and facing +z. It's about 2.5 tall
 * with its feet at y = 0. Clothes hang on its joints, so they move with it.
 */

export type Mood = 'idle' | 'walk' | 'pose' | 'cheer';

export interface Cat {
  group: THREE.Group;
  /** Puts an item on a part, or takes it off. */
  wear(part: PartId, item: string | null): void;
  /** Hides the cat but not its clothes, for pictures of them. */
  hideFur(): void;
  /** `time` is in seconds. Call it every frame. */
  pose(time: number, mood: Mood): void;
  /** The middle of a part, in the world. */
  where(part: PartId, into: THREE.Vector3): THREE.Vector3;
  dispose(): void;
}

const HIPS_Y = 0.71;
const LEG = 0.52;
const ARM = 0.42;

export function createCat(paints: Paints): Cat {
  const lambert = (color: string) => new THREE.MeshLambertMaterial({ color });
  const fur = lambert('#ffe3c2');
  const patch = lambert('#d9a06b');
  const pink = lambert('#ff9fb8');
  const dark = new THREE.MeshPhongMaterial({ color: '#33243a', shininess: 90 });
  const iris = lambert('#5cc6b4');
  const shine = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const cream = lambert('#fff6ea');
  const furry: THREE.Object3D[] = [];
  const hair = <T extends THREE.Object3D>(thing: T): T => { furry.push(thing); return thing; };

  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = HIPS_Y;
  root.add(hips);
  hips.add(hair(ball(fur, [0.36, 0.25, 0.32], [0, 0.02, 0])));

  // Tail: out to the side, so what's on it can be seen from the front.
  const tail = new THREE.Group();
  tail.position.set(0, -0.02, -0.26);
  tail.add(hair(tube(fur, [[0, 0, 0], [0.35, -0.12, -0.12], [0.75, 0.02, -0.08], [0.95, 0.32, 0], [1, 0.58, 0.05]], 0.075)));
  const tailTip = moved(new THREE.Group(), [1, 0.62, 0.06]);
  tailTip.add(hair(ball(patch, [0.09, 0.13, 0.09], [0, 0, 0])));
  tail.add(tailTip);
  hips.add(tail);

  const torso = new THREE.Group();
  torso.position.y = 0.1;
  hips.add(torso);
  // Tops are snug, so the tummy patch goes away under them.
  const tummy = ball(cream, [0.24, 0.3, 0.06], [0, 0.3, 0.27]);
  torso.add(hair(ball(fur, [0.355, 0.43, 0.31], [0, 0.31, 0])), hair(group(tummy)));

  const head = moved(new THREE.Group(), [0, 1.08, 0]);
  torso.add(head);
  /** The parts of the face that don't move. */
  const face = new THREE.Group();
  face.add(ball(fur, [0.6, 0.52, 0.52]));
  const ears: THREE.Object3D[] = [];
  const lids: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const ear = group(cone(s === 1 ? patch : fur, 0.2, 0.36, [0, 0.14, 0], [0, 0, 0], 20), cone(pink, 0.12, 0.23, [0, 0.12, 0.09], [0.06, 0, 0], 16));
    ear.scale.z = 0.7;
    moved(ear, [s * 0.38, 0.38, 0], [0, 0, -s * 0.42]);
    ears.push(ear);
    const eye = joined(group(
      ball(dark, [0.125, 0.15, 0.06]),
      ball(iris, [0.095, 0.1, 0.045], [0, -0.03, 0.025]),
      ball(dark, [0.06, 0.09, 0.04], [0, -0.005, 0.045]),
      ball(shine, [0.036, 0.042, 0.02], [-0.035, 0.055, 0.075]),
      ball(shine, [0.018, 0.02, 0.012], [0.035, -0.035, 0.08]),
    ));
    moved(eye, [s * 0.22, -0.02, 0.455], [0.02, s * 0.38, 0]);
    lids.push(eye);
    head.add(hair(ear), hair(eye));
    face.add(
      ball(pink, [0.085, 0.05, 0.025], [s * 0.37, -0.18, 0.4], [0.2, s * 0.72, 0]),
      ball(cream, [0.105, 0.08, 0.07], [s * 0.07, -0.2, 0.455]),
      ring(dark, 0.055, 0.011, [s * 0.055, -0.2, 0.527], [Math.PI / 2, 0, Math.PI], Math.PI));
    for (const lift of [0.09, -0.06]) face.add(rod(dark, 0.005, 0.005, 0.3, [s * 0.5, -0.19 + lift * 0.5, 0.36], [0.2, 0, Math.PI / 2 + s * lift * 2], 5));
  }
  face.add(ball(pink, [0.045, 0.032, 0.03], [0, -0.135, 0.525]));
  // A patch over one ear, and three stripes on top.
  for (const x of [-0.12, 0, 0.12]) face.add(ball(patch, [0.032, 0.13, 0.03], [x, 0.4, 0.33 - Math.abs(x) * 0.3], [-0.85, 0, -x * 1.2]));
  head.add(hair(joined(face)));

  // Legs and arms, each with a paw on the end. Paws turn out a little, so shoes show their sides.
  interface Limb { pivot: THREE.Group; paw: THREE.Group }
  const limb = (at: readonly [number, number, number], long: number, thick: number): Limb => {
    const pivot = moved(new THREE.Group(), at);
    const paw = moved(new THREE.Group(), [0, -long, 0]);
    pivot.add(hair(rod(fur, thick, thick * 0.9, long, [0, -long / 2, 0])), paw);
    paw.add(hair(joined(group(
      ball(fur, [0.13, 0.095, 0.19], [0, -0.04, 0.05]),
      ...[-0.07, 0, 0.07].map((x) => ball(cream, [0.045, 0.045, 0.045], [x, -0.05, 0.2 - Math.abs(x) * 0.4])),
    ))));
    return { pivot, paw };
  };
  const limbs = {} as Record<FootId, Limb>;
  const sideOf = (foot: FootId): -1 | 1 => (foot.endsWith('Left') ? -1 : 1);
  for (const foot of FEET) {
    const s = sideOf(foot);
    const isArm = foot.startsWith('front');
    limbs[foot] = isArm ? limb([s * 0.3, 0.55, 0.02], ARM, 0.095) : limb([s * 0.2, -0.05, 0], LEG, 0.13);
    limbs[foot].paw.rotation.y = s * 0.55;
    if (isArm) limbs[foot].paw.scale.setScalar(0.95);
    (isArm ? torso : hips).add(limbs[foot].pivot);
  }

  // --- Clothes ---

  const worn = new Map<PartId, { item: string; pieces: THREE.Object3D[] }>();
  const twinkles = new Set<THREE.Object3D>();

  function hang(part: PartId, model: Model): THREE.Object3D[] {
    const on: [THREE.Object3D, THREE.Object3D][] = [];
    if (part === 'head') on.push([head, model.main]);
    else if (part === 'tail') on.push([tailTip, model.main]);
    else if (part === 'top') on.push([torso, model.main], [limbs.frontLeft.pivot, model.limb!(-1)], [limbs.frontRight.pivot, model.limb!(1)]);
    else if (part === 'pants') on.push([hips, model.main], [limbs.backLeft.pivot, model.limb!(-1)], [limbs.backRight.pivot, model.limb!(1)]);
    else on.push([limbs[part].paw, model.main]);
    for (const [joint, piece] of on) joint.add(piece);
    return on.map(([, piece]) => piece);
  }

  return {
    group: root,
    wear(part, item) {
      const before = worn.get(part);
      if ((before?.item ?? null) === item) return;
      if (before) {
        for (const piece of before.pieces) {
          piece.traverse((node) => twinkles.delete(node));
          piece.removeFromParent();
          disposeAll(piece);
        }
        worn.delete(part);
      }
      if (part === 'top') tummy.visible = !item;
      if (!item) return;
      const pieces = hang(part, buildItem(item, paints));
      for (const piece of pieces) piece.traverse((node) => { if (node.name === 'twinkle') twinkles.add(node); });
      worn.set(part, { item, pieces });
    },
    hideFur() { for (const thing of furry) thing.visible = false; },
    pose(time, mood) {
      const walking = mood === 'walk';
      const cheering = mood === 'cheer';
      const step = time * 7.5;
      const swing = Math.sin(step);
      const breath = Math.sin(time * 2.2);
      root.position.y = walking ? Math.abs(Math.cos(step)) * 0.09 : cheering ? Math.abs(Math.sin(time * 6)) * 0.16 : 0;
      hips.rotation.set(0, walking ? swing * 0.22 : 0, walking ? swing * 0.09 : breath * 0.012);
      torso.rotation.set(0, walking ? -swing * 0.3 : 0, walking ? -swing * 0.13 : breath * 0.012);
      head.rotation.set(walking ? Math.abs(swing) * 0.05 : breath * 0.015, walking ? swing * 0.08 : Math.sin(time * 0.7) * 0.1, walking ? swing * 0.09 : cheering ? Math.sin(time * 6) * 0.08 : Math.sin(time * 1.1) * 0.035);
      tail.rotation.set(0, 0, Math.sin(time * (walking ? 7.5 : 1.8)) * 0.07);
      for (const foot of FEET) {
        const s = sideOf(foot);
        const { pivot, paw } = limbs[foot];
        if (foot.startsWith('back')) {
          pivot.rotation.set(walking ? -s * swing * 0.6 : 0, 0, s * (cheering ? 0.18 : 0.07));
          continue;
        }
        const out = cheering ? 1.9 + Math.sin(time * 12 + s) * 0.12 : mood === 'pose' && s === -1 ? 1.15 : 0.72 + breath * 0.02;
        pivot.rotation.set(walking ? s * swing * 0.65 : 0, 0, s * out);
        // Paws stay the right way up, so the shoes on them do too.
        paw.rotation.set(0.12, s * 0.55, -s * out * 0.8);
      }
      // A blink every few seconds.
      const blink = time % 3.7 < 0.13 ? 0.12 : 1;
      for (const eye of lids) eye.scale.y = blink;
      const twitch = time % 5.3 < 0.3 ? Math.sin(time * 60) * 0.08 : 0;
      ears[0]!.rotation.z = 0.42 + twitch;
      for (const t of twinkles) {
        const { size, phase } = t.userData as { size: number; phase: number };
        t.scale.setScalar(size * (0.35 + 0.65 * Math.abs(Math.sin(time * 2.3 + phase))));
      }
    },
    where(part, into) {
      const joint = part === 'head' ? head : part === 'tail' ? tailTip : part === 'top' ? torso : part === 'pants' ? hips : limbs[part].paw;
      joint.getWorldPosition(into);
      if (part === 'top') into.y += 0.35;
      return into;
    },
    dispose() {
      for (const part of PARTS) this.wear(part, null);
      disposeAll(root, true);
    },
  };
}
