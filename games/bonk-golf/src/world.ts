import * as THREE from 'three';
import type { Hole } from './holes.ts';
import { paint, shapes } from './models.ts';

/** The sky, the sun and the clouds: bright and beachy, or smoky orange by the volcano. */

/** The sun's shadows cover this far round the camera's target, at this many pixels across. */
export const SHADOW_SIZE = 2048;
export const SHADOW_REACH = 45;
const CLOUDS = 18;

export interface World {
  group: THREE.Group;
  /** Lights, sky and fog for this hole's setting. */
  setScene(scene: Hole['scene']): void;
  setShadows(on: boolean): void;
  setClouds(on: boolean): void;
  /** Keeps the sun's shadows round `x, z`, and drifts the clouds. */
  update(x: number, z: number, dt: number): void;
}

const SKIES: Record<Hole['scene'], { top: number; bottom: number; sun: number; ground: number; fog: number }> = {
  beach: { top: 0x3fa9f5, bottom: 0xbfeaff, sun: 0xfff3d6, ground: 0xf1d59a, fog: 0xbfeaff },
  cove: { top: 0x2f8fe0, bottom: 0xaee0ff, sun: 0xfff0d0, ground: 0x7fd0e8, fog: 0xaee0ff },
  volcano: { top: 0x6b4a7a, bottom: 0xffa66b, sun: 0xffc48a, ground: 0x5a3a30, fog: 0xd98a5f },
};

export function createWorld(scene: THREE.Scene): World {
  const group = new THREE.Group();
  scene.add(group);

  // A sky dome, coloured from the top down.
  const skyGeometry = new THREE.SphereGeometry(600, 24, 12);
  const skyColors = new Float32Array(skyGeometry.getAttribute('position').count * 3);
  skyGeometry.setAttribute('color', new THREE.BufferAttribute(skyColors, 3));
  const sky = new THREE.Mesh(skyGeometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -1;
  group.add(sky);

  const hemi = new THREE.HemisphereLight(0xffffff, 0xf1d59a, 1.4);
  group.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(30, 50, -20);
  sun.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -SHADOW_REACH;
  cam.right = cam.top = SHADOW_REACH;
  cam.near = 1;
  cam.far = 200;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  group.add(sun, sun.target);

  const clouds = new THREE.Group();
  const white = paint(0xffffff, 1);
  for (let i = 0; i < CLOUDS; i++) {
    const cloud = new THREE.Group();
    for (let j = 0; j < 4; j++) {
      const puff = new THREE.Mesh(shapes.ball, white);
      puff.scale.set(5 + j, 3 + (j % 2), 4 + j);
      puff.position.set(j * 4 - 6, (j % 2) * 1.5, (j % 3) * 1.5);
      cloud.add(puff);
    }
    const a = (i / CLOUDS) * Math.PI * 2;
    cloud.position.set(Math.sin(a) * (120 + (i % 4) * 40), 45 + (i % 5) * 6, Math.cos(a) * (120 + (i % 3) * 50));
    cloud.rotation.y = a;
    clouds.add(cloud);
  }
  group.add(clouds);

  return {
    group,
    setScene(kind) {
      const s = SKIES[kind];
      const position = skyGeometry.getAttribute('position') as THREE.BufferAttribute;
      const top = new THREE.Color(s.top);
      const bottom = new THREE.Color(s.bottom);
      const c = new THREE.Color();
      for (let i = 0; i < position.count; i++) {
        const up = Math.max(0, position.getY(i) / 600);
        c.copy(bottom).lerp(top, Math.pow(up, 0.6));
        skyColors.set([c.r, c.g, c.b], i * 3);
      }
      skyGeometry.getAttribute('color').needsUpdate = true;
      sun.color.set(s.sun);
      hemi.groundColor.set(s.ground);
      scene.fog = new THREE.Fog(s.fog, 120, 420);
      scene.background = new THREE.Color(s.bottom);
      white.color.set(kind === 'volcano' ? 0x9a8f8a : 0xffffff);
    },
    setShadows(on) {
      sun.castShadow = on;
    },
    setClouds(on) {
      clouds.visible = on;
    },
    update(x, z, dt) {
      sun.position.set(x + 30, 50, z - 20);
      sun.target.position.set(x, 0, z);
      sun.target.updateMatrixWorld();
      if (clouds.visible) clouds.rotation.y += dt * 0.01;
    },
  };
}
