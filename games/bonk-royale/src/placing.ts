import * as THREE from 'three';

/**
 * Works out where everything in a scene is drawn, just before drawing it, and only for what has
 * moved. Three.js does it for everything every frame, moved or not, hidden or not, which was the
 * biggest single cost in the game's own code (issue #591).
 *
 * Nobody has to say that something moved: each thing is compared with where it was last time.
 * Hidden things are skipped along with everything in them, and caught up once they show.
 */

/** Where a thing was when its place was last worked out. */
class Place {
  x = NaN; y = NaN; z = NaN;
  qx = NaN; qy = NaN; qz = NaN; qw = NaN;
  sx = NaN; sy = NaN; sz = NaN;
  /** A new number each time its place in the world changes. */
  stamp = 0;
  /** The stamp of what it was in at the time. It's no other thing's, so moving it to another group shows too. */
  under = -1;
}
const PLACE = Symbol('place');
type Placed = THREE.Object3D & { [PLACE]?: Place };
let stamps = 0;

function visit(node: Placed, parent: THREE.Object3D | null, under: number, seen: (node: THREE.Object3D) => void): void {
  if (!node.visible) return;
  seen(node);
  const place = node[PLACE] ??= new Place();
  let moved = place.under !== under || node.matrixWorldNeedsUpdate;
  if (node.matrixAutoUpdate) {
    const { position: p, quaternion: q, scale: s } = node;
    if (p.x !== place.x || p.y !== place.y || p.z !== place.z || q.x !== place.qx || q.y !== place.qy || q.z !== place.qz || q.w !== place.qw
      || s.x !== place.sx || s.y !== place.sy || s.z !== place.sz) {
      place.x = p.x; place.y = p.y; place.z = p.z;
      place.qx = q.x; place.qy = q.y; place.qz = q.z; place.qw = q.w;
      place.sx = s.x; place.sy = s.y; place.sz = s.z;
      node.updateMatrix();
      moved = true;
    }
  }
  if (moved) {
    if (parent) node.matrixWorld.multiplyMatrices(parent.matrixWorld, node.matrix);
    else node.matrixWorld.copy(node.matrix);
    node.matrixWorldNeedsUpdate = false;
    place.under = under;
    place.stamp = ++stamps;
  }
  const { children } = node;
  for (let i = 0; i < children.length; i++) visit(children[i]!, node, place.stamp, seen);
}

/** Puts everything showing in a scene where it goes, and calls `seen` with each of them. */
export function placeAll(scene: THREE.Scene, seen: (node: THREE.Object3D) => void = () => {}): void {
  // From now on three.js leaves this scene to us.
  scene.matrixWorldAutoUpdate = false;
  visit(scene, null, 0, seen);
}
