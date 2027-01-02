import * as THREE from 'three';

/**
 * Works out where everything drawn is in the world (each thing's `matrixWorld`), only again for what has moved.
 *
 * Left to itself, three.js works it out for everything in the scene before every frame: thousands of things, most
 * of them standing still or hidden. Here, a thing that hasn't moved since last time, on something that hasn't
 * either, keeps the place it has, and nothing under something hidden is looked at until it shows again.
 *
 * Nobody has to say when they've moved something: it's compared with where it was. So whatever starts to move, shows
 * again, changes hands or is moved by three.js's own `localToWorld` and the like is right the next time it's drawn.
 */

/** What a thing's place was last worked out from. */
interface Kept {
  /** Its position, turn and size: ten numbers in a row. */
  pose: Float64Array;
  /** Its `matrix` then, as anything else may have written over it since. */
  matrix: Float64Array;
  /** Different every time its place in the world has changed. */
  stamp: number;
  /** Its parent's, when this was worked out. */
  under: number;
}
type Placed = THREE.Object3D & { kept?: Kept };

let stamps = 0;

/** Whether the thing's own matrix is out of date, which it puts right. */
function moved(thing: Placed, kept: Kept): boolean {
  const { pose, matrix } = kept;
  const e = thing.matrix.elements;
  if (thing.matrixAutoUpdate) {
    const { position: p, quaternion: q, scale: s } = thing;
    if (p.x !== pose[0] || p.y !== pose[1] || p.z !== pose[2] || q.x !== pose[3] || q.y !== pose[4] || q.z !== pose[5] || q.w !== pose[6]
      || s.x !== pose[7] || s.y !== pose[8] || s.z !== pose[9]) {
      pose[0] = p.x; pose[1] = p.y; pose[2] = p.z;
      pose[3] = q.x; pose[4] = q.y; pose[5] = q.z; pose[6] = q.w;
      pose[7] = s.x; pose[8] = s.y; pose[9] = s.z;
      thing.updateMatrix();
      for (let i = 0; i < 16; i++) matrix[i] = e[i]!;
      return true;
    }
  }
  for (let i = 0; i < 16; i++) {
    if (e[i] === matrix[i]) continue;
    // Something else worked it out from another pose, or it's one that's placed by hand.
    if (thing.matrixAutoUpdate) thing.updateMatrix();
    for (let k = 0; k < 16; k++) matrix[k] = e[k]!;
    return true;
  }
  return false;
}

function place(thing: Placed, under: number): void {
  if (!thing.visible) return;
  let { kept } = thing;
  if (!kept) kept = thing.kept = { pose: new Float64Array(10).fill(NaN), matrix: new Float64Array(16).fill(NaN), stamp: 0, under: -1 };
  // Both are needed: it may have moved and what it's on as well.
  const here = moved(thing, kept);
  if (here || kept.under !== under) {
    const { parent } = thing;
    if (parent) thing.matrixWorld.multiplyMatrices(parent.matrixWorld, thing.matrix);
    else thing.matrixWorld.copy(thing.matrix);
    if (thing instanceof THREE.SkinnedMesh && thing.bindMode === THREE.AttachedBindMode) thing.bindMatrixInverse.copy(thing.matrixWorld).invert();
    kept.under = under;
    kept.stamp = ++stamps;
  }
  thing.matrixWorldNeedsUpdate = false;
  const { children } = thing;
  for (let i = 0, n = children.length; i < n; i++) place(children[i]!, kept.stamp);
}

/** Works out where everything showing in a scene is, and only what's moved since last time. */
export const placeAll = (scene: THREE.Object3D): void => place(scene, 0);

/** Has three.js do it this way for a scene, each time it's drawn. */
export function keepPlaces(scene: THREE.Scene): void {
  scene.updateMatrixWorld = () => placeAll(scene);
}
