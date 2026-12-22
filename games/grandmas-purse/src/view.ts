import * as THREE from 'three';
import { groundAt, HALF_X, HALF_Z, liningAt } from './purse.ts';
import type { ViewKind } from './shared.ts';

/**
 * The camera: it looks into the purse from above or through the cut-away front, and never moves during
 * play. It's placed so the whole purse fits between the words at the top and the controls at the bottom.
 * From above on a tall screen, such as a phone held upright, it looks from the right-hand side instead, so the
 * long way runs up the screen and everyone is drawn bigger.
 */

/** How steeply it looks down, in radians: from above, from above on a tall screen, cut away, and cut away on a tall screen. */
const TILT = { above: 1.13, aboveSide: 1.2, cutaway: 0.45, cutawayTall: 0.78 };
const FOV = 28;

/** Everything that has to be on screen: people standing all round the edge, and the cut edge at the front. */
const mustSee = (kind: ViewKind): THREE.Vector3[] => {
  const points: THREE.Vector3[] = [];
  for (let x = -HALF_X; x <= HALF_X; x += HALF_X / 4) {
    for (const z of [-HALF_Z, 0, HALF_Z]) {
      points.push(new THREE.Vector3(x, liningAt(x, z) - (kind === 'cutaway' && z === HALF_Z ? 0.45 : 0), z), new THREE.Vector3(x, groundAt(x, z) + 1.5, z));
    }
  }
  return points;
};

/** Pixels to keep clear at each edge of the screen. */
export interface Insets { top: number; right: number; bottom: number; left: number }

export function createView(kind: ViewKind) {
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 200);
  const at = new THREE.Vector3();
  const points = mustSee(kind);
  /** Looking from the right-hand side. */
  let side = false;
  let tall = false;

  /** Puts the camera `far` from the middle, and measures the box, in pixels, that everything fits in. */
  function measure(far: number, width: number, height: number) {
    const tilt = kind === 'above' ? (side ? TILT.aboveSide : TILT.above) : tall ? TILT.cutawayTall : TILT.cutaway;
    const out = Math.cos(tilt) * far;
    camera.position.set(side ? out : 0, 0.6 + Math.sin(tilt) * far, side ? 0 : out);
    camera.lookAt(0, 0.6, 0);
    camera.near = far * 0.2;
    camera.far = far * 4;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    for (const point of points) {
      at.copy(point).project(camera);
      const x = ((at.x + 1) / 2) * width;
      const y = ((1 - at.y) / 2) * height;
      box.x0 = Math.min(box.x0, x);
      box.x1 = Math.max(box.x1, x);
      box.y0 = Math.min(box.y0, y);
      box.y1 = Math.max(box.y1, y);
    }
    return box;
  }

  return {
    camera,
    /** Which way round the camera is: 0 looks from the front, and a quarter turn from the right. */
    get turn() { return side ? Math.PI / 2 : 0; },
    fit(width: number, height: number, insets: Insets) {
      camera.aspect = width / height;
      camera.clearViewOffset();
      const roomX = Math.max(80, width - insets.left - insets.right);
      const roomY = Math.max(80, height - insets.top - insets.bottom);
      tall = roomX < roomY;
      side = tall && kind === 'above';
      let near = 14;
      let far = 300;
      for (let i = 0; i < 20; i++) {
        const middle = (near + far) / 2;
        const box = measure(middle, width, height);
        if (box.x1 - box.x0 > roomX || box.y1 - box.y0 > roomY) near = middle;
        else far = middle;
      }
      const box = measure(far, width, height);
      // Slide the picture so it sits in the middle of the clear part.
      const x = (box.x0 + box.x1) / 2 - (insets.left + roomX / 2);
      const y = (box.y0 + box.y1) / 2 - (insets.top + roomY / 2);
      camera.setViewOffset(width, height, x, y, width, height);
    },
    /** Turns [right, up] on the screen into [x, z] across the floor. Up is always away from the camera. */
    ground: ([right, up]: readonly [number, number]): [number, number] => (side ? [-up, -right] : [right, -up]),
    /** How big to make a label so it's this many pixels tall. */
    label: (pixels: number, height: number) => (pixels * 2 * Math.tan((FOV * Math.PI) / 360)) / Math.max(1, height),
  };
}
