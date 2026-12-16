import * as THREE from 'three';
import { HALF_WIDTH, boxSpots, centre, gridSpot, LENGTH, locate, POINT_COUNT, WALL_AT } from './track.ts';

export const SKY = 0x8fd3ff;
const FAR = 26;

const lambert = (color: number | string) => new THREE.MeshLambertMaterial({ color });

/** Frees everything a scene uses on the graphics card. */
export function disposeAll(scene: THREE.Object3D) {
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      (m as THREE.MeshBasicMaterial).map?.dispose();
      m.dispose();
    }
  });
}

/** A strip along the track, between two distances from the centre line. */
function ribbon(from: number, to: number, y: number, tint: (i: number) => THREE.Color, height = 0): THREE.Mesh {
  const positions: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const step = LENGTH / POINT_COUNT;
  for (let i = 0; i <= POINT_COUNT; i++) {
    const c = centre(i * step);
    const color = tint(i);
    for (const side of [from, to]) {
      positions.push(c.x + c.rx * side, y, c.z + c.rz * side);
      colors.push(color.r, color.g, color.b);
    }
    if (height) {
      for (const side of [from, to]) {
        positions.push(c.x + c.rx * side, y + height, c.z + c.rz * side);
        colors.push(color.r, color.g, color.b);
      }
    }
  }
  const per = height ? 4 : 2;
  for (let i = 0; i < POINT_COUNT; i++) {
    const a = i * per;
    const b = a + per;
    if (height) {
      // The wall's two faces and its top.
      index.push(a, a + 2, b, b, a + 2, b + 2, a + 1, b + 1, a + 3, b + 1, b + 3, a + 3, a + 2, a + 3, b + 2, b + 2, a + 3, b + 3);
    } else {
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  return mesh;
}

export function createWorld(): THREE.Group {
  const world = new THREE.Group();
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), lambert(0x5cb85c));
  grass.position.y = -0.05;
  world.add(grass);

  const asphalt = [new THREE.Color(0x4a4f5a), new THREE.Color(0x535966)];
  world.add(ribbon(-HALF_WIDTH, HALF_WIDTH, 0.02, (i) => asphalt[i % 2]!));
  const kerb = [new THREE.Color(0xe53935), new THREE.Color(0xffffff)];
  const kerbColor = (i: number) => kerb[Math.floor(i / 2) % 2]!;
  world.add(ribbon(HALF_WIDTH - 1.2, HALF_WIDTH, 0.04, kerbColor), ribbon(-HALF_WIDTH, -HALF_WIDTH + 1.2, 0.04, kerbColor));
  const wall = [new THREE.Color(0x2b6cb0), new THREE.Color(0xf6e05e)];
  const wallColor = (i: number) => wall[Math.floor(i / 4) % 2]!;
  world.add(ribbon(WALL_AT, WALL_AT + 1.2, 0, wallColor, 1.6), ribbon(-WALL_AT - 1.2, -WALL_AT, 0, wallColor, 1.6));

  // The start line: a chequered strip across the road.
  const line = centre(0);
  const checks = new THREE.Group();
  const white = lambert(0xffffff);
  const black = lambert(0x111111);
  for (let col = 0; col < 12; col++) {
    for (let row = 0; row < 2; row++) {
      const tile = new THREE.Mesh(new THREE.PlaneGeometry(HALF_WIDTH / 6, 1.5).rotateX(-Math.PI / 2), (col + row) % 2 ? white : black);
      tile.position.set((col - 5.5) * (HALF_WIDTH / 6), 0.06, (row - 0.5) * 1.5);
      checks.add(tile);
    }
  }
  checks.position.set(line.x, 0, line.z);
  checks.rotation.y = line.yaw + Math.PI;
  world.add(checks);
  // An arch over it.
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(1, 9, 1), lambert(0xff7043));
    post.position.set(line.x + line.rx * side * (WALL_AT + 2), 4.5, line.z + line.rz * side * (WALL_AT + 2));
    world.add(post);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(2, 2.2, (WALL_AT + 2) * 2), lambert(0xff7043));
  bar.position.set(line.x, 9, line.z);
  bar.rotation.y = Math.atan2(line.rx, line.rz);
  world.add(bar);

  // Trees and rocks, away from the road.
  let seed = 7;
  const random = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const trunk = new THREE.CylinderGeometry(0.6, 0.9, 4, 6);
  const leaves = new THREE.ConeGeometry(3.6, 9, 7);
  const trunks = new THREE.InstancedMesh(trunk, lambert(0x6d4c41), 160);
  const crowns = new THREE.InstancedMesh(leaves, lambert(0x2e7d32), 160);
  const m = new THREE.Matrix4();
  let placed = 0;
  for (let tries = 0; tries < 2000 && placed < 160; tries++) {
    const x = (random() * 2 - 1) * 420;
    const z = (random() * 2 - 1) * 420;
    if (Math.abs(locate(x, z).side) < WALL_AT + FAR * 0.5) continue;
    const scale = 0.8 + random() * 0.9;
    trunks.setMatrixAt(placed, m.makeScale(scale, scale, scale).setPosition(x, 2 * scale, z));
    crowns.setMatrixAt(placed, m.makeScale(scale, scale, scale).setPosition(x, 8 * scale, z));
    placed++;
  }
  trunks.count = crowns.count = placed;
  world.add(trunks, crowns);

  // `position` is read-only on Object3D, so it can't go through Object.assign.
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(60, 120, 40);
  world.add(new THREE.HemisphereLight(0xffffff, 0x4a8a4a, 1.9), sun);
  return world;
}

/** A name floating above a kart. */
export function createLabel(name: string, color: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const g = canvas.getContext('2d')!;
  g.font = '700 34px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 8;
  g.strokeStyle = '#04182a';
  g.strokeText(name, 128, 32, 240);
  g.fillStyle = color;
  g.fillText(name, 128, 32, 240);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), depthTest: false, transparent: true }));
  sprite.scale.set(6, 1.5, 1);
  sprite.renderOrder = 5;
  return sprite;
}

/** A turtle in a shell-shaped kart. Faces +z. */
export function createKart(color: string) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const shellMaterial = lambert(color);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1.45, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), shellMaterial);
  shell.scale.set(1, 0.85, 1.25);
  shell.position.y = 0.75;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.2, 6, 20).rotateX(Math.PI / 2), lambert(0xfff3c4));
  rim.scale.set(1, 1, 1.25);
  rim.position.y = 0.75;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.1, 3), lambert(0xffffff));
  stripe.position.set(0, 1.97, 0);
  stripe.rotation.x = 0;
  const skin = lambert(0x7bc86c);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), skin);
  head.position.set(0, 1, 1.75);
  for (const x of [-0.25, 0.25]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), lambert(0x111111));
    eye.position.set(x, 1.15, 2.28);
    body.add(eye);
  }
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 6).rotateX(-Math.PI / 2), skin);
  tail.position.set(0, 0.8, -2);
  body.add(shell, rim, stripe, head, tail);

  const wheels: THREE.Mesh[] = [];
  for (const [x, z] of [[-1.35, 1.1], [1.35, 1.1], [-1.35, -1.1], [1.35, -1.1]] as const) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.5, 12).rotateZ(Math.PI / 2), lambert(0x222222));
    wheel.position.set(x, 0.55, z);
    wheels.push(wheel);
    body.add(wheel);
  }
  const bubble = new THREE.Mesh(
    new THREE.SphereGeometry(2.7, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0x7fe3ff, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  bubble.position.y = 1.2;
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.7, 3, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffa726 }));
  flame.position.set(0, 0.8, -3.2);
  root.add(bubble, flame);
  return {
    root,
    body,
    bubble,
    flame,
    roll(distance: number) {
      for (const w of wheels) w.rotation.x += distance / 0.55;
    },
  };
}

export function createBox(): THREE.Group {
  const group = new THREE.Group();
  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 2.4, 2.4),
    new THREE.MeshLambertMaterial({ color: 0xffd54f, emissive: 0x5a4500, transparent: true, opacity: 0.85 }),
  );
  const mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.7), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  group.add(cube, mark);
  return group;
}

export function createBanana(): THREE.Mesh {
  const peel = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.28, 8, 14, Math.PI * 1.1).rotateX(-Math.PI / 2), lambert(0xffeb3b));
  peel.position.y = 0.3;
  return peel;
}

export { boxSpots, gridSpot };
