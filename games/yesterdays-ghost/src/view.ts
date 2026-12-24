import * as THREE from 'three';
import type { Mansion } from './house.ts';

/**
 * The camera: high above, tilted, and never moving during play. It's placed so the whole house fits
 * between the scores at the top and the controls at the bottom, whatever the screen's shape. On a tall
 * one, such as a phone held upright, it looks from the right-hand side instead, so the long way
 * runs up the screen and everyone is drawn bigger.
 */

/** How steeply it looks down, in radians, and from the side on a tall screen. */
const TILT = 1.02;
const TILT_SIDE = 1.1;
const FOV = 28;
/** Ground left round the house, in meters. */
const EDGE = 0.6;
/** How tall the outside wall furthest from the camera is. The rest are cut down low, to see over. */
export const FAR_WALL = 2.1;

const corners = (x: number, y: number, z: number) => [-1, 1].flatMap((sx) => [-1, 1].map((sz) => new THREE.Vector3(sx * x, y, sz * z)));

/** Pixels to keep clear at each edge of the screen. */
export interface Insets { top: number; right: number; bottom: number; left: number }

export function createView({ half, doors }: Mansion) {
  /** Everything that has to be on screen. */
  const mustSee = [
    ...corners(half.x + EDGE, 0, half.z + EDGE),
    // People standing at the edges.
    ...doors.map((d) => new THREE.Vector3(d.x, 2.6, d.z)),
  ];
  const farWall = (left: boolean) => [-1, 1].map((s) =>
    (left ? new THREE.Vector3(-half.x, FAR_WALL, s * half.z) : new THREE.Vector3(s * half.x, FAR_WALL, -half.z)));
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 200);
  const at = new THREE.Vector3();
  /** Looking from the side. */
  let side = false;

  /** Puts the camera `far` from the middle, and measures the box, in pixels, that everything fits in. */
  function measure(far: number, width: number, height: number) {
    const tilt = side ? TILT_SIDE : TILT;
    const out = Math.cos(tilt) * far;
    camera.position.set(side ? out : 0, Math.sin(tilt) * far, side ? 0 : out);
    camera.lookAt(0, 0, 0);
    camera.near = far * 0.4;
    camera.far = far * 3;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    for (const point of [...mustSee, ...farWall(side)]) {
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
    /** Whether it's looking from the right-hand side, for a tall screen. */
    get side() { return side; },
    fit(width: number, height: number, insets: Insets) {
      camera.aspect = width / height;
      camera.clearViewOffset();
      const roomX = Math.max(80, width - insets.left - insets.right);
      const roomY = Math.max(80, height - insets.top - insets.bottom);
      side = roomX < roomY;
      let near = 25;
      let far = 400;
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
    /** Turns [right, up] on the screen into [x, z] across the ground. */
    ground: ([right, up]: readonly [number, number]): [number, number] => (side ? [-up, -right] : [right, -up]),
    /** How big to make a label so it's this many pixels tall. */
    label: (pixels: number, height: number) => (pixels * 2 * Math.tan((FOV * Math.PI) / 360)) / Math.max(1, height),
  };
}
