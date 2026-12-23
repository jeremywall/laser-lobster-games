import * as THREE from 'three';

/** Googly eyes and silly mouths, which show how an item feels about what's going on. */

export type Mood = 'calm' | 'happy' | 'scared' | 'dizzy' | 'sad';

type Vec = [number, number, number];

const ball = new THREE.SphereGeometry(1, 20, 14);
const curve = new THREE.TorusGeometry(0.1, 0.026, 6, 14, Math.PI);
/** Shapes every face shares, so they outlast any one of them. */
export const SHARED_SHAPES: ReadonlySet<THREE.BufferGeometry> = new Set([ball, curve]);

/** How often they blink, and for how long, in seconds. */
const BLINKS = 3.4;
const BLINK = 0.13;

export interface Face {
  group: THREE.Group;
  feel(mood: Mood, time: number): void;
}

function add(parent: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material, at: Vec, size: Vec = [1, 1, 1]) {
  const mesh = new THREE.Mesh(shape, material);
  mesh.position.set(...at);
  mesh.scale.set(...size);
  parent.add(mesh);
  return mesh;
}

/** Two eyes looking toward +z, and a mouth under them unless it has one of its own. `size` is how big, and `gap` how far apart the eyes are. */
export function createFace({ mouth = true, size = 1, gap = 0.15 }: { mouth?: boolean; size?: number; gap?: number } = {}): Face {
  const group = new THREE.Group();
  group.scale.setScalar(size);
  const white = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x333333 });
  const black = new THREE.MeshLambertMaterial({ color: 0x16121c });
  const eyes = [-1, 1].map((side) => {
    const eye = new THREE.Group();
    eye.position.x = side * gap;
    group.add(eye);
    add(eye, ball, white, [0, 0, 0], [0.15, 0.15, 0.13]);
    return { side, eye, pupil: add(eye, ball, black, [-side * 0.01, 0.035, 0.085], [0.075, 0.085, 0.06]) };
  });
  const lips = new THREE.Group();
  lips.position.set(0, -0.2, 0.1);
  const smile = add(lips, curve, black, [0, 0.03, 0]);
  const inside = add(lips, ball, new THREE.MeshLambertMaterial({ color: 0x7a1030, emissive: 0x1a0208 }), [0, 0, 0]);
  const tongue = add(lips, ball, new THREE.MeshLambertMaterial({ color: 0xff7d96 }), [0, -0.05, 0.02]);
  if (mouth) group.add(lips);
  /** So they don't all blink together. */
  const offset = Math.random() * BLINKS;
  return {
    group,
    feel(mood, time) {
      const blinking = mood !== 'scared' && mood !== 'dizzy' && (time + offset) % BLINKS < BLINK;
      const wide = mood === 'scared' ? 1.3 : mood === 'happy' ? 1.1 : 1;
      for (const { side, eye, pupil } of eyes) {
        eye.scale.set(wide, blinking ? 0.12 : mood === 'sad' ? 0.75 : wide, wide);
        // Rolling round and round, trembling, or looking about now and then.
        const [x, y] = mood === 'dizzy' ? [Math.cos(time * 14 * side) * 0.06, Math.sin(time * 14 * side) * 0.06]
          : mood === 'scared' ? [-side * 0.01 + Math.sin(time * 50) * 0.008, 0.02]
            : mood === 'sad' ? [-side * 0.02, -0.03] : [-side * 0.01 + Math.round(Math.sin(time * 0.9 + offset)) * 0.035, 0.035];
        const small = mood === 'scared' ? 0.7 : 1;
        pupil.position.set(x, y, 0.085);
        pupil.scale.set(0.075 * small, 0.085 * small, 0.06);
      }
      const open = mood === 'scared' || mood === 'dizzy' ? 1 : mood === 'happy' ? 1.2 : 0;
      smile.visible = open === 0;
      smile.rotation.z = mood === 'sad' ? 0 : Math.PI;
      smile.position.y = mood === 'sad' ? -0.04 : 0.03;
      inside.visible = tongue.visible = open > 0;
      if (mood === 'happy') inside.scale.set(0.13, 0.085, 0.045);
      else inside.scale.set(0.075, 0.1 + Math.sin(time * 18) * 0.015, 0.045);
      tongue.scale.set(mood === 'happy' ? 0.075 : 0.045, 0.035, 0.035);
    },
  };
}
