import * as THREE from 'three';
import { BOX_AT, DOOR } from './basement.ts';
import { HALF_X, HALF_Z } from './town.ts';

/**
 * The camera: it looks down at a tilt from the front, and never moves. It's placed so the whole table, the door
 * and the toy box fit between the words at the top and the controls at the bottom.
 */

/** How steeply it looks down, in radians, and on a tall screen such as a phone held upright. */
const TILT = 0.82;
const TILT_TALL = 1.08;
const FOV = 18;

/** Everything that has to be on screen. */
const MUST_SEE = [
  ...[-1, 1].flatMap((x) => [-1, 0, 1].flatMap((z) => [new THREE.Vector3(x * (HALF_X + 0.3), -0.3, z * (HALF_Z + 0.3)), new THREE.Vector3(x * HALF_X, 1.6, z * HALF_Z)])),
  ...[-1, 1].map((x) => new THREE.Vector3(DOOR.x + (x * DOOR.wide) / 2, DOOR.y + DOOR.tall, DOOR.z)),
  new THREE.Vector3(BOX_AT.x, BOX_AT.y + 2.6, BOX_AT.z),
];

/** Pixels to keep clear at each edge of the screen. */
export interface Insets { top: number; right: number; bottom: number; left: number }

export function createView() {
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 200);
  const at = new THREE.Vector3();

  /** Puts the camera `far` from the middle, and measures the box, in pixels, that everything fits in. */
  function measure(far: number, tilt: number, width: number, height: number) {
    camera.position.set(0, Math.sin(tilt) * far, Math.cos(tilt) * far);
    camera.lookAt(0, 0, 0);
    camera.near = far * 0.4;
    camera.far = far + 90;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    for (const point of MUST_SEE) {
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
    fit(width: number, height: number, insets: Insets) {
      camera.aspect = width / height;
      camera.clearViewOffset();
      const roomX = Math.max(80, width - insets.left - insets.right);
      const roomY = Math.max(80, height - insets.top - insets.bottom);
      const tilt = roomX < roomY ? TILT_TALL : TILT;
      let near = 25;
      let far = 600;
      for (let i = 0; i < 22; i++) {
        const middle = (near + far) / 2;
        const box = measure(middle, tilt, width, height);
        if (box.x1 - box.x0 > roomX || box.y1 - box.y0 > roomY) near = middle;
        else far = middle;
      }
      const box = measure(far, tilt, width, height);
      // Slide the picture so it sits in the middle of the clear part.
      const x = (box.x0 + box.x1) / 2 - (insets.left + roomX / 2);
      const y = (box.y0 + box.y1) / 2 - (insets.top + roomY / 2);
      camera.setViewOffset(width, height, x, y, width, height);
      camera.updateProjectionMatrix();
    },
    /** Turns [right, up] on the screen into [x, z] across the table. */
    ground: ([right, up]: readonly [number, number]): [number, number] => [right, up === 0 ? 0 : -up],
    /** How big to make a label so it's this many pixels tall. */
    label: (pixels: number, height: number) => (pixels * 2 * Math.tan((FOV * Math.PI) / 360)) / Math.max(1, height),
  };
}
