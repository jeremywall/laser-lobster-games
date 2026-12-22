import * as THREE from 'three';
import { clamp, EDGE_X, EDGE_Z } from './room.ts';

/**
 * The camera: on the visitors' side of the glass, looking down a little, and never moving during play. It's placed so
 * the whole room fits in the part of the screen kept clear for it, whatever the screen's shape. The taller
 * that part is, the steeper it looks down, so the room fills it.
 */

const FOV = 26;
/** How steeply it looks down, in radians: into a wide space, and into a square or tall one. */
const TILT_WIDE = 0.62;
const TILT_TALL = 0.98;
/** How tall the back wall is, and how much of it has to be in sight: enough for someone jumping on the couch. */
export const WALL_HEIGHT = 3.4;
const WALL_SEEN = 2.7;

/** Everything that has to be in sight: the floor, people standing in the front corners, and most of the back wall. */
const mustSee = [-1, 1].flatMap((side) => [
  new THREE.Vector3(side * EDGE_X, 0, EDGE_Z),
  new THREE.Vector3(side * EDGE_X, 0, -EDGE_Z),
  new THREE.Vector3(side * (EDGE_X - 0.4), 2.2, EDGE_Z - 0.4),
  new THREE.Vector3(side * EDGE_X, WALL_SEEN, -EDGE_Z),
]);

/** Part of the screen, in pixels. */
export interface Rect { x: number; y: number; width: number; height: number }

export function createView() {
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 200);
  const at = new THREE.Vector3();
  let tilt = TILT_WIDE;

  /** Puts the camera `far` from the middle, and measures the box, in pixels, that everything fits in. */
  function measure(far: number, width: number, height: number) {
    camera.position.set(0, Math.sin(tilt) * far, Math.cos(tilt) * far);
    camera.lookAt(0, 0, 0);
    camera.near = far * 0.3;
    camera.far = far * 3;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    for (const point of mustSee) {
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
    /** Fits the room into `room`, on a screen this big. */
    fit(width: number, height: number, room: Rect) {
      camera.aspect = width / height;
      camera.clearViewOffset();
      const roomX = Math.max(80, room.width);
      const roomY = Math.max(60, room.height);
      const flat = clamp((roomX / roomY - 1.1) / 0.8, 0, 1);
      tilt = TILT_TALL + (TILT_WIDE - TILT_TALL) * flat;
      let near = 12;
      let far = 400;
      for (let i = 0; i < 20; i++) {
        const middle = (near + far) / 2;
        const box = measure(middle, width, height);
        if (box.x1 - box.x0 > roomX || box.y1 - box.y0 > roomY) near = middle;
        else far = middle;
      }
      const box = measure(far, width, height);
      // Slide the picture so it sits in the middle of the clear part.
      const x = (box.x0 + box.x1) / 2 - (room.x + roomX / 2);
      const y = (box.y0 + box.y1) / 2 - (room.y + roomY / 2);
      camera.setViewOffset(width, height, x, y, width, height);
      camera.updateMatrixWorld();
    },
    /** Turns [right, up] on the screen into [x, z] across the floor. */
    ground: ([right, up]: readonly [number, number]): [number, number] => [right, -up],
    /** How big to make a label so it's this many pixels tall. */
    label: (pixels: number, height: number) => (pixels * 2 * Math.tan((FOV * Math.PI) / 360)) / Math.max(1, height),
    /** How many meters one pixel is, this far in front of the camera. */
    pixel: (depth: number, height: number) => (2 * Math.tan((FOV * Math.PI) / 360) * depth) / Math.max(1, height),
  };
}
