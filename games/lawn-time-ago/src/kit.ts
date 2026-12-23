import * as THREE from 'three';
import type { ItemKind } from './items.ts';
import { paint, Sculpture } from './shapes.ts';

/** What the items look like, floating over the track and in people's hands. Each is about 2 across, facing +z. */

const BUILD: Record<ItemKind, () => Sculpture> = {
  egg: () => new Sculpture().ball(0xf3ead2, [0, 0, 0], [0.75, 1, 0.75]).ball(0x7fb069, [0.45, 0.3, 0.45], [0.26, 0.3, 0.2]).ball(0x7fb069, [-0.5, -0.1, 0.4], [0.24, 0.26, 0.2])
    .ball(0x7fb069, [0.1, -0.45, 0.55], [0.24, 0.2, 0.18]).ball(0x7fb069, [-0.1, 0.5, -0.5], [0.3, 0.26, 0.2]).ball(0x7fb069, [0.5, -0.3, -0.35], [0.24, 0.26, 0.2]),
  lance: () => {
    const s = new Sculpture().tube(0xe8343f, [0, 0, 0.2], [0.2, 4.6, 0.2], { top: 0.2, sides: 8, turn: [Math.PI / 2, 0, 0] })
      .tube(0xd9dde3, [0, 0, -1.2], [0.62, 0.5, 0.62], { top: 0.4, sides: 10, turn: [Math.PI / 2, 0, 0] }).ball(0xf5c542, [0, 0, 2.5], [0.14, 0.14, 0.24]);
    for (let i = 0; i < 4; i++) s.tube(0xffffff, [0, 0, -0.5 + i * 0.7], [0.2 - i * 0.028, 0.32, 0.2 - i * 0.028], { sides: 8, turn: [Math.PI / 2, 0, 0] });
    return s;
  },
  lasso: () => new Sculpture().ring(0xd9a441, [0, 0, 0], 0.85, 0.12, [Math.PI / 2, 0, 0]).ring(0xc48f30, [0, 0.2, 0], 0.72, 0.12, [Math.PI / 2, 0, 0]).ring(0xd9a441, [0, 0.4, 0], 0.8, 0.12, [Math.PI / 2, 0, 0])
    .tube(0xc48f30, [0.9, -0.3, 0], [0.11, 1, 0.11], { sides: 6, turn: [0, 0, 0.4] }),
  hose: () => new Sculpture().ring(0x2fa84f, [0, 0, 0], 0.8, 0.17, [0, Math.PI / 2, 0]).ring(0x37bd5b, [0.3, 0, 0], 0.68, 0.17, [0, Math.PI / 2, 0]).ring(0x2fa84f, [-0.3, 0, 0], 0.72, 0.17, [0, Math.PI / 2, 0])
    .tube(0xf5c542, [0, 0.95, 0.75], [0.16, 0.8, 0.16], { top: 1.7, sides: 8, turn: [Math.PI / 2, 0, 0] }),
  hover: () => new Sculpture().ball(0xcfd6e6, [0, 0, 0], [1.1, 0.32, 1.1]).ball(0x7ff3ff, [0, 0.28, 0], [0.55, 0.45, 0.55]).ring(0xff5fd0, [0, -0.05, 0], 0.95, 0.1, [Math.PI / 2, 0, 0])
    .ball(0xfff27a, [0, -0.28, 0], [0.4, 0.16, 0.4]),
};

/** One of an item. The shapes are kept and shared: call `dispose` once, at the end. */
export function createKit() {
  const shapes = new Map<ItemKind, THREE.BufferGeometry>();
  const material = paint();
  const shape = (kind: ItemKind) => {
    let made = shapes.get(kind);
    if (!made) shapes.set(kind, made = BUILD[kind]().shape());
    return made;
  };
  return {
    shape,
    material,
    dispose() {
      for (const made of shapes.values()) made.dispose();
      material.dispose();
    },
  };
}

export type Kit = ReturnType<typeof createKit>;
