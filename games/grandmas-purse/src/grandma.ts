import * as THREE from 'three';
import { HALF_X, HALF_Z } from './purse.ts';
import { ball, matte, part, shiny } from './shapes.ts';

/** Grandma herself, who peers in over the far side of the purse between rounds to see what she's got. */

/** How long she takes to lean in, or out again, in seconds. */
const LEANS = 0.55;
/** How high up she is, at the lowest. */
const HIGH = 3.4;

export function createGrandma(scene: THREE.Scene) {
  const group = new THREE.Group();
  const head = new THREE.Group();
  group.add(head);
  const [skin, blush, hair, gold, lips, dark, white] = [
    matte(0xf3c3a0), matte(0xf2a08e), matte(0xd9d3e8), shiny(0xffc93c, 0x3a2400), matte(0xd9304f), matte(0x2a1624), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x333333 }),
  ];
  part(head, ball, skin, [0, 0, 0], [2.1, 2.15, 1.9]);
  part(head, ball, skin, [0, -1.25, 0.45], [1.3, 0.85, 1.2]);
  part(head, ball, blush, [0, -0.3, 2], [0.36, 0.33, 0.38]);
  // Curls all round, and a bun on top.
  for (let i = 0; i < 13; i++) {
    const a = (i / 12) * Math.PI * 1.36 - Math.PI * 0.18;
    part(head, ball, hair, [Math.cos(a) * 2.05, Math.sin(a) * 2.05 + 0.15, 0.25], [0.66, 0.66, 0.7]);
    part(head, ball, hair, [Math.cos(a) * 1.75, Math.sin(a) * 1.8 + 0.35, -0.7], [0.95, 0.95, 0.9]);
  }
  part(head, ball, hair, [0, 2.75, -0.5], [1.05, 0.9, 1]);
  part(head, new THREE.CylinderGeometry(0.05, 0.05, 3, 8).rotateZ(1.1), shiny(0xff6fb5), [0, 2.85, -0.1]);
  const eyes = [-1, 1].map((side) => {
    part(head, ball, blush, [side * 1.2, -0.65, 1.42], [0.48, 0.36, 0.25]);
    part(head, ball, hair, [side * 0.78, 1.05, 1.62], [0.46, 0.13, 0.2]).rotation.z = side * -0.18;
    const eye = new THREE.Group();
    eye.position.set(side * 0.76, 0.32, 1.68);
    head.add(eye);
    part(eye, ball, white, [0, 0, 0], [0.45, 0.47, 0.25]);
    const pupil = part(eye, ball, dark, [0, 0, 0.2], [0.2, 0.22, 0.1]);
    part(head, new THREE.TorusGeometry(0.62, 0.075, 10, 32), gold, [side * 0.76, 0.28, 2.0]);
    part(head, new THREE.CylinderGeometry(0.05, 0.05, 1.6, 8).rotateX(Math.PI / 2), gold, [side * 1.42, 0.4, 1.3]).rotation.y = side * 0.5;
    // Pearls in her ears.
    part(head, ball, shiny(0xfff6ea), [side * 1.98, -0.75, 0.5], [0.24, 0.24, 0.24]);
    return { eye, pupil };
  });
  part(head, new THREE.TorusGeometry(0.17, 0.06, 8, 14, Math.PI), gold, [0, 0.3, 2.05]);
  const smile = part(head, new THREE.TorusGeometry(0.62, 0.11, 8, 24, Math.PI * 0.8).rotateZ(Math.PI * 1.1), lips, [0, -0.95, 1.55]);
  // Her cardigan's collar.
  part(group, new THREE.CylinderGeometry(1.5, 4.6, 7, 24), matte(0x9b6bd1), [0, -5.3, -1.3]);
  part(group, new THREE.TorusGeometry(1.55, 0.35, 10, 28).rotateX(Math.PI / 2), matte(0xc9a6ee), [0, -1.95, -1.1]);
  group.visible = false;
  scene.add(group);

  let near = 0;
  const at = new THREE.Vector3();
  const along = new THREE.Vector3();
  const up = new THREE.Vector3();
  return {
    /**
     * `turn` is which way the camera looks from, and `eyesAt` how far down the screen her eyes go, from 0 to 1, so nothing's in front of
     * them. She keeps her face toward the camera.
     */
    show(here: boolean, camera: THREE.Camera, turn: number, eyesAt: number, time: number, dt: number) {
      near = Math.min(1, Math.max(0, near + (here ? dt : -dt) / LEANS));
      group.visible = near > 0;
      if (!near) return;
      const out = 1 - near * near * (3 - 2 * near);
      // Straight out from the camera, to just past the far side of the purse, whichever that is, or to where she's over the top of it.
      along.set(0, 1 - eyesAt * 2, 0.5).unproject(camera).sub(camera.position).normalize();
      const [backX, backZ] = [-Math.sin(turn), -Math.cos(turn)];
      const depth = (turn ? HALF_X : HALF_Z) + 1.6 - (camera.position.x * backX + camera.position.z * backZ);
      const past = depth / Math.max(0.05, along.x * backX + along.z * backZ);
      const over = along.y < 0 ? (HIGH - camera.position.y) / along.y : Infinity;
      at.copy(camera.position).addScaledVector(along, Math.min(past, over));
      // She leans in from the top.
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      group.position.copy(at).addScaledVector(up, out * 11 - 0.3);
      group.lookAt(camera.position.x * 0.6, camera.position.y * 0.6, camera.position.z * 0.6);
      head.rotation.set(0.1 + Math.sin(time * 1.6) * 0.05, Math.sin(time * 0.7) * 0.16, Math.sin(time * 1.1) * 0.07);
      const blink = time % 2.9 < 0.14;
      for (const { eye, pupil } of eyes) {
        eye.scale.y = blink ? 0.1 : 1;
        pupil.position.set(Math.sin(time * 1.3) * 0.17, -0.16, 0.2);
      }
      smile.scale.x = 1 + Math.sin(time * 2.2) * 0.06;
    },
  };
}
