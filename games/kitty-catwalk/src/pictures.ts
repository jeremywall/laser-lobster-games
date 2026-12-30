import * as THREE from 'three';
import { createCat } from './cat.ts';
import { getItem } from './items.ts';
import type { Kind, PartId } from './parts.ts';
import type { Paints } from './paint.ts';

/** Pictures of the items for the buttons: photos of the models, on a cat you can't see. */

const SIZE = 224;
/** Which part to try each kind on, and where to look at it from. */
const SHOTS: Record<Kind, { part: PartId; from: readonly [number, number, number] }> = {
  head: { part: 'head', from: [0.6, 0.5, 5] },
  top: { part: 'top', from: [0.5, 0.6, 5] },
  pants: { part: 'pants', from: [0.8, 0.5, 5] },
  tail: { part: 'tail', from: [0.3, 0.6, 5] },
  shoe: { part: 'backLeft', from: [3, 2.2, 3.2] },
};

export interface Pictures {
  /** An image URL. Takes a photo the first time it's asked for. */
  of(id: string): string;
  dispose(): void;
}

export function createPictures(paints: Paints): Pictures {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE, false);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8c0e8, 2.3));
  const sun = new THREE.DirectionalLight(0xffffff, 1.9);
  sun.position.set(2, 4, 5);
  scene.add(sun);
  const cat = createCat(paints);
  cat.hideFur();
  scene.add(cat.group);
  const camera = new THREE.PerspectiveCamera(20, 1, 0.5, 30);
  const taken = new Map<string, string>();
  const box = new THREE.Box3();
  const ball = new THREE.Sphere();

  return {
    of(id) {
      const before = taken.get(id);
      if (before) return before;
      const { part, from } = SHOTS[getItem(id).kind];
      cat.pose(0.7, 'idle');
      cat.wear(part, id);
      scene.updateMatrixWorld(true);
      // Measure the clothes only, and fill the picture with them.
      box.makeEmpty();
      cat.group.traverseVisible((node) => { if (node instanceof THREE.Mesh) box.expandByObject(node, true); });
      box.getBoundingSphere(ball);
      const half = Math.max(box.max.x - box.min.x, box.max.y - box.min.y) / 2;
      const radius = getItem(id).kind === 'shoe' ? ball.radius * 0.86 : half * 1.08;
      camera.position.set(...from).add(ball.center);
      camera.fov = (2 * Math.atan(radius / camera.position.distanceTo(ball.center)) * 180) / Math.PI;
      camera.lookAt(ball.center);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL();
      cat.wear(part, null);
      taken.set(id, url);
      return url;
    },
    dispose() {
      cat.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
