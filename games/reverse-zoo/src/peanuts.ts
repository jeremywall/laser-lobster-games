import * as THREE from 'three';
import type { RoomId } from './room.ts';
import type { PeanutView } from './shared.ts';
import { floorAt } from './world.ts';

/** Draws the peanuts: in the air, on the floor, and flickering before they vanish. */

const MOST = 160;
/** They flicker for this long before they vanish, in ms. */
const FLICKER = 1500;
/** The animals throw from behind the glass, further forward than this. */
const GLASS_Z = 4.5;

/** Two lumps with a waist, lying on its side. */
function peanutShape(): THREE.BufferGeometry {
  const points = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    const wide = Math.sin(Math.PI * t) ** 0.55 * (0.135 - 0.045 * Math.sin(Math.PI * t) ** 6);
    return new THREE.Vector2(Math.max(0.001, wide), (t - 0.5) * 0.52);
  });
  return new THREE.LatheGeometry(points, 10).rotateZ(Math.PI / 2);
}

export function createPeanuts(scene: THREE.Scene) {
  const nuts = new THREE.InstancedMesh(peanutShape(), new THREE.MeshLambertMaterial({ color: 0xf0bf6a, emissive: 0x5a3a10 }), MOST);
  const marks = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x2b1608, transparent: true, opacity: 0.32, depthWrite: false }), MOST,
  );
  marks.renderOrder = 2;
  nuts.frustumCulled = marks.frustumCulled = false;
  scene.add(nuts, marks);
  const thing = new THREE.Object3D();
  /** The peanuts seen landing, so each lands once. */
  let landed = new Set<number>();

  return {
    /** `now` is on the server's clock. Returns how many just landed. */
    show(list: readonly PeanutView[], room: RoomId, now: number): number {
      let count = 0;
      let fresh = 0;
      const down = new Set<number>();
      for (const nut of list) {
        if (count >= MOST || now < nut.thrownAt || now >= nut.goneAt) continue;
        const t = Math.min(1, (now - nut.thrownAt) / (nut.landsAt - nut.thrownAt));
        const floor = floorAt(nut, room);
        if (t >= 1) {
          down.add(nut.id);
          if (!landed.has(nut.id)) fresh++;
          if (nut.goneAt - now < FLICKER && Math.sin(now / 40) < -0.2) continue;
        }
        const high = nut.fromZ > GLASS_Z;
        const from = high ? 1.4 : 0.9;
        thing.position.set(
          nut.fromX + (nut.x - nut.fromX) * t,
          from + (floor + 0.13 - from) * t + 4 * t * (1 - t) * (high ? 1.9 : 0.9),
          nut.fromZ + (nut.z - nut.fromZ) * t,
        );
        thing.rotation.set(0, nut.id * 1.7 + t * 4, (1 - t) * 14);
        // A little bounce as it lands.
        const since = (now - nut.landsAt) / 1000;
        if (since > 0 && since < 0.25) thing.position.y += Math.sin((Math.PI * since) / 0.25) * 0.16;
        thing.scale.setScalar(1);
        thing.updateMatrix();
        nuts.setMatrixAt(count, thing.matrix);
        // Its shadow waits where it's going to land.
        thing.position.set(nut.x, floor + 0.035, nut.z);
        thing.rotation.set(0, 0, 0);
        thing.scale.setScalar(0.09 + 0.12 * t);
        thing.updateMatrix();
        marks.setMatrixAt(count, thing.matrix);
        count++;
      }
      landed = down;
      nuts.count = marks.count = count;
      nuts.instanceMatrix.needsUpdate = marks.instanceMatrix.needsUpdate = true;
      return fresh;
    },
  };
}
