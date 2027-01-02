import * as THREE from 'three';
import type { Drawing, DrawnPlane, Look } from '@lobster/dogfight/client';
import { cloudShape, islandShape, planeShape, propellerShape, puffShape, thingsShape } from './models.ts';
import { rounded } from './shapes.ts';
import { createOutline, createPaint, createSeaPaint, createSky, INK } from './paint.ts';

/** How Dogfight Club looks: sunny, round and friendly. */

const MOST_PLANES = 8;
const WHITE = new THREE.Color('#ffffff');

/** Where the clouds are, and how big. They're only to look at, and planes fly right through them. */
const CLOUDS: readonly (readonly [x: number, y: number, z: number, size: number, turn: number])[] = [
  [-60, 118, 60, 2, 0.3], [110, 140, -90, 2.6, 1.4], [-180, 150, -20, 2.8, 2.2], [230, 125, 60, 2.2, 0.8], [30, 155, -230, 3, 2.9], [-260, 130, 210, 2.6, 1.9],
  [150, 150, 330, 3, 0.1], [-120, 125, 380, 2.4, 2.5], [330, 150, -210, 3, 1.1], [-340, 145, -260, 3.2, 0.5], [-20, 72, 215, 1.3, 1.7], [260, 62, 20, 1.3, 2.4],
  [-240, 70, -200, 1.4, 0.9], [60, 80, -95, 1.1, 2.1],
  // Out past where anybody can go.
  [700, 130, 260, 6, 0.4], [-640, 150, 420, 6.5, 2], [-760, 120, -260, 6, 1.2], [420, 160, -720, 7, 2.7], [-260, 130, -800, 6, 0.2], [220, 150, 820, 7, 1.5],
];

interface Puff { x: number; y: number; z: number; vy: number; age: number; lasts: number; size: number }

/** Many copies of one shape, filled again every frame. */
function copies(shape: THREE.BufferGeometry, paint: THREE.Material, most: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(shape, paint, most);
  mesh.frustumCulled = false;
  mesh.count = 0;
  // Sets up the colors before the first draw, so the material is only built once.
  mesh.setColorAt(0, WHITE);
  return mesh;
}

export const look: Look = {
  colors: { ink: INK, panel: '#ffffff', boost: '#ff8a2a', banner: '#ffd23f' },
  create(scene, modest): Drawing {
    const paint = createPaint();
    const outline = createOutline();
    const sea = new THREE.Mesh(new THREE.CircleGeometry(2200, 48).rotateX(-Math.PI / 2), createSeaPaint());
    const planeShapes = planeShape();
    const bodies = copies(planeShapes, paint, MOST_PLANES);
    const edges = copies(rounded(planeShapes), outline, MOST_PLANES);
    const propellers = copies(propellerShape(), paint, MOST_PLANES);
    const most = modest ? 60 : 120;
    const puffMesh = copies(puffShape(), paint, most);
    const clouds = copies(cloudShape(), paint, CLOUDS.length);
    const m = new THREE.Matrix4();
    const turned = new THREE.Matrix4();
    const spot = new THREE.Vector3();
    CLOUDS.forEach(([x, y, z, size, turn], i) => clouds.setMatrixAt(i, m.makeRotationY(turn).scale(spot.setScalar(size)).setPosition(x, y, z)));
    clouds.count = CLOUDS.length;
    scene.add(createSky(), sea, new THREE.Mesh(islandShape(), paint), new THREE.Mesh(thingsShape(), paint), clouds, bodies, edges, propellers, puffMesh);

    let puffs: Puff[] = [];
    /** Puffs owed by each plane that's boosting. */
    const owed = new Map<string, number>();
    const puff = (p: Puff) => {
      if (puffs.length < most) puffs.push(p);
    };
    /** Somewhere on a plane, in the world. */
    const on = (d: DrawnPlane, x: number, y: number, z: number) => spot.set(x, y, z).applyMatrix4(d.at);
    const some = (size: number) => (Math.random() - 0.5) * size;

    return {
      draw({ planes, camera, dt, time }) {
        (sea.material.uniforms.time as { value: number }).value = time;
        bodies.count = edges.count = propellers.count = Math.min(planes.length, MOST_PLANES);
        planes.slice(0, MOST_PLANES).forEach((d, i) => {
          bodies.setMatrixAt(i, d.at);
          bodies.setColorAt(i, d.color);
          edges.setMatrixAt(i, d.at);
          propellers.setMatrixAt(i, turned.makeRotationZ(time * 9 + i).setPosition(0, 0, 2.5).premultiply(d.at));
          if (!d.plane.boosting) return;
          // White puffs from under the tail.
          let n = (owed.get(d.id) ?? 0) + dt * 26;
          for (; n >= 1; n--) {
            const { x, y, z } = on(d, some(0.5), some(0.4), -3.4);
            puff({ x, y, z, vy: 0.6, age: 0, lasts: 0.7, size: 0.75 });
          }
          owed.set(d.id, n);
        });
        for (const mesh of [bodies, edges, propellers]) mesh.instanceMatrix.needsUpdate = true;
        bodies.instanceColor!.needsUpdate = true;

        puffs = puffs.filter((p) => (p.age += dt) < p.lasts);
        puffs.forEach((p, i) => {
          p.y += p.vy * dt;
          p.vy -= (p.vy > 1 ? 14 : 0) * dt;
          const t = p.age / p.lasts;
          // Grows quickly, then shrinks away.
          // Small near the camera, so they never hide what's ahead.
          const clear = Math.min(1, Math.max(0, camera.position.distanceTo(spot.set(p.x, p.y, p.z)) - 7) / 12);
          const size = clear * p.size * Math.min(1, t * 5 + 0.3) * (1 - t * t);
          puffMesh.setMatrixAt(i, m.makeScale(size, size, size).setPosition(p.x, p.y, p.z));
        });
        puffMesh.count = puffs.length;
        puffMesh.visible = puffs.length > 0;
        puffMesh.instanceMatrix.needsUpdate = true;
      },
      show({ plane, hard }) {
        // Spray off the sea, dust off anything else.
        const many = Math.min(12, 4 + hard / 4);
        for (let i = 0; i < many; i++) {
          const { x, y, z } = on(plane, some(4), -0.8, some(3));
          puff({ x, y, z, vy: 3 + Math.random() * 5, age: 0, lasts: 0.5 + Math.random() * 0.4, size: 0.6 + Math.random() * 0.5 });
        }
      },
    };
  },
};
